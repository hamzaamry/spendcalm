import { expect, test } from '@jest/globals';
import { buildBackup, parseBackup } from '../../src/engine/backup';

test('backup round-trip and validation', () => {
  const empty = Object.fromEntries(
    [
      'income_sources',
      'baskets',
      'categories',
      'bills',
      'rules',
      'transactions',
      'settings',
      'goals',
      'goal_moves',
      'investments',
      'inv_entries',
      'debts',
      'debt_payments',
      'snapshots',
      'challenges',
      'carry',
    ].map((t) => [t, []]),
  );
  const tables = { ...empty, accounts: [{ id: 'a', name: 'Main' }] };
  expect(parseBackup(buildBackup({ accounts: [] }))).toMatchObject({ ok: false }); // partial file: would wipe some tables and orphan the rest
  const text = buildBackup(tables, '2026-12-26T10:00:00Z');
  expect(parseBackup(text)).toEqual({ ok: true, tables });
  expect(parseBackup('not json')).toMatchObject({ ok: false });
  expect(parseBackup('{}')).toMatchObject({ ok: false });
  expect(parseBackup(JSON.stringify({ app: 'other', version: 3, tables }))).toMatchObject({ ok: false });
  expect(
    parseBackup(JSON.stringify({ app: 'myfinances', version: 3, tables: { accounts: 'x' } })),
  ).toMatchObject({ ok: false });
  const bad = parseBackup('{}');
  expect(!bad.ok && bad.reason.length > 0).toBe(true);
});
