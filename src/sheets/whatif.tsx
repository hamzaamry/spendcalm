import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, useAnimatedValue, View } from 'react-native';
import { Say } from '../engine/core';
import { addDays } from '../engine/period';
import type { ISODate, Millimes } from '../engine/types';
import { dayAfter, outlook, whatIf, type Better, type Level, type Outlook } from '../engine/whatif';
import { tnd, useMoney } from '../state/Store';
import { long, monthIn } from '../ui/date';
import { Dial } from '../ui/Dial';
import { useUi } from '../ui/Host';
import { Cta, Line, Mute, Txt } from '../ui/kit';
import { EASE, ms, reduced, useTween } from '../ui/motion';
import { C } from '../ui/theme';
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
      <Dial
        max={o.can}
        value={price}
        text={amt}
        onChange={setAmt}
        c={tone}
        bg={C.s2}
        label="Price in TND"
        top="It costs"
        under={price > o.can ? `over your ${tnd(o.can)}` : `of ${tnd(o.can)} free`}
      />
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
  const v = useTween(1, { ms: 320, native: true });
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

const HIGH = 76;
/** One bar for each day until payday. Under the dotted line is less than I usually spend. */
function Days({ o, day, tone }: { o: Outlook; day: Millimes; tone: Tone }) {
  const top = Math.max(dayAfter(o, 0), o.usual, 1000) * 1.12;
  const payday: ISODate = addDays(o.m.s.date, o.days + 1);
  return (
    <View style={{ marginTop: 14 }}>
      <Line>
        <Txt w={600} s={13.5} style={{ flexShrink: 1 }}>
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
