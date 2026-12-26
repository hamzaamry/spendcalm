import { expect, test } from '@jest/globals';
import type { SQLiteDatabase } from 'expo-sqlite';
import * as money from '../../src/db/money';
import * as repo from '../../src/db/repo';
import { migrate } from '../../src/db/schema';
import { derive, reminderItems, type Data } from '../../src/engine/derive';

// Real SQLite (Node's built-in) behind the few expo-sqlite methods the app uses.
const { DatabaseSync } = require('node:sqlite');
function openDb() {
  const raw = new DatabaseSync(':memory:');
  const params = (p: unknown[]) => (p.length === 1 && Array.isArray(p[0]) ? (p[0] as unknown[]) : p);
  return {
    execAsync: async (sql: string) => raw.exec(sql),
    runAsync: async (sql: string, ...p: unknown[]) => raw.prepare(sql).run(...params(p)),
    getAllAsync: async (sql: string, ...p: unknown[]) => raw.prepare(sql).all(...params(p)).map((r: object) => ({ ...r })),
    getFirstAsync: async (sql: string, ...p: unknown[]) => { const r = raw.prepare(sql).get(...params(p)); return r ? { ...r } : null; },
    withTransactionAsync: async (fn: () => Promise<void>) => {
      raw.exec('BEGIN');
      try { await fn(); raw.exec('COMMIT'); } catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
  } as unknown as SQLiteDatabase;
}

async function setup() {
  const db = openDb();
  await migrate(db);
  await repo.saveAccount(db, { id: 'main', name: 'Main', type: 'everyday', openingBalance: 1_000_000, sort: 0 });
  await repo.saveAccount(db, { id: 'ep', name: 'Epargne', type: 'savings', openingBalance: 500_000, sort: 1 });
  await repo.setSetting(db, 'onboarded', '1');
  return db;
}
const load = async (db: SQLiteDatabase): Promise<Data> => ({
  accounts: await repo.listAccounts(db), incomes: await repo.listIncomes(db), baskets: await repo.listBaskets(db), categories: await repo.listCategories(db),
  bills: await repo.listBills(db), rules: await repo.listRules(db), txs: await repo.listTx(db, { from: '2000-01-01', to: '2100-01-01' }),
  settings: await repo.getSettings(db), movements: await repo.accountMovements(db), goals: await repo.listGoals(db), goalMoves: await repo.listGoalMoves(db),
  investments: await repo.listInvestments(db), invEntries: await repo.listInvEntries(db), debts: await repo.listDebts(db), debtPayments: await repo.listDebtPayments(db),
  carry: [], challenges: [], snapshots: [], pending: await repo.listPending(db),
});
const planDelta = async (db: SQLiteDatabase) => (await load(db)).txs.reduce((s, t) => s + (t.planDelta ?? 0), 0);
const goal = { id: 'g', name: 'Mac', icon: 'target', target: 2_000_000, planKind: 'monthly' as const, planValue: '100000', monthly: 100_000, startDate: '2026-11-01', paused: false, sort: 0 };
const debt = (o: object = {}) => ({ id: 'd', kind: 'owe' as const, person: 'Sam', goalId: null, amount: 900_000, accountId: 'main', lock: true, schedule: { kind: 'months' as const, n: 3 }, startDate: '2026-11-26', ...o });

test('borrow and repay in the same month leaves spending money unchanged', async () => {
  const db = await setup();
  await money.addDebt(db, debt({ amount: 500_000, startDate: '2026-12-26' }));
  await money.repayDebt(db, { debt: debt({ amount: 500_000, startDate: '2026-12-26' }), amount: 500_000, accountId: 'main', date: '2026-12-27' });
  expect(await planDelta(db)).toBe(0);
});

test('only the reserved installment is free; "no schedule" reserves nothing', async () => {
  const db = await setup();
  await money.repayDebt(db, { debt: debt(), amount: 900_000, accountId: 'main', date: '2026-12-26' });
  expect(await planDelta(db)).toBe(-600_000);
  const other = await setup();
  await money.repayDebt(other, { debt: debt({ schedule: { kind: 'none' } }), amount: 100_000, accountId: 'main', date: '2026-12-26' });
  expect(await planDelta(other)).toBe(-100_000);
});

test('extra income paying an installment frees the money the plan had reserved', async () => {
  const db = await setup();
  await money.placeExtraIncome(db, { amount: 400_000, accountId: 'main', date: '2026-12-26', toSpending: 0, goals: [], investments: [], debts: [{ debt: debt(), amount: 400_000 }] });
  expect(await planDelta(db)).toBe(300_000);
});

test('deleting an entry takes its goal and debt rows with it, and undo restores them', async () => {
  const db = await setup();
  await repo.saveGoal(db, goal);
  await money.borrowFromGoal(db, { goal, amount: 200_000, savingsId: 'ep', accountId: 'main', schedule: { kind: 'next' }, today: '2026-12-26' });
  const [borrowed] = (await load(db)).txs;
  const gone = await money.deleteTx(db, borrowed.id);
  let d = await load(db);
  expect([d.txs.length, d.debts.length, d.goalMoves.length]).toEqual([0, 0, 0]);
  await money.undoDelete(db, gone);
  d = await load(db);
  expect([d.txs.length, d.debts.length, d.goalMoves.length]).toEqual([1, 1, 1]);

  await money.repayDebt(db, { debt: d.debts[0], amount: 50_000, accountId: 'main', savingsId: 'ep', date: '2027-01-26' });
  await expect(money.deleteTx(db, borrowed.id)).rejects.toThrow('repayments');
  await money.deleteTx(db, (await load(db)).txs[0].id); // the repayment
  d = await load(db);
  expect([d.debtPayments.length, d.goalMoves.length]).toEqual([0, 1]);
});

test('contributions link one transfer to its goals and one entry per investment', async () => {
  const db = await setup();
  await money.confirmSavings(db, { fromAccountId: 'main', savingsId: 'ep', today: '2026-12-26', goals: [{ goalId: 'a', amount: 60_000 }, { goalId: 'b', amount: 40_000 }], investments: [{ investmentId: 'i', amount: 50_000 }] });
  await money.investmentEntry(db, { investmentId: 'i', kind: 'contribution', amount: 10_000, accountId: 'main', today: '2026-12-26' });
  await money.investmentEntry(db, { investmentId: 'i', kind: 'contribution', amount: 5_000, today: '2026-11-01' }); // already invested: no account movement
  const d = await load(db);
  expect(d.movements).toEqual({ main: -160_000, ep: 100_000 });
  expect(d.invEntries.map((e) => [e.amount, !!e.txId])).toEqual(expect.arrayContaining([[50_000, true], [10_000, true], [5_000, false]]));
  const transfer = d.txs.find((t) => t.type === 'transfer')!;
  expect(d.goalMoves.map((m) => [m.goalId, m.amount, m.txId]).sort()).toEqual([['a', 60_000, transfer.id], ['b', 40_000, transfer.id]]);
});

test('a goal amount with no savings account fails as a whole', async () => {
  const db = await setup();
  await expect(money.placeExtraIncome(db, { amount: 100_000, accountId: 'main', date: '2026-12-26', toSpending: 0, goals: [{ goalId: 'g', amount: 100_000 }], debts: [], investments: [] })).rejects.toThrow('savings account');
  expect((await load(db)).txs).toEqual([]);
});

test('auto entries and auto-pay bills from before salary day are not dropped', async () => {
  const db = await setup();
  await repo.saveRule(db, { id: 'r', name: 'Coffee', amount: 3_000, categoryId: 'coffee', accountId: 'main', schedule: { kind: 'office_days' }, active: true });
  await repo.saveBill(db, { id: 'b', name: 'Rent', amount: 700_000, dueDay: 22, accountId: 'main', isSub: false, autopay: true, active: true });
  await repo.setSetting(db, 'last_auto_run', '2026-12-20');
  await money.runAuto(db, '2026-12-27');
  await money.runAuto(db, '2026-12-27');
  const { txs } = await load(db);
  expect(txs.filter((t) => t.ruleId).map((t) => t.date).sort()).toEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25']);
  expect(txs.filter((t) => t.billId).map((t) => t.date)).toEqual(['2026-12-22']);
  // last month's entries can still be confirmed or skipped from Home
  expect(derive(await load(db), '2026-12-27').needsAttention.pending).toHaveLength(5);
});

test('a past period ignores what was saved afterwards', async () => {
  const db = await setup();
  await repo.saveGoal(db, { ...goal, target: 100_000 });
  await repo.addGoalMove(db, { goalId: 'g', date: '2026-12-26', amount: 100_000, kind: 'assign' });
  const data = await load(db);
  expect(derive(data, '2026-12-24', '2026-12-24').goals[0]).toMatchObject({ saved: 0, monthlyNow: 100_000 });
  expect(derive(data, '2026-12-26').goals[0]).toMatchObject({ saved: 100_000, monthlyNow: 0 });
});

test('no reminder for a settled or unscheduled debt', async () => {
  const db = await setup();
  await repo.saveDebt(db, debt({ id: 'open' }));
  await repo.saveDebt(db, debt({ id: 'none', schedule: { kind: 'none' } }));
  await repo.saveDebt(db, debt({ id: 'paid' }));
  await repo.addDebtPayment(db, { debtId: 'paid', date: '2026-12-26', amount: 900_000 });
  expect(reminderItems(await load(db), '2026-12-26').map((r) => r.amount)).toEqual([300_000]);
});

test('archiving refuses while something still posts to it; an archived category still counts', async () => {
  const db = await setup();
  await repo.saveRule(db, { id: 'r', name: 'Coffee', amount: 3_000, categoryId: 'coffee', accountId: 'main', schedule: { kind: 'office_days' }, active: true });
  await expect(money.archive(db, 'categories', 'coffee')).rejects.toThrow('Coffee');
  await expect(money.archive(db, 'accounts', 'main')).rejects.toThrow('Coffee');
  await expect(money.archive(db, 'accounts', 'ep')).rejects.toThrow('money');
  await money.archive(db, 'categories', 'food');
  expect((await repo.listCategories(db)).find((c) => c.id === 'food')).toMatchObject({ archived: true, spending: true });
});

test('restore replaces everything and rejects unknown columns without changing anything', async () => {
  const db = await setup();
  const dump = await repo.dumpAll(db);
  await repo.saveGoal(db, goal);
  await expect(money.restoreAll(db, { ...dump, accounts: [{ 'id) VALUES (1); --': 1 }] })).rejects.toThrow('damaged');
  expect((await load(db)).accounts).toHaveLength(2);
  await money.restoreAll(db, dump);
  expect((await load(db)).goals).toEqual([]);
});

test('restore keeps this install\'s backup folder and never takes the one in the file', async () => {
  const db = await setup();
  await repo.setSetting(db, 'backup_dir', 'content://old-install');
  await repo.setSetting(db, 'last_backup', '2026-12-20');
  await repo.setSetting(db, 'remind_daily', '1');
  const dump = await repo.dumpAll(db);

  const fresh = openDb();
  await migrate(fresh);
  await money.restoreAll(fresh, dump);
  expect(await repo.getSettings(fresh)).toMatchObject({ backup_dir: '', last_backup: '', remind_daily: '1' });

  await repo.setSetting(db, 'backup_dir', 'content://current');
  await money.restoreAll(db, dump);
  expect(await repo.getSettings(db)).toMatchObject({ backup_dir: 'content://current' });
});
