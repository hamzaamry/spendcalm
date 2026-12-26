import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect } from 'react-native-svg';
import { formatTND } from '../../engine/money';
import { T } from '../../ui/Form';
import { theme } from '../../ui/theme';

const H = 120;
/** Width-aware wrapper: charts draw in real pixels so lines stay crisp. */
function Sized({ children }: { children: (w: number) => React.ReactNode }) {
  const [w, setW] = useState(0);
  return <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: H }}>{w > 0 && children(w)}</View>;
}

/** Average spend per weekday; the priciest day in orange. */
export function WeekdayBars({ avg }: { avg: number[] }) {
  const max = Math.max(...avg);
  const top = max > 0 ? avg.indexOf(max) : -1;
  return (
    <View>
      <Sized>{(w) => {
        const slot = w / 7, bw = Math.min(28, slot * 0.6);
        return (
          <Svg width={w} height={H}>
            {avg.map((v, i) => {
              const h = max ? Math.max(3, (v / max) * (H - 8)) : 3;
              return <Rect key={i} x={i * slot + (slot - bw) / 2} y={H - h} width={bw} height={h} rx={6} fill={i === top ? theme.colors.orange : theme.colors.purple} opacity={i === top ? 1 : 0.75} />;
            })}
          </Svg>
        );
      }}</Sized>
      <View style={T.row}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <Text key={i} style={[T.muted, { flex: 1, textAlign: 'center' }]}>{d}</Text>)}
      </View>
    </View>
  );
}

/** Cumulative actual spending (solid) vs the straight-line plan (dashed). */
export function PaceChart({ actual, plan }: { actual: number[]; plan: number[] }) {
  const max = Math.max(1, ...plan, ...actual);
  const x = (i: number, w: number) => 6 + (i / Math.max(1, plan.length - 1)) * (w - 12);
  const y = (v: number) => H - 6 - (v / max) * (H - 12);
  const pts = (xs: number[], w: number) => xs.map((v, i) => `${x(i, w)},${y(v)}`).join(' ');
  const last = actual.length - 1;
  return (
    <Sized>{(w) => (
      <Svg width={w} height={H}>
        <Polyline points={pts(plan, w)} fill="none" stroke={theme.colors.muted} strokeWidth={1.5} strokeDasharray="5,5" />
        {actual.length > 1 && <Polyline points={pts(actual, w)} fill="none" stroke={theme.colors.orange} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />}
        {last >= 0 && <Circle cx={x(last, w)} cy={y(actual[last])} r={5} fill={theme.colors.orange} />}
      </Svg>
    )}</Sized>
  );
}

/** Net worth by month; last point is the live value. */
export function TrendLine({ values }: { values: number[] }) {
  if (values.length < 2) return <Text style={T.muted}>The trend appears after your first Month review.</Text>;
  const min = Math.min(...values), max = Math.max(...values), span = Math.max(1, max - min);
  return (
    <Sized>{(w) => {
      const xy = values.map((v, i) => [8 + (i / (values.length - 1)) * (w - 16), H - 8 - ((v - min) / span) * (H - 16)]);
      return (
        <Svg width={w} height={H}>
          <Line x1={0} x2={w} y1={H - 1} y2={H - 1} stroke={theme.colors.glassBorder} />
          <Polyline points={xy.map((p) => p.join(',')).join(' ')} fill="none" stroke={theme.colors.positive} strokeWidth={2.5} />
          {xy.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={i === xy.length - 1 ? 5 : 3} fill={theme.colors.positive} />)}
        </Svg>
      );
    }}</Sized>
  );
}

export const money0 = (m: number) => formatTND(m, { decimals: false });
