import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays } from '../src/engine/period';
import { formatTND, parseAmount } from '../src/engine/money';
import type { Tx } from '../src/engine/plan';
import { useFinance } from '../src/state/FinanceProvider';
import { CatIcon } from '../src/ui/CatIcon';
import { Choice, Field, T } from '../src/ui/Form';
import { GradientButton } from '../src/ui/GradientButton';
import { Numpad } from '../src/ui/Numpad';
import { PlaceExtra } from '../src/features/goals/PlaceExtra';
import { Pill } from '../src/ui/Pill';
import { theme } from '../src/ui/theme';

type Kind = Tx['type'];
const EXTRA = '__extra';
const toText = (m: number) => String(m / 1000);

export default function Add() {
  const f = useFinance();
  const insets = useSafeAreaInsets();
  const p = useLocalSearchParams<{ type?: Kind; txId?: string; sourceId?: string; amount?: string; date?: string }>();
  const editing = p.txId ? f.data.txs.find((t) => t.id === p.txId) : undefined;
  const everyday = f.accounts.filter((a) => a.type === 'everyday');
  const source = f.data.incomes.find((s) => s.id === (editing?.incomeId ?? p.sourceId));

  const [kind, setKind] = useState<Kind>(editing?.type ?? p.type ?? 'expense');
  const [amount, setAmount] = useState(editing ? toText(editing.amount) : p.amount ? toText(Number(p.amount)) : '');
  const [accountId, setAccountId] = useState(editing?.accountId ?? source?.accountId ?? everyday[0]?.id ?? '');
  const [toAccountId, setToAccountId] = useState(editing?.toAccountId ?? f.accounts.find((a) => a.id !== accountId)?.id ?? '');
  const [categoryId, setCategoryId] = useState<string | undefined>(editing?.type === 'expense' ? editing.categoryId : undefined);
  const [incomePick, setIncomePick] = useState<string | undefined>(editing?.type === 'income' ? editing.incomeId ?? EXTRA : p.sourceId);
  const [note, setNote] = useState(editing?.source === 'manual' ? editing.note ?? '' : '');
  const [date, setDate] = useState(editing?.date ?? p.date ?? f.today);
  const [more, setMore] = useState(!!note || date !== f.today);
  const [placing, setPlacing] = useState(false);

  const cats = f.data.categories.filter((c) => c.kind === 'expense' && c.spending && c.id !== 'untracked');
  // favorites: active rules + top 3 category/amount pairs of this period
  const favorites = useMemo(() => {
    const fromRules = f.data.rules.filter((r) => r.active).map((r) => ({ label: r.name, categoryId: r.categoryId, amount: r.amount }));
    const counts = new Map<string, number>();
    for (const t of f.data.txs) if (t.type === 'expense' && t.source === 'manual' && t.categoryId) {
      const k = `${t.categoryId}|${t.amount}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const top = [...counts.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => {
      const [categoryId, a] = k.split('|');
      return { label: cats.find((c) => c.id === categoryId)?.name ?? '', categoryId, amount: Number(a) };
    });
    return [...fromRules, ...top].filter((x, i, all) => all.findIndex((y) => y.categoryId === x.categoryId && y.amount === x.amount) === i).slice(0, 6);
  }, [f.data.rules, f.data.txs]);

  const millimes = parseAmount(amount);
  const target = kind === 'expense' ? categoryId : kind === 'income' ? incomePick : toAccountId && toAccountId !== accountId ? toAccountId : undefined;
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const canSave = millimes !== null && !!target && !!accountId && validDate;

  const save = async () => {
    if (!canSave) return;
    if (kind === 'income' && incomePick === EXTRA && !editing) return setPlacing(true);
    const base = { date, amount: millimes!, accountId, status: 'confirmed' as const, note: note.trim() || undefined };
    let tx: Omit<Tx, 'id'>;
    if (kind === 'expense') tx = { ...base, type: 'expense', categoryId, source: editing?.source === 'auto' || editing?.source === 'bill' ? editing.source : 'manual', ruleId: editing?.ruleId, billId: editing?.billId, note: base.note ?? (editing?.source !== 'manual' ? editing?.note : undefined) };
    else if (kind === 'income') tx = incomePick === EXTRA
      ? { ...base, type: 'income', categoryId: 'income', source: 'manual', note: base.note ?? 'Extra' }
      : { ...base, type: 'income', categoryId: 'income', source: 'regular_income', incomeId: incomePick };
    else tx = { ...base, type: 'transfer', toAccountId, categoryId: 'transfer', source: 'manual' };
    if (editing) await f.actions.updateTx({ ...tx, id: editing.id });
    else await f.actions.addTx(tx);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    router.back();
  };

  const accName = (id: string) => f.accounts.find((a) => a.id === id)?.name ?? '';
  if (placing) return (
    <View style={{ flex: 1, backgroundColor: '#1A1433', padding: 16, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 10 }}>
      <PlaceExtra amount={millimes!} accountId={accountId} date={date} note={note.trim() || undefined}
        onDone={() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); router.back(); }} />
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: '#1A1433', paddingTop: 12, paddingHorizontal: 16, paddingBottom: insets.bottom + 10 }}>
      <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', marginBottom: 10 }} />
      <View style={{ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 14, padding: 3 }}>
        {(['expense', 'income', 'transfer'] as Kind[]).map((k) => (
          <Pressable key={k} onPress={() => setKind(k)} style={{ flex: 1, paddingVertical: 8, borderRadius: 11, alignItems: 'center', backgroundColor: kind === k ? '#fff' : 'transparent' }}>
            <Text style={{ fontFamily: theme.font.bold, fontSize: 13, color: kind === k ? '#1A1033' : theme.colors.text }}>{k[0].toUpperCase() + k.slice(1)}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={{ textAlign: 'center', color: theme.colors.text, fontFamily: theme.font.extrabold, fontSize: 40, marginVertical: 8, fontVariant: ['tabular-nums'] }}>
        {kind === 'income' ? '+' : ''}{formatTND(millimes ?? 0)}
      </Text>

      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
        {kind !== 'transfer' && everyday.length > 1 && (
          <Choice value={accountId} options={everyday.map((a) => ({ label: a.name, value: a.id }))} onChange={setAccountId} />
        )}
        {kind === 'expense' && (
          <>
            {favorites.length > 0 && !editing && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
                {favorites.map((x) => (
                  <Pill key={x.categoryId + x.amount} label={`${x.label} ${formatTND(x.amount)}`} active={categoryId === x.categoryId && parseAmount(amount) === x.amount}
                    onPress={() => { setCategoryId(x.categoryId); setAmount(toText(x.amount)); }} />
                ))}
              </ScrollView>
            )}
            <View style={[T.wrap, { justifyContent: 'flex-start', marginTop: 4 }]}>
              {cats.map((c) => (
                <Pressable key={c.id} onPress={() => setCategoryId(c.id)} style={{ width: '25%', alignItems: 'center', paddingVertical: 6, borderRadius: 14, backgroundColor: categoryId === c.id ? 'rgba(139,61,255,0.35)' : 'transparent' }}>
                  <CatIcon name={c.icon} size={36} />
                  <Text style={[T.muted, { marginTop: 3, color: theme.colors.text }]} numberOfLines={1}>{c.name}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
        {kind === 'income' && (
          <Choice label="Which income?" value={incomePick ?? null} onChange={(v) => { setIncomePick(v ?? undefined); const s = f.data.incomes.find((x) => x.id === v); if (s) setAccountId(s.accountId); }}
            options={[...f.data.incomes.map((s) => ({ label: s.name, value: s.id as string | null })), { label: 'Extra', value: EXTRA }]} />
        )}
        {kind === 'income' && incomePick === EXTRA && !editing && <Text style={T.muted}>Next you'll choose where it goes: goals, debts, investments or spending money.</Text>}
        {kind === 'transfer' && (
          <>
            <Choice label="From" value={accountId} options={f.accounts.map((a) => ({ label: a.name, value: a.id }))} onChange={setAccountId} />
            <Choice label="To" value={toAccountId} options={f.accounts.filter((a) => a.id !== accountId).map((a) => ({ label: a.name, value: a.id }))} onChange={setToAccountId} />
            {toAccountId === accountId && <Text style={T.error}>Pick two different accounts.</Text>}
            {!!toAccountId && toAccountId !== accountId && <Text style={T.muted}>{accName(accountId)} → {accName(toAccountId)}</Text>}
          </>
        )}
        <Pressable onPress={() => setMore(!more)} style={{ paddingVertical: 8 }}>
          <Text style={T.muted}>{more ? '− Less' : '+ Note or date'}</Text>
        </Pressable>
        {more && (
          <View>
            <Field label="Note" value={note} onChangeText={setNote} placeholder="optional" />
            <Choice label="Date" value={date} onChange={setDate} options={[{ label: 'Today', value: f.today }, { label: 'Yesterday', value: addDays(f.today, -1) }]} />
            <Field label="Or type a date (YYYY-MM-DD)" value={date} onChangeText={setDate} autoCapitalize="none" />
            {!validDate && <Text style={T.error}>Use the format 2026-12-25.</Text>}
          </View>
        )}
      </ScrollView>

      <Numpad value={amount} onChange={setAmount} />
      <GradientButton label={editing ? 'Save changes' : kind === 'income' && incomePick === EXTRA ? 'Next' : 'Save'} onPress={save} disabled={!canSave} />
      {editing && (
        <Pressable onPress={async () => { await f.actions.deleteTx(editing.id); router.back(); }} style={{ alignItems: 'center', paddingTop: 10 }}>
          <Text style={T.muted}>Delete</Text>
        </Pressable>
      )}
    </View>
  );
}
