import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { theme } from './theme';

export function ProgressBar({ value, tone = 'gradient' }: { value: number; tone?: 'gradient' | 'warning' }) {
  const pct = `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` as const;
  const colors = tone === 'warning' ? [theme.colors.warning, theme.colors.warning] : [theme.colors.purple, theme.colors.orange];
  return (
    <View style={s.track}>
      <LinearGradient colors={colors as [string, string]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.fill, { width: pct }]} />
    </View>
  );
}

const s = StyleSheet.create({
  track: { height: 6, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 9, overflow: 'hidden', marginTop: 6, marginBottom: 4 },
  fill: { height: '100%', borderRadius: 9 },
});
