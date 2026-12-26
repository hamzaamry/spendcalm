import type { SQLiteDatabase } from 'expo-sqlite';
import type { Debt } from '../engine/debts';
import type { Goal } from '../engine/goals';
import type { ISODate, Millimes } from '../engine/types';
import { serial } from './lock';
import * as repo from './repo';

// Every operation is one DB transaction: either all rows land or none.
const tx = (db: SQLiteDatabase, fn: () => Promise<void>) => serial(() => db.withTransactionAsync(fn));
const base = { status: 'confirmed' as const, source: 'manual' as const };

/** Save a goal; `assign` > 0 labels that much of Not assigned money for it. */
export const saveGoal = (db: SQLiteDatabase, g: Goal, assign: Millimes, today: ISODate) => tx(db, async () => {
  await repo.saveGoal(db, g);
  if (assign > 0) await repo.addGoalMove(db, { goalId: g.id, date: today, amount: assign, kind: 'assign' });
});

/** Relabel inside the savings account; nothing moves at the bank. */
export const relabel = (db: SQLiteDatabase, a: { from?: string; to?: string; amount: Millimes; today: ISODate; kind?: 'assign' | 'move' | 'interest' }) => tx(db, async () => {
  if (a.from) await repo.addGoalMove(db, { goalId: a.from, date: a.today, amount: -a.amount, kind: a.kind ?? 'move' });
  if (a.to) await repo.addGoalMove(db, { goalId: a.to, date: a.today, amount: a.amount, kind: a.kind ?? 'move' });
});

/** Take money out of a goal to spend: it becomes this month's spending money. */
export const withdraw = (db: SQLiteDatabase, a: { goalId: string; amount: Millimes; savingsId: string; accountId: string; today: ISODate }) => tx(db, async () => {
  await repo.addGoalMove(db, { goalId: a.goalId, date: a.today, amount: -a.amount, kind: 'withdraw' });
  await repo.insertTx(db, { ...base, date: a.today, amount: a.amount, type: 'transfer', accountId: a.savingsId, toAccountId: a.accountId, categoryId: 'transfer', planDelta: a.amount, note: 'From goal' });
});

/** Monthly contributions: one transfer to the savings account for goals, one savings expense per investment. */
export const confirmSavings = (db: SQLiteDatabase, a: { fromAccountId: string; savingsId: string; today: ISODate; goals: { goalId: string; amount: Millimes }[]; investments: { investmentId: string; amount: Millimes }[] }) => tx(db, async () => {
  const goalsTotal = a.goals.reduce((s, g) => s + g.amount, 0);
  if (goalsTotal > 0) await repo.insertTx(db, { ...base, date: a.today, amount: goalsTotal, type: 'transfer', accountId: a.fromAccountId, toAccountId: a.savingsId, categoryId: 'transfer', note: 'Goals' });
  for (const g of a.goals) if (g.amount > 0) await repo.addGoalMove(db, { goalId: g.goalId, date: a.today, amount: g.amount, kind: 'contribution' });
  for (const i of a.investments) if (i.amount > 0) {
    await repo.insertTx(db, { ...base, date: a.today, amount: i.amount, type: 'expense', accountId: a.fromAccountId, categoryId: 'savings', note: 'Investment' });
    await repo.addInvEntry(db, { investmentId: i.investmentId, date: a.today, kind: 'contribution', amount: i.amount });
  }
});

/** Borrow from a goal: label shrinks, money lands in an everyday account, a self-debt schedules the repayment. */
export const borrowFromGoal = (db: SQLiteDatabase, a: { goal: Goal; amount: Millimes; savingsId: string; accountId: string; schedule: Debt['schedule']; today: ISODate }) => tx(db, async () => {
  const debtId = repo.newId();
  await repo.saveDebt(db, { id: debtId, kind: 'self', person: a.goal.name, goalId: a.goal.id, amount: a.amount, accountId: a.accountId, lock: true, schedule: a.schedule, startDate: a.today });
  await repo.addGoalMove(db, { goalId: a.goal.id, date: a.today, amount: -a.amount, kind: 'borrow', debtId });
  await repo.insertTx(db, { ...base, date: a.today, amount: a.amount, type: 'transfer', accountId: a.savingsId, toAccountId: a.accountId, categoryId: 'transfer', planDelta: a.amount, note: `Borrowed from ${a.goal.name}` });
});

/** I owe someone (money came in) or someone owes me (money went out). */
export const addDebt = (db: SQLiteDatabase, d: Debt) => tx(db, async () => {
  await repo.saveDebt(db, d);
  if (d.kind === 'owe') await repo.insertTx(db, { ...base, date: d.startDate, amount: d.amount, type: 'income', accountId: d.accountId, categoryId: 'income', planDelta: d.amount, note: 'Borrowed' });
  if (d.kind === 'owed') await repo.insertTx(db, { ...base, date: d.startDate, amount: d.amount, type: 'expense', accountId: d.accountId, categoryId: 'debts', planDelta: -d.amount, note: 'Lent' });
});

async function repayInner(db: SQLiteDatabase, a: { debt: Debt; amount: Millimes; accountId: string; savingsId?: string; date: ISODate }) {
  const d = a.debt;
  const unplanned = d.lock ? 0 : -a.amount; // locked repayments are already reserved in the plan
  let txId: string;
  if (d.kind === 'self') {
    txId = await repo.insertTx(db, { ...base, date: a.date, amount: a.amount, type: 'transfer', accountId: a.accountId, toAccountId: a.savingsId!, categoryId: 'transfer', planDelta: unplanned || undefined, note: `Repaid ${d.person}` });
    if (d.goalId) await repo.addGoalMove(db, { goalId: d.goalId, date: a.date, amount: a.amount, kind: 'repay', debtId: d.id });
  } else if (d.kind === 'owe') {
    txId = await repo.insertTx(db, { ...base, date: a.date, amount: a.amount, type: 'expense', accountId: a.accountId, categoryId: 'debts', planDelta: unplanned || undefined, note: 'Repaid' });
  } else {
    txId = await repo.insertTx(db, { ...base, date: a.date, amount: a.amount, type: 'income', accountId: a.accountId, categoryId: 'income', planDelta: a.amount, note: 'Paid back' });
  }
  await repo.addDebtPayment(db, { debtId: d.id, date: a.date, amount: a.amount, txId });
}
export const repayDebt = (db: SQLiteDatabase, a: Parameters<typeof repayInner>[1]) => tx(db, () => repayInner(db, a));

/** Contribution (money leaves an account), withdrawal (money comes back, spendable), or a new value. */
export const investmentEntry = (db: SQLiteDatabase, a: { investmentId: string; kind: 'contribution' | 'withdrawal' | 'value'; amount: Millimes; accountId?: string; today: ISODate }) => tx(db, async () => {
  if (a.kind === 'contribution' && a.accountId) await repo.insertTx(db, { ...base, date: a.today, amount: a.amount, type: 'expense', accountId: a.accountId, categoryId: 'savings', note: 'Investment' });
  if (a.kind === 'withdrawal' && a.accountId) await repo.insertTx(db, { ...base, date: a.today, amount: a.amount, type: 'income', accountId: a.accountId, categoryId: 'income', planDelta: a.amount, note: 'From investment' });
  await repo.addInvEntry(db, { investmentId: a.investmentId, date: a.today, kind: a.kind, amount: a.amount });
});

/** Extra income, fully placed: spending money, goals, debts, investments. */
export const placeExtraIncome = (db: SQLiteDatabase, a: {
  amount: Millimes; accountId: string; savingsId?: string; date: ISODate; note?: string; toSpending: Millimes;
  goals: { goalId: string; amount: Millimes }[]; debts: { debt: Debt; amount: Millimes }[]; investments: { investmentId: string; amount: Millimes }[];
}) => tx(db, async () => {
  await repo.insertTx(db, { ...base, date: a.date, amount: a.amount, type: 'income', accountId: a.accountId, categoryId: 'income', planDelta: a.toSpending, note: a.note || 'Extra' });
  const goalsTotal = a.goals.reduce((s, g) => s + g.amount, 0);
  if (goalsTotal > 0 && a.savingsId) {
    await repo.insertTx(db, { ...base, date: a.date, amount: goalsTotal, type: 'transfer', accountId: a.accountId, toAccountId: a.savingsId, categoryId: 'transfer', note: 'Extra to goals' });
    for (const g of a.goals) if (g.amount > 0) await repo.addGoalMove(db, { goalId: g.goalId, date: a.date, amount: g.amount, kind: 'assign' });
  }
  for (const d of a.debts) if (d.amount > 0) await repayInner(db, { debt: { ...d.debt, lock: true }, amount: d.amount, accountId: a.accountId, savingsId: a.savingsId, date: a.date });
  for (const i of a.investments) if (i.amount > 0) {
    await repo.insertTx(db, { ...base, date: a.date, amount: i.amount, type: 'expense', accountId: a.accountId, categoryId: 'savings', note: 'Investment' });
    await repo.addInvEntry(db, { investmentId: i.investmentId, date: a.date, kind: 'contribution', amount: i.amount });
  }
});

/**
 * Close a month on salary day, in one transaction:
 * - carry leftover spending money into the new month (Daily and/or baskets), or send it to a goal;
 * - reconcile accounts: everyday shortfall → "Untracked" spending, surplus → income adjustment; savings gap → neutral adjustment;
 * - snapshot net worth for the reviewed period; mark the review done.
 */
export const closeReview = (db: SQLiteDatabase, a: {
  prevStart: ISODate; prevEnd: ISODate; newStart: ISODate;
  keep: Millimes; toBaskets: { basketId: string; amount: Millimes }[];
  toGoal?: { goalId: string; amount: Millimes; fromAccountId: string; savingsId: string };
  reconcile: { accountId: string; type: 'everyday' | 'savings'; real: Millimes; app: Millimes }[];
  netWorth: Millimes;
}) => tx(db, async () => {
  if (a.keep > 0) await repo.addCarry(db, { periodStart: a.newStart, basketId: null, amount: a.keep });
  for (const b of a.toBaskets) if (b.amount > 0) await repo.addCarry(db, { periodStart: a.newStart, basketId: b.basketId, amount: b.amount });
  const g = a.toGoal;
  if (g && g.amount > 0) {
    await repo.insertTx(db, { ...base, date: a.prevEnd, amount: g.amount, type: 'transfer', accountId: g.fromAccountId, toAccountId: g.savingsId, categoryId: 'transfer', note: 'Leftover to goal' });
    await repo.addGoalMove(db, { goalId: g.goalId, date: a.prevEnd, amount: g.amount, kind: 'contribution' });
  }
  for (const r of a.reconcile) {
    const gap = r.real - r.app;
    if (gap === 0) continue;
    const categoryId = r.type === 'savings' ? 'transfer' : gap < 0 ? 'untracked' : 'income';
    await repo.insertTx(db, { ...base, date: a.prevEnd, amount: Math.abs(gap), type: gap < 0 ? 'expense' : 'income', accountId: r.accountId, categoryId, note: gap < 0 && r.type === 'everyday' ? 'Untracked' : 'Balance adjustment' });
  }
  await repo.upsertSnapshot(db, { periodStart: a.prevStart, netWorth: a.netWorth });
  await repo.setSetting(db, 'last_review', a.newStart);
});

/** Restore a backup: replace every table in one transaction. */
export const restoreAll = (db: SQLiteDatabase, tables: Record<string, Record<string, unknown>[]>) => tx(db, () => repo.restoreAll(db, tables));
