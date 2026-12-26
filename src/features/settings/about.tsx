import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFinance } from '../../state/FinanceProvider';
import { checkForUpdate, installedVersion, reopenPrompt, useUpdate } from '../../system/updates';
import { SwitchRow, T } from '../../ui/Form';
import { GlassCard } from '../../ui/GlassCard';

export function AboutPage() {
  const f = useFinance();
  const db = useSQLiteContext();
  const { phase } = useUpdate();
  const [result, setResult] = useState('');

  const check = async () => {
    if (phase === 'ready') return reopenPrompt();
    if (phase === 'downloading' || result === 'Checking…') return;
    setResult('Checking…');
    setResult({ new: '', current: 'Up to date', failed: "Couldn't check" }[await checkForUpdate(db)]);
  };

  const row = [T.row, { justifyContent: 'space-between' as const, paddingVertical: 16 }];
  return (
    <View>
      <GlassCard style={row}>
        <Text style={T.body}>Version</Text>
        <Text style={T.muted}>{installedVersion}</Text>
      </GlassCard>
      <Pressable onPress={check} accessibilityRole="button">
        <GlassCard style={row}>
          <Text style={T.body}>Check for updates</Text>
          <Text style={T.muted}>{phase === 'downloading' ? 'Downloading…' : phase === 'ready' ? 'Ready to install' : result}</Text>
        </GlassCard>
      </Pressable>
      <GlassCard>
        <SwitchRow label="Check automatically" value={f.data.settings.update_auto !== '0'} onChange={(on) => f.actions.setSetting('update_auto', on ? '1' : '0')} />
        <Text style={[T.muted, { marginTop: 8 }]}>Once a day, the app asks GitHub if a new version is out. Nothing about you or your money is sent.</Text>
      </GlassCard>
    </View>
  );
}
