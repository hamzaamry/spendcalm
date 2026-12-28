import * as Splash from 'expo-splash-screen';
import { Animated, View, type Easing } from 'react-native';
import { OUT } from './motion';
import { C } from './theme';

// The logo: a bank card, asleep, on an orange circle. Drawn around 0,0 on a circle 84 wide, the same
// numbers as scripts/make_icons.py. Plain views, not a drawing: they stay sharp when they grow.
const [CIRCLE, W, H, R] = [84, 62, 39, 7.5];
/** As wide as the splash image in app.json, so one can take over from the other. */
export const LOGO = 160;
export const UNIT = LOGO / CIRCLE;
export const CARD = { w: W * UNIT, h: H * UNIT, r: R * UNIT };

type Fade = Animated.AnimatedInterpolation<number>;
const EYES = [-9.4, 9.4];

/** `open` and `look` only when it wakes up. `k`: how big one unit is. */
export function Eyes({ k = UNIT, shut, open, look }: { k?: number; shut?: Fade; open?: Fade; look?: Fade }) {
  const dot = (x: number, y: number, r: number, c: string) => (
    <View
      key={x}
      style={{
        position: 'absolute',
        left: (W / 2 + x - r) * k,
        top: (H / 2 + y - r) * k,
        width: 2 * r * k,
        height: 2 * r * k,
        borderRadius: r * k,
        backgroundColor: c,
      }}
    />
  );
  const end = {
    position: 'absolute',
    top: -1.8 * k,
    width: 3.6 * k,
    height: 3.6 * k,
    borderRadius: 1.8 * k,
    backgroundColor: C.bg,
  } as const;
  const all = { position: 'absolute', left: 0, top: 0, width: W * k, height: H * k } as const;
  return (
    <View style={{ width: W * k, height: H * k }}>
      <Animated.View needsOffscreenAlphaCompositing style={[all, { opacity: shut ?? 1 }]}>
        {EYES.map((x) => (
          // half a ring with round ends, all placed from the same edges so no pixel sticks out
          <View
            key={x}
            style={{
              position: 'absolute',
              left: (W / 2 + x - 7.9) * k,
              top: (H / 2 - 0.5) * k,
              width: 15.8 * k,
              height: 7.9 * k,
            }}
          >
            <View style={{ flex: 1, overflow: 'hidden' }}>
              <View
                style={{
                  marginTop: -7.9 * k,
                  height: 15.8 * k,
                  borderRadius: 7.9 * k,
                  borderWidth: 3.6 * k,
                  borderColor: C.bg,
                }}
              />
            </View>
            <View style={[end, { left: 0 }]} />
            <View style={[end, { right: 0 }]} />
          </View>
        ))}
      </Animated.View>
      {open && look && (
        <Animated.View
          style={[
            all,
            {
              opacity: open,
              transform: [{ scaleY: open.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }],
            },
          ]}
        >
          {EYES.map((x) => dot(x, 0, 6, C.bg))}
          <Animated.View
            style={[
              all,
              {
                transform: [
                  { translateX: look.interpolate({ inputRange: [0, 1], outputRange: [0, 3 * k] }) },
                  { translateY: look.interpolate({ inputRange: [0, 1], outputRange: [0, 3.6 * k] }) },
                ],
              },
            ]}
          >
            {EYES.map((x) => dot(x - 1.6, -2, 1.9, '#fff'))}
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

/** The card alone, asleep. */
export const Asleep = ({ k = UNIT }: { k?: number }) => (
  <View style={{ backgroundColor: C.ink, borderRadius: R * k }}>
    <Eyes k={k} />
  </View>
);

export const Logo = () => (
  <View
    style={{
      width: LOGO,
      height: LOGO,
      borderRadius: LOGO,
      backgroundColor: C.ac,
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <Asleep />
  </View>
);

/** From `x` to `y` between two moments of `t`, a clock in ms. One clock on the native side: a busy start can't pull the pieces apart. */
export function between(
  t: Animated.Value,
  [from, to]: [number, number],
  [x, y]: [number, number],
  ease: ReturnType<typeof Easing.bezier> = OUT,
) {
  const steps = Array.from({ length: 17 }, (_, i) => i / 16);
  return t.interpolate({
    inputRange: steps.map((p) => from + (to - from) * p),
    outputRange: steps.map((p) => x + (y - x) * ease(p)),
    extrapolate: 'clamp',
  });
}

type Box = React.ComponentRef<typeof View>;
/** Where the pieces of the logo land on Home, and how to wake the card up from the last page of the setup. */
export const spots = {
  deck: null as Box | null,
  ring: null as Box | null,
  plus: null as Box | null,
  front: '',
  wake: (_from: { x: number; y: number }) => {},
};
export const mark = (name: 'deck' | 'ring' | 'plus') => (v: Box | null) => {
  spots[name] = v;
};

const frames = (n: number, then: () => void): unknown =>
  requestAnimationFrame(n > 1 ? () => frames(n - 1, then) : then);
let gone: Promise<void> | undefined;
/** The phone's own launch screen goes away, once the same logo is drawn under it. Then the app is drawn for real, which takes a slow phone a moment: done only after that, or the start of the motion is lost. */
export const showApp = () =>
  (gone ??= new Promise((ok) =>
    frames(2, () => {
      Splash.hide();
      setTimeout(() => frames(3, ok), 80);
    }),
  ));
