import type { SQLiteDatabase } from 'expo-sqlite';
import { dueAutoEntries, dueBillPayments } from '../engine/auto';
import { debtState, type Debt } from '../engine/debts';
import { effectivePeriod } from '../engine/derive';
import type { Goal } from '../engine/goals';
import { addDays } from '../engine/period';
import type { ISODate, Millimes } from '../engine/types';
import { serial } from './lock';
import * as repo from './repo';

// Every operation is one DB transaction: either all rows land or none.
const tx = (db: SQLiteDatabase, fn: () => Promise<void>) => serial(() => db.withTransactionAsync(fn));
const base = { status: 'confirmed' as const, source: 'manual' as const };
const NO_SAVINGS = 'Add a savings account first (Settings → Accounts).';
/** Tables whose rows point back at the transaction that created them. */
const LINKED = [['transactions', 'id'], ['debts', 'tx_id'], ['debt_payments', 'tx_id'], ['goal_moves', 'tx_id'], ['inv_entries', 'tx_id']] as const;
export type Deleted = Record<string, Record<string, unknown>[]>;

/** Delete an entry together with everything it created, and return the rows so Undo can put them back. */
export const deleteTx = (db: SQLiteDatabase, id: string) => serial(async () => {
  const gone: Deleted = {};
  await db.withTransactionAsync(async () => {
    if (await db.getFirstAsync('SELECT 1 FROM debt_payments p JOIN debts d ON d.id = p.debt_id WHERE d.tx_id = ?', [id]))
      throw new Error('This debt has repayments. Delete those first.');
    for (const [table, col] of LINKED) {
      gone[table] = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${table} WHERE ${col} = ?`, [id]);
      await db.runAsync(`DELETE FROM ${table} WHERE ${col} = ?`, [id]);
    }
  });
  return gone;
});
export const undoDelete = (db: SQLiteDatabase, gone: Deleted) => tx(db, () => repo.insertRows(db, gone));

export const archive = (db: SQLiteDatabase, table: Parameters<typeof repo.archive>[1], id: string) => tx(db, () => repo.archive(db, table, id));

/** Insert auto entries and auto-paid bills for days not processed yet, one salary period at a time. Idempotent. */
export const runAuto = (db: SQLiteDatabase, today: ISODate) => tx(db, async () => {
  const s = await repo.getSettings(db);
  if (s.onboarded !== '1' || s.last_auto_run === today) return;
  let from = s.last_auto_run ? addDays(s.last_auto_run, 1) : effectivePeriod(today, s).start;
  if (s.first_period_start && from < s.first_period_start) from = s.first_period_start;
  const [rules, bills] = await Promise.all([repo.listRules(db), repo.listBills(db)]);
  while (from <= today) {
    const period = effectivePeriod(from, s);
    const to = period.end < today ? period.end : today;
    const existing = await repo.listTx(db, { from: period.start, to: period.end });
    const fresh = [
      ...dueAutoEntries({ from, to, rules, officeDays: JSON.parse(s.office_days || '[]'), existing }),
      ...dueBillPayments({ from, to, bills, existing, billsCategoryId: 'bills' }),
    ];
    for (const t of fresh) await repo.insertTx(db, t);
    from = addDays(period.end, 1);
  }
  await repo.setSetting(db, 'last_auto_run', today);
});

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
  const txId = await repo.insertTx(db, { ...base, date: a.today, amount: a.amount, type: 'transfer', accountId: a.savingsId, toAccountId: a.accountId, categoryId: 'transfer', planDelta: a.amount, note: 'From goal' });
  await repo.addGoalMove(db, { goalId: a.goalId, date: a.today, amount: -a.amount, kind: 'withdraw', txId });
});

type GoalShare = { goalId: string; amount: Millimes };
type InvShare = { investmentId: string; amount: Millimes };
/** One transfer into savings, labelled per goal. */
async function fundGoals(db: SQLiteDatabase, a: { from: string; savingsId?: string; date: ISODate; goals: GoalShare[]; kind: 'contribution' | 'assign'; note: string }) {
  const goals = a.goals.filter((g) => g.amount > 0);
  if (!goals.length) return;
  if (!a.savingsId) throw new Error(NO_SAVINGS);
  const txId = await repo.insertTx(db, { ...base, date: a.date, amount: goals.reduce((s, g) => s + g.amount, 0), type: 'transfer', accountId: a.from, toAccountId: a.savingsId, categoryId: 'transfer', note: a.note });
  for (const g of goals) await repo.addGoalMove(db, { goalId: g.goalId, date: a.date, amount: g.amount, kind: a.kind, txId });
}
/** One savings expense per investment. */
async function invest(db: SQLiteDatabase, a: { from: string; date: ISODate; investments: InvShare[] }) {
  for (const i of a.investments) if (i.amount > 0) {
    const txId = await repo.insertTx(db, { ...base, date: a.date, amount: i.amount, type: 'expense', accountId: a.from, categoryId: 'savings', note: 'Investment' });
    await repo.addInvEntry(db, { investmentId: i.investmentId, date: a.date, kind: 'contribution', amount: i.amount, txId });
  }
}

/** Monthly contributions: one transfer to the savings account for goals, one savings expense per investment. */
export const confirmSavings = (db: SQLiteDatabase, a: { fromAccountId: string; savingsId: string; today: ISODate; goals: GoalShare[]; investments: InvShare[] }) => tx(db, async () => {
  await fundGoals(db, { from: a.fromAccountId, savingsId: a.savingsId, date: a.today, goals: a.goals, kind: 'contribution', note: 'Goals' });
  await invest(db, { from: a.fromAccountId, date: a.today, investments: a.investments });
});

/** Borrow from a goal: label shrinks, money lands in an everyday account, a self-debt schedules the repayment. */
export const borrowFromGoal = (db: SQLiteDatabase, a: { goal: Goal; amount: Millimes; savingsId: string; accountId: string; schedule: Debt['schedule']; today: ISODate }) => tx(db, async () => {
  const debtId = repo.newId();
  const txId = await repo.insertTx(db, { ...base, date: a.today, amount: a.amount, type: 'transfer', accountId: a.savingsId, toAccountId: a.accountId, categoryId: 'transfer', planDelta: a.amount, note: `Borrowed from ${a.goal.name}` });
  await repo.saveDebt(db, { id: debtId, kind: 'self', person: a.goal.name, goalId: a.goal.id, amount: a.amount, accountId: a.accountId, lock: true, schedule: a.schedule, startDate: a.today, txId });
  await repo.addGoalMove(db, { goalId: a.goal.id, date: a.today, amount: -a.amount, kind: 'borrow', debtId, txId });
});

/** I owe someone (money came in) or someone owes me (money went out). */
export const addDebt = (db: SQLiteDatabase, d: Debt) => tx(db, async () => {
  let txId: string | undefined;
  if (d.kind === 'owe') txId = await repo.insertTx(db, { ...base, date: d.startDate, amount: d.amount, type: 'income', accountId: d.accountId, categoryId: 'income', planDelta: d.amount, note: 'Borrowed' });
  if (d.kind === 'owed') txId = await repo.insertTx(db, { ...base, date: d.startDate, amount: d.amount, type: 'expense', accountId: d.accountId, categoryId: 'debts', planDelta: -d.amount, note: 'Lent' });
  await repo.saveDebt(db, { ...d, txId });
});

/** `fromExtra`: paid out of extra income whose spending share is already counted. */
async function repayInner(db: SQLiteDatabase, a: { debt: Debt; amount: Millimes; accountId: string; savingsId?: string; date: ISODate }, fromExtra = false) {
  const d = a.debt;
  if (d.kind === 'self' && !a.savingsId) throw new Error(NO_SAVINGS);
  // the part of this payment that this period's plan has already set aside
  let covered = 0;
  if (d.lock) {
    const period = effectivePeriod(a.date, await repo.getSettings(db));
    covered = Math.min(a.amount, debtState(d, await repo.listDebtPayments(db), period).due);
  }
  // extra income frees the reserved money; an ordinary payment costs whatever wasn't reserved
  const planDelta = (d.kind === 'owed' ? a.amount : fromExtra ? covered : covered - a.amount) || undefined;
  let txId: string;
  if (d.kind === 'self') {
    txId = await repo.insertTx(db, { ...base, date: a.date, amount: a.amount, type: 'transfer', accountId: a.accountId, toAccountId: a.savingsId!, categoryId: 'transfer', planDelta, note: `Repaid ${d.person}` });
    if (d.goalId) await repo.addGoalMove(db, { goalId: d.goalId, date: a.date, amount: a.amount, kind: 'repay', debtId: d.id, txId });
  } else if (d.kind === 'owe') {
    txId = await repo.insertTx(db, { ...base, date: a.date, amount: a.amount, type: 'expense', accountId: a.accountId, categoryId: 'debts', planDelta, note: 'Repaid' });
  } else {
    txId = await repo.insertTx(db, { ...base, date: a.date, amount: a.amount, type: 'income', accountId: a.accountId, categoryId: 'income', planDelta, note: 'Paid back' });
  }
  await repo.addDebtPayment(db, { debtId: d.id, date: a.date, amount: a.amount, txId });
}
export const repayDebt = (db: SQLiteDatabase, a: Parameters<typeof repayInner>[1]) => tx(db, () => repayInner(db, a));

/** Contribution (money leaves an account), withdrawal (money comes back, spendable), or a new value. */
export const investmentEntry = (db: SQLiteDatabase, a: { investmentId: string; kind: 'contribution' | 'withdrawal' | 'value'; amount: Millimes; accountId?: string; today: ISODate }) => tx(db, async () => {
  if (a.kind === 'contribution' && a.accountId) return invest(db, { from: a.accountId, date: a.today, investments: [a] });
  let txId: string | undefined;
  if (a.kind === 'withdrawal' && a.accountId) txId = await repo.insertTx(db, { ...base, date: a.today, amount: a.amount, type: 'income', accountId: a.accountId, categoryId: 'income', planDelta: a.amount, note: 'From investment' });
  await repo.addInvEntry(db, { investmentId: a.investmentId, date: a.today, kind: a.kind, amount: a.amount, txId });
});

/** Extra income, fully placed: spending money, goals, debts, investments. */
export const placeExtraIncome = (db: SQLiteDatabase, a: {
  amount: Millimes; accountId: string; savingsId?: string; date: ISODate; note?: string; toSpending: Millimes;
  goals: GoalShare[]; debts: { debt: Debt; amount: Millimes }[]; investments: InvShare[];
}) => tx(db, async () => {
  await repo.insertTx(db, { ...base, date: a.date, amount: a.amount, type: 'income', accountId: a.accountId, categoryId: 'income', planDelta: a.toSpending, note: a.note || 'Extra' });
  await fundGoals(db, { from: a.accountId, savingsId: a.savingsId, date: a.date, goals: a.goals, kind: 'assign', note: 'Extra to goals' });
  for (const d of a.debts) if (d.amount > 0) await repayInner(db, { debt: d.debt, amount: d.amount, accountId: a.accountId, savingsId: a.savingsId, date: a.date }, true);
  await invest(db, { from: a.accountId, date: a.date, investments: a.investments });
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
  if (g) await fundGoals(db, { from: g.fromAccountId, savingsId: g.savingsId, date: a.prevEnd, goals: [g], kind: 'contribution', note: 'Leftover to goal' });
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
