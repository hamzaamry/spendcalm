import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useOnce } from './Once';
import { theme } from './theme';

export function GradientButton({ label, onPress, disabled }: { label: string; onPress: () => unknown; disabled?: boolean }) {
  const press = useOnce(onPress);
  return (
    <Pressable onPress={press} disabled={disabled} style={{ opacity: disabled ? 0.4 : 1 }}>
      <LinearGradient colors={[theme.colors.purple, theme.colors.orange]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.btn}>
        <Text style={s.label}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

const s = StyleSheet.create({
  btn: { padding: 12, borderRadius: 16, alignItems: 'center' },
  label: { color: theme.colors.text, fontFamily: theme.font.bold, fontSize: 14 },
});
