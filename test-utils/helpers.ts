import type { SQLiteDatabase } from 'expo-sqlite';
import { emptyState, Money, type Move, type State, type Tx } from '../src/engine/core';

const { DatabaseSync } = require('node:sqlite');
/** Real SQLite (Node's built-in) behind the few expo-sqlite methods the app uses. */
export function openDb(file = ':memory:') {
  const raw = new DatabaseSync(file);
  const params = (p: unknown[]) => (p.length === 1 && Array.isArray(p[0]) ? (p[0] as unknown[]) : p);
  return {
    execAsync: async (sql: string) => raw.exec(sql),
    runAsync: async (sql: string, ...p: unknown[]) => raw.prepare(sql).run(...params(p)),
    getAllAsync: async (sql: string, ...p: unknown[]) =>
      raw
        .prepare(sql)
        .all(...params(p))
        .map((r: object) => ({ ...r })),
    getFirstAsync: async (sql: string, ...p: unknown[]) => {
      const r = raw.prepare(sql).get(...params(p));
      return r ? { ...r } : null;
    },
    withTransactionAsync: async (fn: () => Promise<void>) => {
      raw.exec('BEGIN');
      try {
        await fn();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  } as unknown as SQLiteDatabase;
}

export const T = (m: number) => m / 1000 + 'TND';
export const K = (x: number) => Math.round(x * 1000);

/** The numbers of the design mock: 3 January 2027, salary on the 25th, 550TND free, 17TND left today. */
export function demo(): Money {
  const s: State = {
    ...emptyState('2027-01-03'),
    end: '2027-01-24',
    starts: ['2026-11-25', '2026-12-25'],
    payDay: 25,
    salary: K(2000),
    loose: 0,
    cats: ['Transport', 'Clothes', 'Health', 'Bill', 'Other'],
  };
  s.cards = [
    { id: '1', name: 'Attijari', bal: K(1297.5), col: 0, type: 'normal' },
    { id: '2', name: 'Pluxee', bal: K(120), col: 1, type: 'food' },
    { id: '3', name: 'Savings', bal: 0, col: 2, type: 'save' },
  ];
  s.jobs = [
    { id: '14', name: 'Going out & fun', amt: K(100), kind: 'basket', from: '', held: K(65) },
    { id: '15', name: 'Groceries & food', amt: K(200), kind: 'basket', from: '', held: K(157.5) },
    { id: '11', name: 'Rent', amt: K(500), kind: 'out', freq: 'month', day: 5, from: '1', held: 0 },
    { id: '12', name: 'Internet', amt: K(45), kind: 'out', freq: 'month', day: 10, from: '1', held: 0 },
    {
      id: '13',
      name: 'Electricity & water',
      amt: K(50),
      kind: 'pot',
      from: '1',
      limit: K(150),
      held: K(100),
    },
  ];
  s.goals = [
    { id: '21', name: 'Car', saved: K(1400), target: K(5000), by: '2028-07-01' },
    { id: '22', name: 'Trip', saved: K(900), target: K(1500), by: '2027-07-01' },
  ];
  s.debts = [
    { id: '31', dir: 'owe', name: 'Sami', total: K(120), left: K(80) },
    { id: '32', dir: 'owed', name: 'Ines', total: K(40), left: K(40) },
  ];
  const rows: [string, string, number, string, string?][] = [
    ['2027-01-03', 'Transport', 8, '1'],
    ['2027-01-02', 'Groceries & food', 42.5, '1', '15'],
    ['2027-01-01', 'Going out & fun', 35, '1', '14'],
    ['2026-12-30', 'Groceries & food', 28.35, '2'],
    ['2026-12-28', 'Clothes', 60, '1'],
    ['2026-12-21', 'Going out & fun', 85, '1'],
    ['2026-12-20', 'Groceries & food', 110, '1'],
    ['2026-12-16', 'Bill', 140, '1'],
  ];
  s.tx = rows.map(([d, w, a, c, bk], i): Tx => ({
    id: `t${i}`,
    n: rows.length - i,
    d,
    w,
    a: K(a),
    k: 'pay',
    src: `c:${c}`,
    ...(bk && { bk }),
    mv: [...(bk ? [[`p:${bk}`, -K(a)] as Move] : []), [`c:${c}`, -K(a)]],
  }));
  s.seq = rows.length;
  return new Money(s);
}
