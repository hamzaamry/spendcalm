import { expect, test } from '@jest/globals';
import { addDays, daysBetween, daysLeft, periodFor, todayISO } from '../../src/engine/period';

test('periodFor', () => {
  expect(periodFor('2026-12-26', 25)).toEqual({ start: '2026-12-25', end: '2027-01-24' });
  expect(periodFor('2026-12-24', 25)).toEqual({ start: '2026-11-25', end: '2026-12-24' });
  expect(periodFor('2027-02-28', 31)).toEqual({ start: '2027-02-28', end: '2027-03-30' });
  expect(periodFor('2027-02-27', 31)).toEqual({ start: '2027-01-31', end: '2027-02-27' });
  expect(periodFor('2027-01-05', 1)).toEqual({ start: '2027-01-01', end: '2027-01-31' });
});

test('daysLeft', () => {
  expect(daysLeft('2026-12-24', { end: '2026-12-24' })).toBe(1);
  expect(daysLeft('2026-12-25', { end: '2027-01-24' })).toBe(31);
  expect(daysLeft('2026-12-30', { end: '2026-12-24' })).toBe(1);
});

test('date helpers', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  expect(daysBetween('2026-12-25', '2027-01-24')).toBe(30);
  expect(todayISO(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
});

test('periods are contiguous for every day of 2027', () => {
  for (const day of [1, 15, 28, 29, 30, 31]) {
    for (let d = '2027-01-01'; d <= '2027-12-31'; d = addDays(d, 1)) {
      const p = periodFor(d, day);
      expect(p.start <= d && d <= p.end).toBe(true);
      expect(periodFor(addDays(p.end, 1), day).start).toBe(addDays(p.end, 1));
    }
  }
});
