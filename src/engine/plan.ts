import { dayInMonth } from './period';
import type { ISODate, Millimes, Period } from './types';

export type Tx = {
  id: string; date: ISODate; amount: Millimes; type: 'expense' | 'income' | 'transfer';
  accountId: string; toAccountId?: string; categoryId?: string;
  status: 'confirmed' | 'pending'; source: 'manual' | 'auto' | 'bill' | 'regular_income';
  billId?: string; ruleId?: string; incomeId?: string; note?: string;
  planDelta?: Millimes; // added to this period's spending money (extra income, borrowing, lending)
};
export type Category = {
  id: string; name: string; icon: string; basketId: string | null; // null = Daily
  kind: 'expense' | 'income'; spending: boolean; // false for Bills/Savings/Debts system categories
  archived?: boolean;
};
export type Basket = { id: string; name: string; budget: Millimes; sort: number };
export type PlanInput = { income: Millimes; bills: Millimes; savings: Millimes; debts: Millimes; baskets: Basket[]; extra?: Millimes /* Σ planDelta this period */ };
export type Plan = PlanInput & { spending: Millimes; daily: Millimes; overAllocated: Millimes };
export type Safe = { allowance: Millimes; left: Millimes; status: 'on_track' | 'tight' | 'over' };

export function buildPlan(i: PlanInput): Plan {
  const spending = Math.max(0, i.income + (i.extra ?? 0) - i.bills - i.savings - i.debts);
  const baskets = i.baskets.reduce((s, b) => s + b.budget, 0);
  return { ...i, spending, daily: Math.max(0, spending - baskets), overAllocated: Math.max(0, baskets - spending) };
}

export function spentByBucket(txs: Tx[], cats: Category[], period: Period) {
  const byId = new Map(cats.map((c) => [c.id, c]));
  const out = { daily: 0, byBasket: {} as Record<string, Millimes>, dailyByDate: {} as Record<ISODate, Millimes> };
  for (const t of txs) {
    const c = t.categoryId ? byId.get(t.categoryId) : undefined;
    if (t.type !== 'expense' || !c?.spending || t.date < period.start || t.date > period.end) continue;
    if (c.basketId) out.byBasket[c.basketId] = (out.byBasket[c.basketId] ?? 0) + t.amount;
    else {
      out.daily += t.amount;
      out.dailyByDate[t.date] = (out.dailyByDate[t.date] ?? 0) + t.amount;
    }
  }
  return out;
}

export function safeToSpend(a: {
  dailyBudget: Millimes; dailySpentBeforeToday: Millimes; dailySpentToday: Millimes;
  basketOverspend: Millimes; daysLeft: number; periodDays: number;
}): Safe {
  const days = Math.max(1, a.daysLeft);
  const allowance = Math.max(0, Math.floor((a.dailyBudget - a.dailySpentBeforeToday - a.basketOverspend) / days));
  const remaining = allowance - a.dailySpentToday;
  const status = remaining <= 0 ? 'over' : allowance < (0.9 * a.dailyBudget) / Math.max(1, a.periodDays) ? 'tight' : 'on_track';
  return { allowance, left: Math.max(0, remaining), status };
}

export const basketOverspend = (byBasket: Record<string, Millimes>, baskets: Basket[]): Millimes =>
  baskets.reduce((s, b) => s + Math.max(0, (byBasket[b.id] ?? 0) - b.budget), 0);

export const regularIncomeTotal = (sources: { amount: Millimes }[]): Millimes =>
  sources.reduce((s, x) => s + x.amount, 0);

/** Sum of active bills whose due date (day clamped to month length) falls in [from, to]. */
export function billsDueBetween(bills: { amount: Millimes; dueDay: number; active: boolean }[], from: ISODate, to: ISODate): Millimes {
  const [fy, fm] = from.split('-').map(Number);
  let total = 0;
  for (let k = 0; dayInMonth(fy, fm + k, 1) <= to; k++) {
    for (const b of bills) {
      const due = dayInMonth(fy, fm + k, b.dueDay);
      if (b.active && due >= from && due <= to) total += b.amount;
    }
  }
  return total;
}
