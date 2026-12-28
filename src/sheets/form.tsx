import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Keyboard, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Say, type Key, type Money, type Move } from '../engine/core';
import { formatTND, parseAmount } from '../engine/money';
import type { Millimes } from '../engine/types';
import { tnd, useStore } from '../state/Store';
import { useUi } from '../ui/Host';
import { Cta, Quiet, Txt, type Option } from '../ui/kit';
import { C } from '../ui/theme';

/** What I typed, as an amount. Empty is 0; the action then asks for one. */
export function typed(t: string | undefined): Millimes {
  const x = (t ?? '').trim();
  if (!x) return 0;
  const m = parseAmount(x);
  if (m !== null) return m;
  if (/^[1-9]\d{0,2},\d{3}$/.test(x))
    throw new Say(
      `Is that ${x.replace(',', '')} or ${formatTND(+x.replace(',', ''))}? Type it without the comma.`,
    );
  if (/^0*([.,]0*)?$/.test(x)) return 0;
  throw new Say('Type an amount, like 13.2');
}
/** The same, while still typing: never complains. */
export const soft = (t: string | undefined) => {
  try {
    return typed(t);
  } catch {
    return 0;
  }
};

/** A phone so short that a tall form fills it, whatever is inside. */
export const useShort = () => useWindowDimensions().height < 700;
/** Typing on a short screen: the keyboard leaves so little room that the amount needs all of it. */
function useTight() {
  const short = useShort();
  const [typing, setTyping] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const subs = [
      Keyboard.addListener('keyboardDidShow', () => setTyping(true)),
      Keyboard.addListener('keyboardDidHide', () => setTyping(false)),
    ];
    return () => subs.forEach((x) => x.remove());
  }, []);
  return short && typing;
}

/** The inside of a sheet: scrolling content, then the preview and the buttons that always stay in reach. */
export function Body({ children, foot }: { children: ReactNode; foot?: ReactNode }) {
  const bottom = useSafeAreaInsets().bottom;
  const low = useTight() ? 0 : bottom; // the keyboard covers it
  return (
    <>
      <ScrollView
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 12 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
      <View style={{ paddingHorizontal: 18, paddingBottom: low + 8 }}>{foot}</View>
    </>
  );
}
export const Hint = ({ children }: { children: string }) => (
  <View style={{ marginTop: 6, paddingLeft: 11, borderLeftWidth: 2, borderColor: C.gr }}>
    <Txt s={14} c="#cfe9dc">
      {children}
    </Txt>
  </View>
);

export type Extra = { label: string; red?: boolean; go: (m: Money) => string };
/** Buttons of a form. `go` runs on a copy of my money: first to preview the result, then for real. */
export function Save({
  label = 'Save',
  go,
  preview,
  still,
  extra = [],
}: {
  label?: string;
  go: (m: Money) => string;
  preview?: string;
  still?: boolean; // keeps the sheet's height while the preview changes, so a ring stays under the finger
  extra?: Extra[];
}) {
  const { act } = useStore();
  const ui = useUi();
  const tight = useTight();
  const room = !useShort() && still;
  const run = async (fn: Extra['go']) => {
    if (await act(fn)) ui.close();
  };
  return (
    <>
      <View style={room && { minHeight: 46 }}>{!!preview && <Hint>{preview}</Hint>}</View>
      <Cta label={label} onPress={() => run(go)} />
      {extra.map((x) => (
        <Quiet key={x.label} label={x.label} red={x.red} onPress={() => run(x.go)} />
      ))}
      {!tight && <Quiet label="Cancel" onPress={ui.close} />}
    </>
  );
}
/** My money as it would be after `go`; null while the form isn't complete. */
export function useTry(m: Money, go: (m: Money) => string, on: unknown): Money | null {
  const held = JSON.stringify(on); // what the form holds
  return useMemo(() => {
    const n = m.copy();
    try {
      go(n);
      return n;
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` only changes when that does
  }, [m, held]);
}
export const change = (l: string, a: Millimes, b: Millimes) => (a === b ? '' : `${l}: ${tnd(a)} → ${tnd(b)}`);
/** "Free this month: 550TND → 540TND"; empty when it stays the same or the form isn't complete. */
export const freeChange = (m: Money, after: Money | null) =>
  after ? change('Free this month', m.free(), after.free()) : '';

type From = { cards?: boolean; nofood?: boolean; to?: boolean };
/** Everywhere money can come from (or go to). */
export function places(m: Money, o: From = {}): Option[] {
  return [
    ...m
      .pool()
      .filter((c) => !(o.nofood && c.type === 'food'))
      .map((c): Option => [
        `c:${c.id}`,
        c.name,
        tnd(m.cFree(c)) + (c.type === 'food' ? ' for food' : ' free'),
      ]),
    ...(o.cards
      ? []
      : [
          ...m.s.jobs
            .filter((j) => (j.kind === 'pot' || (o.nofood && j.kind === 'basket')) && (o.to || j.held > 0))
            .map((j): Option => [
              `p:${j.id}`,
              j.name,
              `${tnd(j.held)} ${j.kind === 'pot' ? 'saved up' : 'in basket'}`,
            ]),
          ...m.s.goals
            .filter((g) => o.to || g.saved > 0)
            .map((g): Option => [`g:${g.id}`, g.name, `${tnd(g.saved)} saved`]),
          ...(m.s.cards.some((c) => c.type === 'save') && (o.to || m.s.loose > 0)
            ? [['l:', 'Savings', `${tnd(m.s.loose)} not in a goal`] as Option]
            : []),
        ]),
  ];
}
export const firstCard = (m: Money) => {
  const c = m.pool()[0];
  return (c ? `c:${c.id}` : '') as Key;
};
/** "30TND from Pluxee, 5TND from Attijari. " when one card isn't enough. */
export const split = (m: Money, mv: Move[]) => {
  const cs = mv.filter((x) => x[0][0] === 'c');
  return cs.length > 1 ? `${cs.map((x) => `${tnd(-x[1])} from ${m.nm(x[0])}`).join(', ')}. ` : '';
};
