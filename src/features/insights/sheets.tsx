import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { newId } from '../../db/repo';
import { parseAmount } from '../../engine/money';
import { useFinance } from '../../state/FinanceProvider';
import { Choice, Field, Sheet, T } from '../../ui/Form';
import { GradientButton } from '../../ui/GradientButton';

/** A challenge typed back from Claude: text + optional rule (category + max amount or max count) for this month. */
export function ChallengeSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const f = useFinance();
  const [text, setText] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [kind, setKind] = useState<'count' | 'amount'>('count');
  const [limit, setLimit] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { if (visible) { setText(''); setCat(null); setLimit(''); setError(''); } }, [visible]);
  const cats = f.data.categories.filter((c) => c.spending && c.id !== 'untracked');

  const save = async () => {
    if (!text.trim()) return setError('Write the challenge, e.g. "Delivery at most 4 times".');
    let maxAmount: number | null = null, maxCount: number | null = null;
    if (cat && limit.trim()) {
      if (kind === 'count') { maxCount = Number.parseInt(limit, 10); if (!(maxCount >= 0)) return setError('Enter a whole number.'); }
      else { maxAmount = parseAmount(limit); if (maxAmount === null) return setError('Enter an amount, e.g. 50'); }
    }
    await f.actions.saveChallenge({ id: newId(), text: text.trim(), categoryId: cat, maxAmount, maxCount, startDate: f.today, endDate: f.period.end });
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text style={T.h2}>New challenge</Text>
      <Text style={T.muted}>Until {f.period.end}. Add a rule if you want the app to track it.</Text>
      <Field label="Challenge" value={text} onChangeText={setText} placeholder="e.g. Delivery at most 4 times" />
      <Choice label="Category (optional)" value={cat} onChange={setCat} options={[{ label: 'None', value: null }, ...cats.map((c) => ({ label: c.name, value: c.id }))]} />
      {cat && (
        <>
          <Choice label="Limit by" value={kind} onChange={setKind} options={[{ label: 'Times', value: 'count' }, { label: 'Amount', value: 'amount' }]} />
          <Field label={kind === 'count' ? 'At most (times)' : 'At most (TND)'} value={limit} onChangeText={setLimit} keyboardType="decimal-pad" placeholder={kind === 'count' ? '4' : '100'} />
        </>
      )}
      {!!error && <Text style={T.error}>{error}</Text>}
      <Text style={{ height: 14 }} />
      <GradientButton label="Save" onPress={save} />
    </Sheet>
  );
}

/** Batch cooking: start date + "before" food estimate per day. */
export function BatchSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const f = useFinance();
  const [start, setStart] = useState('');
  const [before, setBefore] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (visible) {
      setStart(f.data.settings.batch_start ?? f.today);
      const b = Number(f.data.settings.batch_before_per_day);
      setBefore(b ? String(b / 1000) : '');
      setError('');
    }
  }, [visible]);

  const save = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return setError('Date as YYYY-MM-DD');
    const m = parseAmount(before);
    if (m === null) return setError('Enter an amount, e.g. 30');
    await f.actions.setSetting('batch_start', start);
    await f.actions.setSetting('batch_before_per_day', String(m));
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text style={T.h2}>Batch cooking</Text>
      <Text style={T.muted}>Food = Food + Groceries, any account. Coffee isn't counted.</Text>
      <Field label="Started on" value={start} onChangeText={setStart} placeholder="2026-12-26" />
      <Field label="Food per day before (estimate, TND)" value={before} onChangeText={setBefore} keyboardType="decimal-pad" placeholder="30" />
      {!!error && <Text style={T.error}>{error}</Text>}
      <Text style={{ height: 14 }} />
      <GradientButton label="Save" onPress={save} />
    </Sheet>
  );
}
