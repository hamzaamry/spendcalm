import * as LocalAuthentication from 'expo-local-authentication';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { askPermission } from '../../system/notifications';
import { exportBackup, pickBackup, pickBackupFolder } from '../../system/backup';
import { useFinance } from '../../state/FinanceProvider';
import { SwitchRow, T } from '../../ui/Form';
import { GlassCard } from '../../ui/GlassCard';
import { GradientButton } from '../../ui/GradientButton';
import { theme } from '../../ui/theme';

type Restore = { ok: true; tables: Record<string, Record<string, unknown>[]> };

export function SystemEditor() {
  const f = useFinance();
  const db = useSQLiteContext();
  const s = f.data.settings;
  const [msg, setMsg] = useState('');
  const [pending, setPending] = useState<Restore | null>(null);

  const toggleReminder = async (key: 'remind_daily' | 'remind_bills', on: boolean) => {
    if (on && !(await askPermission())) return setMsg('Notifications are off for this app in Android settings.');
    setMsg('');
    await f.actions.setSetting(key, on ? '1' : '0');
  };
  const toggleLock = async (on: boolean) => {
    if (on && (await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE) return setMsg('Set up a fingerprint or screen lock on the phone first.');
    if (on && !(await LocalAuthentication.authenticateAsync({ promptMessage: 'Confirm to turn on app lock' })).success) return;
    setMsg('');
    await f.actions.setSetting('app_lock', on ? '1' : '0');
  };
  const run = (fn: () => Promise<unknown>, ok?: string) => async () => {
    try { await fn(); if (ok) setMsg(ok); } catch (e) { setMsg(`That didn't work: ${(e as Error).message}`); }
  };
  const chooseRestore = run(async () => {
    const r = await pickBackup();
    if (!r) return;
    if (!r.ok) return setMsg(r.reason);
    setPending(r);
    setMsg('');
  });

  const restore = run(async () => {
    const { tables } = pending!;
    await f.actions.restoreAll(tables);
    setPending(null);
    const saved = Object.fromEntries((tables.settings ?? []).map((r) => [r.key, r.value]));
    const notes = ['Restored.'];
    // a new install has no notification permission yet: ask, or show the reminders as off
    if (saved.remind_daily === '1' || saved.remind_bills === '1') {
      if (await askPermission()) await f.actions.refresh(); // schedules them
      else {
        await f.actions.setSetting('remind_daily', '0');
        await f.actions.setSetting('remind_bills', '0');
        notes.push('Reminders are off because notifications are not allowed for this app.');
      }
    }
    if (saved.backup_dir && !s.backup_dir) notes.push('Choose a backup folder to turn weekly backups back on.');
    setMsg(notes.join(' '));
  });

  return (
    <View>
      <Text style={T.h2}>Reminders</Text>
      <GlassCard>
        <SwitchRow label="Anything to log? (every day, 9 PM)" value={s.remind_daily === '1'} onChange={(v) => toggleReminder('remind_daily', v)} />
        <SwitchRow label="Bills and debts, 2 days before" value={s.remind_bills === '1'} onChange={(v) => toggleReminder('remind_bills', v)} />
      </GlassCard>

      <Text style={T.h2}>App lock</Text>
      <GlassCard>
        <SwitchRow label="Ask for fingerprint when opening" value={s.app_lock === '1'} onChange={toggleLock} />
      </GlassCard>

      <Text style={T.h2}>Backup</Text>
      <GlassCard>
        <Text style={T.muted}>
          {s.backup_dir ? `Weekly backup on${s.last_backup ? `, last one ${s.last_backup}` : ''}.` : 'Pick a folder (e.g. one synced with Google Drive) and the app saves a backup there every week and after each Month review.'}
        </Text>
        {!!s.backup_error && <Text style={T.error}>Last backup failed: {s.backup_error}. Choose the folder again.</Text>}
        <View style={{ height: 10 }} />
        <GradientButton label={s.backup_dir ? 'Change backup folder' : 'Choose backup folder'} onPress={run(async () => { await pickBackupFolder(db); await f.actions.autoBackup(true); await f.actions.refresh(); }, 'Backup saved in that folder.')} />
        <View style={{ height: 10 }} />
        <GradientButton label="Export backup now" onPress={run(() => exportBackup(db))} />
        <Text style={[T.body, { color: theme.colors.orange, textAlign: 'center', marginTop: 14 }]} onPress={chooseRestore}>Restore from a backup file…</Text>
      </GlassCard>

      {pending && (
        <GlassCard>
          <Text style={T.body}>Replace everything on this phone with that backup?</Text>
          <Text style={T.muted}>{pending.tables.transactions?.length ?? 0} transactions, {pending.tables.accounts.length} accounts. What's here now will be gone.</Text>
          <View style={{ height: 10 }} />
          <GradientButton label="Yes, restore" onPress={restore} />
          <Text style={[T.muted, { textAlign: 'center', marginTop: 10 }]} onPress={() => setPending(null)}>Cancel</Text>
        </GlassCard>
      )}
      {!!msg && <Text style={[T.muted, { marginTop: 10 }]}>{msg}</Text>}
    </View>
  );
}
