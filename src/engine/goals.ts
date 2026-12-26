import { dayInMonth } from './period';
import type { ISODate, Millimes } from './types';

export type PlanKind = 'months' | 'date' | 'monthly';
export type Goal = {
  id: string; name: string; icon: string; target: Millimes;
  planKind: PlanKind; planValue: string; // "12" months | "2027-06-01" | millimes per month
  monthly: Millimes; // editable suggestion
  startDate: ISODate; paused: boolean; sort: number;
};
export type GoalStatus = 'done' | 'ahead' | 'on_track' | 'at_risk' | 'paused';

const ymd = (d: ISODate) => d.split('-').map(Number) as [number, number, number];

/** Whole months from a to b (0 if b is before a). */
export function monthsBetween(a: ISODate, b: ISODate): number {
  const [ay, am, ad] = ymd(a), [by, bm, bd] = ymd(b);
  return Math.max(0, (by - ay) * 12 + (bm - am) - (bd < ad ? 1 : 0));
}

export function suggestMonthly(a: { target: Millimes; saved: Millimes; planKind: PlanKind; planValue: string; today: ISODate }): Millimes {
  const remaining = Math.max(0, a.target - a.saved);
  if (remaining === 0) return 0;
  if (a.planKind === 'monthly') return Math.max(0, Number(a.planValue) || 0);
  const months = a.planKind === 'months' ? Number(a.planValue) || 1 : monthsBetween(a.today, a.planValue);
  return Math.ceil(remaining / Math.max(1, months));
}

export function finishDate(a: { target: Millimes; saved: Millimes; monthly: Millimes; today: ISODate }): ISODate | null {
  const remaining = Math.max(0, a.target - a.saved);
  if (remaining === 0) return a.today;
  if (a.monthly <= 0) return null;
  const [y, m, d] = ymd(a.today);
  return dayInMonth(y, m + Math.ceil(remaining / a.monthly), d);
}

export function goalStatus(a: { target: Millimes; saved: Millimes; monthly: Millimes; startDate: ISODate; today: ISODate; paused: boolean; baseline?: Millimes }): GoalStatus {
  if (a.saved >= a.target) return 'done';
  if (a.paused) return 'paused';
  if (a.monthly <= 0) return 'at_risk';
  const expected = Math.min(a.target, (a.baseline ?? 0) + a.monthly * monthsBetween(a.startDate, a.today)); // baseline: money the goal started with
  if (a.saved < expected - a.monthly) return 'at_risk';
  if (a.saved >= expected + a.monthly) return 'ahead';
  return 'on_track';
}

/** Savings balance minus goal labels; negative means over-assigned. */
export const notAssigned = (balance: Millimes, goalsSaved: Millimes[]): Millimes => balance - goalsSaved.reduce((s, x) => s + x, 0);
