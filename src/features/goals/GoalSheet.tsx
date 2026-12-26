import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { newId } from '../../db/repo';
import { finishDate, suggestMonthly, type Goal, type PlanKind } from '../../engine/goals';
import { formatTND, parseAmount } from '../../engine/money';
import { useFinance } from '../../state/FinanceProvider';
import { Choice, Field, Sheet, T } from '../../ui/Form';
import { GradientButton } from '../../ui/GradientButton';
import { theme } from '../../ui/theme';

const fmtDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
const txt = (m?: number) => (m ? String(m / 1000) : '');

/** Create or edit a goal; shows the effect on today's daily allowance. */
export function GoalSheet({ visible, onClose, goal }: { visible: boolean; onClose: () => void; goal?: Goal & { saved: number; monthlyNow: number } }) {
  const f = useFinance();
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [assign, setAssign] = useState('');
  const [kind, setKind] = useState<PlanKind>('months');
  const [value, setValue] = useState('12');
  const [monthly, setMonthly] = useState('');
  const [monthlyEdited, setMonthlyEdited] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setName(goal?.name ?? ''); setTarget(txt(goal?.target)); setAssign('');
    setKind(goal?.planKind ?? 'months');
    setValue(goal ? (goal.planKind === 'monthly' ? txt(Number(goal.planValue)) : goal.planValue) : '12');
    setMonthly(txt(goal?.monthly)); setMonthlyEdited(!!goal); setError('');
  }, [visible]);

  const saved = (goal?.saved ?? 0) + (parseAmount(assign) ?? 0);
  const targetM = parseAmount(target) ?? 0;
  const planValue = kind === 'monthly' ? String(parseAmount(value) ?? 0) : value;
  const suggested = suggestMonthly({ target: targetM, saved, planKind: kind, planValue, today: f.today });
  const monthlyM = monthlyEdited ? parseAmount(monthly) ?? 0 : suggested;
  const finish = finishDate({ target: targetM, saved, monthly: monthlyM, today: f.today });

  // effect on today's allowance: this month's savings change by (new monthly − old monthly)
  const delta = Math.min(monthlyM, Math.max(0, targetM - saved)) - (goal?.monthlyNow ?? 0);
  const after = f.allowanceIf(f.plan.daily - delta);

  const save = async () => {
    if (!name.trim()) return setError('Give it a name.');
    if (!targetM) return setError('Enter a target, e.g. 2500');
    if (kind === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return setError('Use a date like 2027-06-25.');
    const a = parseAmount(assign) ?? 0;
    if (a > Math.max(0, f.unassigned)) return setError(`Only ${formatTND(Math.max(0, f.unassigned))} is not assigned.`);
    await f.actions.saveGoal({
      id: goal?.id ?? newId(), name: name.trim(), icon: goal?.icon ?? 'target', target: targetM, planKind: kind, planValue,
      monthly: monthlyM, startDate: goal?.startDate ?? f.today, paused: goal?.paused ?? false, sort: goal?.sort ?? f.goals.length,
    }, a);
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text style={T.h2}>{goal ? 'Edit goal' : 'New goal'}</Text>
      <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. MacBook" />
      <Field label="Target (TND)" value={target} onChangeText={setTarget} keyboardType="decimal-pad" placeholder="0.000" />
      {f.unassigned > 0 && <Field label={`Already saved, from Not assigned (${formatTND(f.unassigned)} free)`} value={assign} onChangeText={setAssign} keyboardType="decimal-pad" placeholder="0.000" />}
      <Choice label="Plan" value={kind} onChange={(k) => { setKind(k); setValue(k === 'months' ? '12' : k === 'date' ? '' : ''); setMonthlyEdited(false); }}
        options={[{ label: 'Over a period', value: 'months' }, { label: 'By a date', value: 'date' }, { label: 'Per month', value: 'monthly' }]} />
      {kind === 'months' && <Field label="Number of months" value={value} onChangeText={(t) => { setValue(t.replace(/\D/g, '')); setMonthlyEdited(false); }} keyboardType="number-pad" />}
      {kind === 'date' && <Field label="Done by (YYYY-MM-DD)" value={value} onChangeText={(t) => { setValue(t); setMonthlyEdited(false); }} placeholder="2027-06-25" autoCapitalize="none" />}
      {kind === 'monthly' && <Field label="Per month (TND)" value={value} onChangeText={(t) => { setValue(t); setMonthlyEdited(false); }} keyboardType="decimal-pad" />}
      {kind !== 'monthly' && (
        <Field label="Monthly contribution (suggested, editable)" value={monthlyEdited ? monthly : txt(suggested)} keyboardType="decimal-pad"
          onChangeText={(t) => { setMonthly(t); setMonthlyEdited(true); }} />
      )}
      <Text style={[T.muted, { marginTop: 8 }]}>{finish ? `Done by ${fmtDate(finish)}` : 'Set a monthly amount to see a finish date.'}</Text>
      {targetM > 0 && delta !== 0 && (
        <Text style={[T.body, { marginTop: 6, color: theme.colors.orange }]}>Daily ~{formatTND(f.safe.allowance, { decimals: false })} → ~{formatTND(after, { decimals: false })} TND/day</Text>
      )}
      {!!error && <Text style={T.error}>{error}</Text>}
      <Text style={{ height: 14 }} />
      <GradientButton label="Save goal" onPress={save} />
    </Sheet>
  );
}
