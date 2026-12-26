import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { newId } from '../src/db/repo';
import { formatTND } from '../src/engine/money';
import { daysBetween, daysLeft, periodFor } from '../src/engine/period';
import { billsDueBetween, buildPlan, safeToSpend } from '../src/engine/plan';
import { AccountsEditor, BasketsEditor, BillsEditor, CategoriesEditor, IncomesEditor, RoutineEditor, RulesEditor } from '../src/features/settings/editors';
import { GoalsView } from '../src/features/goals/GoalsView';
import { useFinance } from '../src/state/FinanceProvider';
import { T } from '../src/ui/Form';
import { GlassCard } from '../src/ui/GlassCard';
import { GradientButton } from '../src/ui/GradientButton';
import { Screen } from '../src/ui/Screen';
import { theme } from '../src/ui/theme';

const SLIDES = [
  'One number: what you can spend today.',
  'Baskets are labels on your bank money. Nothing moves.',
  'Your goals live in your épargne account.',
  'A month runs from salary to salary.',
];

export default function Onboarding() {
  const f = useFinance();
  const [step, setStep] = useState(0);
  const next = () => setStep((s) => s + 1);
  const everyday = f.data.accounts.filter((a) => a.type === 'everyday');
  const firstAccount = everyday[0]?.id;

  const steps: { title: string; hint?: string; body: React.ReactNode }[] = [
    ...SLIDES.map((t) => ({ title: t, body: null })),
    {
      title: 'Your accounts', hint: 'Enter what each account holds right now.',
      body: (
        <>
          {f.data.accounts.length === 0 && (
            <GradientButton label="Start with Main · Meal card · Savings" onPress={async () => {
              await f.actions.saveAccount({ id: newId(), name: 'Main', type: 'everyday', openingBalance: 0, sort: 0 });
              await f.actions.saveAccount({ id: newId(), name: 'Meal card', type: 'everyday', openingBalance: 0, sort: 1 });
              await f.actions.saveAccount({ id: newId(), name: 'Savings', type: 'savings', openingBalance: 0, sort: 2 });
            }} />
          )}
          <AccountsEditor />
        </>
      ),
    },
    { title: 'Your income', hint: 'e.g. Salary 2,500 on the 25th, meal card 300 on the 1st. You can change these any time.', body: <IncomesEditor /> },
    { title: 'Bills & subscriptions', hint: 'Rent, internet, Netflix… Turn on Auto-pay for direct debits.', body: <BillsEditor /> },
    { title: 'Baskets', hint: 'Money set aside for groceries, clothes, goods… Everything else is Daily money.', body: <><BasketsEditor /><CategoriesEditor /></> },
    {
      title: 'Your goals', hint: 'Goals are labels on your savings account. Say how much of it each goal already has, and how you want to reach it.',
      body: <GoalsView compact />,
    },
    {
      title: 'Your routine', hint: 'Auto entries are logged for you, e.g. coffee and taxi on office days.',
      body: (
        <>
          <RoutineEditor />
          {f.data.rules.length === 0 && firstAccount && (
            <Pressable style={{ marginTop: 12 }} onPress={async () => {
              await f.actions.saveRule({ id: newId(), name: 'Coffee', amount: 3_000, categoryId: 'coffee', accountId: firstAccount, schedule: { kind: 'office_days' }, active: true });
              await f.actions.saveRule({ id: newId(), name: 'Taxi', amount: 8_000, categoryId: 'transport', accountId: firstAccount, schedule: { kind: 'office_days' }, active: true });
            }}>
              <Text style={[T.body, { color: theme.colors.orange }]}>+ Add suggestions: Coffee 3.000 · Taxi 8.000</Text>
            </Pressable>
          )}
          <RulesEditor />
        </>
      ),
    },
    { title: 'Ready', body: <Preview /> },
  ];

  const isLast = step === steps.length - 1;
  const s = steps[step];
  const finish = async () => {
    const income = everyday.reduce((sum, a) => sum + a.openingBalance, 0);
    await f.actions.setSetting('first_period_start', f.today);
    await f.actions.setSetting('first_period_income', String(income));
    await f.actions.setSetting('onboarded', '1');
    router.replace('/');
  };

  return (
    <Screen scroll>
      <View style={[T.row, { justifyContent: 'space-between', marginBottom: 18 }]}>
        <Text style={T.muted}>{step + 1} / {steps.length}</Text>
        {!isLast && <Pressable onPress={next} hitSlop={10}><Text style={T.muted}>Skip</Text></Pressable>}
      </View>
      <Text style={[T.h1, { fontSize: step < SLIDES.length ? 30 : 24, marginTop: step < SLIDES.length ? 80 : 0 }]}>{s.title}</Text>
      {!!s.hint && <Text style={[T.muted, { marginTop: 6, fontSize: 13 }]}>{s.hint}</Text>}
      <View style={{ marginTop: 14 }}>{s.body}</View>
      <View style={{ marginTop: 24, marginBottom: 30 }}>
        <GradientButton label={isLast ? 'Start' : 'Next'} onPress={isLast ? finish : next} />
        {step > 0 && <Pressable onPress={() => setStep(step - 1)} style={{ alignItems: 'center', padding: 12 }}><Text style={T.muted}>Back</Text></Pressable>}
      </View>
    </Screen>
  );
}

function Preview() {
  const { data, today } = useFinance();
  const period = periodFor(today, Number(data.settings.salary_day) || 25);
  const income = data.accounts.filter((a) => a.type === 'everyday').reduce((s, a) => s + a.openingBalance, 0);
  const plan = buildPlan({ income, bills: billsDueBetween(data.bills, today, period.end), savings: 0, debts: 0, baskets: data.baskets });
  const days = daysLeft(today, period);
  const safe = safeToSpend({ dailyBudget: plan.daily, dailySpentBeforeToday: 0, dailySpentToday: 0, basketOverspend: 0, daysLeft: days, periodDays: daysBetween(today, period.end) + 1 });
  return (
    <GlassCard style={{ padding: 18 }}>
      <Text style={T.muted}>You can spend about</Text>
      <Text style={[T.h1, { fontSize: 34, marginVertical: 4, fontVariant: ['tabular-nums'] }]}>{formatTND(safe.allowance)} TND/day</Text>
      <Text style={T.muted}>until {new Date(period.end + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ({days} days). Based on {formatTND(income)} TND in your everyday accounts, minus {formatTND(plan.bills)} of bills due and {formatTND(plan.spending - plan.daily)} in baskets.</Text>
    </GlassCard>
  );
}
