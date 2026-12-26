import type { batchCooking } from './insights';
import { formatTND as f } from './money';
import type { ISODate, Millimes } from './types';

export const CLAUDE_PROMPT =
  'Here is my last month of personal finances (TND). Coach me on my spending habits in a calm, practical way, and propose ONE concrete challenge for next month with a measurable rule (a category plus a max amount or a max count).';

/** No notes and no people's names by construction: the type has no field for them. */
export type SummaryInput = {
  period: { start: ISODate; end: ISODate };
  income: Millimes;
  plan: { bills: Millimes; savings: Millimes; debts: Millimes; spending: Millimes };
  spent: { daily: Millimes; baskets: { name: string; budget: Millimes; spent: Millimes }[] };
  categories: { name: string; total: Millimes; count: number }[];
  weekdayAvg: Millimes[]; // Monday first
  batch: ReturnType<typeof batchCooking>;
  goals: { name: string; saved: Millimes; target: Millimes; status: string }[];
  debts: { owe: Millimes; owed: Millimes };
  netWorth: { start: ISODate; value: Millimes }[];
  challenge: { text: string; met: boolean | null; ongoing?: boolean } | null;
};

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function claudeSummary(s: SummaryInput): string {
  const lines = [CLAUDE_PROMPT, '', `Period: ${s.period.start} to ${s.period.end}`, ''];
  lines.push('Income & plan', `Income ${f(s.income)} · bills ${f(s.plan.bills)} · savings ${f(s.plan.savings)} · debts ${f(s.plan.debts)} · spending money ${f(s.plan.spending)}`, '');
  const dailyPlan = s.plan.spending - s.spent.baskets.reduce((x, b) => x + b.budget, 0);
  lines.push('Spending money (plan → spent)', `Daily ${f(Math.max(0, dailyPlan))} → ${f(s.spent.daily)}`, ...s.spent.baskets.map((b) => `${b.name} ${f(b.budget)} → ${f(b.spent)}`), '');
  if (s.categories.length) lines.push('Top categories', ...s.categories.slice(0, 8).map((c) => `${c.name} ${c.count}× · ${f(c.total)}`), '');
  lines.push('Average spending by weekday', ...s.weekdayAvg.map((v, i) => `${DAYS[i]} ${f(v)}`), '');
  if (s.batch) {
    const b = s.batch;
    const more = b.savingPerDay < 0;
    lines.push('Batch cooking', `${b.days} ${b.days === 1 ? 'day' : 'days'} in: food ${f(b.nowPerDay)}/day now, ${more ? 'spending' : 'saving'} ${f(Math.abs(b.savingPerDay))}/day ${more ? 'more than' : 'vs'} before (${f(Math.abs(b.savingSoFar))} ${more ? 'extra' : 'saved'} so far)`, '');
  }
  if (s.goals.length) lines.push('Goals', ...s.goals.map((g) => `${g.name}: ${f(g.saved)} of ${f(g.target)} (${g.status})`), '');
  lines.push('Debts', `I owe ${f(s.debts.owe)} · owed to me ${f(s.debts.owed)}`, '');
  if (s.netWorth.length) lines.push('Net worth by month', ...s.netWorth.map((n) => `${n.start}: ${f(n.value)}`), '');
  if (s.challenge) lines.push(`Last challenge: ${s.challenge.text} (${s.challenge.met === null ? 'no rule' : s.challenge.ongoing ? (s.challenge.met ? 'on track so far' : 'over the limit so far') : s.challenge.met ? 'met' : 'not met'})`);
  return lines.join('\n').trimEnd();
}
