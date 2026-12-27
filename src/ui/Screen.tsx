import { useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Animated, ScrollView, useAnimatedValue, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { merge } from '../engine/core';
import { useStore } from '../state/Store';
import { useUi } from './Host';
import { moving, Mute, setMoving, Tap } from './kit';
import { EASE, Enter, ms } from './motion';
import { C } from './theme';

type Box = React.ComponentRef<typeof View>;
type Scroller = React.ComponentRef<typeof ScrollView>;

export type Section = { key: string; name: string; node: ReactNode };
/** `null` sections are left out; the rest follow the order I chose for this screen. */
export type Sections = { id: string; items: (Section | false | null | undefined | '' | 0)[] };

export function Screen({
  top,
  sections,
  children,
  pad = 104,
}: {
  top?: ReactNode;
  sections?: Sections;
  children?: ReactNode;
  pad?: number;
}) {
  const at = useSafeAreaInsets();
  const ui = useUi();
  const [enter, setEnter] = useState(0);
  const first = useRef(true);
  const scroll = useRef<Scroller>(null);
  useFocusEffect(
    useCallback(() => {
      if (first.current) first.current = false;
      else setEnter((n) => n + 1);
    }, []),
  );
  return (
    <Enter.Provider value={enter}>
      <ScrollView
        ref={scroll}
        scrollEnabled={!ui.lifted}
        style={{ flex: 1, backgroundColor: C.bg }}
        contentContainerStyle={{
          paddingTop: at.top + 18,
          paddingHorizontal: 8,
          paddingBottom: at.bottom + pad,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {!!top && <View style={{ marginHorizontal: 12, marginBottom: 16 }}>{top}</View>}
        {sections && <Movable {...sections} scroll={scroll} />}
        {children}
      </ScrollView>
      <TopFade />
    </Enter.Provider>
  );
}

/** Keeps the clock readable while the page scrolls under it. */
export const TopFade = () => (
  <View
    pointerEvents="none"
    style={{
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: useSafeAreaInsets().top,
      backgroundColor: C.bg,
      opacity: 0.94,
    }}
  />
);

function Movable({ id, items, scroll }: Sections & { scroll: React.RefObject<Scroller | null> }) {
  const { m, act } = useStore();
  const ui = useUi();
  const views = useRef(new Map<string, Box>());
  const ys = useRef(new Map<string, number>());
  const xs = items.filter((x): x is Section => !!x);
  const here = xs.map((x) => x.key);
  const order = merge(m!.s.ord[id] ?? [], here);
  const shown = [...xs].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  const save = (keys: string[]) =>
    act((n) => {
      n.s.ord[id] = merge(keys, n.s.ord[id] ?? []);
      return '';
    });
  const lift = (key: string, y: number) => {
    const list = shown.map((x) => {
      let top = 0;
      views.current.get(x.key)?.measureInWindow((_x, t) => (top = t));
      return { key: x.key, name: x.name, y: top };
    });
    setMoving(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    ui.lift({
      items: list,
      at: shown.findIndex((x) => x.key === key),
      y,
      done: (keys) => {
        if (keys)
          save(keys).then(() =>
            setTimeout(
              () =>
                scroll.current?.scrollTo({
                  y: Math.max(0, (ys.current.get(key) ?? 0) - 90),
                  animated: false,
                }),
              30,
            ),
          );
      },
    });
  };
  return (
    <>
      {shown.map((x) => (
        <Hold
          key={x.key}
          off={shown.length < 2}
          onHold={(y) => lift(x.key, y)}
          handRef={ui.handRef}
          view={(v) => {
            if (v) views.current.set(x.key, v);
            else views.current.delete(x.key);
          }}
          onY={(y) => ys.current.set(x.key, y)}
        >
          {x.node}
        </Hold>
      ))}
      {shown.length > 1 && (
        <Tap
          flat
          accessibilityHint="Opens a list with up and down buttons"
          onPress={() => ui.open('order', { id, items: shown.map(({ key, name }) => ({ key, name })) })}
          style={{ alignItems: 'center', paddingVertical: 14 }}
        >
          <Mute>Hold a section to move it</Mute>
        </Tap>
      )}
    </>
  );
}

/** Watches the finger without taking it from the buttons inside, until it stays still long enough. */
function Hold({
  children,
  onHold,
  off,
  handRef,
  view,
  onY,
}: {
  children: ReactNode;
  onHold: (y: number) => void;
  off: boolean;
  handRef: ReturnType<typeof useUi>['handRef'];
  view: (v: Box | null) => void;
  onY: (y: number) => void;
}) {
  const v = useAnimatedValue(0);
  const t = useRef<{ x: number; y: number; id: ReturnType<typeof setTimeout> } | null>(null);
  const press = (to: number) =>
    Animated.timing(v, {
      toValue: to,
      duration: ms(to ? 320 : 180),
      delay: to ? 130 : 0,
      easing: EASE,
      useNativeDriver: true,
    }).start();
  const stop = () => {
    if (t.current) {
      clearTimeout(t.current.id);
      t.current = null;
      press(0);
    }
  };
  const start = (e: GestureResponderEvent) => {
    stop();
    if (off || moving.now || e.nativeEvent.touches.length > 1) return;
    const { pageX: x, pageY: y } = e.nativeEvent;
    press(1);
    t.current = {
      x,
      y,
      id: setTimeout(() => {
        stop();
        onHold(y);
      }, 450),
    };
  };
  const move = (e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;
    if (moving.now) handRef.current?.move(pageY);
    else if (t.current && Math.hypot(pageX - t.current.x, pageY - t.current.y) > 8) stop();
  };
  const end = () => {
    stop();
    handRef.current?.drop(true);
  };
  return (
    <Animated.View
      ref={view}
      onLayout={(e) => onY(e.nativeEvent.layout.y)}
      onTouchStart={start}
      onTouchMove={move}
      onTouchEnd={end}
      onTouchCancel={end}
      style={{
        marginBottom: 8,
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.965] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}
