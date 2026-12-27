import { beforeEach, expect, jest, test } from '@jest/globals';
import type { SQLiteDatabase } from 'expo-sqlite';
import {
  checkForUpdate,
  closePrompt,
  getUpdate,
  installUpdate,
  reopenPrompt,
  startDownload,
} from '../../src/system/updates';

const mockDownload = jest.fn<() => Promise<{ contentUri: string } | null>>();
const mockStart = jest.fn<(action: string, params: object) => Promise<void>>();
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.1.0' }));
jest.mock('expo-intent-launcher', () => ({ startActivityAsync: (a: string, p: object) => mockStart(a, p) }));
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: class {
    exists = false;
    static createDownloadTask(): unknown {
      return { downloadAsync: () => mockDownload() };
    }
  },
}));

const saved: unknown[] = [];
const db = {
  runAsync: async (_sql: string, p: unknown[]) => {
    saved.push(p[1]);
  },
} as unknown as SQLiteDatabase;
const release = (v: string) => ({
  ok: true,
  json: async () => ({
    tag_name: `v${v}`,
    assets: [{ name: 'a.apk', browser_download_url: 'https://x/a.apk' }],
  }),
});
const github = jest.fn<() => Promise<unknown>>();

beforeEach(() => {
  saved.length = 0;
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  globalThis.fetch = github as unknown as typeof fetch;
  mockDownload.mockReset();
  mockStart.mockReset();
  github.mockReset();
});

test('no newer version, or no network: nothing is offered, and only a real answer is remembered', async () => {
  github.mockResolvedValueOnce(release('1.1.0'));
  expect(await checkForUpdate(db)).toBe('current');
  expect(saved).toHaveLength(1);
  github.mockRejectedValueOnce(new Error('offline'));
  expect(await checkForUpdate(db)).toBe('failed');
  github.mockResolvedValueOnce({ ok: false, status: 403 });
  expect(await checkForUpdate(db)).toBe('failed');
  expect(saved).toHaveLength(1);
  expect(getUpdate().phase).toBe('idle');
});

test('"Not now" drops the offer', async () => {
  github.mockResolvedValueOnce(release('1.2.0'));
  expect(await checkForUpdate(db)).toBe('new');
  expect(getUpdate()).toMatchObject({ phase: 'available', promptOpen: true, version: '1.2.0' });
  closePrompt();
  expect(getUpdate().phase).toBe('idle');
});

test('a failed download goes back to normal and is offered again next time', async () => {
  github.mockResolvedValueOnce(release('1.2.0'));
  await checkForUpdate(db);
  mockDownload.mockRejectedValueOnce(new Error('connection lost'));
  await startDownload(db);
  expect(getUpdate().phase).toBe('idle');
  expect(saved.at(-1)).toBe('0');
});

// last: "ready" stays until the app restarts
test('update downloads once, "Later" keeps it, and install opens the file', async () => {
  github.mockResolvedValueOnce(release('1.2.0'));
  await checkForUpdate(db);
  mockDownload.mockResolvedValue({ contentUri: 'content://apk' });
  await Promise.all([startDownload(db), startDownload(db)]);
  expect(mockDownload).toHaveBeenCalledTimes(1);
  closePrompt();
  expect(getUpdate()).toMatchObject({ phase: 'ready', promptOpen: false });
  reopenPrompt();
  await installUpdate();
  expect(mockStart).toHaveBeenCalledWith(
    'android.intent.action.VIEW',
    expect.objectContaining({ data: 'content://apk' }),
  );
  expect(getUpdate()).toMatchObject({ phase: 'ready', promptOpen: true });
});
