import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Tx } from '../src/engine/core';
import { addDays } from '../src/engine/period';
import { useMoney } from '../src/state/Store';
import { Chip, H, Line, Mute, Panel, Round, Txt } from '../src/ui/kit';
import { TxRow, when } from '../src/ui/money';
import { TopFade } from '../src/ui/Screen';
import { C } from '../src/ui/theme';

export default function Payments() {
  const p = useLocalSearchParams<{ cat?: string; card?: string }>();
  const m = useMoney();
  const at = useSafeAreaInsets();
  const [card, setCard] = useState(p.card ?? '');
  const [cat, setCat] = useState(p.cat ?? '');
  const days = useMemo(() => {
    const out: { d: string; xs: Tx[] }[] = [];
    for (const t of m.s.tx) {
      // one that was already in the balance I typed didn't move the card, but still belongs to it
      const on = !card || t.src === `c:${card}` || t.mv.some((x) => x[0] === `c:${card}`);
      if (!on || (cat && t.w !== cat)) continue;
      if (out[out.length - 1]?.d === t.d) out[out.length - 1].xs.push(t);
      else out.push({ d: t.d, xs: [t] });
    }
    return out;
  }, [m, card, cat]);
  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={days}
        keyExtractor={(x) => x.d}
        initialNumToRender={5}
        windowSize={7}
        style={{ flex: 1, backgroundColor: C.bg }}
        contentContainerStyle={{
          paddingTop: at.top + 18,
          paddingHorizontal: 8,
          paddingBottom: at.bottom + 24,
        }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={{ marginHorizontal: 12, marginBottom: 18 }}>
            <Line style={{ justifyContent: 'flex-start' }}>
              <Round icon="back" label="Back" onPress={() => router.back()} />
              <Txt w={600} s={31} accessibilityRole="header" style={{ letterSpacing: -1.1, flexShrink: 1 }}>
                All payments
              </Txt>
            </Line>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 20 }}>
              {[['', 'All'], ...m.pool().map((c) => [c.id, c.name])].map(([v, l]) => (
                <Chip key={v} on={card === v} label={l} onPress={() => setCard(v)} />
              ))}
              {!!cat && <Chip on label={`${cat}  ✕`} onPress={() => setCat('')} />}
            </View>
          </View>
        }
        ListEmptyComponent={<Mute style={{ marginHorizontal: 12 }}>Nothing here.</Mute>}
        renderItem={({ item }) => (
          <Panel style={{ marginBottom: 8, paddingVertical: 16 }}>
            <H s={16.5}>
              {when(item.d, m.s.date, addDays(m.s.date, -1))}
              {item.d.slice(0, 4) !== m.s.date.slice(0, 4) ? ` ${item.d.slice(0, 4)}` : ''}
            </H>
            {item.xs.map((t) => (
              <TxRow key={t.id} t={t} />
            ))}
          </Panel>
        )}
      />
      <TopFade />
    </View>
  );
}
