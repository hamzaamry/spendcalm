import { expect, test } from '@jest/globals';
import { buildBackup, parseBackup } from '../../src/engine/backup';

test('backup round-trip and validation', () => {
  const tables = { accounts: [{ id: 'a', name: 'Main' }], transactions: [] };
  const text = buildBackup(tables, '2026-12-26T10:00:00Z');
  expect(parseBackup(text)).toEqual({ ok: true, tables });
  expect(parseBackup('not json')).toMatchObject({ ok: false });
  expect(parseBackup('{}')).toMatchObject({ ok: false });
  expect(parseBackup(JSON.stringify({ app: 'other', version: 3, tables }))).toMatchObject({ ok: false });
  expect(parseBackup(JSON.stringify({ app: 'myfinances', version: 3, tables: { accounts: 'x' } }))).toMatchObject({ ok: false });
  const bad = parseBackup('{}');
  expect(!bad.ok && bad.reason.length > 0).toBe(true);
});
