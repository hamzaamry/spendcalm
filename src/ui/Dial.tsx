import * as Haptics from 'expo-haptics';
import { useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  Keyboard,
  StyleSheet,
  useAnimatedValue,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { toInput } from '../engine/money';
import type { Millimes } from '../engine/types';
import { Arc, Mute, PriceInput } from './kit';
import { reduced } from './motion';
import { C, FONT } from './theme';

const SIZE = 226;
const R = 96;
const angle = (x: number, y: number) => Math.atan2(x - SIZE / 2, SIZE / 2 - y); // 0 at the top
/** How far one step of the ring goes, in TND: about 80 steps around. */
const stepFor = (max: Millimes) => [1, 5, 10, 20, 50].find((s) => max / 1000 / s <= 90) ?? 100;

/** An amount to turn with a finger, or to type in the middle. The whole ring is `max`. */
export function Dial({
  max,
  value,
  text,
  onChange,
  c,
  bg,
  label,
  top,
  under,
  zero = '',
  instead,
}: {
  max: Millimes;
  value: Millimes;
  text: string;
  onChange: (text: string) => void;
  c: string | Animated.AnimatedInterpolation<string>;
  bg: string;
  label: string;
  top: string;
  under: string;
  zero?: string; // the text when it is turned to nothing
  instead?: ReactNode; // shown in the middle, in place of the amount
}) {
  const share = max ? Math.min(1, value / max) : +(value > 0);
  const v = useAnimatedValue(0);
  const held = useRef<{ angle: number; share: number } | null>(null); // while a finger turns the ring
  useEffect(() => {
    if (held.current || reduced()) v.setValue(share);
    else Animated.spring(v, { toValue: share, tension: 60, friction: 11, useNativeDriver: false }).start();
  }, [share, v]);
  const onRing = ({ nativeEvent: { locationX: x, locationY: y } }: GestureResponderEvent) => {
    const far = Math.hypot(x - SIZE / 2, y - SIZE / 2);
    return max > 0 && far > R - 26 && far < R + 30;
  };
  const turn = ({ nativeEvent: { locationX, locationY } }: GestureResponderEvent) => {
    const h = held.current;
    if (!h) return;
    const to = angle(locationX, locationY);
    let by = to - h.angle;
    if (by > Math.PI) by -= 2 * Math.PI;
    if (by < -Math.PI) by += 2 * Math.PI;
    h.angle = to;
    h.share = Math.max(0, Math.min(1, h.share + by / (2 * Math.PI)));
    const step = stepFor(max) * 1000;
    const next = toInput(Math.min(max, Math.round((h.share * max) / step) * step)) || zero;
    if (next === text) return;
    Haptics.selectionAsync().catch(() => {});
    onChange(next);
  };
  const drop = () => {
    held.current = null;
  };
  const p = v.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  return (
    <View
      onStartShouldSetResponder={onRing}
      onResponderTerminationRequest={() => false}
      onResponderGrant={({ nativeEvent: { locationX, locationY } }) => {
        Keyboard.dismiss();
        held.current = { angle: angle(locationX, locationY), share };
        return true; // keeps the sheet from scrolling while the ring turns
      }}
      onResponderMove={turn}
      onResponderRelease={drop}
      onResponderTerminate={drop}
      style={{ width: SIZE, height: SIZE, alignSelf: 'center', marginTop: 16 }}
    >
      <Arc v={v} size={SIZE} r={R} width={14} c={c} bg={bg} on={value > 0} />
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            alignItems: 'center',
            transform: [{ rotate: p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
          },
        ]}
      >
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 15,
            backgroundColor: C.ink,
            top: SIZE / 2 - R - 15,
          }}
        />
      </Animated.View>
      <View
        pointerEvents="box-none"
        style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}
      >
        {instead ?? (
          <>
            <Mute pointerEvents="none">{top}</Mute>
            <PriceInput
              accessibilityLabel={label}
              value={text}
              onChangeText={onChange}
              placeholder="0"
              maxLength={10}
              maxFontSizeMultiplier={1.1}
              style={{
                width: 142,
                padding: 0,
                textAlign: 'center',
                color: C.ink,
                fontFamily: FONT[600],
                fontSize: text.length > 6 ? 30 : text.length > 4 ? 38 : 50,
                height: 62,
                letterSpacing: -1.6,
              }}
            />
            <Mute s={12.5} pointerEvents="none" maxFontSizeMultiplier={1.1}>
              {under}
            </Mute>
          </>
        )}
      </View>
    </View>
  );
}
