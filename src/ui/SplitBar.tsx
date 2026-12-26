import { Text, View } from 'react-native';
import { formatTND } from '../engine/money';
import { T } from './Form';
import { theme } from './theme';

export const GOAL_COLORS = ['#8B3DFF', '#FF8A4C', '#6EE7B7', '#5BC0FF', '#FFB27F', '#F472B6', '#FACC15'];
export const UNASSIGNED = 'rgba(255,255,255,0.28)';

/** One bar for the whole account; legend with amount and %. */
export function SplitBar({ parts }: { parts: { label: string; amount: number; color: string }[] }) {
  const shown = parts.filter((p) => p.amount > 0);
  const total = shown.reduce((s, p) => s + p.amount, 0);
  return (
    <View>
      <View style={{ flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', marginVertical: 10, backgroundColor: 'rgba(255,255,255,0.08)' }}>
        {shown.map((p) => <View key={p.label} style={{ flex: p.amount, backgroundColor: p.color }} />)}
      </View>
      {shown.map((p) => (
        <View key={p.label} style={[T.row, { justifyContent: 'space-between', paddingVertical: 3 }]}>
          <View style={T.row}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: p.color, marginRight: 8 }} />
            <Text style={T.body}>{p.label}</Text>
          </View>
          <Text style={[T.muted, { fontVariant: ['tabular-nums'], color: theme.colors.text }]}>
            {formatTND(p.amount, { decimals: false })} <Text style={T.muted}>{total ? Math.round((p.amount / total) * 100) : 0}%</Text>
          </Text>
        </View>
      ))}
    </View>
  );
}
