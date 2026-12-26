import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { leftover, leftoverToGoal } from '../src/engine/insights';
import { formatTND, parseAmount, parseBalance, toInput } from '../src/engine/money';
import { addDays } from '../src/engine/period';
import { AmountSheet } from '../src/features/goals/AmountSheet';
import { buildInsights, type View as PeriodView } from '../src/features/insights/build';
import { useFinance } from '../src/state/FinanceProvider';
import { Choice, Field, Header, T, toOptions } from '../src/ui/Form';
import { GlassCard } from '../src/ui/GlassCard';
import { GradientButton } from '../src/ui/GradientButton';
import { Screen } from '../src/ui/Screen';
import { theme } from '../src/ui/theme';

const Line = ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
  <View style={[T.row, { justifyContent: 'space-between', paddingVertical: 4 }]}>
    <Text style={T.body}>{label}</Text>
    <Text style={[T.body, { fontVariant: ['tabular-nums'] }]}>{value}{sub ? <Text style={T.muted}> {sub}</Text> : null}</Text>
  </View>
);

export default function Review() {
  const f = useFinance();
  const [prev, setPrev] = useState<PeriodView | null>(null);
  const [step, setStep] = useState(1);
  const [choice, setChoice] = useState<'keep' | 'baskets' | 'goal' | null>(null);
  const [basketText, setBasketText] = useState<Record<string, string>>({});
  const [goalId, setGoalId] = useState<string | null>(null);
  const [real, setReal] = useState<Record<string, string>>({});
  const [valueFor, setValueFor] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    f.actions.viewPeriod(addDays(f.period.start, -1)).then(setPrev);
    setReal(Object.fromEntries(f.accounts.map((a) => [a.id, toInput(a.balance) || '0'])));
  }, []);

  if (!prev) return <Screen><Header title="Month review" back /><Text style={T.muted}>Loading…</Text></Screen>;

  const left = leftover({ daily: prev.plan.daily, dailySpent: prev.spent.daily, baskets: prev.baskets, byBasket: prev.spent.byBasket });
  const toBaskets = f.data.baskets.map((b) => ({ basketId: b.id, amount: parseAmount(basketText[b.id] ?? '') ?? 0 }));
  const basketSum = choice === 'baskets' ? toBaskets.reduce((s, b) => s + b.amount, 0) : 0;
  const reconcile = f.accounts.map((a) => ({ accountId: a.id, type: a.type, app: a.balance, real: parseBalance(real[a.id] ?? '') ?? a.balance }));
  const unreadable = new Set(f.accounts.filter((a) => parseBalance(real[a.id] ?? '') === null).map((a) => a.id));
  const gapTotal = reconcile.reduce((s, r) => s + (r.real - r.app), 0);
  const x = buildInsights(f, prev, null);
  const fromAccount = f.everyday[0];
  const split = leftoverToGoal(left.total, reconcile.find((r) => r.accountId === fromAccount?.id)?.real ?? 0);
  const keep = choice === 'keep' ? left.total : choice === 'baskets' ? left.total - basketSum : choice === 'goal' ? split.keep : 0;
  const step1Ok = left.total === 0 || choice === 'keep' || (choice === 'baskets' && keep >= 0) || (choice === 'goal' && !!goalId);

  const done = async () => {
    setSaving(true);
    try { await f.actions.closeReview({
      prevStart: prev.period.start, prevEnd: prev.period.end, newStart: f.period.start,
      keep: Math.max(0, keep), toBaskets: choice === 'baskets' ? toBaskets : [],
      toGoal: choice === 'goal' && goalId && fromAccount && f.savingsAccount ? { goalId, amount: split.toGoal, fromAccountId: fromAccount.id, savingsId: f.savingsAccount.id } : undefined,
      reconcile, netWorth: f.netWorth + gapTotal,
    }); } catch { return setSaving(false); }
    await f.actions.autoBackup(true).catch(() => {}); // a failed backup must not block closing the month
    router.replace('/');
  };

  return (
    <Screen scroll>
      <Header title={`Month review · ${step}/3`} back />

      {step === 1 && (
        <>
          <GlassCard>
            <Text style={T.muted}>{prev.period.start} → {prev.period.end}</Text>
            <Line label="Income" value={formatTND(prev.plan.income + (prev.plan.extra ?? 0))} />
            <Line label="Bills" value={formatTND(prev.plan.bills)} />
            <Line label="Savings" value={formatTND(x.saved)} sub={`of ${formatTND(prev.plan.savings)}`} />
            <Line label="Daily" value={formatTND(prev.spent.daily)} sub={`of ${formatTND(prev.plan.daily)}`} />
            {prev.baskets.map((b) => <Line key={b.id} label={b.name} value={formatTND(prev.spent.byBasket[b.id] ?? 0)} sub={`of ${formatTND(b.budget)}`} />)}
          </GlassCard>
          {prev.challenges[0] && (
            <GlassCard>
              <Text style={T.muted}>Last challenge</Text>
              <Text style={T.body}>{prev.challenges[0].text}</Text>
              {prev.challenges[0].progress.met !== null && (
                <Text style={{ color: prev.challenges[0].progress.met ? theme.colors.positive : theme.colors.warning, fontFamily: theme.font.semibold }}>
                  {prev.challenges[0].progress.met ? 'Done, well played' : 'Not this time, that is fine'}
                </Text>
              )}
            </GlassCard>
          )}
          <GradientButton label={copied ? 'Copied, paste it in Claude' : 'Copy for Claude'} onPress={async () => { await Clipboard.setStringAsync(x.summary); setCopied(true); }} />

          <Text style={[T.h2, { marginTop: 16 }]}>You have {formatTND(left.total)} left</Text>
          {left.total > 0 ? (
            <>
              <Text style={T.muted}>It's still in your accounts. What should happen to it?</Text>
              <Choice value={choice} onChange={setChoice} options={[
                { label: 'Keep as spending money', value: 'keep' },
                ...(f.data.baskets.length ? [{ label: 'Split between baskets', value: 'baskets' as const }] : []),
                ...(f.goals.length && f.savingsAccount ? [{ label: 'Send to a goal', value: 'goal' as const }] : []),
              ]} />
              {choice === 'baskets' && (
                <>
                  {f.data.baskets.map((b) => (
                    <Field key={b.id} label={b.name} value={basketText[b.id] ?? ''} onChangeText={(t) => setBasketText({ ...basketText, [b.id]: t })} keyboardType="decimal-pad" placeholder="0" />
                  ))}
                  <Text style={[T.muted, keep < 0 && { color: theme.colors.warning }]}>{keep < 0 ? `That's ${formatTND(-keep)} more than you have.` : `${formatTND(keep)} stays as spending money.`}</Text>
                </>
              )}
              {choice === 'goal' && <Choice label="Which goal?" value={goalId} onChange={setGoalId} options={toOptions(f.goals)} />}
              {choice === 'goal' && split.keep > 0 && fromAccount && <Text style={T.muted}>{fromAccount.name} holds {formatTND(split.toGoal)}, so that's what goes. {formatTND(split.keep)} stays as spending money.</Text>}
            </>
          ) : <Text style={T.muted}>Everything was used. Nothing to carry over.</Text>}
          <Text style={{ height: 12 }} />
          <GradientButton label="Next" onPress={() => setStep(2)} disabled={!step1Ok} />
        </>
      )}

      {step === 2 && (
        <>
          <Text style={T.muted}>Check your banking app and type the real balances. Any gap is recorded so the app matches the bank.</Text>
          {reconcile.map((r) => {
            const a = f.accounts.find((x) => x.id === r.accountId)!;
            const gap = r.real - r.app;
            return (
              <View key={r.accountId}>
                <Field label={a.name} value={real[r.accountId] ?? ''} onChangeText={(t) => setReal({ ...real, [r.accountId]: t })} keyboardType="decimal-pad" />
                {unreadable.has(r.accountId) && <Text style={T.error}>Type the balance like 250 or 12.500 (0 if it's empty).</Text>}
                {gap !== 0 && !unreadable.has(r.accountId) && (
                  <Text style={T.muted}>{gap < 0 && a.type === 'everyday' ? `${formatTND(-gap)} untracked spending` : `${gap > 0 ? '+' : '−'}${formatTND(Math.abs(gap))} adjustment`}</Text>
                )}
              </View>
            );
          })}
          {f.investments.length > 0 && (
            <GlassCard style={{ marginTop: 12 }}>
              <Text style={T.muted}>Investments</Text>
              {f.investments.map((i) => (
                <View key={i.id} style={[T.row, { justifyContent: 'space-between', paddingVertical: 6 }]}>
                  <Text style={T.body}>{i.name} <Text style={T.muted}>{formatTND(i.value)}</Text></Text>
                  <Text style={[T.body, { color: theme.colors.orange }]} onPress={() => setValueFor(i.id)}>Update value</Text>
                </View>
              ))}
            </GlassCard>
          )}
          <Text style={{ height: 12 }} />
          <GradientButton label="Next" onPress={() => setStep(3)} disabled={unreadable.size > 0} />
          <Text style={[T.muted, { textAlign: 'center', marginTop: 10 }]} onPress={() => { setReal(Object.fromEntries(f.accounts.map((a) => [a.id, toInput(a.balance) || '0']))); setStep(3); }}>Skip</Text>
        </>
      )}

      {step === 3 && (
        <>
          <GlassCard>
            <Text style={T.muted}>This month's plan</Text>
            <Line label="Income" value={formatTND(f.plan.income)} />
            <Line label="Bills" value={formatTND(f.plan.bills)} />
            <Line label="Savings" value={formatTND(f.plan.savings)} />
            {f.plan.debts > 0 && <Line label="Debts" value={formatTND(f.plan.debts)} />}
            <Line label="Spending money" value={formatTND(f.plan.spending + Math.max(0, keep) + basketSum)} />
            {choice === 'goal' && <Line label={`To ${f.goals.find((g) => g.id === goalId)?.name ?? 'goal'}`} value={formatTND(split.toGoal)} />}
            <Text style={[T.body, { color: theme.colors.orange, marginTop: 6 }]}>
              ~{formatTND(f.allowanceIf(f.plan.daily + Math.max(0, keep)), { decimals: false })} TND/day
            </Text>
          </GlassCard>
          {f.plan.savings > 0 && <Text style={T.muted}>Remember to move {formatTND(f.plan.savings)} to savings. Home will remind you.</Text>}
          <Text style={[T.muted, { marginVertical: 8 }]} onPress={() => router.push('/budget')}>Edit in Budget ›</Text>
          <GradientButton label={saving ? 'Saving…' : 'Done'} onPress={done} disabled={saving} />
        </>
      )}

      <AmountSheet visible={!!valueFor} onClose={() => setValueFor(null)} title="Current value" hint="Type what it is worth today."
        initial={f.investments.find((i) => i.id === valueFor)?.value}
        onSubmit={(m) => f.actions.investmentEntry({ investmentId: valueFor!, kind: 'value', amount: m })} />
    </Screen>
  );
}
