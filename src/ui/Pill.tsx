import { Pressable, StyleSheet, Text } from 'react-native';
import { theme } from './theme';

export function Pill({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.pill, active && s.on]}>
      <Text style={[s.text, active && s.textOn]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  pill: { paddingVertical: 5, paddingHorizontal: 11, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.1)', marginRight: 4, marginBottom: 4, alignSelf: 'flex-start' },
  on: { backgroundColor: '#FFFFFF' },
  text: { color: theme.colors.text, fontFamily: theme.font.regular, fontSize: 11.5 },
  textOn: { color: '#1A1033', fontFamily: theme.font.bold },
});
