import * as LocalAuthentication from 'expo-local-authentication';
import { Lock } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Text, View } from 'react-native';
import { GradientButton } from '../ui/GradientButton';
import { theme } from '../ui/theme';

const unlock = async () => {
  // phone lock removed since app lock was turned on: never lock the owner out of their own data
  if ((await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE) return true;
  return (await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock spendcalm', disableDeviceFallback: false })).success;
};

/** Fingerprint (or phone PIN) at cold start and after a minute in the background. */
export function LockGate({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [locked, setLocked] = useState(enabled);
  const leftAt = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) { setLocked(false); return; }
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') leftAt.current = Date.now();
      if (st !== 'active') return;
      if (leftAt.current && Date.now() - leftAt.current > 60_000) setLocked(true);
      leftAt.current = null;
    });
    return () => sub.remove();
  }, [enabled]);

  useEffect(() => { if (locked) unlock().then((ok) => ok && setLocked(false)); }, [locked]);

  if (!enabled || !locked) return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <Lock color={theme.colors.muted} size={40} />
      <Text style={{ color: theme.colors.text, fontFamily: theme.font.bold, fontSize: 18, marginVertical: 16 }}>spendcalm is locked</Text>
      <View style={{ alignSelf: 'stretch' }}><GradientButton label="Unlock" onPress={() => unlock().then((ok) => ok && setLocked(false))} /></View>
    </View>
  );
}
