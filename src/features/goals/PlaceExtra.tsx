import { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { formatTND, parseAmount } from '../../engine/money';
import type { ISODate, Millimes } from '../../engine/types';
import { useFinance } from '../../state/FinanceProvider';
import { T } from '../../ui/Form';
import { GradientButton } from '../../ui/GradientButton';
import { theme } from '../../ui/theme';

/** Place extra income across goals, debts, investments; whatever is left goes to spending money. */
export function PlaceExtra({ amount, accountId, date, note, onDone }: { amount: Millimes; accountId: string; date: ISODate; note?: string; onDone: () => void }) {
  const f = useFinance();
  const [vals, setVals] = useState<Record<string, string>>({});
  const rows = [
    ...f.goals.filter((g) => g.status !== 'done').map((g) => ({ key: 'g:' + g.id, label: g.name, sub: `${formatTND(g.target - g.saved, { decimals: false })} to go`, max: g.target - g.saved })),
    ...f.debts.filter((d) => d.kind !== 'owed' && d.remaining > 0).map((d) => ({ key: 'd:' + d.id, label: d.kind === 'self' ? `Pay back ${d.person}` : `Repay ${d.person} early`, sub: `${formatTND(d.remaining, { decimals: false })} left on this debt`, max: d.remaining })),
    ...f.investments.map((i) => ({ key: 'i:' + i.id, label: i.name, sub: 'Investment', max: Infinity })),
  ];
  const parsed = rows.map((r) => ({ ...r, m: vals[r.key]?.trim() ? parseAmount(vals[r.key]) : 0 }));
  const bad = parsed.find((r) => r.m === null || (r.m ?? 0) > r.max);
  const placed = parsed.reduce((s, r) => s + (r.m ?? 0), 0);
  const toSpending = amount - placed;

  const after = f.allowanceIf(f.plan.daily + Math.max(0, toSpending));

  const save = async () => {
    const pick = (p: string) => parsed.filter((r) => r.key.startsWith(p) && (r.m ?? 0) > 0);
    await f.actions.placeExtraIncome({
      amount, accountId, date, note, toSpending, savingsId: f.savingsAccount?.id,
      goals: pick('g:').map((r) => ({ goalId: r.key.slice(2), amount: r.m! })),
      debts: pick('d:').map((r) => ({ debt: f.debts.find((d) => d.id === r.key.slice(2))!, amount: r.m! })),
      investments: pick('i:').map((r) => ({ investmentId: r.key.slice(2), amount: r.m! })),
    });
    onDone();
  };

  return (
    <View style={{ flex: 1 }}>
      <Text style={[T.h2, { marginTop: 0 }]}>Where should the {formatTND(amount, { decimals: false })} go?</Text>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
        {parsed.map((r) => (
          <View key={r.key} style={[T.row, { paddingVertical: 8, borderBottomWidth: 1, borderColor: theme.colors.glassBorder }]}>
            <View style={{ flex: 1 }}>
              <Text style={T.body}>{r.label}</Text>
              <Text style={[T.muted, (r.m ?? 0) > r.max && { color: theme.colors.warning }]}>{(r.m ?? 0) > r.max ? `Max ${formatTND(r.max)}` : r.sub}</Text>
            </View>
            <TextInput value={vals[r.key] ?? ''} onChangeText={(t) => setVals({ ...vals, [r.key]: t })} keyboardType="decimal-pad" placeholder="0"
              placeholderTextColor="rgba(179,174,211,0.5)" style={{ width: 100, textAlign: 'right', color: theme.colors.text, fontFamily: theme.font.semibold, fontSize: 15, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 }} />
          </View>
        ))}
        <View style={[T.row, { paddingVertical: 12 }]}>
          <View style={{ flex: 1 }}>
            <Text style={T.body}>Spending money</Text>
            <Text style={T.muted}>Daily ~{formatTND(f.safe.allowance, { decimals: false })} → ~{formatTND(after, { decimals: false })} TND/day</Text>
          </View>
          <Text style={[T.body, { fontFamily: theme.font.bold, fontVariant: ['tabular-nums'], color: toSpending < 0 ? theme.colors.warning : theme.colors.text }]}>{formatTND(toSpending)}</Text>
        </View>
        {toSpending < 0 && <Text style={T.error}>That's {formatTND(-toSpending)} more than you received.</Text>}
      </ScrollView>
      <GradientButton label="Save" onPress={save} disabled={!!bad || toSpending < 0} />
    </View>
  );
}
