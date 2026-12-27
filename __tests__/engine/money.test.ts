import { expect, test } from '@jest/globals';
import { formatTND, parseAmount, parseBalance } from '../../src/engine/money';
import { isValidDate } from '../../src/engine/period';

test('formatTND', () => {
  expect([13200, 13000, 1234500, 12345, 0, -3000, 50].map(formatTND)).toEqual([
    '13.2',
    '13',
    '1,234.5',
    '12.345',
    '0',
    '-3',
    '0.05',
  ]);
});

test('parseAmount', () => {
  expect(parseAmount('12,5')).toBe(12500);
  expect(parseAmount('12.500')).toBe(12500);
  expect(parseAmount(' 7 ')).toBe(7000);
  expect(parseAmount('0.0005')).toBeNull();
  expect(parseAmount('')).toBeNull();
  expect(parseAmount('0')).toBeNull();
  expect(parseAmount('-5')).toBeNull();
  expect(parseAmount('abc')).toBeNull();
  expect(parseAmount('1.2.3')).toBeNull();
});

test('grouped thousands and balances', () => {
  expect(parseAmount('3,200.000')).toBe(3_200_000);
  expect(parseAmount('1,234,567')).toBe(1_234_567_000);
  expect(parseAmount('3,200')).toBeNull(); // 3200 or 3.2? never guess
  expect(parseAmount('12,5')).toBe(12_500);
  expect(parseAmount('0,500')).toBe(500);
  expect(parseBalance('0')).toBe(0);
  expect(parseBalance('-12.5')).toBe(-12_500);
  expect(parseBalance('abc')).toBeNull();
  expect(isValidDate('2028-02-29')).toBe(true);
  expect(isValidDate('2026-13-45')).toBe(false);
});
