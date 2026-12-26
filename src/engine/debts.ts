import type { ISODate, Millimes, Period } from './types';

export type Debt = {
  id: string; kind: 'self' | 'owe' | 'owed'; person: string; goalId: string | null;
  amount: Millimes; accountId: string; lock: boolean;
  schedule: { kind: 'next' } | { kind: 'months'; n: number } | { kind: 'none' };
  startDate: ISODate;
  txId?: string; // the entry that created it (money borrowed or lent)
};

export const debtRemaining = (d: Debt, paid: Millimes): Millimes => Math.max(0, d.amount - paid);

/** What's still due this period. Repayments start the period after the money was borrowed. */
export function installmentDue(a: { debt: Debt; paidTotal: Millimes; paidThisPeriod: Millimes; period: Period }): Millimes {
  const { debt: d } = a;
  if (d.kind === 'owed' || d.schedule.kind === 'none' || d.startDate >= a.period.start) return 0;
  const installment = d.schedule.kind === 'next' ? d.amount : Math.ceil(d.amount / Math.max(1, d.schedule.n));
  const remainingAtPeriodStart = debtRemaining(d, a.paidTotal - a.paidThisPeriod);
  return Math.max(0, Math.min(installment, remainingAtPeriodStart) - a.paidThisPeriod);
}

/** A debt's numbers for one period, from its payments. */
export function debtState<P extends { debtId: string; date: ISODate; amount: Millimes }>(debt: Debt, allPayments: P[], period: Period) {
  const payments = allPayments.filter((p) => p.debtId === debt.id);
  const sum = (ps: P[]) => ps.reduce((s, p) => s + p.amount, 0);
  const paidTotal = sum(payments);
  const paidThisPeriod = sum(payments.filter((p) => p.date >= period.start && p.date <= period.end));
  return {
    payments, paidTotal, paidThisPeriod, remaining: debtRemaining(debt, paidTotal),
    due: installmentDue({ debt, paidTotal, paidThisPeriod, period }),
    // locked installments stay reserved for the whole period, paid or not
    reserved: debt.lock ? installmentDue({ debt, paidTotal: paidTotal - paidThisPeriod, paidThisPeriod: 0, period }) : 0,
  };
}
