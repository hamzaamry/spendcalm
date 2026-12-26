import { expect, test } from '@jest/globals';
import { debtRemaining, debtState, installmentDue, type Debt } from '../../src/engine/debts';

const period = { start: '2027-01-25', end: '2027-02-24' };
const d = (o: Partial<Debt>): Debt => ({ id: 'd', kind: 'owe', person: 'Alex', goalId: null, amount: 500_000, accountId: 'main', lock: true, schedule: { kind: 'next' }, startDate: '2026-12-26', ...o });

test('installmentDue', () => {
  expect(installmentDue({ debt: d({}), paidTotal: 0, paidThisPeriod: 0, period })).toBe(500_000);
  expect(installmentDue({ debt: d({ startDate: '2027-01-30' }), paidTotal: 0, paidThisPeriod: 0, period })).toBe(0); // borrowed this period
  expect(installmentDue({ debt: d({}), paidTotal: 300_000, paidThisPeriod: 300_000, period })).toBe(200_000);
  expect(installmentDue({ debt: d({ amount: 1_000_000, schedule: { kind: 'months', n: 3 } }), paidTotal: 0, paidThisPeriod: 0, period })).toBe(333_334);
  expect(installmentDue({ debt: d({ amount: 1_000_000, schedule: { kind: 'months', n: 3 } }), paidTotal: 666_668, paidThisPeriod: 0, period })).toBe(333_332); // last one capped
  expect(installmentDue({ debt: d({ kind: 'owed' }), paidTotal: 0, paidThisPeriod: 0, period })).toBe(0);
  expect(installmentDue({ debt: d({ schedule: { kind: 'none' } }), paidTotal: 0, paidThisPeriod: 0, period })).toBe(0);
  expect(installmentDue({ debt: d({}), paidTotal: 500_000, paidThisPeriod: 0, period })).toBe(0); // repaid
});

test('debtRemaining', () => {
  expect(debtRemaining(d({}), 200_000)).toBe(300_000);
  expect(debtRemaining(d({}), 900_000)).toBe(0);
});

test('debtState: other debts ignored, reservation survives payment', () => {
  const pay = (debtId: string, date: string, amount: number) => ({ debtId, date, amount });
  const pays = [pay('d', '2027-01-10', 100_000), pay('d', '2027-02-01', 150_000), pay('other', '2027-02-01', 999)];
  expect(debtState(d({}), pays, period)).toMatchObject({ paidTotal: 250_000, paidThisPeriod: 150_000, remaining: 250_000, due: 250_000, reserved: 400_000 });
  expect(debtState(d({ lock: false }), pays, period)).toMatchObject({ due: 250_000, reserved: 0 });
});
