import * as LocalAuthentication from 'expo-local-authentication';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMoney, useStore } from '../src/state/Store';
import { autoBackup, exportBackup, pickBackup, pickBackupFolder } from '../src/system/backup';
import { askPermission } from '../src/system/notifications';
import { checkForUpdate, installedVersion, reopenPrompt, useUpdate } from '../src/system/updates';
import { nth, short } from '../src/ui/date';
import { useUi } from '../src/ui/Host';
import { Dot, Head, Icon, Line, Mute, Panel, Round, Row, Switch, Tap, Txt, useFmt } from '../src/ui/kit';
import { Screen } from '../src/ui/Screen';
import { C, CARDS } from '../src/ui/theme';

/** Pick a saved copy and ask before replacing anything. */
export function useRestore() {
  const ui = useUi();
  const { say } = useStore();
  return async () => {
    try {
      const r = await pickBackup();
      if (r) {
        if (r.ok) ui.open('restore', r.tables);
        else say(r.reason);
      }
    } catch (e) {
      say(`That didn't work: ${(e as Error).message}`);
    }
  };
}

function Settings() {
  const m = useMoney();
  const { settings: s, setSetting, say, refresh } = useStore();
  const { T } = useFmt();
  const ui = useUi();
  const db = useSQLiteContext();
  const restore = useRestore();
  const { phase } = useUpdate();
  const reminder = async (key: string) => {
    const on = s[key] !== '1';
    if (on && !(await askPermission())) return say('Notifications are off for this app in Android settings.');
    await setSetting(key, on ? '1' : '0');
  };
  const lock = async () => {
    const on = s.app_lock !== '1';
    if (on && (await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE)
      return say('Set up a fingerprint or screen lock on the phone first.');
    if (
      !(
        await LocalAuthentication.authenticateAsync({
          promptMessage: on ? 'Confirm to turn on the lock' : 'Confirm to turn off the lock',
        })
      ).success &&
      (on || (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE)
    )
      return;
    await setSetting('app_lock', on ? '1' : '0');
  };
  const tryIt = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) say(ok);
    } catch (e) {
      const x = String((e as Error)?.message ?? e);
      if (!/cancel/i.test(x)) say(`That didn't work: ${x}`);
    }
  };
  const folder = () =>
    tryIt(async () => {
      await pickBackupFolder(db);
      await autoBackup(db, true);
      await refresh();
    }, 'Saved. A new copy goes there every week.');
  const toggle = (key: string, title: string, sub: string, go: () => unknown, on = s[key] === '1') => (
    <Tap
      flat
      onPress={go}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}
    >
      <Txt style={{ flex: 1 }}>
        <Txt w={600}>{title}</Txt>
        {'\n'}
        <Mute>{sub}</Mute>
      </Txt>
      <Switch on={on} />
    </Tap>
  );
  const check = async () => {
    if (phase === 'ready') return reopenPrompt();
    if (phase === 'downloading') return;
    const r = await checkForUpdate(db);
    if (r !== 'new')
      say(r === 'current' ? 'You have the latest version.' : "Couldn't check. Are you online?");
  };
  const link = (title: string, sub: string, go: () => unknown) => (
    <Row title={title} sub={sub} right={<Icon name="fwd" />} onPress={go} />
  );
  return (
    <>
      <Panel style={{ marginBottom: 8 }}>
        <Head title="My cards" />
        {m.s.cards.map((c) => (
          <Row
            key={c.id}
            title={
              <Line style={{ justifyContent: 'flex-start', gap: 0 }}>
                <Dot c={CARDS[c.col] ?? CARDS[0]} />
                <Txt w={600} style={{ flexShrink: 1 }}>
                  {c.name}
                </Txt>
              </Line>
            }
            right={<Mute>Edit</Mute>}
            onPress={() => ui.open('cardx', c.id)}
          />
        ))}
        <Row
          title={
            <Txt w={600} c={C.or}>
              + Add a card
            </Txt>
          }
          onPress={() => ui.open('cardx')}
        />
      </Panel>
      <Panel style={{ marginBottom: 8 }}>
        <Head title="Money" />
        {link('Salary', m.s.salary ? `${T(m.s.salary)} on the ${nth(m.s.payDay)}` : 'Not set', () =>
          ui.open('salary'),
        )}
        {link('What I spend on', m.s.cats.slice(0, 3).join(', ') + (m.s.cats.length > 3 ? '…' : ''), () =>
          ui.open('cats'),
        )}
      </Panel>
      <Panel style={{ marginBottom: 8 }}>
        <Head title="Phone" />
        {toggle('remind_daily', 'Evening reminder', 'Did you pay for anything today?', () =>
          reminder('remind_daily'),
        )}
        {toggle('remind_bills', 'Before an automatic payment', 'A reminder the day before', () =>
          reminder('remind_bills'),
        )}
        {toggle('app_lock', 'Lock the app', 'Fingerprint or screen lock', lock)}
      </Panel>
      <Panel style={{ marginBottom: 8 }}>
        <Head title="My data" />
        {link(
          'Weekly copy',
          s.backup_dir
            ? s.last_backup
              ? `On, last one ${short(s.last_backup)}`
              : 'On'
            : 'Pick a folder and it saves itself',
          folder,
        )}
        {!!s.backup_error && <Mute c={C.or}>The last copy failed. Choose the folder again.</Mute>}
        {link('Save a copy', 'Keep your data in a file', () => tryIt(() => exportBackup(db)))}
        {link('Bring back a copy', 'From a file', restore)}
      </Panel>
      <Panel>
        <Head title="About" />
        <Row title="Version" right={<Mute>{installedVersion}</Mute>} />
        {link(
          'Check for updates',
          {
            idle: 'Ask GitHub now',
            available: 'Ask GitHub now',
            downloading: 'Downloading…',
            ready: 'Ready to install',
          }[phase],
          check,
        )}
        {toggle(
          'update_auto',
          'Check by itself',
          'Once a day. Nothing about you or your money is sent.',
          () => setSetting('update_auto', s.update_auto === '0' ? '1' : '0'),
          s.update_auto !== '0',
        )}
      </Panel>
    </>
  );
}
export default function SettingsScreen() {
  return (
    <Screen
      pad={24}
      top={
        <Line style={{ justifyContent: 'flex-start' }}>
          <Round icon="back" label="Back" onPress={() => router.back()} />
          <Txt w={600} s={31} accessibilityRole="header" style={{ letterSpacing: -1.1 }}>
            Settings
          </Txt>
        </Line>
      }
    >
      <Settings />
    </Screen>
  );
}
