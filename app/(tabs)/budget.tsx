import { router } from 'expo-router';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { monthlyDates } from '../../src/engine/auto';
import { formatTND } from '../../src/engine/money';
import { addDays } from '../../src/engine/period';
import type { View as PeriodView } from '../../src/features/insights/build';
import { useFinance } from '../../src/state/FinanceProvider';
import { Header, T } from '../../src/ui/Form';
import { GlassCard } from '../../src/ui/GlassCard';
import { OncePressable } from '../../src/ui/Once';
import { ProgressBar } from '../../src/ui/ProgressBar';
import { Screen } from '../../src/ui/Screen';
import { theme } from '../../src/ui/theme';
import { fmtDate } from '../../src/ui/date';
import { AddRow } from '../../src/ui/AddRow';

const SEGMENTS = [
  { key: 'bills', label: 'Bills', color: '#6C5CE7' },
  { key: 'savings', label: 'Savings', color: '#6EE7B7' },
  { key: 'debts', label: 'Debts', color: '#FFB27F' },
  { key: 'spending', label: 'Spending', color: '#FF8A4C' },
] as const;

export default function Budget() {
  const f = useFinance();
  const [viewDate, setViewDate] = useState<string | null>(null); // null = current period
  const [past, setPast] = useState<PeriodView | null>(null);

  useEffect(() => {
    if (viewDate === null) { setPast(null); return; }
    let live = true; // tapping through months fast: only the last one wins
    f.actions.viewPeriod(viewDate).then((v) => live && setPast(v));
    return () => { live = false; };
  }, [viewDate, f.data]);

  const v: PeriodView = past ?? { ...f, txs: f.data.txs };
  const isNow = v.period.start === f.period.start;
  const { period, txs, spent, plan } = v;
  const canGoBack = period.start > (f.data.settings.first_period_start ?? '');
  const paidBy = new Map(txs.filter((t) => t.billId).map((t) => [t.billId!, t]));
  const subs = f.data.bills.filter((b) => b.isSub);
  const subsTotal = subs.reduce((s, b) => s + b.amount, 0);

  const toggleBill = async (billId: string, due: string) => {
    if (!isNow) return;
    const paid = paidBy.get(billId);
    if (paid) return f.actions.deleteTx(paid.id);
    const b = f.data.bills.find((x) => x.id === billId)!;
    await f.actions.addTx({ date: due <= f.today ? due : f.today, amount: b.amount, type: 'expense', accountId: b.accountId, categoryId: 'bills', status: 'confirmed', source: 'bill', billId, note: b.name });
  };

  const billRow = (b: (typeof f.data.bills)[number]) => {
    const due = monthlyDates(b.dueDay, period.start, period.end)[0] ?? period.end;
    const paid = paidBy.has(b.id);
    return (
      <View key={b.id} style={[T.row, { paddingVertical: 7 }]}>
        <OncePressable onPress={() => toggleBill(b.id, due)} disabled={!isNow} hitSlop={8} accessibilityLabel={paid ? `Mark ${b.name} unpaid` : `Mark ${b.name} paid`}
          style={{ width: 24, height: 24, borderRadius: 8, borderWidth: 1.5, borderColor: paid ? theme.colors.positive : 'rgba(255,255,255,0.3)', backgroundColor: paid ? 'rgba(110,231,183,0.2)' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {paid && <Check color={theme.colors.positive} size={14} />}
        </OncePressable>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={[T.body, paid && { opacity: 0.6 }]}>{b.name}</Text>
          <Text style={T.muted}>Due {fmtDate(due)}{b.autopay ? ' · Auto' : ''}</Text>
        </View>
        <Text style={[T.body, { fontVariant: ['tabular-nums'] }]}>{formatTND(b.amount)}</Text>
      </View>
    );
  };

  const dailyLeft = Math.max(0, plan.daily - spent.daily);
  return (
    <Screen scroll>
      <Header title="Budget" />
      <View style={[T.row, { justifyContent: 'space-between', marginBottom: 10 }]}>
        <Pressable onPress={() => setViewDate(addDays(period.start, -1))} disabled={!canGoBack} hitSlop={10} accessibilityLabel="Previous month"><ChevronLeft color={canGoBack ? theme.colors.text : 'transparent'} size={22} /></Pressable>
        <Text style={T.body}>{fmtDate(period.start)} – {fmtDate(period.end)}{isNow ? '' : ' · past'}</Text>
        <Pressable onPress={() => { const n = addDays(period.end, 1); setViewDate(n >= f.period.start ? null : n); }} disabled={isNow} hitSlop={10} accessibilityLabel="Next month"><ChevronRight color={isNow ? 'transparent' : theme.colors.text} size={22} /></Pressable>
      </View>

      <GlassCard>
        <Text style={T.muted}>Income this month</Text>
        <Text style={[T.h1, { fontVariant: ['tabular-nums'] }]}>{formatTND(plan.income)} <Text style={[T.muted, { fontSize: 13 }]}>TND</Text></Text>
        <View style={{ flexDirection: 'row', height: 10, borderRadius: 6, overflow: 'hidden', marginVertical: 10, backgroundColor: 'rgba(255,255,255,0.1)' }}>
          {SEGMENTS.map((s) => plan[s.key] > 0 && <View key={s.key} style={{ flex: plan[s.key], backgroundColor: s.color }} />)}
        </View>
        <View style={T.wrap}>
          {SEGMENTS.filter((s) => s.key === 'bills' || s.key === 'spending' || plan[s.key] > 0).map((s) => (
            <View key={s.key} style={[T.row, { marginRight: 14, marginBottom: 4 }]}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: s.color, marginRight: 5 }} />
              <Text style={T.muted}>{s.label} {formatTND(plan[s.key], { decimals: false })}</Text>
            </View>
          ))}
        </View>
        {!isNow && <Text style={[T.muted, { marginTop: 6 }]}>Past months use today's salary, bills and baskets.</Text>}
      </GlassCard>

      <Text style={T.h2}>Bills</Text>
      <GlassCard>
        {f.data.bills.filter((b) => !b.isSub).map(billRow)}
        {subs.length > 0 && (
          <>
            <View style={[T.row, { justifyContent: 'space-between', marginTop: 8 }]}>
              <Text style={[T.body, { fontFamily: theme.font.bold }]}>Subscriptions</Text>
              <Text style={T.muted}>{formatTND(subsTotal)}/mo · ≈ {formatTND(subsTotal * 12, { decimals: false })}/year</Text>
            </View>
            {subs.map(billRow)}
          </>
        )}
        {f.data.bills.length === 0 && <Text style={T.muted}>No bills yet.</Text>}
      </GlassCard>

      {isNow && plan.savings > 0 && (
        <>
          <Text style={T.h2}>Savings</Text>
          <GlassCard>
            {f.goals.filter((g) => g.monthlyNow > 0).map((g) => (
              <View key={g.id} style={[T.row, { justifyContent: 'space-between', paddingVertical: 6 }]}>
                <View><Text style={T.body}>{g.name}</Text><Text style={T.muted}>{g.contributedThisPeriod >= g.monthlyNow ? 'Moved to épargne ✓' : 'Goal'}</Text></View>
                <Text style={[T.body, { fontVariant: ['tabular-nums'] }]}>{formatTND(g.monthlyNow)}</Text>
              </View>
            ))}
            {f.investments.filter((i) => i.monthly > 0).map((i) => (
              <View key={i.id} style={[T.row, { justifyContent: 'space-between', paddingVertical: 6 }]}>
                <View><Text style={T.body}>{i.name}</Text><Text style={T.muted}>{i.contributedThisPeriod >= i.monthly ? 'Invested ✓' : 'Investment'}</Text></View>
                <Text style={[T.body, { fontVariant: ['tabular-nums'] }]}>{formatTND(i.monthly)}</Text>
              </View>
            ))}
          </GlassCard>
        </>
      )}
      {isNow && plan.debts > 0 && (
        <>
          <Text style={T.h2}>Debts</Text>
          <GlassCard>
            {f.debts.filter((d) => d.reserved > 0).map((d) => (
              <View key={d.id} style={[T.row, { justifyContent: 'space-between', paddingVertical: 6 }]}>
                <View><Text style={T.body}>{d.kind === 'self' ? `Back to ${d.person}` : `Repay ${d.person}`}</Text><Text style={T.muted}>{d.due === 0 ? 'Paid this month ✓' : `${formatTND(d.due)} still due`}</Text></View>
                <Text style={[T.body, { fontVariant: ['tabular-nums'] }]}>{formatTND(d.reserved)}</Text>
              </View>
            ))}
          </GlassCard>
        </>
      )}

      <Text style={T.h2}>Spending money</Text>
      {plan.overAllocated > 0 && <Text style={[T.muted, { color: theme.colors.warning, marginBottom: 8 }]}>Baskets are {formatTND(plan.overAllocated)} TND more than your spending money.</Text>}
      <GlassCard>
        <View style={[T.row, { justifyContent: 'space-between' }]}>
          <Text style={T.body}>Daily</Text>
          <Text style={[T.muted, { fontVariant: ['tabular-nums'] }]}>{formatTND(spent.daily)} / {formatTND(plan.daily)}</Text>
        </View>
        <ProgressBar value={plan.daily ? spent.daily / plan.daily : 0} tone={plan.daily && spent.daily >= 0.8 * plan.daily ? 'warning' : 'gradient'} />
        <Text style={T.muted}>{isNow ? `~${formatTND(f.safe.allowance)}/day for ${f.daysLeft} days` : `${formatTND(dailyLeft)} left`}</Text>
      </GlassCard>
      {v.baskets.map((b) => {
        const used = spent.byBasket[b.id] ?? 0;
        return (
          <GlassCard key={b.id}>
            <View style={[T.row, { justifyContent: 'space-between' }]}>
              <Text style={T.body}>{b.name}</Text>
              <Text style={[T.muted, { fontVariant: ['tabular-nums'] }]}>{formatTND(used)} / {formatTND(b.budget)}</Text>
            </View>
            <ProgressBar value={b.budget ? used / b.budget : 0} tone={used >= 0.8 * b.budget ? 'warning' : 'gradient'} />
            <Text style={T.muted}>{used > b.budget ? `${formatTND(used - b.budget)} over, taken from Daily` : `${formatTND(b.budget - used)} left`}</Text>
          </GlassCard>
        );
      })}

      <View style={[T.row, { marginTop: 4, marginBottom: 24 }]}>
        <AddRow label="Add bill" onPress={() => router.push('/settings/bills')} />
        <AddRow label="Add basket" onPress={() => router.push('/settings/baskets')} />
      </View>
    </Screen>
  );
}
