import type { Debt } from '../../engine/debts';

export const SCHEDULES = [{ label: 'Next month', value: 'next' }, { label: 'Over 3 months', value: '3' }, { label: 'Over 6 months', value: '6' }];
export const toSchedule = (v: string): Debt['schedule'] => (v === 'none' ? { kind: 'none' } : v === 'next' ? { kind: 'next' } : { kind: 'months', n: Number(v) });
