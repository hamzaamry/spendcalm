import { addDays, daysBetween } from './period';
import type { Basket, Category, Tx } from './plan';
import type { ISODate, Millimes, Period } from './types';

export type Challenge = {
  id: string; text: string; categoryId: string | null; maxAmount: Millimes | null; maxCount: number | null; startDate: ISODate; endDate: ISODate;
};

/** Spending txs (same meaning as spentByBucket) dated in [from, to]. */
function spending(txs: Tx[], cats: Category[], from: ISODate, to: ISODate) {
  const byId = new Map(cats.map((c) => [c.id, c]));
  return txs.filter((t) => t.type === 'expense' && t.date >= from && t.date <= to && !!(t.categoryId && byId.get(t.categoryId)?.spending));
}

/** 0 = Monday … 6 = Sunday. */
const weekday = (d: ISODate) => {
  const [y, m, day] = d.split('-').map(Number);
  return (new Date(y, m - 1, day).getDay() + 6) % 7;
};

export function weekdayTotals(txs: Tx[], cats: Category[], from: ISODate, to: ISODate) {
  const totals = [0, 0, 0, 0, 0, 0, 0];
  const days = [0, 0, 0, 0, 0, 0, 0];
  for (let d = from; d <= to; d = addDays(d, 1)) days[weekday(d)]++;
  for (const t of spending(txs, cats, from, to)) totals[weekday(t.date)] += t.amount;
  return { totals, avg: totals.map((x, i) => (days[i] ? Math.round(x / days[i]) : 0)) };
}

/** Cumulative spending per day vs a straight-line plan. */
export function paceSeries(txs: Tx[], cats: Category[], period: Period, spendingPlan: Millimes, upTo: ISODate) {
  const periodDays = daysBetween(period.start, period.end) + 1;
  const plan = Array.from({ length: periodDays }, (_, i) => Math.round((spendingPlan * (i + 1)) / periodDays));
  const byDate: Record<ISODate, Millimes> = {};
  for (const t of spending(txs, cats, period.start, upTo)) byDate[t.date] = (byDate[t.date] ?? 0) + t.amount;
  const actual: Millimes[] = [];
  let sum = 0;
  for (let d = period.start; d <= upTo && d <= period.end; d = addDays(d, 1)) actual.push((sum += byDate[d] ?? 0));
  return { actual, plan };
}

export function categoryTotals(txs: Tx[], cats: Category[], from: ISODate, to: ISODate) {
  const out = new Map<string, { categoryId: string; total: Millimes; count: number }>();
  for (const t of spending(txs, cats, from, to)) {
    const r = out.get(t.categoryId!) ?? { categoryId: t.categoryId!, total: 0, count: 0 };
    r.total += t.amount; r.count++;
    out.set(t.categoryId!, r);
  }
  return [...out.values()].sort((a, b) => b.total - a.total);
}

export function accountTotals(txs: Tx[], cats: Category[], from: ISODate, to: ISODate) {
  const out: Record<string, Millimes> = {};
  for (const t of spending(txs, cats, from, to)) out[t.accountId] = (out[t.accountId] ?? 0) + t.amount;
  return out;
}

/** Food per day since batch cooking started vs the "before" estimate. Any account counts. */
export function batchCooking(a: { txs: Tx[]; foodIds: string[]; start: ISODate; today: ISODate; beforePerDay: Millimes }) {
  if (a.today < a.start) return null;
  const days = daysBetween(a.start, a.today) + 1;
  const food = a.txs.filter((t) => t.type === 'expense' && t.date >= a.start && t.date <= a.today && a.foodIds.includes(t.categoryId ?? ''))
    .reduce((s, t) => s + t.amount, 0);
  const nowPerDay = Math.round(food / days);
  const savingPerDay = a.beforePerDay - nowPerDay;
  return { days, nowPerDay, savingPerDay, savingSoFar: savingPerDay * days };
}

export function challengeProgress(c: Challenge, txs: Tx[]) {
  const hits = c.categoryId ? txs.filter((t) => t.type === 'expense' && t.categoryId === c.categoryId && t.date >= c.startDate && t.date <= c.endDate) : [];
  const amount = hits.reduce((s, t) => s + t.amount, 0);
  const count = hits.length;
  const hasRule = !!c.categoryId && (c.maxAmount != null || c.maxCount != null);
  const met = hasRule ? (c.maxAmount == null || amount <= c.maxAmount) && (c.maxCount == null || count <= c.maxCount) : null;
  return { amount, count, met };
}

/** What's left of Daily and each basket at month end; basket overspend comes out of Daily. Never negative. */
export function leftover(a: { daily: Millimes; dailySpent: Millimes; baskets: Basket[]; byBasket: Record<string, Millimes> }) {
  const over = a.baskets.reduce((s, b) => s + Math.max(0, (a.byBasket[b.id] ?? 0) - b.budget), 0);
  const daily = Math.max(0, a.daily - a.dailySpent - over);
  const baskets = a.baskets.map((b) => ({ basketId: b.id, amount: Math.max(0, b.budget - (a.byBasket[b.id] ?? 0)) }));
  return { daily, baskets, total: daily + baskets.reduce((s, b) => s + b.amount, 0) };
}

/** Leftover is planned money (the salary may not have arrived): a goal only gets what the account really holds, the rest stays spendable. */
export function leftoverToGoal(leftover: Millimes, accountBalance: Millimes) {
  const toGoal = Math.max(0, Math.min(leftover, accountBalance));
  return { toGoal, keep: leftover - toGoal };
}
