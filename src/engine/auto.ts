import { addDays, dayInMonth } from './period';
import type { Tx } from './plan';
import type { ISODate, Millimes } from './types';

export type Rule = {
  id: string; name: string; amount: Millimes; categoryId: string; accountId: string;
  schedule: { kind: 'office_days' } | { kind: 'monthly'; day: number }; active: boolean;
};
export type Bill = { id: string; name: string; amount: Millimes; dueDay: number; accountId: string; isSub: boolean; autopay: boolean; active: boolean };
export type IncomeSource = { id: string; name: string; amount: Millimes; day: number; accountId: string };
type NewTx = Omit<Tx, 'id'>;

const weekday = (d: ISODate) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).getDay() || 7; }; // 1=Mon..7=Sun
const ymd = (d: ISODate) => d.split('-').map(Number);

/** Every date in [from, to] where a monthly `day` (clamped to month length) lands. */
export function monthlyDates(day: number, from: ISODate, to: ISODate): ISODate[] {
  const [fy, fm] = ymd(from);
  const out: ISODate[] = [];
  for (let k = 0; dayInMonth(fy, fm + k, 1) <= to; k++) {
    const d = dayInMonth(fy, fm + k, day);
    if (d >= from && d <= to) out.push(d);
  }
  return out;
}

export function dueAutoEntries(a: { from: ISODate; to: ISODate; rules: Rule[]; officeDays: number[]; existing: Tx[] }): NewTx[] {
  const seen = new Set(a.existing.filter((t) => t.ruleId).map((t) => `${t.ruleId}|${t.date}`));
  const out: NewTx[] = [];
  for (let d = a.from; d <= a.to; d = addDays(d, 1)) {
    for (const r of a.rules) {
      if (!r.active || seen.has(`${r.id}|${d}`)) continue;
      const hit = r.schedule.kind === 'office_days'
        ? a.officeDays.includes(weekday(d))
        : monthlyDates(r.schedule.day, d, d).length > 0;
      if (hit) out.push({ date: d, amount: r.amount, type: 'expense', accountId: r.accountId, categoryId: r.categoryId, status: 'pending', source: 'auto', ruleId: r.id, note: r.name });
    }
  }
  return out;
}

/** `existing` must be the current period's transactions: a monthly bill is due once per period. */
export function dueBillPayments(a: { from: ISODate; to: ISODate; bills: Bill[]; existing: Tx[]; billsCategoryId: string }): NewTx[] {
  const paid = new Set(a.existing.map((t) => t.billId).filter(Boolean));
  return a.bills
    .filter((b) => b.active && b.autopay && !paid.has(b.id))
    .flatMap((b) => monthlyDates(b.dueDay, a.from, a.to).slice(0, 1).map((date): NewTx => ({
      date, amount: b.amount, type: 'expense', accountId: b.accountId, categoryId: a.billsCategoryId,
      status: 'confirmed', source: 'bill', billId: b.id, note: b.name,
    })));
}

/** Regular incomes due in [from, to] not yet recorded. `existing` = current period's transactions. */
export function dueIncomeConfirmations(a: { from: ISODate; to: ISODate; sources: IncomeSource[]; existing: Tx[] }) {
  const got = new Set(a.existing.map((t) => t.incomeId).filter(Boolean));
  return a.sources
    .filter((s) => !got.has(s.id))
    .flatMap((s) => monthlyDates(s.day, a.from, a.to).slice(0, 1).map((date) => ({ sourceId: s.id, date, amount: s.amount })));
}
