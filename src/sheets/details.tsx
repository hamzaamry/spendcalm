import { usePreventScreenCapture } from 'expo-screen-capture';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { expiry, groups, looksRight, readDetails, type Details } from '../engine/details';
import { useMoney, useStore } from '../state/Store';
import { failed, getDetails, setDetails, useKnown } from '../system/details';
import { isMe, useAway } from '../system/lock';
import { useUi } from '../ui/Host';
import { Chip, Cta, Field, H, Mute, Quiet, Row, Txt } from '../ui/kit';
import { C } from '../ui/theme';
import { Body, Hint } from './form';
import { Gone } from './pay';

/** On a card's page: add or change the numbers. They show on the card itself. */
export function CardNumbers({ card }: { card: string }) {
  const { say } = useStore();
  const ui = useUi();
  const known = useKnown(card);
  const change = async () => {
    try {
      if (await isMe('Change the card numbers')) ui.open('details', card);
    } catch (e) {
      say(failed(e));
    }
  };
  if (known === undefined) return null;
  if (!known)
    return (
      <Row
        title={
          <Txt w={600} c={C.or}>
            + Add the card number
          </Txt>
        }
        sub="to see and copy it on the card"
        onPress={() => ui.open('details', card)}
      />
    );
  return (
    <Row
      title="Card number"
      sub={`ends with ${known.last}`}
      right={<Chip label="Change" onPress={change} />}
      onPress={change}
    />
  );
}

export function DetailsForm({ arg }: { arg: string }) {
  usePreventScreenCapture('card');
  const c = useMoney().card(arg);
  const { say } = useStore();
  const ui = useUi();
  const [f, setF] = useState<Details>({ num: '', exp: '', cvc: '' });
  const [old, setOld] = useState(false);
  const set = (x: Partial<Details>) => setF((o) => ({ ...o, ...x }));
  useAway(ui.close);
  useEffect(() => {
    getDetails(arg).then(
      (d) => {
        if (d) {
          setF({ ...d, num: groups(d.num) });
          setOld(true);
        }
      },
      (e) => say(failed(e)),
    );
  }, [arg, say]);
  if (!c) return <Gone />;
  // changing already asked who I am, to show the old numbers
  const save = async (d: () => Details | null, done: string) => {
    try {
      const x = d();
      if (!old && !(await isMe(`Confirm for ${c.name}`))) return;
      await setDetails(arg, x);
      ui.close();
      say(done);
    } catch (e) {
      say(failed(e));
    }
  };
  const typing = { keyboardType: 'number-pad', autoComplete: 'off', importantForAutofill: 'no' } as const;
  return (
    <Body
      foot={
        <>
          {groups(f.num).length >= 19 && !looksRight(f.num) && (
            <Hint>One digit looks wrong. Compare it with the card.</Hint>
          )}
          <Cta label="Save" onPress={() => save(() => readDetails(f), 'Card number saved.')} />
          {old && (
            <Quiet red label="Remove the numbers" onPress={() => save(() => null, 'Card number removed.')} />
          )}
          <Quiet label="Cancel" onPress={ui.close} />
        </>
      }
    >
      <H>{c.name}, to pay online</H>
      <Mute style={{ marginTop: 6 }}>
        Kept encrypted on this phone only, behind your fingerprint or screen lock. Not in your saved copies.
      </Mute>
      <Field
        label="Card number"
        placeholder="0000 0000 0000 0000"
        {...typing}
        value={f.num}
        onChangeText={(t) => set({ num: groups(t) })}
      />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field
            label="Expiry date"
            placeholder="MM/YY"
            {...typing}
            value={f.exp}
            onChangeText={(t) => set({ exp: expiry(t) })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Security code"
            placeholder="3 digits on the back"
            {...typing}
            maxLength={4}
            value={f.cvc}
            onChangeText={(cvc) => set({ cvc })}
          />
        </View>
      </View>
    </Body>
  );
}
