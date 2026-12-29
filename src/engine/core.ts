import { addDays, daysBetween, inMonth, monthsBetween } from './period';
import type { ISODate, Millimes } from './types';

/** Where money sits: c = card, p = basket or pot, g = goal, l = savings not in a goal, d = what's left of a debt. */
export type Key = `${'c' | 'p' | 'g' | 'l' | 'd'}:${string}`;
export type Move = [Key, Millimes];
export type Card = {
  id: string;
  name: string;
  col: number;
  type: 'normal' | 'food' | 'save';
  bal: Millimes;
  on?: ISODate;
}; // on: the day I typed its first balance
export type Job = {
  id: string;
  name: string;
  amt: Millimes;
  kind: 'in' | 'out' | 'pot' | 'basket'; // arrives by itself | paid by itself | saved up for a later bill | monthly limit
  from: string; // card id (where it arrives for 'in'), empty for baskets (any card can pay)
  to?: Key; // an 'out' that goes to a goal or to savings, instead of being paid
  held: Millimes; // what is in the pot or basket now
  limit?: Millimes;
  freq?: 'month' | 'week';
  day?: number;
  days?: number[]; // 1 = Monday
  skip?: ISODate; // asleep: nothing leaves up to and including this day
};
export type Goal = { id: string; name: string; saved: Millimes; target: Millimes; by: ISODate | '' };
export type Debt = { id: string; dir: 'owe' | 'owed'; name: string; total: Millimes; left: Millimes };
export type Tx = {
  id: string;
  n: number; // order within a day, newest highest
  d: ISODate; // day
  w: string; // what for
  a: Millimes; // amount
  k: 'pay' | 'in' | 'move' | 'debt';
  src: Key; // where it was paid from
  mv: Move[]; // what it changed, so it can be undone
  sub?: string;
  note?: string;
  bk?: string; // basket it was paid from
  auto?: boolean; // saved by the app, not by me
  job?: boolean; // an automatic payment
  jid?: string; // which one
  skip?: ISODate; // what it skipped when paid early, '' for nothing
  fix?: boolean; // a balance correction
  nd?: string; // the debt this entry created
  pd?: boolean; // the salary that opened its month
};
/** Everything that isn't a list. Saved as one settings row. */
export type Meta = {
  date: ISODate; // the day on screen
  ran: ISODate; // the last day automatic payments ran for
  starts: ISODate[]; // first day of every month so far, salary to salary
  end: ISODate; // last day of this one
  payDay: number;
  salary: Millimes;
  salaryTo?: string; // the card it arrives on; the first normal card until I choose
  due: boolean;
  chk: boolean;
  hide: boolean;
  seq: number;
  loose: Millimes;
  cats: string[];
  ord: Record<string, string[]>;
  gone: Record<string, string>; // names of removed cards, goals, baskets
};
export type State = Meta & { cards: Card[]; jobs: Job[]; goals: Goal[]; debts: Debt[]; tx: Tx[] };
export const LISTS = ['cards', 'jobs', 'goals', 'debts', 'tx'] as const;

/** A sentence for the user: the action was refused and nothing changed. */
export class Say extends Error {}

// ponytail: random id is enough for one phone's local DB; no sync, no collisions to worry about.
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
export const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);
const DT = 1000;
export const wholeUp = (m: Millimes) => Math.ceil(m / DT) * DT;
export const wholeDown = (m: Millimes) => Math.floor(m / DT) * DT;
export const weekday = (d: ISODate) => {
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(y, m - 1, dd).getDay() || 7;
};
const kid = (k: string) => k.slice(2);
/** Where it is listed in Plan. */
export const sortOf = (j: Job) => (j.to ? 'save' : j.kind);

export const DEFAULT_CATS = ['Groceries', 'Going out', 'Transport', 'Clothes', 'Health', 'Bill', 'Other'];
/** Last day of the month in progress: the day before the next payday after `d`. */
export const endAfter = (d: ISODate, payDay: number) => {
  const e = inMonth(d, 0, payDay);
  return addDays(e > d ? e : inMonth(d, 1, payDay), -1);
};
export const emptyState = (today: ISODate): State => ({
  date: today,
  ran: today,
  starts: [today],
  end: endAfter(today, 25),
  payDay: 25,
  salary: 0,
  due: false,
  chk: false,
  hide: false,
  seq: 0,
  loose: 0,
  cats: [...DEFAULT_CATS],
  ord: {},
  gone: {},
  cards: [],
  jobs: [],
  goals: [],
  debts: [],
  tx: [],
});

export type PayForm = { id?: string; amt: Millimes; what: string; from: Key; d?: ISODate }; // what: 'b:<basket id>' or a name
export type PaydayForm = {
  sal: Millimes;
  goals: Record<string, Millimes>;
  baskets: Record<string, Millimes>;
  fun: Millimes;
  in?: boolean; // it was already in the balance I typed for its card
};

/** Entries from day `d` on. The list is newest first, so older ones are never looked at. */
export function since(tx: Tx[], d: ISODate) {
  let from = 0;
  let to = tx.length;
  while (from < to) {
    const middle = (from + to) >> 1;
    if (tx[middle].d >= d) from = middle + 1;
    else to = middle;
  }
  return tx.slice(0, from);
}

/** All money rules. Reading never changes `s`; actions change it, so call them on a `copy()`. */
export class Money {
  constructor(readonly s: State) {}
  /** Entries are never changed in place, only replaced, so they can be shared with the copy. */
  copy() {
    const { tx, ...rest } = this.s;
    return new Money({ ...(JSON.parse(JSON.stringify(rest)) as Omit<State, 'tx'>), tx: [...tx] });
  }

  // ---------- reading
  card = (id: string) => this.s.cards.find((c) => c.id === id);
  job = (id: string) => this.s.jobs.find((j) => j.id === id);
  goal = (id: string) => this.s.goals.find((g) => g.id === id);
  debt = (id: string) => this.s.debts.find((d) => d.id === id);
  get start() {
    return this.s.starts[this.s.starts.length - 1];
  }
  sav() {
    return sum(this.s.goals, (g) => g.saved) + this.s.loose;
  }
  /** What its goal still needs; no limit for anything else. */
  gap(j: Job) {
    const g = j.to?.[0] === 'g' && this.goal(kid(j.to));
    return g ? Math.max(0, g.target - g.saved) : Infinity;
  }
  /** What it moves next: the last time, only what the goal still needs. */
  once(j: Job) {
    return Math.min(j.amt, this.gap(j));
  }
  /** What goes to this goal, or to savings, by itself. */
  autoTo(k: Key) {
    return this.s.jobs.find((j) => j.to === k);
  }
  /** The day its goal is reached, if nothing else goes in or out. */
  ready(j: Job): ISODate | undefined {
    const d = this.next(j);
    const times = Math.ceil(this.gap(j) / j.amt) - 1; // after the next one
    if (!d || times > 1200) return undefined;
    if (j.freq !== 'week') return inMonth(d, times, j.day);
    const n = j.days!.length;
    let on = addDays(d, 7 * Math.floor(times / n));
    for (let i = times % n; i > 0;) if (j.days!.includes(weekday((on = addDays(on, 1))))) i--;
    return on;
  }
  hit(j: Job, d: ISODate) {
    return !(j.skip && d <= j.skip) && this.gap(j) > 0 && this.falls(j, d);
  }
  /** One of its days, asleep or not, and whatever its goal needs. */
  private falls(j: Job, d: ISODate) {
    if (j.kind !== 'out' && j.kind !== 'in') return false;
    return j.freq === 'week' ? !!j.days?.includes(weekday(d)) : d === inMonth(d, 0, j.day ?? 1);
  }
  /** How many times `j` is paid from `a` to `b`. */
  occ(j: Job, a: ISODate, b: ISODate) {
    let n = 0;
    if (j.kind === 'out' && j.freq !== 'week') {
      for (let i = 0, d = inMonth(a, 0, j.day); d <= b; d = inMonth(a, ++i, j.day))
        if (d >= a && this.hit(j, d)) n++;
      return n;
    }
    for (let d = a; d <= b; d = addDays(d, 1)) if (this.hit(j, d)) n++;
    return n;
  }
  /** The first day automatic payments haven't run for. */
  get fresh() {
    return addDays(this.s.ran > this.s.date ? this.s.ran : this.s.date, 1);
  }
  next(j: Job) {
    const from = j.skip && j.skip > this.fresh ? j.skip : this.fresh;
    for (let d = from, i = 0; i < 70; i++, d = addDays(d, 1)) if (this.hit(j, d)) return d;
  }
  /** Holds nothing until payday: a payment with none left before then, or a basket or pot I put to sleep. */
  asleep(j: Job) {
    if (j.kind === 'out') return !this.occ(j, this.fresh, this.s.end);
    return j.kind !== 'in' && !!j.skip && !j.held;
  }
  /** The `skip` that lets a payment sleep until payday, and then for `more` payments. */
  private nap(j: Job, more: number) {
    const last = addDays(this.s.end, 366);
    let skip: ISODate | undefined;
    for (let d = this.fresh; d <= last; d = addDays(d, 1)) {
      if (!this.falls(j, d)) continue;
      if (d > this.s.end && more-- <= 0) break;
      skip = d;
    }
    return skip;
  }
  /** How many payments after payday it sleeps through. */
  extra(j: Job) {
    let n = 0;
    if (j.skip)
      for (let d = addDays(this.s.end, 1); d <= j.skip; d = addDays(d, 1)) if (this.falls(j, d)) n++;
    return n;
  }
  baskets() {
    return this.s.jobs.filter((j) => j.kind === 'basket');
  }
  held(j: Job) {
    return j.kind === 'out' ? Math.min(this.gap(j), j.amt * this.occ(j, this.fresh, this.s.end)) : j.held;
  }
  cHeld(id: string) {
    return sum(
      this.s.jobs.filter((j) => j.from === id && j.kind !== 'basket'),
      (j) => this.held(j),
    );
  }
  cBal(c: Card) {
    return c.type === 'save' ? this.sav() : c.bal;
  }
  pool() {
    return this.s.cards.filter((c) => c.type !== 'save');
  }
  main() {
    return this.s.cards.filter((c) => c.type === 'normal');
  }
  salaryCard() {
    return this.main().find((c) => c.id === this.s.salaryTo) ?? this.main()[0];
  }
  bkSum() {
    return sum(this.baskets(), (j) => j.held);
  }
  foodLeft() {
    return sum(
      this.pool().filter((c) => c.type === 'food'),
      (c) => c.bal - this.cHeld(c.id),
    );
  }
  /** Baskets can be paid with any card: the food card covers them first, the salary's card covers the rest. */
  basketShare(c: Card) {
    return c === this.salaryCard() ? Math.max(0, this.bkSum() - Math.max(0, this.foodLeft())) : 0;
  }
  cFree(c: Card) {
    return c.type === 'save' ? this.sav() : c.bal - this.cHeld(c.id) - this.basketShare(c);
  }
  /** Free money that only exists on the food card (more on it than all baskets need). */
  foodOnly() {
    return Math.max(0, this.foodLeft() - this.bkSum());
  }
  free() {
    return sum(this.pool(), (c) => c.bal - this.cHeld(c.id)) - this.bkSum();
  }
  days() {
    return Math.max(1, daysBetween(this.s.date, this.s.end) + 1);
  }
  /** Time to ask if the salary arrived. */
  get salaryNear() {
    return this.s.due || (this.s.salary > 0 && this.days() <= 3);
  }
  /** What a day, or all days up to `to`, took from the daily number: no baskets, no automatic payments. */
  spentOn(d: ISODate, to = d) {
    return sum(
      since(this.s.tx, d).filter(
        (t) =>
          t.k === 'pay' &&
          !t.job &&
          !t.fix &&
          !(t.bk && !t.mv.some((x) => x[0][0] === 'c')) && // a basket, from before the app
          t.d <= to &&
          t.src[0] === 'c' &&
          this.card(kid(t.src)),
      ),
      (t) =>
        t.a +
        sum(
          t.mv.filter((m) => m[0][0] === 'p'),
          (m) => m[1],
        ),
    );
  }
  spentToday() {
    return this.spentOn(this.s.date);
  }
  allow(f = this.free(), spent = this.spentToday()) {
    return Math.max(0, wholeDown((f + spent) / this.days()));
  }
  left(f = this.free(), spent = this.spentToday()) {
    return Math.max(0, this.allow(f, spent) - spent);
  }
  /** What each day after today gets. */
  tomorrow(f = this.free()) {
    return Math.max(0, wholeDown(f / Math.max(1, this.days() - 1)));
  }
  /** What a key points at. Savings outside a goal ('l') is only a number, so nothing. */
  private holder(k: string): Card | Job | Goal | Debt | undefined {
    const id = kid(k);
    switch (k[0]) {
      case 'c':
        return this.card(id);
      case 'p':
        return this.job(id);
      case 'g':
        return this.goal(id);
      case 'd':
        return this.debt(id);
    }
  }
  nm(k: string): string | undefined {
    return k[0] === 'l' ? 'Savings' : (this.holder(k)?.name ?? this.s.gone[k]);
  }
  avail(k: Key): Millimes {
    const id = kid(k);
    switch (k[0]) {
      case 'c': {
        const card = this.card(id);
        return card ? this.cBal(card) : 0;
      }
      case 'p':
        return this.job(id)?.held ?? 0;
      case 'g':
        return this.goal(id)?.saved ?? 0;
      default:
        return this.s.loose;
    }
  }
  /** The most a payment can take from there. */
  room(k: Key): Millimes {
    if (k[0] === 'p') return this.card(this.job(kid(k))?.from ?? '')?.bal ?? 0;
    const c = k[0] === 'c' && this.card(kid(k));
    return this.avail(k) + (c && c.type === 'food' ? Math.max(0, this.salaryCard()?.bal ?? 0) : 0);
  }
  /** The day of the next salary to come. */
  get nextSalary() {
    return this.s.due ? this.start : addDays(this.s.end, 1);
  }
  /** What a goal needs from each salary to be ready on time. */
  per(g: Goal) {
    if (!g.by) return 0;
    const months = Math.max(1, monthsBetween(this.nextSalary, g.by));
    return wholeUp(Math.max(0, g.target - g.saved) / months);
  }
  /** Its month is over and the money isn't there yet. */
  late(g: Goal) {
    return !!g.by && g.saved < g.target && monthsBetween(g.by, this.s.date) > 0;
  }
  /** What I pay most often, with the amount and card of the last time. */
  usual(): Tx[] {
    const c = new Map<string, { n: number; t: Tx }>();
    for (const t of this.s.tx) {
      if (t.k !== 'pay' || t.job || t.fix || !this.live(t.src)) continue;
      const x = c.get(t.w);
      if (x) x.n++;
      else c.set(t.w, { n: 1, t });
    }
    return [...c.values()]
      .sort((a, b) => b.n - a.n)
      .slice(0, 4)
      .map((x) => x.t);
  }
  /** False when the card behind a move was removed. */
  private hasCard(k: Key) {
    if (k[0] === 'c') return !!this.card(kid(k));
    return k[0] === 'p' || k[0] === 'd' || this.s.cards.some((c) => c.type === 'save');
  }
  private live(k: Key) {
    return k[0] === 'l' || (k[0] !== 'd' && !!this.holder(k));
  }

  // ---------- moving money
  /** A food card that is too small takes the rest from the salary's card. */
  split(k: Key, a: Millimes): Move[] {
    const c = k[0] === 'c' && this.card(kid(k));
    const m = this.salaryCard();
    if (!c || c.type !== 'food' || !m || a <= c.bal) return [[k, -a]];
    const own = Math.max(0, c.bal);
    return [...(own ? [[k, -own] as Move] : []), [`c:${m.id}`, own - a]];
  }
  /** The card behind a pot or basket. Any card pays a basket, so its money is taken from the salary's one. */
  private under(k: Key): Key {
    const id = this.job(kid(k))?.from || this.salaryCard()?.id;
    this.need(id, 'Add a card first, in Settings.');
    return `c:${id}`;
  }
  /** Taking `a` out of a place; a pot that is too small takes the rest from its card's free money. */
  out(k: Key, a: Millimes): Move[] {
    return k[0] === 'p'
      ? [
          [k, -Math.min(a, this.avail(k))],
          [this.under(k), -a],
        ]
      : this.split(k, a);
  }
  inn(k: Key, a: Millimes): Move[] {
    return k[0] === 'p'
      ? [
          [k, a],
          [this.under(k), a],
        ]
      : [[k, a]];
  }
  /** From before I typed this card's balance, so already out of it: only history, and this month's basket. */
  old(f: Pick<PayForm, 'from' | 'd'>) {
    const c = f.from[0] === 'c' && this.card(kid(f.from));
    return !!c && !!f.d && f.d < (c.on ?? this.s.starts[0]);
  }
  /** The basket goes down whichever card pays; anything over comes from free money. Last month's baskets are closed. */
  payMv(f: Pick<PayForm, 'amt' | 'what' | 'from' | 'd'>): Move[] {
    const j = f.what.startsWith('b:') ? this.job(kid(f.what)) : undefined;
    const b = j && (f.d ?? this.s.date) >= this.start ? Math.min(f.amt, j.held) : 0;
    return [...(j && b ? [[`p:${j.id}`, -b] as Move] : []), ...(this.old(f) ? [] : this.out(f.from, f.amt))];
  }
  apply(mv: Move[], sign = 1) {
    const s = this.s;
    for (const [k, v] of mv) {
      const a = v * sign;
      const id = kid(k);
      if (k[0] === 'c') {
        const c = this.card(id);
        if (c) {
          if (c.type === 'save') s.loose += a;
          else c.bal += a;
        }
      } else if (k[0] === 'p') {
        const j = this.job(id);
        if (j) j.held = Math.max(0, j.held + a);
      } else if (k[0] === 'g') {
        const g = this.goal(id);
        if (g) g.saved += a;
        else s.loose += a;
      } else if (k[0] === 'd') {
        const d = this.debt(id);
        if (d) d.left += a;
      } else s.loose += a;
    }
  }
  /** Put a payment's money back. A basket from an earlier month was already refilled, so it stays as it is. */
  private revert(t: Tx) {
    this.apply(
      t.d < this.start ? t.mv.filter((m) => m[0][0] !== 'p' || this.job(kid(m[0]))?.kind !== 'basket') : t.mv,
      -1,
    );
  }
  private rec(w: string, a: Millimes, k: Tx['k'], mv: Move[], x: Partial<Tx> & { src: Key }) {
    this.apply(mv);
    const t: Tx = { id: newId(), n: ++this.s.seq, d: this.s.date, w, a, k, mv, ...x };
    const i = this.s.tx.findIndex((o) => o.d <= t.d); // newest first
    this.s.tx.splice(i < 0 ? this.s.tx.length : i, 0, t);
    return t;
  }
  private need(ok: unknown, msg: string): asserts ok {
    if (!ok) throw new Say(msg);
  }
  private amount(a: Millimes) {
    this.need(Number.isSafeInteger(a) && a > 0, 'Type an amount, like 13.2');
  }
  private name(n: string) {
    const t = n.trim();
    this.need(t, 'Give it a name.');
    return t;
  }
  private place(k: Key | '') {
    this.need(k && this.live(k), this.s.cards.length ? 'Pick a card.' : 'Add a card first, in Settings.');
  }
  private enough(a: Millimes, has: Millimes, T: Fmt) {
    this.need(a <= has, `There's only ${T(Math.max(0, has))} there. Pick another place.`);
  }

  // ---------- actions. Each returns a short message, or throws Say.
  pay(f: PayForm, T: Fmt) {
    this.amount(f.amt);
    this.place(f.from);
    const o = f.id ? this.s.tx.find((t) => t.id === f.id) : undefined;
    this.need(!f.id || o, 'This payment is gone.');
    if (o) {
      this.revert(o);
      this.s.tx = this.s.tx.filter((t) => t !== o);
    }
    const old = this.old(f);
    if (!old) this.enough(f.amt, this.room(f.from), T);
    const j = f.what.startsWith('b:') ? this.job(kid(f.what)) : undefined;
    this.need(j || (f.what && !f.what.startsWith('b:')), 'Pick what it was for.');
    const mv = this.payMv(f);
    // an edited payment stays the same entry
    const kept: Partial<Tx> = o
      ? {
          id: o.id,
          note: o.note,
          auto: o.auto,
          job: o.job,
          fix: o.fix,
          jid: o.jid,
          skip: o.skip, // '' means it had skipped nothing
        }
      : {};
    const cs = mv.filter((m) => m[0][0] === 'c');
    this.rec(j ? j.name : f.what, f.amt, 'pay', mv, {
      src: f.from,
      d: f.d ?? this.s.date,
      ...(cs.length > 1 && { sub: cs.map((m) => this.nm(m[0])).join(' + ') }),
      ...(j && { bk: j.id }),
      ...kept,
    });
    const left = j && mv[0]?.[0][0] === 'p' ? `${j.name}: ${T(j.held)} left.` : '';
    if (old) return `Saved in your history. ${this.nm(f.from)} stays the same. ${left}`.trim();
    return left || 'Saved.';
  }
  /** Same payment as last time, today. */
  again(id: string, T: Fmt) {
    const t = this.s.tx.find((x) => x.id === id);
    this.need(t, 'This payment is gone.');
    return this.pay({ amt: t.a, what: t.bk && this.job(t.bk) ? `b:${t.bk}` : t.w, from: t.src }, T);
  }
  receive(f: { amt: Millimes; what: string; from: Key }, T: Fmt) {
    this.amount(f.amt);
    this.place(f.from);
    if (f.what.startsWith('d:')) return this.settle({ id: kid(f.what), amt: f.amt, from: f.from }, T);
    this.rec(f.what, f.amt, 'in', this.inn(f.from, f.amt), { src: f.from });
    return 'Saved.';
  }
  transfer(f: { amt: Millimes; from: Key; to: Key | '' }, T: Fmt) {
    this.amount(f.amt);
    this.place(f.from);
    this.need(f.to && this.live(f.to), 'Pick where it goes.');
    this.need(f.to !== f.from, 'Pick two different places.');
    this.enough(f.amt, f.from[0] === 'c' ? this.cFree(this.card(kid(f.from))!) : this.avail(f.from), T);
    this.rec(`To ${this.nm(f.to)}`, f.amt, 'move', [...this.out(f.from, f.amt), ...this.inn(f.to, f.amt)], {
      src: f.from,
      sub: `from ${this.nm(f.from)}`,
    });
    return 'Moved.';
  }
  addDebt(f: { dir: Debt['dir']; name: string; amt: Millimes; from: Key | '' }, T: Fmt) {
    this.amount(f.amt);
    const name = this.name(f.name);
    const owe = f.dir === 'owe';
    if (f.from) {
      this.place(f.from);
      if (!owe) this.enough(f.amt, this.room(f.from), T);
    }
    const d: Debt = { id: newId(), dir: f.dir, name, total: f.amt, left: f.amt };
    this.s.debts.push(d);
    if (f.from) {
      const link = { src: f.from, nd: d.id };
      if (owe) this.rec(`Borrowed from ${name}`, f.amt, 'in', this.inn(f.from, f.amt), link);
      else this.rec(`Lent to ${name}`, f.amt, 'debt', this.split(f.from, f.amt), link);
    }
    return 'Saved.';
  }
  settle(f: { id: string; amt: Millimes; from: Key }, T: Fmt) {
    this.amount(f.amt);
    this.place(f.from);
    const d = this.debt(f.id);
    this.need(d, 'This debt is gone.');
    this.need(
      f.amt <= d.left,
      d.dir === 'owe' ? `Only ${T(d.left)} is left.` : `${d.name} only owes you ${T(d.left)}.`,
    );
    const back: Move = [`d:${d.id}`, -f.amt];
    if (d.dir === 'owe') {
      this.enough(f.amt, this.room(f.from), T);
      this.rec(`Paid back ${d.name}`, f.amt, 'debt', [...this.out(f.from, f.amt), back], { src: f.from });
    } else
      this.rec(`${d.name} paid me back`, f.amt, 'in', [...this.inn(f.from, f.amt), back], { src: f.from });
    return d.left > 0 ? `${T(d.left)} left with ${d.name}.` : `All settled with ${d.name}.`;
  }
  delDebt(id: string) {
    this.s.debts = this.s.debts.filter((d) => d.id !== id);
    return 'Debt removed.';
  }
  /** What a basket holds with `amt` a month: what was already spent from it stays spent. */
  kept(o: Job | undefined, amt: Millimes) {
    return o && !this.asleep(o) ? Math.max(0, o.held + amt - o.amt) : amt;
  }
  /** `left`: what is still in it now, when I say so. Nothing left puts it to sleep until payday. */
  saveBasket(f: { id?: string; name: string; amt: Millimes; left?: Millimes }) {
    this.amount(f.amt);
    const name = this.name(f.name);
    const o = f.id ? this.job(f.id) : undefined;
    this.need(
      !this.baskets().some((j) => j !== o && j.name.toLowerCase() === name.toLowerCase()),
      `You already have a basket called ${name}.`,
    );
    const kept = this.kept(o, f.amt);
    const z = f.left === undefined ? !!o && this.asleep(o) : !f.left;
    const held = z ? 0 : (f.left ?? kept);
    this.need(held <= Math.max(f.amt, kept), "There can't be more left than it gets in a month.");
    const x = { name, amt: f.amt, held, skip: z ? this.s.end : undefined };
    if (o) Object.assign(o, x);
    else this.s.jobs.push({ id: newId(), kind: 'basket', from: '', ...x });
    return `${name} saved${z ? ', asleep' : ''}.`;
  }
  /** `z`: asleep until payday (0), or for that many payments more. */
  saveJob(f: Omit<Job, 'id' | 'held' | 'skip'> & { id?: string; z?: number }) {
    this.amount(f.amt);
    const o = f.id ? this.job(f.id) : undefined;
    if (f.to) this.canSave(f.to, f.from, o);
    const name = f.to ? `To ${this.nm(f.to)}` : this.name(f.name);
    this.need(
      this.pool().some((c) => c.id === f.from),
      this.pool().length ? 'Pick a card.' : 'Add a card first, in Settings.',
    );
    this.need(f.kind === 'pot' || f.freq !== 'week' || f.days?.length, 'Pick at least one day.');
    const j: Job = { id: o?.id ?? newId(), name, amt: f.amt, kind: f.kind, from: f.from, held: 0 };
    if (f.to) j.to = f.to;
    if (f.kind === 'pot') {
      if (f.limit) j.limit = f.limit;
      const kept = o?.kind === 'pot' && !this.asleep(o) ? o.held : f.amt;
      j.held = f.z === undefined ? (j.limit ? Math.min(kept, j.limit) : kept) : 0;
      if (f.z !== undefined) j.skip = this.s.end;
    } else {
      j.freq = f.freq ?? 'month';
      if (j.freq === 'week') j.days = [...f.days!].sort((a, b) => a - b);
      else j.day = Math.min(31, Math.max(1, Math.round(f.day ?? 1)));
      if (j.kind === 'in') j.skip = o?.skip;
      else if (f.z !== undefined) j.skip = this.nap(j, f.z);
      if (o && o.freq !== 'week' && j.freq === 'month' && o.day !== j.day) {
        // a new day counts from the month after the last one that ran, or that it slept through
        const ran = since(this.s.tx, inMonth(this.s.date, 0)).find((t) => t.auto && t.jid === o.id)?.d ?? '';
        const last = j.skip && o.skip && o.skip > ran ? o.skip : ran;
        const keep = last && inMonth(last, 0, 31);
        if (keep && keep > (j.skip ?? '')) j.skip = keep;
      }
    }
    if (o) this.s.jobs[this.s.jobs.indexOf(o)] = j;
    else this.s.jobs.push(j);
    return `${j.to ? 'Saved' : `${name} saved`}${this.asleep(j) ? ', asleep' : ''}.`;
  }
  private canSave(to: Key, from: string, o?: Job) {
    this.need(
      this.s.cards.some((c) => c.type === 'save'),
      'Add a savings card first.',
    );
    this.need(this.live(to), 'Pick a goal.');
    this.need(
      this.main().some((c) => c.id === from),
      this.main().length ? 'Pick a card.' : 'Add a card first, in Settings.',
    );
    const other = this.autoTo(to);
    // two of them would each set money aside for what is missing only once
    this.need(!other || other === o, `${this.nm(to)} already gets money by itself. Change that one in Plan.`);
    const g = this.goal(kid(to));
    this.need(!g || o?.to === to || g.saved < g.target, `${g?.name} is already full.`);
  }
  /** Basket, pot, top-up or automatic payment. Whatever it held is free again. */
  delJob(id: string) {
    const j = this.job(id);
    this.need(j, 'Already removed.');
    this.s.jobs = this.s.jobs.filter((x) => x !== j);
    this.s.gone[`p:${id}`] = j.name;
    return `${j.name} removed.`;
  }
  saveGoal(f: { id?: string; name: string; amt: Millimes; mon: number }) {
    this.amount(f.amt);
    const g = {
      name: this.name(f.name),
      target: f.amt,
      by: f.mon > 0 ? inMonth(this.s.date, Math.min(600, Math.round(f.mon)), 1) : ('' as const),
    };
    this.need(
      this.s.cards.some((c) => c.type === 'save'),
      'Add a savings card first.',
    );
    const o = f.id ? this.goal(f.id) : undefined;
    const auto = o && this.autoTo(`g:${o.id}`);
    if (auto) auto.name = `To ${g.name}`;
    if (o) Object.assign(o, g);
    else this.s.goals.push({ id: newId(), saved: 0, ...g });
    return 'Goal saved.';
  }
  delGoal(id: string) {
    const g = this.goal(id);
    this.need(g, 'Already removed.');
    this.s.loose += g.saved;
    this.s.goals = this.s.goals.filter((x) => x !== g);
    this.s.gone[`g:${id}`] = g.name;
    const auto = this.autoTo(`g:${id}`);
    if (auto) this.delJob(auto.id);
    return `${g.name} removed. Its money stays in Savings${auto ? ', and nothing goes there by itself any more' : ''}.`;
  }
  /** `bal` is only used for a new card and for savings; other balances change through check(). */
  saveCard(f: { id?: string; name: string; col: number; type: Card['type']; bal: Millimes }) {
    const name = this.name(f.name);
    let c = f.id ? this.card(f.id) : undefined;
    if (!c) {
      this.need(
        f.type !== 'save' || !this.s.cards.some((x) => x.type === 'save'),
        'You already have a savings card.',
      );
      c = {
        id: newId(),
        name,
        col: f.col,
        type: f.type,
        bal: f.type === 'save' ? 0 : f.bal,
        on: this.s.date,
      };
      this.s.cards.push(c);
      if (c.type === 'save') this.s.loose += f.bal - this.sav();
    } else {
      Object.assign(c, { name, col: f.col });
      const d = f.bal - this.sav();
      if (c.type === 'save' && d) {
        this.need(this.s.loose + d >= 0, 'Your goals hold more than that. Take money out of a goal first.');
        this.rec('Savings corrected', Math.abs(d), 'move', [['l:', d]], {
          src: 'l:',
          fix: true,
          sub: d > 0 ? 'more than expected' : 'less than expected',
        });
      }
    }
    return `${name} saved.`;
  }
  delCard(id: string, T: Fmt) {
    const c = this.card(id);
    this.need(c, 'Already removed.');
    this.need(this.cBal(c) === 0, `${c.name} still has ${T(this.cBal(c))}. Move or correct it first.`);
    this.need(c.type !== 'save' || !this.s.goals.length, 'Remove your goals first.');
    const used = this.s.jobs
      .filter((j) => (j.kind !== 'basket' && j.from === id) || (c.type === 'save' && j.to))
      .map((j) => j.name);
    // the last normal card can go: there is no other to choose
    if (this.s.salaryTo === id && this.main().length > 1) used.unshift('Salary');
    this.need(
      !used.length,
      `${used.join(', ')} still ${used.length > 1 ? 'use' : 'uses'} it. Change that in Plan first.`,
    );
    this.s.cards = this.s.cards.filter((x) => x !== c);
    this.s.gone[`c:${id}`] = c.name;
    return `${c.name} removed.`;
  }
  saveSalary(f: { amt: Millimes; day: number; card?: string }) {
    this.amount(f.amt);
    if (f.card) {
      this.need(
        this.main().some((c) => c.id === f.card),
        'Pick a card.',
      );
      this.s.salaryTo = f.card;
    }
    this.s.salary = f.amt;
    const day = Math.min(31, Math.max(1, Math.round(f.day) || 25));
    if (day !== this.s.payDay) {
      const { date, end, tx } = this.s;
      // this month's salary is already here: the next one comes in the month it was expected
      const came = tx.some((t) => t.pd && t.d >= this.start);
      const before = came ? addDays(inMonth(addDays(end, 1), 0, 1), -1) : date;
      this.s.end = endAfter(before > date ? before : date, day);
      this.s.payDay = day;
    }
    // the first month began on the payday before I had the app
    if (this.s.starts.length === 1 && !this.s.tx.length) {
      const { date } = this.s;
      const p = inMonth(date, 0, day);
      for (const c of this.s.cards) c.on ??= this.start;
      this.s.starts = [p <= date ? p : inMonth(date, -1, day)];
    }
    return 'Salary saved.';
  }
  addCat(n: string) {
    const t = n.trim();
    this.need(t, 'Type a name.');
    if (!this.s.cats.some((c) => c.toLowerCase() === t.toLowerCase())) this.s.cats.push(t);
    return '';
  }
  delCat(n: string) {
    this.s.cats = this.s.cats.filter((c) => c !== n);
    return '';
  }
  delTx(id: string) {
    const t = this.s.tx.find((x) => x.id === id);
    this.need(t, 'Already deleted.');
    const gone = t.k === 'move' && t.mv.find(([k]) => !this.hasCard(k));
    this.need(!gone, `${gone && this.nm(gone[0])} was removed, so this money can't go back.`);
    if (t.nd) {
      const d = this.debt(t.nd);
      this.need(!d || d.left === d.total, 'This debt has repayments. Delete those first.');
      this.s.debts = this.s.debts.filter((x) => x !== d);
    }
    const belowZero = () => [...this.s.goals.map((g) => g.saved), this.s.loose].filter((v) => v < 0).length;
    const before = belowZero();
    this.revert(t);
    this.need(belowZero() <= before, 'That money already left Savings. Put it back first.');
    if (t.skip !== undefined && t.jid) {
      const j = this.job(t.jid);
      if (j) j.skip = t.skip || undefined;
    } else if (t.auto && t.jid) {
      // it didn't really happen: a day I chose since then can still come this month
      const j = this.job(t.jid);
      if (j?.skip === inMonth(t.d, 0, 31)) j.skip = undefined;
    }
    if (t.pd && t.d >= this.start) this.s.due = true;
    this.s.tx = this.s.tx.filter((x) => x !== t);
    return 'Deleted.';
  }
  /** The monthly payment the bank took before its day, when a card misses exactly that much. */
  tookEarly(id: string, d: Millimes) {
    const week = addDays(this.s.date, 7);
    const to = this.s.end > week ? this.s.end : week;
    return this.s.jobs
      .filter((j) => j.kind === 'out' && j.freq !== 'week' && j.from === id && this.once(j) === -d)
      .map((j) => ({ j, on: this.next(j) ?? '' }))
      .filter((x) => x.on && x.on <= to)
      .sort((a, b) => a.on.localeCompare(b.on))[0];
  }
  /** The salary I'm waiting for could already be in a balance typed that day. */
  private nearPayday(on: ISODate) {
    return (this.s.due || this.early) && on >= addDays(this.nextSalary, -10);
  }
  /** Only I know: I typed the first balance of its card in the days the salary can arrive. */
  get maybeIn() {
    const on = this.salaryCard()?.on;
    return !!on && this.nearPayday(on);
  }
  /** Close to payday, that much more on the salary's card is the salary. */
  isSalary(id: string, d: Millimes, on = this.s.date) {
    return this.nearPayday(on) && this.s.salary > 0 && id === this.salaryCard()?.id && d >= this.s.salary / 2;
  }
  private fixed(k: Key, d: Millimes, on = this.s.date) {
    this.rec(d < 0 ? 'Forgotten' : 'Found', Math.abs(d), d < 0 ? 'pay' : 'in', [[k, d]], {
      src: k,
      d: on,
      fix: true,
    });
  }
  /** An automatic payment leaves its card, or moves to savings. */
  private leave(j: Job, x: Partial<Tx>) {
    const src: Key = `c:${j.from}`;
    const a = this.once(j);
    if (!j.to) return this.rec(j.name, a, 'pay', [[src, -a]], { ...x, src, job: true });
    const mv: Move[] = [
      [src, -a],
      [j.to, a],
    ];
    return this.rec(j.name, a, 'move', mv, { ...x, src, sub: `from ${this.nm(src)}` });
  }
  /** Match the app with the bank. The difference is kept as Forgotten or Found, never as today's spending. */
  check(real: { id: string; bal: Millimes }[]) {
    let n = 0;
    const took: string[] = [];
    for (const r of real) {
      const c = this.card(r.id);
      const d = c ? r.bal - c.bal : 0;
      if (!c || c.type === 'save' || !d) continue;
      n++;
      const src: Key = `c:${c.id}`;
      const e = this.tookEarly(c.id, d);
      if (e) {
        this.leave(e.j, { jid: e.j.id, skip: e.j.skip ?? '' });
        e.j.skip = e.on;
        took.push(
          e.j.to
            ? ` ${e.j.name} already left the bank, so it sleeps now.`
            : ` The bank took ${e.j.name} early, so it sleeps now.`,
        );
      } else this.fixed(src, d);
    }
    if (real.length >= this.pool().length) this.s.chk = false;
    return n ? `Fixed.${took.join('')}` : 'Everything matches.';
  }

  /** The sections of a page, in my order. One that is hidden now keeps its place. */
  order(page: string, keys: string[]) {
    this.s.ord[page] = merge(keys, this.s.ord[page] ?? []);
    return '';
  }

  // ---------- payday
  /** Salary a few days early starts the next month now. Any other time it belongs to the month in progress. */
  get early() {
    return !this.s.due && this.days() <= 10;
  }
  pdEnd() {
    return this.early ? this.nextEnd() : this.s.end;
  }
  private nextEnd() {
    return addDays(inMonth(addDays(this.s.end, 1), 1, this.s.payDay), -1);
  }
  /** Pots are filled once a month: not again when the salary is logged late in a month that already has them. */
  private potAdd(j: Job) {
    return this.s.due || this.early ? this.monthly(j) : 0;
  }
  /** What a pot gets each month, up to its limit. */
  private monthly(j: Job) {
    return j.limit ? Math.max(0, Math.min(j.amt, j.limit - j.held)) : j.amt;
  }
  /** Automatic money the new month needs. */
  nextJobs() {
    const from = this.early ? addDays(this.s.end, 1) : this.fresh;
    return sum(this.s.jobs, (j) => {
      if (j.kind === 'pot') return this.potAdd(j);
      if (j.kind !== 'out') return 0;
      const gap = this.gap(j) - (this.early ? this.held(j) : 0); // what this month still brings it
      return Math.min(gap, j.amt * this.occ(j, from, this.pdEnd()));
    });
  }
  /** Free money that stays from before: what's free now, plus what the baskets give back. */
  carry() {
    return (
      this.free() +
      (this.early
        ? 0
        : sum(
            this.s.jobs.filter((j) => j.kind === 'out'),
            (j) => this.held(j),
          )) +
      this.bkSum()
    );
  }
  /** Top-ups of the new month are already in `carry()`: the salary came later than them. */
  get toppedUp() {
    return !this.early && since(this.s.tx, this.start).some((t) => t.auto && t.k === 'in');
  }
  paydayLeft(f: PaydayForm) {
    return (
      this.carry() +
      (f.in ? 0 : f.sal) -
      this.nextJobs() -
      f.fun -
      sum(Object.values(f.goals), (x) => x) -
      sum(Object.values(f.baskets), (x) => x)
    );
  }
  paydaySuggestion(): PaydayForm {
    return {
      sal: this.s.salary,
      goals: Object.fromEntries(
        this.s.goals
          .filter((g) => g.saved < g.target && !this.autoTo(`g:${g.id}`)) // or it would be saved twice
          .map((g) => [g.id, this.per(g)]),
      ),
      baskets: Object.fromEntries(this.baskets().map((j) => [j.id, j.amt])),
      fun: this.baskets().length ? 0 : Math.round(this.s.salary / 100_000) * 10_000,
    };
  }
  /** The balance check found the salary before I said it arrived: what it found becomes the salary. */
  already(sal: Millimes) {
    const t = this.s.tx.find(
      (x) => x.fix && x.k === 'in' && x.src[0] === 'c' && this.isSalary(kid(x.src), x.a, x.d),
    );
    if (!t) return false;
    this.revert(t);
    this.s.tx = this.s.tx.filter((x) => x !== t);
    if (t.a !== sal) this.fixed(t.src, t.a - sal, t.d);
    return true;
  }
  payday(f: PaydayForm) {
    const m = this.salaryCard();
    const tot = sum(Object.values(f.goals), (x) => x);
    const early = this.early;
    const pd = early || this.s.due;
    this.need(f.sal > 0, 'Type your salary.');
    this.need(m, 'Add a card first, in Settings.');
    this.already(f.sal);
    this.need(this.paydayLeft(f) >= 0, "That's more than you have.");
    this.need(m.bal + (f.in ? 0 : f.sal) >= tot, `There isn't enough on ${m.name} for your goals.`);
    const pots: Move[] = [];
    for (const j of this.s.jobs) {
      if (j.kind === 'basket') j.amt = j.held = f.baskets[j.id] ?? 0;
      if (j.kind === 'pot' && this.potAdd(j)) pots.push([`p:${j.id}`, this.potAdd(j)]);
      if (j.kind === 'basket' || (j.kind === 'pot' && pd)) j.skip = undefined;
    }
    if (early) {
      const end = this.nextEnd();
      if (this.start !== this.s.date) this.s.starts.push(this.s.date);
      this.s.end = end;
    }
    this.s.due = false;
    this.rec('Salary', f.sal, 'in', [...(f.in ? [] : [[`c:${m.id}`, f.sal] as Move]), ...pots], {
      src: `c:${m.id}`,
      ...(f.in && { sub: 'already in the balance you typed' }),
      ...(pd && { pd }),
    });
    for (const g of this.s.goals) {
      const a = f.goals[g.id];
      if (a > 0)
        this.rec(
          `To ${g.name}`,
          a,
          'move',
          [
            [`c:${m.id}`, -a],
            [`g:${g.id}`, a],
          ],
          { src: `c:${m.id}`, sub: `from ${m.name}` },
        );
    }
    if (f.fun > 0)
      this.s.jobs.push({ id: newId(), name: 'Fun', amt: f.fun, kind: 'basket', from: '', held: f.fun });
    this.s.chk = true;
    return 'Your new month is ready.';
  }

  /** Bring the app to today: top-ups and automatic payments for every day since the last time, and new months. */
  roll(today: ISODate) {
    const s = this.s;
    s.date = today;
    while (s.ran < today) {
      s.ran = addDays(s.ran, 1);
      if (s.ran > s.end) {
        s.end = this.nextEnd();
        s.starts.push(s.ran);
        s.due = s.salary > 0;
        // nobody will tell when the salary comes: fill up now
        if (!s.due)
          for (const j of s.jobs) {
            if (j.kind === 'basket') j.held = j.amt;
            if (j.kind === 'pot') j.held += this.monthly(j);
            if (j.kind === 'basket' || j.kind === 'pot') j.skip = undefined;
          }
      }
      for (const j of s.jobs) {
        if (!this.hit(j, s.ran)) continue;
        const x = { d: s.ran, auto: true, jid: j.id };
        const src: Key = `c:${j.from}`;
        if (j.kind === 'in') this.rec(j.name, j.amt, 'in', [[src, j.amt]], { ...x, src });
        else this.leave(j, x);
      }
    }
  }
  /** Monthly automatic payments in the next 30 days, for reminders. */
  upcoming() {
    const to = addDays(this.s.date, 30);
    const out: { date: ISODate; label: string; amount: Millimes; save?: boolean }[] = [];
    for (const j of this.s.jobs) {
      if (j.kind !== 'out' || j.freq === 'week') continue;
      let gap = this.gap(j); // a day can come twice in 30 days, and the first can fill the goal
      for (let d = this.fresh; d <= to && gap > 0; d = addDays(d, 1)) {
        if (!this.hit(j, d)) continue;
        const amount = Math.min(j.amt, gap);
        gap -= amount;
        out.push({ date: d, label: j.name, amount, ...(j.to && { save: true }) });
      }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }
}
export type Fmt = (m: Millimes) => string;
/** Puts what is in `ref` but not in `list` right after its neighbour in `ref`. */
export function merge(list: string[], ref: string[]) {
  const o = [...list];
  ref.forEach((k, i) => {
    if (!o.includes(k)) {
      const p = ref
        .slice(0, i)
        .reverse()
        .find((x) => o.includes(x));
      o.splice(p === undefined ? 0 : o.indexOf(p) + 1, 0, k);
    }
  });
  return o;
}
