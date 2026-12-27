import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, BackHandler, ScrollView, useAnimatedValue, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sum } from '../src/engine/core';
import { useMoney, useStore } from '../src/state/Store';
import { nth } from '../src/ui/date';
import { useUi } from '../src/ui/Host';
import { Add, Chip, Cta, Dot, Empty, Line, Mute, Num, Quiet, Row, Txt, useFmt } from '../src/ui/kit';
import { Baskets, JobRows } from '../src/ui/money';
import { EASE, ms } from '../src/ui/motion';
import { Gold, Plastic, Waves } from '../src/ui/Deck';
import { C, CARDS } from '../src/ui/theme';
import { useRestore } from './settings';

const Title = ({ t, s }: { t: string; s: string }) => (
  <View style={{ marginBottom: 18 }}>
    <Txt w={600} s={31} accessibilityRole="header" style={{ letterSpacing: -1.1, marginTop: 4 }}>
      {t}
    </Txt>
    <Mute style={{ marginTop: 6 }}>{s}</Mute>
  </View>
);
const FAN: [number, string, number, number, string][] = [
  [2, 'Savings', -30, -62, '9deg'],
  [1, 'Pluxee', 26, 2, '-7deg'],
  [0, 'Attijari', -14, 66, '-13deg'],
];
const LAST = 5;

export default function Setup() {
  const m = useMoney();
  const { setSetting } = useStore();
  const { T } = useFmt();
  const ui = useUi();
  const at = useSafeAreaInsets();
  const restore = useRestore();
  const [step, setStep] = useState(0);
  const v = useAnimatedValue(1);
  useEffect(() => {
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: ms(300), easing: EASE, useNativeDriver: true }).start();
  }, [step, v]);
  useEffect(() => {
    if (!step) return;
    const b = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep((s) => s - 1);
      return true;
    });
    return () => b.remove();
  }, [step]);
  const next = () => setStep((s) => s + 1);
  const names = m.s.cards.map((c) => c.name.toLowerCase());
  const on = sum(m.pool(), (c) => c.bal);
  const kept = on - m.free();
  const pages: ReactNode[] = [
    <View key={0}>
      <View
        style={{ height: 320, marginBottom: 20, alignItems: 'center', justifyContent: 'center' }}
        importantForAccessibility="no-hide-descendants"
      >
        {FAN.map(([c, n, x, y, r]) => (
          <Plastic
            key={n}
            col={c}
            type={n === 'Savings' ? 'save' : n === 'Pluxee' ? 'food' : 'normal'}
            style={{
              position: 'absolute',
              width: 252,
              height: 159,
              transform: [{ translateX: x }, { translateY: y }, { rotate: r }],
            }}
          >
            <View style={{ padding: 17 }}>
              <Line>
                <Txt w={700} s={16} c="#fff" maxFontSizeMultiplier={1.1}>
                  {n}
                </Txt>
                {n !== 'Savings' && <Waves />}
              </Line>
              {n !== 'Savings' && (
                <View style={{ marginTop: 14 }}>
                  <Gold />
                </View>
              )}
            </View>
          </Plastic>
        ))}
      </View>
      <Txt w={600} s={46} style={{ letterSpacing: -2.2, lineHeight: 50 }}>
        See what you can really spend.
      </Txt>
      <Mute s={15} style={{ marginTop: 14 }}>
        Four short steps: your cards, your salary, what leaves by itself, and your baskets.
      </Mute>
    </View>,
    <View key={1}>
      <Title t="Your cards" s="What's on each one right now?" />
      {m.s.cards.map((c) => (
        <Row
          key={c.id}
          title={
            <Line style={{ justifyContent: 'flex-start', gap: 0 }}>
              <Dot c={CARDS[c.col]} />
              <Txt w={600}>{c.name}</Txt>
            </Line>
          }
          right={T(m.cBal(c))}
          onPress={() => ui.open('cardx', c.id)}
        />
      ))}
      {!m.s.cards.length && <Empty>No cards yet.</Empty>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 14 }}>
        {(
          [
            ['atj', 'Attijari'],
            ['plx', 'Pluxee'],
            ['save', 'Savings'],
            [undefined, 'Another card'],
          ] as const
        )
          .filter(
            (x) =>
              !names.includes(x[1].toLowerCase()) &&
              !(x[0] === 'save' && m.s.cards.some((c) => c.type === 'save')),
          )
          .map(([k, l]) => (
            <Chip key={l} label={`+ ${l}`} onPress={() => ui.open('cardx', k)} />
          ))}
      </View>
    </View>,
    <View key={2}>
      <Title t="Your salary" s="Your month starts the day it arrives." />
      <Row
        title={m.s.salary ? T(m.s.salary) : 'Not set yet'}
        sub={`on the ${nth(m.s.payDay)} of the month`}
        right={
          <Txt w={600} c={C.or}>
            {m.s.salary ? 'Change' : 'Set it'}
          </Txt>
        }
        onPress={() => ui.open('salary')}
      />
    </View>,
    <View key={3}>
      <Title t="What leaves by itself?" s="Optional. You can add, change or remove these any time." />
      <JobRows kind="out" />
      <JobRows kind="pot" />
      {!m.s.jobs.some((j) => j.kind !== 'basket') && <Empty>Nothing yet.</Empty>}
      <View style={{ alignItems: 'flex-start', marginTop: 12 }}>
        <Add label="+ Add one" onPress={() => ui.open('job')} />
      </View>
    </View>,
    <View key={4}>
      <Title
        t="Your baskets"
        s="Optional. Put a monthly limit on things like food or going out. The rest is your free money."
      />
      <Baskets title="Baskets" />
    </View>,
    <View key={5} style={{ alignItems: 'center', paddingTop: 120 }}>
      <Mute>You can spend</Mute>
      <Num v={m.allow()} s={54} />
      <Txt style={{ marginTop: 4 }}>
        a day for {m.days()} {m.days() === 1 ? 'day' : 'days'}
      </Txt>
      <Mute style={{ textAlign: 'center', marginTop: 14 }}>
        {T(on)} on your cards{kept > 0 ? `, ${T(kept)} for bills and baskets` : ''}.
      </Mute>
    </View>,
  ];
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: at.top + 14, paddingBottom: at.bottom + 8 }}>
      <Animated.View
        style={{
          flex: 1,
          opacity: v,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
        }}
      >
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20 }}
          showsVerticalScrollIndicator={false}
        >
          {step > 0 && step < LAST && <Mute>Step {step} of 4</Mute>}
          {pages[step]}
        </ScrollView>
      </Animated.View>
      <View style={{ paddingHorizontal: 20 }}>
        <Cta
          label={step === 0 ? 'Start' : step === LAST ? 'Open the app' : 'Next'}
          onPress={
            step < LAST
              ? next
              : async () => {
                  await setSetting('onboarded', '1');
                  router.replace('/');
                }
          }
        />
        {step ? (
          <Quiet label="Back" onPress={() => setStep(step - 1)} />
        ) : (
          <Quiet label="Bring back a saved copy" onPress={restore} />
        )}
      </View>
    </View>
  );
}
