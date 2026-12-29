import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { sortOf, sum } from '../engine/core';
import { useMoney, useStore } from '../state/Store';
import { askPermission } from '../system/notifications';
import { dayName, long, monthYear, plural, short } from '../ui/date';
import { useUi } from '../ui/Host';
import { fills } from '../ui/money';
import {
  Add,
  Bar,
  Chip,
  Cta,
  Field,
  H,
  Icon,
  Line,
  Mute,
  Num,
  Quiet,
  Row,
  Tap,
  Txt,
  useFmt,
} from '../ui/kit';
import { C } from '../ui/theme';
import { CardNumbers } from './details';
import { Body } from './form';
import { Gone } from './pay';

/** Where the number of today comes from. */
export function How() {
  const m = useMoney();
  const { T } = useFmt();
  const ui = useUi();
  const held = (k: string) =>
    sum(
      m.s.jobs.filter((j) => sortOf(j) === k),
      (j) => m.held(j),
    );
  const row = (l: string, v: string, c?: string) => (
    <Row key={l} title={<Txt w={c ? 600 : 400}>{l}</Txt>} right={v} rc={c} />
  );
  return (
    <Body foot={<Quiet label="Close" onPress={ui.close} />}>
      <H style={{ marginBottom: 6 }}>Where this number comes from</H>
      {m.pool().map((c) => row(`On ${c.name}`, T(c.bal)))}
      {held('out') > 0 && row('Automatic payments to come', `-${T(held('out'))}`)}
      {held('save') > 0 && row('Going to savings', `-${T(held('save'))}`)}
      {held('pot') > 0 && row('Saved up for bills', `-${T(held('pot'))}`)}
      {m.baskets().map((j) => row(`${j.name} basket`, `-${T(j.held)}`))}
      {row('Free to use', T(m.free()), m.free() < 0 ? C.or : C.gr)}
      <View style={{ height: 14 }} />
      {row(`Split over ${plural(m.days(), 'day')}`, `${T(m.allow())} a day`)}
      {row('Spent today', `-${T(m.spentToday())}`)}
      {row('Left for today', T(m.left()), m.left() ? C.gr : C.or)}
      <Mute style={{ marginTop: 8 }}>
        Rounded down. What you pay from a basket doesn't touch this number.
      </Mute>
    </Body>
  );
}

export function CardView({ arg }: { arg: string }) {
  const m = useMoney();
  const { T } = useFmt();
  const ui = useUi();
  const c = m.card(arg);
  if (!c) return <Gone />;
  const share = m.basketShare(c);
  return (
    <Body
      foot={
        <>
          <Cta
            label="See its payments"
            onPress={() => {
              ui.close();
              router.push({ pathname: '/payments', params: { card: c.id } });
            }}
          />
          <Quiet label="Check the balance" onPress={() => ui.open('check', c.id)} />
          <Quiet label="Close" onPress={ui.close} />
        </>
      }
    >
      <Line style={{ marginBottom: 6 }}>
        <H style={{ flexShrink: 1 }}>{c.name}</H>
        <Add label="Edit" onPress={() => ui.open('cardx', c.id)} />
      </Line>
      <Row
        title={<Txt>{c.type === 'food' ? 'For food' : 'Free to use'}</Txt>}
        right={T(m.cFree(c))}
        rc={m.cFree(c) < 0 ? C.or : C.gr}
      />
      <CardNumbers card={c.id} />
      {m.s.jobs
        .filter((j) => j.kind !== 'basket' && j.from === c.id && m.held(j) > 0)
        .map((j) => (
          <Row
            key={j.id}
            title={j.name}
            sub={j.kind === 'pot' ? 'saved up' : `leaves ${short(m.next(j)!)}`}
            right={T(m.held(j))}
          />
        ))}
      {share > 0 && (
        <Row
          title="Your baskets"
          sub={m.foodLeft() > 0 ? "the part your food card doesn't cover" : 'pay with any card'}
          right={T(share)}
        />
      )}
      <Row title={<Mute>On the card</Mute>} right={T(c.bal)} rc={C.mu} />
    </Body>
  );
}

export function GoalView({ arg }: { arg: string }) {
  const m = useMoney();
  const { T } = useFmt();
  const ui = useUi();
  const g = m.goal(arg);
  if (!g) return <Gone />;
  const auto = m.autoTo(`g:${g.id}`);
  return (
    <Body
      foot={
        <>
          <Cta label="Add money" onPress={() => ui.open('move', { to: `g:${g.id}` })} />
          {g.saved > 0 && (
            <Quiet label="Take money out" onPress={() => ui.open('move', { from: `g:${g.id}` })} />
          )}
          <Quiet label="Close" onPress={ui.close} />
        </>
      }
    >
      <Line style={{ marginBottom: 10 }}>
        <H style={{ flexShrink: 1 }}>{g.name}</H>
        <Add label="Edit" onPress={() => ui.open('goal', g.id)} />
      </Line>
      <Num v={g.saved} s={44} />
      <Bar p={g.saved / g.target} style={{ marginTop: 10, marginBottom: 8 }} />
      <Mute>
        of {T(g.target)}.
        {g.saved >= g.target
          ? ' Goal reached.'
          : auto
            ? ` ${fills(m, auto, T)}.`
            : !g.by
              ? ''
              : m.late(g)
                ? ` It was planned for ${monthYear(g.by)}. Tap Edit to pick a new date.`
                : ` Save ${T(m.per(g))} a month to be ready in ${monthYear(g.by)}.`}
      </Mute>
    </Body>
  );
}

export function TxView({ arg }: { arg: string }) {
  const m = useMoney();
  const { act } = useStore();
  const ui = useUi();
  const t = m.s.tx.find((x) => x.id === arg);
  if (!t) return <Gone />;
  return (
    <Body
      foot={
        <>
          <Quiet
            red
            label="Delete it"
            onPress={async () => {
              if (await act((n) => n.delTx(t.id))) ui.close();
            }}
          />
          <Quiet label="Close" onPress={ui.close} />
        </>
      }
    >
      <H style={{ marginBottom: 6 }}>{t.w}</H>
      <Num v={t.a} s={44} />
      {!!(t.sub || t.note) && (
        <Txt style={{ marginTop: 8 }}>{[t.sub, t.note].filter(Boolean).join(', ')}</Txt>
      )}
      <Mute style={{ marginTop: 8 }}>
        {dayName(t.d)} {long(t.d)}. Deleting it puts the money back where it was.
      </Mute>
    </Body>
  );
}

export function Cats() {
  const m = useMoney();
  const { act } = useStore();
  const ui = useUi();
  const [cat, setCat] = useState('');
  return (
    <Body
      foot={
        <>
          <Cta
            label="Add"
            onPress={async () => {
              if (await act((n) => n.addCat(cat))) setCat('');
            }}
          />
          <Quiet label="Close" onPress={ui.close} />
        </>
      }
    >
      <H>What I spend on</H>
      <Mute style={{ marginTop: 6, marginBottom: 12 }}>
        Tap one to remove it. Old payments keep their name.
      </Mute>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
        {m.s.cats.map((c) => (
          <Chip key={c} label={`${c}  ✕`} onPress={() => act((n) => n.delCat(c))} />
        ))}
      </View>
      <Field label="Add your own" placeholder="Gym, gifts…" value={cat} onChangeText={setCat} />
    </Body>
  );
}

/** The same as holding and dragging, with buttons. */
export function Order({ arg }: { arg: { id: string; items: { key: string; name: string }[] } }) {
  const { act } = useStore();
  const ui = useUi();
  const [xs, setXs] = useState(arg.items);
  const move = (i: number, by: number) =>
    setXs((o) => {
      const n = [...o];
      const [x] = n.splice(i, 1);
      n.splice(i + by, 0, x);
      return n;
    });
  const save = () =>
    act((n) =>
      n.order(
        arg.id,
        xs.map((x) => x.key),
      ),
    );
  const b = (i: number, by: number, l: string, off: boolean) => (
    <Tap
      disabled={off}
      onPress={() => move(i, by)}
      accessibilityLabel={`${l}: ${xs[i].name}`}
      style={{
        width: 40,
        height: 40,
        borderRadius: 40,
        backgroundColor: C.s3,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: off ? 0.3 : 1,
      }}
    >
      <View style={{ transform: [{ rotate: by < 0 ? '90deg' : '-90deg' }] }}>
        <Icon name="back" />
      </View>
    </Tap>
  );
  return (
    <Body
      foot={
        <>
          <Cta
            label="Done"
            onPress={async () => {
              if (await save()) ui.close();
            }}
          />
          <Quiet label="Cancel" onPress={ui.close} />
        </>
      }
    >
      <H>Order of this screen</H>
      <Mute style={{ marginTop: 6, marginBottom: 6 }}>
        You can also hold a section on the screen and drag it.
      </Mute>
      {xs.map((x, i) => (
        <Row
          key={x.key}
          title={x.name}
          right={
            <Line style={{ gap: 8 }}>
              {b(i, -1, 'Move up', i === 0)}
              {b(i, 1, 'Move down', i === xs.length - 1)}
            </Line>
          }
        />
      ))}
    </Body>
  );
}

type Tables = Parameters<ReturnType<typeof useStore>['restore']>[0];
export function Restore({ arg }: { arg: Tables }) {
  const { restore, settings, setSetting, refresh, say, m } = useStore();
  const ui = useUi();
  const cards = arg.items?.filter((r) => r.kind === 'cards').length || arg.accounts?.length || 0;
  const entries = arg.items?.filter((r) => r.kind === 'tx').length || arg.transactions?.length || 0;
  const go = async () => {
    try {
      await restore(arg);
    } catch {
      return say('This copy looks damaged, so nothing was changed.');
    }
    const saved = Object.fromEntries((arg.settings ?? []).map((r) => [r.key, r.value]));
    const notes = ['Your copy is back.'];
    // a new install has no notification permission yet: ask, or show the reminders as off
    if (saved.remind_daily === '1' || saved.remind_bills === '1') {
      if (await askPermission()) await refresh();
      else {
        await setSetting('remind_daily', '0');
        await setSetting('remind_bills', '0');
        notes.push('Reminders are off because this phone doesn’t allow them.');
      }
    }
    if (saved.backup_dir && !settings.backup_dir) notes.push('Choose a folder again for the weekly copy.');
    ui.close();
    say(notes.join(' '));
    router.replace('/');
  };
  return (
    <Body
      foot={
        <>
          <Cta label="Yes, replace it" onPress={go} />
          <Quiet label="Cancel" onPress={ui.close} />
        </>
      }
    >
      <H>Bring back this copy?</H>
      <Mute style={{ marginTop: 8 }}>
        It has {plural(cards, 'card')} and {plural(entries, 'entry', 'entries')}.
        {m && (m.s.cards.length || m.s.tx.length) ? ' Everything on this phone now is replaced by it.' : ''}
      </Mute>
    </Body>
  );
}
