import type { SQLiteDatabase } from 'expo-sqlite';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { serial } from '../db/lock';
import * as store from '../db/store';
import { buildBackup, parseBackup } from '../engine/backup';
import { daysBetween, todayISO } from '../engine/period';

const fileName = () => `spendcalm-backup-${todayISO()}.json`;

/** Share sheet with a full JSON backup (save to Drive, send to yourself…). */
export async function exportBackup(db: SQLiteDatabase) {
  const f = new File(Paths.cache, fileName());
  if (f.exists) f.delete();
  f.create();
  await f.write(buildBackup(await serial(() => store.dumpAll(db))));
  await Sharing.shareAsync(f.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Save your spendcalm backup',
  });
}

/** Pick a backup file and validate it. Restoring is the caller's job (after a confirm). */
export async function pickBackup() {
  const r = await File.pickFileAsync();
  if (r.canceled || !r.result) return null;
  return parseBackup(await r.result.text());
}

/** Ask once for a folder (e.g. a Drive-synced one); weekly backups go there. */
export async function pickBackupFolder(db: SQLiteDatabase) {
  const dir = await Directory.pickDirectoryAsync();
  await serial(() => store.setSetting(db, 'backup_dir', dir.uri));
  return dir.uri;
}

/** Write a backup into the chosen folder if forced or 7+ days since the last one. No folder → nothing. */
// one backup at a time: a refresh (e.g. returning from the folder picker) can fire while a forced one runs
let running: Promise<boolean> | null = null;
export function autoBackup(db: SQLiteDatabase, force = false) {
  running = (running ?? Promise.resolve(false))
    .catch(() => false)
    .then(() => autoBackupNow(db, force))
    .catch(async (e) => {
      await serial(() => store.setSetting(db, 'backup_error', String((e as Error)?.message ?? e))); // shown in Settings
      throw e;
    });
  return running;
}
async function autoBackupNow(db: SQLiteDatabase, force: boolean) {
  const s = await store.getSettings(db);
  if (!s.backup_dir) return false;
  if (!force && s.last_backup && daysBetween(s.last_backup, todayISO()) < 7) return false;
  const dir = new Directory(s.backup_dir);
  // same day → overwrite today's file instead of piling up "(1)" copies
  const existing = dir.list().find((x) => x instanceof File && x.name === fileName()) as File | undefined;
  const f = existing ?? dir.createFile(fileName(), 'application/json');
  await f.write(buildBackup(await serial(() => store.dumpAll(db))));
  await serial(() => store.setSetting(db, 'last_backup', todayISO()));
  await serial(() => store.setSetting(db, 'backup_error', ''));
  return true;
}
