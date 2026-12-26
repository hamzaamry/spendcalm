import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, Tabs, useRouter } from 'expo-router';
import { useFinance } from '../../src/state/FinanceProvider';
import { ChartColumn, House, PieChart, Plus, Target } from 'lucide-react-native';
import { Pressable } from 'react-native';
import { theme } from '../../src/ui/theme';

function PlusButton() {
  const router = useRouter();
  return (
    <Pressable onPress={() => router.push('/add')} accessibilityLabel="Add expense" style={{ top: -10, alignItems: 'center', justifyContent: 'center', flex: 1 }}>
      <LinearGradient colors={[theme.colors.purple, theme.colors.orange]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' }}>
        <Plus color="#fff" size={22} />
      </LinearGradient>
    </Pressable>
  );
}

export default function TabsLayout() {
  const { data } = useFinance();
  if (data.settings.onboarded !== '1') return <Redirect href="/onboarding" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.text,
        tabBarInactiveTintColor: '#8C86B5',
        tabBarLabelStyle: { fontFamily: theme.font.semibold, fontSize: 10 },
        tabBarStyle: { backgroundColor: theme.colors.bg, borderTopColor: 'rgba(255,255,255,0.07)' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color, size }) => <House color={color} size={size} /> }} />
      <Tabs.Screen name="budget" options={{ title: 'Budget', tabBarIcon: ({ color, size }) => <PieChart color={color} size={size} /> }} />
      <Tabs.Screen name="add-tab" options={{ title: '', tabBarButton: () => <PlusButton /> }} />
      <Tabs.Screen name="goals" options={{ title: 'Goals', tabBarIcon: ({ color, size }) => <Target color={color} size={size} /> }} />
      <Tabs.Screen name="insights" options={{ title: 'Insights', tabBarIcon: ({ color, size }) => <ChartColumn color={color} size={size} /> }} />
      <Tabs.Screen name="activity" options={{ href: null }} />
    </Tabs>
  );
}
