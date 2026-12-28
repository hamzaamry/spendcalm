import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Millimes } from '../engine/types';
import { Icon, Line, Num, Txt, useFmt } from './kit';

/** The Pluxee meal card, drawn like the real one. Every size is for a card 224 high, times `k`. */
export const isPluxee = (name: string) => name.trim().toLowerCase() === 'pluxee';
export const PLUXEE = { green: '#00eb5b', ink: '#1f1c45', paper: '#d9f7e4', rule: '#b5e8c8' };
const LEFT = 52;

export const Pluxee = ({ H, cross, children }: { H: number; cross?: boolean; children?: ReactNode }) => (
  <View
    style={{
      height: H,
      borderRadius: 16,
      backgroundColor: PLUXEE.green,
      overflow: 'hidden',
      boxShadow: '0 -5px 16px rgba(0,0,0,0.34)',
    }}
  >
    {cross && (
      <Svg
        width={(166 * H) / 224}
        height={(166 * H) / 224}
        viewBox="0 0 413 413"
        style={{ position: 'absolute', left: (15 * H) / 224, top: (44 * H) / 224 }}
      >
        <Path
          d="M0 0H134L207 73L279 0H413V134L340 207L413 279V413H279L207 340L134 413H0V279L73 207L0 134Z"
          fill="#58f397"
        />
      </Svg>
    )}
    {children}
  </View>
);

/** What the front says. The card number is in the deck, over it: it is its own button. */
export function PluxeeFront({ H, v, sub, front }: { H: number; v: Millimes; sub: string; front: boolean }) {
  const { T } = useFmt();
  const k = H / 224;
  if (!front)
    return (
      <Line style={{ height: 30, marginTop: 10, marginHorizontal: 20 }}>
        <Logo w={78} />
        <Txt w="pluxee" s={15} c={PLUXEE.ink} maxFontSizeMultiplier={1.15}>
          {T(v)}
        </Txt>
      </Line>
    );
  return (
    <>
      <View style={{ position: 'absolute', left: 21 * k, top: 21 * k }}>
        <Cutlery size={17 * k} />
      </View>
      <Txt
        w="pluxee"
        s={14 * k}
        c={PLUXEE.ink}
        maxFontSizeMultiplier={1}
        style={{ position: 'absolute', left: LEFT * k, top: 17 * k, letterSpacing: -0.15 }}
      >
        Repas
      </Txt>
      <View style={{ position: 'absolute', right: 15 * k, top: 15 * k }}>
        <Logo w={72 * k} />
      </View>
      <View style={{ position: 'absolute', left: LEFT * k, right: 20, bottom: 17 * k }}>
        <Num v={v} s={28} c={PLUXEE.ink} unit={PLUXEE.ink} w="pluxee" />
        <Txt
          w="pluxeeText"
          s={11.5}
          c={PLUXEE.ink}
          numberOfLines={1}
          maxFontSizeMultiplier={1.15}
          style={{ minHeight: 16, letterSpacing: -0.2 }}
        >
          {sub}
        </Txt>
      </View>
    </>
  );
}

export const pluxeeNumber = (H: number) => ({ left: (LEFT * H) / 224, top: H / 2 - 22 });
export const PluxeeNumber = ({ H, last }: { H: number; last: string }) => (
  <>
    <Stars w={(134 * H) / 224} />
    <Txt
      w="pluxee"
      s={(14.5 * H) / 224}
      c={PLUXEE.ink}
      maxFontSizeMultiplier={1}
      style={{ letterSpacing: -0.1 }}
    >
      {last}
    </Txt>
    <Icon name="eye" size={18} c={PLUXEE.ink} />
  </>
);

// heights are rounded up: Svg cuts them to a whole number, which shrinks the drawing
const E =
  'M1257 283H1088C1092 312 1110 331 1136 331C1156 331 1168 324 1180 312H1250C1232 357 1190 384 1134 384C1062 384 1010 335 1010 266C1010 197 1062 148 1134 148C1206 148 1258 197 1258 264ZM1088 241H1183C1177 217 1160 203 1135 203C1110 203 1093 217 1088 241Z';
const Logo = ({ w }: { w: number }) => (
  <Svg width={w} height={Math.ceil((w * 404) / 1430)} viewBox="104 64 1430 404">
    <Path
      d="M105 157H178V180C198 160 222 150 250 150C314 150 362 200 362 266C362 333 314 383 250 383C222 383 200 374 182 358V467H105ZM234 213a53.5 53.5 0 1 0 0 107a53.5 53.5 0 1 0 0-107ZM392 65H467V378H392ZM500 157H577V275C577 305 592 322 618 322C645 322 660 305 660 275V157H735V378H662V355C645 375 620 385 590 385C535 385 500 348 500 290ZM768 157H822L878 213L934 157H990V211L934 267L990 323V378H934L878 322L822 378H768V323L824 267L768 211Z"
      fill={PLUXEE.ink}
      fillRule="evenodd"
    />
    <Path d={E} fill={PLUXEE.ink} fillRule="evenodd" />
    <Path d={E} x={273} fill={PLUXEE.ink} fillRule="evenodd" />
  </Svg>
);
const Cutlery = ({ size }: { size: number }) => (
  <Svg width={size} height={size} viewBox="76 74 336 336">
    <Path
      d="M95 80V160C95 200 146 205 146 245C146 280 135 325 135 355a33 33 0 0 0 66 0C201 325 190 280 190 245C190 205 243 200 243 160V80M148 80V165M197 80V165M392 95V350a37 37 0 0 1-74 0V258H278V215C278 150 325 97 392 95ZM318 258H392"
      fill="none"
      stroke={PLUXEE.ink}
      strokeWidth={33}
    />
  </Svg>
);
/** Three groups of four hidden digits, each a flower of five petals. */
const Stars = ({ w }: { w: number }) => (
  <Svg width={w} height={Math.ceil((w * 20) / 315)} viewBox="-7.5 -10 315 20" style={{ marginBottom: 7 }}>
    {Array.from({ length: 60 }, (_, i) => (
      <Path
        key={i}
        d="M0-1.2C-1.5-3-2.1-4.6-2.1-5.7A2.1 2.1 0 0 1 2.1-5.7C2.1-4.6 1.5-3 0-1.2Z"
        transform={`translate(${Math.floor(i / 20) * 115 + (Math.floor(i / 5) % 4) * 21.9} 0) rotate(${(i % 5) * 72})`}
        fill={PLUXEE.ink}
      />
    ))}
  </Svg>
);
