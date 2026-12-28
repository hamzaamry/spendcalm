import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  StyleSheet,
  useAnimatedValue,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient as Shade, Path, Rect, Stop } from 'react-native-svg';
import type { Card } from '../engine/core';
import { groups, type Details, type Network } from '../engine/details';
import { useMoney, useStore } from '../state/Store';
import { copySecret, failed, getDetails, useKnown } from '../system/details';
import { isMe, useAway } from '../system/lock';
import { Icon, Line, Num, Tap, Txt, useFmt } from './kit';
import { mark, spots } from './Calm';
import { cardSub } from './money';
import { EASE, ms } from './motion';
import { isPluxee, Pluxee, PLUXEE, PluxeeFront, PluxeeNumber, pluxeeNumber } from './Pluxee';
import { C, CARDS } from './theme';

export const STEP = 50;
export const RADIUS = 16;
const PAD = 20;
/** A bank card is 85.6 by 54 mm. On a narrow phone, or with big text, it is as tall as its text needs. */
const useHeight = () => {
  const { width, fontScale } = useWindowDimensions();
  const text = 206 + (Math.min(fontScale, 1.15) - 1) * 110;
  return Math.round(Math.max(Math.min((width - 40) * (54 / 85.6), 260), text));
};

/** Overlapping cards. Tap one behind to bring it forward, tap the front one to open it. */
export function Deck({ onOpen, onNew }: { onOpen: (c: Card) => void; onNew: () => void }) {
  const m = useMoney();
  const cs = m.s.cards;
  const H = useHeight();
  const [front, setFront] = useState('');
  useEffect(() => {
    spots.front = front;
  }, [front]);
  if (!cs.length)
    return (
      <Tap
        onPress={onNew}
        style={{
          height: H,
          marginHorizontal: 12,
          borderRadius: RADIUS,
          borderWidth: 1.5,
          borderStyle: 'dashed',
          borderColor: '#55535c',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Txt w={600}>+ Add your first card</Txt>
      </Tap>
    );
  const top = cs.find((c) => c.id === front) ?? cs[0];
  const order = [...cs.filter((c) => c !== top), top];
  return (
    <View
      ref={mark('deck')}
      collapsable={false}
      style={{ height: H + STEP * (cs.length - 1), marginHorizontal: 12, marginBottom: 6 }}
    >
      {cs.map((c) => (
        <One
          key={c.id}
          c={c}
          H={H}
          at={order.indexOf(c)}
          front={c === top}
          onPress={() => (c === top ? onOpen(c) : setFront(c.id))}
        />
      ))}
    </View>
  );
}

function One({
  c,
  H,
  at,
  front,
  onPress,
}: {
  c: Card;
  H: number;
  at: number;
  front: boolean;
  onPress: () => void;
}) {
  const m = useMoney();
  const { say } = useStore();
  const { T, F } = useFmt();
  const y = useAnimatedValue(at * STEP);
  const turn = useAnimatedValue(0);
  const sub = cardSub(m, c, T, F);
  const known = useKnown(c.id);
  const plx = isPluxee(c.name);
  const [d, setD] = useState<Details>();
  const [back, setBack] = useState(false);
  useEffect(() => {
    Animated.timing(y, {
      toValue: at * STEP,
      duration: ms(340),
      easing: EASE,
      useNativeDriver: true,
    }).start();
  }, [at, y]);
  useEffect(() => {
    Animated.timing(turn, {
      toValue: back ? 1 : 0,
      duration: ms(460),
      easing: EASE,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !back) setD(undefined);
    });
  }, [back, turn]);
  if (back && (!front || !known)) setBack(false);
  const hide = useCallback(() => {
    setBack(false);
    setD(undefined);
  }, []);
  const show = async () => {
    try {
      if (await isMe(`Show the numbers of ${c.name}`)) {
        const x = await getDetails(c.id);
        if (x) {
          setD(x);
          setBack(true);
        }
      }
    } catch (e) {
      say(failed(e));
    }
  };
  // each side is gone once the card is edge-on
  const side = (from: number, seen: number[]) => ({
    opacity: turn.interpolate({ inputRange: [0, 0.499, 0.5, 1], outputRange: seen }),
    transform: [
      { perspective: 1100 },
      { rotateY: turn.interpolate({ inputRange: [0, 1], outputRange: [`${from}deg`, `${from + 180}deg`] }) },
    ],
  });
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        height: H,
        zIndex: at,
        transform: [{ translateY: y }],
      }}
    >
      <Animated.View
        pointerEvents={back ? 'none' : 'auto'}
        importantForAccessibility={back ? 'no-hide-descendants' : 'auto'}
        style={side(0, [1, 1, 0, 0])}
      >
        <Tap
          onPress={onPress}
          accessibilityLabel={[`${c.name}, ${T(m.cBal(c))}`, sub].filter(Boolean).join(', ')}
          accessibilityHint={front ? 'Opens this card' : 'Brings this card to the front'}
        >
          {plx ? (
            <Pluxee H={H} cross={front}>
              <PluxeeFront H={H} v={m.cBal(c)} sub={sub} front={front} />
            </Pluxee>
          ) : (
            <Plastic col={c.col} type={c.type} style={{ height: H }}>
              <Line style={{ height: 30, marginTop: 10, marginHorizontal: PAD }}>
                <Txt
                  w={700}
                  s={19}
                  c="#fff"
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.15}
                  style={{ letterSpacing: -0.4, flexShrink: 1 }}
                >
                  {c.name}
                </Txt>
                {front ? (
                  c.type !== 'save' && <Waves />
                ) : (
                  <Txt w={600} s={16.5} c="#fff" maxFontSizeMultiplier={1.15}>
                    {T(m.cBal(c))}
                  </Txt>
                )}
              </Line>
              {front && c.type !== 'save' && (
                <View style={{ position: 'absolute', left: PAD, top: H * 0.24 }}>
                  <Gold />
                </View>
              )}
              {front && (
                <Line
                  style={{ position: 'absolute', left: PAD, right: PAD, bottom: 15, alignItems: 'flex-end' }}
                >
                  <View style={{ flexShrink: 1 }}>
                    <Txt s={12.5} c={SOFT} maxFontSizeMultiplier={1.15}>
                      {{ normal: 'On the card', food: 'For food', save: 'Saved' }[c.type]}
                    </Txt>
                    <Num v={m.cBal(c)} s={known ? 29 : 36} c="#fff" unit={SOFT} />
                    <Txt
                      s={12.5}
                      c={SOFT}
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.15}
                      style={{ minHeight: 16 }}
                    >
                      {sub}
                    </Txt>
                  </View>
                  {!!known && <Brand net={known.net} />}
                </Line>
              )}
            </Plastic>
          )}
        </Tap>
        {/* beside the card's own button, not inside it: a screen reader must reach both */}
        {front && !!known && c.type !== 'save' && (
          <Tap
            flat
            onPress={show}
            accessibilityLabel={`Show the card number, ends with ${known.last}`}
            style={{
              position: 'absolute',
              left: PAD,
              right: PAD,
              top: H * 0.24 + 32,
              height: 44,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              ...(plx && pluxeeNumber(H)),
            }}
          >
            {plx ? (
              <PluxeeNumber H={H} last={known.last} />
            ) : (
              <>
                {[0, 1, 2].map((i) => (
                  <Txt key={i} s={9.5} c="#fff" maxFontSizeMultiplier={1} style={{ letterSpacing: 2.6 }}>
                    ●●●●
                  </Txt>
                ))}
                <Txt
                  w={600}
                  s={19}
                  c="#fff"
                  maxFontSizeMultiplier={1.1}
                  style={[PRINT, { letterSpacing: 1.6 }]}
                >
                  {known.last}
                </Txt>
                <Icon name="eye" size={18} c={SOFT} />
              </>
            )}
          </Tap>
        )}
      </Animated.View>
      {d && (
        <Animated.View
          pointerEvents={back ? 'auto' : 'none'}
          style={[StyleSheet.absoluteFill, side(-180, [0, 0, 1, 1])]}
        >
          <Back c={c} H={H} d={d} turn={() => setBack(false)} hide={hide} />
        </Animated.View>
      )}
    </Animated.View>
  );
}

/** A printed value that is copied when I tap it. `spoken`: how a screen reader says it. */
function Copyable({
  name,
  value,
  spoken = value,
  ink = '#fff',
  style,
  children,
}: {
  name: string;
  value: string;
  spoken?: string;
  ink?: string;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const { say } = useStore();
  const copy = async () => {
    try {
      await copySecret(value);
      say(`${name} copied.`);
    } catch (e) {
      say(failed(e));
    }
  };
  return (
    <Tap
      flat
      onPress={copy}
      accessibilityLabel={`Copy the ${name.toLowerCase()}, ${spoken}`}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}
    >
      {children}
      <Icon name="copy" size={17} c={ink} />
    </Tap>
  );
}

/** The other side: what a website asks for. Tap a value to copy it. */
function Back({
  c,
  H,
  d,
  turn,
  hide,
}: {
  c: Card;
  H: number;
  d: Details;
  turn: () => void;
  hide: () => void;
}) {
  usePreventScreenCapture('card');
  useAway(hide);
  useFocusEffect(useCallback(() => hide, [hide])); // another page: turned back
  const plx = isPluxee(c.name);
  const k = plx ? PLX : PLASTIC;
  const face = (
    <>
      <View style={{ height: H * 0.18, marginTop: H * 0.08, backgroundColor: k.stripe }} />
      <View style={{ flexDirection: 'row', height: 36, marginTop: H * 0.055, marginHorizontal: PAD }}>
        <View
          style={{
            flex: 1,
            backgroundColor: k.paper,
            borderTopLeftRadius: 3,
            borderBottomLeftRadius: 3,
            overflow: 'hidden',
          }}
        >
          <Svg width="100%" height="100%" viewBox="0 0 200 36" preserveAspectRatio="none">
            <Path d={Array.from({ length: 9 }, (_, i) => `M0 ${2 + i * 4}H200`).join('')} stroke={k.rule} />
          </Svg>
        </View>
        {d.cvc ? (
          <Copyable
            name="Security code"
            value={d.cvc}
            ink={plx ? PLUXEE.ink : '#4a4850'}
            style={{ backgroundColor: '#fff', paddingHorizontal: 13 }}
          >
            <Txt
              w={plx ? 'pluxee' : 700}
              s={plx ? 15 : 17}
              c={k.stripe}
              maxFontSizeMultiplier={1.1}
              style={{ letterSpacing: 1.5 }}
            >
              {d.cvc}
            </Txt>
          </Copyable>
        ) : (
          <View style={{ width: 64, backgroundColor: '#fff' }} />
        )}
      </View>
      <Copyable
        name="Card number"
        value={d.num}
        spoken={groups(d.num)}
        ink={k.ink}
        style={{ height: 44, marginTop: H * 0.035, marginHorizontal: PAD }}
      >
        <Txt
          w={k.w}
          s={plx ? 19 : 22}
          c={k.ink}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.1}
          style={[k.print, { flexShrink: 1, letterSpacing: plx ? 0.2 : 1.2 }]}
        >
          {groups(d.num)}
        </Txt>
      </Copyable>
      <Line style={{ position: 'absolute', left: PAD, right: PAD, bottom: 9, height: 44 }}>
        {d.exp ? (
          <Copyable name="Expiry date" value={d.exp} ink={k.ink} style={{ height: 44 }}>
            <Txt
              w={plx ? 'pluxeeText' : 400}
              s={11.5}
              c={plx ? PLUXEE.ink : SOFT}
              maxFontSizeMultiplier={1.1}
            >
              Valid until
            </Txt>
            <Txt
              w={k.w}
              s={plx ? 15 : 17}
              c={k.ink}
              maxFontSizeMultiplier={1.1}
              style={[k.print, { letterSpacing: plx ? 0 : 0.8 }]}
            >
              {d.exp}
            </Txt>
          </Copyable>
        ) : (
          <View />
        )}
        <Tap
          onPress={turn}
          hitSlop={8}
          style={{
            height: 32,
            borderRadius: 99,
            paddingHorizontal: 15,
            backgroundColor: plx ? PLUXEE.ink : 'rgba(0,0,0,0.28)',
            justifyContent: 'center',
          }}
        >
          <Txt w={k.w} s={plx ? 13 : 14} c="#fff" maxFontSizeMultiplier={1.1}>
            Hide
          </Txt>
        </Tap>
      </Line>
    </>
  );
  return plx ? (
    <Pluxee H={H}>{face}</Pluxee>
  ) : (
    <Plastic col={c.col} type={c.type} style={{ height: H }}>
      {face}
    </Plastic>
  );
}

// ---------- what a card is made of
const SOFT = 'rgba(255,255,255,0.86)';
/** Printed on the plastic, a hair above it. */
const PRINT = {
  textShadowColor: 'rgba(0,0,0,0.35)',
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 1,
} as const;
/** The colours and letters of the back. */
const PLASTIC = {
  w: 600,
  ink: '#fff',
  stripe: C.dark,
  paper: '#d9d4c9',
  rule: '#c3bcad',
  print: PRINT,
} as const;
const PLX = {
  w: 'pluxee',
  ink: PLUXEE.ink,
  stripe: PLUXEE.ink,
  paper: PLUXEE.paper,
  rule: PLUXEE.rule,
  print: undefined,
} as const;
const SHAPE = {
  normal: 'M0 118C70 60 150 170 256 74V161H0Z M0 146C90 96 170 186 256 118V161H0Z',
  food: 'M150 161L256 34V161Z M196 161L256 89V161Z M96 161L236 0H256V22L138 161Z',
  save: 'M256 161V10A151 151 0 0 0 105 161Z M256 161V62A99 99 0 0 0 157 161Z M256 161V112A49 49 0 0 0 207 161Z',
};
function Plastic({
  col,
  type,
  style,
  children,
}: {
  col: number;
  type: Card['type'];
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  return (
    <View
      style={[
        {
          borderRadius: RADIUS,
          backgroundColor: CARDS[col] ?? CARDS[0],
          overflow: 'hidden',
          boxShadow: '0 -5px 16px rgba(0,0,0,0.34)',
        },
        style,
      ]}
    >
      <LinearGradient
        colors={['rgba(255,255,255,0.08)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.32)']}
        locations={[0, 0.42, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Svg
        viewBox="0 0 256 161"
        preserveAspectRatio="none"
        width="100%"
        height="100%"
        style={StyleSheet.absoluteFill}
      >
        {SHAPE[type].split(' M').map((x, i) => (
          <Path key={i} d={i ? `M${x}` : x} fill="#fff" fillOpacity={0.035} />
        ))}
      </Svg>
      {children}
      {/* the light on its edge */}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: RADIUS,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.13)',
            borderTopColor: 'rgba(255,255,255,0.3)',
          },
        ]}
      />
    </View>
  );
}
const Gold = () => (
  <Svg width={43} height={32} viewBox="0 0 43 32">
    <Defs>
      <Shade id="gold" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#f0dca6" />
        <Stop offset="0.5" stopColor="#cfae66" />
        <Stop offset="1" stopColor="#e6cc8d" />
      </Shade>
    </Defs>
    <Rect
      x={0.5}
      y={0.5}
      width={42}
      height={31}
      rx={6}
      fill="url(#gold)"
      stroke="#8d7138"
      strokeWidth={0.8}
    />
    <Path
      d="M.5 11H13V21H.5M42.5 11H30V21H42.5M13 11C13 6 16 5 16 .5M30 11C30 6 27 5 27 .5M13 21C13 26 16 27 16 31.5M30 21C30 26 27 27 27 31.5M13 11H30V21H13Z"
      fill="none"
      stroke="#8d7138"
      strokeWidth={0.9}
    />
  </Svg>
);
/** Pay without contact. */
const Waves = () => (
  <Svg width={16} height={24} viewBox="0 0 16 24">
    <Path
      d="M2.5 8.5a7 7 0 0 1 0 7M7 6a12 12 0 0 1 0 12M11.5 3.5a17 17 0 0 1 0 17"
      fill="none"
      stroke="#fff"
      strokeOpacity={0.86}
      strokeWidth={2}
      strokeLinecap="round"
    />
  </Svg>
);
const Brand = ({ net }: { net: Network }) =>
  net === 'visa' ? (
    <Txt
      w={700}
      s={25}
      c="#fff"
      maxFontSizeMultiplier={1}
      style={{ letterSpacing: -0.6, paddingHorizontal: 3, transform: [{ skewX: '-14deg' }] }}
    >
      VISA
    </Txt>
  ) : net === 'mastercard' ? (
    <Svg width={46} height={29} viewBox="0 0 46 29">
      <Circle cx={14.5} cy={14.5} r={14} fill="#eb001b" />
      <Circle cx={31.5} cy={14.5} r={14} fill="#f79e1b" />
      <Path d="M23 3.4a14 14 0 0 1 0 22.2a14 14 0 0 1 0-22.2Z" fill="#ff5f00" />
    </Svg>
  ) : null;
