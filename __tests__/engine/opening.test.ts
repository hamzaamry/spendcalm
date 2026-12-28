import { expect, test } from '@jest/globals';
import { opening } from '../../src/engine/opening';

test('the card wakes up once a day, and its pieces land the other times', () => {
  expect(opening(undefined, '2026-12-28')).toBe('wakes');
  expect(opening('2026-12-27', '2026-12-28')).toBe('wakes');
  expect(opening('2026-12-28', '2026-12-28')).toBe('lands');
});

test('coming back to an open app only plays on a new day', () => {
  expect(opening('2026-12-28', '2026-12-28', true)).toBeNull();
  expect(opening('2026-12-27', '2026-12-28', true)).toBe('wakes');
});
