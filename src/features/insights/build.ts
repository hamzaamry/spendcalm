import { accountTotals, batchCooking, categoryTotals, paceSeries, weekdayTotals } from '../../engine/insights';
import type { Category, Tx } from '../../engine/plan';
import { claudeSummary } from '../../engine/summary';
import type { useFinance } from '../../state/FinanceProvider';
import { STATUS } from '../goals/status';

type F = ReturnType<typeof useFinance>;
/** What viewPeriod returns: derived numbers for one period plus its transactions. */
export type View = Awaited<ReturnType<F['actions']['viewPeriod']>>;

/** Everything Insights and Month review show for one period, plus the Copy-for-Claude text. */
export function buildInsights(f: F, v: View, prev: View | null) {
  const cats: Category[] = f.data.categories;
  const name = (id: string) => cats.find((c) => c.id === id)?.name ?? 'Other';
  const upTo = v.today; // last day counted (today for the current period)
  const txs: Tx[] = v.txs;
  const spentTotal = v.spent.daily + Object.values(v.spent.byBasket).reduce((s, x) => s + x, 0);
  const saved = v.goals.reduce((s, g) => s + g.contributedThisPeriod, 0) + v.investments.reduce((s, i) => s + i.contributedThisPeriod, 0);
  const weekday = weekdayTotals(txs, cats, v.period.start, upTo);
  const pace = paceSeries(txs, cats, v.period, v.plan.spending, upTo);
  const categories = categoryTotals(txs, cats, v.period.start, upTo).map((c) => ({ ...c, name: name(c.categoryId) }));
  const prevCats = prev ? Object.fromEntries(categoryTotals(prev.txs, cats, prev.period.start, prev.period.end).map((c) => [c.categoryId, c.total])) : {};
  const byAccount = accountTotals(txs, cats, v.period.start, upTo);
  const s = f.data.settings;
  // batch cooking reads all loaded txs of this period; "so far" spans the period since start
  const batch = s.batch_start && Number(s.batch_before_per_day)
    ? batchCooking({ txs, foodIds: ['food', 'groceries'], start: s.batch_start > v.period.start ? s.batch_start : v.period.start, today: upTo, beforePerDay: Number(s.batch_before_per_day) })
    : null;
  const lastChallenge = v.challenges.find((c) => c.startDate <= v.period.end) ?? null;
  const netWorth = [...f.data.snapshots.map((x) => ({ start: x.periodStart, value: x.netWorth })), { start: f.period.start, value: f.netWorth }];

  const summary = claudeSummary({
    period: v.period,
    income: v.plan.income + (v.plan.extra ?? 0),
    plan: { bills: v.plan.bills, savings: v.plan.savings, debts: v.plan.debts, spending: v.plan.spending },
    spent: { daily: v.spent.daily, baskets: v.baskets.map((b) => ({ name: b.name, budget: b.budget, spent: v.spent.byBasket[b.id] ?? 0 })) },
    categories: categories.map((c) => ({ name: c.name, total: c.total, count: c.count })),
    weekdayAvg: weekday.avg,
    batch,
    goals: v.goals.map((g) => ({ name: g.name, saved: g.saved, target: g.target, status: STATUS[g.status][0].toLowerCase() })),
    debts: { owe: v.debts.filter((x) => x.kind !== 'owed').reduce((a, x) => a + x.remaining, 0), owed: v.debts.filter((x) => x.kind === 'owed').reduce((a, x) => a + x.remaining, 0) },
    netWorth,
    challenge: lastChallenge ? { text: lastChallenge.text, met: lastChallenge.progress.met, ongoing: lastChallenge.endDate > v.today } : null,
  });

  return { spentTotal, saved, weekday, pace, categories, prevCats, byAccount, batch, netWorth, summary };
}
