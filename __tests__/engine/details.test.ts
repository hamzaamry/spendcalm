import { expect, test } from '@jest/globals';
import { expiry, groups, looksRight, network, readDetails } from '../../src/engine/details';

test('card number, date and code', () => {
  expect(groups('4242424242424242')).toBe('4242 4242 4242 4242');
  expect(['4242', '5555', '2221', '6011'].map(network)).toEqual(['visa', 'mastercard', 'mastercard', '']);
  expect(groups('4242 42')).toBe('4242 42');
  expect([expiry('1'), expiry('12'), expiry('123'), expiry('12/28'), expiry('12/')]).toEqual([
    '1',
    '12',
    '12/3',
    '12/28',
    '12',
  ]);
  expect([looksRight('4242 4242 4242 4242'), looksRight('4242 4242 4242 4243')]).toEqual([true, false]);
  expect(readDetails({ num: '4242 4242 4242 4242', exp: '1228', cvc: '123' })).toEqual({
    num: '4242424242424242',
    exp: '12/28',
    cvc: '123',
  });
  expect(readDetails({ num: '4242 4242 4242 4242', exp: '', cvc: '' }).exp).toBe('');
  for (const bad of [{ num: '4242' }, { exp: '13/28' }, { exp: '12/2' }, { cvc: '12' }])
    expect(() => readDetails({ num: '4242424242424242', exp: '12/28', cvc: '123', ...bad })).toThrow();
});
