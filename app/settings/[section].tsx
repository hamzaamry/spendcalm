import { useLocalSearchParams } from 'expo-router';
import { SECTIONS, type SectionKey } from '../../src/features/settings/editors';
import { Header } from '../../src/ui/Form';
import { Screen } from '../../src/ui/Screen';

export default function SettingsSection() {
  const { section } = useLocalSearchParams<{ section: SectionKey }>();
  const entry = SECTIONS[section] ?? SECTIONS.accounts;
  return (
    <Screen scroll>
      <Header title={entry.title} back />
      <entry.C />
    </Screen>
  );
}
