import { LinearGradient } from 'expo-linear-gradient';
import { usePathname } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { checkIfDue, closePrompt, installedVersion, installUpdate, startDownload, useUpdate } from '../../system/updates';
import { Sheet, T } from '../../ui/Form';
import { GradientButton } from '../../ui/GradientButton';
import { theme } from '../../ui/theme';

const DELAY_MS = 3000; // let the screen load first
const BUSY = ['/add', '/review', '/onboarding']; // half-typed things there would be lost

/** Daily check, prompts and download line. Lives inside LockGate, so none of it runs while the app is locked. */
export function Updates() {
  const db = useSQLiteContext();
  const u = useUpdate();
  const busy = BUSY.includes(usePathname());
  const { top } = useSafeAreaInsets();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { checkIfDue(db).catch((e) => console.warn('[updates]', e)); }, DELAY_MS);
    };
    soon();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') soon(); });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [db]);

  const ready = u.phase === 'ready';
  return (
    <>
      {u.phase === 'downloading' && (
        <View pointerEvents="none" accessibilityLabel="Downloading update" style={{ position: 'absolute', top, left: 0, right: 0, height: 3, backgroundColor: theme.colors.glassBorder }}>
          <LinearGradient colors={[theme.colors.purple, theme.colors.orange]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 3, width: `${Math.round(u.progress * 100)}%` }} />
        </View>
      )}
      <Sheet visible={u.promptOpen && !busy} onClose={closePrompt}>
        <Text style={[T.h2, { marginTop: 0 }]}>{ready ? 'Ready to install' : 'Update available'}</Text>
        <Text style={[T.muted, { marginBottom: 16 }]}>
          {ready ? `spendcalm ${u.version} has downloaded. The app closes while it installs. Your data stays.` : `spendcalm ${u.version} is out. You have ${installedVersion}.`}
        </Text>
        <GradientButton label={ready ? 'Install' : 'Update'} onPress={ready ? installUpdate : () => { startDownload(db); }} />
        <Pressable onPress={closePrompt} style={{ alignItems: 'center', padding: 14 }}><Text style={T.muted}>{ready ? 'Later' : 'Not now'}</Text></Pressable>
      </Sheet>
    </>
  );
}
