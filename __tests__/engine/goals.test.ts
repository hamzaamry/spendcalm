import { expect, test } from '@jest/globals';
import { finishDate, goalStatus, monthsBetween, notAssigned, suggestMonthly } from '../../src/engine/goals';

const today = '2026-12-25';
test('suggestMonthly', () => {
  expect(suggestMonthly({ target: 3_000_000, saved: 600_000, planKind: 'months', planValue: '12', today })).toBe(200_000);
  expect(suggestMonthly({ target: 1_200_000, saved: 0, planKind: 'date', planValue: '2027-06-25', today })).toBe(200_000);
  expect(suggestMonthly({ target: 1_200_000, saved: 0, planKind: 'date', planValue: '2026-11-01', today })).toBe(1_200_000); // past date
  expect(suggestMonthly({ target: 1_200_000, saved: 0, planKind: 'date', planValue: '2027-01-10', today })).toBe(1_200_000); // this month
  expect(suggestMonthly({ target: 1_000_000, saved: 0, planKind: 'monthly', planValue: '250000', today })).toBe(250_000);
  expect(suggestMonthly({ target: 1_000_000, saved: 1_200_000, planKind: 'months', planValue: '6', today })).toBe(0); // done
  expect(suggestMonthly({ target: 1_000_000, saved: 0, planKind: 'months', planValue: '3', today })).toBe(333_334);
});

test('finishDate', () => {
  expect(finishDate({ target: 1_000_000, saved: 0, monthly: 250_000, today })).toBe('2027-04-25');
  expect(finishDate({ target: 1_000_000, saved: 0, monthly: 0, today })).toBeNull();
  expect(finishDate({ target: 1_000_000, saved: 1_000_000, monthly: 0, today })).toBe(today);
});

test('monthsBetween', () => {
  expect(monthsBetween('2026-12-25', '2027-06-25')).toBe(6);
  expect(monthsBetween('2026-12-25', '2027-06-24')).toBe(5);
  expect(monthsBetween('2026-12-25', '2026-11-01')).toBe(0);
});

test('goalStatus', () => {
  const base = { target: 2_400_000, monthly: 200_000, startDate: '2026-09-25', today, paused: false };
  // 3 months in → expected 600
  expect(goalStatus({ ...base, saved: 600_000 })).toBe('on_track');
  expect(goalStatus({ ...base, saved: 350_000 })).toBe('at_risk');
  expect(goalStatus({ ...base, saved: 800_000 })).toBe('ahead');
  expect(goalStatus({ ...base, saved: 2_400_000 })).toBe('done');
  expect(goalStatus({ ...base, saved: 100_000, paused: true })).toBe('paused');
  expect(goalStatus({ ...base, saved: 100_000, monthly: 0 })).toBe('at_risk');
  // new goal that started with 1,000: on track, not ahead
  expect(goalStatus({ ...base, startDate: today, saved: 1_000_000, baseline: 1_000_000 })).toBe('on_track');
  expect(goalStatus({ ...base, saved: 1_600_000, baseline: 1_000_000 })).toBe('on_track');
});

test('notAssigned', () => {
  expect(notAssigned(5_000_000, [1_250_000, 2_000_000])).toBe(1_750_000);
});
