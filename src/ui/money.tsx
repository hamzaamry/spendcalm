import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, useAnimatedValue, View } from 'react-native';
import { since, sortOf, weekday, type Card, type Job, type Money, type Tx } from '../engine/core';
import { monthsBetween } from '../engine/period';
import type { ISODate } from '../engine/types';
import { useMoney } from '../state/Store';
import { Sleeper } from './Calm';
import { dd, month, monthYear, nth, short, WD } from './date';
import { useUi } from './Host';
import { Add, Circ, Empty, H, Icon, Line, Mute, Ring, Row, Tap, Txt, useFmt } from './kit';
import { EASE, ms } from './motion';
import { C, CARDS } from './theme';

const DateBadge = ({ d, bg, c = C.mu }: { d: ISODate; bg: string; c?: string }) => (
  <Circ bg={bg}>
    <Txt w={600} s={16} maxFontSizeMultiplier={1.1} style={{ lineHeight: 18 }}>
      {dd(d)}
    </Txt>
    <Mute s={11} w={500} c={c} maxFontSizeMultiplier={1.1} style={{ lineHeight: 12 }}>
      {month(d)}
    </Mute>
  </Circ>
);
/** A payment shows its next date, a top-up too, in the colour of its card; a pot shows how full it is. */
export function Badge({ j, bg = C.s2 }: { j: Job; bg?: string }) {
  const m = useMoney();
  const inn = j.kind === 'in';
  const back = inn ? CARDS[m.card(j.from)?.col ?? 0] : bg;
  const n = j.kind !== 'pot' && j.freq !== 'week' ? m.next(j) : undefined;
  if (n) return <DateBadge d={n} bg={back} c={inn ? C.ink : C.mu} />;
  if (j.kind === 'pot' && j.limit)
    return (
      <Ring p={j.held / j.limit} size={44}>
        <Mute s={11} maxFontSizeMultiplier={1}>
          {Math.round((j.held / j.limit) * 100)}%
        </Mute>
      </Ring>
    );
  return (
    <Circ bg={back}>
      <Icon name={j.kind === 'pot' ? 'sav' : 'plan'} />
    </Circ>
  );
}
export const Who = ({ n }: { n: string }) => (
  <Circ>
    <Txt w={700} s={15}>
      {[...n][0]?.toUpperCase()}
    </Txt>
  </Circ>
);

/** "every day", "on Mon to Fri", "on Mon, Thu" */
export const onDays = (days: number[]) => {
  if (days.length === 7) return 'every day';
  if (days.join() === '1,2,3,4,5') return 'on Mon to Fri';
  return `on ${days.map((d) => WD[d - 1]).join(', ')}`;
};
/** "150TND on the 5th, ready in Aug 2027" */
export const fills = (m: Money, j: Job, T: (x: number) => string) => {
  const g = j.to && m.goal(j.to.slice(2));
  const on = g && m.ready(j);
  const late = g && g.by && on && monthsBetween(g.by, on) > 0 ? `, planned for ${monthYear(g.by)}` : '';
  return `${T(m.once(j))} ${j.freq === 'week' ? onDays(j.days!) : `on the ${nth(j.day!)}`}${on ? `, ready in ${monthYear(on)}${late}` : ''}`;
};
// how each card looked the last time I saw it, so it falls asleep or wakes up in front of me and not behind my back
const seen = new Map<string, boolean>();
/** `i`: its place in the list; they wake up one after the other. */
function useSleep(j: Job, i: number) {
  const m = useMoney();
  const here = useIsFocused();
  const now = m.asleep(j);
  const today = since(m.s.tx, m.s.date);
  const paid = now && today.some((t) => t.auto && t.jid === j.id);
  const [x, setX] = useState(() => {
    const changed = paid || (!now && today.some((t) => t.pd));
    return { z: seen.get(j.id) ?? (changed ? !now : now), moved: false };
  });
  useEffect(() => {
    if (!here) return;
    seen.set(j.id, now);
    // a sheet that is still closing would hide it
    const id = setTimeout(() => setX((o) => (o.z === now ? o : { z: now, moved: true })), ms(300 + i * 160));
    return () => clearTimeout(id);
  }, [here, now, j.id, i]);
  return { ...x, paid };
}

/** An amount that leaves to the right, then waits there again for the next time. */
function Leaves({ go, dim, children }: { go: boolean; dim: boolean; children: string }) {
  const v = useAnimatedValue(1);
  useEffect(() => {
    if (!go) return;
    v.setValue(0);
    const a = Animated.timing(v, { toValue: 1, duration: ms(1100), easing: EASE, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [go, v]);
  return (
    <Animated.View
      style={{
        opacity: v.interpolate({ inputRange: [0, 0.4, 0.55, 1], outputRange: [1, 0, 0, 1] }),
        transform: [
          { translateX: v.interpolate({ inputRange: [0, 0.4, 0.41, 1], outputRange: [0, 70, 0, 0] }) },
        ],
      }}
    >
      <Txt w={600} c={dim ? C.mu : C.ink}>
        {children}
      </Txt>
    </Animated.View>
  );
}

/** A payment that leaves by itself, or a bill I save up for before the first time. */
function SleepRow({ j, i }: { j: Job; i: number }) {
  const m = useMoney();
  const { T } = useFmt();
  const ui = useUi();
  const { z, moved, paid } = useSleep(j, i);
  const next = m.next(j);
  const awake =
    j.freq === 'week'
      ? `${T(j.amt)} ${onDays(j.days!)}`
      : paid
        ? 'leaves today'
        : next
          ? `leaves on ${short(next)}`
          : undefined;
  const pot = j.kind === 'pot';
  const amount = T(m.held(j) || m.once(j) || j.amt);
  return (
    <Row
      left={<Sleeper k={0.9} z={z} paid={paid} />}
      title={
        <Txt w={600} c={z ? C.mu : C.ink} numberOfLines={2}>
          {j.name}
        </Txt>
      }
      sub={
        !m.gap(j)
          ? 'goal reached'
          : z
            ? pot || !next
              ? 'asleep until payday'
              : `asleep, next one ${short(next)}`
            : awake
      }
      right={
        <Leaves go={z && moved && paid} dim={z}>
          {amount}
        </Leaves>
      }
      onPress={() => ui.open('job', j.id)}
    />
  );
}

export function JobRows({ kind }: { kind: 'in' | 'out' | 'save' | 'pot' }) {
  const m = useMoney();
  const { T } = useFmt();
  const ui = useUi();
  const sub = (j: Job) => {
    if (j.kind === 'in')
      return `into ${m.nm(`c:${j.from}`)}${j.freq === 'week' ? ` ${onDays(j.days!)}` : ''}`;
    return `${T(j.amt)} a month${j.limit ? `, stops at ${T(j.limit)}` : ''}`;
  };
  return (
    <>
      {m.s.jobs
        .filter((j) => sortOf(j) === kind)
        .map((j, i) =>
          j.kind === 'out' || m.asleep(j) ? (
            <SleepRow key={j.id} j={j} i={i} />
          ) : (
            <Row
              key={j.id}
              left={<Badge j={j} />}
              title={j.name}
              sub={sub(j)}
              right={j.kind === 'in' ? `+${T(j.amt)}` : T(m.held(j))}
              rc={j.kind === 'in' ? C.gr : undefined}
              onPress={() => ui.open('job', j.id)}
            />
          ),
        )}
    </>
  );
}

/** My salary, next to the top-ups that arrive by themselves. */
export function SalaryRow() {
  const m = useMoney();
  const { T } = useFmt();
  const ui = useUi();
  const c = m.salaryCard();
  const set = m.s.salary > 0;
  return (
    <Row
      left={
        set ? (
          <DateBadge d={m.nextSalary} bg={c ? CARDS[c.col] : C.s2} c={C.ink} />
        ) : (
          <Circ>
            <Icon name="wal" />
          </Circ>
        )
      }
      title="Salary"
      sub={set ? (c ? `into ${c.name}` : undefined) : 'Not set yet'}
      right={set ? `+${T(m.s.salary)}` : <Icon name="fwd" />}
      rc={C.gr}
      onPress={() => ui.open('salary')}
    />
  );
}

export function TxRow({ t }: { t: Tx }) {
  const m = useMoney();
  const { T } = useFmt();
  const ui = useUi();
  const inn = t.k === 'in';
  const under = [t.sub || m.nm(t.src), t.auto && 'automatic', t.note].filter(Boolean).join(', ');
  return (
    <Row
      left={
        <Circ>
          <Icon
            name={inn ? 'inw' : t.k === 'move' ? 'swap' : t.auto ? 'plan' : 'outw'}
            c={inn ? C.gr : C.ink}
          />
        </Circ>
      }
      title={t.w}
      sub={under}
      right={`${inn ? '+' : t.k === 'move' ? '' : '-'}${T(t.a)}`}
      rc={inn ? C.gr : C.ink}
      onPress={() => (t.k === 'pay' ? ui.open('pay', { id: t.id }) : ui.open('txv', t.id))}
    />
  );
}

export function Baskets({ title }: { title: string }) {
  const m = useMoney();
  const ui = useUi();
  const bs = m.baskets();
  return (
    <>
      <Line>
        <H style={{ flexShrink: 1 }}>{title}</H>
        <Add label="+ New" onPress={() => ui.open('basket')} />
      </Line>
      {!bs.length && <Empty>No baskets yet. Add one for food, going out, anything.</Empty>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: bs.length ? 14 : 0 }}>
        {bs.map((j, i) => (
          <BasketTile key={j.id} j={j} i={i} />
        ))}
      </View>
    </>
  );
}
function BasketTile({ j, i }: { j: Job; i: number }) {
  const { T } = useFmt();
  const ui = useUi();
  const { z, moved } = useSleep(j, i);
  return (
    <Tap
      onPress={() => ui.open('basket', j.id)}
      accessibilityLabel={`${j.name}, ${z ? 'asleep until payday' : `${T(j.held)} left of ${T(j.amt)}`}`}
      style={{
        flexBasis: '47%',
        flexGrow: 1,
        maxWidth: '50%',
        backgroundColor: C.s2,
        borderRadius: 24,
        alignItems: 'center',
        paddingTop: 16,
        paddingBottom: 15,
        paddingHorizontal: 7,
      }}
    >
      <Ring p={j.amt && !z ? j.held / j.amt : 0} size={100}>
        {z ? <Sleeper k={0.8} z was={!moved} /> : <Stack v={j.held} />}
      </Ring>
      <Txt w={600} s={14.5} numberOfLines={2} style={{ textAlign: 'center', marginTop: 12 }}>
        {j.name}
      </Txt>
      <Mute style={{ marginTop: 'auto', paddingTop: 3, textAlign: 'center' }}>
        {z ? 'asleep until payday' : `${j.held > 0 ? 'left' : 'empty,'} of ${T(j.amt)}`}
      </Mute>
    </Tap>
  );
}
/** Amount with TND under it, for inside a ring. */
function Stack({ v }: { v: number }) {
  const { F } = useFmt();
  const t = F(v);
  return (
    <View style={{ alignItems: 'center' }}>
      <Txt
        w={600}
        s={t.length > 7 ? 16 : t.length > 5 ? 19 : 23}
        c={v > 0 ? C.ink : C.or}
        maxFontSizeMultiplier={1.05}
        style={{ letterSpacing: -0.8 }}
      >
        {t}
      </Txt>
      <Mute s={12} w={600} maxFontSizeMultiplier={1.05}>
        TND
      </Mute>
    </View>
  );
}

/** Under what is on a card: how much of it I can use. */
export const cardSub = (
  m: ReturnType<typeof useMoney>,
  c: Card,
  T: (x: number) => string,
  F: (x: number) => string,
) => {
  const free = m.cFree(c);
  if (c.type === 'food') {
    if (free !== c.bal) return `${T(free)} free for food`;
    return m.bkSum() ? 'Counts towards your baskets' : '';
  }
  if (c.type === 'save')
    return m.s.goals
      .slice(0, 2)
      .map((g) => `${g.name} ${F(g.saved)}`)
      .join(' · ');
  if (free < 0) return `${T(-free)} short for what's set aside`;
  if (free !== c.bal) return `${T(free)} free to use`;
  return free ? 'all free to use' : '';
};
export const when = (d: string, today: string, before: string) =>
  d === today ? 'Today' : d === before ? 'Yesterday' : `${WD[weekday(d) - 1]} ${short(d)}`;
