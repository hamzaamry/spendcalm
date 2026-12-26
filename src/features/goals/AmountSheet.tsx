import { useEffect, useState, type ReactNode } from 'react';
import { Text } from 'react-native';
import { formatTND, parseAmount } from '../../engine/money';
import { Field, Sheet, T } from '../../ui/Form';
import { GradientButton } from '../../ui/GradientButton';

/** Ask for one amount (≤ max when given), with optional extra pickers above the button. */
export function AmountSheet(p: {
  visible: boolean; onClose: () => void; title: string; hint?: string; max?: number; initial?: number;
  label?: string; children?: ReactNode; submitLabel?: string; onSubmit: (amount: number) => Promise<void> | void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { if (p.visible) { setText(p.initial ? String(p.initial / 1000) : ''); setError(''); } }, [p.visible]);
  const submit = async () => {
    const m = parseAmount(text);
    if (m === null) return setError('Enter an amount, e.g. 12.500');
    if (p.max !== undefined && m > p.max) return setError(`That's more than the ${formatTND(p.max)} available.`);
    await p.onSubmit(m);
    p.onClose();
  };
  return (
    <Sheet visible={p.visible} onClose={p.onClose}>
      <Text style={T.h2}>{p.title}</Text>
      {!!p.hint && <Text style={T.muted}>{p.hint}</Text>}
      <Field label={p.label ?? 'Amount (TND)'} value={text} onChangeText={setText} keyboardType="decimal-pad" placeholder="0.000" />
      {p.max !== undefined && <Text style={[T.muted, { marginTop: 4 }]}>Available: {formatTND(p.max)}</Text>}
      {p.children}
      {!!error && <Text style={T.error}>{error}</Text>}
      <Text style={{ height: 14 }} />
      <GradientButton label={p.submitLabel ?? 'Save'} onPress={submit} />
    </Sheet>
  );
}
