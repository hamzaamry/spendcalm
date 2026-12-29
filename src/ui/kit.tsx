import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeClosed,
  Target,
  GripVertical,
  House,
  Plus,
  Repeat,
  ArrowLeftRight,
  ArrowRight,
  SlidersHorizontal,
  ChartNoAxesColumn,
  Wallet,
} from 'lucide-react-native';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import {
  Animated,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useAnimatedValue,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { formatTND } from '../engine/money';
import type { Millimes } from '../engine/types';
import { EASE, ms, reduced, useTween } from './motion';
import { C, FONT } from './theme';

// ---------- amounts
/** True where amounts must show as dots. Forms turn it off: you need to see what you type. */
export const Mask = createContext(false);
export function useFmt() {
  const mask = useContext(Mask);
  const F = (x: Millimes) => (mask ? '●●●' : formatTND(x));
  return { mask, F, T: (x: Millimes) => `${F(x)}TND`, W: (x: Millimes) => F(Math.round(x / 1000) * 1000) };
}

// ---------- text
type TxtProps = TextProps & { w?: keyof typeof FONT; s?: number; c?: string };
export function Txt({ w = 400, s = 14.5, c = C.ink, style, ...p }: TxtProps) {
  return (
    <Text
      maxFontSizeMultiplier={s > 24 ? 1.15 : s > 18 ? 1.3 : 1.6}
      {...p}
      style={[
        {
          fontFamily: FONT[w],
          fontSize: s,
          color: c,
          // the font of the Pluxee card draws a different 1 when digits are all as wide
          fontVariant: w === 'pluxee' ? [] : ['tabular-nums'],
          includeFontPadding: false,
        },
        style,
      ]}
    />
  );
}
export const Mute = (p: TxtProps) => <Txt c={C.mu} s={13.5} {...p} />;
export const H = (p: TxtProps) => (
  <Txt w={600} s={19} accessibilityRole="header" {...p} style={[{ letterSpacing: -0.4 }, p.style]} />
);
export const Say = (p: TxtProps) => (
  <Txt w={600} s={27} {...p} style={[{ letterSpacing: -0.9, lineHeight: 32 }, p.style]} />
);

/** Digits that changed roll to the new one, the others stay still. */
export function Num({
  v,
  s,
  c = C.ink,
  unit = C.mu,
  u = 0.42,
  w = 600,
}: {
  v: Millimes;
  s: number;
  c?: string;
  unit?: string;
  u?: number;
  w?: keyof typeof FONT;
}) {
  const { mask, F } = useFmt();
  const text = F(v);
  const [old, setOld] = useState({ text, v, mask });
  const [roll, setRoll] = useState<{ from: string; up: boolean } | null>(null);
  if (old.text !== text) {
    setRoll(old.mask === mask && !reduced() ? { from: old.text, up: v > old.v } : null);
    setOld({ text, v, mask });
  }
  const size = mask ? s * 0.42 : s;
  const ls = -s * 0.045;
  const at = (x: string) => (x + '.').indexOf('.');
  const st = mask ? { letterSpacing: 1, lineHeight: Math.round(s * 1.3) } : { letterSpacing: ls }; // same height hidden or not
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'baseline', flexShrink: 1 }}
      accessible
      accessibilityLabel={mask ? 'Amount hidden' : `${text} TND`}
    >
      {roll ? (
        <View style={{ flexDirection: 'row' }}>
          {[...text].map((ch, i) => {
            const before = roll.from[i - at(text) + at(roll.from)] ?? '';
            return ch === before || !/\d/.test(ch) ? (
              <Txt key={i} w={w} s={size} c={c} style={st}>
                {ch}
              </Txt>
            ) : (
              <Digit
                key={`${i}${ch}${text}`}
                to={ch}
                from={/\d/.test(before) ? before : ''}
                up={roll.up}
                delay={140 + i * 35}
                text={{ w, s: size, c, style: st }}
                onEnd={
                  i === text.length - 1 || !/\d/.test(text.slice(i + 1)) ? () => setRoll(null) : undefined
                }
              />
            );
          })}
        </View>
      ) : (
        <Txt
          w={w}
          s={size}
          c={c}
          style={[st, { flexShrink: 1, textAlign: 'right' }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {text}
        </Txt>
      )}
      <Txt
        w={w === 'pluxee' ? w : 600}
        s={s * u}
        c={unit}
        maxFontSizeMultiplier={s > 24 ? 1.15 : 1.3}
        style={{ marginLeft: 3 }}
      >
        TND
      </Txt>
    </View>
  );
}
function Digit({
  to,
  from,
  up,
  delay,
  text,
  onEnd,
}: {
  to: string;
  from: string;
  up: boolean;
  delay: number;
  text: TxtProps;
  onEnd?: () => void;
}) {
  const v = useAnimatedValue(0);
  const end = useRef(onEnd);
  const h = (text.s ?? 14) * 1.35;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: ms(460), delay, easing: EASE, useNativeDriver: true }).start(
      ({ finished }) => finished && end.current?.(),
    );
  }, [v, delay]);
  const y = (a: number, b: number) => ({
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [a, b] }) }],
  });
  return (
    <View style={{ overflow: 'hidden' }}>
      <Animated.View style={y(up ? h : -h, 0)}>
        <Txt {...text}>{to}</Txt>
      </Animated.View>
      <Animated.View
        style={[StyleSheet.absoluteFill, y(0, up ? -h : h)]}
        importantForAccessibility="no-hide-descendants"
      >
        <Txt {...text}>{from}</Txt>
      </Animated.View>
    </View>
  );
}

// ---------- touch
/** A section is being moved: the finger that lifts it must not also press what is under it. */
export const moving = { now: false };
export const setMoving = (x: boolean) => {
  moving.now = x;
};
const APressable = Animated.createAnimatedComponent(Pressable);
/** Every button: shrinks a little under the finger, and ignores taps while its last one is still being saved. */
export function Tap({
  onPress,
  style,
  children,
  flat,
  ...p
}: Omit<PressableProps, 'onPress' | 'style' | 'children'> & {
  onPress?: () => unknown;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  flat?: boolean;
}) {
  const v = useAnimatedValue(0);
  const busy = useRef(false);
  const go = (to: number, d: number) =>
    Animated.timing(v, { toValue: to, duration: ms(d), easing: EASE, useNativeDriver: true }).start();
  const press = async () => {
    if (busy.current || moving.now) return;
    busy.current = true;
    // after saving, stay busy until the form is really gone: a quick extra tap must not save twice
    try {
      const r = onPress?.();
      if (r instanceof Promise) {
        await r;
        await new Promise((ok) => setTimeout(ok, 400));
      }
    } finally {
      busy.current = false;
    }
  };
  return (
    <APressable
      accessibilityRole="button"
      {...p}
      onPressIn={() => go(1, 70)}
      onPressOut={() => go(0, 220)}
      onPress={press}
      style={[
        style,
        flat || reduced()
          ? { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] }) }
          : { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) }] },
      ]}
    >
      {children}
    </APressable>
  );
}
export const Cta = ({ label, onPress }: { label: string; onPress: () => unknown }) => (
  <Tap onPress={onPress} style={st.cta}>
    <Txt w={700} s={15.5} c={C.onAc}>
      {label}
    </Txt>
  </Tap>
);
/** A quiet button: text only. */
export const Quiet = ({ label, onPress, red }: { label: string; onPress: () => unknown; red?: boolean }) => (
  <Tap onPress={onPress} style={{ alignItems: 'center', paddingVertical: 13 }}>
    <Txt w={500} c={red ? C.red : C.mu}>
      {label}
    </Txt>
  </Tap>
);
/** The small pill next to a heading. */
export const Add = ({
  label,
  onPress,
  bg = C.s2,
}: {
  label: string;
  onPress: () => unknown;
  bg?: string;
}) => (
  <Tap onPress={onPress} hitSlop={8} style={[st.add, { backgroundColor: bg }]}>
    <Txt w={600} s={13.5}>
      {label}
    </Txt>
  </Tap>
);
export const Round = ({
  icon,
  label,
  onPress,
  bg = C.s2,
}: {
  icon: IconName;
  label: string;
  onPress: () => unknown;
  bg?: string;
}) => (
  <Tap onPress={onPress} accessibilityLabel={label} hitSlop={4} style={[st.ico, { backgroundColor: bg }]}>
    <Icon name={icon} />
  </Tap>
);

const ICONS = {
  home: House,
  sav: Target,
  plus: Plus,
  plan: Repeat,
  stats: ChartNoAxesColumn,
  wal: Wallet,
  gear: SlidersHorizontal,
  back: ChevronLeft,
  fwd: ChevronRight,
  outw: ArrowUpRight,
  inw: ArrowDownLeft,
  swap: ArrowLeftRight,
  to: ArrowRight,
  eye: Eye,
  shut: EyeClosed,
  copy: Copy,
  grip: GripVertical,
  down: Download,
};
export type IconName = keyof typeof ICONS;
export function Icon({ name, size = 19, c = C.ink }: { name: IconName; size?: number; c?: string }) {
  const I = ICONS[name];
  return <I size={size} color={c} strokeWidth={1.9} />;
}

// ---------- layout
export const Line = ({ style, ...p }: { style?: StyleProp<ViewStyle>; children: ReactNode }) => (
  <View {...p} style={[st.line, style]} />
);
export const Panel = ({ style, ...p }: { style?: StyleProp<ViewStyle>; children: ReactNode }) => (
  <View {...p} style={[st.pan, style]} />
);
export const Head = ({ title, right }: { title: string; right?: ReactNode }) => (
  <Line style={{ minHeight: 34 }}>
    <H style={{ flexShrink: 1 }}>{title}</H>
    {right}
  </Line>
);
export const Circ = ({ children, bg = C.s2 }: { children: ReactNode; bg?: string }) => (
  <View style={[st.ico, { backgroundColor: bg }]} importantForAccessibility="no-hide-descendants">
    {children}
  </View>
);
export const Dot = ({ c }: { c: string }) => (
  <View style={{ width: 9, height: 9, borderRadius: 9, backgroundColor: c, marginRight: 9 }} />
);

/** Icon, title, one line under it, and an amount or a button. */
export function Row({
  left,
  title,
  sub,
  right,
  onPress,
  rc,
  label,
}: {
  left?: ReactNode;
  title: ReactNode;
  sub?: string;
  right?: ReactNode;
  onPress?: () => unknown;
  rc?: string;
  label?: string;
}) {
  const body = (
    <>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        {typeof title === 'string' ? (
          <Txt w={600} numberOfLines={2}>
            {title}
          </Txt>
        ) : (
          title
        )}
        {!!sub && <Mute>{sub}</Mute>}
      </View>
      {typeof right === 'string' ? (
        <Txt
          w={600}
          c={rc}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ textAlign: 'right', maxWidth: '40%' }}
        >
          {right}
        </Txt>
      ) : (
        right
      )}
    </>
  );
  return onPress ? (
    <Tap flat onPress={onPress} accessibilityLabel={label} style={st.row}>
      {body}
    </Tap>
  ) : (
    <View style={st.row}>{body}</View>
  );
}
export const Empty = ({ children }: { children: string }) => (
  <Mute style={{ paddingVertical: 10 }}>{children}</Mute>
);

export function Bar({
  p,
  h = 8,
  c = C.ac,
  bg = C.s3,
  style,
}: {
  p: number;
  h?: number;
  c?: string;
  bg?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const v = useTween(Math.max(0, Math.min(1, p)) * 100, { ms: 500, delay: 100 });
  return (
    <View style={[{ height: h, borderRadius: h, backgroundColor: bg, overflow: 'hidden' }, style]}>
      <Animated.View
        style={{
          height: h,
          borderRadius: h,
          backgroundColor: c,
          width: v.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
        }}
      />
    </View>
  );
}
const ACircle = Animated.createAnimatedComponent(Circle);
/** A round track, filled from the top as far as `v` (0 to 1) says. */
export function Arc({
  v,
  size,
  r,
  width,
  c,
  bg,
  on,
}: {
  v: Animated.Value;
  size: number;
  r: number;
  width: number;
  c: string | Animated.AnimatedInterpolation<string>;
  bg: string;
  on: boolean; // false = only the track: a round end would still show a dot at 0
}) {
  const length = 2 * Math.PI * r;
  const circle = { cx: size / 2, cy: size / 2, r, strokeWidth: width, fill: 'none' };
  return (
    <Svg
      width={size}
      height={size}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { transform: [{ rotate: '-90deg' }] }]}
    >
      <Circle {...circle} stroke={bg} />
      {on && (
        <ACircle
          {...circle}
          stroke={c}
          strokeLinecap="round"
          strokeDasharray={[length, length]}
          strokeDashoffset={v.interpolate({
            inputRange: [0, 1],
            outputRange: [length, 0],
            extrapolate: 'clamp',
          })}
        />
      )}
    </Svg>
  );
}
/** `next`: how far it will be soon, in a paler colour. */
export function Ring({
  p,
  next = 0,
  size,
  c = C.ac,
  children,
}: {
  p: number;
  next?: number;
  size: number;
  c?: string;
  children?: ReactNode;
}) {
  const to = Math.max(0, Math.min(1, p || 0));
  const v = useTween(to, { ms: 600, delay: 100 });
  const soon = useTween(Math.max(to, Math.min(1, next || 0)), { ms: 600, delay: 100 });
  const arc = { size, r: size * 0.45, width: size * 0.09 };
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {next > to && <Arc {...arc} v={soon} c={`${c}9e`} bg={C.ring} on />}
      <Arc {...arc} v={v} c={c} bg={next > to ? 'transparent' : C.ring} on={to > 0} />
      {children}
    </View>
  );
}

/** What is selected slides to its new place. */
export function Seg<V extends string>({
  value,
  options,
  onChange,
  bg = C.s1,
}: {
  value: V;
  options: [V, string][];
  onChange: (v: V) => void;
  bg?: string;
}) {
  const [w, setW] = useState(0);
  const x = useAnimatedValue(0);
  const i = Math.max(
    0,
    options.findIndex((o) => o[0] === value),
  );
  const one = w / options.length;
  const seen = useRef(false);
  useEffect(() => {
    if (!one) return;
    if (!seen.current) {
      seen.current = true;
      x.setValue(i * one);
      return;
    }
    Animated.timing(x, { toValue: i * one, duration: ms(280), easing: EASE, useNativeDriver: true }).start();
  }, [i, one, x]);
  return (
    <View style={{ backgroundColor: bg, borderRadius: 99, padding: 5 }}>
      <View style={{ flexDirection: 'row' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 && (
          <Animated.View
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              width: one,
              borderRadius: 99,
              backgroundColor: C.s3,
              transform: [{ translateX: x }],
            }}
          />
        )}
        {options.map(([v, l]) => (
          <Pressable
            key={v}
            onPress={() => {
              if (!moving.now) onChange(v);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: v === value }}
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: 11,
              paddingHorizontal: 4,
            }}
          >
            <Txt
              w={600}
              s={14}
              c={v === value ? C.ink : C.mu}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              maxFontSizeMultiplier={1.25}
            >
              {l}
            </Txt>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// ---------- form pieces
export type Option = [value: string, label: string, sub?: string, dot?: string];
export const Chip = ({
  on,
  label,
  sub,
  dot,
  onPress,
  tight,
}: {
  on?: boolean;
  label: string;
  sub?: string;
  dot?: string; // a card's colour
  onPress: () => unknown;
  tight?: boolean;
}) => (
  <Tap
    onPress={onPress}
    accessibilityState={{ selected: !!on }}
    style={[st.chip, tight && { paddingHorizontal: 11 }, { backgroundColor: on ? C.ink : C.s2 }]}
  >
    <Line style={{ justifyContent: 'flex-start', gap: 0 }}>
      {!!dot && <Dot c={dot} />}
      <Txt w={on ? 600 : 500} s={14} c={on ? C.dark : C.ink} style={{ flexShrink: 1 }}>
        {label}
      </Txt>
    </Line>
    {!!sub && (
      <Txt w={500} s={12.5} c={on ? '#4a4850' : C.mu}>
        {sub}
      </Txt>
    )}
  </Tap>
);
export const Chips = ({
  value,
  options,
  onChange,
}: {
  value?: string;
  options: Option[];
  onChange: (v: string) => void;
}) => (
  <View style={st.wrap}>
    {options.map(([v, l, s, dot]) => (
      <Chip key={v} on={v === value} label={l} sub={s} dot={dot} onPress={() => onChange(v)} />
    ))}
  </View>
);
export const Label = (p: TxtProps) => <Mute {...p} style={[{ marginTop: 20, marginBottom: 8 }, p.style]} />;
export const Field = ({ label, ...p }: TextInputProps & { label: string }) => (
  <View>
    <Label>{label}</Label>
    <TextInput
      accessibilityLabel={label}
      placeholderTextColor={C.dim}
      selectionColor={C.ac}
      cursorColor={C.ac}
      maxFontSizeMultiplier={1.6}
      {...p}
      style={st.input}
    />
  </View>
);
/** The big amount in the middle of a sheet. */
export const Amount = ({ label = 'Amount in TND', ...p }: TextInputProps & { label?: string }) => (
  <View>
    <Label style={{ textAlign: 'center' }}>{label}</Label>
    <TextInput
      accessibilityLabel={label}
      keyboardType="decimal-pad"
      placeholder="13.2"
      placeholderTextColor="#5d5b65"
      selectionColor={C.ac}
      cursorColor={C.ac}
      maxFontSizeMultiplier={1.15}
      selectTextOnFocus
      {...p}
      style={st.amount}
    />
  </View>
);
/** A small amount inside a row or a drawing: tapping it selects what is there. */
export function PriceInput(p: TextInputProps) {
  const [focused, setFocused] = useState(false);
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  // without its keyboard it is done: tapping it again selects the amount again
  useEffect(() => {
    if (!focused) return;
    const hidden = Keyboard.addListener('keyboardDidHide', () => ref.current?.blur());
    return () => hidden.remove();
  }, [focused]);
  return (
    <TextInput
      ref={ref}
      keyboardType="decimal-pad"
      placeholder="0"
      placeholderTextColor={C.dim}
      selectionColor={C.ac}
      cursorColor={C.ac}
      {...p}
      // Android selects the text once more at the next layout, which comes after the first digit:
      // typing 215 gave 15. Turning it off once focused leaves only the first selection.
      selectTextOnFocus={!focused}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    />
  );
}
export function Switch({ on }: { on: boolean }) {
  const v = useAnimatedValue(on ? 1 : 0);
  useEffect(() => {
    Animated.timing(v, {
      toValue: on ? 1 : 0,
      duration: ms(200),
      easing: EASE,
      useNativeDriver: false,
    }).start();
  }, [on, v]);
  return (
    <Animated.View
      style={{
        width: 46,
        height: 27,
        borderRadius: 27,
        padding: 3,
        backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: [C.axis, '#3fa67c'] }),
      }}
    >
      <Animated.View
        style={{
          width: 21,
          height: 21,
          borderRadius: 21,
          backgroundColor: '#fff',
          transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 19] }) }],
        }}
      />
    </Animated.View>
  );
}

const st = StyleSheet.create({
  cta: { backgroundColor: C.ac, borderRadius: 99, paddingVertical: 15, alignItems: 'center', marginTop: 14 },
  add: { borderRadius: 99, paddingVertical: 8, paddingHorizontal: 13 },
  ico: { width: 44, height: 44, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  pan: { backgroundColor: C.s1, borderRadius: 30, paddingVertical: 20, paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { borderRadius: 18, paddingVertical: 9, paddingHorizontal: 14 },
  input: {
    backgroundColor: C.s2,
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 15,
    color: C.ink,
    fontFamily: FONT[500],
    fontSize: 15.5,
  },
  amount: {
    color: C.ink,
    fontFamily: FONT[600],
    fontSize: 54,
    letterSpacing: -2.5,
    textAlign: 'center',
    paddingVertical: 0,
    paddingHorizontal: 10,
  },
});
