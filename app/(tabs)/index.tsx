import { router } from 'expo-router';
import { Check, ChevronRight, Settings, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { formatTND } from '../../src/engine/money';
import { useFinance } from '../../src/state/FinanceProvider';
import { CatIcon } from '../../src/ui/CatIcon';
import { T } from '../../src/ui/Form';
import { GlassCard } from '../../src/ui/GlassCard';
import { Pill } from '../../src/ui/Pill';
import { ProgressBar } from '../../src/ui/ProgressBar';
import { Screen } from '../../src/ui/Screen';
import { theme } from '../../src/ui/theme';
import { TxRow } from '../../src/ui/TxRow';

const STATUS = { on_track: ['On track', theme.colors.positive], tight: ['Tight', theme.colors.warning], over: ['Used up', theme.colors.warning] } as const;
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const shortDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });

function Tag({ label, color }: { label: string; color: string }) {
  return <Text style={{ color, backgroundColor: color + '26', fontFamily: theme.font.bold, fontSize: 11, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, overflow: 'hidden' }}>{label}</Text>;
}
const IconBtn = ({ onPress, children, bg }: { onPress: () => void; children: React.ReactNode; bg: string }) => (
  <Pressable onPress={onPress} hitSlop={6} style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', marginLeft: 6 }}>{children}</Pressable>
);

export default function Home() {
  const f = useFinance();
  const [accountFilter, setAccountFilter] = useState<string | null>(null);
  const everyday = f.accounts.filter((a) => a.type === 'everyday');
  const total = everyday.filter((a) => !accountFilter || a.id === accountFilter).reduce((s, a) => s + a.balance, 0);
  const [statusLabel, statusColor] = STATUS[f.safe.status];
  const autopayIds = new Set(f.data.bills.filter((b) => b.autopay).map((b) => b.id));
  const billsToday = f.data.txs.filter((t) => t.source === 'bill' && t.date === f.today && autopayIds.has(t.billId ?? ''));
  const { pending, incomes, basketsNearLimit, savingsDue, savingsDueTotal, debtsDue } = f.needsAttention;
  const attentionCount = pending.length + incomes.length + basketsNearLimit.length + billsToday.length + (savingsDueTotal > 0 ? 1 : 0) + debtsDue.length + (f.reviewDue ? 1 : 0);
  const savingsNames = [...savingsDue.goals.map((x) => f.goals.find((g) => g.id === x.goalId)?.name), ...savingsDue.investments.map((x) => f.investments.find((i) => i.id === x.investmentId)?.name)].filter(Boolean).join(' · ');
  const recent = f.data.txs.slice(0, 3);

  return (
    <Screen scroll>
      <View style={[T.row, { justifyContent: 'space-between', marginBottom: 14 }]}>
        <View>
          <Text style={T.muted}>{greeting()}</Text>
          <Text style={[T.body, { fontFamily: theme.font.bold, fontSize: 16 }]}>Your money</Text>
        </View>
        <Pressable onPress={() => router.push('/settings')} accessibilityLabel="Settings" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <Settings color="#1A1033" size={20} />
        </Pressable>
      </View>

      <Text style={T.muted}>Total balance</Text>
      <Text style={{ color: theme.colors.text, fontFamily: theme.font.extrabold, fontSize: 34, fontVariant: ['tabular-nums'], letterSpacing: -0.5 }}>
        {formatTND(total)} <Text style={{ fontSize: 14, opacity: 0.7 }}>TND</Text>
      </Text>
      {everyday.length > 1 && (
        <View style={[T.wrap, { marginTop: 6, marginBottom: 10 }]}>
          <Pill label="All" active={!accountFilter} onPress={() => setAccountFilter(null)} />
          {everyday.map((a) => <Pill key={a.id} label={`${a.name} ${formatTND(a.balance, { decimals: false })}`} active={accountFilter === a.id} onPress={() => setAccountFilter(a.id)} />)}
        </View>
      )}

      <GlassCard style={{ marginTop: 6 }}>
        <View style={[T.row, { justifyContent: 'space-between' }]}>
          <Text style={T.muted}>Safe to spend today</Text>
          <Tag label={statusLabel} color={statusColor} />
        </View>
        <Text style={{ color: theme.colors.text, fontFamily: theme.font.extrabold, fontSize: 28, fontVariant: ['tabular-nums'], marginTop: 2 }}>
          {formatTND(f.safe.left)} <Text style={[T.muted, { fontSize: 13 }]}>/ {formatTND(f.safe.allowance)} TND</Text>
        </Text>
        <ProgressBar value={f.safe.allowance ? f.safe.left / f.safe.allowance : 0} tone={f.safe.status === 'on_track' ? 'gradient' : 'warning'} />
        <View style={[T.row, { justifyContent: 'space-between' }]}>
          <Text style={T.muted}>{f.daysLeft} {f.daysLeft === 1 ? 'day' : 'days'} left</Text>
          {everyday.length > 1 && <Text style={T.muted}>Tip: pay with {everyday[1].name} first</Text>}
        </View>
        {f.safe.allowance === 0 && (
          <Pressable onPress={() => router.push('/budget')} style={{ marginTop: 8 }}>
            <Text style={[T.body, { color: theme.colors.warning, fontSize: 13 }]}>Daily money is used up. Cover from a basket? ›</Text>
          </Pressable>
        )}
      </GlassCard>

      {f.challenges[0]?.progress.met != null && (
        <Pressable onPress={() => router.push('/insights')}>
          <GlassCard>
            <Text style={T.muted}>Challenge</Text>
            <Text style={T.body}>{f.challenges[0].text}</Text>
            <Text style={[T.muted, { color: f.challenges[0].progress.met ? theme.colors.positive : theme.colors.warning }]}>
              {f.challenges[0].maxCount != null ? `${f.challenges[0].progress.count} of ${f.challenges[0].maxCount} times` : `${formatTND(f.challenges[0].progress.amount)} of ${formatTND(f.challenges[0].maxAmount ?? 0)}`}
            </Text>
          </GlassCard>
        </Pressable>
      )}

      {attentionCount > 0 && (
        <GlassCard>
          <View style={[T.row, { justifyContent: 'space-between', marginBottom: 4 }]}>
            <Text style={[T.body, { fontFamily: theme.font.bold }]}>Needs attention</Text>
            <Text style={T.muted}>{attentionCount}</Text>
          </View>
          {f.reviewDue && (
            <Pressable style={[T.row, { paddingVertical: 7 }]} onPress={() => router.push('/review')}>
              <CatIcon name="calendar-check" tint={theme.colors.orange} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={T.body}>Month review ready</Text>
                <Text style={T.muted}>Close last month and plan this one · 2 min</Text>
              </View>
              <ChevronRight color={theme.colors.muted} size={18} />
            </Pressable>
          )}
          {incomes.map((i) => {
            const src = f.data.incomes.find((s) => s.id === i.sourceId);
            return (
              <Pressable key={i.sourceId + i.date} style={[T.row, { paddingVertical: 7 }]}
                onPress={() => router.push({ pathname: '/add', params: { type: 'income', sourceId: i.sourceId, amount: String(i.amount), date: i.date } })}>
                <CatIcon name="wallet" tint={theme.colors.positive} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={T.body}>{src?.name} arrived? {formatTND(i.amount)}</Text>
                  <Text style={T.muted}>Expected {shortDate(i.date)} · tap to confirm</Text>
                </View>
                <ChevronRight color={theme.colors.muted} size={18} />
              </Pressable>
            );
          })}
          {savingsDueTotal > 0 && f.savingsAccount && everyday[0] && (
            <View style={[T.row, { paddingVertical: 7 }]}>
              <CatIcon name="piggy-bank" tint={theme.colors.positive} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={T.body}>Move {formatTND(savingsDueTotal)} to savings</Text>
                <Text style={T.muted} numberOfLines={1}>From {everyday[0].name} · {savingsNames}</Text>
              </View>
              <IconBtn onPress={() => f.actions.confirmSavings({ fromAccountId: everyday[0].id, savingsId: f.savingsAccount!.id, goals: savingsDue.goals, investments: savingsDue.investments })} bg="rgba(110,231,183,0.18)"><Check color={theme.colors.positive} size={16} /></IconBtn>
            </View>
          )}
          {debtsDue.map((d) => (
            <View key={d.id} style={[T.row, { paddingVertical: 7 }]}>
              <CatIcon name="hand-coins" />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={T.body}>{d.kind === 'self' ? `Pay back ${d.person}` : `Repay ${d.person}`} · {formatTND(d.due)}</Text>
                <Text style={T.muted}>Due this month · tap ✓ when done</Text>
              </View>
              <IconBtn onPress={() => f.actions.repayDebt({ debt: d, amount: d.due, accountId: d.kind === 'owe' ? d.accountId : everyday[0].id, savingsId: f.savingsAccount?.id, date: f.today })} bg="rgba(110,231,183,0.18)"><Check color={theme.colors.positive} size={16} /></IconBtn>
            </View>
          ))}
          {pending.map((t) => {
            const cat = f.data.categories.find((c) => c.id === t.categoryId);
            return (
              <View key={t.id} style={[T.row, { paddingVertical: 7 }]}>
                <CatIcon name={cat?.icon} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={T.body}>{t.note ?? cat?.name} · {formatTND(t.amount)}</Text>
                  <Text style={T.muted}>Auto · {t.date === f.today ? 'today' : shortDate(t.date)}</Text>
                </View>
                <IconBtn onPress={() => f.actions.confirmTx(t.id)} bg="rgba(110,231,183,0.18)"><Check color={theme.colors.positive} size={16} /></IconBtn>
                <IconBtn onPress={() => f.actions.skipTx(t.id)} bg="rgba(255,255,255,0.08)"><X color={theme.colors.muted} size={16} /></IconBtn>
              </View>
            );
          })}
          {basketsNearLimit.map((b) => (
            <Pressable key={b.id} onPress={() => router.push('/budget')} style={[T.row, { paddingVertical: 7 }]}>
              <CatIcon name="shopping-cart" tint={theme.colors.warning} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={T.body}>{b.name} basket</Text>
                <Text style={T.muted}>{formatTND(f.spent.byBasket[b.id] ?? 0)} of {formatTND(b.budget)} used</Text>
              </View>
              <ChevronRight color={theme.colors.muted} size={18} />
            </Pressable>
          ))}
          {billsToday.map((t) => (
            <View key={t.id} style={[T.row, { paddingVertical: 7 }]}>
              <CatIcon name="receipt" />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={T.body}>{t.note} paid · {formatTND(t.amount)}</Text>
                <Text style={T.muted}>Auto-pay, for your info</Text>
              </View>
            </View>
          ))}
        </GlassCard>
      )}

      {f.upcoming.length > 0 && (
        <>
          <Text style={T.h2}>Upcoming</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
            {f.upcoming.map((u) => (
              <GlassCard key={u.billId + u.date} style={{ width: 130, marginRight: 8 }}>
                <Text style={T.muted}>{u.date === f.today ? 'Today' : shortDate(u.date)}</Text>
                <Text style={T.body} numberOfLines={1}>{u.label}</Text>
                <Text style={[T.body, { fontFamily: theme.font.bold, fontVariant: ['tabular-nums'] }]}>{formatTND(u.amount)}</Text>
                {u.autopay && <Text style={T.muted}>Auto</Text>}
              </GlassCard>
            ))}
          </ScrollView>
        </>
      )}

      <View style={[T.row, { justifyContent: 'space-between' }]}>
        <Text style={T.h2}>Recent</Text>
        <Pressable onPress={() => router.push('/activity')} hitSlop={8}><Text style={T.muted}>See all</Text></Pressable>
      </View>
      <GlassCard>
        {recent.length === 0
          ? <Text style={[T.muted, { padding: 6 }]}>Nothing yet. Tap + to log your first expense.</Text>
          : recent.map((t) => <TxRow key={t.id} tx={t} onPress={() => router.push({ pathname: '/add', params: { txId: t.id } })} />)}
      </GlassCard>

      <Pressable onPress={() => router.push('/goals')}>
        <GlassCard style={[T.row, { justifyContent: 'space-between' }]}>
          <Text style={T.muted}>Net worth</Text>
          <Text style={[T.body, { fontFamily: theme.font.bold, fontVariant: ['tabular-nums'] }]}>{formatTND(f.netWorth, { decimals: false })} TND</Text>
        </GlassCard>
      </Pressable>
    </Screen>
  );
}
