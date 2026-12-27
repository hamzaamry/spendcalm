import * as Application from 'expo-application';
import { File, Paths } from 'expo-file-system';
import { startActivityAsync } from 'expo-intent-launcher';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useSyncExternalStore } from 'react';
import { serial } from '../db/lock';
import * as store from '../db/store';
import { isCheckDue, isNewer, parseLatest } from '../engine/updates';

// The only network call the app makes. GitHub leaves drafts and prereleases out of "latest".
const LATEST = 'https://api.github.com/repos/hamzaamry/spendcalm/releases/latest';
const TIMEOUT_MS = 10_000;
const GRANT_READ = 1; // Intent.FLAG_GRANT_READ_URI_PERMISSION: lets Android's installer read our file

export const installedVersion = Application.nativeApplicationVersion ?? '';

type State = {
  phase: 'idle' | 'available' | 'downloading' | 'ready';
  promptOpen: boolean;
  progress: number; // 0..1 while downloading
  version: string;
  apkUrl: string;
  file: string; // content:// address of the downloaded APK
};
const IDLE: State = { phase: 'idle', promptOpen: false, progress: 0, version: '', apkUrl: '', file: '' };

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

const downloadBusy = () => state.phase === 'downloading' || state.phase === 'ready';
const saveLastCheck = (db: SQLiteDatabase, ms: number) =>
  serial(() => store.setSetting(db, 'update_last_check', String(ms))).catch((e) =>
    console.warn('[updates]', e),
  );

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

/** Ask GitHub for a newer version and offer it. Never throws; a failed check isn't remembered, so it is tried again. */
export async function checkForUpdate(db: SQLiteDatabase): Promise<'new' | 'current' | 'failed'> {
  if (downloadBusy()) return 'current';
  try {
    const latest = await fetchLatest();
    if (downloadBusy()) return 'current'; // another check was faster and its download already started
    await saveLastCheck(db, Date.now());
    if (!latest || !isNewer(latest.version, installedVersion)) return 'current';
    set({ ...IDLE, ...latest, phase: 'available', promptOpen: true });
    return 'new';
  } catch (e) {
    console.warn('[updates] check failed', e);
    return 'failed';
  }
}

/** The daily check, if it is due and switched on. Development builds have no real version to compare. */
export async function checkIfDue(db: SQLiteDatabase) {
  if (__DEV__ || state.phase !== 'idle') return;
  const s = await store.getSettings(db);
  if (
    s.onboarded === '1' &&
    s.update_auto !== '0' &&
    isCheckDue(Number(s.update_last_check) || 0, Date.now())
  )
    await checkForUpdate(db);
}

export async function startDownload(db: SQLiteDatabase) {
  if (state.phase !== 'available') return;
  set({ phase: 'downloading', progress: 0, promptOpen: false });
  try {
    const target = new File(Paths.cache, 'spendcalm-update.apk');
    if (target.exists) target.delete();
    const done = await File.createDownloadTask(state.apkUrl, target, {
      onProgress: ({ bytesWritten, totalBytes }) => {
        if (totalBytes > 0) set({ progress: bytesWritten / totalBytes });
      },
    }).downloadAsync();
    if (!done) throw new Error('The download did not finish');
    set({ phase: 'ready', file: done.contentUri, promptOpen: true });
  } catch (e) {
    console.warn('[updates] download failed', e);
    await saveLastCheck(db, 0); // offer it again next time instead of tomorrow
    set(IDLE);
  }
}

/** Android's installer takes over and asks to confirm. The prompt stays open under it, for a cancel or the first-time permission screen. */
export async function installUpdate() {
  if (state.phase !== 'ready') return;
  await startActivityAsync('android.intent.action.VIEW', {
    data: state.file,
    type: 'application/vnd.android.package-archive',
    flags: GRANT_READ,
  });
}

/** "Not now" drops the offer; "Later" keeps the download. */
export const closePrompt = () => set(state.phase === 'available' ? IDLE : { promptOpen: false });
export const reopenPrompt = () => {
  if (state.phase === 'ready') set({ promptOpen: true });
};
