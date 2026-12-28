import type { SQLiteDatabase } from 'expo-sqlite';
import { emptyState, LISTS, type Meta, type State } from '../engine/core';
import type { ISODate } from '../engine/types';
import { convertOld } from './convert';
import { serial } from './lock';

type Row = Record<string, any>;
const tx = (db: SQLiteDatabase, fn: () => Promise<void>) => serial(() => db.withTransactionAsync(fn));

export async function getSettings(db: SQLiteDatabase): Promise<Record<string, string>> {
  return Object.fromEntries(
    (
      await db.getAllAsync<{ key: string; value: string }>(
        "SELECT key, value FROM settings WHERE key != 'state'",
      )
    ).map((r) => [r.key, r.value]),
  );
}
export const setSetting = (db: SQLiteDatabase, key: string, value: string) =>
  db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);

const split = ({ cards, jobs, goals, debts, tx: entries, ...meta }: State) => ({
  meta,
  lists: { cards, jobs, goals, debts, tx: entries },
});

/** Writes only what changed. Unchanged entries are the same object, so 20,000 of them cost nothing. */
async function write(db: SQLiteDatabase, old: State | null, next: State) {
  const a = old && split(old);
  const b = split(next);
  const meta = JSON.stringify(b.meta);
  if (!a || JSON.stringify(a.meta) !== meta) await setSetting(db, 'state', meta);
  for (const kind of LISTS) {
    const was = new Map<string, { x: object; sort: number }>(
      (a?.lists[kind] ?? []).map((x, i) => [x.id, { x, sort: 'n' in x ? x.n : i }]),
    );
    for (const [i, x] of b.lists[kind].entries()) {
      const o = was.get(x.id);
      const sort = 'n' in x ? x.n : i;
      was.delete(x.id);
      if (o && o.sort === sort && (o.x === x || JSON.stringify(o.x) === JSON.stringify(x))) continue;
      await db.runAsync('INSERT OR REPLACE INTO items (kind, id, sort, data) VALUES (?, ?, ?, ?)', [
        kind,
        x.id,
        sort,
        JSON.stringify(x),
      ]);
    }
    for (const id of was.keys()) await db.runAsync('DELETE FROM items WHERE kind = ? AND id = ?', [kind, id]);
  }
}
export const save = (db: SQLiteDatabase, old: State, next: State) => tx(db, () => write(db, old, next));

async function read(db: SQLiteDatabase, today: ISODate): Promise<State | null> {
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'state'");
  if (!row) return null;
  const s = { ...emptyState(today), ...(JSON.parse(row.value) as Meta) } as State;
  for (const r of await db.getAllAsync<{ kind: (typeof LISTS)[number]; data: string }>(
    'SELECT kind, data FROM items ORDER BY sort',
  ))
    (s[r.kind] as object[])?.push(JSON.parse(r.data));
  s.tx.sort((a, b) => (a.d === b.d ? b.n - a.n : a.d < b.d ? 1 : -1));
  if (
    !s.starts.length ||
    !s.end ||
    s.tx.some((t) => !Array.isArray(t.mv)) ||
    s.cards.some((c) => !Number.isSafeInteger(c.bal))
  )
    throw new Error('This data looks damaged.');
  return s;
}
/** Reads the app's data; the first time after an update (or an older backup) it is built from the old tables. */
async function open(db: SQLiteDatabase, today: ISODate): Promise<State> {
  const s = await read(db, today);
  if (s) return s;
  const fresh = (await convertOld(db, today)) ?? emptyState(today);
  await write(db, null, fresh);
  return fresh;
}
export async function load(db: SQLiteDatabase, today: ISODate): Promise<State> {
  let s!: State;
  await tx(db, async () => {
    s = await open(db, today);
  });
  return s;
}

// ---------- backup
/** Every user table. sqlite_% and android_% are internal. */
export async function dumpAll(db: SQLiteDatabase): Promise<Record<string, Row[]>> {
  const out: Record<string, Row[]> = {};
  for (const { name } of await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'android_%'",
  ))
    out[name] = await db.getAllAsync<Row>(`SELECT * FROM ${name}`);
  return out;
}
// about this install, not the money: Android's folder access doesn't travel with a backup
const INSTALL_SETTINGS = [
  'backup_dir',
  'last_backup',
  'backup_error',
  'update_last_check',
  'update_found',
  'last_open',
];
/** Replace everything with the backup, or change nothing if any of it is unreadable. */
export async function restoreAll(
  db: SQLiteDatabase,
  tables: Record<string, Row[]>,
  today: ISODate,
): Promise<State> {
  let s!: State;
  await tx(db, async () => {
    const mine = await getSettings(db);
    const known = Object.keys(await dumpAll(db));
    for (const name of known) {
      await db.runAsync(`DELETE FROM ${name}`);
      // column names go into the SQL, so they must be ones we have
      const cols = new Set(
        (await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${name})`)).map((c) => c.name),
      );
      for (const r of tables[name] ?? []) {
        const keys = Object.keys(r);
        if (!keys.length || !keys.every((k) => cols.has(k))) throw new Error('This backup looks damaged.');
        await db.runAsync(
          `INSERT OR REPLACE INTO ${name} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
          keys.map((k) => r[k]),
        );
      }
    }
    for (const key of INSTALL_SETTINGS) await setSetting(db, key, mine[key] ?? '');
    s = await open(db, today);
  });
  return s;
}
