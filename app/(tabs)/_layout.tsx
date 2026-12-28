import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, Tabs } from 'expo-router';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Animated, Pressable, StyleSheet, useAnimatedValue, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../../src/state/Store';
import { mark } from '../../src/ui/Calm';
import { useUi } from '../../src/ui/Host';
import { Icon, Tap, Txt, type IconName } from '../../src/ui/kit';
import { EASE, ms, reduced } from '../../src/ui/motion';
import { C } from '../../src/ui/theme';

const TABS: [string, string, IconName][] = [
  ['index', 'Home', 'home'],
  ['savings', 'Savings', 'sav'],
  ['plan', 'Plan', 'plan'],
  ['stats', 'Stats', 'stats'],
];
const PLUS = 72;

/** Floating pill; the highlight slides to the open tab. */
function Bar({
  state,
  emitter,
  navigateToTab,
}: Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0]) {
  const low = useSafeAreaInsets().bottom;
  const ui = useUi();
  const [w, setW] = useState(0);
  const one = (w - PLUS) / 4;
  const name = state.routes[state.index].name;
  const i = TABS.findIndex((t) => t[0] === name);
  const x = useAnimatedValue(0);
  const seen = useRef(false);
  const to = i * one + (i > 1 ? PLUS : 0);
  useEffect(() => {
    if (!w) return;
    if (!seen.current) {
      seen.current = true;
      x.setValue(to);
      return;
    }
    Animated.timing(x, { toValue: to, duration: ms(300), easing: EASE, useNativeDriver: true }).start();
  }, [to, w, x]);
  const tab = ([route, label, icon]: (typeof TABS)[number]) => {
    const on = route === name;
    const go = () => {
      const r = state.routes.find((q) => q.name === route)!;
      const e = emitter.emit({ type: 'tabPress', target: r.key, canPreventDefault: true });
      if (!on && !e.defaultPrevented) navigateToTab(r.key);
    };
    return (
      <Pressable
        key={route}
        onPress={go}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={label}
        style={{ width: one, alignItems: 'center', justifyContent: 'center', gap: 5 }}
      >
        <Icon name={icon} size={20} c={on ? C.ink : '#aaa7b0'} />
        <Txt w={600} s={11} c={on ? C.ink : '#aaa7b0'} maxFontSizeMultiplier={1.15}>
          {label}
        </Txt>
      </Pressable>
    );
  };
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: 12,
        paddingBottom: low + 12,
        paddingTop: 22,
      }}
    >
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(19,18,22,0)', C.bg]}
        locations={[0, 0.65]}
        style={StyleSheet.absoluteFill}
      />
      <View style={{ height: 66, borderRadius: 99, backgroundColor: C.bar, paddingHorizontal: 6 }}>
        <View style={{ flex: 1, flexDirection: 'row' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          {w > 0 && (
            <>
              <Animated.View
                style={{
                  position: 'absolute',
                  top: 6,
                  bottom: 6,
                  width: one,
                  borderRadius: 99,
                  backgroundColor: C.on,
                  transform: [{ translateX: x }],
                }}
              />
              {TABS.slice(0, 2).map(tab)}
              <View
                ref={mark('plus')}
                collapsable={false}
                style={{ width: PLUS, alignItems: 'center', justifyContent: 'center' }}
              >
                <Tap
                  onPress={() => ui.open('pay')}
                  accessibilityLabel="Add a payment"
                  hitSlop={6}
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 52,
                    backgroundColor: C.ac,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="plus" size={25} c={C.onAc} />
                </Tap>
              </View>
              {TABS.slice(2).map(tab)}
            </>
          )}
        </View>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { settings } = useStore();
  if (settings.onboarded !== '1') return <Redirect href="/setup" />;
  return (
    <Tabs
      tabBar={(p) => <Bar {...p} />}
      screenOptions={{
        headerShown: false,
        animation: reduced() ? 'none' : 'shift',
        freezeOnBlur: true,
        sceneStyle: { backgroundColor: C.bg },
      }}
    >
      {TABS.map(([name, title]) => (
        <Tabs.Screen key={name} name={name} options={{ title }} />
      ))}
    </Tabs>
  );
}
