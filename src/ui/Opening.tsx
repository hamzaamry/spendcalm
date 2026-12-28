import { usePathname } from 'expo-router';
import { useContext, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, useAnimatedValue, View } from 'react-native';
import type { Card } from '../engine/core';
import { opening, type Kind } from '../engine/opening';
import { todayISO } from '../engine/period';
import { useMoney, useStore } from '../state/Store';
import { Shut } from '../system/lock';
import { Asleep, between, CARD, Eyes, LOGO, Logo, showApp, spots } from './Calm';
import { RADIUS, STEP } from './Deck';
import { Busy } from './Host';
import { EASE, OUT, reduced } from './motion';
import { isPluxee, PLUXEE } from './Pluxee';
import { C, CARDS } from './theme';

type Point = { x: number; y: number };
type Spot = Point & { w: number; h: number }; // x, y: the middle
type Box = React.ComponentRef<typeof View>;
/** `soft`: the app is already on the screen, so the logo fades in over it. */
type Run = { kind: Kind; soft: boolean; from?: Point };

/** The logo comes apart and becomes Home. The first time each day the card wakes up; later that day its pieces just land. */
export function Opening() {
  const { settings, setSetting } = useStore();
  const shut = useContext(Shut);
  const busy = useContext(Busy);
  const on = settings.onboarded === '1';
  const home = usePathname() === '/' && on;
  const plan = (back: boolean): Run | null => {
    const kind = home && !busy && !reduced() && opening(settings.last_open, todayISO(), back);
    return kind ? { kind, soft: back } : null;
  };
  const [run, setRun] = useState(() => plan(false));
  // behind the lock the same logo is already there: nothing to fade in
  if (run?.soft && shut) setRun({ ...run, soft: false });

  // still open from yesterday: the card wakes up then too, but never over something I was doing
  const back = useRef(() => {});
  useEffect(() => {
    back.current = () => setRun((r) => r ?? plan(true));
  });
  useEffect(() => {
    let away = false;
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') away = true;
      else if (st === 'active' && away) {
        away = false;
        back.current();
      }
    });
    spots.wake = (from) => {
      if (!reduced()) setRun({ kind: 'wakes', soft: true, from });
    };
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (on && !run) void showApp();
  }, [on, run]);

  if (!run || shut) return null;
  const end = () => {
    setRun(null);
    if (settings.last_open !== todayISO())
      setSetting('last_open', todayISO()).catch((e) => console.warn('[opening]', e));
  };
  return <Play {...run} end={end} />;
}

type Land = { top: Point; size: Point; deck?: Spot; ring: Spot; plus: Spot };
/** Where everything is on Home, once it is all there. */
function find(root: Box | null): Land | null {
  const spot = (v: Box | null): Spot | undefined => {
    let s: Spot | undefined;
    v?.measureInWindow((x, y, w, h) => (s = w && h ? { x: x + w / 2, y: y + h / 2, w, h } : undefined));
    return s;
  };
  const [all, ring, plus] = [spot(root), spot(spots.ring), spot(spots.plus)];
  if (!all || !ring || !plus) return null;
  const top = { x: all.x - all.w / 2, y: all.y - all.h / 2 };
  const here = (s: Spot) => ({ ...s, x: s.x - top.x, y: s.y - top.y });
  const deck = spot(spots.deck);
  return { top, size: { x: all.w, y: all.h }, deck: deck && here(deck), ring: here(ring), plus: here(plus) };
}

const FADE = 120;
function Play({ kind, soft, from, end }: Run & { end: () => void }) {
  const root = useRef<Box>(null);
  const t = useAnimatedValue(0); // the clock, in ms
  const shown = useAnimatedValue(soft ? 0 : 1);
  const [land, setLand] = useState<Land | null>(null);
  const wakes = kind === 'wakes';
  useEffect(() => {
    let frame = 0;
    let was = '';
    let left = 180;
    if (soft) Animated.timing(shown, { toValue: 1, duration: FADE, useNativeDriver: true }).start();
    // Home may still be drawing: wait until everything stays in place
    const look = () => {
      const x = find(root.current);
      const now = JSON.stringify(x);
      if (x && now === was) setLand(x);
      else if (left--) frame = requestAnimationFrame(look);
      else void showApp().then(end);
      was = now;
    };
    look();
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one opening, played once
  }, []);
  useEffect(() => {
    if (!land) return;
    const time = wakes ? 1100 : 500;
    const a = Animated.timing(t, {
      toValue: time,
      duration: time,
      delay: soft ? FADE : 0, // seen asleep first
      easing: Easing.linear,
      useNativeDriver: true,
    });
    let off = false;
    void showApp().then(() => {
      if (!off) a.start(({ finished }) => finished && end());
    });
    return () => {
      off = true;
      a.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one opening, played once
  }, [land]);

  const veil: [number, number] = wakes ? [720, 890] : [330, 420];
  const over: [number, number] = wakes ? [930, 1100] : [430, 500];
  // faded as one picture: piece by piece, what is behind each of them would show through
  return (
    <Animated.View
      ref={root}
      collapsable={false}
      needsOffscreenAlphaCompositing
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { opacity: shown }]}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: C.bg, opacity: between(t, veil, [1, 0], Easing.linear) },
        ]}
      />
      {land ? (
        <Animated.View
          needsOffscreenAlphaCompositing
          style={[StyleSheet.absoluteFill, { opacity: between(t, over, [1, 0], Easing.linear) }]}
        >
          <Pieces t={t} wakes={wakes} from={from ?? { x: land.size.x / 2, y: land.size.y / 2 }} land={land} />
        </Animated.View>
      ) : (
        <View
          style={
            from
              ? { position: 'absolute', left: from.x - LOGO / 2, top: from.y - LOGO / 2 }
              : [StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]
          }
        >
          <Logo />
        </View>
      )}
    </Animated.View>
  );
}

/** Laid out where they land, and moved back to the logo: at 0 ms they look exactly like it. */
function Pieces({ t, wakes, from, land }: { t: Animated.Value; wakes: boolean; from: Point; land: Land }) {
  const { deck, ring, plus } = land;
  const cards = useMoney().s.cards;
  const front = cards.find((c) => c.id === spots.front) ?? cards[0];
  const order = deck ? [...cards.filter((c) => c !== front), front] : [];
  const n = order.length;
  const color = (c: Card) => (isPluxee(c.name) ? PLUXEE.green : CARDS[c.col]);
  const box = (s: Spot) =>
    ({ position: 'absolute', left: s.x - s.w / 2, top: s.y - s.h / 2, width: s.w, height: s.h }) as const;
  /** Card `i` of the deck on Home. */
  const place = (i: number): Spot => {
    const h = deck!.h - STEP * (n - 1);
    return { x: deck!.x, w: deck!.w, h, y: deck!.y - deck!.h / 2 + i * STEP + h / 2 };
  };
  const ease = wakes ? OUT : EASE; // the split is short: it must not be over in its first frames
  const move = (a: Point, b: Point, when: [number, number]) => [
    { translateX: between(t, when, [a.x - b.x, 0], ease) },
    { translateY: between(t, when, [a.y - b.y, 0], ease) },
  ];

  const goal = wakes ? { ...plus, w: 52 } : { ...ring, w: ring.w * 0.99 }; // the ring's line stops just inside its box
  const fly: [number, number] = wakes ? [303, 758] : [40, 310];
  const circle = (
    <Animated.View
      style={[
        box({ ...goal, w: LOGO, h: LOGO }),
        {
          borderRadius: LOGO,
          backgroundColor: C.ac,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [...move(from, goal, fly), { scale: between(t, fly, [1, goal.w / LOGO], ease) }],
        },
      ]}
    >
      {!wakes && (
        <Animated.View
          style={{
            width: LOGO * 0.818,
            height: LOGO * 0.818,
            borderRadius: LOGO,
            backgroundColor: C.s1,
            transform: [{ scale: between(t, [70, 310], [0, 1], ease) }],
          }}
        />
      )}
    </Animated.View>
  );
  const face = { ...from, w: CARD.w, h: CARD.h };

  // no card yet: only the circle has somewhere to go
  if (!n)
    return (
      <>
        {circle}
        <Animated.View style={[box(face), { opacity: between(t, wakes ? [450, 700] : [0, 150], [1, 0]) }]}>
          <Asleep />
        </Animated.View>
      </>
    );

  if (!wakes)
    return (
      <>
        {circle}
        {order.map((c, i) => {
          const to = place(i);
          const h = CARD.h / n;
          const start = { x: from.x, y: from.y - CARD.h / 2 + (i + 0.5) * h };
          const when: [number, number] = [80, 300 + 20 * i];
          const top = between(t, [0, 80], [i ? 0 : (CARD.r * to.w) / CARD.w, RADIUS]);
          const low = between(t, [0, 80], [i < n - 1 ? 0 : (CARD.r * to.w) / CARD.w, RADIUS]);
          const shape = {
            borderTopLeftRadius: top,
            borderTopRightRadius: top,
            borderBottomLeftRadius: low,
            borderBottomRightRadius: low,
          };
          const apart = (i - (n - 1) / 2) * 7.6;
          return (
            <Animated.View
              key={c.id}
              style={[
                box(to),
                shape,
                {
                  backgroundColor: C.ink,
                  opacity: between(t, [0, 1], [0, 1]), // its corners would show under the round card
                  transform: [
                    { translateY: between(t, [0, 80], [0, apart]) },
                    { translateY: between(t, when, [0, -apart], ease) },
                    ...move(start, to, when),
                    { scaleX: between(t, when, [CARD.w / to.w, 1], ease) },
                    { scaleY: between(t, when, [h / to.h, 1], ease) },
                  ],
                },
              ]}
            >
              <Animated.View
                style={[
                  StyleSheet.absoluteFill,
                  shape,
                  { backgroundColor: color(c), opacity: between(t, when, [0, 1], ease) },
                ]}
              />
            </Animated.View>
          );
        })}
        <Animated.View style={[box(face), { opacity: between(t, [0, 60], [1, 0]) }]}>
          <Asleep />
        </Animated.View>
      </>
    );

  const to = place(n - 1);
  const grow: [number, number] = [303, 683];
  const r = between(t, grow, [(CARD.r * to.w) / CARD.w, RADIUS]);
  return (
    <>
      {circle}
      {order.slice(0, -1).map((c, i) => {
        const at = place(i);
        const when: [number, number] = [445, 720 + 38 * Math.min(i, 2)];
        return (
          <Animated.View
            key={c.id}
            style={[
              box(at),
              {
                borderRadius: RADIUS,
                backgroundColor: color(c),
                opacity: between(t, [436, 455], [0, 1]),
                transform: [
                  { translateY: between(t, when, [to.y - at.y, 0]) },
                  { scale: between(t, when, [0.8, 1]) },
                ],
              },
            ]}
          />
        );
      })}
      <Animated.View
        style={[
          box(to),
          {
            borderRadius: r,
            backgroundColor: C.ink,
            transform: [
              ...move(from, to, grow),
              { scaleX: between(t, grow, [CARD.w / to.w, 1]) },
              { scaleY: between(t, grow, [CARD.h / to.h, 1]) },
            ],
          },
        ]}
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { borderRadius: r, backgroundColor: color(front), opacity: between(t, [797, 948], [0, 1]) },
          ]}
        />
      </Animated.View>
      <Animated.View
        style={[
          box({ ...to, w: CARD.w, h: CARD.h }),
          {
            opacity: between(t, [890, 967], [1, 0]),
            transform: [...move(from, to, grow), { scale: between(t, grow, [1, to.w / CARD.w]) }],
          },
        ]}
      >
        {/* awake, one look at what is below, and a blink once it is in place */}
        <Eyes
          shut={Animated.add(between(t, [38, 57], [1, 0]), between(t, [745, 777], [0, 1]))}
          open={Animated.subtract(between(t, [38, 114], [0, 1]), between(t, [720, 777], [0, 1]))}
          look={between(t, [133, 227], [0, 1])}
        />
      </Animated.View>
    </>
  );
}
