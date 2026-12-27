import { useSQLiteContext } from 'expo-sqlite';
import { useContext, useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  checkIfDue,
  closePrompt,
  getUpdate,
  installedVersion,
  installUpdate,
  startDownload,
  useUpdate,
} from '../system/updates';
import { Busy, useUi } from '../ui/Host';
import { Cta, Mute, Quiet, Say } from '../ui/kit';
import { C } from '../ui/theme';
import { Body } from './form';

export function Update() {
  const [u] = useState(getUpdate); // keeps its words while it slides away
  const db = useSQLiteContext();
  const ui = useUi();
  const ready = u.phase === 'ready';
  return (
    <Body
      foot={
        <>
          <Cta
            label={ready ? 'Install' : 'Update'}
            onPress={
              ready
                ? installUpdate
                : () => {
                    void startDownload(db);
                    ui.close();
                  }
            }
          />
          <Quiet label={ready ? 'Later' : 'Not now'} onPress={ui.close} />
        </>
      }
    >
      <Say>{ready ? 'Ready to install' : 'Update available'}</Say>
      <Mute style={{ marginTop: 8 }}>
        {ready
          ? `spendcalm ${u.version} has downloaded. The app closes while it installs. Your data stays.`
          : `spendcalm ${u.version} is out. You have ${installedVersion}.`}
      </Mute>
    </Body>
  );
}

const DELAY_MS = 3000; // let the screen load first

/** The daily check, the download line, and opening the sheet once nothing else is going on. */
export function Updates() {
  const db = useSQLiteContext();
  const u = useUpdate();
  const ui = useUi();
  const busy = useContext(Busy);
  const { top } = useSafeAreaInsets();
  const mine = useRef(false);

  useEffect(() => {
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
  }, [db]);

  // never over a half-typed payment: it waits until that sheet is closed
  useEffect(() => {
    if (!u.promptOpen) mine.current = false;
    else if (!busy && mine.current)
      closePrompt(); // it was open and I closed it
    else if (!busy) {
      mine.current = true;
      ui.open('update');
    }
  }, [u.promptOpen, busy, ui]);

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
