import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatTND } from '../../engine/money';
import { useFinance } from '../../state/FinanceProvider';
import { Choice, T } from '../../ui/Form';
import { GlassCard } from '../../ui/GlassCard';
import { ProgressBar } from '../../ui/ProgressBar';
import { GOAL_COLORS, SplitBar, UNASSIGNED } from '../../ui/SplitBar';
import { theme } from '../../ui/theme';
import { AmountSheet } from './AmountSheet';
import { GoalSheet } from './GoalSheet';
import { STATUS } from './status';

/** Épargne split card + goal cards. `compact` (onboarding) hides navigation to goal detail. */
export function GoalsView({ compact }: { compact?: boolean } = {}) {
  const f = useFinance();
  const [newGoal, setNewGoal] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [pick2, setPick2] = useState<string | null>(null);
  const colorOf = (id: string) => GOAL_COLORS[f.goals.findIndex((g) => g.id === id) % GOAL_COLORS.length];
  const goalOpts = f.goals.map((g) => ({ label: g.name, value: g.id as string | null }));
  const from = f.goals.find((g) => g.id === pick);

  return (
    <View>
      {f.savingsAccount ? (
        <GlassCard>
          <Text style={T.muted}>{f.savingsAccount.name}</Text>
          <Text style={[T.h1, { fontVariant: ['tabular-nums'] }]}>{formatTND(f.savingsAccount.balance)} <Text style={[T.muted, { fontSize: 13 }]}>TND</Text></Text>
          <SplitBar parts={[
            ...f.goals.map((g) => ({ label: g.name, amount: g.saved, color: colorOf(g.id) })),
            { label: 'Not assigned', amount: Math.max(0, f.unassigned), color: UNASSIGNED },
          ]} />
          {f.unassigned < 0 && <Text style={[T.muted, { color: theme.colors.warning }]}>Goals hold {formatTND(-f.unassigned)} more than the account. Check the balance in Settings → Accounts.</Text>}
          <View style={[T.row, { marginTop: 8 }]}>
            {f.unassigned > 0 && f.goals.length > 0 && <Pressable onPress={() => { setPick(f.goals[0].id); setAssignOpen(true); }} style={{ marginRight: 18 }}><Text style={[T.body, { color: theme.colors.orange }]}>Assign {formatTND(f.unassigned, { decimals: false })}</Text></Pressable>}
            {f.goals.length > 1 && <Pressable onPress={() => { setPick(f.goals[0].id); setPick2(f.goals[1].id); setMoveOpen(true); }}><Text style={[T.body, { color: theme.colors.orange }]}>Move between</Text></Pressable>}
          </View>
          <Text style={[T.muted, { marginTop: 6, fontSize: 11 }]}>Goals are labels on this account. Nothing moves at the bank.</Text>
        </GlassCard>
      ) : (
        <GlassCard><Text style={T.muted}>Add a savings account in Settings → Accounts to hold your goals.</Text></GlassCard>
      )}

      {f.goals.map((g) => {
        const [label, color] = STATUS[g.status];
        return (
          <Pressable key={g.id} disabled={compact} onPress={() => router.push(`/goal/${g.id}`)}>
            <GlassCard>
              <View style={[T.row, { justifyContent: 'space-between' }]}>
                <View style={T.row}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colorOf(g.id), marginRight: 8 }} />
                  <Text style={[T.body, { fontFamily: theme.font.bold }]}>{g.name}</Text>
                </View>
                <Text style={{ color, backgroundColor: color + '26', fontFamily: theme.font.bold, fontSize: 11, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, overflow: 'hidden' }}>{label}</Text>
              </View>
              <Text style={[T.body, { marginTop: 6, fontVariant: ['tabular-nums'] }]}>{formatTND(g.saved, { decimals: false })} <Text style={T.muted}>/ {formatTND(g.target, { decimals: false })} TND</Text></Text>
              <ProgressBar value={g.target ? g.saved / g.target : 0} tone={g.status === 'at_risk' ? 'warning' : 'gradient'} />
              <Text style={T.muted}>
                {g.status === 'done' ? 'Reached' : `${formatTND(g.monthly, { decimals: false })}/month${g.finish ? ` · done by ${new Date(g.finish + 'T12:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}` : ''}`}
              </Text>
            </GlassCard>
          </Pressable>
        );
      })}
      <Pressable onPress={() => setNewGoal(true)} style={[T.row, { paddingVertical: 10 }]}>
        <Plus color={theme.colors.muted} size={16} /><Text style={[T.muted, { marginLeft: 6, fontSize: 13 }]}>New goal</Text>
      </Pressable>

      <GoalSheet visible={newGoal} onClose={() => setNewGoal(false)} />
      <AmountSheet visible={assignOpen} onClose={() => setAssignOpen(false)} title="Assign money" hint="Give Not assigned money to a goal." max={Math.max(0, f.unassigned)}
        onSubmit={(amount) => f.actions.relabel({ to: pick!, amount, kind: 'assign' })}>
        <Choice label="To goal" value={pick} options={goalOpts} onChange={setPick} />
      </AmountSheet>
      <AmountSheet visible={moveOpen} onClose={() => setMoveOpen(false)} title="Move between goals" hint="Just relabels money. Nothing moves at the bank." max={from?.saved ?? 0}
        onSubmit={(amount) => f.actions.relabel({ from: pick!, to: pick2!, amount })}>
        <Choice label="From" value={pick} options={goalOpts} onChange={(v) => { setPick(v); if (v === pick2) setPick2(f.goals.find((g) => g.id !== v)?.id ?? null); }} />
        <Choice label="To" value={pick2} options={goalOpts.filter((o) => o.value !== pick)} onChange={setPick2} />
      </AmountSheet>
    </View>
  );
}
