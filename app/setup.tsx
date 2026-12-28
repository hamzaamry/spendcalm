import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Easing, ScrollView, useAnimatedValue, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sum } from '../src/engine/core';
import { useMoney, useStore } from '../src/state/Store';
import { nth, plural } from '../src/ui/date';
import { Asleep, between, LOGO, Logo, showApp, spots, UNIT } from '../src/ui/Calm';
import { useUi } from '../src/ui/Host';
import { Add, Chip, Cta, Dot, Empty, Line, Mute, Num, Quiet, Row, Txt, useFmt } from '../src/ui/kit';
import { Baskets, JobRows } from '../src/ui/money';
import { EASE, ms, reduced } from '../src/ui/motion';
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
const LAST = 5;

/** The logo of the launch screen grows into the page. `t`: its clock, in ms; `height`: of the whole screen. */
function Welcome({ t, height }: { t: Animated.Value; height: number }) {
  const [a, setA] = useState({ w: 0, h: 0 });
  // drawn on 216 by 262, the circle a little to the right of the card
  const k = Math.min(a.w / 216, a.h / 262);
  const ready = k > 0 && height > 0;
  useEffect(() => {
    if (!ready) return;
    if (reduced()) t.setValue(750);
    const play = Animated.timing(t, {
      toValue: 750,
      duration: 750,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    void showApp().then(() => play.start());
  }, [ready, t]);
  const from = { x: a.w / 2, y: height / 2 };
  const art = (x: number, y: number, w: number, h: number, scale: number, node: ReactNode) => (
    <Animated.View
      style={{
        position: 'absolute',
        left: x - w / 2,
        top: y - h / 2,
        width: w,
        height: h,
        transform: [
          { translateX: between(t, [0, 500], [from.x - x, 0]) },
          { translateY: between(t, [0, 500], [from.y - y, 0]) },
          { scale: between(t, [0, 500], [scale, 1]) },
        ],
      }}
    >
      {node}
    </Animated.View>
  );
  const big = 2.7 * k;
  return (
    <View style={{ flexGrow: 1 }}>
      <View
        style={{ flex: 1, minHeight: 240, marginHorizontal: -20 }}
        importantForAccessibility="no-hide-descendants"
        onLayout={(e) => setA({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      >
        {ready && (
          <>
            {art(
              a.w / 2 + 24 * k,
              112 * k,
              224 * k,
              224 * k,
              LOGO / (224 * k),
              <View style={{ flex: 1, borderRadius: 112 * k, backgroundColor: C.ac }} />,
            )}
            {art(a.w / 2, 136 * k, 62 * big, 39 * big, UNIT / big, <Asleep k={big} />)}
          </>
        )}
      </View>
      <Animated.View style={rise(t, 250)}>
        <Txt w={600} s={46} accessibilityRole="header" style={{ letterSpacing: -2.2, lineHeight: 50 }}>
          See your number, then relax.
        </Txt>
      </Animated.View>
      <Animated.View style={rise(t, 325)}>
        <Mute s={15} style={{ marginTop: 14 }}>
          Four short steps: your cards, your salary, your bills and your baskets.
        </Mute>
      </Animated.View>
    </View>
  );
}
const rise = (t: Animated.Value, at: number) => ({
  opacity: between(t, [at, at + 350], [0, 1]),
  transform: [{ translateY: between(t, [at, at + 350], [13, 0]) }],
});

export default function Setup() {
  const m = useMoney();
  const { setSetting } = useStore();
  const { T } = useFmt();
  const ui = useUi();
  const at = useSafeAreaInsets();
  const restore = useRestore();
  const [step, setStep] = useState(0);
  const v = useAnimatedValue(1);
  const t = useAnimatedValue(0);
  const [height, setHeight] = useState(0);
  const logo = useRef<React.ComponentRef<typeof View>>(null);
  const seen = useRef(0);
  useEffect(() => {
    if (seen.current === step) return; // the first page makes its own entrance
    seen.current = step;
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
    <Welcome key={0} t={t} height={height} />,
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
    <View key={5} style={{ flexGrow: 1, alignItems: 'center', paddingTop: 72 }}>
      <Mute>You can spend</Mute>
      <Num v={m.allow()} s={54} />
      <Txt style={{ marginTop: 4 }}>a day for {plural(m.days(), 'day')}</Txt>
      <Mute style={{ textAlign: 'center', marginTop: 14 }}>
        {T(on)} on your cards{kept > 0 ? `, ${T(kept)} for bills and baskets` : ''}.
      </Mute>
      <View style={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 28 }}>
        <View ref={logo} collapsable={false} importantForAccessibility="no-hide-descendants">
          <Logo />
        </View>
      </View>
    </View>,
  ];
  const finish = async () => {
    // the card on this page is the one that wakes up
    logo.current?.measureInWindow((x, y, w, h) => spots.wake({ x: x + w / 2, y: y + h / 2 }));
    await setSetting('onboarded', '1');
    router.replace('/');
  };
  return (
    <View
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      style={{
        flex: 1,
        backgroundColor: C.bg,
        paddingTop: step ? at.top + 14 : 0,
        paddingBottom: at.bottom + 8,
      }}
    >
      <Animated.View
        style={{
          flex: 1,
          opacity: v,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
        }}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingBottom: 20 }}
          showsVerticalScrollIndicator={false}
        >
          {step > 0 && step < LAST && <Mute>Step {step} of 4</Mute>}
          {pages[step]}
        </ScrollView>
      </Animated.View>
      <Animated.View style={[{ paddingHorizontal: 20 }, !step && rise(t, 400)]}>
        <Cta
          label={step === 0 ? 'Start' : step === LAST ? 'Open the app' : 'Next'}
          onPress={step < LAST ? next : finish}
        />
        {step ? (
          <Quiet label="Back" onPress={() => setStep(step - 1)} />
        ) : (
          <Quiet label="Bring back a saved copy" onPress={restore} />
        )}
      </Animated.View>
    </View>
  );
}
