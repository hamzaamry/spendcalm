import {
  HankenGrotesk_400Regular,
  HankenGrotesk_500Medium,
  HankenGrotesk_600SemiBold,
  HankenGrotesk_700Bold,
  useFonts,
} from '@expo-google-fonts/hanken-grotesk';
import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import * as Splash from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import { migrate } from '../src/db/schema';
import { SHEETS } from '../src/sheets';
import { Updates } from '../src/sheets/update';
import { StoreProvider, useStore } from '../src/state/Store';
import { LockGate } from '../src/system/lock';
import { showApp } from '../src/ui/Calm';
import { Host } from '../src/ui/Host';
import { Cta, Mute, Say } from '../src/ui/kit';
import { reduced } from '../src/ui/motion';
import { Opening } from '../src/ui/Opening';
import { C } from '../src/ui/theme';

// the launch screen stays until the same logo is drawn under it
Splash.preventAutoHideAsync().catch(() => {});
Splash.setOptions({ duration: 0 }); // a fade would show two logos, one of them already moving

const Blank = () => <View style={{ flex: 1, backgroundColor: C.bg }} />;

export default function RootLayout() {
  const [loaded, failed] = useFonts({
    HankenGrotesk_400Regular,
    HankenGrotesk_500Medium,
    HankenGrotesk_600SemiBold,
    HankenGrotesk_700Bold,
    'MonaSansWide-Bold': require('../assets/fonts/MonaSansWide-Bold.ttf'),
    'MonaSansWide-Medium': require('../assets/fonts/MonaSansWide-Medium.ttf'),
  });
  if (!loaded && !failed) return <Blank />;
  // db file keeps its old name: renaming it would lose existing data
  return (
    <SQLiteProvider databaseName="myfinances.db" onInit={migrate}>
      <StoreProvider>
        <StatusBar style="light" />
        <Ready>
          <Host sheets={SHEETS}>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: C.bg },
                animation: reduced() ? 'none' : 'slide_from_right',
              }}
            >
              <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
              <Stack.Screen name="setup" options={{ animation: 'fade' }} />
            </Stack>
            <Updates />
            <Opening />
          </Host>
        </Ready>
      </StoreProvider>
    </SQLiteProvider>
  );
}

/** Screens may count on the money being there. */
function Ready({ children }: { children: ReactNode }) {
  const { m, error, settings, refresh } = useStore();
  const loaded = !!m || !!error;
  useEffect(() => {
    if (!loaded) return;
    // whatever happens, never stay on the launch screen
    const id = setTimeout(showApp, error ? 0 : 4000);
    return () => clearTimeout(id);
  }, [loaded, error]);
  if (m) return <LockGate enabled={settings.app_lock === '1'}>{children}</LockGate>;
  if (!error) return <Blank />;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: 'center', padding: 24 }}>
      <Say>Something went wrong loading your data.</Say>
      <Mute style={{ marginTop: 8 }}>Your data is still on the phone. Details: {error}</Mute>
      <Cta label="Try again" onPress={refresh} />
    </View>
  );
}
