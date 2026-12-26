import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { newId } from '../../db/repo';
import { formatTND, parseAmount } from '../../engine/money';
import { addDays } from '../../engine/period';
import { useFinance } from '../../state/FinanceProvider';
import { Choice, Field, Sheet, T } from '../../ui/Form';
import { GlassCard } from '../../ui/GlassCard';
import { GradientButton } from '../../ui/GradientButton';
import { theme } from '../../ui/theme';
import { AmountSheet } from './AmountSheet';

const TYPES = ['SICAV', 'Gold', 'Stocks', 'Other'].map((t) => ({ label: t, value: t }));
type Action = 'value' | 'contribution' | 'withdrawal' | null;
const pct = (gain: number, base: number) => (base > 0 ? `${gain >= 0 ? '+' : ''}${((gain / base) * 100).toFixed(1)}%` : '');

export function InvestmentsView() {
  const f = useFinance();
  const everyday = f.accounts.filter((a) => a.type === 'everyday');
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState('SICAV');
  const [monthly, setMonthly] = useState('');
  const [start, setStart] = useState('');
  const [error, setError] = useState('');
  const [selId, setSelId] = useState<string | null>(null);
  const [action, setAction] = useState<Action>(null);
  const [account, setAccount] = useState(everyday[0]?.id ?? '');
  const sel = f.investments.find((i) => i.id === selId);
  const total = f.investments.reduce((s, i) => s + i.value, 0);
  const totalGain = f.investments.reduce((s, i) => s + i.gain, 0);

  const save = async () => {
    if (!name.trim()) return setError('Give it a name.');
    const m = monthly.trim() ? parseAmount(monthly) : 0;
    const s = start.trim() ? parseAmount(start) : 0;
    if (m === null || s === null) return setError('Enter an amount, e.g. 12.500');
    const id = newId();
    await f.actions.saveInvestment({ id, name: name.trim(), type, monthly: m });
    if (s > 0) await f.actions.investmentEntry({ investmentId: id, kind: 'contribution', amount: s, today: addDays(f.period.start, -1) }); // already invested: no account movement, dated before this period so it isn't this month's contribution
    setAdding(false);
  };

  return (
    <View>
      <GlassCard>
        <Text style={T.muted}>Investments</Text>
        <Text style={[T.h1, { fontVariant: ['tabular-nums'] }]}>{formatTND(total, { decimals: false })} <Text style={[T.muted, { fontSize: 13 }]}>TND</Text></Text>
        {f.investments.length > 0 && <Text style={{ color: totalGain >= 0 ? theme.colors.positive : theme.colors.warning, fontFamily: theme.font.semibold }}>{totalGain >= 0 ? '+' : '−'}{formatTND(Math.abs(totalGain))} {pct(totalGain, total - totalGain)}</Text>}
        <Text style={[T.muted, { marginTop: 4, fontSize: 11 }]}>Values are what you type in. No live prices.</Text>
      </GlassCard>
      {f.investments.map((i) => (
        <Pressable key={i.id} onPress={() => setSelId(i.id)}>
          <GlassCard>
            <View style={[T.row, { justifyContent: 'space-between' }]}>
              <View><Text style={[T.body, { fontFamily: theme.font.bold }]}>{i.name}</Text><Text style={T.muted}>{i.type}{i.monthly ? ` · ${formatTND(i.monthly, { decimals: false })}/month` : ''}</Text></View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[T.body, { fontVariant: ['tabular-nums'] }]}>{formatTND(i.value)}</Text>
                <Text style={{ fontSize: 12, color: i.gain >= 0 ? theme.colors.positive : theme.colors.warning, fontFamily: theme.font.medium }}>{i.gain >= 0 ? '+' : '−'}{formatTND(Math.abs(i.gain))} {pct(i.gain, i.contributed)}</Text>
              </View>
            </View>
          </GlassCard>
        </Pressable>
      ))}
      <Pressable onPress={() => { setName(''); setType('SICAV'); setMonthly(''); setStart(''); setError(''); setAdding(true); }} style={[T.row, { paddingVertical: 10 }]}>
        <Plus color={theme.colors.muted} size={16} /><Text style={[T.muted, { marginLeft: 6, fontSize: 13 }]}>Add investment</Text>
      </Pressable>

      <Sheet visible={adding} onClose={() => setAdding(false)}>
        <Text style={T.h2}>Add investment</Text>
        <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Index fund" />
        <Choice label="Type" value={type} onChange={setType} options={TYPES} />
        <Field label="Already invested (TND, optional)" value={start} onChangeText={setStart} keyboardType="decimal-pad" placeholder="0.000" />
        <Field label="Monthly contribution (optional, counted in Savings)" value={monthly} onChangeText={setMonthly} keyboardType="decimal-pad" placeholder="0.000" />
        {!!error && <Text style={T.error}>{error}</Text>}
        <Text style={{ height: 14 }} />
        <GradientButton label="Save" onPress={save} />
      </Sheet>

      <Sheet visible={!!sel && !action} onClose={() => setSelId(null)}>
        {sel && (
          <>
            <Text style={T.h2}>{sel.name}</Text>
            <Text style={T.muted}>Value {formatTND(sel.value)} · put in {formatTND(sel.contributed)}</Text>
            {[['Update value', 'value'], ['Add money', 'contribution'], ['Take money out', 'withdrawal']].map(([l, a]) => (
              <Pressable key={a} onPress={() => setAction(a as Action)} style={{ paddingVertical: 14, borderBottomWidth: 1, borderColor: theme.colors.glassBorder }}><Text style={T.body}>{l}</Text></Pressable>
            ))}
            <Pressable onPress={async () => { await f.actions.archive('investments', sel.id); setSelId(null); }} style={{ paddingVertical: 14 }}><Text style={T.muted}>Archive</Text></Pressable>
          </>
        )}
      </Sheet>
      <AmountSheet visible={!!sel && !!action} onClose={() => { setAction(null); setSelId(null); }}
        title={action === 'value' ? 'Current value' : action === 'contribution' ? 'Add money' : 'Take money out'}
        initial={action === 'value' ? sel?.value : undefined} max={action === 'withdrawal' ? sel?.value : undefined}
        hint={action === 'value' ? 'Type what it is worth today.' : action === 'withdrawal' ? 'Added to this month\'s spending money.' : undefined}
        onSubmit={(amount) => f.actions.investmentEntry({ investmentId: sel!.id, kind: action!, amount, accountId: action === 'value' ? undefined : account })}>
        {action !== 'value' && <Choice label={action === 'contribution' ? 'From' : 'To'} value={account} onChange={setAccount} options={everyday.map((a) => ({ label: a.name, value: a.id }))} />}
      </AmountSheet>
    </View>
  );
}
