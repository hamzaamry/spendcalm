import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/plus-jakarta-sans";
import { Stack } from "expo-router";
import { SQLiteProvider } from "expo-sqlite";
import { StatusBar } from "expo-status-bar";
import { Text, View } from "react-native";
import { migrate } from "../src/db/schema";
import { Updates } from "../src/features/updates/Updates";
import { FinanceProvider, useFinance } from "../src/state/FinanceProvider";
import { LockGate } from "../src/system/lock";
import { theme } from "../src/ui/theme";

export default function RootLayout() {
  const [loaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  if (!loaded)
    return <View style={{ flex: 1, backgroundColor: theme.colors.bg }} />;
  // db file keeps its old name: renaming it would lose existing data
  return (
    <SQLiteProvider databaseName="myfinances.db" onInit={migrate}>
      <FinanceProvider>
        <StatusBar style="light" />
        <Ready>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: theme.colors.bg },
            }}
          >
            <Stack.Screen name="add" options={{ presentation: "modal" }} />
          </Stack>
        </Ready>
      </FinanceProvider>
    </SQLiteProvider>
  );
}

/** Screens may assume derived finance state exists. */
function Ready({ children }: { children: React.ReactNode }) {
  const { ready, error, data } = useFinance();
  if (error && !ready)
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, justifyContent: "center", padding: 24 }}>
        <Text style={{ color: theme.colors.text, fontFamily: theme.font.bold, fontSize: 18 }}>Something went wrong loading your data.</Text>
        <Text style={{ color: theme.colors.muted, marginTop: 8 }}>Your data is still on the phone. Details: {error}</Text>
      </View>
    );
  return ready ? (
    <LockGate enabled={data?.settings.app_lock === "1"}>
      {children}
      <Updates />
      {error && (
        <Text style={{ position: "absolute", left: 14, right: 14, top: 40, backgroundColor: "#2A2250", borderRadius: 12, padding: 10, color: theme.colors.warning }}>
          Couldn't refresh, these numbers may be out of date. {error}
        </Text>
      )}
    </LockGate>
  ) : (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }} />
  );
}
