import { useState } from 'react';
import { View } from 'react-native';
import type { Card, Job, Money, PaydayForm } from '../engine/core';
import { Say } from '../engine/core';
import { parseBalance, toInput } from '../engine/money';
import { daysBetween, monthsBetween } from '../engine/period';
import type { ISODate } from '../engine/types';
import { tnd, useMoney } from '../state/Store';
import { monthYear, nth, plural, short, WD } from '../ui/date';
import {
  Amount,
  Chip,
  Chips,
  Field,
  H,
  Label,
  Line,
  Mute,
  PriceInput,
  Row,
  Tap,
  Txt,
  type Option,
} from '../ui/kit';
import { onDays } from '../ui/money';
import { C, CARD_NAMES, CARDS, FONT } from '../ui/theme';
import { Body, change, freeChange, Save, soft, typed, useTry } from './form';
import { Gone } from './pay';

export function BasketForm({ arg }: { arg?: string }) {
  const m = useMoney();
  const o = arg ? m.job(arg) : undefined;
  const [f, setF] = useState({ name: o?.name ?? '', amt: toInput(o?.amt) });
  const go = (n: Money) => n.saveBasket({ id: o?.id, name: f.name, amt: typed(f.amt) });
  const n = useTry(m, (x) => x.saveBasket({ id: o?.id, name: f.name.trim() || 'x', amt: typed(f.amt) }), f);
  if (arg && !o) return <Gone />;
  const free = freeChange(m, n);
  return (
    <Body
      foot={
        <Save
          go={go}
          preview={free ? `${free}. ${change('A day', m.allow(), n!.allow())}` : ''}
          extra={o ? [{ label: 'Remove it', red: true, go: (x) => x.delJob(o.id) }] : []}
        />
      }
    >
      <H>{o ? 'Edit basket' : 'New basket'}</H>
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
const NEW = { in: 'New top-up', out: 'New automatic payment', pot: 'Save up for a bill' };
const NAMES = {
  in: 'Pluxee, meal vouchers…',
  out: 'Rent, a subscription…',
  pot: 'Electricity, insurance…',
};
/** `arg`: one to edit, or the kind of a new one. Without it, the form asks. */
export function JobForm({ arg }: { arg?: string | { kind: 'in' | 'out' | 'pot' } }) {
  const m = useMoney();
  const id = typeof arg === 'string' ? arg : undefined;
  const o = id ? m.job(id) : undefined;
  const kind = (o?.kind ?? (typeof arg === 'object' ? arg.kind : 'out')) as 'in' | 'out' | 'pot';
  const topUp = kind === 'in';
  const [f, setF] = useState(() => ({
    kind,
    name: o?.name ?? '',
    amt: toInput(o?.amt),
    limit: toInput(o?.limit),
    freq: o?.freq ?? ('month' as const),
    day: String(o?.day ?? (topUp ? 1 : 5)),
    days: o?.days ?? [1, 2, 3, 4, 5],
    // the salary fills the main card, so a top-up is most likely for the food card
    from: o?.from ?? ((topUp && m.pool().find((c) => c.type === 'food')) || m.pool()[0])?.id ?? '',
  }));
  const set = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const make = (name: string) => {
    const day = Math.round(Number(f.day));
    if (f.kind !== 'pot' && f.freq === 'month' && !(day >= 1 && day <= 31))
      throw new Say('The day is a number from 1 to 31.');
    return {
      id: o?.id,
      name,
      amt: typed(f.amt),
      kind: f.kind as Job['kind'],
      from: f.from,
      limit: f.kind === 'pot' ? typed(f.limit) || undefined : undefined,
      freq: f.freq,
      day,
      days: f.days,
    };
  };
  const go = (n: Money) => n.saveJob(make(f.name));
  const n = useTry(m, (x) => x.saveJob(make(f.name.trim() || 'x')), f);
  if (id && !o) return <Gone />;
  const tell = () => {
    if (!n) return '';
    const j = o ? n.job(o.id)! : n.s.jobs[n.s.jobs.length - 1];
    if (j.kind === 'in')
      return `${n.nm(`c:${j.from}`)} gets ${tnd(j.amt)} ${j.freq === 'week' ? onDays(j.days!) : `on ${short(n.next(j)!)}`}. You don't have to do anything.`;
    const free = freeChange(m, n);
    if (j.kind === 'pot') return free;
    const times = n.occ(j, n.fresh, n.s.end);
    if (times) return `${plural(times, 'time')} before the ${nth(m.s.payDay)}. ${free}`.trim();
    const next = n.next(j);
    return `Starts ${next ? short(next) : 'next month'}. ${free}`.trim();
  };
  const card = (
    <>
      <Label>{topUp ? 'Into which card?' : 'From'}</Label>
      {m.pool().length ? (
        <Chips value={f.from} options={cardChips(m.pool())} onChange={(from) => set({ from })} />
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
          extra={
            o
              ? [
                  ...(o.kind === 'out'
                    ? [{ label: 'I already paid the next one', go: (x: Money) => x.payNow(o.id) }]
                    : []),
                  { label: 'Remove it', red: true, go: (x: Money) => x.delJob(o.id) },
                ]
              : []
          }
        />
      }
    >
      <H>{o ? 'Edit' : NEW[f.kind]}</H>
      {(o ? !topUp : !arg) && (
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
      <Field label="Name" placeholder={NAMES[f.kind]} value={f.name} onChangeText={(name) => set({ name })} />
      <Field
        label={f.kind === 'pot' ? 'How much each month, in TND' : 'Amount in TND'}
        placeholder="50"
        keyboardType="decimal-pad"
        value={f.amt}
        onChangeText={(amt) => set({ amt })}
      />
      {topUp && card}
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
      {!topUp && card}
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
  return (
    <Body
      foot={
        <Save
          go={go}
          preview={now?.by ? `Save ${tnd(n!.per(now))} a month to be ready.` : ''}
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
const StepButton = ({ sign, label, onPress }: { sign: '−' | '+'; label: string; onPress: () => void }) => (
  <Tap
    onPress={onPress}
    hitSlop={5}
    accessibilityLabel={label}
    style={{
      width: 34,
      height: 34,
      borderRadius: 34,
      backgroundColor: C.s3,
      alignItems: 'center',
      justifyContent: 'center',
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
  const read = (get: (t: string | undefined) => number): PaydayForm => ({
    sal: get(f.sal),
    fun: get(f.fun),
    goals: Object.fromEntries(goals.map((g) => [g.id, get(f[g.id])])),
    baskets: Object.fromEntries(baskets.map((j) => [j.id, get(f[j.id])])),
  });
  const left = m.paydayLeft(read(soft));
  const days = daysBetween(m.s.date, m.pdEnd()) + 1;
  const carry = m.carry();
  const perDay = Math.max(0, Math.floor(left / days / 1000) * 1000);
  const stepper = (key: string) => ({
    value: f[key],
    onType: (text: string) => setF((x) => ({ ...x, [key]: text })),
    onAdd: (by: number) => setF((x) => ({ ...x, [key]: toInput(Math.max(0, soft(x[key]) + by)) })),
  });
  return (
    <Body foot={<Save label="Looks good" go={(n) => n.payday(read(typed))} />}>
      <H>Salary arrived</H>
      <Amount
        label="How much, in TND"
        placeholder="2000"
        value={f.sal}
        onChangeText={(sal) => setF((x) => ({ ...x, sal }))}
      />
      <Mute style={{ marginTop: 10, marginBottom: 6 }}>Here's a suggestion. Change what you want.</Mute>
      {carry !== 0 && (
        <Row
          title={m.toppedUp ? 'You already have' : 'Left from last month'}
          sub={m.toppedUp ? 'top-ups and baskets included' : 'baskets included'}
          right={(carry > 0 ? '+' : '') + tnd(carry)}
        />
      )}
      <Row title="Automatic" sub="what you added in Plan" right={tnd(m.nextJobs())} />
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
