import { expect, test } from '@jest/globals';
import { formatTND, parseAmount } from '../../src/engine/money';

test('formatTND', () => {
  expect(formatTND(1234500)).toBe('1,234.500');
  expect(formatTND(-3000)).toBe('−3.000');
  expect(formatTND(0)).toBe('0.000');
  expect(formatTND(1234500, { decimals: false })).toBe('1,234');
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
