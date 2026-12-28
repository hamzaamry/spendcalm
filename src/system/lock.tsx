import * as LocalAuthentication from 'expo-local-authentication';
import { Lock } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, BackHandler, StyleSheet, View } from 'react-native';
import { Say } from '../engine/core';
import { Cta, Txt } from '../ui/kit';
import { C } from '../ui/theme';

const hasPhoneLock = async () =>
  (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;

/** Without a phone lock (removed since the app lock was turned on) it opens: never lock me out of my own data. */
export async function unlock(promptMessage: string) {
  if (!(await hasPhoneLock())) return true;
  return (await LocalAuthentication.authenticateAsync({ promptMessage, disableDeviceFallback: false }))
    .success;
}

/** Runs `fn` when I come back after more than a minute. Shorter trips are me, pasting in the browser. */
export function useAway(fn: () => void) {
  const go = useRef(fn);
  useEffect(() => {
    go.current = fn;
  });
  useEffect(() => {
    let left = 0;
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') left = Date.now();
      else if (st === 'active') {
        if (left && Date.now() - left > 60_000) go.current();
        left = 0;
      }
    });
    return () => sub.remove();
  }, []);
}

/** Asks every time. Without a phone lock nothing is protected, so there it refuses. */
export async function isMe(promptMessage: string) {
  if (!(await hasPhoneLock())) throw new Say('Set up a fingerprint or screen lock on the phone first.');
  return (await LocalAuthentication.authenticateAsync({ promptMessage })).success;
}

/** Fingerprint (or phone PIN) at cold start and after a minute in the background. */
export function LockGate({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [locked, setLocked] = useState(enabled);
  const [opened, setOpened] = useState(!enabled);
  const asking = useRef(false);
  useAway(() => {
    if (enabled) setLocked(true);
  });

  const ask = async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      if (await unlock('Unlock spendcalm')) {
        setLocked(false);
        setOpened(true);
      }
    } finally {
      asking.current = false;
    }
  };
  useEffect(() => {
    if (enabled && locked) ask().catch((e) => console.warn('[lock]', e));
  }, [enabled, locked]);

  const shut = enabled && locked;
  useEffect(() => {
    if (!shut || !opened) return;
    // Back must not reach what is open behind the lock; leaving the app would lose it too
    const back = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => back.remove();
  }, [shut, opened]);
  return (
    <>
      {/* what I was typing stays there behind the lock */}
      {(opened || !enabled) && (
        <View style={{ flex: 1 }} importantForAccessibility={shut ? 'no-hide-descendants' : 'auto'}>
          {children}
        </View>
      )}
      {shut && (
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 32 },
          ]}
        >
          <Lock color={C.mu} size={40} />
          <Txt w={600} s={19} style={{ marginVertical: 14 }}>
            spendcalm is locked
          </Txt>
          <View style={{ alignSelf: 'stretch' }}>
            <Cta label="Unlock" onPress={ask} />
          </View>
        </View>
      )}
    </>
  );
}
