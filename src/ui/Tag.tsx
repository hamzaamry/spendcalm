import { Text } from 'react-native';
import { theme } from './theme';

export function Tag({ label, color }: { label: string; color: string }) {
  return <Text style={{ color, backgroundColor: color + '26', fontFamily: theme.font.bold, fontSize: 11, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, overflow: 'hidden' }}>{label}</Text>;
}
