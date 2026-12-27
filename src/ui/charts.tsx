import { useContext, useEffect, useState } from 'react';
import { Animated, Easing, Pressable, useAnimatedValue, View } from 'react-native';
import Svg, { Circle, Line as SvgLine, Path } from 'react-native-svg';
import { weekday, type Tx } from '../engine/core';
import { addDays } from '../engine/period';
import type { Month, Slice } from '../engine/stats';
import type { ISODate, Millimes } from '../engine/types';
import { dd, month, plural, short } from './date';
import { Dot, moving, Mute, Num, Tap, Txt, useFmt } from './kit';
import { Enter, ms, useTween } from './motion';
import { C } from './theme';

const APath = Animated.createAnimatedComponent(Path);
export const pct = (v: number, total: number) => {
  const p = (v / total) * 100;
  return p < 1 ? 'under 1%' : `${Math.round(p)}%`;
};

/** Draws itself once, slice after slice, whenever its data changes. */
export function Pie({
  xs,
  total,
  sel,
  onSel,
}: {
  xs: Slice[];
  total: Millimes;
  sel: string;
  onSel: (name: string) => void;
}) {
  const R = 86;
  const M = 104;
  const L = 2 * Math.PI * R;
  const SIZE = 216;
  const { T } = useFmt();
  const one = xs.find((x) => x.name === sel);
  const v = useAnimatedValue(0);
  const enter = useContext(Enter);
  const key = xs.map((x) => x.name + x.v).join();
  useEffect(() => {
    v.setValue(0);
    const a = Animated.timing(v, {
      toValue: 1,
      duration: ms(700),
      delay: ms(80),
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: false,
    });
    a.start();
    return () => a.stop();
  }, [key, enter, v]);
  const starts = xs.map((_, i) => xs.slice(0, i).reduce((s, x) => s + x.v, 0) / total);
  const pick = (x: number, y: number) => {
    const dx = (x / SIZE) * 208 - M;
    const dy = (y / SIZE) * 208 - M;
    const d = Math.hypot(dx, dy);
    if (moving.now || d < 60 || d > 108) return onSel('');
    const a = (Math.atan2(dx, -dy) / (2 * Math.PI) + 1) % 1;
    const i = starts.reduce((k, s, j) => (a >= s ? j : k), 0);
    onSel(xs[i].name === sel ? '' : xs[i].name);
  };
  return (
    <Pressable
      onPress={(e) => pick(e.nativeEvent.locationX, e.nativeEvent.locationY)}
      accessibilityLabel={`Spending split: ${xs.map((x) => `${x.name} ${pct(x.v, total)}`).join(', ')}`}
      style={{
        width: SIZE,
        height: SIZE,
        alignSelf: 'center',
        marginTop: 12,
        marginBottom: 14,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg
        width={SIZE}
        height={SIZE}
        viewBox="0 0 208 208"
        pointerEvents="none"
        style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}
      >
        {xs.map((x, i) => {
          const part = x.v / total;
          const gap = xs.length > 1 ? Math.min(2.4, (part * L) / 2) : 0;
          const len = part * L - gap;
          const from = starts[i] + gap / 2 / L;
          const a0 = from * 2 * Math.PI;
          const a1 = a0 + (len / L) * 2 * Math.PI;
          const at = (a: number) => `${M + R * Math.cos(a)} ${M + R * Math.sin(a)}`;
          const mid = at((a0 + a1) / 2);
          return (
            <APath
              key={x.name}
              d={`M${at(a0)}A${R} ${R} 0 0 1 ${mid}A${R} ${R} 0 0 1 ${at(a1)}`}
              stroke={x.col}
              strokeWidth={30}
              fill="none"
              opacity={one && one !== x ? 0.35 : 1}
              strokeDasharray={[len, L]}
              strokeDashoffset={v.interpolate({
                inputRange: [0, starts[i], Math.min(1, starts[i] + part), 1.001].map((k, j) => k + j * 1e-6),
                outputRange: [len, len, 0, 0],
              })}
            />
          );
        })}
      </Svg>
      <View pointerEvents="none" style={{ alignItems: 'center', width: 124 }}>
        <Mute numberOfLines={2} maxFontSizeMultiplier={1.1} style={{ textAlign: 'center' }}>
          {one ? one.name : 'Spent'}
        </Mute>
        <Num v={one ? one.v : total} s={T(one ? one.v : total).length > 10 ? 20 : 25} u={0.5} w={700} />
        {one && <Mute maxFontSizeMultiplier={1.1}>{pct(one.v, total)}</Mute>}
      </View>
    </Pressable>
  );
}

function Col({ h, c, w, o = 1 }: { h: number; c: string; w: number; o?: number }) {
  const v = useTween(1, { ms: 420, delay: 80, native: true });
  return (
    <Animated.View
      style={{
        width: w,
        height: Math.max(h, 0),
        backgroundColor: c,
        opacity: o,
        borderTopLeftRadius: Math.min(w / 2, h),
        borderTopRightRadius: Math.min(w / 2, h),
        transformOrigin: 'bottom',
        transform: [{ scaleY: v }],
      }}
    />
  );
}
/** One bar per item, one colour; `hi` is the one in full colour. `line`: a limit to compare with. */
export function OneBars({
  xs,
  hi,
  c = C.blue,
  line = 0,
}: {
  xs: { l: string; v: Millimes }[];
  hi: number;
  c?: string;
  line?: Millimes;
}) {
  const { W } = useFmt();
  const max = Math.max(1, line, ...xs.map((x) => x.v));
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={xs.map((x) => `${x.l} ${W(x.v)}`).join(', ')}
    >
      <View
        style={{
          flexDirection: 'row',
          height: 112,
          alignItems: 'flex-end',
          borderBottomWidth: 1,
          borderColor: C.axis,
        }}
      >
        {/* behind the bars, so it never crosses a number */}
        {line > 0 && (
          <View
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: (line / max) * 86,
              borderTopWidth: 1.5,
              borderStyle: 'dashed',
              borderColor: C.mu,
            }}
          />
        )}
        {xs.map((x, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            <Txt
              s={11.5}
              w={i === hi ? 700 : 400}
              c={i === hi ? C.ink : C.mu}
              maxFontSizeMultiplier={1.15}
              style={{ marginBottom: 5, paddingHorizontal: 3, backgroundColor: C.s1 }}
            >
              {W(x.v)}
            </Txt>
            <Col h={(x.v / max) * 86} w={26} c={c} o={i === hi ? 1 : 0.5} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', marginTop: 7 }}>
        {xs.map((x, i) => (
          <Txt
            key={i}
            s={11.5}
            w={i === hi ? 700 : 400}
            c={i === hi ? C.ink : C.mu}
            maxFontSizeMultiplier={1.15}
            style={{ flex: 1, textAlign: 'center' }}
          >
            {x.l}
          </Txt>
        ))}
      </View>
    </View>
  );
}
export const Key = ({ xs }: { xs: [string, string][] }) => (
  <View style={{ flexDirection: 'row', gap: 16, marginBottom: 10, flexWrap: 'wrap' }}>
    {xs.map(([c, l]) => (
      <View key={l} style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Dot c={c} />
        <Mute>{l}</Mute>
      </View>
    ))}
  </View>
);

/** Money in and out of each month. Tap one to read it. */
export function InOut({ ms: xs, sel, onSel }: { ms: Month[]; sel: number; onSel: (n: number) => void }) {
  const { W } = useFmt();
  const max = Math.max(1, ...xs.flatMap((x) => [x.income, x.spent]));
  return (
    <View>
      <Key
        xs={[
          [C.blue, 'Came in'],
          [C.orange, 'Went out'],
        ]}
      />
      <View style={{ flexDirection: 'row' }}>
        {xs.map((x) => (
          <Pressable
            key={x.n}
            onPress={() => {
              if (!moving.now) onSel(x.n);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: x.n === sel }}
            accessibilityLabel={`${month(x.end)}: ${W(x.income)} in, ${W(x.spent)} out`}
            style={{ flex: 1 }}
          >
            <View
              style={{
                height: 108,
                flexDirection: 'row',
                alignItems: 'flex-end',
                justifyContent: 'center',
                gap: 2,
                borderBottomWidth: 1,
                borderColor: C.axis,
              }}
            >
              <Col h={(x.income / max) * 100} w={16} c={C.blue} o={x.n === sel ? 1 : 0.5} />
              <Col h={(x.spent / max) * 100} w={16} c={C.orange} o={x.n === sel ? 1 : 0.5} />
            </View>
            <Txt
              s={11.5}
              w={x.n === sel ? 700 : 400}
              c={x.n === sel ? C.ink : C.mu}
              maxFontSizeMultiplier={1.15}
              style={{ textAlign: 'center', marginTop: 7 }}
            >
              {month(x.end)}
            </Txt>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** A small label on the savings line: centred on `center`, or against the right edge without it. */
const Tag = ({
  top,
  center,
  muted,
  children,
}: {
  top: number;
  center?: number;
  muted?: boolean;
  children: string;
}) => (
  <Txt
    s={11.5}
    w={muted ? 400 : 700}
    c={muted ? C.mu : C.ink}
    maxFontSizeMultiplier={1.1}
    numberOfLines={1}
    style={[
      { position: 'absolute', top },
      center === undefined ? { right: 0 } : { left: center - 50, width: 100, textAlign: 'center' },
    ]}
  >
    {children}
  </Txt>
);

/** What I saved, and where it goes if I keep the same pace. */
export function SavingsLine({ xs, pace, until }: { xs: Month[]; pace: Millimes; until: string }) {
  const { W } = useFmt();
  const [w, setW] = useState(0);
  const H = 126;
  const TOP = 26;
  const BASE = 104;
  const UNDER = BASE + 5; // the row of month names
  const N = pace > 0 ? 6 : 0;
  const last = xs.length - 1;
  const now = xs[last].saved;
  const then = now + pace * N;
  const max = Math.max(1, then, ...xs.map((x) => x.saved));
  const X = (k: number) => 8 + (k / (last + N || 1)) * (w - 16);
  const Y = (v: number) => BASE - (Math.max(0, v) / max) * (BASE - TOP);
  const pts = xs.map((x, k) => `${X(k)} ${Y(x.saved)}`).join('L');
  const open = useTween(1, { ms: 700, delay: 80 });
  const mid = Math.max(24, Math.min(w - 60, X(last)));
  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{ height: H + 4 }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Savings: ${xs.map((x) => `${month(x.end)} ${W(x.saved)}`).join(', ')}${N ? `, about ${W(then)} in ${until}` : ''}`}
    >
      {w > 0 && (
        <Animated.View
          style={{
            height: H + 4,
            overflow: 'hidden',
            width: open.interpolate({ inputRange: [0, 1], outputRange: [0, w] }),
          }}
        >
          <View style={{ width: w, height: H + 4 }}>
            <Svg width={w} height={H}>
              <SvgLine x1={0} x2={w} y1={BASE + 0.5} y2={BASE + 0.5} stroke={C.axis} />
              {last > 0 && (
                <>
                  <Path d={`M${X(0)} ${BASE}L${pts}L${X(last)} ${BASE}z`} fill={C.save} opacity={0.16} />
                  <Path d={`M${pts}`} fill="none" stroke={C.save} strokeWidth={2} strokeLinejoin="round" />
                </>
              )}
              {N > 0 && (
                <>
                  <Path
                    d={`M${X(last)} ${Y(now)}L${X(last + N)} ${Y(then)}`}
                    stroke={C.save}
                    strokeWidth={2}
                    strokeDasharray="4 5"
                    fill="none"
                  />
                  <Circle cx={X(last + N)} cy={Y(then)} r={4} fill={C.s1} stroke={C.save} strokeWidth={2} />
                </>
              )}
              <Circle cx={X(last)} cy={Y(now)} r={4.5} fill={C.save} stroke={C.s1} strokeWidth={2} />
            </Svg>
            {N > 0 && <Tag top={Y(then) - 24}>{`about ${W(then)}`}</Tag>}
            {N > 0 && (
              <Tag top={UNDER} muted>
                {until}
              </Tag>
            )}
            <Tag top={Y(now) - 24} center={N ? mid : w - 24}>
              {W(now)}
            </Tag>
            <Tag top={UNDER} center={N ? mid : w - 16} muted>
              Now
            </Tag>
            {last > 0 && (
              <Mute
                s={11.5}
                maxFontSizeMultiplier={1.1}
                style={{ position: 'absolute', left: 0, top: UNDER }}
              >
                {month(xs[0].end)}
              </Mute>
            )}
          </View>
        </Animated.View>
      )}
    </View>
  );
}

/** One past day of the calendar: its number, what I spent, and a dot for an automatic payment. */
function Day({
  d,
  spent,
  max,
  auto,
  on,
  onPress,
}: {
  d: ISODate;
  spent: Millimes;
  max: Millimes;
  auto: boolean;
  on: boolean;
  onPress: () => void;
}) {
  const { T, W } = useFmt();
  return (
    <Tap
      onPress={onPress}
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${short(d)}: ${spent ? T(spent) : 'nothing spent'}`}
      style={{
        flex: 1,
        height: 42,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: on ? C.ink : 'transparent',
        backgroundColor: spent
          ? `rgba(57,135,229,${(0.22 + (0.6 * spent) / max).toFixed(2)})`
          : 'transparent',
      }}
    >
      <Txt s={11} c="#d6d3da" maxFontSizeMultiplier={1.1}>
        {dd(d)}
      </Txt>
      {!!spent && (
        <Txt s={11.5} w={700} c="#fff" numberOfLines={1} maxFontSizeMultiplier={1.05}>
          {W(spent)}
        </Txt>
      )}
      {auto && (
        <View
          style={{
            position: 'absolute',
            top: 2,
            right: 2,
            width: 4,
            height: 4,
            borderRadius: 4,
            backgroundColor: '#fff',
          }}
        />
      )}
    </Tap>
  );
}

/** Each day of the month, darker where I spent more. */
export function Calendar({
  start,
  end,
  today,
  all,
  sel,
  onSel,
}: {
  start: ISODate;
  end: ISODate;
  today: ISODate;
  all: Tx[];
  sel: string;
  onSel: (d: ISODate) => void;
}) {
  const by: Record<ISODate, Millimes> = {};
  const auto = new Set<ISODate>();
  const last = end < today ? end : today;
  const days: (ISODate | null)[] = Array(weekday(start) - 1).fill(null);
  all.forEach((t) => {
    if (t.job) auto.add(t.d);
    else by[t.d] = (by[t.d] ?? 0) + t.a;
  });
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  while (days.length % 7) days.push(null);
  const max = Math.max(1, ...Object.values(by));
  const none = days.filter((d) => d && d <= last && !by[d]).length;
  return (
    <View>
      <Txt w={600} s={15.5} style={{ marginTop: 8, marginBottom: 10 }}>
        {plural(none, 'day')} without spending{end < today ? '' : ' so far'}
      </Txt>
      <View style={{ flexDirection: 'row' }}>
        {'MTWTFSS'.split('').map((d, i) => (
          <Mute
            key={i}
            s={11}
            maxFontSizeMultiplier={1.1}
            style={{ flex: 1, textAlign: 'center', marginBottom: 4 }}
          >
            {d}
          </Mute>
        ))}
      </View>
      {Array.from({ length: days.length / 7 }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 4, marginBottom: 4 }}>
          {days.slice(r * 7, r * 7 + 7).map((d, i) =>
            !d || d > last ? (
              <View key={i} style={{ flex: 1, height: 42, alignItems: 'center', justifyContent: 'center' }}>
                {d && (
                  <Mute s={11} maxFontSizeMultiplier={1.1} style={{ opacity: 0.5 }}>
                    {dd(d)}
                  </Mute>
                )}
              </View>
            ) : (
              <Day
                key={i}
                d={d}
                spent={by[d] ?? 0}
                max={max}
                auto={auto.has(d)}
                on={d === sel}
                onPress={() => onSel(d)}
              />
            ),
          )}
        </View>
      ))}
      {!sel && (
        <Mute style={{ marginTop: 8 }}>
          Tap a day to see it.{auto.size ? ' A white dot is an automatic payment.' : ''}
        </Mute>
      )}
    </View>
  );
}
