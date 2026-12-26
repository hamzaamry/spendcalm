import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, Text } from 'react-native';
import { SECTIONS, type SectionKey } from '../../src/features/settings/editors';
import { Header, T } from '../../src/ui/Form';
import { GlassCard } from '../../src/ui/GlassCard';
import { Screen } from '../../src/ui/Screen';
import { theme } from '../../src/ui/theme';

export default function Settings() {
  return (
    <Screen scroll>
      <Header title="Settings" back />
      {(Object.keys(SECTIONS) as SectionKey[]).map((k) => (
        <Pressable key={k} onPress={() => router.push(`/settings/${k}`)}>
          <GlassCard style={[T.row, { justifyContent: 'space-between', paddingVertical: 16 }]}>
            <Text style={T.body}>{SECTIONS[k].title}</Text>
            <ChevronRight color={theme.colors.muted} size={18} />
          </GlassCard>
        </Pressable>
      ))}
    </Screen>
  );
}
