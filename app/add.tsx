import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, isValidDate } from '../src/engine/period';
import { formatTND, parseAmount, toInput } from '../src/engine/money';
import type { Tx } from '../src/engine/plan';
import { useFinance } from '../src/state/FinanceProvider';
import { CatIcon } from '../src/ui/CatIcon';
import { Choice, Field, T, toOptions } from '../src/ui/Form';
import { GradientButton } from '../src/ui/GradientButton';
import { OncePressable } from '../src/ui/Once';
import { PlaceExtra } from '../src/features/goals/PlaceExtra';
import { Pill } from '../src/ui/Pill';
import { theme } from '../src/ui/theme';
import { Segmented } from '../src/ui/Segmented';

type Kind = Tx['type'];
const EXTRA = '__extra';

export default function Add() {
  const f = useFinance();
  const insets = useSafeAreaInsets();
  const p = useLocalSearchParams<{ type?: Kind; txId?: string; sourceId?: string; amount?: string; date?: string }>();
  const editing = p.txId ? f.data.txs.find((t) => t.id === p.txId) : undefined;
  const { everyday } = f;
  const source = f.data.incomes.find((s) => s.id === (editing?.incomeId ?? p.sourceId));

  const [kind, setKind] = useState<Kind>(editing?.type ?? p.type ?? 'expense');
  const [amount, setAmount] = useState(editing ? toInput(editing.amount) : p.amount ? toInput(Number(p.amount)) : '');
  const [accountId, setAccountId] = useState(editing?.accountId ?? source?.accountId ?? everyday[0]?.id ?? '');
  const [toAccountId, setToAccountId] = useState(editing?.toAccountId ?? f.accounts.find((a) => a.id !== accountId)?.id ?? '');
  const [categoryId, setCategoryId] = useState<string | undefined>(editing?.type === 'expense' ? editing.categoryId : undefined);
  const [incomePick, setIncomePick] = useState<string | undefined>(editing?.type === 'income' ? editing.incomeId ?? EXTRA : p.sourceId);
  const [note, setNote] = useState(editing?.source === 'manual' ? editing.note ?? '' : '');
  const [date, setDate] = useState(editing?.date ?? p.date ?? f.today);
  const [more, setMore] = useState(!!note || date !== f.today);
  const [placing, setPlacing] = useState(false);

  const cats = f.spendCategories;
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
    }).filter((x) => x.label); // archived categories aren't offered
    return [...fromRules, ...top].filter((x, i, all) => all.findIndex((y) => y.categoryId === x.categoryId && y.amount === x.amount) === i).slice(0, 6);
  }, [f.data.rules, f.data.txs]);

  // entries that moved goals, debts or investments can't be rewritten in place: delete and add again
  const linked = !!editing && (editing.planDelta != null
    || [...f.data.goalMoves, ...f.data.invEntries, ...f.data.debtPayments, ...f.data.debts].some((x) => x.txId === editing.id));
  const millimes = parseAmount(amount);
  const badAmount = millimes === null && !/^[0.,]*$/.test(amount.trim()); // no error while still typing "0."
  const target = kind === 'expense' ? categoryId : kind === 'income' ? incomePick : toAccountId && toAccountId !== accountId ? toAccountId : undefined;
  const validDate = isValidDate(date);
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
    if (editing) await f.actions.updateTx({ ...editing, billId: undefined, ruleId: undefined, incomeId: undefined, toAccountId: undefined, ...tx, id: editing.id });
    else await f.actions.addTx(tx);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    router.back();
  };

  const accName = (id: string) => f.accounts.find((a) => a.id === id)?.name ?? '';
  if (editing && linked) return (
    <View style={{ flex: 1, backgroundColor: '#1A1433', padding: 16, paddingTop: 24 }}>
      <Text style={T.h2}>{editing.note ?? 'Entry'} · {formatTND(editing.amount)}</Text>
      <Text style={T.muted}>{editing.date}. This entry is tied to your budget, a goal, a debt or an investment. To change it, delete it and add it again.</Text>
      <View style={{ height: 16 }} />
      <GradientButton label="Delete" onPress={async () => { await f.actions.deleteTx(editing.id); router.back(); }} />
      <Pressable onPress={() => router.back()} style={{ alignItems: 'center', padding: 14 }}><Text style={T.muted}>Close</Text></Pressable>
    </View>
  );
  if (placing) return (
    <View style={{ flex: 1, backgroundColor: '#1A1433', padding: 16, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 10 }}>
      <PlaceExtra amount={millimes!} accountId={accountId} date={date} note={note.trim() || undefined}
        onDone={() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); router.back(); }} />
    </View>
  );
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: '#1A1433' }}>
    <View style={{ flex: 1, paddingTop: 12, paddingHorizontal: 16, paddingBottom: insets.bottom + 10 }}>
      <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', marginBottom: 10 }} />
      <Segmented value={kind} options={['expense', 'income', 'transfer']} onChange={setKind} />

      <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" autoFocus={!amount} selectTextOnFocus
        placeholder="0.000" placeholderTextColor="rgba(179,174,211,0.5)" accessibilityLabel="Amount (TND)"
        style={{ textAlign: 'center', color: theme.colors.text, fontFamily: theme.font.extrabold, fontSize: 40, paddingVertical: 8, fontVariant: ['tabular-nums'] }} />
      {badAmount && <Text style={[T.error, { textAlign: 'center' }]}>Type it like 12.500, with a dot and up to 3 decimals.</Text>}

      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
        {kind !== 'transfer' && everyday.length > 1 && (
          <Choice value={accountId} options={toOptions(everyday)} onChange={setAccountId} />
        )}
        {kind === 'expense' && (
          <>
            {favorites.length > 0 && !editing && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
                {favorites.map((x) => (
                  <Pill key={x.categoryId + x.amount} label={`${x.label} ${formatTND(x.amount)}`} active={categoryId === x.categoryId && parseAmount(amount) === x.amount}
                    onPress={() => { setCategoryId(x.categoryId); setAmount(toInput(x.amount)); }} />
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
            <Choice label="From" value={accountId} options={toOptions(f.accounts)} onChange={setAccountId} />
            <Choice label="To" value={toAccountId} options={toOptions(f.accounts.filter((a) => a.id !== accountId))} onChange={setToAccountId} />
            {toAccountId === accountId && <Text style={T.error}>Pick two different accounts.</Text>}
            {!!toAccountId && toAccountId !== accountId && <Text style={T.muted}>{accName(accountId)} → {accName(toAccountId)}</Text>}
          </>
        )}
        <Pressable onPress={() => { Keyboard.dismiss(); setMore(!more); }} style={{ paddingVertical: 8 }}>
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

      <GradientButton label={editing ? 'Save changes' : kind === 'income' && incomePick === EXTRA ? 'Next' : 'Save'} onPress={save} disabled={!canSave} />
      {editing && (
        <OncePressable onPress={async () => { await f.actions.deleteTx(editing.id); router.back(); }} style={{ alignItems: 'center', paddingTop: 10 }}>
          <Text style={T.muted}>Delete</Text>
        </OncePressable>
      )}
    </View>
    </KeyboardAvoidingView>
  );
}
