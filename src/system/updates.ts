import * as Application from 'expo-application';
import { File, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useSyncExternalStore } from 'react';
import { install } from '../../modules/app-installer';
import { serial } from '../db/lock';
import * as store from '../db/store';
import { isCheckDue, isNewer, parseLatest, type Latest } from '../engine/updates';

// The only network call the app makes. GitHub leaves drafts and prereleases out of "latest".
const LATEST = 'https://api.github.com/repos/hamzaamry/spendcalm/releases/latest';
const TIMEOUT_MS = 10_000;

export const installedVersion = Application.nativeApplicationVersion ?? '';

type State = Latest & {
  phase: 'idle' | 'available' | 'downloading' | 'ready';
  ask: boolean; // the sheet should open as soon as nothing else is going on
  progress: number; // 0..1 while downloading
  file: string; // content:// address of the downloaded APK
  installing: boolean;
  failed: boolean; // the last download or install didn't work
};
const IDLE: State = {
  phase: 'idle',
  ask: false,
  progress: 0,
  version: '',
  apkUrl: '',
  news: [],
  file: '',
  installing: false,
  failed: false,
};

let state = IDLE;
const listeners = new Set<() => void>();
const set = (s: Partial<State>) => {
  state = { ...state, ...s };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const getUpdate = () => state;
export const useUpdate = () => useSyncExternalStore(subscribe, getUpdate);
/** Only the phase: a screen that uses this isn't drawn again for every bit of progress. */
export const useUpdatePhase = () => useSyncExternalStore(subscribe, () => state.phase);
export const asked = () => set({ ask: false });

const downloadBusy = () => state.phase === 'downloading' || state.phase === 'ready';
const save = (db: SQLiteDatabase, key: string, value: string) =>
  serial(() => store.setSetting(db, key, value));
async function savedOffer(db: SQLiteDatabase): Promise<Latest | null> {
  try {
    return JSON.parse((await store.getSettings(db)).update_found || 'null');
  } catch {
    return null;
  }
}

async function fetchLatest() {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(LATEST, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: abort.signal,
    });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    return parseLatest(await res.json());
  } finally {
    clearTimeout(timer);
  }
}

/** Puts back the update found on an earlier day, without asking again. True when it was installed since. */
export async function restoreOffer(db: SQLiteDatabase): Promise<boolean> {
  const found = await savedOffer(db);
  if (!found || state.phase !== 'idle') return false;
  if (isNewer(found.version, installedVersion)) {
    set({ ...IDLE, ...found, phase: 'available' });
    return false;
  }
  await save(db, 'update_found', '');
  return true;
}

/** Ask GitHub for a newer version. Each version opens the sheet once, then waits on Home. Never throws; a failed check is tried again. */
export async function checkForUpdate(
  db: SQLiteDatabase,
  byHand = false,
): Promise<'new' | 'current' | 'failed'> {
  if (downloadBusy()) return 'current';
  try {
    const latest = await fetchLatest();
    const before = await savedOffer(db);
    await save(db, 'update_last_check', String(Date.now()));
    if (downloadBusy()) return 'current'; // another check was faster and its download already started
    if (!latest || !isNewer(latest.version, installedVersion)) {
      set(IDLE);
      return 'current';
    }
    set({ ...IDLE, ...latest, phase: 'available', ask: byHand || before?.version !== latest.version });
    await save(db, 'update_found', JSON.stringify(latest));
    return 'new';
  } catch (e) {
    console.warn('[updates] check failed', e);
    return 'failed';
  }
}

/** The daily check, if it is due and switched on. Development builds have no real version to compare. */
export async function checkIfDue(db: SQLiteDatabase) {
  if (__DEV__ || downloadBusy()) return;
  const s = await store.getSettings(db);
  if (s.update_auto !== '0' && isCheckDue(Number(s.update_last_check) || 0, Date.now()))
    await checkForUpdate(db);
}

export async function startDownload() {
  if (state.phase !== 'available') return;
  set({ phase: 'downloading', ask: false, progress: 0, failed: false });
  try {
    const target = new File(Paths.cache, 'spendcalm-update.apk');
    if (target.exists) target.delete();
    const done = await File.createDownloadTask(state.apkUrl, target, {
      onProgress: ({ bytesWritten, totalBytes }) => {
        const progress = totalBytes > 0 ? Math.round((bytesWritten / totalBytes) * 100) / 100 : 0;
        if (progress !== state.progress) set({ progress });
      },
    }).downloadAsync();
    if (!done) throw new Error('The download did not finish');
    set({ phase: 'ready', file: done.contentUri, ask: true });
  } catch (e) {
    console.warn('[updates] download failed', e);
    set({ phase: 'available', ask: true, failed: true });
  }
}

/** Success restarts the app. The sheet stays open under Android's own screens, for a cancel or the first-time permission. */
export async function installUpdate() {
  if (state.phase !== 'ready' || state.installing) return;
  set({ installing: true });
  try {
    await install(state.file);
  } catch (e) {
    console.warn('[updates] install failed', e);
    set({ phase: 'available', failed: true }); // the file may be gone or broken: offer a fresh download
  } finally {
    set({ installing: false });
  }
}
