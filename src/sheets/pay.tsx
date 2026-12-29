import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Say, type Key, type Money, type PayForm } from '../engine/core';
import { parseBalance, toInput } from '../engine/money';
import { addDays } from '../engine/period';
import { tnd, useMoney, useStore } from '../state/Store';
import { short } from '../ui/date';
import { useUi } from '../ui/Host';
import { Amount, Chip, Chips, Field, H, Label, Mute, Quiet, Seg, type Option } from '../ui/kit';
import { C } from '../ui/theme';
import { Body, firstCard, freeChange, places, Save, soft, split, typed, useTry } from './form';

type Kind = 'pay' | 'in' | 'move' | 'what';
/** Paid, received, moved or only asking: the amount stays when I switch. */
export const Kinds = ({ value, amt }: { value: Kind; amt: string }) => {
  const ui = useUi();
  return (
    <Seg
      bg={C.bg}
      value={value}
      options={[
        ['pay', 'I paid'],
        ['in', 'I received'],
        ['move', 'Move'],
        ['what', 'What if?'],
      ]}
      onChange={(k) => k !== value && ui.open(k as Kind, { amt })}
    />
  );
};

const whats = (m: Money, now?: string): Option[] => {
  const bs = m.baskets();
  const xs: Option[] = [
    ...bs.map((j): Option => [`b:${j.id}`, j.name, m.asleep(j) ? 'asleep' : `${tnd(j.held)} left`]),
    ...m.s.cats
      .filter((c) => !bs.some((j) => j.name.toLowerCase() === c.toLowerCase()))
      .map((c): Option => [c, c]),
  ];
  return now && !xs.some((x) => x[0] === now) ? [...xs, [now, now]] : xs; // an old name stays pickable on its own payment
};

export function Pay({ arg }: { arg?: { id?: string; amt?: string } }) {
  const m = useMoney();
  const { act } = useStore();
  const ui = useUi();
  const today = m.s.date;
  const t = arg?.id ? m.s.tx.find((x) => x.id === arg.id) : undefined;
  const [f, setF] = useState(() =>
    t
      ? { amt: toInput(t.a), what: t.bk && m.job(t.bk) ? `b:${t.bk}` : t.w, from: t.src, d: t.d }
      : { amt: arg?.amt ?? '', what: whats(m)[0]?.[0] ?? 'Other', from: firstCard(m), d: today },
  );
  const [more, setMore] = useState(false);
  const set = (x: Partial<typeof f>) => setF((o) => ({ ...o, ...x }));
  const basket = f.what.startsWith('b:');
  const j = basket ? m.job(f.what.slice(2)) : undefined;
  const usual = useMemo(() => (t ? [] : m.usual()), [m, t]); // reads every entry: not on each key I type
  const form = (): PayForm => ({ id: t?.id, amt: typed(f.amt), what: f.what, from: f.from, d: f.d });
  const go = (n: Money) => n.pay(form(), tnd);
  const n = useTry(m, go, f);
  const a = soft(f.amt);
  const tell = () => {
    if (!n || !a) return '';
    if (m.old(f)) {
      const c = m.card(f.from.slice(2))!;
      return `Only saved in your history. You typed what was on ${c.name} after that day, so it stays at ${tnd(n.cBal(n.card(c.id)!))}.${j && n.job(j.id)!.held !== j.held ? ` ${j.name}: ${tnd(j.held)} → ${tnd(n.job(j.id)!.held)}.` : ''}`;
    }
    if (t) return '';
    const moves = m.payMv({ amt: a, what: f.what, from: f.from, d: f.d });
    const cards = split(m, moves); // empty unless two cards pay
    const free = freeChange(m, n);
    if (j) {
      const fromBasket = -(moves.find(([k]) => k[0] === 'p')?.[1] ?? 0);
      const rest =
        a > fromBasket
          ? `The other ${tnd(a - fromBasket)} comes from your free money.`
          : `Your ${tnd(m.left())} for today stays the same.`;
      return `${cards}${j.name}: ${tnd(j.held)} → ${tnd(n.job(j.id)!.held)}. ${rest}`;
    }
    if (f.from[0] === 'c') {
      const changesToday = f.d === today && m.left() !== n.left();
      const daily = changesToday ? `Today: ${tnd(m.left())} → ${tnd(n.left())}. ` : '';
      return cards + daily + free;
    }
    const rest = free
      ? `The other ${tnd(m.free() - n.free())} comes from your free money.`
      : 'Your free money stays the same.';
    return `${m.nm(f.from)}: ${tnd(m.avail(f.from))} → ${tnd(n.avail(f.from))}. ${rest}`;
  };
  const days = [...new Set([...Array.from({ length: more ? 21 : 3 }, (_, i) => addDays(today, -i)), f.d])];
  return (
    <Body
      foot={
        <Save
          go={go}
          preview={tell()}
          extra={t ? [{ label: 'Delete it', red: true, go: (x) => x.delTx(t.id) }] : []}
        />
      }
    >
      {t ? <H>Change this payment</H> : <Kinds value="pay" amt={f.amt} />}
      {usual.length > 0 && (
        <>
          <Label>Pay again, saved in one tap</Label>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={{ marginHorizontal: -18 }}
            contentContainerStyle={{ gap: 7, paddingHorizontal: 18 }}
          >
            {usual.map((x) => (
              <Chip
                key={x.id}
                label={x.w}
                sub={`${tnd(x.a)}, ${m.nm(x.src)}`}
                onPress={async () => {
                  if (await act((c) => c.again(x.id, tnd), { undo: true })) ui.close();
                }}
              />
            ))}
          </ScrollView>
        </>
      )}
      <Amount value={f.amt} onChangeText={(amt) => set({ amt })} />
      <Label>What for</Label>
      <Chips
        value={f.what}
        options={whats(m, t && !t.bk ? t.w : undefined)}
        onChange={(what) =>
          set({ what, ...(what.startsWith('b:') && f.from[0] !== 'c' && { from: firstCard(m) }) })
        }
      />
      <Label>{basket ? 'Pay with' : 'Paid from'}</Label>
      {m.pool().length ? (
        <Chips
          value={f.from}
          options={places(m, { cards: basket })}
          onChange={(from) => set({ from: from as Key })}
        />
      ) : (
        <Mute>Add a card first, in Settings.</Mute>
      )}
      <Label>When</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
        {days.map((d) => (
          <Chip
            key={d}
            on={d === f.d}
            label={d === today ? 'Today' : d === addDays(today, -1) ? 'Yesterday' : short(d)}
            onPress={() => set({ d })}
          />
        ))}
        {!more && <Chip label="Earlier" onPress={() => setMore(true)} />}
      </View>
    </Body>
  );
}

export function Receive({ arg }: { arg?: { amt?: string } }) {
  const m = useMoney();
  const ui = useUi();
  const [f, setF] = useState({ amt: arg?.amt ?? '', what: 'Extra money', from: firstCard(m) });
  const set = (x: Partial<typeof f>) => setF((o) => ({ ...o, ...x }));
  const go = (n: Money) => n.receive({ amt: typed(f.amt), what: f.what, from: f.from }, tnd);
  const n = useTry(m, go, f);
  const pick = (what: string) => {
    if (what === 'Salary') return ui.open('payday');
    set({ what, ...(what.startsWith('d:') && { amt: toInput(m.debt(what.slice(2))!.left) }) });
  };
  return (
    <Body foot={<Save go={go} preview={freeChange(m, n)} />}>
      <Kinds value="in" amt={f.amt} />
      <Label>What is it</Label>
      <Chips
        value={f.what}
        onChange={pick}
        options={[
          ['Extra money', 'Extra money'],
          ['Salary', 'Salary'],
          ...m.s.debts
            .filter((d) => d.dir === 'owed' && d.left > 0)
            .map((d): Option => [`d:${d.id}`, `${d.name} paid me back`]),
        ]}
      />
      <Amount value={f.amt} onChangeText={(amt) => set({ amt })} />
      <Label>Into</Label>
      {m.pool().length ? (
        <Chips
          value={f.from}
          options={places(m, { cards: true })}
          onChange={(from) => set({ from: from as Key })}
        />
      ) : (
        <Mute>Add a card first, in Settings.</Mute>
      )}
    </Body>
  );
}

export function Transfer({ arg }: { arg?: { amt?: string; from?: Key; to?: Key } }) {
  const m = useMoney();
  const card = firstCard(m);
  const [f, setF] = useState({
    amt: arg?.amt ?? '',
    from: arg?.from ?? card,
    to: (arg?.to ?? (arg?.from ? card : '')) as Key | '',
  });
  const set = (x: Partial<typeof f>) => setF((o) => ({ ...o, ...x }));
  const go = (n: Money) => n.transfer({ amt: typed(f.amt), from: f.from, to: f.to }, tnd);
  const n = useTry(m, go, f);
  return (
    <Body
      foot={
        <Save
          label="Move money"
          go={go}
          preview={n ? freeChange(m, n) || 'Your free money stays the same.' : ''}
        />
      }
    >
      <Kinds value="move" amt={f.amt} />
      <Amount value={f.amt} onChangeText={(amt) => set({ amt })} />
      <Label>From</Label>
      <Chips
        value={f.from}
        options={places(m, { nofood: true })}
        onChange={(from) => set({ from: from as Key, ...(from === f.to && { to: '' }) })}
      />
      <Label>To</Label>
      <Chips
        value={f.to}
        options={places(m, { nofood: true, to: true }).filter((x) => x[0] !== f.from)}
        onChange={(to) => set({ to: to as Key })}
      />
    </Body>
  );
}

export function Settle({ arg }: { arg: string }) {
  const m = useMoney();
  const d = m.debt(arg);
  const [f, setF] = useState({ amt: toInput(d?.left), from: firstCard(m) });
  const set = (x: Partial<typeof f>) => setF((o) => ({ ...o, ...x }));
  const go = (n: Money) => n.settle({ id: arg, amt: typed(f.amt), from: f.from }, tnd);
  const n = useTry(m, go, f);
  const owe = d?.dir === 'owe';
  if (!d) return <Gone />;
  return (
    <Body
      foot={
        <Save
          go={go}
          preview={n ? freeChange(m, n) || 'Your free money stays the same.' : ''}
          extra={[{ label: 'Remove this debt', red: true, go: (x) => x.delDebt(d.id) }]}
        />
      }
    >
      <H>{owe ? `Pay back ${d.name}` : `${d.name} paid me back`}</H>
      <Amount value={f.amt} onChangeText={(amt) => set({ amt })} />
      <Label>{owe ? 'Paid from' : 'Into'}</Label>
      <Chips
        value={f.from}
        options={places(m, { cards: !owe })}
        onChange={(from) => set({ from: from as Key })}
      />
    </Body>
  );
}

export function NewDebt({ arg }: { arg?: 'owe' | 'owed' }) {
  const m = useMoney();
  const [f, setF] = useState({ dir: arg ?? 'owe', name: '', amt: '', from: 'no' });
  const set = (x: Partial<typeof f>) => setF((o) => ({ ...o, ...x }));
  const go = (n: Money) =>
    n.addDebt(
      { dir: f.dir, name: f.name, amt: typed(f.amt), from: f.from === 'no' ? '' : (f.from as Key) },
      tnd,
    );
  const n = useTry(m, go, { ...f, name: f.name || 'x' });
  const tell = () => {
    if (!soft(f.amt)) return '';
    if (f.from === 'no') return 'Your free money stays the same until it is paid back.';
    return freeChange(m, n);
  };
  return (
    <Body foot={<Save go={go} preview={tell()} />}>
      <H>New debt</H>
      <Label>Which way</Label>
      <Chips
        value={f.dir}
        options={[
          ['owe', 'I owe someone'],
          ['owed', 'Someone owes me'],
        ]}
        onChange={(dir) => set({ dir: dir as 'owe' })}
      />
      <Field label="Who" placeholder="Name" value={f.name} onChangeText={(name) => set({ name })} />
      <Field
        label="Amount in TND"
        placeholder="100"
        keyboardType="decimal-pad"
        value={f.amt}
        onChangeText={(amt) => set({ amt })}
      />
      <Label>{f.dir === 'owe' ? 'Did the money go on a card?' : 'Did it leave a card?'}</Label>
      <Chips
        value={f.from}
        options={[['no', 'No', 'just remember it'], ...places(m, { cards: true })]}
        onChange={(from) => set({ from })}
      />
    </Body>
  );
}

/** Compare the app with the bank. Only changed amounts do something. */
export function Check({ arg }: { arg?: string }) {
  const m = useMoney();
  const ui = useUi();
  const cs = m.pool().filter((c) => !arg || c.id === arg);
  const [f, setF] = useState<Record<string, string>>(() =>
    Object.fromEntries(cs.map((c) => [c.id, String(c.bal / 1000)])),
  );
  const read = (c: { id: string; bal: number }) => (f[c.id]?.trim() ? parseBalance(f[c.id]) : c.bal);
  const diffs = cs.map((c) => ({ c, d: (read(c) ?? c.bal) - c.bal })).filter((x) => x.d);
  const why = (id: string, d: number) => {
    const e = m.tookEarly(id, d);
    if (e)
      return `missing. That's ${e.j.to ? `what goes t${e.j.name.slice(1)}` : e.j.name}, so it won't leave again on ${short(e.on)}.`;
    if (m.isSalary(id, d)) return "more than expected. If it's your salary, it won't be added twice.";
    return d < 0 ? 'missing, saved as Forgotten.' : 'more than expected, saved as Found.';
  };
  const go = (n: Money) =>
    n.check(
      cs.map((c) => {
        const bal = read(c);
        if (bal === null) {
          typed(f[c.id]);
          throw new Say('Type an amount, like 13.2');
        }
        return { id: c.id, bal };
      }),
    );
  if (!cs.length)
    return (
      <Body foot={<Quiet label="Close" onPress={ui.close} />}>
        <H>Does this match your bank?</H>
        <Mute style={{ marginTop: 6 }}>Add a card first, in Settings.</Mute>
      </Body>
    );
  return (
    <Body
      foot={
        <Save
          label={diffs.length ? 'Fix it' : 'Everything matches'}
          go={go}
          preview={diffs.map(({ c, d }) => `${c.name}: ${tnd(Math.abs(d))} ${why(c.id, d)}`).join('\n')}
        />
      }
    >
      <H>Does this match your bank?</H>
      <Mute style={{ marginTop: 6 }}>Open your bank app and compare. Change what's different.</Mute>
      {cs.map((c) => (
        <Field
          key={c.id}
          label={`Total on ${c.name}, in TND`}
          keyboardType="numeric"
          value={f[c.id]}
          onChangeText={(x) => setF((o) => ({ ...o, [c.id]: x }))}
        />
      ))}
    </Body>
  );
}
export const Gone = () => {
  const ui = useUi();
  return (
    <Body foot={<Quiet label="Close" onPress={ui.close} />}>
      <Mute>This is gone already.</Mute>
    </Body>
  );
};
