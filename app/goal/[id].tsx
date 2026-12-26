import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Debt } from '../../src/engine/debts';
import { formatTND } from '../../src/engine/money';
import { AmountSheet } from '../../src/features/goals/AmountSheet';
import { GoalSheet } from '../../src/features/goals/GoalSheet';
import { STATUS } from '../../src/features/goals/status';
import { useFinance } from '../../src/state/FinanceProvider';
import { Choice, Header, T } from '../../src/ui/Form';
import { GlassCard } from '../../src/ui/GlassCard';
import { ProgressBar } from '../../src/ui/ProgressBar';
import { Screen } from '../../src/ui/Screen';
import { theme } from '../../src/ui/theme';

type Sheet = 'add' | 'withdraw' | 'move' | 'borrow' | 'edit' | null;
const KIND_LABEL = { assign: 'Assigned', contribution: 'Monthly contribution', withdraw: 'Withdrawn', move: 'Moved', borrow: 'Borrowed', repay: 'Paid back', interest: 'Interest' } as const;
const SCHEDULES: { label: string; value: string }[] = [{ label: 'Next month', value: 'next' }, { label: 'Over 3 months', value: '3' }, { label: 'Over 6 months', value: '6' }];

export default function GoalDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const f = useFinance();
  const g = f.goals.find((x) => x.id === id);
  const [sheet, setSheet] = useState<Sheet>(null);
  const everyday = f.accounts.filter((a) => a.type === 'everyday');
  const [source, setSource] = useState<string>('unassigned');
  const [account, setAccount] = useState(everyday[0]?.id ?? '');
  const [other, setOther] = useState<string | null>(null);
  const [schedule, setSchedule] = useState('next');
  if (!g || !f.savingsAccount) return <Screen><Header title="Goal" back /><Text style={T.muted}>This goal is gone.</Text></Screen>;
  const savingsId = f.savingsAccount.id;
  const [label, color] = STATUS[g.status];
  const others = f.goals.filter((x) => x.id !== g.id);
  const accOpts = everyday.map((a) => ({ label: a.name, value: a.id }));
  const action = (t: string, s: Sheet, onPress?: () => void) => (
    <Pressable onPress={onPress ?? (() => setSheet(s))} style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.08)', marginRight: 8, marginBottom: 8 }}>
      <Text style={T.body}>{t}</Text>
    </Pressable>
  );
  const selfDebt = f.debts.find((d) => d.kind === 'self' && d.goalId === g.id && d.remaining > 0);

  return (
    <Screen scroll>
      <Header title={g.name} back />
      <GlassCard style={{ padding: 18 }}>
        <View style={[T.row, { justifyContent: 'space-between' }]}>
          <Text style={T.muted}>Saved</Text>
          <Text style={{ color, backgroundColor: color + '26', fontFamily: theme.font.bold, fontSize: 11, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, overflow: 'hidden' }}>{label}</Text>
        </View>
        <Text style={[T.h1, { fontSize: 30, fontVariant: ['tabular-nums'] }]}>{formatTND(g.saved)} <Text style={[T.muted, { fontSize: 14 }]}>/ {formatTND(g.target, { decimals: false })}</Text></Text>
        <ProgressBar value={g.target ? g.saved / g.target : 0} tone={g.status === 'at_risk' ? 'warning' : 'gradient'} />
        <Text style={T.muted}>
          {g.planKind === 'months' ? `Over ${g.planValue} months` : g.planKind === 'date' ? `By ${g.planValue}` : 'Fixed per month'} · {formatTND(g.monthly)}/month
          {g.finish && g.status !== 'done' ? ` · done by ${new Date(g.finish + 'T12:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}` : ''}
        </Text>
        {selfDebt && <Text style={[T.muted, { color: theme.colors.warning, marginTop: 6 }]}>{formatTND(selfDebt.remaining)} borrowed, being paid back.</Text>}
      </GlassCard>

      <View style={[T.wrap, { marginTop: 4 }]}>
        {action('Add money', 'add', () => { setSource(f.unassigned > 0 ? 'unassigned' : everyday[0]?.id ?? 'unassigned'); setSheet('add'); })}
        {g.saved > 0 && action('Withdraw', 'withdraw')}
        {g.saved > 0 && others.length > 0 && action('Move', 'move', () => { setOther(others[0].id); setSheet('move'); })}
        {g.saved > 0 && action('Borrow', 'borrow')}
        {action(g.paused ? 'Resume' : 'Pause', null, () => f.actions.saveGoal({ ...g, paused: !g.paused }))}
        {action('Edit', 'edit')}
        {action('Archive', null, async () => { await f.actions.archive('goals', g.id); router.back(); })}
      </View>
      <Text style={[T.muted, { fontSize: 11 }]}>Archiving returns its money to Not assigned.</Text>

      <Text style={T.h2}>History</Text>
      <GlassCard>
        {g.moves.length === 0 && <Text style={T.muted}>Nothing yet.</Text>}
        {g.moves.map((m) => (
          <View key={m.id} style={[T.row, { justifyContent: 'space-between', paddingVertical: 6 }]}>
            <View><Text style={T.body}>{KIND_LABEL[m.kind]}</Text><Text style={T.muted}>{m.date}</Text></View>
            <Text style={[T.body, { fontVariant: ['tabular-nums'], color: m.amount > 0 ? theme.colors.positive : theme.colors.text }]}>{m.amount > 0 ? '+' : '−'}{formatTND(Math.abs(m.amount))}</Text>
          </View>
        ))}
      </GlassCard>

      <GoalSheet visible={sheet === 'edit'} onClose={() => setSheet(null)} goal={g} />
      <AmountSheet visible={sheet === 'add'} onClose={() => setSheet(null)} title="Add money" max={source === 'unassigned' ? Math.max(0, f.unassigned) : undefined}
        hint={source === 'unassigned' ? 'Labels money already in the account.' : 'Records a transfer to your savings account.'}
        onSubmit={(amount) => source === 'unassigned'
          ? f.actions.relabel({ to: g.id, amount, kind: 'assign' })
          : f.actions.confirmSavings({ fromAccountId: source, savingsId, goals: [{ goalId: g.id, amount }], investments: [] })}>
        <Choice label="From" value={source} onChange={setSource} options={[...(f.unassigned > 0 ? [{ label: 'Not assigned', value: 'unassigned' }] : []), ...accOpts]} />
      </AmountSheet>
      <AmountSheet visible={sheet === 'withdraw'} onClose={() => setSheet(null)} title="Withdraw" hint="Moves it to an everyday account and adds it to this month's spending money." max={g.saved}
        onSubmit={(amount) => f.actions.withdraw({ goalId: g.id, amount, savingsId, accountId: account })}>
        <Choice label="To" value={account} onChange={setAccount} options={accOpts} />
      </AmountSheet>
      <AmountSheet visible={sheet === 'move'} onClose={() => setSheet(null)} title="Move to another goal" hint="Just relabels money." max={g.saved}
        onSubmit={(amount) => f.actions.relabel({ from: g.id, to: other!, amount })}>
        <Choice label="To goal" value={other} onChange={setOther} options={others.map((o) => ({ label: o.name, value: o.id as string | null }))} />
      </AmountSheet>
      <AmountSheet visible={sheet === 'borrow'} onClose={() => setSheet(null)} title={`Borrow from ${g.name}`} submitLabel="Borrow" max={g.saved}
        hint="The goal shows less until you pay it back. The money is added to this month's spending money."
        onSubmit={(amount) => f.actions.borrowFromGoal({ goal: g, amount, savingsId, accountId: account, schedule: (schedule === 'next' ? { kind: 'next' } : { kind: 'months', n: Number(schedule) }) as Debt['schedule'] })}>
        <Choice label="Into" value={account} onChange={setAccount} options={accOpts} />
        <Choice label="Pay back" value={schedule} onChange={setSchedule} options={SCHEDULES} />
      </AmountSheet>
    </Screen>
  );
}
