import { expect, test } from '@jest/globals';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migrate } from '../../src/db/schema';
import { dumpAll, getSettings, load, restoreAll, save, setSetting } from '../../src/db/store';
import { Money, sum } from '../../src/engine/core';
import { demo, K, openDb, T } from '../../test-utils/helpers';

const put = (db: SQLiteDatabase, table: string, row: Record<string, unknown>) =>
  db.runAsync(
    `INSERT INTO ${table} (${Object.keys(row).join(',')}) VALUES (${Object.keys(row)
      .map(() => '?')
      .join(',')})`,
    Object.values(row) as string[],
  );
const TODAY = '2026-12-27';

/** A phone with the first version on it. */
async function oldPhone() {
  const db = openDb();
  await migrate(db);
  const set = (k: string, v: string) => setSetting(db, k, v);
  await set('onboarded', '1');
  await set('salary_day', '25');
  await set('last_auto_run', TODAY);
  await set('remind_daily', '1');
  await put(db, 'accounts', {
    id: 'meal',
    name: 'Meal card',
    type: 'everyday',
    opening_balance: K(200),
    sort: 0,
  });
  await put(db, 'accounts', {
    id: 'main',
    name: 'Attijari',
    type: 'everyday',
    opening_balance: K(1000),
    sort: 1,
  });
  await put(db, 'accounts', { id: 'ep', name: 'Epargne', type: 'savings', opening_balance: K(500), sort: 2 });
  await put(db, 'accounts', {
    id: 'ep2',
    name: 'Old savings',
    type: 'savings',
    opening_balance: K(100),
    sort: 3,
  });
  await put(db, 'income_sources', { id: 'sal', name: 'Work', amount: K(2000), day: 25, account_id: 'main' });
  await put(db, 'baskets', { id: 'b', name: 'Food', budget: K(300) });
  await db.runAsync("UPDATE categories SET basket_id = 'b' WHERE id IN ('food', 'groceries')");
  await put(db, 'bills', {
    id: 'rent',
    name: 'Rent',
    amount: K(500),
    due_day: 5,
    account_id: 'main',
    autopay: 1,
  });
  await put(db, 'bills', {
    id: 'net',
    name: 'Internet',
    amount: K(45),
    due_day: 28,
    account_id: 'main',
    autopay: 0,
  });
  await put(db, 'rules', {
    id: 'r',
    name: 'Bus',
    amount: K(2),
    category_id: 'transport',
    account_id: 'main',
    schedule_json: '{"kind":"office_days"}',
  });
  await put(db, 'goals', {
    id: 'g',
    name: 'Mac',
    target: K(2000),
    plan_kind: 'months',
    plan_value: '10',
    monthly: K(200),
    start_date: '2026-11-26',
  });
  await put(db, 'debts', {
    id: 'd',
    kind: 'owe',
    person: 'Sam',
    amount: K(90),
    account_id: 'main',
    schedule_json: '{"kind":"none"}',
    start_date: '2026-12-01',
    tx_id: 't2',
  });
  await put(db, 'debts', {
    id: 'self',
    kind: 'self',
    person: 'Mac',
    goal_id: 'g',
    amount: K(50),
    account_id: 'main',
    schedule_json: '{"kind":"none"}',
    start_date: '2026-12-01',
  });
  let n = 0;
  const entry = (
    id: string,
    date: string,
    amount: number,
    type: string,
    account_id: string,
    x: object = {},
  ) =>
    put(db, 'transactions', {
      id,
      date,
      amount: K(amount),
      type,
      account_id,
      status: 'confirmed',
      source: 'manual',
      created_at: `${date}T10:00:${10 + n++}Z`,
      ...x,
    });
  await entry('t1', '2026-11-25', 2000, 'income', 'main', {
    category_id: 'income',
    income_id: 'sal',
    source: 'regular_income',
  });
  await entry('t2', '2026-12-01', 90, 'income', 'main', { category_id: 'income', note: 'Borrowed' });
  await entry('t3', '2026-12-05', 500, 'expense', 'main', {
    category_id: 'bills',
    bill_id: 'rent',
    source: 'bill',
    note: 'Rent',
  });
  await entry('t4', '2026-12-10', 200, 'transfer', 'main', {
    to_account_id: 'ep',
    category_id: 'transfer',
    note: 'Goals',
  });
  await put(db, 'goal_moves', {
    id: 'm1',
    goal_id: 'g',
    date: '2026-12-10',
    amount: K(150),
    kind: 'contribution',
    tx_id: 't4',
    created_at: 'x',
  });
  await entry('t5', '2026-12-12', 30, 'expense', 'main', { category_id: 'debts', note: 'Repaid' });
  await put(db, 'debt_payments', {
    id: 'p1',
    debt_id: 'd',
    date: '2026-12-12',
    amount: K(30),
    tx_id: 't5',
    created_at: 'x',
  });
  await entry('t6', '2026-12-25', 2000, 'income', 'main', {
    category_id: 'income',
    income_id: 'sal',
    source: 'regular_income',
  });
  await entry('t7', '2026-12-26', 40, 'expense', 'meal', { category_id: 'food', note: 'With Ali' });
  await entry('t8', '2026-12-26', 12.345, 'expense', 'main', { category_id: 'transport' });
  await entry('t9', '2026-12-27', 25, 'expense', 'main', { category_id: 'groceries' });
  return db;
}

test('an update keeps every balance, goal, debt and entry', async () => {
  const db = await oldPhone();
  const m = new Money(await load(db, TODAY));
  const s = m.s;
  expect(s.cards.map((c) => [c.name, c.type, m.cBal(c) / 1000])).toEqual([
    ['Attijari', 'normal', 1000 + 2000 + 90 - 500 - 200 - 30 + 2000 - 12.345 - 25],
    ['Meal card', 'food', 160],
    ['Savings', 'save', 800],
  ]);
  expect([s.goals.map((g) => [g.name, g.saved / 1000, g.by]), s.loose / 1000]).toEqual([
    [['Mac', 150, '2027-09-01']],
    650,
  ]);
  expect(s.debts).toEqual([{ id: 'd', dir: 'owe', name: 'Sam', total: K(90), left: K(60) }]);
  expect(m.baskets().map((j) => [j.name, j.amt / 1000, j.held / 1000])).toEqual([['Food', 300, 235]]);
  expect(s.jobs.filter((j) => j.kind === 'out').map((j) => [j.name, m.next(j), m.held(j) / 1000])).toEqual(
    [
      ['Internet', '2026-12-28', 45],
      ['Rent', '2027-01-05', 500],
      ['Bus', '2026-12-28', 40],
    ].sort(
      (a, b) =>
        ['Rent', 'Internet', 'Bus'].indexOf(a[0] as string) -
        ['Rent', 'Internet', 'Bus'].indexOf(b[0] as string),
    ),
  );
  expect([s.salary / 1000, s.payDay, s.starts, s.end, s.due]).toEqual([
    2000,
    25,
    ['2026-11-25', '2026-12-25'],
    '2027-01-24',
    false,
  ]);
  expect(s.tx.map((t) => t.w)).toEqual([
    'Groceries',
    'Transport',
    'Food',
    'Salary',
    'Paid back Sam',
    'To Epargne',
    'Rent',
    'Borrowed from Sam',
    'Salary',
  ]);
  expect(s.cats).toEqual(['Food', 'Transport', 'Groceries', 'Bill', 'Other']); // only what was really used
  expect((await getSettings(db)).remind_daily).toBe('1');

  // deleting converted entries puts the money back exactly where it was
  const food = s.tx.find((t) => t.w === 'Food')!;
  expect([food.note, food.bk]).toEqual(['With Ali', 'b']);
  m.delTx(food.id);
  expect([m.job('b')!.held / 1000, m.card('meal')!.bal / 1000]).toEqual([275, 200]);
  m.delTx('t4');
  expect([m.goal('g')!.saved, s.loose / 1000]).toEqual([0, 600]);
  expect(() => m.copy().delTx('t2')).toThrow('repayments');
  m.delTx('t5');
  expect(m.debt('d')!.left / 1000).toBe(90);
});

test('the update runs once: later changes are saved, read back the same, and never overwritten', async () => {
  const db = await oldPhone();
  const a = await load(db, TODAY);
  const m = new Money(a).copy();
  m.pay({ amt: K(7), what: 'Other', from: 'c:main' }, T);
  m.delJob('b');
  m.saveBasket({ name: 'Gym', amt: K(45) });
  await save(db, a, m.s);
  expect(await load(db, TODAY)).toEqual(m.s);
  const c = m.copy();
  c.payday(c.paydaySuggestion());
  await save(db, m.s, c.s); // several entries on one day keep their order
  expect(await load(db, TODAY)).toEqual(c.s);
});

test('only changed rows are written', async () => {
  const db = openDb();
  await migrate(db);
  await setSetting(db, 'onboarded', '1');
  const m = demo();
  await save(db, await load(db, m.s.date), m.s);
  let writes = 0;
  const run = db.runAsync.bind(db);
  (db as { runAsync: unknown }).runAsync = (...a: Parameters<typeof run>) => {
    writes++;
    return run(...a);
  };
  const n = m.copy();
  n.pay({ amt: K(1), what: 'Other', from: 'c:1' }, T);
  await save(db, m.s, n.s);
  expect(writes).toBe(3); // the entry, its card, the counter
});

test('a new phone starts empty', async () => {
  const db = openDb();
  await migrate(db);
  const s = await load(db, TODAY);
  expect([s.cards, s.jobs, s.tx, s.starts]).toEqual([[], [], [], [TODAY]]);
});

test('backups: an old one is converted, a new one comes back the same, a broken one changes nothing', async () => {
  const old = await dumpAll(await oldPhone());
  const db = openDb();
  await migrate(db);
  await setSetting(db, 'backup_dir', 'content://here');
  const { items, ...v4 } = old;
  expect(items).toEqual([]);
  const s = await restoreAll(db, v4, TODAY);
  expect([s.tx.length, (await getSettings(db)).backup_dir]).toEqual([9, 'content://here']);
  const full = await dumpAll(db);
  await expect(restoreAll(db, { ...full, accounts: [{ 'id) VALUES (1); --': 1 }] }, TODAY)).rejects.toThrow(
    'damaged',
  );
  await expect(
    restoreAll(db, { ...full, items: [{ kind: 'cards', id: 'x', sort: 0, data: '{"id":"x"}' }] }, TODAY),
  ).rejects.toThrow('damaged');
  await expect(
    restoreAll(db, { ...full, items: [{ kind: 'cards', id: 'x', sort: 0, data: '{broken' }] }, TODAY),
  ).rejects.toThrow();
  expect(await load(db, TODAY)).toEqual(s);
  const other = openDb();
  await migrate(other);
  expect(await restoreAll(other, JSON.parse(JSON.stringify(full)), TODAY)).toEqual(s);
});

// OLD_DB=/path/to/myfinances.db: checks a real database from the first version (copy it first, it gets migrated)
const real = process.env.OLD_DB ? test : test.skip;
real('a real old database keeps its totals', async () => {
  const db = openDb(process.env.OLD_DB);
  await migrate(db);
  const rows = await db.getAllAsync<{ type: string; b: number }>(
    `SELECT type, SUM(b) AS b FROM (SELECT a.type, a.opening_balance + COALESCE((SELECT SUM(CASE t.type WHEN 'income' THEN t.amount ELSE -t.amount END) FROM transactions t WHERE t.account_id = a.id), 0) + COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.type = 'transfer' AND t.to_account_id = a.id), 0) AS b FROM accounts a) GROUP BY type`,
  );
  const had = Object.fromEntries(rows.map((r) => [r.type, r.b]));
  const m = new Money(await load(db, TODAY));
  console.log(
    JSON.stringify({ had, meta: { ...m.s, tx: m.s.tx.length }, free: m.free() }, null, 1).slice(0, 4000),
  );
  expect([sum(m.pool(), (c) => c.bal), m.sav()]).toEqual([had.everyday ?? 0, had.savings ?? 0]);
});
