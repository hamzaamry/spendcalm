import { beforeEach, expect, jest, test } from '@jest/globals';
import type { SQLiteDatabase } from 'expo-sqlite';
import {
  asked,
  checkForUpdate,
  getUpdate,
  installUpdate,
  restoreOffer,
  startDownload,
} from '../../src/system/updates';

const mockDownload = jest.fn<() => Promise<{ contentUri: string } | null>>();
const mockInstall = jest.fn<(uri: string) => Promise<boolean>>();
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.1.0' }));
jest.mock('../../modules/app-installer', () => ({ install: (uri: string) => mockInstall(uri) }));
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: class {
    exists = false;
    static createDownloadTask(): unknown {
      return { downloadAsync: () => mockDownload() };
    }
  },
}));

const saved = new Map<string, string>();
const db = {
  runAsync: async (_sql: string, p: string[]) => {
    saved.set(p[0], p[1]);
  },
  getAllAsync: async () => [...saved].map(([key, value]) => ({ key, value })),
} as unknown as SQLiteDatabase;
const release = (v: string) => ({
  ok: true,
  json: async () => ({
    tag_name: `v${v}`,
    assets: [{ name: 'a.apk', browser_download_url: 'https://x/a.apk' }],
  }),
});
const github = jest.fn<() => Promise<unknown>>();

beforeEach(async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  globalThis.fetch = github as unknown as typeof fetch;
  mockDownload.mockReset();
  mockInstall.mockReset();
  github.mockReset();
  github.mockResolvedValueOnce(release('1.1.0'));
  await checkForUpdate(db); // back to "nothing new"
  saved.clear();
});

test('no newer version, or no network: nothing is offered, and only a real answer is remembered', async () => {
  github.mockRejectedValueOnce(new Error('offline'));
  expect(await checkForUpdate(db)).toBe('failed');
  github.mockResolvedValueOnce({ ok: false, status: 403 });
  expect(await checkForUpdate(db)).toBe('failed');
  expect(saved.size).toBe(0);
  github.mockResolvedValueOnce(release('1.1.0'));
  expect(await checkForUpdate(db)).toBe('current');
  expect([...saved.keys()]).toEqual(['update_last_check']);
  expect(getUpdate().phase).toBe('idle');
});

test('each version asks once, unless I check by hand', async () => {
  github.mockResolvedValueOnce(release('1.2.0'));
  expect(await checkForUpdate(db)).toBe('new');
  expect(getUpdate()).toMatchObject({ phase: 'available', ask: true, version: '1.2.0' });
  asked(); // shown, then "Not now"
  github.mockResolvedValueOnce(release('1.2.0'));
  await checkForUpdate(db);
  expect(getUpdate()).toMatchObject({ phase: 'available', ask: false });
  github.mockResolvedValueOnce(release('1.2.0'));
  await checkForUpdate(db, true);
  expect(getUpdate().ask).toBe(true);
  asked();
  github.mockResolvedValueOnce(release('1.3.0'));
  await checkForUpdate(db);
  expect(getUpdate()).toMatchObject({ ask: true, version: '1.3.0' });
});

test('after a restart the offer is still there, or was installed', async () => {
  const offer = (version: string) =>
    saved.set('update_found', JSON.stringify({ version, apkUrl: 'apk', news: [] }));
  expect(await restoreOffer(db)).toBe(false);
  offer('1.1.0');
  expect(await restoreOffer(db)).toBe(true);
  expect(await restoreOffer(db)).toBe(false); // said once
  expect(getUpdate().phase).toBe('idle');
  offer('1.2.0');
  expect(await restoreOffer(db)).toBe(false);
  expect(getUpdate()).toMatchObject({ phase: 'available', ask: false, version: '1.2.0' });
});

// last: "ready" stays until the app restarts
test('a download or an install that fails can be tried again, and two taps count as one', async () => {
  github.mockResolvedValueOnce(release('1.2.0'));
  await checkForUpdate(db);
  mockDownload.mockRejectedValueOnce(new Error('connection lost'));
  await startDownload();
  expect(getUpdate()).toMatchObject({ phase: 'available', ask: true, failed: true });

  mockDownload.mockResolvedValue({ contentUri: 'content://apk' });
  await Promise.all([startDownload(), startDownload()]);
  expect(mockDownload).toHaveBeenCalledTimes(2);
  expect(getUpdate()).toMatchObject({ phase: 'ready', ask: true, failed: false });

  mockInstall.mockResolvedValueOnce(false); // said no to Android
  await Promise.all([installUpdate(), installUpdate()]);
  expect(mockInstall.mock.calls).toEqual([['content://apk']]);
  expect(getUpdate()).toMatchObject({ phase: 'ready', installing: false, failed: false });

  mockInstall.mockRejectedValueOnce(new Error('no space'));
  await installUpdate();
  expect(getUpdate()).toMatchObject({ phase: 'available', installing: false, failed: true });
});
