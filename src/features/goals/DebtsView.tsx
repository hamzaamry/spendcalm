import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { newId } from '../../db/repo';
import type { Debt } from '../../engine/debts';
import { formatTND, parseAmount } from '../../engine/money';
import { useFinance } from '../../state/FinanceProvider';
import { Choice, Field, Sheet, SwitchRow, T } from '../../ui/Form';
import { GlassCard } from '../../ui/GlassCard';
import { GradientButton } from '../../ui/GradientButton';
import { ProgressBar } from '../../ui/ProgressBar';
import { theme } from '../../ui/theme';
import { AmountSheet } from './AmountSheet';

const SCHED = [{ label: 'No schedule', value: 'none' }, { label: 'Next month', value: 'next' }, { label: 'Over 3 months', value: '3' }, { label: 'Over 6 months', value: '6' }];
const toSchedule = (v: string): Debt['schedule'] => (v === 'none' ? { kind: 'none' } : v === 'next' ? { kind: 'next' } : { kind: 'months', n: Number(v) });

export function DebtsView() {
  const f = useFinance();
  const everyday = f.accounts.filter((a) => a.type === 'everyday');
  const accOpts = everyday.map((a) => ({ label: a.name, value: a.id }));
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<'owe' | 'owed'>('owe');
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState('');
  const [account, setAccount] = useState(everyday[0]?.id ?? '');
  const [sched, setSched] = useState('next');
  const [lock, setLock] = useState(true);
  const [error, setError] = useState('');
  const [repayId, setRepayId] = useState<string | null>(null);
  const repaying = f.debts.find((d) => d.id === repayId);

  const iOwe = f.debts.filter((d) => d.kind !== 'owed').reduce((s, d) => s + d.remaining, 0);
  const owedToMe = f.debts.filter((d) => d.kind === 'owed').reduce((s, d) => s + d.remaining, 0);

  const save = async () => {
    const m = parseAmount(amount);
    if (!person.trim()) return setError('Who is it with?');
    if (m === null) return setError('Enter an amount, e.g. 12.500');
    await f.actions.addDebt({ id: newId(), kind, person: person.trim(), goalId: null, amount: m, accountId: account, lock: kind === 'owe' && lock, schedule: kind === 'owe' ? toSchedule(sched) : { kind: 'none' }, startDate: f.today });
    setAdding(false);
  };
  const open = () => { setKind('owe'); setPerson(''); setAmount(''); setSched('next'); setLock(true); setError(''); setAdding(true); };

  return (
    <View>
      <View style={T.row}>
        <GlassCard style={{ flex: 1, marginRight: 8 }}><Text style={T.muted}>I owe</Text><Text style={[T.h1, { fontSize: 20, fontVariant: ['tabular-nums'] }]}>{formatTND(iOwe, { decimals: false })}</Text></GlassCard>
        <GlassCard style={{ flex: 1 }}><Text style={T.muted}>Owed to me</Text><Text style={[T.h1, { fontSize: 20, color: theme.colors.positive, fontVariant: ['tabular-nums'] }]}>{formatTND(owedToMe, { decimals: false })}</Text></GlassCard>
      </View>
      {f.debts.length === 0 && <Text style={[T.muted, { marginVertical: 10 }]}>No debts. To borrow from one of your goals, open the goal and tap Borrow.</Text>}
      {f.debts.map((d) => (
        <Pressable key={d.id} onPress={() => setRepayId(d.id)}>
          <GlassCard>
            <View style={[T.row, { justifyContent: 'space-between' }]}>
              <Text style={[T.body, { fontFamily: theme.font.bold }]}>{d.kind === 'self' ? `From ${d.person}` : d.kind === 'owe' ? `To ${d.person}` : `${d.person} owes me`}</Text>
              <Text style={[T.body, { fontVariant: ['tabular-nums'], color: d.kind === 'owed' ? theme.colors.positive : theme.colors.text }]}>{formatTND(d.remaining)}</Text>
            </View>
            <ProgressBar value={d.amount ? d.paidTotal / d.amount : 0} />
            <Text style={T.muted}>
              {formatTND(d.paidTotal, { decimals: false })} of {formatTND(d.amount, { decimals: false })} paid back
              {d.due > 0 ? ` · ${formatTND(d.due)} due this month` : d.remaining === 0 ? ' · settled' : ''}{d.lock && d.kind !== 'owed' ? ' · in budget' : ''}
            </Text>
          </GlassCard>
        </Pressable>
      ))}
      <Pressable onPress={open} style={[T.row, { paddingVertical: 10 }]}><Plus color={theme.colors.muted} size={16} /><Text style={[T.muted, { marginLeft: 6, fontSize: 13 }]}>Add debt</Text></Pressable>

      <Sheet visible={adding} onClose={() => setAdding(false)}>
        <Text style={T.h2}>Add debt</Text>
        <Choice value={kind} onChange={setKind} options={[{ label: 'I owe someone', value: 'owe' }, { label: 'Someone owes me', value: 'owed' }]} />
        <Field label="Person" value={person} onChangeText={setPerson} placeholder="Name" />
        <Field label="Amount (TND)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.000" />
        <Choice label={kind === 'owe' ? 'Money went into' : 'Money came from'} value={account} onChange={setAccount} options={accOpts} />
        {kind === 'owe' ? (
          <>
            <Choice label="Pay back" value={sched} onChange={setSched} options={SCHED} />
            {sched !== 'none' && <SwitchRow label="Keep repayments in my budget" value={lock} onChange={setLock} />}
            <Text style={[T.muted, { marginTop: 6 }]}>The borrowed money is added to this month's spending money.</Text>
          </>
        ) : <Text style={[T.muted, { marginTop: 6 }]}>Lent money comes out of this month's spending money until it's paid back.</Text>}
        {!!error && <Text style={T.error}>{error}</Text>}
        <Text style={{ height: 14 }} />
        <GradientButton label="Save" onPress={save} />
      </Sheet>

      <AmountSheet visible={!!repaying} onClose={() => setRepayId(null)} max={repaying?.remaining} initial={repaying?.due || undefined}
        title={repaying?.kind === 'owed' ? `${repaying.person} paid back` : 'Record a repayment'} submitLabel="Record"
        onSubmit={(amt) => repaying && f.actions.repayDebt({ debt: repaying, amount: amt, accountId: account, savingsId: f.savingsAccount?.id, date: f.today })}>
        <Choice label={repaying?.kind === 'owed' ? 'Into' : 'From'} value={account} onChange={setAccount} options={accOpts} />
        {repaying && repaying.remaining === 0 && <Text style={T.muted}>Already settled.</Text>}
        {repaying && (
          <Pressable onPress={async () => { await f.actions.archive('debts', repaying.id); setRepayId(null); }} style={{ alignItems: 'center', paddingTop: 12 }}>
            <Text style={T.muted}>Remove this debt</Text>
          </Pressable>
        )}
      </AmountSheet>
    </View>
  );
}
