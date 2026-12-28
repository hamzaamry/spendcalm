import { View } from 'react-native';
import { weekday, type Card, type Job, type Tx } from '../engine/core';
import type { ISODate } from '../engine/types';
import { useMoney } from '../state/Store';
import { dd, month, short, WD } from './date';
import { useUi } from './Host';
import { Add, Circ, Empty, H, Icon, Line, Mute, Ring, Row, Tap, Txt, useFmt } from './kit';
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
export function JobRows({ kind }: { kind: 'in' | 'out' | 'pot' }) {
  const m = useMoney();
  const { T } = useFmt();
  const ui = useUi();
  const sub = (j: Job) => {
    if (j.kind === 'in')
      return `into ${m.nm(`c:${j.from}`)}${j.freq === 'week' ? ` ${onDays(j.days!)}` : ''}`;
    if (j.kind === 'pot') return `${T(j.amt)} a month${j.limit ? `, stops at ${T(j.limit)}` : ''}`;
    if (j.freq === 'week') return `${T(j.amt)} ${onDays(j.days!)}`;
    return `${T(j.amt)} from ${m.nm(`c:${j.from}`)}`;
  };
  return (
    <>
      {m.s.jobs
        .filter((j) => j.kind === kind)
        .map((j) => (
          <Row
            key={j.id}
            left={<Badge j={j} />}
            title={j.name}
            sub={sub(j)}
            right={j.kind === 'in' ? `+${T(j.amt)}` : T(m.held(j))}
            rc={j.kind === 'in' ? C.gr : undefined}
            onPress={() => ui.open('job', j.id)}
          />
        ))}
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
  const { T } = useFmt();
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
        {bs.map((j) => (
          <Tap
            key={j.id}
            onPress={() => ui.open('basket', j.id)}
            accessibilityLabel={`${j.name}, ${T(j.held)} left of ${T(j.amt)}`}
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
            <Ring p={j.amt ? j.held / j.amt : 0} size={100}>
              <Stack v={j.held} />
            </Ring>
            <Txt w={600} s={14.5} numberOfLines={2} style={{ textAlign: 'center', marginTop: 12 }}>
              {j.name}
            </Txt>
            <Mute style={{ marginTop: 'auto', paddingTop: 3, textAlign: 'center' }}>
              {j.held > 0 ? 'left' : 'empty,'} of {T(j.amt)}
            </Mute>
          </Tap>
        ))}
      </View>
    </>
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

export const cardSub = (
  m: ReturnType<typeof useMoney>,
  c: Card,
  T: (x: number) => string,
  F: (x: number) => string,
) => {
  if (c.type === 'food') return m.bkSum() ? 'Counts towards your baskets' : '';
  if (c.type === 'save')
    return m.s.goals
      .slice(0, 2)
      .map((g) => `${g.name} ${F(g.saved)}`)
      .join(' · ');
  const h = c.bal - m.cFree(c);
  return h > 0 ? `${T(h)} set aside` : '';
};
export const when = (d: string, today: string, before: string) =>
  d === today ? 'Today' : d === before ? 'Yesterday' : `${WD[weekday(d) - 1]} ${short(d)}`;
