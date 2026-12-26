import { Text, type TextStyle } from 'react-native';
import { formatTND } from '../engine/money';
import { theme } from './theme';

export function AmountText({ millimes, size = 16, muted, color, style }: { millimes: number; size?: number; muted?: boolean; color?: string; style?: TextStyle }) {
  return (
    <Text style={[{ fontSize: size, fontFamily: theme.font.extrabold, color: color ?? (muted ? theme.colors.muted : theme.colors.text), fontVariant: ['tabular-nums'] }, style]}>
      {formatTND(millimes)}
    </Text>
  );
}
