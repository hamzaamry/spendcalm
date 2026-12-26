import { useState } from 'react';
import { DebtsView } from '../../src/features/goals/DebtsView';
import { GoalsView } from '../../src/features/goals/GoalsView';
import { InvestmentsView } from '../../src/features/goals/InvestmentsView';
import { Header } from '../../src/ui/Form';
import { Screen } from '../../src/ui/Screen';
import { Segmented } from '../../src/ui/Segmented';

type Seg = 'goals' | 'investments' | 'debts';

export default function Goals() {
  const [seg, setSeg] = useState<Seg>('goals');
  return (
    <Screen scroll>
      <Header title="Goals & money" />
      <Segmented value={seg} options={['goals', 'investments', 'debts']} onChange={setSeg} style={{ marginBottom: 12 }} />
      {seg === 'goals' && <GoalsView />}
      {seg === 'investments' && <InvestmentsView />}
      {seg === 'debts' && <DebtsView />}
    </Screen>
  );
}
