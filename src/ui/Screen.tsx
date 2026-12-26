import { LinearGradient } from 'expo-linear-gradient';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from './theme';

// Background + purple (top-left) / orange (top-right) glow, then content inside safe area.
export function Screen({ children, scroll }: { children: React.ReactNode; scroll?: boolean }) {
  const insets = useSafeAreaInsets();
  const pad = { paddingTop: insets.top + 8, paddingHorizontal: 14, paddingBottom: scroll ? 110 : 10 };
  return (
    <View style={s.root}>
      <LinearGradient colors={['rgba(139,61,255,0.6)', 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 0.5 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(255,138,76,0.5)', 'transparent']} start={{ x: 1, y: 0 }} end={{ x: 0.3, y: 0.4 }} style={StyleSheet.absoluteFill} />
      {scroll ? <ScrollView contentContainerStyle={pad}>{children}</ScrollView> : <View style={[{ flex: 1 }, pad]}>{children}</View>}
    </View>
  );
}

const s = StyleSheet.create({ root: { flex: 1, backgroundColor: theme.colors.bg } });
