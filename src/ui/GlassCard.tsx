import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { theme } from './theme';

export function GlassCard({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

const s = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.glass,
    borderColor: theme.colors.glassBorder,
    borderWidth: 1,
    borderRadius: theme.radius.card,
    padding: 13,
    marginBottom: 10,
  },
});
