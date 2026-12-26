import { Pressable, Text, View } from 'react-native';
import { formatTND } from '../engine/money';
import type { Tx } from '../engine/plan';
import { useFinance } from '../state/FinanceProvider';
import { CatIcon } from './CatIcon';
import { T } from './Form';
import { theme } from './theme';

export function TxRow({ tx, onPress, onLongPress }: { tx: Tx; onPress?: () => void; onLongPress?: () => void }) {
  const { data } = useFinance();
  const cat = data.categories.find((c) => c.id === tx.categoryId);
  const acc = (id?: string) => data.accounts.find((a) => a.id === id)?.name ?? '';
  const title = tx.type === 'transfer' ? `${acc(tx.accountId)} → ${acc(tx.toAccountId)}`
    : tx.type === 'income' ? data.incomes.find((s) => s.id === tx.incomeId)?.name ?? tx.note ?? 'Income'
    : tx.source === 'bill' || tx.source === 'auto' ? tx.note ?? cat?.name ?? '' : cat?.name ?? 'Expense';
  const sub = [tx.type === 'transfer' ? 'Transfer' : acc(tx.accountId), tx.source === 'auto' && (tx.status === 'pending' ? 'Auto · pending' : 'Auto'), tx.source === 'bill' && 'Bill', tx.source !== 'auto' && tx.source !== 'bill' && tx.note].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} style={[T.row, { paddingVertical: 8 }]}>
      <CatIcon name={tx.type === 'transfer' ? 'arrow-left-right' : tx.type === 'income' ? 'wallet' : cat?.icon} />
      <View style={{ flex: 1, marginLeft: 10 }}>
        <Text style={T.body} numberOfLines={1}>{title}</Text>
        {!!sub && <Text style={T.muted} numberOfLines={1}>{sub}</Text>}
      </View>
      <Text style={[T.body, { fontFamily: theme.font.bold, fontVariant: ['tabular-nums'], color: tx.type === 'income' ? theme.colors.positive : tx.type === 'transfer' ? theme.colors.muted : theme.colors.text }]}>
        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : ''}{formatTND(tx.amount)}
      </Text>
    </Pressable>
  );
}
