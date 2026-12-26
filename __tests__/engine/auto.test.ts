import { expect, test } from '@jest/globals';
import { dueAutoEntries, dueBillPayments, dueIncomeConfirmations, type Bill, type Rule } from '../../src/engine/auto';
import type { Tx } from '../../src/engine/plan';

const rules: Rule[] = [
  { id: 'coffee', name: 'Coffee', amount: 3_000, categoryId: 'cat-coffee', accountId: 'main', schedule: { kind: 'office_days' }, active: true },
  { id: 'taxi', name: 'Taxi', amount: 8_000, categoryId: 'cat-transport', accountId: 'main', schedule: { kind: 'office_days' }, active: true },
  { id: 'off', name: 'Old', amount: 1_000, categoryId: 'x', accountId: 'main', schedule: { kind: 'office_days' }, active: false },
];
const withIds = (xs: Omit<Tx, 'id'>[]): Tx[] => xs.map((x, i) => ({ ...x, id: String(i) }));

test('office-day rules, no duplicates (review focus 3)', () => {
  const first = dueAutoEntries({ from: '2026-12-21', to: '2026-12-27', rules, officeDays: [1, 2, 4], existing: [] });
  expect(first).toHaveLength(6);
  expect(new Set(first.map((t) => t.date))).toEqual(new Set(['2026-12-21', '2026-12-22', '2026-12-24']));
  expect(first[0]).toMatchObject({ status: 'pending', source: 'auto', type: 'expense' });
  expect(dueAutoEntries({ from: '2026-12-21', to: '2026-12-27', rules, officeDays: [1, 2, 4], existing: withIds(first) })).toEqual([]);
});

test('gap of unopened days is backfilled once', () => {
  const mon = dueAutoEntries({ from: '2026-12-21', to: '2026-12-21', rules, officeDays: [1, 2, 4], existing: [] });
  const rest = dueAutoEntries({ from: '2026-12-21', to: '2026-12-24', rules, officeDays: [1, 2, 4], existing: withIds(mon) });
  expect(rest.map((t) => t.date).sort()).toEqual(['2026-12-22', '2026-12-22', '2026-12-24', '2026-12-24']);
});

test('monthly rule clamps day', () => {
  const r: Rule = { ...rules[0], id: 'gym', schedule: { kind: 'monthly', day: 31 } };
  expect(dueAutoEntries({ from: '2027-02-01', to: '2027-02-28', rules: [r], officeDays: [], existing: [] }).map((t) => t.date)).toEqual(['2027-02-28']);
});

const netflix: Bill = { id: 'nf', name: 'Netflix', amount: 20_000, dueDay: 28, accountId: 'main', isSub: true, autopay: true, active: true };
test('bill auto-pay', () => {
  const pay = dueBillPayments({ from: '2026-12-25', to: '2027-01-24', bills: [netflix], existing: [], billsCategoryId: 'bills' });
  expect(pay).toEqual([{ date: '2026-12-28', amount: 20_000, type: 'expense', accountId: 'main', categoryId: 'bills', status: 'confirmed', source: 'bill', billId: 'nf', note: 'Netflix' }]);
  expect(dueBillPayments({ from: '2026-12-25', to: '2027-01-24', bills: [netflix], existing: withIds(pay), billsCategoryId: 'bills' })).toEqual([]);
  expect(dueBillPayments({ from: '2027-02-01', to: '2027-02-28', bills: [{ ...netflix, dueDay: 31 }], existing: [], billsCategoryId: 'bills' })[0].date).toBe('2027-02-28');
  expect(dueBillPayments({ from: '2026-12-25', to: '2027-01-24', bills: [{ ...netflix, autopay: false }], existing: [], billsCategoryId: 'bills' })).toEqual([]);
});

test('income confirmations', () => {
  const sources = [{ id: 'sal', name: 'Salary', amount: 3_000_000, day: 25, accountId: 'main' }];
  expect(dueIncomeConfirmations({ from: '2026-12-25', to: '2026-12-26', sources, existing: [] }))
    .toEqual([{ sourceId: 'sal', date: '2026-12-25', amount: 3_000_000 }]);
  const got: Tx = { id: '1', date: '2026-12-25', amount: 3_000_000, type: 'income', accountId: 'main', status: 'confirmed', source: 'regular_income', incomeId: 'sal' };
  expect(dueIncomeConfirmations({ from: '2026-12-25', to: '2026-12-26', sources, existing: [got] })).toEqual([]);
});
