import { Plus } from 'lucide-react-native';
import { Pressable, Text } from 'react-native';
import { T } from './Form';
import { theme } from './theme';

export function AddRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[T.row, { paddingVertical: 10, marginRight: 20 }]}>
      <Plus color={theme.colors.muted} size={16} /><Text style={[T.muted, { marginLeft: 6, fontSize: 13 }]}>{label}</Text>
    </Pressable>
  );
}
