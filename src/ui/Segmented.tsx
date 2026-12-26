import { Pressable, Text, View, type ViewStyle } from 'react-native';
import { theme } from './theme';

/** Tab switcher; labels are the capitalized values. */
export function Segmented<V extends string>({ value, options, onChange, style }: { value: V; options: V[]; onChange: (v: V) => void; style?: ViewStyle }) {
  return (
    <View style={[{ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 14, padding: 3 }, style]}>
      {options.map((k) => (
        <Pressable key={k} onPress={() => onChange(k)} style={{ flex: 1, paddingVertical: 8, borderRadius: 11, alignItems: 'center', backgroundColor: value === k ? '#fff' : 'transparent' }}>
          <Text style={{ fontFamily: theme.font.bold, fontSize: 13, color: value === k ? '#1A1033' : theme.colors.text }}>{k[0].toUpperCase() + k.slice(1)}</Text>
        </Pressable>
      ))}
    </View>
  );
}
