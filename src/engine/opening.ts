export type Kind = 'wakes' | 'lands';
/** The first opening of a day wakes the card up. Later that day its pieces land, unless the app was still open (`back`). */
export const opening = (last: string | undefined, today: string, back = false): Kind | null =>
  last !== today ? 'wakes' : back ? null : 'lands';
