import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Keyboard,
  StyleSheet,
  useAnimatedValue,
  View,
  type GestureResponderEvent,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Say } from '../engine/core';
import { toInput } from '../engine/money';
import { addDays } from '../engine/period';
import type { ISODate, Millimes } from '../engine/types';
import { dayAfter, outlook, whatIf, type Better, type Level, type Outlook } from '../engine/whatif';
import { tnd, useMoney } from '../state/Store';
import { long, monthIn } from '../ui/date';
import { useUi } from '../ui/Host';
import { Cta, Line, Mute, PriceInput, Txt } from '../ui/kit';
import { EASE, ms, OUT, reduced } from '../ui/motion';
import { C, FONT } from '../ui/theme';
import { Body, typed } from './form';
import { Kinds } from './pay';

const TONES = [C.save, C.ac, C.bad];
const TONE: Record<Level, number> = { fits: 0, fine: 0, feel: 1, hurt: 2, no: 2 };
const TITLE: Record<Level, [string, string]> = {
  fits: ['Go for it.', C.gr],
  fine: ["You won't really feel it.", C.gr],
  feel: ["You'd feel it until payday.", C.or],
  hurt: ['It would hurt.', C.red],
  no: ["You can't, this month.", C.red],
};

/** What buying it does to my days, in one sentence. */
function because(o: Outlook, price: Millimes, level: Level, day: Millimes) {
  const usual = o.usual ? ` You usually spend ${tnd(o.usual)}` : '';
  switch (level) {
    case 'fits':
      return `You can still spend ${tnd(o.left - price)} today${o.days ? `, and ${tnd(day)} every day after that` : ''}.`;
    case 'fine':
      return `You could spend ${tnd(day)} a day until payday.${usual && `${usual}, so it's enough.`}`;
    case 'no':
      return o.free > o.can
        ? `It costs ${tnd(price - o.can)} more than the money you can use for it.`
        : `It costs ${tnd(price - o.can)} more than the money you have free.`;
    default:
      return `You could only spend ${tnd(day)} a day until payday.${usual ? `${usual}.` : ` Now it's ${tnd(dayAfter(o, 0))}.`}`;
  }
}
/** The better idea, explained. */
function idea(b: Better, now: ISODate): [string, string] {
  if (b.kind === 'wait')
    return [
      'Better: wait for your salary',
      `Buy it when you're paid${b.on && `, on ${long(b.on)}`}. You'd have ${tnd(b.day)} a day all month, instead of ${tnd(b.base)}.`,
    ];
  if (b.kind === 'up')
    return [
      'Better: save a little every month',
      `Put ${tnd(b.per)} aside from each salary, and you can buy it in ${monthIn(b.by, now)}.`,
    ];
  const title = 'Better: take it from your savings';
  if (!b.goal)
    return [title, `Your daily money and your goals stay the same. ${tnd(b.left)} stays outside your goals.`];
  return [
    title,
    b.by && b.later
      ? `Your daily money stays the same, but "${b.goal}" will be ready in ${monthIn(b.later, now)}, not ${monthIn(b.by, now)}.`
      : `Your daily money stays the same, but "${b.goal}" goes down to ${tnd(b.left)}.`,
  ];
}

/** I see something in a shop: what happens if I buy it? Nothing is saved here. */
export function WhatIf({ arg }: { arg?: { amt?: string } }) {
  const m = useMoney();
  const ui = useUi();
  const [amt, setAmt] = useState(arg?.amt ?? '');
  const o = useMemo(() => outlook(m), [m]);
  let price = 0;
  let wrong = '';
  try {
    price = typed(amt);
  } catch (e) {
    if (!(e instanceof Say)) throw e;
    wrong = e.message;
  }
  const { level, day, better } = whatIf(o, price);
  const tone = useTone(price ? TONE[level] : 0);
  const [title, col] = price ? TITLE[level] : ['How much is it?', C.ink];
  const tip = price > 0 && better && idea(better, m.s.date);
  const saveUp = price > 0 && better?.kind === 'up' ? better : null;
  return (
    <Body
      foot={
        // always there, so the sheet keeps its height and the ring stays under the finger
        <View
          style={{ opacity: price ? 1 : 0 }}
          pointerEvents={price ? 'auto' : 'none'}
          importantForAccessibility={price ? 'auto' : 'no-hide-descendants'}
        >
          {saveUp ? (
            <Cta
              label={`Start saving ${tnd(saveUp.per)} a month`}
              onPress={() => ui.open('goal', { amt, mon: saveUp.mon })}
            />
          ) : (
            <Cta label="I bought it" onPress={() => ui.open('pay', { amt })} />
          )}
        </View>
      }
    >
      <Kinds value="what" amt={amt} />
      <Dial o={o} price={price} amt={amt} setAmt={setAmt} tone={tone} />
      <View accessibilityLiveRegion="polite" style={{ minHeight: 76 }}>
        <Pop key={title}>
          <Txt w={600} s={23} c={col} style={{ letterSpacing: -0.6, textAlign: 'center' }}>
            {title}
          </Txt>
        </Pop>
        <Txt style={{ textAlign: 'center', lineHeight: 20, marginTop: 5 }}>
          {wrong ||
            (price ? because(o, price, level, day) : 'Turn the ring, or tap the number and type the price.')}
        </Txt>
      </View>
      {o.days > 0 && o.can > 0 && <Days o={o} day={day} tone={tone} />}
      <View style={{ minHeight: 108 }}>
        {tip && (
          <Pop key={tip[0]}>
            <View
              style={{
                backgroundColor: C.s2,
                borderRadius: 22,
                paddingVertical: 14,
                paddingHorizontal: 16,
                marginTop: 16,
              }}
            >
              <Txt w={600} s={15} c={C.gr}>
                {tip[0]}
              </Txt>
              <Txt style={{ lineHeight: 20, marginTop: 3 }}>{tip[1]}</Txt>
            </View>
          </Pop>
        )}
      </View>
    </Body>
  );
}

/** Slides in when it appears. */
function Pop({ children }: { children: ReactNode }) {
  const v = useAnimatedValue(0);
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: ms(320), easing: OUT, useNativeDriver: true }).start();
  }, [v]);
  return (
    <Animated.View
      style={{
        opacity: v,
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}
/** Green, orange or red, gliding from one to the other. */
function useTone(to: number) {
  const v = useAnimatedValue(to);
  useEffect(() => {
    Animated.timing(v, { toValue: to, duration: ms(300), easing: EASE, useNativeDriver: false }).start();
  }, [to, v]);
  return v.interpolate({ inputRange: [0, 1, 2], outputRange: TONES });
}
type Tone = ReturnType<typeof useTone>;

const SIZE = 226;
const R = 96;
const ROUND = 2 * Math.PI * R;
const ACircle = Animated.createAnimatedComponent(Circle);
const angle = (x: number, y: number) => Math.atan2(x - SIZE / 2, SIZE / 2 - y); // 0 at the top
/** How far one step of the ring goes, in TND: about 80 steps around. */
const stepFor = (can: Millimes) => [1, 5, 10, 20, 50].find((s) => can / 1000 / s <= 90) ?? 100;

/** The whole ring is my free money: the price is the piece it takes. */
function Dial({
  o,
  price,
  amt,
  setAmt,
  tone,
}: {
  o: Outlook;
  price: Millimes;
  amt: string;
  setAmt: (amt: string) => void;
  tone: Tone;
}) {
  const share = o.can ? Math.min(1, price / o.can) : +(price > 0);
  const v = useAnimatedValue(0);
  const held = useRef<{ angle: number; share: number } | null>(null); // while a finger turns the ring
  useEffect(() => {
    if (held.current || reduced()) v.setValue(share);
    else Animated.spring(v, { toValue: share, tension: 60, friction: 11, useNativeDriver: false }).start();
  }, [share, v]);
  const onRing = ({ nativeEvent: { locationX: x, locationY: y } }: GestureResponderEvent) => {
    const far = Math.hypot(x - SIZE / 2, y - SIZE / 2);
    return o.can > 0 && far > R - 26 && far < R + 30;
  };
  const turn = ({ nativeEvent: { locationX, locationY } }: GestureResponderEvent) => {
    const h = held.current;
    if (!h) return;
    const to = angle(locationX, locationY);
    let by = to - h.angle;
    if (by > Math.PI) by -= 2 * Math.PI;
    if (by < -Math.PI) by += 2 * Math.PI;
    h.angle = to;
    h.share = Math.max(0, Math.min(1, h.share + by / (2 * Math.PI)));
    const step = stepFor(o.can) * 1000;
    const next = toInput(Math.min(o.can, Math.round((h.share * o.can) / step) * step));
    if (next === amt) return;
    Haptics.selectionAsync().catch(() => {});
    setAmt(next);
  };
  const drop = () => {
    held.current = null;
  };
  const p = v.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  return (
    <View
      onStartShouldSetResponder={onRing}
      onResponderTerminationRequest={() => false}
      onResponderGrant={({ nativeEvent: { locationX, locationY } }) => {
        Keyboard.dismiss();
        held.current = { angle: angle(locationX, locationY), share };
      }}
      onResponderMove={turn}
      onResponderRelease={drop}
      onResponderTerminate={drop}
      style={{ width: SIZE, height: SIZE, alignSelf: 'center', marginTop: 16 }}
    >
      <Svg
        width={SIZE}
        height={SIZE}
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { transform: [{ rotate: '-90deg' }] }]}
      >
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={C.s2} strokeWidth={14} fill="none" />
        {price > 0 && (
          <ACircle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            stroke={tone}
            strokeWidth={14}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={[ROUND, ROUND]}
            strokeDashoffset={p.interpolate({ inputRange: [0, 1], outputRange: [ROUND, 0] })}
          />
        )}
      </Svg>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            alignItems: 'center',
            transform: [{ rotate: p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
          },
        ]}
      >
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 15,
            backgroundColor: C.ink,
            top: SIZE / 2 - R - 15,
          }}
        />
      </Animated.View>
      <View
        pointerEvents="box-none"
        style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}
      >
        <Mute pointerEvents="none">It costs</Mute>
        <PriceInput
          accessibilityLabel="Price in TND"
          value={amt}
          onChangeText={setAmt}
          placeholder="0"
          maxLength={10}
          maxFontSizeMultiplier={1.1}
          style={{
            width: 142,
            padding: 0,
            textAlign: 'center',
            color: C.ink,
            fontFamily: FONT[600],
            fontSize: amt.length > 6 ? 30 : amt.length > 4 ? 38 : 50,
            height: 62,
            letterSpacing: -1.6,
          }}
        />
        <Mute s={12.5} pointerEvents="none" maxFontSizeMultiplier={1.1}>
          {price > o.can ? `over your ${tnd(o.can)}` : `of ${tnd(o.can)} free`}
        </Mute>
      </View>
    </View>
  );
}

const HIGH = 76;
/** One bar for each day until payday. Under the dotted line is less than I usually spend. */
function Days({ o, day, tone }: { o: Outlook; day: Millimes; tone: Tone }) {
  const top = Math.max(dayAfter(o, 0), o.usual, 1000) * 1.12;
  const payday: ISODate = addDays(o.m.s.date, o.days + 1);
  return (
    <View style={{ marginTop: 14 }}>
      <Line>
        <Txt w={600} s={13.5}>
          What you could spend each day
        </Txt>
        <Txt w={600} s={13.5}>
          {tnd(day)}
        </Txt>
      </Line>
      <View
        importantForAccessibility="no-hide-descendants"
        style={{ height: HIGH, flexDirection: 'row', gap: o.days > 12 ? 2 : 5, marginTop: 8 }}
      >
        {Array.from({ length: o.days }, (_, i) => (
          <DayBar key={i} i={i} n={o.days} p={day / top} tone={tone} />
        ))}
        {o.usual > 0 && (
          <View
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: (o.usual / top) * HIGH,
              borderTopWidth: 1.5,
              borderStyle: 'dashed',
              borderColor: C.ink,
            }}
          />
        )}
      </View>
      <Line style={{ marginTop: 6 }}>
        <Mute s={12.5}>Tomorrow</Mute>
        <Mute s={12.5}>Payday, {long(payday)}</Mute>
      </Line>
      {o.usual > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 5 }}>
          <View style={{ width: 20, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: C.ink }} />
          <Mute s={12.5}>What you usually spend: {tnd(o.usual)} a day</Mute>
        </View>
      )}
    </View>
  );
}
/** Later days follow a little slower, so a change runs through the month like a wave. */
function DayBar({ i, n, p, tone }: { i: number; n: number; p: number; tone: Tone }) {
  const v = useAnimatedValue(0);
  useEffect(() => {
    const to = Math.max(0.03, Math.min(1, p));
    if (reduced()) return v.setValue(to);
    const a = Animated.spring(v, {
      toValue: to,
      tension: 130 - (85 * i) / n,
      friction: 9,
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
  }, [p, i, n, v]);
  const radius = n > 12 ? 3 : 7;
  return (
    <View style={{ flex: 1, height: HIGH, overflow: 'hidden', borderRadius: radius }}>
      <Animated.View
        style={{
          height: HIGH,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [HIGH, 0] }) }],
        }}
      >
        <Animated.View style={{ flex: 1, borderRadius: radius, backgroundColor: tone }} />
      </Animated.View>
    </View>
  );
}
