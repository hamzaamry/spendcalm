import { ArrowLeftRight, CalendarCheck, CircleHelp, HandCoins, PiggyBank, Car, Circle, CircleEllipsis, Coffee, HeartPulse, Package, PartyPopper, Receipt, Shirt, ShoppingCart, Utensils, Wallet } from 'lucide-react-native';
import { View } from 'react-native';
import { theme } from './theme';

const ICONS = {
  receipt: Receipt, 'arrow-left-right': ArrowLeftRight, wallet: Wallet, utensils: Utensils, coffee: Coffee, car: Car,
  'shopping-cart': ShoppingCart, shirt: Shirt, package: Package, 'party-popper': PartyPopper, 'heart-pulse': HeartPulse, 'circle-ellipsis': CircleEllipsis, 'piggy-bank': PiggyBank, 'hand-coins': HandCoins, 'calendar-check': CalendarCheck, 'circle-help': CircleHelp,
} as const;

export function CatIcon({ name, size = 34, tint }: { name?: string; size?: number; tint?: string }) {
  const I = ICONS[name as keyof typeof ICONS] ?? Circle;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: 'rgba(255,255,255,0.09)', alignItems: 'center', justifyContent: 'center' }}>
      <I color={tint ?? theme.colors.text} size={size * 0.5} strokeWidth={1.8} />
    </View>
  );
}
