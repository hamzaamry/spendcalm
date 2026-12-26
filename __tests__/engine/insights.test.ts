import { expect, test } from '@jest/globals';
import { accountTotals, batchCooking, categoryTotals, challengeProgress, leftover, leftoverToGoal, paceSeries, weekdayTotals, type Challenge } from '../../src/engine/insights';
import type { Category, Tx } from '../../src/engine/plan';

const cats: Category[] = [
  { id: 'food', name: 'Food', icon: 'x', basketId: null, kind: 'expense', spending: true },
  { id: 'delivery', name: 'Delivery', icon: 'x', basketId: null, kind: 'expense', spending: true },
  { id: 'groceries', name: 'Groceries', icon: 'x', basketId: 'g', kind: 'expense', spending: true },
  { id: 'bills', name: 'Bills', icon: 'x', basketId: null, kind: 'expense', spending: false },
];
let n = 0;
const tx = (date: string, amount: number, categoryId: string, extra: Partial<Tx> = {}): Tx =>
  ({ id: String(n++), date, amount, type: 'expense', accountId: 'main', categoryId, status: 'confirmed', source: 'manual', ...extra });

test('weekdayTotals', () => {
  expect(weekdayTotals([], cats, '2026-12-21', '2026-12-27')).toEqual({ totals: [0, 0, 0, 0, 0, 0, 0], avg: [0, 0, 0, 0, 0, 0, 0] });
  const w = weekdayTotals([tx('2026-12-21', 10_000, 'food'), tx('2026-12-22', 5_000, 'bills')], cats, '2026-12-21', '2026-12-27');
  expect(w.totals[0]).toBe(10_000); // Monday
  expect(w.avg[0]).toBe(10_000);
  expect(w.totals[1]).toBe(0); // bills are not spending
  // two Mondays in range → average halves
  expect(weekdayTotals([tx('2026-12-21', 10_000, 'food')], cats, '2026-12-21', '2026-12-28').avg[0]).toBe(5_000);
});

test('paceSeries', () => {
  const p = paceSeries([tx('2026-12-25', 20_000, 'food'), tx('2026-12-27', 10_000, 'groceries')], cats, { start: '2026-12-25', end: '2027-01-24' }, 3_100_000, '2026-12-27');
  expect(p.plan.length).toBe(31);
  expect(p.plan[30]).toBe(3_100_000);
  expect(p.plan[0]).toBe(100_000);
  expect(p.actual).toEqual([20_000, 20_000, 30_000]);
});

test('categoryTotals and accountTotals', () => {
  const txs = [tx('2026-12-25', 30_000, 'delivery'), tx('2026-12-26', 20_000, 'delivery', { accountId: 'card' }), tx('2026-12-26', 40_000, 'food'), tx('2026-12-26', 750_000, 'bills'),
    tx('2026-12-26', 100_000, 'transfer', { type: 'transfer' })];
  expect(categoryTotals(txs, cats, '2026-12-25', '2027-01-24')).toEqual([
    { categoryId: 'delivery', total: 50_000, count: 2 },
    { categoryId: 'food', total: 40_000, count: 1 },
  ]);
  expect(accountTotals(txs, cats, '2026-12-25', '2027-01-24')).toEqual({ main: 70_000, card: 20_000 });
});

test('batchCooking', () => {
  const txs = [tx('2026-12-02', 150_000, 'groceries'), tx('2026-12-05', 50_000, 'food'), tx('2026-11-30', 999_000, 'food'), tx('2026-12-05', 9_000, 'delivery')];
  expect(batchCooking({ txs, foodIds: ['food', 'groceries'], start: '2026-12-01', today: '2026-12-10', beforePerDay: 30_000 }))
    .toEqual({ days: 10, nowPerDay: 20_000, savingPerDay: 10_000, savingSoFar: 100_000 });
  expect(batchCooking({ txs, foodIds: ['food'], start: '2026-12-11', today: '2026-12-10', beforePerDay: 30_000 })).toBeNull();
  expect(batchCooking({ txs: [], foodIds: ['food'], start: '2026-12-10', today: '2026-12-10', beforePerDay: 30_000 })?.days).toBe(1);
});

test('challengeProgress', () => {
  const c: Challenge = { id: 'c', text: 'Delivery ≤ 2', categoryId: 'delivery', maxAmount: null, maxCount: 2, startDate: '2026-12-25', endDate: '2027-01-24' };
  const txs = [tx('2026-12-25', 10_000, 'delivery'), tx('2026-12-26', 10_000, 'delivery'), tx('2026-12-27', 10_000, 'delivery'), tx('2026-12-20', 10_000, 'delivery')];
  expect(challengeProgress(c, txs)).toEqual({ amount: 30_000, count: 3, met: false });
  expect(challengeProgress({ ...c, maxCount: 3 }, txs).met).toBe(true);
  expect(challengeProgress({ ...c, maxCount: null, maxAmount: 25_000 }, txs).met).toBe(false);
  expect(challengeProgress({ ...c, categoryId: null, maxCount: null }, txs).met).toBeNull();
});

test('leftover', () => {
  const baskets = [{ id: 'a', name: 'A', budget: 200_000, sort: 0 }, { id: 'b', name: 'B', budget: 300_000, sort: 1 }];
  expect(leftover({ daily: 1_000_000, dailySpent: 400_000, baskets, byBasket: { a: 250_000, b: 100_000 } })).toEqual({
    daily: 550_000, baskets: [{ basketId: 'a', amount: 0 }, { basketId: 'b', amount: 200_000 }], total: 750_000,
  });
  expect(leftover({ daily: 100_000, dailySpent: 300_000, baskets: [], byBasket: {} })).toEqual({ daily: 0, baskets: [], total: 0 });
});

test('leftoverToGoal never sends more than the account holds', () => {
  expect(leftoverToGoal(300_000, 885_000)).toEqual({ toGoal: 300_000, keep: 0 });
  expect(leftoverToGoal(2_910_000, 885_000)).toEqual({ toGoal: 885_000, keep: 2_025_000 });
  expect(leftoverToGoal(300_000, -5_000)).toEqual({ toGoal: 0, keep: 300_000 });
});
