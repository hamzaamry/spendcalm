import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Deleted } from '../../src/db/money';
import { listTx } from '../../src/db/repo';
import { formatTND } from '../../src/engine/money';
import { addDays, periodFor } from '../../src/engine/period';
import type { Tx } from '../../src/engine/plan';
import { useFinance } from '../../src/state/FinanceProvider';
import { Field, Header, T } from '../../src/ui/Form';
import { GlassCard } from '../../src/ui/GlassCard';
import { OncePressable } from '../../src/ui/Once';
import { Pill } from '../../src/ui/Pill';
import { Screen } from '../../src/ui/Screen';
import { theme } from '../../src/ui/theme';
import { TxRow } from '../../src/ui/TxRow';
import { fmtDate } from '../../src/ui/date';

const dayLabel = (d: string, today: string) =>
  d === today ? 'Today' : d === addDays(today, -1) ? 'Yesterday' : fmtDate(d, { weekday: 'long', day: 'numeric', month: 'short' });

export default function Activity() {
  const f = useFinance();
  const db = useSQLiteContext();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<string>('all'); // 'all' | 'auto' | 'income' | accountId
  const [older, setOlder] = useState<Tx[]>([]);
  const [olderFrom, setOlderFrom] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ tx: Tx; gone: Deleted } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const loadPrevious = async () => {
    const end = addDays(olderFrom ?? f.period.start, -1);
    const prev = periodFor(end, Number(f.data.settings.salary_day) || 25);
    setOlder([...older, ...(await listTx(db, { from: prev.start, to: end }))]);
    setOlderFrom(prev.start);
  };

  const remove = async (t: Tx) => {
    const gone = await f.actions.deleteTx(t.id);
    setOlder((o) => o.filter((x) => x.id !== t.id));
    setUndo({ tx: t, gone });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setUndo(null), 5000);
  };
  const restore = async () => {
    if (!undo) return;
    await f.actions.undoDelete(undo.gone);
    if (undo.tx.date < f.period.start) setOlder((o) => [...o, undo.tx]);
    setUndo(null);
  };

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const cat = (t: Tx) => f.data.categories.find((c) => c.id === t.categoryId)?.name ?? '';
    const rows = [...f.data.txs, ...older].filter((t) => {
      if (filter === 'auto' && t.source !== 'auto') return false;
      if (filter === 'income' && t.type !== 'income') return false;
      if (!['all', 'auto', 'income'].includes(filter) && t.accountId !== filter && t.toAccountId !== filter) return false;
      if (!needle) return true;
      return [cat(t), t.note ?? '', formatTND(t.amount), String(t.amount / 1000)].some((s) => s.toLowerCase().includes(needle));
    });
    const byDate = new Map<string, Tx[]>();
    for (const t of rows.sort((a, b) => b.date.localeCompare(a.date))) byDate.set(t.date, [...(byDate.get(t.date) ?? []), t]);
    const spending = new Set(f.data.categories.filter((c) => c.spending).map((c) => c.id));
    return [...byDate.entries()].map(([date, txs]) => ({
      date, txs, total: txs.filter((t) => t.type === 'expense' && spending.has(t.categoryId ?? '')).reduce((s, t) => s + t.amount, 0),
    }));
  }, [f.data.txs, f.data.categories, older, q, filter]);

  return (
    <View style={{ flex: 1 }}>
      <Screen scroll>
        <Header title="Activity" />
        <Field label="Search" value={q} onChangeText={setQ} placeholder="Category, note or amount" />
        <View style={[T.wrap, { marginTop: 10, marginBottom: 4 }]}>
          <Pill label="All" active={filter === 'all'} onPress={() => setFilter('all')} />
          {f.accounts.map((a) => <Pill key={a.id} label={a.name} active={filter === a.id} onPress={() => setFilter(a.id)} />)}
          <Pill label="Auto" active={filter === 'auto'} onPress={() => setFilter('auto')} />
          <Pill label="Income" active={filter === 'income'} onPress={() => setFilter('income')} />
        </View>
        {groups.length === 0 && <Text style={[T.muted, { marginTop: 20, textAlign: 'center' }]}>Nothing here yet.</Text>}
        {groups.map((g) => (
          <View key={g.date}>
            <View style={[T.row, { justifyContent: 'space-between', marginTop: 12, marginBottom: 6 }]}>
              <Text style={[T.muted, { fontFamily: theme.font.semibold }]}>{dayLabel(g.date, f.today)}</Text>
              {g.total > 0 && <Text style={[T.muted, { fontVariant: ['tabular-nums'] }]}>−{formatTND(g.total)}</Text>}
            </View>
            <GlassCard style={{ paddingVertical: 4 }}>
              {g.txs.map((t) => (
                <TxRow key={t.id} tx={t} onLongPress={() => remove(t)}
                  onPress={t.date >= f.period.start ? () => router.push({ pathname: '/add', params: { txId: t.id } }) : undefined} />
              ))}
            </GlassCard>
          </View>
        ))}
        <OncePressable onPress={loadPrevious} style={{ alignItems: 'center', padding: 16 }}>
          <Text style={T.muted}>Load previous month</Text>
        </OncePressable>
        <Text style={[T.muted, { textAlign: 'center', marginBottom: 20, fontSize: 11 }]}>Tap to edit · long-press to delete</Text>
      </Screen>
      {undo && (
        <View style={{ position: 'absolute', left: 14, right: 14, bottom: 14, backgroundColor: '#2A2250', borderRadius: 16, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={T.body}>Deleted {formatTND(undo.tx.amount)}</Text>
          <Pressable onPress={restore} hitSlop={10}><Text style={[T.body, { color: theme.colors.orange, fontFamily: theme.font.bold }]}>Undo</Text></Pressable>
        </View>
      )}
    </View>
  );
}
