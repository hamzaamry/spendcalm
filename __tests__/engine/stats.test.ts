import { expect, test } from '@jest/globals';
import { emptyState, Money } from '../../src/engine/core';
import {
  aboutMe,
  follow,
  forecast,
  lastWeek,
  monthView,
  months,
  savedAt,
  slices,
} from '../../src/engine/stats';
import { demo, K, T } from '../../test-utils/helpers';

test('this month against the same day last month', () => {
  const v = monthView(demo(), 0, false);
  expect([v.total / 1000, v.compared, v.start, v.end]).toEqual([173.85, true, '2026-12-25', '2027-01-24']);
  expect(v.diff / 1000).toBe(173.85); // nothing in the first ten days of last month
  expect(v.paidWith.map((x) => [x[0], x[1] / 1000])).toEqual([
    ['c:1', 145.5],
    ['c:2', 28.35],
  ]);
  expect(monthView(demo(), -1, false).total / 1000).toBe(335);
  const s = slices(demo(), v.xs);
  expect(s.map((x) => [x.name, x.v / 1000])).toEqual([
    ['Groceries & food', 70.85],
    ['Clothes', 60],
    ['Going out & fun', 35],
    ['Transport', 8],
  ]);
  expect(new Set(s.map((x) => x.col)).size).toBe(4);
});

test('a month that is gone, after restoring a shorter copy, shows this month', () => {
  const v = monthView(demo(), -3, false);
  expect([v.off, v.start, v.end]).toEqual([0, '2026-12-25', '2027-01-24']);
  expect(monthView(demo(), -1, false).off).toBe(-1);
});

test('the last 7 days count like the number on Home', () => {
  const m = demo();
  const w = lastWeek(m);
  expect(w.map((x) => [x.d.slice(5), x.v / 1000])).toEqual([
    ['12-28', 60],
    ['12-29', 0],
    ['12-30', 28.35],
    ['12-31', 0],
    ['01-01', 0],
    ['01-02', 0],
    ['01-03', 8],
  ]); // 77.5 paid from baskets is not in it
  expect(w[6].v).toBe(m.spentToday());
});

test('savings of past months are worked back from the entries', () => {
  const m = demo();
  m.transfer({ amt: K(50), from: 'c:1', to: 'g:21' }, T);
  expect([savedAt(m, '2027-01-02'), savedAt(m, m.s.date)].map((x) => x / 1000)).toEqual([2300, 2350]);
  expect(months(m).map((x) => x.saved / 1000)).toEqual([2300, 2350]);
  expect(forecast(m).pace / 1000).toBe(50);
  const d = demo();
  d.payday(d.paydaySuggestion());
  expect(months(d).at(-1)!.income / 1000).toBe(2000); // borrowed or repaid money would not count
});

test('an empty app has nothing to show, and nothing crashes', () => {
  const m = new Money(emptyState('2027-01-03'));
  expect([
    monthView(m, 0, false).total,
    follow(m, ''),
    aboutMe(m),
    forecast(m).pace,
    m.left(),
    m.usual(),
  ]).toEqual([0, null, null, 0, 0, []]);
});

test('about me', () => {
  const a = aboutMe(demo())!;
  expect([a.days, a.freeDays, a.often, a.biggest.w, a.fixed / 1000]).toEqual([
    19,
    11,
    ['Groceries & food', 3],
    'Bill',
    595,
  ]);
  expect(a.versus!.reduce((s, x) => s + x.me, 0)).toBeCloseTo(100);
});
