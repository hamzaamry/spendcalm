import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  Animated,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  PanResponder,
  Pressable,
  StyleSheet,
  useAnimatedValue,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../state/Store';
import { Add, Icon, Mask, Mute, setMoving, Txt } from './kit';
import { EASE, ms, OUT } from './motion';
import { C } from './theme';

/** Each sheet declares its own argument. */
export type SheetName =
  | 'pay'
  | 'in'
  | 'move'
  | 'what'
  | 'settle'
  | 'debt'
  | 'check'
  | 'basket'
  | 'job'
  | 'goal'
  | 'cardx'
  | 'details'
  | 'salary'
  | 'payday'
  | 'how'
  | 'card'
  | 'goalv'
  | 'txv'
  | 'cats'
  | 'order'
  | 'restore'
  | 'update';
export type Sheets = Record<SheetName, { C: ComponentType<{ arg: any }>; read?: boolean }>;
type Open = { name: SheetName; arg?: unknown; n: number };
type Lifted = {
  items: { key: string; name: string; y: number }[];
  at: number;
  y: number;
  done: (keys: string[] | null) => void;
};
type Ui = {
  open: (name: SheetName, arg?: unknown) => void;
  close: () => void;
  lift: (l: Lifted) => void;
  handRef: RefObject<Hand | null>;
  lifted: boolean;
};
export type Hand = { move: (y: number) => void; drop: (keep: boolean) => void };
const Ctx = createContext<Ui | null>(null);
/** True while a sheet is open or a section is being moved: nothing else may pop up then. */
export const Busy = createContext(false);
export function useUi() {
  const u = useContext(Ctx);
  if (!u) throw new Error('useUi outside Host');
  return u;
}

/** Everything that floats above the screens: the sheet, the short message and the list for moving sections. */
export function Host({ children, sheets }: { children: ReactNode; sheets: Sheets }) {
  const [cur, setCur] = useState<Open | null>(null);
  const [lifted, setLifted] = useState<Lifted | null>(null);
  const n = useRef(0);
  const handRef = useRef<Hand | null>(null);
  const { hush, m } = useStore();
  const open = useCallback(
    (name: SheetName, arg?: unknown) => {
      hush();
      setCur({ name, arg, n: ++n.current });
    },
    [hush],
  );
  const close = useCallback(() => {
    Keyboard.dismiss();
    setCur(null);
  }, []);
  const ui = useMemo(
    () => ({ open, close, lift: setLifted, handRef, lifted: !!lifted }),
    [open, close, lifted],
  );
  return (
    <Ctx.Provider value={ui}>
      <View
        style={{ flex: 1, backgroundColor: C.bg }}
        importantForAccessibility={cur || lifted ? 'no-hide-descendants' : 'auto'}
      >
        <Mask.Provider value={!!m?.s.hide}>
          <Busy.Provider value={!!cur || !!lifted}>{children}</Busy.Provider>
        </Mask.Provider>
      </View>
      {lifted && <Lift key={lifted.y} l={lifted} handRef={handRef} end={() => setLifted(null)} />}
      <Sheet cur={cur} close={close} sheets={sheets} />
      <Message sheet={!!cur} />
    </Ctx.Provider>
  );
}

function Sheet({ cur, close, sheets }: { cur: Open | null; close: () => void; sheets: Sheets }) {
  const { height } = useWindowDimensions();
  const top = useSafeAreaInsets().top;
  const m = useStore().m;
  const y = useAnimatedValue(1);
  const drag = useAnimatedValue(0);
  const up = !!cur;
  const [shown, setShown] = useState(cur); // stays while the sheet slides away
  if (cur && cur !== shown) setShown(cur);
  useEffect(() => {
    if (up) drag.setValue(0);
    Animated.timing(y, {
      toValue: up ? 0 : 1,
      duration: ms(up ? 380 : 230),
      easing: up ? OUT : EASE,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !up) setShown(null);
    });
    if (!up) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => back.remove();
  }, [up, y, drag, close]);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) =>
          g.dy > 90 || g.vy > 0.8
            ? close()
            : Animated.timing(drag, {
                toValue: 0,
                duration: ms(200),
                easing: EASE,
                useNativeDriver: true,
              }).start(),
        onPanResponderTerminate: () => drag.setValue(0),
      }),
    [drag, close],
  );
  const S = shown && sheets[shown.name];
  if (!S) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={up ? 'auto' : 'none'} accessibilityViewIsModal>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: 'rgba(0,0,0,0.6)',
            opacity: y.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          },
        ]}
      >
        <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close" />
      </Animated.View>
      <KeyboardAvoidingView
        behavior="padding"
        style={{ flex: 1, justifyContent: 'flex-end', paddingTop: top + 20 }}
        pointerEvents="box-none"
      >
        <Animated.View
          style={{
            flexShrink: 1,
            backgroundColor: C.s1,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            transform: [
              {
                translateY: Animated.add(
                  drag,
                  y.interpolate({ inputRange: [0, 1], outputRange: [0, height] }),
                ),
              },
            ],
          }}
        >
          <View {...pan.panHandlers} style={{ paddingTop: 12, paddingBottom: 14, alignItems: 'center' }}>
            <View style={{ width: 34, height: 4, borderRadius: 4, backgroundColor: '#4a4850' }} />
          </View>
          <Mask.Provider value={!!S.read && !!m?.s.hide}>
            <S.C key={shown.n} arg={shown.arg} />
          </Mask.Provider>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Tells what just happened. Goes away by itself. */
function Message({ sheet }: { sheet: boolean }) {
  const { toast, hush, act, m, settings } = useStore();
  const at = useSafeAreaInsets();
  const v = useAnimatedValue(0);
  const up = sheet || settings.onboarded !== '1'; // where it covers no button
  const [shown, setShown] = useState(toast);
  if (toast && toast !== shown) setShown(toast);
  useEffect(() => {
    if (toast) v.setValue(0);
    const a = Animated.timing(v, {
      toValue: toast ? 1 : 0,
      duration: ms(toast ? 280 : 200),
      delay: toast ? ms(120) : 0,
      easing: EASE,
      useNativeDriver: true,
    });
    a.start(({ finished }) => {
      if (finished && !toast) setShown(null);
    });
    const t = toast && setTimeout(hush, 5000);
    return () => {
      a.stop();
      if (t) clearTimeout(t);
    };
  }, [toast, v, hush]);
  if (!shown) return null;
  const undo = shown.undo;
  const words = m?.s.hide && !sheet ? shown.text.replace(/-?\d[\d,.]{0,20}TND/g, '●●●TND') : shown.text;
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        { position: 'absolute', left: 14, right: 14 },
        up ? { top: at.top + 10 } : { bottom: at.bottom + 92 },
        {
          opacity: v,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [up ? -16 : 16, 0] }) }],
        },
      ]}
    >
      <Pressable
        onPress={hush}
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={{
          backgroundColor: C.ink,
          borderRadius: 20,
          paddingVertical: 14,
          paddingHorizontal: 18,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <Txt w={600} s={14} c={C.dark} style={{ flex: 1 }}>
          {words}
        </Txt>
        {undo && <Add label="Undo" bg={C.dark} onPress={() => act((n) => n.delTx(undo))} />}
      </Pressable>
    </Animated.View>
  );
}

/** The screen as a short list of its sections, with the held one under the finger. */
function Lift({ l, handRef, end }: { l: Lifted; handRef: RefObject<Hand | null>; end: () => void }) {
  const { height } = useWindowDimensions();
  const count = l.items.length;
  const step = Math.min(66, (height - 130) / count);
  const base = Math.max(90, Math.min(height - 40 - count * step, l.y - l.at * step - 29));
  // ponytail: more than about 10 sections get squeezed instead of scrolling
  const [tops] = useState(() => l.items.map((x) => new Animated.Value(Math.max(-70, Math.min(height, x.y)))));
  const fade = useAnimatedValue(0);
  const [done, setDone] = useState(false);
  useEffect(() => {
    let order = l.items.map((_, i) => i);
    let over = false;
    const glide = (item: number, place: number, time = 280) =>
      Animated.timing(tops[item], {
        toValue: base + place * step,
        duration: ms(time),
        easing: EASE,
        useNativeDriver: true,
      });
    const move = (y: number, first = false) => {
      if (over) return;
      const top = Math.max(40, Math.min(height - 64, y - 29));
      const place = Math.max(0, Math.min(count - 1, Math.round((top - base) / step)));
      const next = order.filter((i) => i !== l.at);
      next.splice(place, 0, l.at);
      tops[l.at].setValue(top);
      if (first || next.join() !== order.join()) {
        order = next;
        order.forEach((item, place) => {
          if (item !== l.at) glide(item, place).start();
        });
      }
    };
    const drop = (keep: boolean) => {
      if (over) return;
      over = true;
      setDone(true);
      const moved = keep && order.some((x, i) => x !== i);
      setTimeout(() => setMoving(false), 120);
      glide(l.at, order.indexOf(l.at), 190).start(() => {
        l.done(moved ? order.map((i) => l.items[i].key) : null);
        Animated.timing(fade, {
          toValue: 0,
          duration: ms(220),
          delay: moved ? ms(60) : 0,
          easing: EASE,
          useNativeDriver: true,
        }).start(end);
      });
    };
    handRef.current = { move, drop };
    Animated.timing(fade, { toValue: 1, duration: ms(180), easing: EASE, useNativeDriver: true }).start();
    move(l.y, true);
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      drop(false);
      return true;
    });
    return () => {
      handRef.current = null;
      setMoving(false);
      back.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one lift, one gesture
  }, []);
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(14,13,17,0.97)', opacity: fade }]}
    >
      <Mute style={{ textAlign: 'center', marginTop: 52 }}>Drag it where you want, then let go</Mute>
      {l.items.map((x, i) => {
        const held = i === l.at && !done;
        return (
          <Animated.View
            key={x.key}
            style={{
              position: 'absolute',
              left: 14,
              right: 14,
              top: 0,
              height: Math.min(58, step - 6),
              borderRadius: 29,
              paddingHorizontal: 20,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: held ? C.ac : C.s1,
              zIndex: i === l.at ? 2 : 0,
              boxShadow: held ? '0 14px 34px rgba(0,0,0,0.6)' : undefined,
              transform: [{ translateY: tops[i] }, { scale: held ? 1.03 : 1 }],
            }}
          >
            <Txt w={600} s={15.5} c={held ? C.onAc : C.ink} numberOfLines={1} style={{ flex: 1 }}>
              {x.name}
            </Txt>
            <Icon name="grip" c={held ? C.onAc : C.mu} />
          </Animated.View>
        );
      })}
    </Animated.View>
  );
}
