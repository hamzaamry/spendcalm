import * as Clipboard from 'expo-clipboard';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Say } from '../engine/core';
import { network, type Details, type Network } from '../engine/details';

// Card numbers live only here, encrypted with a key that never leaves this phone.
// Never put them in the database: it is what backups are made of.
const KEY = 'card_details';
type All = Record<string, Details>;
const read = async (): Promise<All> => JSON.parse((await SecureStore.getItemAsync(KEY)) ?? '{}');
async function write(all: All) {
  await (Object.keys(all).length
    ? SecureStore.setItemAsync(KEY, JSON.stringify(all))
    : SecureStore.deleteItemAsync(KEY));
  tell(all);
}

// the last 4 digits and the brand may show without asking who it is, so only those stay in memory
type Known = { last: string; net: Network };
let known: Record<string, Known> | undefined;
let reading: Promise<void> | undefined;
const seen = new Set<() => void>();
function tell(all: All) {
  known = Object.fromEntries(
    Object.entries(all).map(([id, d]) => [id, { last: d.num.slice(-4), net: network(d.num) }]),
  );
  seen.forEach((f) => f());
}
function listen(f: () => void) {
  seen.add(f);
  // every card asks at once: one read answers them all
  if (!known)
    reading ??= read().then(tell, (e) => {
      reading = undefined;
      console.warn('[card numbers]', e);
    });
  return () => {
    seen.delete(f);
  };
}
/** null when this card has no number, undefined while looking. */
export const useKnown = (card: string) => useSyncExternalStore(listen, () => known && (known[card] ?? null));
export const failed = (e: unknown) =>
  e instanceof Say ? e.message : `That didn't work: ${(e as Error)?.message ?? e}`;

export const getDetails = async (card: string): Promise<Details | undefined> => (await read())[card];
export async function setDetails(card: string, d: Details | null) {
  const { [card]: _, ...rest } = await read();
  await write(d ? { ...rest, [card]: d } : rest);
}
/** A removed card takes its numbers with it. */
export async function keepDetailsOf(cards: string[]) {
  const all = await read();
  const kept = Object.fromEntries(Object.entries(all).filter(([id]) => cards.includes(id)));
  if (Object.keys(kept).length < Object.keys(all).length) await write(kept);
}
/** Marked as sensitive, so Android doesn't show it on the screen while copying. */
export const copySecret = (text: string) =>
  Clipboard.setStringAsync(text, { android: { isSensitive: true } });
