import { expect, test } from '@jest/globals';
import { isCheckDue, isNewer, parseLatest } from '../../src/engine/updates';

test('versions compare as numbers', () => {
  expect(isNewer('1.10.0', '1.9.0')).toBe(true);
  expect(isNewer('2.0.0', '1.9.9')).toBe(true);
  expect(isNewer('1.1.0', '1.1.0')).toBe(false);
  expect(isNewer('1.0.9', '1.1.0')).toBe(false);
  expect(isNewer('1.2.0-beta', '1.1.0')).toBe(false);
  expect(isNewer('1.2.0', '')).toBe(false);
});

test('only a published vX.Y.Z release with an APK counts', () => {
  const assets = [
    { name: 'SHA256SUMS', browser_download_url: 'sums' },
    { name: 'spendcalm-1.2.0.apk', browser_download_url: 'apk' },
  ];
  const ok = { tag_name: 'v1.2.0', draft: false, prerelease: false, assets };
  expect(parseLatest(ok)).toEqual({ version: '1.2.0', apkUrl: 'apk', news: [] });
  for (const bad of [
    null,
    {},
    { ...ok, draft: true },
    { ...ok, prerelease: true },
    { ...ok, tag_name: 'v1.2.0-rc1' },
    { ...ok, assets: [assets[0]] },
  ])
    expect(parseLatest(bad)).toBeNull();
});

test('a check is due once a day, after a failure, or when the clock went back', () => {
  const now = 1_800_000_000_000;
  const hour = 3_600_000;
  expect(isCheckDue(0, now)).toBe(true);
  expect(isCheckDue(now - 23 * hour, now)).toBe(false);
  expect(isCheckDue(now - 24 * hour, now)).toBe(true);
  expect(isCheckDue(now + hour, now)).toBe(true);
});

test('what is new: the first three changes a user can notice, without the technical parts', () => {
  const body =
    '## What changed in 1.2.0\r\n\r\n### Features\r\n- feat(app): rebuild the app (#12)\r\n- feat!: hide amounts\r\n\r\n### Fixes\r\n- fix(money): keep (all) debts right (#9)\r\n- improve: faster start\r\n\r\n### Other\r\n- ci(release): by hand (#8)\r\n';
  const r = { tag_name: 'v1.2.0', body, assets: [{ name: 'a.apk', browser_download_url: 'apk' }] };
  expect(parseLatest(r)?.news).toEqual(['Rebuild the app', 'Hide amounts', 'Keep (all) debts right']);
  expect(parseLatest({ ...r, body: '- ci: x\nhello' })?.news).toEqual([]);
});
