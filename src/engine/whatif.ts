import { sum, wholeDown, wholeUp, type Money } from './core';
import { addDays, daysBetween, inMonth, monthsBetween } from './period';
import type { ISODate, Millimes } from './types';

/** How much a price hurts: nothing changes | still enough each day | less than usual | much less | not enough money. */
export type Level = 'fits' | 'fine' | 'feel' | 'hurt' | 'no';
/** The one better idea, when buying it now is a bad one. */
export type Better =
  | { kind: 'wait'; on: ISODate | ''; day: Millimes; base: Millimes } // '' = the salary is late, any day now
  | { kind: 'savings'; goal?: string; left: Millimes; by?: ISODate; later?: ISODate } // no goal = money not in one
  | { kind: 'up'; per: Millimes; by: ISODate; mon: number };

const HISTORY = 28; // days of my payments needed before saying what is usual
const LOOK = 90;

/** What I spend on a normal day, counted like the number on Home. 0 while the app doesn't know me yet. */
export function usualDay(m: Money): Millimes {
  const oldest = m.s.tx[m.s.tx.length - 1]?.d;
  if (!oldest) return 0;
  const to = addDays(m.s.date, -1);
  const first = addDays(to, 1 - LOOK);
  const from = oldest > first ? oldest : first;
  const days = daysBetween(from, to) + 1;
  return days < HISTORY ? 0 : wholeDown(m.spentOn(from, to) / days);
}

/** Next month as it should start, if this month's money is used up by then. */
function nextMonth(m: Money) {
  if (!m.s.salary) return null;
  const n = m.copy();
  if (!m.s.due) n.roll(addDays(m.s.end, 1));
  const plan = n.paydaySuggestion();
  n.already(plan.sal);
  // food money that arrives before then: what the baskets don't need can't buy everything
  const baskets = sum(Object.values(plan.baskets), (x) => x);
  const food = Math.max(0, n.foodLeft() - m.foodLeft() - baskets);
  const free = n.paydayLeft(plan) - Math.max(0, m.free()) - m.bkSum() - food;
  return { on: m.s.due ? ('' as const) : n.s.date, free, days: n.days() };
}

/** Everything that doesn't depend on the price: worked out once, not on each key I type. */
export function outlook(m: Money) {
  const free = m.free();
  return {
    m,
    free,
    can: Math.max(0, free - m.foodOnly()), // the food card can't buy everything
    left: m.left(),
    days: m.days() - 1, // after today
    allow: m.allow(),
    usual: usualDay(m),
    next: nextMonth(m),
  };
}
export type Outlook = ReturnType<typeof outlook>;

/** What each day after today gets, if I buy it now. */
export const dayAfter = (o: Outlook, price: Millimes) => o.m.tomorrow(o.free - price);

function levelOf(o: Outlook, price: Millimes, day: Millimes, enough: Millimes): Level {
  if (price > o.can) return 'no';
  if (price <= o.left) return 'fits';
  if (day >= enough) return 'fine';
  return day >= enough / 2 ? 'feel' : 'hurt';
}

export function whatIf(o: Outlook, price: Millimes) {
  const day = dayAfter(o, price);
  const enough = Math.max(1000, o.usual || o.allow * 0.85); // nothing a day is never enough
  const level = levelOf(o, price, day, enough);
  const better = level === 'fits' || level === 'fine' ? null : (wait() ?? savings() ?? saveUp());
  return { level, day, better };

  function wait(): Better | null {
    if (!o.next || price > o.next.free) return null;
    const then = wholeDown((o.next.free - price) / o.next.days);
    if (then < enough * 0.8 || (level !== 'no' && then <= day)) return null;
    return { kind: 'wait', on: o.next.on, day: then, base: wholeDown(o.next.free / o.next.days) };
  }
  /** Never more than a third of my savings. */
  function savings(): Better | null {
    const { m } = o;
    if (price * 3 > m.sav()) return null;
    if (m.s.loose >= price) return { kind: 'savings', left: m.s.loose - price };
    const g = m.s.goals.filter((x) => x.saved >= price).sort((a, b) => b.saved - a.saved)[0];
    if (!g) return null;
    const per = m.per(g);
    // a goal that is already late has no date to move
    const plan =
      per && g.by > m.s.date
        ? { by: g.by as ISODate, later: inMonth(g.by as ISODate, Math.ceil(price / per)) }
        : {};
    return { kind: 'savings', goal: g.name, left: g.saved - price, ...plan };
  }
  /** With at most a quarter of what a month leaves me. */
  function saveUp(): Better | null {
    if (!o.next || o.next.free <= 0 || !o.m.s.cards.some((c) => c.type === 'save')) return null;
    const times = Math.max(2, Math.ceil(price / (o.next.free / 4)));
    if (times > 60) return null;
    const by = inMonth(o.next.on || o.m.start, times);
    return { kind: 'up', per: wholeUp(price / times), by, mon: monthsBetween(o.m.s.date, by) };
  }
}
