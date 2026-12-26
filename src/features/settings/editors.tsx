import { AboutPage } from './about';
import { SystemEditor } from './system';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatTND, parseAmount, parseBalance, toInput } from '../../engine/money';
import { newId } from '../../db/repo';
import { useFinance } from '../../state/FinanceProvider';
import { Choice, DAYS, Field, Sheet, SwitchRow, T, toOptions } from '../../ui/Form';
import { GlassCard } from '../../ui/GlassCard';
import { GradientButton } from '../../ui/GradientButton';
import { OncePressable } from '../../ui/Once';
import { Pill } from '../../ui/Pill';
import { AddRow } from '../../ui/AddRow';

type Draft = Record<string, any>;
type FieldDef =
  | { key: string; label: string; kind: 'text' | 'amount' | 'balance' | 'day' | 'switch' | 'account' | 'basket' | 'category' | 'schedule' }
  | { key: string; label: string; kind: 'select'; options: { label: string; value: string }[] };

const AMOUNT_ERROR = 'Enter an amount, e.g. 12.500';

/** List + add/edit sheet + archive for one entity type. */
function EntityEditor<Item extends { id: string }>(p: {
  title: string; addLabel: string; items: Item[]; fields: FieldDef[];
  blank: () => Draft; row: (i: Item) => { title: string; sub?: string; amount?: number };
  save: (d: Draft) => Promise<unknown>; remove: (id: string) => Promise<unknown>; removeLabel?: string;
}) {
  const f = useFinance();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const set = (k: string, v: unknown) => setDraft((d) => ({ ...d, [k]: v }));
  const amountKeys = p.fields.filter((x) => x.kind === 'amount' || x.kind === 'balance').map((x) => x.key);

  const open = (item?: Item) => {
    const d: Draft = item ? { ...item } : p.blank();
    for (const k of amountKeys) d[k] = toInput(d[k]);
    setError('');
    setDraft(d);
  };
  const submit = async () => {
    if (!draft) return;
    const out: Draft = { ...draft };
    if (!String(out.name ?? '').trim()) return setError('Give it a name.');
    out.name = String(out.name).trim();
    for (const fd of p.fields) {
      if (fd.kind === 'amount') {
        const m = parseAmount(String(out[fd.key] ?? ''));
        if (m === null) return setError(AMOUNT_ERROR);
        out[fd.key] = m;
      } else if (fd.kind === 'balance') {
        const t = String(out[fd.key] ?? '').trim();
        const m = t === '' ? 0 : parseBalance(t);
        if (m === null) return setError(AMOUNT_ERROR);
        out[fd.key] = m;
      } else if (fd.kind === 'account' && !out[fd.key]) return setError('Pick an account.');
      else if (fd.kind === 'category' && !out[fd.key]) return setError('Pick a category.');
    }
    await p.save(out);
    setDraft(null);
  };

  const field = (fd: FieldDef) => {
    const v = draft![fd.key];
    switch (fd.kind) {
      case 'text': return <Field key={fd.key} label={fd.label} value={v ?? ''} onChangeText={(t) => set(fd.key, t)} />;
      case 'amount': case 'balance':
        return <Field key={fd.key} label={fd.label} value={v ?? ''} onChangeText={(t) => set(fd.key, t)} keyboardType={fd.kind === 'amount' ? 'decimal-pad' : 'numbers-and-punctuation'} placeholder="0.000" />;
      case 'day':
        return <View key={fd.key}><Choice label={fd.label} value={v} options={DAYS} onChange={(x) => set(fd.key, x)} /><Text style={T.muted}>If a month is shorter, the last day is used.</Text></View>;
      case 'switch': return <SwitchRow key={fd.key} label={fd.label} value={!!v} onChange={(x) => set(fd.key, x)} />;
      case 'select': return <Choice key={fd.key} label={fd.label} value={v} options={fd.options} onChange={(x) => set(fd.key, x)} />;
      case 'account':
        return <Choice key={fd.key} label={fd.label} value={v ?? null} options={toOptions(f.everyday)} onChange={(x) => set(fd.key, x)} />;
      case 'basket':
        return <Choice key={fd.key} label={fd.label} value={v ?? null} options={[{ label: 'Daily', value: null }, ...toOptions(f.data.baskets)]} onChange={(x) => set(fd.key, x)} />;
      case 'category':
        return <Choice key={fd.key} label={fd.label} value={v ?? null} options={toOptions(f.spendCategories)} onChange={(x) => set(fd.key, x)} />;
      case 'schedule': {
        const sch = v ?? { kind: 'office_days' };
        return (
          <View key={fd.key}>
            <Choice label={fd.label} value={sch.kind} options={[{ label: 'Office days', value: 'office_days' }, { label: 'Monthly', value: 'monthly' }]}
              onChange={(k) => set(fd.key, k === 'monthly' ? { kind: 'monthly', day: 1 } : { kind: 'office_days' })} />
            {sch.kind === 'monthly' && <Choice label="Day of month" value={sch.day} options={DAYS} onChange={(d) => set(fd.key, { kind: 'monthly', day: d })} />}
          </View>
        );
      }
    }
  };

  return (
    <View>
      <Text style={T.h2}>{p.title}</Text>
      {p.items.map((i) => {
        const r = p.row(i);
        return (
          <Pressable key={i.id} onPress={() => open(i)}>
            <GlassCard style={[T.row, { justifyContent: 'space-between' }]}>
              <View style={{ flex: 1 }}>
                <Text style={T.body}>{r.title}</Text>
                {!!r.sub && <Text style={T.muted}>{r.sub}</Text>}
              </View>
              {r.amount !== undefined && <Text style={[T.body, { fontVariant: ['tabular-nums'] }]}>{formatTND(r.amount)}</Text>}
            </GlassCard>
          </Pressable>
        );
      })}
      <AddRow label={p.addLabel} onPress={() => open()} />
      <Sheet visible={!!draft} onClose={() => setDraft(null)}>
        {draft && (
          <>
            {p.fields.map(field)}
            {!!error && <Text style={T.error}>{error}</Text>}
            <View style={{ height: 16 }} />
            <GradientButton label="Save" onPress={submit} />
            {p.items.some((i) => i.id === draft.id) && (
              <OncePressable onPress={async () => { await p.remove(draft.id); setDraft(null); }} style={{ alignItems: 'center', padding: 12 }}>
                <Text style={T.muted}>{p.removeLabel ?? 'Archive'}</Text>
              </OncePressable>
            )}
          </>
        )}
      </Sheet>
    </View>
  );
}

const ord = (d: number) => d + ([1, 21, 31].includes(d) ? 'st' : [2, 22].includes(d) ? 'nd' : [3, 23].includes(d) ? 'rd' : 'th');

export function AccountsEditor() {
  const { data, actions } = useFinance();
  // the field is the live balance; what's stored is the opening balance that makes it true
  const moved = (id: string) => data.movements[id] ?? 0;
  return (
    <EntityEditor title="Accounts" addLabel="Add account" items={data.accounts.map((a) => ({ ...a, balance: a.openingBalance + moved(a.id) }))}
      fields={[{ key: 'name', label: 'Name', kind: 'text' },
        { key: 'type', label: 'Type', kind: 'select', options: [{ label: 'Everyday', value: 'everyday' }, { label: 'Savings', value: 'savings' }] },
        { key: 'balance', label: 'Current balance (TND)', kind: 'balance' }]}
      blank={() => ({ id: newId(), name: '', type: 'everyday', balance: 0, sort: data.accounts.length })}
      row={(a) => ({ title: a.name, sub: a.type === 'savings' ? 'Savings' : 'Everyday', amount: a.balance })}
      save={({ balance, openingBalance, ...d }) => actions.saveAccount({ ...d, openingBalance: balance - moved(d.id) } as any)} remove={(id) => actions.archive('accounts', id)} />
  );
}

export function IncomesEditor() {
  const { data, actions, everyday } = useFinance();
  return (
    <EntityEditor title="Monthly income" addLabel="Add income" items={data.incomes}
      fields={[{ key: 'name', label: 'Name', kind: 'text' }, { key: 'amount', label: 'Amount (TND)', kind: 'amount' },
        { key: 'day', label: 'Arrives on day', kind: 'day' }, { key: 'accountId', label: 'Into account', kind: 'account' }]}
      blank={() => ({ id: newId(), name: '', day: 25, accountId: everyday[0]?.id })}
      row={(s) => ({ title: s.name, sub: `On the ${ord(s.day)} · ${data.accounts.find((a) => a.id === s.accountId)?.name ?? ''}`, amount: s.amount })}
      save={(d) => actions.saveIncome(d as any)} remove={(id) => actions.archive('income_sources', id)} />
  );
}

export function BillsEditor() {
  const { data, actions, everyday } = useFinance();
  return (
    <EntityEditor title="Bills & subscriptions" addLabel="Add bill" items={data.bills}
      fields={[{ key: 'name', label: 'Name', kind: 'text' }, { key: 'amount', label: 'Amount (TND)', kind: 'amount' },
        { key: 'dueDay', label: 'Due on day', kind: 'day' }, { key: 'accountId', label: 'Paid from', kind: 'account' },
        { key: 'isSub', label: 'Subscription', kind: 'switch' }, { key: 'autopay', label: 'Auto-pay (taken automatically)', kind: 'switch' }]}
      blank={() => ({ id: newId(), name: '', dueDay: 1, accountId: everyday[0]?.id, isSub: false, autopay: false, active: true })}
      row={(b) => ({ title: b.name, sub: `Due the ${ord(b.dueDay)}${b.isSub ? ' · Subscription' : ''}${b.autopay ? ' · Auto' : ''}`, amount: b.amount })}
      save={(d) => actions.saveBill({ ...(d as any), active: true })} remove={(id) => actions.archive('bills', id)} />
  );
}

export function BasketsEditor() {
  const { data, actions } = useFinance();
  return (
    <EntityEditor title="Baskets" addLabel="Add basket" items={data.baskets}
      fields={[{ key: 'name', label: 'Name', kind: 'text' }, { key: 'budget', label: 'Monthly budget (TND)', kind: 'amount' }]}
      blank={() => ({ id: newId(), name: '', sort: data.baskets.length })}
      row={(b) => ({ title: b.name, amount: b.budget })}
      save={(d) => actions.saveBasket(d as any)} remove={(id) => actions.archive('baskets', id)} />
  );
}

export function RulesEditor() {
  const { data, actions, everyday } = useFinance();
  return (
    <EntityEditor title="Auto entries" addLabel="Add auto entry" items={data.rules} removeLabel="Delete"
      fields={[{ key: 'name', label: 'Name', kind: 'text' }, { key: 'amount', label: 'Amount (TND)', kind: 'amount' },
        { key: 'categoryId', label: 'Category', kind: 'category' }, { key: 'accountId', label: 'Account', kind: 'account' },
        { key: 'schedule', label: 'When', kind: 'schedule' }, { key: 'active', label: 'Active', kind: 'switch' }]}
      blank={() => ({ id: newId(), name: '', schedule: { kind: 'office_days' }, active: true, accountId: everyday[0]?.id })}
      row={(r) => ({ title: r.name, sub: `${r.schedule.kind === 'office_days' ? 'Office days' : `Monthly on the ${ord(r.schedule.day)}`}${r.active ? '' : ' · Paused'}`, amount: r.amount })}
      save={(d) => actions.saveRule(d as any)} remove={(id) => actions.deleteRule(id)} />
  );
}

/** Map each spending category to Daily or a basket; add new categories. */
export function CategoriesEditor() {
  const { data, actions, spendCategories: cats } = useFinance();
  const [name, setName] = useState('');
  const opts = [{ label: 'Daily', value: null as string | null }, ...toOptions(data.baskets)];
  return (
    <View>
      <Text style={T.h2}>Categories</Text>
      <Text style={[T.muted, { marginBottom: 8 }]}>Each category counts against Daily money or a basket.</Text>
      {cats.map((c) => (
        <GlassCard key={c.id}>
          <View style={[T.row, { justifyContent: 'space-between', marginBottom: 6 }]}>
            <Text style={T.body}>{c.name}</Text>
            <Pressable onPress={() => actions.archive('categories', c.id)} hitSlop={8}><Text style={T.muted}>Archive</Text></Pressable>
          </View>
          <View style={T.wrap}>
            {opts.map((o) => <Pill key={String(o.value)} label={o.label} active={c.basketId === o.value} onPress={() => actions.saveCategory({ ...c, basketId: o.value })} />)}
          </View>
        </GlassCard>
      ))}
      <View style={[T.row, { marginTop: 4 }]}>
        <View style={{ flex: 1, marginRight: 8 }}><Field label="New category" value={name} onChangeText={setName} placeholder="e.g. Gifts" /></View>
        <View style={{ marginTop: 26 }}>
          <GradientButton label="Add" disabled={!name.trim()} onPress={async () => {
            await actions.saveCategory({ id: newId(), name: name.trim(), icon: 'circle', basketId: null, kind: 'expense', spending: true, sort: 50 } as any);
            setName('');
          }} />
        </View>
      </View>
    </View>
  );
}

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Salary day (month boundary) and office days. */
export function RoutineEditor() {
  const { data, actions } = useFinance();
  const salaryDay = Number(data.settings.salary_day) || 25;
  const office: number[] = JSON.parse(data.settings.office_days || '[]');
  return (
    <View>
      <Text style={T.h2}>Month & routine</Text>
      <Choice label="My month starts on day (salary day)" value={salaryDay} options={DAYS} onChange={(d) => actions.setSetting('salary_day', String(d))} />
      <Text style={T.muted}>If a month is shorter, the last day is used.</Text>
      <Text style={T.label}>Office days (auto entries like coffee and taxi run on these)</Text>
      <View style={T.wrap}>
        {WEEK.map((w, i) => {
          const d = i + 1, on = office.includes(d);
          return <Pill key={w} label={w} active={on} onPress={() => actions.setSetting('office_days', JSON.stringify(on ? office.filter((x) => x !== d) : [...office, d].sort()))} />;
        })}
      </View>
    </View>
  );
}

export const SECTIONS = {
  accounts: { title: 'Accounts', C: AccountsEditor },
  incomes: { title: 'Income', C: IncomesEditor },
  bills: { title: 'Bills & subscriptions', C: BillsEditor },
  baskets: { title: 'Baskets', C: BasketsEditor },
  categories: { title: 'Categories', C: CategoriesEditor },
  rules: { title: 'Auto entries', C: RulesEditor },
  routine: { title: 'Month & routine', C: RoutineEditor },
  system: { title: 'Reminders, lock & backup', C: SystemEditor },
  about: { title: 'About', C: AboutPage },
} as const;
export type SectionKey = keyof typeof SECTIONS;
