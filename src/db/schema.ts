import type { SQLiteDatabase } from 'expo-sqlite';
import { serial } from './lock';

// Each entry is one migration step; PRAGMA user_version = number of steps applied. Plans 2–3 append steps.
// Steps 2 and 3 must be safe to re-run: ensureStep2 repairs a DB whose version was bumped without the tables.
const STEPS: string[] = [
  `
  CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, opening_balance INTEGER NOT NULL DEFAULT 0, sort INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE income_sources (id TEXT PRIMARY KEY, name TEXT NOT NULL, amount INTEGER NOT NULL, day INTEGER NOT NULL, account_id TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE baskets (id TEXT PRIMARY KEY, name TEXT NOT NULL, budget INTEGER NOT NULL, sort INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, icon TEXT NOT NULL, basket_id TEXT, kind TEXT NOT NULL, spending INTEGER NOT NULL, sort INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE bills (id TEXT PRIMARY KEY, name TEXT NOT NULL, amount INTEGER NOT NULL, due_day INTEGER NOT NULL, account_id TEXT NOT NULL, is_sub INTEGER NOT NULL DEFAULT 0, autopay INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE rules (id TEXT PRIMARY KEY, name TEXT NOT NULL, amount INTEGER NOT NULL, category_id TEXT NOT NULL, account_id TEXT NOT NULL, schedule_json TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE transactions (id TEXT PRIMARY KEY, date TEXT NOT NULL, amount INTEGER NOT NULL, type TEXT NOT NULL, account_id TEXT NOT NULL, to_account_id TEXT, category_id TEXT, status TEXT NOT NULL, source TEXT NOT NULL, bill_id TEXT, rule_id TEXT, income_id TEXT, note TEXT, created_at TEXT NOT NULL);
  CREATE INDEX tx_date ON transactions(date);
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  INSERT INTO categories (id, name, icon, basket_id, kind, spending, sort) VALUES
    ('bills','Bills','receipt',NULL,'expense',0,100),
    ('transfer','Transfer','arrow-left-right',NULL,'expense',0,101),
    ('income','Income','wallet',NULL,'income',0,102),
    ('food','Food','utensils',NULL,'expense',1,0),
    ('coffee','Coffee','coffee',NULL,'expense',1,1),
    ('transport','Transport','car',NULL,'expense',1,2),
    ('groceries','Groceries','shopping-cart',NULL,'expense',1,3),
    ('clothes','Clothes','shirt',NULL,'expense',1,4),
    ('goods','Goods','package',NULL,'expense',1,5),
    ('fun','Fun','party-popper',NULL,'expense',1,6),
    ('health','Health','heart-pulse',NULL,'expense',1,7),
    ('other','Other','circle-ellipsis',NULL,'expense',1,8);
  INSERT INTO settings (key, value) VALUES ('salary_day','25'), ('office_days','[1,2,3,4,5]'), ('onboarded','0');
  `,
  `
  CREATE TABLE IF NOT EXISTS goals (id TEXT PRIMARY KEY, name TEXT NOT NULL, icon TEXT NOT NULL DEFAULT 'target', target INTEGER NOT NULL, plan_kind TEXT NOT NULL, plan_value TEXT NOT NULL, monthly INTEGER NOT NULL DEFAULT 0, start_date TEXT NOT NULL, paused INTEGER NOT NULL DEFAULT 0, sort INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS goal_moves (id TEXT PRIMARY KEY, goal_id TEXT NOT NULL, date TEXT NOT NULL, amount INTEGER NOT NULL, kind TEXT NOT NULL, debt_id TEXT, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS investments (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, monthly INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS inv_entries (id TEXT PRIMARY KEY, investment_id TEXT NOT NULL, date TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS debts (id TEXT PRIMARY KEY, kind TEXT NOT NULL, person TEXT NOT NULL, goal_id TEXT, amount INTEGER NOT NULL, account_id TEXT NOT NULL, lock INTEGER NOT NULL DEFAULT 1, schedule_json TEXT NOT NULL, start_date TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS debt_payments (id TEXT PRIMARY KEY, debt_id TEXT NOT NULL, date TEXT NOT NULL, amount INTEGER NOT NULL, tx_id TEXT, created_at TEXT NOT NULL);
  INSERT OR IGNORE INTO categories (id, name, icon, basket_id, kind, spending, sort) VALUES
    ('savings','Savings','piggy-bank',NULL,'expense',0,103),
    ('debts','Debts','hand-coins',NULL,'expense',0,104);
  `,
  `
  CREATE TABLE IF NOT EXISTS snapshots (period_start TEXT PRIMARY KEY, net_worth INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS challenges (id TEXT PRIMARY KEY, text TEXT NOT NULL, category_id TEXT, max_amount INTEGER, max_count INTEGER, start_date TEXT NOT NULL, end_date TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS carry (id TEXT PRIMARY KEY, period_start TEXT NOT NULL, basket_id TEXT, amount INTEGER NOT NULL);
  INSERT OR IGNORE INTO categories (id, name, icon, basket_id, kind, spending, sort) VALUES ('untracked','Untracked','circle-help',NULL,'expense',1,99);
  `,
  `
  ALTER TABLE goal_moves ADD COLUMN tx_id TEXT;
  ALTER TABLE inv_entries ADD COLUMN tx_id TEXT;
  ALTER TABLE debts ADD COLUMN tx_id TEXT;
  `,
  // One row per card, automatic payment, goal, debt and entry (engine/core.ts). The tables above are no longer written:
  // convert.ts reads them once, and again when an older backup is restored.
  `
  CREATE TABLE IF NOT EXISTS items (kind TEXT NOT NULL, id TEXT NOT NULL, sort INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (kind, id));
  `,
];

export const migrate = (db: SQLiteDatabase) => serial(() => migrateNow(db));

async function migrateNow(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (
    version >= 2 &&
    !(await db.getFirstAsync("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'goals'"))
  ) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(STEPS[1]);
      await addPlanDeltaColumn(db);
    });
  }
  for (let v = version; v < STEPS.length; v++) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(STEPS[v]);
      if (v === 1) await addPlanDeltaColumn(db);
      await db.execAsync(`PRAGMA user_version = ${v + 1}`);
    });
  }
}

async function addPlanDeltaColumn(db: SQLiteDatabase) {
  const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(transactions)');
  if (!cols.some((c) => c.name === 'plan_delta'))
    await db.execAsync('ALTER TABLE transactions ADD COLUMN plan_delta INTEGER');
}
