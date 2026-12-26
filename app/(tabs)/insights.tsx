import * as Clipboard from 'expo-clipboard';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { addDays } from '../../src/engine/period';
import { formatTND } from '../../src/engine/money';
import { buildInsights, type View as PeriodView } from '../../src/features/insights/build';
import { money0, PaceChart, TrendLine, WeekdayBars } from '../../src/features/insights/charts';
import { BatchSheet, ChallengeSheet } from '../../src/features/insights/sheets';
import { useFinance } from '../../src/state/FinanceProvider';
import { T } from '../../src/ui/Form';
import { GlassCard } from '../../src/ui/GlassCard';
import { GradientButton } from '../../src/ui/GradientButton';
import { ProgressBar } from '../../src/ui/ProgressBar';
import { Screen } from '../../src/ui/Screen';
import { theme } from '../../src/ui/theme';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const fmtDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

function Card({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <GlassCard>
      <View style={[T.row, { justifyContent: 'space-between', marginBottom: 8 }]}>
        <Text style={[T.body, { fontFamily: theme.font.bold }]}>{title}</Text>
        {right}
      </View>
      {children}
    </GlassCard>
  );
}

export default function Insights() {
  const f = useFinance();
  const [viewDate, setViewDate] = useState<string | null>(null); // null = current period
  const [views, setViews] = useState<{ v: PeriodView; prev: PeriodView | null } | null>(null);
  const [sheet, setSheet] = useState<'challenge' | 'batch' | null>(null);
  const [copied, setCopied] = useState(false);
  const focused = useIsFocused();

  useEffect(() => {
    if (!focused) return; // hidden tab: don't reload after every write elsewhere
    let live = true;
    (async () => {
      // current month = exactly what the provider already derived; only other months need a load
      const v: PeriodView = viewDate === null ? { ...f, txs: f.data.txs } : await f.actions.viewPeriod(viewDate);
      // the first month has nothing before it: the day before maps back into the first month itself
      const prev = v.period.isFirst ? null : await f.actions.viewPeriod(addDays(v.period.start, -1));
      if (live) setViews({ v, prev });
    })();
    return () => { live = false; };
  }, [viewDate, f.data, focused]); // f.data changes after every write

  if (!views) return <Screen><Text style={T.muted}>Loading…</Text></Screen>;
  const { v, prev } = views;
  const x = buildInsights(f, v, prev);
  const isNow = viewDate === null;
  const firstStart = f.data.settings.first_period_start ?? v.period.start;
  const canGoBack = v.period.start > firstStart;
  const top = x.weekday.avg.indexOf(Math.max(...x.weekday.avg));
  const paceNow = x.pace.actual.at(-1) ?? 0;
  const planNow = x.pace.plan[x.pace.actual.length - 1] ?? 0;
  const challenge = v.challenges[0];

  const copy = async () => {
    await Clipboard.setStringAsync(x.summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <Screen scroll>
      <Text style={[T.body, { fontFamily: theme.font.bold, fontSize: 22, marginBottom: 8 }]}>Insights</Text>
      <View style={[T.row, { justifyContent: 'space-between', marginBottom: 10 }]}>
        <Pressable onPress={() => setViewDate(addDays(v.period.start, -1))} disabled={!canGoBack} hitSlop={10} accessibilityLabel="Previous month">
          <ChevronLeft color={canGoBack ? theme.colors.text : 'transparent'} size={22} />
        </Pressable>
        <Text style={T.body}>{fmtDay(v.period.start)} – {fmtDay(v.period.end)}</Text>
        <Pressable onPress={() => { const n = addDays(v.period.end, 1); setViewDate(n >= f.period.start ? null : n); }} disabled={isNow} hitSlop={10} accessibilityLabel="Next month">
          <ChevronRight color={isNow ? 'transparent' : theme.colors.text} size={22} />
        </Pressable>
      </View>

      <View style={[T.row, { gap: 10 }]}>
        <GlassCard style={{ flex: 1 }}><Text style={T.muted}>Spent</Text><Text style={T.h2}>{money0(x.spentTotal)}</Text></GlassCard>
        <GlassCard style={{ flex: 1 }}><Text style={T.muted}>Saved</Text><Text style={[T.h2, { color: theme.colors.positive }]}>{money0(x.saved)}</Text></GlassCard>
      </View>

      {x.spentTotal === 0 ? (
        <GlassCard><Text style={T.muted}>Nothing logged yet this month.</Text></GlassCard>
      ) : (
        <>
          <Card title="Spending by weekday">
            <WeekdayBars avg={x.weekday.avg} />
            <Text style={[T.muted, { marginTop: 6 }]}>{DAY_NAMES[top]} is your priciest day: ~{money0(x.weekday.avg[top])} TND on average.</Text>
          </Card>
          <Card title="Pace vs plan">
            <PaceChart actual={x.pace.actual} plan={x.pace.plan} />
            <Text style={[T.muted, { marginTop: 6 }]}>
              {paceNow <= planNow ? `${money0(planNow - paceNow)} TND under the plan so far.` : `${money0(paceNow - planNow)} TND above the plan so far. The daily number already spreads it out.`}
            </Text>
          </Card>
          <Card title="Where it goes">
            {x.categories.slice(0, 8).map((c) => {
              const before = x.prevCats[c.categoryId] ?? 0;
              const diff = c.total - before;
              return (
                <View key={c.categoryId} style={{ marginBottom: 8 }}>
                  <View style={[T.row, { justifyContent: 'space-between' }]}>
                    <Text style={T.body}>{c.name} <Text style={T.muted}>{c.count}×</Text></Text>
                    <Text style={[T.body, { fontVariant: ['tabular-nums'] }]}>
                      {formatTND(c.total)}{' '}
                      {before > 0 ? <Text style={{ color: diff > 0 ? theme.colors.warning : theme.colors.positive, fontSize: 12 }}>{diff > 0 ? '▲' : '▼'}{money0(Math.abs(diff))}</Text> : null}
                    </Text>
                  </View>
                  <ProgressBar value={c.total / x.categories[0].total} tone="gradient" />
                </View>
              );
            })}
            {Object.keys(x.prevCats).length > 0 && <Text style={T.muted}>▲▼ compared with last month.</Text>}
          </Card>
        </>
      )}

      <Card title="Net worth"><TrendLine values={x.netWorth.map((n) => n.value)} /><Text style={T.muted}>Now {formatTND(f.netWorth)} TND</Text></Card>

      <Card title="Batch cooking" right={<Pressable onPress={() => setSheet('batch')} hitSlop={8}><Text style={T.muted}>{x.batch ? 'Edit' : 'Set up'}</Text></Pressable>}>
        {x.batch ? (
          <>
            <Text style={[T.h2, { color: x.batch.savingPerDay >= 0 ? theme.colors.positive : theme.colors.warning }]}>
              {x.batch.savingPerDay >= 0 ? 'Saving' : 'Spending more by'} {money0(Math.abs(x.batch.savingPerDay))} TND/day
            </Text>
            <Text style={T.muted}>Food now {formatTND(x.batch.nowPerDay)}/day vs ~{money0(Number(f.data.settings.batch_before_per_day))} before (estimate) · {money0(Math.abs(x.batch.savingSoFar))} TND {x.batch.savingSoFar >= 0 ? 'saved' : 'extra'} over {x.batch.days} {x.batch.days === 1 ? 'day' : 'days'}</Text>
          </>
        ) : <Text style={T.muted}>Started batch cooking? Set a start date and what food cost you per day before.</Text>}
      </Card>

      {Object.keys(x.byAccount).length > 0 && (
        <Card title="Paid with">
          {f.accounts.filter((a) => x.byAccount[a.id]).map((a) => (
            <View key={a.id} style={[T.row, { justifyContent: 'space-between', marginBottom: 4 }]}>
              <Text style={T.body}>{a.name}</Text>
              <Text style={[T.body, { fontVariant: ['tabular-nums'] }]}>{formatTND(x.byAccount[a.id])} <Text style={T.muted}>{Math.round((x.byAccount[a.id] / x.spentTotal) * 100)}%</Text></Text>
            </View>
          ))}
        </Card>
      )}

      <Card title="Challenge" right={isNow && <Pressable onPress={() => setSheet('challenge')} hitSlop={8} accessibilityLabel="New challenge"><Plus color={theme.colors.muted} size={20} /></Pressable>}>
        {challenge ? (
          <>
            <Text style={T.body}>{challenge.text}</Text>
            {challenge.progress.met !== null && (
              <Text style={[T.muted, { color: challenge.progress.met ? theme.colors.positive : theme.colors.warning }]}>
                {challenge.maxCount != null ? `${challenge.progress.count} of ${challenge.maxCount} times` : `${formatTND(challenge.progress.amount)} of ${formatTND(challenge.maxAmount ?? 0)}`}
                {challenge.progress.met ? ' · on track' : ' · over the limit'}
              </Text>
            )}
          </>
        ) : <Text style={T.muted}>Ask Claude for one, then add it here.</Text>}
      </Card>

      <GradientButton label={copied ? 'Copied, paste it in Claude' : 'Copy for Claude'} onPress={copy} />
      <Text style={[T.muted, { textAlign: 'center', marginTop: 6 }]}>A text summary of this month. No notes, no names. Nothing is sent anywhere.</Text>

      <ChallengeSheet visible={sheet === 'challenge'} onClose={() => setSheet(null)} />
      <BatchSheet visible={sheet === 'batch'} onClose={() => setSheet(null)} />
    </Screen>
  );
}
