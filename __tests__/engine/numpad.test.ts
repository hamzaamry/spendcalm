import { expect, test } from '@jest/globals';
import { parseAmount, pressKey } from '../../src/engine/money';

const type = (keys: string) => [...keys].reduce(pressKey, '');
test('numpad typing cannot produce an invalid amount', () => {
  expect(type('12.5')).toBe('12.5');
  expect(parseAmount(type('12.5'))).toBe(12_500);
  expect(type('1.2345')).toBe('1.234'); // 4th decimal ignored
  expect(type('1..2')).toBe('1.2');
  expect(type('.5')).toBe('0.5');
  expect(type('007')).toBe('7');
  expect(type('12⌫')).toBe('1');
  expect(parseAmount(type('0'))).toBeNull();
});
