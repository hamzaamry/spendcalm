import { expect, test } from '@jest/globals';
import { basketOverspend, billsDueBetween, buildPlan, regularIncomeTotal, safeToSpend, spentByBucket, type Category, type Tx } from '../../src/engine/plan';
import { daysLeft, periodFor } from '../../src/engine/period';

const baskets = [{ id: 'g', name: 'Groceries', budget: 300_000, sort: 0 }, { id: 'c', name: 'Clothes', budget: 175_000, sort: 1 }];

test('buildPlan', () => {
  const p = buildPlan({ income: 3_600_000, bills: 1_100_000, savings: 775_000, debts: 200_000, baskets });
  expect(p.spending).toBe(1_525_000);
  expect(p.daily).toBe(1_050_000);
  expect(p.overAllocated).toBe(0);
  expect(buildPlan({ income: 1_000_000, bills: 0, savings: 0, debts: 0, baskets: [{ id: 'x', name: 'X', budget: 1_200_000, sort: 0 }] }))
    .toMatchObject({ daily: 0, overAllocated: 200_000 });
  expect(buildPlan({ income: 1_000_000, bills: 0, savings: 300_000, debts: 100_000, baskets: [], extra: 200_000 })).toMatchObject({ spending: 800_000, daily: 800_000 });
  expect(buildPlan({ income: 500_000, bills: 800_000, savings: 0, debts: 0, baskets: [] })).toMatchObject({ spending: 0, daily: 0 });
});

const base = { dailySpentBeforeToday: 0, dailySpentToday: 0, basketOverspend: 0 };
test('safeToSpend', () => {
  expect(safeToSpend({ ...base, dailyBudget: 1_302_000, daysLeft: 31, periodDays: 31 })).toEqual({ allowance: 42_000, left: 42_000, status: 'on_track' });
  // overspend spreads over remaining days, stays > 0
  const next = safeToSpend({ ...base, dailyBudget: 1_302_000, dailySpentBeforeToday: 80_000, daysLeft: 30, periodDays: 31 });
  expect(next.allowance).toBeLessThan(42_000);
  expect(next.allowance).toBeGreaterThan(0);
  // basket excess reduces daily
  expect(safeToSpend({ ...base, dailyBudget: 300_000, basketOverspend: 60_000, daysLeft: 6, periodDays: 30 }).allowance).toBe(40_000);
  // exhausted: never negative
  expect(safeToSpend({ dailyBudget: 100_000, dailySpentBeforeToday: 150_000, dailySpentToday: 5_000, basketOverspend: 0, daysLeft: 3, periodDays: 30 }))
    .toEqual({ allowance: 0, left: 0, status: 'over' });
  // spent today beyond allowance → left 0, over
  expect(safeToSpend({ ...base, dailyBudget: 300_000, dailySpentToday: 15_000, daysLeft: 30, periodDays: 30 })).toEqual({ allowance: 10_000, left: 0, status: 'over' });
});

test('editing salary mid-month (review focus 4)', () => {
  const day = '2026-12-22';
  const before = safeToSpend({ ...base, dailyBudget: 900_000, daysLeft: daysLeft(day, periodFor(day, 25)), periodDays: 30 });
  const after = safeToSpend({ ...base, dailyBudget: 1_100_000, daysLeft: daysLeft(day, periodFor(day, 25)), periodDays: 30 });
  expect(after.allowance).toBeGreaterThan(before.allowance);
  const p = periodFor(day, 20);
  expect(p.end).toBe('2027-01-19');
  expect(daysLeft(day, p)).toBeGreaterThanOrEqual(1);
});

test('basketOverspend and regularIncomeTotal', () => {
  expect(basketOverspend({ g: 360_000, c: 100_000 }, baskets)).toBe(60_000);
  expect(regularIncomeTotal([{ amount: 3_000_000 }, { amount: 600_000 }])).toBe(3_600_000);
});

test('billsDueBetween', () => {
  const bills = [{ amount: 750_000, dueDay: 1, active: true }, { amount: 20_000, dueDay: 28, active: true }, { amount: 99_000, dueDay: 27, active: false }];
  expect(billsDueBetween(bills, '2026-12-26', '2027-01-24')).toBe(770_000);
  expect(billsDueBetween(bills, '2026-12-29', '2027-01-24')).toBe(750_000);
  expect(billsDueBetween([{ amount: 5_000, dueDay: 31, active: true }], '2027-02-01', '2027-02-28')).toBe(5_000);
});

test('spentByBucket', () => {
  const cats: Category[] = [
    { id: 'coffee', name: 'Coffee', icon: 'coffee', basketId: null, kind: 'expense', spending: true },
    { id: 'groc', name: 'Groceries', icon: 'cart', basketId: 'g', kind: 'expense', spending: true },
    { id: 'bills', name: 'Bills', icon: 'receipt', basketId: null, kind: 'expense', spending: false },
    { id: 'inc', name: 'Income', icon: 'wallet', basketId: null, kind: 'income', spending: false },
  ];
  const t = (o: Partial<Tx>): Tx => ({ id: Math.random().toString(), date: '2026-12-26', amount: 1000, type: 'expense', accountId: 'main', status: 'confirmed', source: 'manual', ...o });
  const txs = [
    t({ categoryId: 'coffee', amount: 3_000, status: 'pending', source: 'auto' }),
    t({ categoryId: 'groc', amount: 50_000, date: '2026-12-27' }),
    t({ type: 'transfer', toAccountId: 'ep', amount: 100_000 }),
    t({ type: 'income', categoryId: 'inc', amount: 3_000_000 }),
    t({ categoryId: 'bills', amount: 20_000, source: 'bill' }),
    t({ categoryId: 'coffee', amount: 9_000, date: '2026-12-20' }), // outside period
  ];
  expect(spentByBucket(txs, cats, { start: '2026-12-25', end: '2027-01-24' }))
    .toEqual({ daily: 3_000, byBasket: { g: 50_000 }, dailyByDate: { '2026-12-26': 3_000 } });
});
