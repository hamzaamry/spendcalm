import { Delete } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { pressKey } from '../engine/money';
import { theme } from './theme';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];

export function Numpad({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <View style={s.grid}>
      {KEYS.map((k) => (
        <Pressable key={k} onPress={() => onChange(pressKey(value, k))} style={({ pressed }) => [s.key, pressed && { backgroundColor: 'rgba(255,255,255,0.16)' }]} accessibilityLabel={k === '⌫' ? 'Delete' : k}>
          {k === '⌫' ? <Delete color={theme.colors.text} size={22} /> : <Text style={s.text}>{k}</Text>}
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  key: { width: '32%', height: 50, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.07)', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  text: { color: theme.colors.text, fontFamily: theme.font.semibold, fontSize: 22 },
});
