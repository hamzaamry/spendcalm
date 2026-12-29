import { weekday, type Fmt, type Tx } from '../engine/core';
import { daysBetween } from '../engine/period';
import type { ISODate } from '../engine/types';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const WD = WEEK.map((d) => d.slice(0, 3));
export const dd = (d: ISODate) => +d.slice(8);
const full = (d: ISODate) => MONTHS[+d.slice(5, 7) - 1];
export const month = (d: ISODate) => full(d).slice(0, 3);
export const dayName = (d: ISODate) => WEEK[weekday(d) - 1];
/** "3 Jan" */
export const short = (d: ISODate) => `${dd(d)} ${month(d)}`;
/** "3 January" */
export const long = (d: ISODate) => `${dd(d)} ${full(d)}`;
/** "January", or "January 2028" when that is about a year away or more: never the name of this month again */
export const monthIn = (d: ISODate, now: ISODate) =>
  daysBetween(now, d) < 330 ? full(d) : `${full(d)} ${d.slice(0, 4)}`;
/** "Jan 2027" */
export const monthYear = (d: ISODate) => `${month(d)} ${d.slice(0, 4)}`;
/** "1 day", "2 days" */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** What ran by itself since the last time: one by one, or only how many when there are more than two. */
export function whatRan(auto: Tx[], T: Fmt) {
  const said = (t: Tx) =>
    t.k === 'move'
      ? `${T(t.a)} moved t${t.w.slice(1)}.`
      : `${t.w} ${t.k === 'in' ? 'arrived' : 'paid'}: ${T(t.a)}.`;
  if (auto.length <= 2) return auto.map(said).join(' ');
  const ins = auto.filter((t) => t.k === 'in').length;
  const moves = auto.filter((t) => t.k === 'move').length;
  const outs = auto.length - ins - moves;
  return [
    outs && `${plural(outs, 'automatic payment')} ${outs === 1 ? 'was' : 'were'} made.`,
    ins && `${plural(ins, 'top-up')} arrived.`,
    moves && `Money went to savings ${moves === 1 ? 'once' : `${moves} times`}.`,
  ]
    .filter(Boolean)
    .join(' ');
}
/** "25th" */
export const nth = (n: number) =>
  n + (n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));
