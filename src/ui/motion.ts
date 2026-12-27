import { createContext, useContext, useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, useAnimatedValue } from 'react-native';

export const EASE = Easing.bezier(0.2, 0, 0, 1);
export const OUT = Easing.bezier(0.16, 1, 0.3, 1);
let still = false;
AccessibilityInfo.isReduceMotionEnabled()
  .then((x) => (still = x))
  .catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (x) => (still = x));
/** A duration, or 0 when the phone asks for less movement. */
export const ms = (x: number) => (still ? 0 : x);
export const reduced = () => still;

/** Goes up each time the screen is opened, so rings and bars can fill again. */
export const Enter = createContext(0);
/** A value that glides to `to`; from 0 when its screen opens. For things the native side can't animate (sizes, drawings). */
export function useTween(to: number, o: { ms?: number; delay?: number; native?: boolean } = {}) {
  const enter = useContext(Enter);
  const v = useAnimatedValue(0);
  const seen = useRef(-1);
  const { ms: time = 480, delay = 0, native = false } = o;
  useEffect(() => {
    if (seen.current !== enter) {
      seen.current = enter;
      v.setValue(0);
    }
    const a = Animated.timing(v, {
      toValue: to,
      duration: ms(time),
      delay: ms(delay),
      easing: EASE,
      useNativeDriver: native,
    });
    a.start();
    return () => a.stop();
  }, [to, enter, v, time, delay, native]);
  return v;
}
