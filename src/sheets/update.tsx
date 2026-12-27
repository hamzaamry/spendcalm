import { useSQLiteContext } from 'expo-sqlite';
import { useContext, useEffect } from 'react';
import { AppState, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../state/Store';
import {
  asked,
  checkIfDue,
  installedVersion,
  installUpdate,
  restoreOffer,
  startDownload,
  useUpdate,
} from '../system/updates';
import { Busy, useUi } from '../ui/Host';
import { Cta, Mute, Quiet, Say, Txt } from '../ui/kit';
import { C } from '../ui/theme';
import { Body } from './form';

export function Update() {
  const u = useUpdate();
  const ui = useUi();
  const download = () => {
    ui.close();
    void startDownload();
  };
  if (u.phase === 'ready')
    return (
      <Body
        foot={
          <>
            <Cta label={u.installing ? 'Installing…' : 'Install'} onPress={installUpdate} />
            <Quiet label="Later" onPress={ui.close} />
          </>
        }
      >
        <Say>Ready to install</Say>
        <Mute s={14.5} style={{ marginTop: 8 }}>
          The app closes for a few seconds. Your data stays.
        </Mute>
      </Body>
    );
  return (
    <Body
      foot={
        <>
          <Cta label="Update" onPress={download} />
          <Quiet label="Not now" onPress={ui.close} />
        </>
      }
    >
      <Say>Update available</Say>
      <Mute s={14.5} style={{ marginTop: 8 }}>
        {u.failed
          ? 'That didn’t work. Check your connection and the free space on the phone, then try again.'
          : `spendcalm ${u.version} is out. You have ${installedVersion}.`}
      </Mute>
      {!u.failed && u.news.length > 0 && (
        <View style={{ marginTop: 16, gap: 4 }}>
          <Txt w={600}>What’s new</Txt>
          {u.news.map((x) => (
            <Mute key={x} s={14.5}>
              {x}
            </Mute>
          ))}
        </View>
      )}
    </Body>
  );
}

const DELAY_MS = 3000; // let the screen load first

/** The daily check, the download line, and opening the sheet once nothing else is going on. */
export function Updates() {
  const db = useSQLiteContext();
  const u = useUpdate();
  const ui = useUi();
  const { settings, toast, say } = useStore();
  const { top } = useSafeAreaInsets();
  const busy = useContext(Busy);
  const on = settings.onboarded === '1';
  const free = !busy && !toast;

  useEffect(() => {
    if (!on) return;
    restoreOffer(db)
      .then((done) => {
        if (done) say(`Updated to ${installedVersion}`);
      })
      .catch((e) => console.warn('[updates]', e));
    let timer: ReturnType<typeof setTimeout>;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        checkIfDue(db).catch((e) => console.warn('[updates]', e));
      }, DELAY_MS);
    };
    soon();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') soon();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [on, db, say]);

  // never over a half-typed payment or a message still being read
  useEffect(() => {
    if (on && u.ask && free) {
      asked();
      ui.open('update');
    }
  }, [on, u.ask, free, ui]);

  if (u.phase !== 'downloading') return null;
  return (
    <View
      pointerEvents="none"
      accessibilityLabel="Downloading update"
      style={{ position: 'absolute', top, left: 0, right: 0, height: 3, backgroundColor: C.s3 }}
    >
      <View style={{ height: 3, width: `${Math.round(u.progress * 100)}%`, backgroundColor: C.ac }} />
    </View>
  );
}
