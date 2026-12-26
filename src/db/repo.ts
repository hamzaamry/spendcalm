import type { SQLiteDatabase } from 'expo-sqlite';
import type { Bill, IncomeSource, Rule } from '../engine/auto';
import type { Debt } from '../engine/debts';
import type { Goal } from '../engine/goals';
import type { Challenge } from '../engine/insights';
import type { Basket, Category, Tx } from '../engine/plan';
import type { ISODate, Millimes } from '../engine/types';

export type GoalMove = { id: string; goalId: string; date: ISODate; amount: Millimes; kind: 'assign' | 'contribution' | 'withdraw' | 'move' | 'borrow' | 'repay' | 'interest'; debtId?: string; txId?: string };
export type Investment = { id: string; name: string; type: string; monthly: Millimes };
export type InvEntry = { id: string; investmentId: string; date: ISODate; kind: 'contribution' | 'withdrawal' | 'value'; amount: Millimes; txId?: string };
export type DebtPayment = { id: string; debtId: string; date: ISODate; amount: Millimes; txId?: string };
export type Account = { id: string; name: string; type: 'everyday' | 'savings'; openingBalance: Millimes; sort: number };

// ponytail: random id is enough for one phone's local DB; no sync, no collisions to worry about.
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

type Row = Record<string, any>;
const camel = (k: string) => k.replace(/_(\w)/g, (_, c) => c.toUpperCase());
const snake = (k: string) => k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
const BOOLS = new Set(['spending', 'isSub', 'autopay', 'active', 'paused', 'lock']);

function fromRow<T>(r: Row): T {
  const o: Row = {};
  for (const [k, v] of Object.entries(r)) {
    if (v === null || k === 'archived' || k === 'created_at') continue;
    const ck = camel(k);
    if (ck === 'scheduleJson') o.schedule = JSON.parse(v);
    else o[ck] = BOOLS.has(ck) ? !!v : v;
  }
  if ('basket_id' in r) o.basketId = r.basket_id; // null is meaningful (= Daily)
  if ('due_day' in r) o.active = !r.archived; // bills: active = not archived
  return o as T;
}

function toRow(obj: Row): Row {
  const r: Row = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (k === 'schedule') r.schedule_json = JSON.stringify(v);
    else r[snake(k)] = typeof v === 'boolean' ? Number(v) : v;
  }
  return r;
}

async function upsert(db: SQLiteDatabase, table: string, row: Row) {
  const cols = Object.keys(row);
  await db.runAsync(
    `INSERT OR REPLACE INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
    cols.map((c) => row[c]),
  );
}

const list = async <T,>(db: SQLiteDatabase, sql: string, ...p: any[]) => (await db.getAllAsync<Row>(sql, p)).map((r) => fromRow<T>(r));

export const listAccounts = (db: SQLiteDatabase) => list<Account>(db, 'SELECT * FROM accounts WHERE archived = 0 ORDER BY sort, name');
export const listIncomes = (db: SQLiteDatabase) => list<IncomeSource>(db, 'SELECT * FROM income_sources WHERE archived = 0 ORDER BY day');
export const listBaskets = (db: SQLiteDatabase) => list<Basket>(db, 'SELECT * FROM baskets WHERE archived = 0 ORDER BY sort, name');
/** Archived ones included: their past spending still counts. Pickers filter on `archived`. */
export const listCategories = async (db: SQLiteDatabase) =>
  (await db.getAllAsync<Row>('SELECT * FROM categories ORDER BY sort, name')).map((r) => ({ ...fromRow<Category>(r), archived: !!r.archived }));
export const listBills = (db: SQLiteDatabase) => list<Bill>(db, 'SELECT * FROM bills WHERE archived = 0 ORDER BY due_day');
export const listRules = (db: SQLiteDatabase) => list<Rule>(db, 'SELECT * FROM rules ORDER BY name');
export const listGoals = (db: SQLiteDatabase) => list<Goal>(db, 'SELECT * FROM goals WHERE archived = 0 ORDER BY sort, name');
export const listGoalMoves = (db: SQLiteDatabase) => list<GoalMove>(db, 'SELECT * FROM goal_moves ORDER BY date DESC, created_at DESC');
export const listInvestments = (db: SQLiteDatabase) => list<Investment>(db, 'SELECT * FROM investments WHERE archived = 0 ORDER BY name');
export const listInvEntries = (db: SQLiteDatabase) => list<InvEntry>(db, 'SELECT * FROM inv_entries ORDER BY date, created_at');
export const listDebts = (db: SQLiteDatabase) => list<Debt>(db, 'SELECT * FROM debts WHERE archived = 0 ORDER BY start_date');
export const listDebtPayments = (db: SQLiteDatabase) => list<DebtPayment>(db, 'SELECT * FROM debt_payments ORDER BY date, created_at');
export const listTx = (db: SQLiteDatabase, r: { from: ISODate; to: ISODate }) =>
  list<Tx>(db, 'SELECT * FROM transactions WHERE date >= ? AND date <= ? ORDER BY date DESC, created_at DESC', r.from, r.to);
/** Every unconfirmed auto entry, including ones backfilled into an earlier period. */
export const listPending = (db: SQLiteDatabase) => list<Tx>(db, "SELECT * FROM transactions WHERE status = 'pending' ORDER BY date DESC, created_at DESC");
/** Per-account net movement over all time, for live balances. */
export async function accountMovements(db: SQLiteDatabase): Promise<Record<string, Millimes>> {
  const rows = await db.getAllAsync<{ id: string; net: number }>(`
    SELECT id, SUM(net) AS net FROM (
      SELECT account_id AS id, CASE type WHEN 'income' THEN amount ELSE -amount END AS net FROM transactions
      UNION ALL SELECT to_account_id, amount FROM transactions WHERE type = 'transfer' AND to_account_id IS NOT NULL
    ) GROUP BY id`);
  return Object.fromEntries(rows.map((r) => [r.id, r.net]));
}

export const saveAccount = (db: SQLiteDatabase, a: Account) => upsert(db, 'accounts', toRow(a));
export const saveIncome = (db: SQLiteDatabase, s: IncomeSource) => upsert(db, 'income_sources', toRow(s));
export const saveBasket = (db: SQLiteDatabase, b: Basket) => upsert(db, 'baskets', toRow(b));
export const saveCategory = (db: SQLiteDatabase, c: Category & { sort?: number }) => upsert(db, 'categories', toRow(c));
export const saveBill = (db: SQLiteDatabase, { active, ...b }: Bill) => upsert(db, 'bills', { ...toRow(b), archived: Number(!active) });
export const saveRule = (db: SQLiteDatabase, r: Rule) => upsert(db, 'rules', toRow(r));
export async function saveTx(db: SQLiteDatabase, t: Tx) {
  // editing keeps the entry's place within its day
  const old = await db.getFirstAsync<{ created_at: string }>('SELECT created_at FROM transactions WHERE id = ?', [t.id]);
  await upsert(db, 'transactions', { created_at: old?.created_at ?? new Date().toISOString(), ...toRow(t) });
}

export const saveGoal = (db: SQLiteDatabase, g: Goal) => upsert(db, 'goals', toRow(g));
export const saveInvestment = (db: SQLiteDatabase, i: Investment) => upsert(db, 'investments', toRow(i));
export const saveDebt = (db: SQLiteDatabase, d: Debt) => upsert(db, 'debts', toRow(d));
const stamped = (r: Row) => ({ created_at: new Date().toISOString(), ...toRow(r) });
export const addGoalMove = (db: SQLiteDatabase, m: Omit<GoalMove, 'id'>) => upsert(db, 'goal_moves', stamped({ ...m, id: newId() }));
export const addInvEntry = (db: SQLiteDatabase, e: Omit<InvEntry, 'id'>) => upsert(db, 'inv_entries', stamped({ ...e, id: newId() }));
export const addDebtPayment = (db: SQLiteDatabase, p: Omit<DebtPayment, 'id'>) => upsert(db, 'debt_payments', stamped({ ...p, id: newId() }));
/** Put rows back exactly as they were read. Column names are checked because they go into the SQL. */
export async function insertRows(db: SQLiteDatabase, tables: Record<string, Row[]>) {
  for (const [name, rows] of Object.entries(tables)) {
    const cols = new Set((await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${name})`)).map((c) => c.name));
    for (const r of rows) {
      if (!Object.keys(r).every((k) => cols.has(k))) throw new Error('This backup looks damaged.');
      await upsert(db, name, r);
    }
  }
}
/** Refuse to archive something that rules, bills, incomes or debts would keep posting to. */
async function assertUnused(db: SQLiteDatabase, table: string, id: string) {
  if (table !== 'accounts' && table !== 'categories') return;
  const used = await db.getAllAsync<{ name: string }>(table === 'categories'
    ? 'SELECT name FROM rules WHERE category_id = ?'
    : `SELECT name FROM rules WHERE account_id = ?1
       UNION ALL SELECT name FROM bills WHERE account_id = ?1 AND archived = 0
       UNION ALL SELECT name FROM income_sources WHERE account_id = ?1 AND archived = 0
       UNION ALL SELECT person FROM debts d WHERE account_id = ?1 AND archived = 0 AND amount > (SELECT COALESCE(SUM(amount), 0) FROM debt_payments WHERE debt_id = d.id)`, [id]);
  if (used.length) throw new Error(`Still used by ${used.map((u) => u.name).join(', ')}. Change or remove those first.`);
  if (table === 'accounts') {
    const a = await db.getFirstAsync<{ opening_balance: number }>('SELECT opening_balance FROM accounts WHERE id = ?', [id]);
    if ((a?.opening_balance ?? 0) + ((await accountMovements(db))[id] ?? 0) !== 0) throw new Error('This account still holds money. Set its balance to 0 first.');
  }
}
/** Insert a new transaction and return its id. */
export async function insertTx(db: SQLiteDatabase, t: Omit<Tx, 'id'>) { const id = newId(); await saveTx(db, { ...t, id }); return id; }

const ARCHIVABLE = { accounts: 1, income_sources: 1, baskets: 1, categories: 1, bills: 1, goals: 1, investments: 1, debts: 1 } as const;
export async function archive(db: SQLiteDatabase, table: keyof typeof ARCHIVABLE, id: string) {
  await assertUnused(db, table, id);
  await db.runAsync(`UPDATE ${table} SET archived = 1 WHERE id = ?`, [id]);
  // categories in an archived basket fall back to Daily
  if (table === 'baskets') await db.runAsync('UPDATE categories SET basket_id = NULL WHERE basket_id = ?', [id]);
}
export const deleteRule = (db: SQLiteDatabase, id: string) => db.runAsync('DELETE FROM rules WHERE id = ?', [id]);
export const deleteTx = (db: SQLiteDatabase, id: string) => db.runAsync('DELETE FROM transactions WHERE id = ?', [id]);
export const confirmTx = (db: SQLiteDatabase, id: string) => db.runAsync("UPDATE transactions SET status = 'confirmed' WHERE id = ?", [id]);

export async function getSettings(db: SQLiteDatabase): Promise<Record<string, string>> {
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}
export const setSetting = (db: SQLiteDatabase, key: string, value: string) =>
  db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);

// plan 3: snapshots, challenges, carry-over, backup
export type Snapshot = { periodStart: ISODate; netWorth: Millimes };
export type Carry = { id: string; periodStart: ISODate; basketId: string | null; amount: Millimes };
export const listSnapshots = (db: SQLiteDatabase) => list<Snapshot>(db, 'SELECT * FROM snapshots ORDER BY period_start');
export const upsertSnapshot = (db: SQLiteDatabase, s: Snapshot) => upsert(db, 'snapshots', toRow(s));
export const listChallenges = (db: SQLiteDatabase) => list<Challenge>(db, 'SELECT * FROM challenges WHERE archived = 0 ORDER BY start_date DESC');
export const saveChallenge = (db: SQLiteDatabase, c: Challenge) => upsert(db, 'challenges', toRow(c));
export const listCarry = (db: SQLiteDatabase, periodStart: ISODate) => list<Carry>(db, 'SELECT * FROM carry WHERE period_start = ?', periodStart);
export const addCarry = (db: SQLiteDatabase, c: Omit<Carry, 'id'>) => upsert(db, 'carry', toRow({ ...c, id: newId() }));

/** Every user table, for backup. sqlite_% and android_% are internal. */
export async function dumpAll(db: SQLiteDatabase): Promise<Record<string, Row[]>> {
  const tables = await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'android_%'");
  const out: Record<string, Row[]> = {};
  for (const { name } of tables) out[name] = await db.getAllAsync<Row>(`SELECT * FROM ${name}`);
  return out;
}
// about this install, not the money: Android's folder access doesn't travel with a backup
const INSTALL_SETTINGS = ['backup_dir', 'last_backup', 'backup_error', 'update_last_check'];
/** Replace everything with the dump, except INSTALL_SETTINGS; tables it doesn't have end up empty. Caller wraps this in a transaction. */
export async function restoreAll(db: SQLiteDatabase, tables: Record<string, Row[]>) {
  const known = Object.keys(await dumpAll(db));
  const mine = await getSettings(db);
  for (const name of known) await db.runAsync(`DELETE FROM ${name}`);
  await insertRows(db, Object.fromEntries(Object.entries(tables).filter(([name]) => known.includes(name))));
  for (const key of INSTALL_SETTINGS) await setSetting(db, key, mine[key] ?? '');
}
