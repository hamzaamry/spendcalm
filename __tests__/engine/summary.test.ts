import { expect, test } from '@jest/globals';
import { CLAUDE_PROMPT, claudeSummary, type SummaryInput } from '../../src/engine/summary';

const input: SummaryInput = {
  period: { start: '2026-12-25', end: '2027-01-24' },
  income: 3_600_000,
  plan: { bills: 830_000, savings: 350_000, debts: 0, spending: 2_420_000 },
  spent: { daily: 1_200_000, baskets: [{ name: 'Groceries', budget: 300_000, spent: 280_000 }] },
  categories: [{ name: 'Delivery', total: 140_000, count: 9 }],
  weekdayAvg: [40_000, 30_000, 35_000, 30_000, 60_000, 90_000, 20_000],
  batch: { days: 30, nowPerDay: 20_000, savingPerDay: 10_000, savingSoFar: 300_000 },
  goals: [{ name: 'MacBook', saved: 1_250_000, target: 2_500_000, status: 'on track' }],
  debts: { owe: 200_000, owed: 50_000 },
  netWorth: [{ start: '2026-11-25', value: 6_000_000 }, { start: '2026-12-25', value: 6_400_000 }],
  challenge: { text: 'Delivery ≤ 2 per week', met: true },
};

test('claudeSummary', () => {
  const s = claudeSummary(input);
  expect(s.startsWith(CLAUDE_PROMPT + '\n\n')).toBe(true);
  expect(s).toContain('Delivery 9× · 140.000');
  expect(s).toContain('Last challenge: Delivery ≤ 2 per week (met)');
  expect(s).toContain('Saturday');
  expect(s).toContain('MacBook: 1,250.000 of 2,500.000 (on track)');
  expect(s).toContain('I owe 200.000 · owed to me 50.000');
  expect(s).toContain('30 days in: food 20.000/day now, saving 10.000/day vs before (300.000 saved so far)');
  expect(claudeSummary({ ...input, batch: { days: 1, nowPerDay: 105_000, savingPerDay: -65_000, savingSoFar: -65_000 } })).toContain('1 day in: food 105.000/day now, spending 65.000/day more than before (65.000 extra so far)');
  expect(claudeSummary({ ...input, challenge: { text: 'X', met: true, ongoing: true } })).toContain('Last challenge: X (on track so far)');
  expect(claudeSummary(input)).toBe(s);
  expect(claudeSummary({ ...input, batch: null, challenge: null, categories: [] })).not.toContain('Batch cooking');
});
