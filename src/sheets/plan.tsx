import { useEffect, useState, type ReactNode } from 'react';
import { Animated, useAnimatedValue, View } from 'react-native';
import type { Card, Job, Key, Money, PaydayForm } from '../engine/core';
import { Say, sum } from '../engine/core';
import { parseBalance, toInput } from '../engine/money';
import { daysBetween, monthsBetween } from '../engine/period';
import type { ISODate } from '../engine/types';
import { tnd, useMoney, useStore } from '../state/Store';
import { Sleeper } from '../ui/Calm';
import { Dial } from '../ui/Dial';
import { monthYear, nth, plural, short, WD } from '../ui/date';
import {
  Amount,
  Chip,
  Chips,
  Field,
  H,
  Icon,
  Label,
  Line,
  Mute,
  Num,
  PriceInput,
  Ring,
  Row,
  Tap,
  Txt,
  useFmt,
  type Option,
} from '../ui/kit';
import { fills, onDays } from '../ui/money';
import { EASE, ms } from '../ui/motion';
import { C, CARD_NAMES, CARDS, FONT, GOALS } from '../ui/theme';
import { Body, change, freeChange, Save, soft, typed, useShort, useTry } from './form';
import { Gone } from './pay';

/** The card on top of a form. A tap puts it to sleep, or wakes it up. `from` and `to`: where it takes its money, and what it fills. */
function Tuck({
  z,
  date,
  from,
  to,
  onPress,
  children,
}: {
  z: boolean;
  date: string;
  from?: string;
  to?: { name: string; ring: ReactNode };
  onPress: () => void;
  children: ReactNode;
}) {
  const card = (
    <Tap
      flat
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityLabel="Asleep: it doesn't touch your money"
      accessibilityState={{ checked: z }}
      style={{ paddingHorizontal: 12, paddingBottom: 10 }}
    >
      <Sleeper k={to ? 1.8 : 2.4} z={z} date={date} />
    </Tap>
  );
  const side = (what: ReactNode, name?: string) => (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <View style={{ height: 96, justifyContent: 'center' }}>{what}</View>
      <Txt w={600} numberOfLines={1}>
        {name}
      </Txt>
    </View>
  );
  return (
    <View style={{ alignItems: 'center', marginTop: 18 }}>
      {to ? (
        <View style={{ flexDirection: 'row', alignSelf: 'stretch' }}>
          {side(card, from)}
          <View style={{ height: 96, justifyContent: 'center' }}>
            <Icon name="to" c={C.mu} />
          </View>
          {side(to.ring, to.name)}
        </View>
      ) : (
        card
      )}
      <View style={{ minHeight: 42, justifyContent: 'center', marginTop: 6 }}>{children}</View>
    </View>
  );
}
/** When money is set aside again; the salary can be late. */
const payday = (m: Money) => (m.s.due ? 'payday' : short(m.nextSalary));

/** The ring is the basket: turn it to what's left. Empty puts it to sleep, a tap on the card fills it again. */
export function BasketForm({ arg }: { arg?: string }) {
  const m = useMoney();
  const o = arg ? m.job(arg) : undefined;
  const [f, setF] = useState<{ name: string; amt: string; left?: string }>({
    name: o?.name ?? '',
    amt: toInput(o?.amt),
  });
  const make = (name: string) => ({
    id: o?.id,
    name,
    amt: typed(f.amt),
    left: f.left === undefined ? undefined : typed(f.left),
  });
  const n = useTry(m, (x) => x.saveBasket(make(f.name.trim() || 'x')), f);
  const short = useShort();
  if (arg && !o) return <Gone />;
  const amt = soft(f.amt);
  const slept = !!o && m.asleep(o);
  const kept = amt ? m.kept(o, amt) : 0;
  const z = f.left === undefined ? slept : f.left === '0';
  const left = z ? 0 : f.left === undefined ? kept : soft(f.left);
  const free = freeChange(m, n);
  const back = m.s.due ? 'on payday' : `on ${payday(m)}`;
  const tell = !n
    ? ''
    : !z
      ? free && `${free}. ${change('A day', m.allow(), n.allow())}`
      : free
        ? `${free}. It fills up again ${back}.`
        : `It touches nothing before ${payday(m)}. Still ${tnd(n.free())} free.`;
  const asks = !amt
    ? 'Type how much it gets each month first.'
    : f.left !== undefined && left < amt
      ? `It fills up again ${back}.`
      : "Already spent some? Turn the ring to what's left.";
  return (
    <Body
      foot={
        <Save
          still
          go={(x) => x.saveBasket(make(f.name))}
          preview={tell}
          extra={o ? [{ label: 'Remove it', red: true, go: (x) => x.delJob(o.id) }] : []}
        />
      }
    >
      <H>{o ? 'Edit basket' : 'New basket'}</H>
      <Dial
        max={Math.max(amt, kept)}
        value={left}
        text={f.left === undefined ? toInput(kept) : f.left}
        zero="0"
        onChange={(left) => setF((x) => ({ ...x, left }))}
        c={C.ac}
        bg={C.ring}
        label="Left in it now, in TND"
        top="Left now"
        under={amt ? `of ${tnd(amt)}` : ''}
        instead={
          z ? (
            <Tap
              flat
              onPress={() => setF((x) => ({ ...x, left: slept ? toInput(amt) : undefined }))}
              accessibilityLabel="Asleep until payday. Fill it again"
            >
              <Sleeper k={1.75} z was={slept && f.left === undefined} date={payday(m)} />
            </Tap>
          ) : undefined
        }
      />
      <Txt style={{ textAlign: 'center', marginTop: 10, minHeight: short ? 0 : 40 }}>
        {z ? 'Asleep until payday' : asks}
      </Txt>
      <Field
        label="Name"
        placeholder="Going out, groceries…"
        value={f.name}
        onChangeText={(name) => setF((x) => ({ ...x, name }))}
      />
      <Field
        label="How much each month, in TND"
        placeholder="100"
        keyboardType="decimal-pad"
        value={f.amt}
        onChangeText={(amt) => setF((x) => ({ ...x, amt }))}
      />
      <Mute style={{ marginTop: 12 }}>
        You can pay from it with any card. It fills up again on payday. What's left goes back to your free
        money.
      </Mute>
    </Body>
  );
}

const cardChips = (cs: Card[]): Option[] => cs.map((c) => [c.id, c.name, undefined, CARDS[c.col]]);
const NEW = {
  in: 'New top-up',
  out: 'New automatic payment',
  save: 'New automatic saving',
  pot: 'Save up for a bill',
};
const NAMES = {
  in: 'Pluxee, meal vouchers…',
  out: 'Rent, a subscription…',
  pot: 'Electricity, insurance…',
};
const MOST = 11; // paid for a year
/** What the form starts with. One that only sleeps because nothing is left to pay wakes up by itself. */
const sleeps = (m: Money, o?: Job) => {
  if (!o || !o.skip || !m.asleep(o)) return undefined;
  return o.kind === 'pot' ? 0 : o.skip >= m.fresh ? m.extra(o) : undefined;
};
/** Where an automatic saving can go: what isn't full and doesn't get money by itself yet, plus where it goes now. */
const savings = (m: Money, o?: Job): Option[] =>
  (
    [
      ...m.s.goals
        .map((g, i): Option => [`g:${g.id}`, g.name, undefined, GOALS[i % GOALS.length]])
        .filter(([k]) => m.goal(k.slice(2))!.saved < m.goal(k.slice(2))!.target || k === o?.to),
      ['l:', m.s.goals.length ? 'No goal' : 'Savings'],
    ] as Option[]
  ).filter(([k]) => k === o?.to || !m.autoTo(k as Key));
/** `arg`: one to edit, or the kind of a new one. Without it, the form asks. */
export function JobForm({ arg }: { arg?: string | { kind: 'in' | 'out' | 'save' | 'pot' } }) {
  const m = useMoney();
  const { say } = useStore();
  const id = typeof arg === 'string' ? arg : undefined;
  const o = id ? m.job(id) : undefined;
  const asked = typeof arg === 'object' ? arg.kind : 'out';
  const saves = o ? !!o.to : asked === 'save';
  const kind = (o?.kind ?? (saves ? 'out' : asked)) as 'in' | 'out' | 'pot';
  const topUp = kind === 'in';
  const into = saves ? savings(m, o) : [];
  const cards = saves ? m.main() : m.pool(); // food money can't be saved
  const [f, setF] = useState(() => ({
    kind,
    name: o?.name ?? '',
    amt: toInput(o?.amt),
    limit: toInput(o?.limit),
    freq: o?.freq ?? ('month' as const),
    day: String(o?.day ?? (topUp ? 1 : 5)),
    days: o?.days ?? [1, 2, 3, 4, 5],
    // the salary fills the main card, so a top-up is most likely for the food card
    // asleep: 0 until payday, more for the payments after that
    z: sleeps(m, o),
    from:
      o?.from ??
      ((topUp && cards.find((c) => c.type === 'food')) || (saves && m.salaryCard()) || cards[0])?.id ??
      '',
    to: o?.to ?? (into[0]?.[0] as Key | undefined),
  }));
  const set = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const make = (name: string, amt = typed(f.amt)) => {
    const day = Math.round(Number(f.day));
    if (f.kind !== 'pot' && f.freq === 'month' && !(day >= 1 && day <= 31))
      throw new Say('The day is a number from 1 to 31.');
    if (saves && !f.to) throw new Say('All your savings already get money by themselves.');
    return {
      id: o?.id,
      name,
      amt,
      z: f.z,
      kind: f.kind as Job['kind'],
      from: f.from,
      to: saves ? f.to : undefined,
      limit: f.kind === 'pot' ? typed(f.limit) || undefined : undefined,
      freq: f.freq,
      day,
      days: f.days,
    };
  };
  const go = (n: Money) => n.saveJob(make(f.name));
  const n = useTry(m, (x) => x.saveJob(make(f.name.trim() || 'x')), f);
  // how its card looks, before there is an amount too
  const look = useTry(m, (x) => x.saveJob(make(f.name.trim() || 'x', soft(f.amt) || 1000)), f);
  if (id && !o) return <Gone />;
  const mine = (x: Money) => (o ? x.job(o.id)! : x.s.jobs[x.s.jobs.length - 1]);
  const j = look && mine(look);
  const z = j ? look.asleep(j) : f.z !== undefined;
  const next = j && f.kind === 'out' ? look.next(j) : undefined;
  const tap = () => {
    if (!z) return set({ z: 0 });
    set({ z: undefined });
    const n = m.copy();
    try {
      n.saveJob({ ...make('x', 1000), z: undefined });
    } catch {
      return; // not filled in yet
    }
    if (n.asleep(mine(n))) say(`It has nothing to ${saves ? 'move' : 'pay'} before payday.`);
  };
  // a pot with money in it is never asleep
  const card = f.kind === 'out' || (f.kind === 'pot' && (o?.kind !== 'pot' || m.asleep(o)));
  const asks =
    f.kind === 'pot'
      ? 'Starting with the next salary? Tap the card.'
      : `Already ${saves ? 'moved' : 'paid'} it? Tap the card.`;
  const goal = saves && f.to ? m.goal(f.to.slice(2)) : undefined;
  const fill = {
    name: f.to ? (m.nm(f.to) ?? '') : '',
    ring: (
      <Ring
        p={goal ? goal.saved / goal.target : 0}
        next={goal ? (goal.saved + soft(f.amt)) / goal.target : 0}
        size={84}
        c={into.find(([k]) => k === f.to)?.[3]}
      >
        {goal ? (
          <Txt w={600} s={18} maxFontSizeMultiplier={1.1}>
            {Math.floor(Math.min(1, goal.saved / goal.target) * 100)}%
          </Txt>
        ) : (
          <Icon name="sav" />
        )}
      </Ring>
    ),
  };
  const tell = () => {
    if (!n) return '';
    const j = mine(n);
    const on = goal && n.ready(j);
    const late =
      goal?.by && on && monthsBetween(goal.by, on) > 0 ? `, you planned ${monthYear(goal.by)}` : '';
    const ready = on ? `. ${goal.name} is ready in ${monthYear(on)}${late}.` : '';
    return `${told(n, j)}${ready}`.replace('..', '.');
  };
  const told = (n: Money, j: Job) => {
    if (j.kind === 'in')
      return `${n.nm(`c:${j.from}`)} gets ${tnd(j.amt)} ${j.freq === 'week' ? onDays(j.days!) : `on ${short(n.next(j)!)}`}. You don't have to do anything.`;
    const free = freeChange(m, n);
    const still = free || `Still ${tnd(n.free())} free.`;
    if (j.kind === 'pot') return n.asleep(j) ? `It starts with your next salary. ${still}` : free;
    if (n.asleep(j)) return `It doesn't touch your money before that. ${still}`;
    const times = Math.min(n.occ(j, n.fresh, n.s.end), Math.ceil(n.gap(j) / j.amt)); // it stops when the goal is full
    if (times > 1) return `${plural(times, 'time')} before the ${nth(m.s.payDay)}. ${free}`.trim();
    return `Leaves on ${short(n.next(j)!)}. ${free}`.trim();
  };
  const from = (
    <>
      <Label>{topUp ? 'Into which card?' : 'From'}</Label>
      {cards.length ? (
        <Chips value={f.from} options={cardChips(cards)} onChange={(from) => set({ from })} />
      ) : (
        <Mute>Add a card first, in Settings.</Mute>
      )}
    </>
  );
  return (
    <Body
      foot={
        <Save
          go={go}
          preview={tell()}
          extra={o ? [{ label: 'Remove it', red: true, go: (x: Money) => x.delJob(o.id) }] : []}
        />
      }
    >
      <H>{o ? 'Edit' : NEW[saves ? 'save' : f.kind]}</H>
      {card && (
        <Tuck
          z={z}
          date={next ? short(next) : payday(m)}
          from={m.nm(`c:${f.from}`)}
          to={saves ? fill : undefined}
          onPress={tap}
        >
          {goal && goal.saved >= goal.target ? (
            <Txt>{goal.name} is full, so nothing moves</Txt>
          ) : !z ? (
            <Txt>{asks}</Txt>
          ) : f.kind === 'pot' || !next ? (
            <Txt>Asleep until payday</Txt>
          ) : f.freq === 'week' ? (
            <Txt>next one on {short(next)}</Txt>
          ) : (
            <Line style={{ gap: 12 }}>
              <StepButton
                sign="−"
                label="One month less"
                off={!f.z}
                onPress={() => set({ z: Math.max(0, (f.z ?? 0) - 1) })}
              />
              <Txt style={{ minWidth: 142, textAlign: 'center' }}>next one on {short(next)}</Txt>
              <StepButton
                sign="+"
                label="One month more"
                off={f.z === MOST}
                onPress={() => set({ z: Math.min(MOST, (f.z ?? 0) + 1) })}
              />
            </Line>
          )}
        </Tuck>
      )}
      {(o ? !topUp && !saves : !arg) && (
        <>
          <Label>What should it do?</Label>
          <Chips
            value={f.kind}
            options={[
              ['out', 'Pay it', 'rent, a subscription'],
              ['pot', 'Save up', 'a bill that comes later'],
            ]}
            onChange={(kind) => set({ kind: kind as 'out' })}
          />
        </>
      )}
      {!saves && (
        <Field
          label="Name"
          placeholder={NAMES[f.kind]}
          value={f.name}
          onChangeText={(name) => set({ name })}
        />
      )}
      <Field
        label={f.kind === 'pot' ? 'How much each month, in TND' : 'Amount in TND'}
        placeholder="50"
        keyboardType="decimal-pad"
        value={f.amt}
        onChangeText={(amt) => set({ amt })}
      />
      {topUp && from}
      {saves && !!into.length && (
        <>
          <Label>Into</Label>
          <Chips value={f.to} options={into} onChange={(to) => set({ to: to as Key })} />
        </>
      )}
      {f.kind === 'pot' ? (
        <Field
          label="Stop when it reaches (optional)"
          placeholder="no limit"
          keyboardType="decimal-pad"
          value={f.limit}
          onChangeText={(limit) => set({ limit })}
        />
      ) : (
        <>
          <Label>When</Label>
          <Chips
            value={f.freq}
            options={[
              ['month', 'Every month'],
              ['week', 'Some days of the week'],
            ]}
            onChange={(freq) => set({ freq: freq as 'month' })}
          />
          {f.freq === 'month' ? (
            <Field
              label="Day of the month"
              placeholder="5"
              keyboardType="number-pad"
              maxLength={2}
              value={f.day}
              onChangeText={(day) => set({ day })}
            />
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
              {WD.map((w, i) => (
                <Chip
                  key={w}
                  tight
                  label={w}
                  on={f.days.includes(i + 1)}
                  onPress={() =>
                    set({
                      days: f.days.includes(i + 1)
                        ? f.days.filter((d) => d !== i + 1)
                        : [...f.days, i + 1].sort((a, b) => a - b),
                    })
                  }
                />
              ))}
            </View>
          )}
        </>
      )}
      {!topUp && from}
    </Body>
  );
}

/** `arg`: a goal to edit, or what to start a new one with. */
export function GoalForm({ arg }: { arg?: string | { amt: string; mon: number } }) {
  const m = useMoney();
  const id = typeof arg === 'string' ? arg : undefined;
  const start = typeof arg === 'object' ? arg : undefined;
  const g = id ? m.goal(id) : undefined;
  const [f, setF] = useState({
    name: g?.name ?? '',
    amt: start?.amt ?? toInput(g?.target),
    mon: g?.by ? String(Math.max(1, monthsBetween(m.s.date, g.by))) : String(start?.mon ?? ''),
  });
  const set = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const go = (n: Money) =>
    n.saveGoal({ id: g?.id, name: f.name, amt: typed(f.amt), mon: Number(f.mon.replace(/\D/g, '')) || 0 });
  const n = useTry(
    m,
    (x) => x.saveGoal({ id: g?.id, name: f.name.trim() || 'x', amt: typed(f.amt), mon: Number(f.mon) || 0 }),
    f,
  );
  if (id && !g) return <Gone />;
  const now = n && (g ? n.goal(g.id)! : n.s.goals[n.s.goals.length - 1]);
  const auto = now && n!.autoTo(`g:${now.id}`);
  return (
    <Body
      foot={
        <Save
          go={go}
          preview={
            auto ? `${fills(n!, auto, tnd)}.` : now?.by ? `Save ${tnd(n!.per(now))} a month to be ready.` : ''
          }
          extra={g ? [{ label: 'Remove it', red: true, go: (x) => x.delGoal(g.id) }] : []}
        />
      }
    >
      <H>{g ? 'Edit goal' : 'New goal'}</H>
      <Field
        label="Name"
        placeholder="Laptop, wedding, emergency…"
        value={f.name}
        onChangeText={(name) => set({ name })}
      />
      <Field
        label="How much do you need, in TND?"
        placeholder="2000"
        keyboardType="decimal-pad"
        value={f.amt}
        onChangeText={(amt) => set({ amt })}
      />
      <Field
        label="In how many months? (optional)"
        placeholder="12"
        keyboardType="number-pad"
        maxLength={3}
        value={f.mon}
        onChangeText={(mon) => set({ mon })}
      />
    </Body>
  );
}

const PRE: Record<string, [string, Card['type'], number]> = {
  atj: ['Attijari', 'normal', 0],
  plx: ['Pluxee', 'food', 1],
  save: ['Savings', 'save', 2],
};
/** `arg`: a card id, or one of the ready-made ones above. */
export function CardForm({ arg }: { arg?: string }) {
  const m = useMoney();
  const c = arg ? m.card(arg) : undefined;
  const pre = arg ? PRE[arg] : undefined;
  const hasSave = m.s.cards.some((x) => x.type === 'save');
  const [f, setF] = useState(() =>
    c
      ? { name: c.name, bal: String(m.cBal(c) / 1000), col: c.col, type: c.type }
      : {
          name: pre?.[0] ?? '',
          bal: '',
          col: pre?.[2] ?? m.s.cards.length % CARDS.length,
          type: pre?.[1] ?? ('normal' as Card['type']),
        },
  );
  const set = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const go = (n: Money) => {
    const bal = f.bal.trim() ? parseBalance(f.bal) : 0;
    if (bal === null) {
      typed(f.bal);
      throw new Say('Type an amount, like 13.2');
    }
    if (f.type === 'save' && bal < 0) throw new Say('Savings can’t be below zero.');
    return n.saveCard({ id: c?.id, name: f.name, col: f.col, type: f.type, bal });
  };
  if (arg && !c && !pre) return <Gone />;
  return (
    <Body
      foot={
        <Save
          go={go}
          extra={c ? [{ label: 'Remove this card', red: true, go: (x) => x.delCard(c.id, tnd) }] : []}
        />
      }
    >
      <H>{c ? 'Edit card' : 'New card'}</H>
      <Field
        label="Name"
        placeholder="Attijari, Pluxee…"
        value={f.name}
        onChangeText={(name) => set({ name })}
      />
      {(!c || c.type === 'save') && (
        <Field
          label="On it right now, in TND"
          placeholder="0"
          keyboardType="numeric"
          value={f.bal}
          onChangeText={(bal) => set({ bal })}
        />
      )}
      {!c && (
        <>
          <Label>What is it for?</Label>
          <Chips
            value={f.type}
            options={[
              ['normal', 'Everything'],
              ['food', 'Food only'],
              ...(hasSave ? [] : [['save', 'Savings'] as [string, string]]),
            ]}
            onChange={(type) => set({ type: type as Card['type'] })}
          />
        </>
      )}
      <Label>Colour</Label>
      <View style={{ flexDirection: 'row', gap: 12, padding: 4 }}>
        {CARDS.map((x, i) => (
          <Tap
            key={x}
            onPress={() => set({ col: i })}
            hitSlop={5}
            accessibilityLabel={CARD_NAMES[i]}
            accessibilityState={{ selected: f.col === i }}
            style={{
              width: 36,
              height: 36,
              borderRadius: 36,
              backgroundColor: x,
              outlineWidth: f.col === i ? 2 : 0,
              outlineOffset: 2,
              outlineColor: C.ink,
              outlineStyle: 'solid',
            }}
          />
        ))}
      </View>
    </Body>
  );
}

export function SalaryForm() {
  const m = useMoney();
  const [f, setF] = useState({
    amt: toInput(m.s.salary),
    day: String(m.s.payDay),
    card: m.salaryCard()?.id,
  });
  const go = (n: Money) => {
    const day = Math.round(Number(f.day));
    if (!(day >= 1 && day <= 31)) throw new Say('The day is a number from 1 to 31.');
    return n.saveSalary({ amt: typed(f.amt), day, card: f.card });
  };
  const n = useTry(m, go, f);
  const c = n?.salaryCard();
  const tell =
    n && c
      ? `${tnd(n.s.salary)} into ${c.name} ${n.s.due ? `any day now, then on the ${nth(n.s.payDay)}` : `on ${short(n.nextSalary)}`}. The app asks if it arrived, so you can split it.`
      : '';
  return (
    <Body foot={<Save go={go} preview={tell} />}>
      <H>Salary</H>
      <Field
        label="Amount in TND"
        placeholder="2000"
        keyboardType="decimal-pad"
        value={f.amt}
        onChangeText={(amt) => setF((x) => ({ ...x, amt }))}
      />
      {!!f.card && (
        <>
          <Label>Into which card?</Label>
          <Chips
            value={f.card}
            options={cardChips(m.main())}
            onChange={(card) => setF((x) => ({ ...x, card }))}
          />
        </>
      )}
      <Field
        label="Arrives on day"
        placeholder="25"
        keyboardType="number-pad"
        maxLength={2}
        value={f.day}
        onChangeText={(day) => setF((x) => ({ ...x, day }))}
      />
      <Mute style={{ marginTop: 10 }}>If a month is shorter, the last day is used.</Mute>
    </Body>
  );
}

const STEP = 10_000;
const StepButton = ({
  sign,
  label,
  off,
  onPress,
}: {
  sign: '−' | '+';
  label: string;
  off?: boolean;
  onPress: () => void;
}) => (
  <Tap
    onPress={off ? () => {} : onPress}
    accessibilityState={{ disabled: !!off }}
    hitSlop={5}
    accessibilityLabel={label}
    style={{
      width: 34,
      height: 34,
      borderRadius: 34,
      backgroundColor: C.s3,
      alignItems: 'center',
      justifyContent: 'center',
      opacity: off ? 0.35 : 1,
    }}
  >
    <Txt w={700} s={16} maxFontSizeMultiplier={1.1}>
      {sign}
    </Txt>
  </Tap>
);
/** An amount to type, or to change by 10TND. */
function Stepper({
  title,
  sub,
  value,
  onType,
  onAdd,
}: {
  title: string;
  sub: string;
  value: string;
  onType: (text: string) => void;
  onAdd: (by: number) => void;
}) {
  return (
    <Row
      title={title}
      sub={sub}
      right={
        <Line style={{ gap: 4 }}>
          <StepButton sign="−" label={`Less, ${title}`} onPress={() => onAdd(-STEP)} />
          <PriceInput
            accessibilityLabel={`${title}, in TND`}
            value={value}
            onChangeText={onType}
            maxFontSizeMultiplier={1.3}
            style={{
              color: C.ink,
              fontFamily: FONT[600],
              fontSize: 15,
              minWidth: 58,
              textAlign: 'center',
              paddingVertical: 6,
              paddingHorizontal: 2,
            }}
          />
          <StepButton sign="+" label={`More, ${title}`} onPress={() => onAdd(STEP)} />
        </Line>
      }
    />
  );
}
/** The salary lands on its card. A tap says the card already had it: it slides in, and nothing is added. */
function Landing({ sal, c, isIn, onPress }: { sal: number; c: Card; isIn: boolean; onPress: () => void }) {
  const { T } = useFmt();
  const v = useAnimatedValue(isIn ? 1 : 0);
  useEffect(() => {
    Animated.timing(v, {
      toValue: isIn ? 1 : 0,
      duration: ms(550),
      easing: EASE,
      useNativeDriver: true,
    }).start();
  }, [isIn, v]);
  const slip = v.interpolate({ inputRange: [0, 1], outputRange: [0, 62] });
  const push = v.interpolate({ inputRange: [0, 0.6, 0.8, 1], outputRange: [0, 0, 5, 0] });
  return (
    <>
      <Tap
        flat
        onPress={onPress}
        accessibilityRole="switch"
        accessibilityLabel={`The salary was already on ${c.name}`}
        accessibilityState={{ checked: isIn }}
        style={{ height: 176, marginTop: 12 }}
      >
        <Animated.View
          style={{
            position: 'absolute',
            left: 22,
            right: 22,
            height: 70,
            borderRadius: 18,
            backgroundColor: C.gr,
            paddingVertical: 10,
            paddingHorizontal: 16,
            transform: [{ translateY: slip }],
          }}
        >
          <Line>
            <Txt w={600} s={16} c={C.dark}>
              Salary
            </Txt>
            <Txt w={600} s={16} c={C.dark}>
              +{T(sal)}
            </Txt>
          </Line>
        </Animated.View>
        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 42,
            height: 134,
            borderRadius: 24,
            backgroundColor: CARDS[c.col],
            paddingVertical: 16,
            paddingHorizontal: 18,
            justifyContent: 'space-between',
            transform: [{ translateY: push }],
          }}
        >
          <Txt w={600} c="#fff" numberOfLines={1}>
            {c.name}
          </Txt>
          <Num v={c.bal + (isIn ? 0 : sal)} s={33} c="#fff" unit="#fff" />
        </Animated.View>
      </Tap>
      <Txt style={{ textAlign: 'center', marginTop: 10, minHeight: 40 }}>
        {isIn
          ? `It was already in the ${tnd(c.bal)} you typed.`
          : `Was it already in the ${tnd(c.bal)} you typed? Tap the card.`}
      </Txt>
    </>
  );
}
/** My salary, split before I start spending it. */
export function Payday() {
  const m = useMoney();
  const [s] = useState(() => m.paydaySuggestion());
  const goals = m.s.goals.filter((g) => g.id in s.goals);
  const baskets = m.baskets();
  const [f, setF] = useState<Record<string, string>>(() => ({
    sal: toInput(s.sal),
    fun: toInput(s.fun),
    ...Object.fromEntries([
      ...goals.map((g) => [g.id, toInput(s.goals[g.id])]),
      ...baskets.map((j) => [j.id, toInput(s.baskets[j.id])]),
    ]),
  }));
  const [isIn, setIsIn] = useState(false);
  const n = m.copy();
  const twice = n.already(soft(f.sal));
  const c = m.salaryCard();
  const asks = !!c && !twice && m.maybeIn;
  const read = (get: (t: string | undefined) => number): PaydayForm => ({
    sal: get(f.sal),
    in: asks && isIn,
    fun: get(f.fun),
    goals: Object.fromEntries(goals.map((g) => [g.id, get(f[g.id])])),
    baskets: Object.fromEntries(baskets.map((j) => [j.id, get(f[j.id])])),
  });
  const left = n.paydayLeft(read(soft));
  const days = daysBetween(m.s.date, m.pdEnd()) + 1;
  const carry = n.carry() - (asks && isIn ? soft(f.sal) : 0);
  const before = asks
    ? carry < 0
      ? ['Already spent', 'from this salary']
      : [`Already on your card${m.pool().length > 1 ? 's' : ''}`, 'before this salary']
    : m.toppedUp
      ? ['You already have', 'top-ups and baskets included']
      : ['Left from last month', 'baskets included'];
  const perDay = Math.max(0, Math.floor(left / days / 1000) * 1000);
  const stepper = (key: string) => ({
    value: f[key],
    onType: (text: string) => setF((x) => ({ ...x, [key]: text })),
    onAdd: (by: number) => setF((x) => ({ ...x, [key]: toInput(Math.max(0, soft(x[key]) + by)) })),
  });
  return (
    <Body
      foot={
        <Save
          label="Looks good"
          go={(n) => {
            n.payday(read(typed));
            const held = sum(
              n.s.jobs.filter((j) => j.kind !== 'in'),
              (j) => n.held(j),
            );
            return `Salary arrived.${held ? ` ${tnd(held)} set aside.` : ''}`;
          }}
        />
      }
    >
      <H>Salary arrived</H>
      {asks && <Landing sal={soft(f.sal)} c={c} isIn={isIn} onPress={() => setIsIn((x) => !x)} />}
      <Amount
        label="How much, in TND"
        placeholder="2000"
        value={f.sal}
        onChangeText={(sal) => setF((x) => ({ ...x, sal }))}
      />
      <Mute style={{ marginTop: 10, marginBottom: 6 }}>
        {twice &&
          `It's already on ${m.salaryCard()?.name} since you compared it with your bank. It won't be added twice. `}
        Here's a suggestion. Change what you want.
      </Mute>
      {carry !== 0 && <Row title={before[0]} sub={before[1]} right={(carry > 0 ? '+' : '') + tnd(carry)} />}
      <Row
        title="Automatic"
        sub={`what you added in Plan${m.s.jobs.some((j) => j.to) ? ', savings included' : ''}`}
        right={tnd(m.nextJobs())}
      />
      {goals.map((g) => (
        <Stepper
          key={g.id}
          title={g.name}
          sub={
            m.late(g) ? `planned for ${monthYear(g.by as ISODate)}` : g.by ? 'to be ready on time' : 'savings'
          }
          {...stepper(g.id)}
        />
      ))}
      {baskets.map((j) => (
        <Stepper key={j.id} title={j.name} sub="basket" {...stepper(j.id)} />
      ))}
      {!baskets.length && <Stepper title="Fun basket" sub="just for you" {...stepper('fun')} />}
      <Row title="Free to use" sub={`${tnd(perDay)} a day`} right={tnd(left)} rc={left < 0 ? C.or : C.gr} />
    </Body>
  );
}
