import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { since, type Goal } from '../../src/engine/core';
import { useMoney } from '../../src/state/Store';
import { monthYear } from '../../src/ui/date';
import { useUi } from '../../src/ui/Host';
import { Cta, H, Icon, Mute, Num, Panel, Ring, Row, Tap, Txt, useFmt, type IconName } from '../../src/ui/kit';
import { fills } from '../../src/ui/money';
import { ms } from '../../src/ui/motion';
import { Screen } from '../../src/ui/Screen';
import { C, GOALS } from '../../src/ui/theme';

const Act = ({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) => (
  <Tap onPress={onPress} style={{ alignItems: 'center', gap: 8, minWidth: 72 }}>
    <View
      style={{
        width: 56,
        height: 56,
        borderRadius: 56,
        backgroundColor: C.s2,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={icon} size={21} />
    </View>
    <Txt w={600} s={13.5}>
      {label}
    </Txt>
  </Tap>
);

const landed = new Set<string>();
/** What moved into a goal by itself today and I haven't seen arrive: it lands in front of me, once. */
function useLanding(g: Goal) {
  const m = useMoney();
  const here = useIsFocused();
  const t = since(m.s.tx, m.s.date).find((x) => x.auto && x.mv.some(([k]) => k === `g:${g.id}`));
  const id = t?.id;
  const [seen, setSeen] = useState(() => (id && landed.has(id) ? id : undefined));
  useEffect(() => {
    if (!here || !id || seen === id) return;
    const wait = setTimeout(() => {
      landed.add(id);
      setSeen(id);
    }, ms(1100));
    return () => clearTimeout(wait);
  }, [here, id, seen]);
  return t && seen !== id ? Math.min(t.a, g.saved) : 0;
}

function GoalPanel({ g, c }: { g: Goal; c: string }) {
  const m = useMoney();
  const { T } = useFmt();
  const ui = useUi();
  const auto = m.autoTo(`g:${g.id}`);
  const coming = useLanding(g);
  const saved = g.saved - coming;
  const next = coming ? g.saved : auto ? g.saved + m.once(auto) : 0;
  return (
    <Tap
      onPress={() => ui.open('goalv', g.id)}
      style={{
        backgroundColor: C.s1,
        borderRadius: 30,
        padding: 18,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
      }}
    >
      <Ring p={saved / g.target} next={next / g.target} size={84} c={c}>
        <Txt w={600} s={18} maxFontSizeMultiplier={1.1}>
          {Math.floor(Math.min(1, saved / g.target) * 100)}%
        </Txt>
      </Ring>
      <View style={{ flex: 1 }}>
        <H>{g.name}</H>
        <Txt w={600} s={16} style={{ marginTop: 2, marginBottom: 5 }}>
          {T(saved)} <Mute w={500}>of {T(g.target)}</Mute>
        </Txt>
        <Mute>
          {g.saved >= g.target
            ? 'Goal reached'
            : auto
              ? fills(m, auto, T)
              : g.by && !m.late(g)
                ? `${T(m.per(g))} a month until ${monthYear(g.by)}`
                : `${T(g.target - g.saved)} to go${g.by ? `, planned for ${monthYear(g.by)}` : ''}`}
        </Mute>
      </View>
    </Tap>
  );
}

export default function Savings() {
  const m = useMoney();
  const { T } = useFmt();
  const ui = useUi();
  const goals = m.s.goals;
  if (!m.s.cards.some((c) => c.type === 'save'))
    return (
      <Screen
        top={
          <Txt w={600} s={31} accessibilityRole="header" style={{ letterSpacing: -1.1 }}>
            Savings
          </Txt>
        }
      >
        <Panel>
          <Txt w={600}>No savings card yet</Txt>
          <Mute style={{ marginTop: 4 }}>Add one to start saving for your goals.</Mute>
          <Cta label="Add a savings card" onPress={() => ui.open('cardx', 'save')} />
        </Panel>
      </Screen>
    );
  const parts = [
    ...goals.map((g, i) => ({ v: g.saved, c: GOALS[i % GOALS.length] })),
    { v: m.s.loose, c: C.grey },
  ].filter((x) => x.v > 0);
  const first = goals[0];
  const auto = m.autoTo('l:');
  return (
    <Screen
      top={
        <View style={{ alignItems: 'center', paddingTop: 26, paddingBottom: 6 }}>
          <Mute>In savings</Mute>
          <View style={{ marginTop: 4, marginBottom: 18 }}>
            <Num v={m.sav()} s={Math.min(60, 540 / T(m.sav()).length)} />
          </View>
          {parts.length > 0 && (
            <View
              style={{ flexDirection: 'row', gap: 3, height: 14, alignSelf: 'stretch' }}
              importantForAccessibility="no-hide-descendants"
            >
              {parts.map((x, i) => (
                <View
                  key={i}
                  style={{ flexGrow: x.v, flexBasis: 0, minWidth: 6, backgroundColor: x.c, borderRadius: 8 }}
                />
              ))}
            </View>
          )}
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 22 }}>
            <Act
              icon="plus"
              label="Add"
              onPress={() => ui.open('move', { to: first ? `g:${first.id}` : 'l:' })}
            />
            {m.sav() > 0 && (
              <Act
                icon="outw"
                label="Take out"
                onPress={() =>
                  ui.open('move', {
                    from:
                      goals.find((g) => g.saved > 0) && m.s.loose <= 0
                        ? `g:${goals.find((g) => g.saved > 0)!.id}`
                        : m.s.loose > 0
                          ? 'l:'
                          : undefined,
                  })
                }
              />
            )}
            <Act icon="sav" label="New goal" onPress={() => ui.open('goal')} />
          </View>
        </View>
      }
      sections={{
        id: 'sav',
        items: [
          ...goals.map((g, i) => ({
            key: `goal${g.id}`,
            name: g.name,
            node: <GoalPanel g={g} c={GOALS[i % GOALS.length]} />,
          })),
          m.s.loose > 0 && {
            key: 'loose',
            name: 'Not in a goal',
            node: (
              <Panel style={{ paddingVertical: 10 }}>
                <Row
                  title="Not in a goal"
                  sub={auto ? fills(m, auto, T) : goals.length ? 'Tap to give it one' : 'Money you saved'}
                  right={T(m.s.loose)}
                  onPress={() =>
                    first ? ui.open('move', { from: 'l:', to: `g:${first.id}` }) : ui.open('goal')
                  }
                />
              </Panel>
            ),
          },
        ],
      }}
    />
  );
}
