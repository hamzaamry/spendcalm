import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { sum, weekday } from '../../src/engine/core';
import { inMonth } from '../../src/engine/period';
import { formatTND } from '../../src/engine/money';
import type { ISODate, Millimes } from '../../src/engine/types';
import { useMoney } from '../../src/state/Store';
import { follow, forecast, aboutMe, lastWeek, monthView, slices, span, REST } from '../../src/engine/stats';
import { dayName, long, month, monthYear, plural, short, WD, WEEK } from '../../src/ui/date';
import { Calendar, InOut, Key, OneBars, pct, Pie, SavingsLine } from '../../src/ui/charts';
import { useUi } from '../../src/ui/Host';
import {
  Bar,
  Chips,
  Dot,
  Empty,
  H,
  Head,
  Line,
  Mute,
  Panel,
  Ring,
  Round,
  Row,
  Say,
  Seg,
  Txt,
  useFmt,
} from '../../src/ui/kit';
import { TxRow } from '../../src/ui/money';
import { Screen, type Sections } from '../../src/ui/Screen';
import { C } from '../../src/ui/theme';

type MonthView = ReturnType<typeof monthView>;
const toCat = (cat: string) => router.push({ pathname: '/payments', params: { cat } });
type Page = { top?: ReactNode; items: Sections['items'] };

/** "24%  70.85TND", at the end of a row. */
function Share({ v, total }: { v: Millimes; total: Millimes }) {
  const { T } = useFmt();
  return (
    <Line style={{ gap: 12 }}>
      <Mute>{pct(v, total)}</Mute>
      <Txt w={600} style={{ minWidth: 82, textAlign: 'right' }}>
        {T(v)}
      </Txt>
    </Line>
  );
}
/** The calendar, and what I paid on the day I tap. */
function DayByDay({ view, day, onDay }: { view: MonthView; day: string; onDay: (d: string) => void }) {
  const today = useMoney().s.date;
  const paid = view.all.filter((t) => t.d === day);
  return (
    <Panel>
      <Head title="Day by day" />
      <Calendar
        start={view.start}
        end={view.end}
        today={today}
        all={view.all}
        sel={day}
        onSel={(d) => onDay(d === day ? '' : d)}
      />
      {!!day && (
        <View style={{ marginTop: 10 }}>
          <Mute>
            {dayName(day)} {long(day)}
          </Mute>
          {paid.map((t) => (
            <TxRow key={t.id} t={t} />
          ))}
          {!paid.length && <Txt style={{ paddingVertical: 10 }}>Nothing spent. Nice.</Txt>}
        </View>
      )}
    </Panel>
  );
}

function useMonth(): Page {
  const m = useMoney();
  const { T } = useFmt();
  const [picked, setPicked] = useState(0);
  const [noAuto, setNoAuto] = useState(false);
  const [slice, setSlice] = useState('');
  const [day, setDay] = useState('');
  const { v, xs } = useMemo(() => {
    const view = monthView(m, picked, noAuto);
    return { v: view, xs: slices(m, view.xs) };
  }, [m, picked, noAuto]);
  const { off } = v;
  const now = off === 0;
  const move = (by: number) => {
    setSlice('');
    setDay('');
    setPicked(Math.min(0, off + by));
  };
  const before = !!span(m, off - 1);
  const week = lastWeek(m);
  const limit = m.allow();
  const paid = sum(v.paidWith, (x) => x[1]);
  return {
    top: (
      <>
        <Line style={{ marginBottom: v.compared ? 18 : 4 }}>
          <View style={{ width: 44 }}>
            {before && <Round icon="back" label="Month before" onPress={() => move(-1)} />}
          </View>
          <Txt w={600}>
            {short(v.start)} to {short(v.end)}
          </Txt>
          <View style={{ width: 44 }}>
            {!now && <Round icon="fwd" label="Month after" onPress={() => move(1)} />}
          </View>
        </Line>
        {v.compared && (
          <Say>
            {Math.abs(v.diff) < 1000
              ? 'You spent the same as'
              : `You spent ${T(Math.abs(v.diff))} ${v.diff < 0 ? 'less' : 'more'} than`}{' '}
            {now ? 'at this point last month' : 'the month before'}.
          </Say>
        )}
      </>
    ),
    items: [
      {
        key: 'where',
        name: 'Where it went',
        node: (
          <Panel>
            {v.all.some((t) => t.job) && (
              <Chips
                value={noAuto ? '1' : ''}
                options={[
                  ['', 'Everything'],
                  ['1', 'Without automatic'],
                ]}
                onChange={(x) => {
                  setSlice('');
                  setNoAuto(!!x);
                }}
              />
            )}
            {xs.length ? (
              <>
                <Pie xs={xs} total={v.total} sel={slice} onSel={setSlice} />
                {xs.map((x) => (
                  <Row
                    key={x.name}
                    title={
                      <Line style={{ justifyContent: 'flex-start', gap: 0 }}>
                        <Dot c={x.col} />
                        <Txt style={{ flexShrink: 1 }}>{x.name}</Txt>
                      </Line>
                    }
                    right={<Share v={x.v} total={v.total} />}
                    onPress={() => (x.name === REST ? router.push('/payments') : toCat(x.name))}
                  />
                ))}
              </>
            ) : (
              <Empty>Nothing spent in this month.</Empty>
            )}
          </Panel>
        ),
      },
      now &&
        week.some((x) => x.v > 0) && {
          key: 'week',
          name: 'My last 7 days',
          node: (
            <Panel>
              <Head title="My last 7 days" />
              <View style={{ height: 8 }} />
              <OneBars
                xs={week.map((x, i) => ({ l: i === 6 ? 'Today' : WD[weekday(x.d) - 1], v: x.v }))}
                hi={6}
                c={C.ac}
                line={limit}
              />
              <Txt style={{ marginTop: 12 }}>
                {limit > 0
                  ? `The line is your limit for today, ${T(limit)}.`
                  : 'Nothing free to spend today.'}
              </Txt>
              <Mute style={{ marginTop: 2 }}>Without baskets and automatic payments</Mute>
            </Panel>
          ),
        },
      v.all.length > 0 && {
        key: 'days',
        name: 'Day by day',
        node: <DayByDay view={v} day={day} onDay={setDay} />,
      },
      v.changed.length > 0 && {
        key: 'changed',
        name: 'What changed the most',
        node: (
          <Panel>
            <Head title="What changed the most" />
            {v.changed.map(([k, d]) => (
              <Row
                key={k}
                title={k}
                right={`${T(Math.abs(d))} ${d > 0 ? 'more' : 'less'}`}
                rc={d > 0 ? C.or : C.gr}
                onPress={() => toCat(k)}
              />
            ))}
          </Panel>
        ),
      },
      v.paidWith.length > 1 && {
        key: 'paid',
        name: 'Paid with',
        node: (
          <Panel>
            <Head title="Paid with" />
            {v.paidWith.map(([k, x]) => (
              <Row
                key={k}
                title={m.nm(k) ?? 'Old card'}
                right={<Share v={x} total={paid} />}
                onPress={() => router.push({ pathname: '/payments', params: { card: k.slice(2) } })}
              />
            ))}
          </Panel>
        ),
      },
    ],
  };
}

function useOverTime(): Page {
  const m = useMoney();
  const { T, W } = useFmt();
  const ui = useUi();
  const [bar, setBar] = useState(-1);
  const [pick, setPick] = useState('');
  const f = useMemo(() => forecast(m), [m]);
  const one = useMemo(() => follow(m, pick), [m, pick]);
  const n = f.full.length;
  const share = Math.round((f.spent / f.earned) * 100);
  const sel = f.ms.find((x) => x.n === bar) ?? f.ms[f.ms.length - 1];
  const kept = sel.income - sel.spent;
  const ahead = inMonth(m.s.end, 6);
  const mine = m.sav() + f.onCards + f.owed - f.owe;
  const row = (l: string, v: string, c?: string) => (
    <Row key={l} title={<Txt w={c ? 600 : 400}>{l}</Txt>} right={v} rc={c} />
  );
  return {
    top: n ? (
      <>
        <Say>{share > 100 ? 'You spend more than you earn.' : `You spend ${share}% of what you earn.`}</Say>
        <Mute style={{ marginTop: 10 }}>
          About {W(f.spent / n)}TND out of {W(f.earned / n)}TND a month, over{' '}
          {n === 1 ? 'your last full month' : `your last ${n} full months`}.
        </Mute>
      </>
    ) : (
      <>
        <Say>Your story starts here.</Say>
        <Mute style={{ marginTop: 10 }}>
          After your first full month, this page shows if you're moving forward.
        </Mute>
      </>
    ),
    items: [
      f.ms.some((x) => x.income || x.spent) && {
        key: 'inout',
        name: 'In and out',
        node: (
          <Panel>
            <Head title="In and out" />
            <View style={{ height: 8 }} />
            <InOut ms={f.ms} sel={sel.n} onSel={setBar} />
            <Txt style={{ marginTop: 12 }}>
              <Txt w={600}>
                {month(sel.end)}
                {sel.n === 0 ? ' so far' : ''}
              </Txt>
              : {T(sel.income)} in, {T(sel.spent)} out
            </Txt>
            <Txt c={kept < 0 ? C.or : C.gr}>
              {T(Math.abs(kept))} {kept < 0 ? 'more out than in' : sel.n === 0 ? 'not spent yet' : 'kept'}
            </Txt>
          </Panel>
        ),
      },
      f.sv.length > 1 && {
        key: 'saved',
        name: 'My savings',
        node: (
          <Panel>
            <Head title="My savings" />
            <View style={{ height: 6 }} />
            <SavingsLine xs={f.sv} pace={f.pace} until={month(ahead)} />
            {f.pace > 0 ? (
              <Txt style={{ marginTop: 10 }}>
                You save about {W(f.pace)}TND a month.
                {f.need > 0 && (
                  <Txt c={f.pace + 500 >= f.need ? C.gr : C.or}>
                    {' '}
                    Your goals need {T(f.need)}, so you're{' '}
                    {f.pace + 500 >= f.need ? 'on track' : `${W(f.need - f.pace)}TND short`}.
                  </Txt>
                )}
              </Txt>
            ) : (
              <Mute style={{ marginTop: 10 }}>Your savings are the same as before, or lower.</Mute>
            )}
          </Panel>
        ),
      },
      one && {
        key: 'follow',
        name: 'Follow one thing',
        node: (
          <Panel>
            <Head title="Follow one thing" />
            <View style={{ marginTop: 10, marginBottom: 14 }}>
              <Chips value={one.name} options={one.names.map((x) => [x, x])} onChange={setPick} />
            </View>
            <OneBars xs={one.xs.map((x) => ({ l: month(x.end), v: x.v }))} hi={one.xs.length - 1} />
            {one.usual > 0 && (
              <Txt style={{ marginTop: 12 }}>
                Usually about {W(one.usual)}TND a month. {month(one.xs[one.xs.length - 1].end)} so far:{' '}
                {T(one.xs[one.xs.length - 1].v)}.
              </Txt>
            )}
          </Panel>
        ),
      },
      {
        key: 'there',
        name: "When I'll get there",
        node: (
          <Panel>
            <Head title="When I'll get there" />
            {[...f.open]
              .sort((a, b) => (a.by || '9').localeCompare(b.by || '9'))
              .map((g) => {
                const late = m.late(g);
                const plan = late
                  ? `, planned for ${monthYear(g.by as ISODate)}`
                  : `, ${T(m.per(g))} a month`;
                return (
                  <Row
                    key={g.id}
                    title={g.name}
                    sub={`${T(g.target - g.saved)} to go${g.by ? plan : ''}`}
                    right={late ? 'Late' : g.by ? monthYear(g.by) : 'No date'}
                    onPress={() => ui.open('goalv', g.id)}
                  />
                );
              })}
            {!f.open.length && (
              <Empty>
                {m.s.goals.length ? 'Every goal is reached.' : 'No goals yet. Add one in Savings.'}
              </Empty>
            )}
          </Panel>
        ),
      },
      {
        key: 'mine',
        name: "What's mine today",
        node: (
          <Panel>
            <Head title="What's mine today" />
            {m.sav() !== 0 && row('Savings', T(m.sav()))}
            {row('On my cards', T(f.onCards))}
            {f.owed > 0 && row('Owed to me', `+${T(f.owed)}`)}
            {f.owe > 0 && row('I owe', `-${T(f.owe)}`)}
            {row('Mine', T(mine), mine < 0 ? C.or : C.gr)}
          </Panel>
        ),
      },
    ],
  };
}

function Tile({ v, l, s }: { v: string; l: string; s: string }) {
  return (
    <View
      accessible
      style={{ flexBasis: '47%', flexGrow: 1, backgroundColor: C.s2, borderRadius: 24, padding: 15 }}
    >
      <Txt
        w={600}
        s={25}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ letterSpacing: -0.9, marginBottom: 12 }}
      >
        {v}
      </Txt>
      <Txt w={600}>{l}</Txt>
      <Mute>{s}</Mute>
    </View>
  );
}
function useAboutMe(): Page {
  const m = useMoney();
  const { T, W } = useFmt();
  const a = useMemo(() => aboutMe(m), [m]);
  if (!a)
    return {
      top: (
        <>
          <Say>Nothing to say about you yet.</Say>
          <Mute style={{ marginTop: 10 }}>
            Log what you pay for, and this page learns your habits: your usual day, your priciest day, and how
            long your savings would last.
          </Mute>
        </>
      ),
      items: [],
    };
  const p = (x: number) => `${formatTND(Math.round(x * 100) * 1000)}%`;
  const lasts = formatTND(Math.round(a.months * 10) * 100);
  const more = Math.round((a.average * 3 - m.sav()) / 1000) * 1000;
  const whole = (x: number) => T(Math.round(x / 1000) * 1000);
  return {
    top: a.average > 0 && (
      <>
        <Say>
          Your savings could cover {lasts} {lasts === '1' ? 'month' : 'months'} of your life.
        </Say>
        <Mute style={{ marginTop: 10, marginBottom: 12 }}>
          If your salary stopped today.{' '}
          {a.months >= 3
            ? 'You have the 3 to 6 months many guides suggest.'
            : `Many guides suggest 3 months, which is ${T(more)} more.`}
        </Mute>
        <Bar p={a.months / 6} h={10} c={C.save} />
        <Line style={{ marginTop: 5 }}>
          <Mute>0</Mute>
          <Mute>3 months</Mute>
          <Mute>6</Mute>
        </Line>
      </>
    ),
    items: [
      {
        key: 'three',
        name: 'My money in 3 numbers',
        node: (
          <Panel>
            <H style={{ marginBottom: 14 }}>My money in 3 numbers</H>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {a.spends !== null && (
                <View
                  style={{
                    width: '100%',
                    backgroundColor: C.s2,
                    borderRadius: 24,
                    padding: 15,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 16,
                  }}
                >
                  <Ring p={a.spends} size={84}>
                    <Txt w={600} s={19} maxFontSizeMultiplier={1.1}>
                      {p(a.spends)}
                    </Txt>
                  </Ring>
                  <View style={{ flex: 1 }}>
                    <Txt w={600}>I spend</Txt>
                    <Mute>of what I earn</Mute>
                  </View>
                </View>
              )}
              <Tile
                v={a.fixedShare === null ? whole(a.fixed) : p(a.fixedShare)}
                l="Leaves by itself"
                s={a.fixedShare === null ? 'every month' : `${whole(a.fixed)} of my salary`}
              />
              <Tile
                v={a.oweShare === null ? T(a.owe) : p(a.oweShare)}
                l="I owe"
                s={
                  a.owe
                    ? a.oweShare === null
                      ? 'to pay back'
                      : `${whole(a.owe)}, next to one salary`
                    : 'nothing to pay back'
                }
              />
            </View>
          </Panel>
        ),
      },
      {
        key: 'week',
        name: 'My week',
        node: (
          <Panel>
            <Head title="My week" />
            <Txt w={600} s={15.5} style={{ marginTop: 6, marginBottom: 8 }}>
              {WEEK[a.top]}s cost me the most
            </Txt>
            <OneBars xs={a.week.map((v, i) => ({ l: WD[i], v }))} hi={a.top} />
            <Mute style={{ marginTop: 12 }}>Average per day, without automatic payments</Mute>
          </Panel>
        ),
      },
      {
        key: 'habits',
        name: 'My habits',
        node: (
          <Panel>
            <H style={{ marginBottom: 14 }}>My habits</H>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Tile
                v={`${W(a.normal)}TND`}
                l="A normal day"
                s={`on average, over ${plural(a.days, 'day')}`}
              />
              <Tile
                v={`${a.freeDays} of ${a.days}`}
                l="Days without spending"
                s={`since ${short(a.first)}`}
              />
              <Tile v={plural(a.often[1], 'time')} l="Most often" s={a.often[0]} />
              <Tile v={T(a.biggest.a)} l="Biggest payment" s={`${a.biggest.w}, ${short(a.biggest.d)}`} />
            </View>
          </Panel>
        ),
      },
      a.versus && {
        key: 'versus',
        name: 'Me and the average Tunisian',
        node: (
          <Panel>
            <H style={{ marginBottom: 10 }}>Me and the average Tunisian</H>
            <Key
              xs={[
                [C.blue, 'Me, last month'],
                [C.grey, 'Average'],
              ]}
            />
            {a.versus.map((x) => (
              <View key={x.name} accessible style={{ marginBottom: 14 }}>
                <Line>
                  <Txt style={{ flexShrink: 1 }}>{x.name}</Txt>
                  <Mute>
                    {Math.round(x.me)}% vs {Math.round(x.avg)}%
                  </Mute>
                </Line>
                {[
                  [x.me, C.blue],
                  [x.avg, C.grey],
                ].map(([v, c]) => (
                  <Bar
                    key={c as string}
                    p={(v as number) / 60}
                    h={7}
                    c={c as string}
                    bg="transparent"
                    style={{ marginTop: 3 }}
                  />
                ))}
              </View>
            ))}
            <Mute>
              Share of all spending. Average from the INS survey of 2021, done during Covid. It's for context,
              not a target.
            </Mute>
          </Panel>
        ),
      },
    ],
  };
}

const PAGES = { month: useMonth, time: useOverTime, me: useAboutMe };
type PageId = keyof typeof PAGES;
function Body({ page, onPage }: { page: PageId; onPage: (p: PageId) => void }) {
  const { top, items } = PAGES[page](); // one page per mount (see `key` below), so the hook never changes
  return (
    <Screen
      top={
        <>
          <Txt w={600} s={31} accessibilityRole="header" style={{ letterSpacing: -1.1, marginBottom: 16 }}>
            Stats
          </Txt>
          <Seg
            value={page}
            options={[
              ['month', 'This month'],
              ['time', 'Over time'],
              ['me', 'About me'],
            ]}
            onChange={onPage}
          />
          {!!top && <View style={{ marginTop: 22 }}>{top}</View>}
        </>
      }
      sections={{ id: `stats-${page}`, items }}
    />
  );
}
export default function Stats() {
  const [page, setPage] = useState<PageId>('month');
  return <Body key={page} page={page} onPage={setPage} />;
}
