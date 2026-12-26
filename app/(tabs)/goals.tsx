import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { DebtsView } from '../../src/features/goals/DebtsView';
import { GoalsView } from '../../src/features/goals/GoalsView';
import { InvestmentsView } from '../../src/features/goals/InvestmentsView';
import { Header } from '../../src/ui/Form';
import { Screen } from '../../src/ui/Screen';
import { theme } from '../../src/ui/theme';

type Seg = 'goals' | 'investments' | 'debts';

export default function Goals() {
  const [seg, setSeg] = useState<Seg>('goals');
  return (
    <Screen scroll>
      <Header title="Goals & money" />
      <View style={{ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 14, padding: 3, marginBottom: 12 }}>
        {(['goals', 'investments', 'debts'] as Seg[]).map((k) => (
          <Pressable key={k} onPress={() => setSeg(k)} style={{ flex: 1, paddingVertical: 8, borderRadius: 11, alignItems: 'center', backgroundColor: seg === k ? '#fff' : 'transparent' }}>
            <Text style={{ fontFamily: theme.font.bold, fontSize: 13, color: seg === k ? '#1A1033' : theme.colors.text }}>{k[0].toUpperCase() + k.slice(1)}</Text>
          </Pressable>
        ))}
      </View>
      {seg === 'goals' && <GoalsView />}
      {seg === 'investments' && <InvestmentsView />}
      {seg === 'debts' && <DebtsView />}
    </Screen>
  );
}
