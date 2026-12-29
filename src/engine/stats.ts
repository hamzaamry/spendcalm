import { since, sum, weekday, type Money, type Tx } from './core';
import { addDays, daysBetween } from './period';
import type { ISODate, Millimes } from './types';

/** Validated for colour-blind separation on the app's dark background; a name keeps its colour. */
export const PIE = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300', '#9085e9'];
export const REST = 'The rest';
export const REST_COL = '#8a8790';
export type Slice = { name: string; v: Millimes; col: string };
export type Month = {
  n: number;
  start: ISODate;
  end: ISODate;
  income: Millimes;
  spent: Millimes;
  saved: Millimes;
};

/** n = 0 is the month in progress, -1 the one before. */
export function span(m: Money, n: number) {
  const i = m.s.starts.length - 1 + n;
  const start = m.s.starts[i];
  return start === undefined ? undefined : { start, end: n === 0 ? m.s.end : addDays(m.s.starts[i + 1], -1) };
}
export const inSpan = (m: Money, n: number, f: (t: Tx) => boolean) => {
  const p = span(m, n);
  return p ? since(m.s.tx, p.start).filter((t) => t.d <= p.end && f(t)) : [];
};
export const pays = (m: Money, n: number) => inSpan(m, n, (t) => t.k === 'pay');
/** Borrowed money and money paid back aren't earnings. */
const earned = (t: Tx) => t.k === 'in' && !t.nd && !t.mv.some((x) => x[0][0] === 'd');

/** What was in savings at the end of a day, worked back from today. */
export function savedAt(m: Money, d: ISODate) {
  const save = m.s.cards.find((c) => c.type === 'save');
  return (
    m.sav() -
    sum(
      since(m.s.tx, d).filter((t) => t.d > d),
      (t) =>
        sum(
          t.mv.filter(([k]) => k[0] === 'g' || k[0] === 'l' || (save && k === `c:${save.id}`)),
          (x) => x[1],
        ),
    )
  );
}
export function months(m: Money, count = 6): Month[] {
  const out: Month[] = [];
  for (let n = 1 - count; n <= 0; n++) {
    const p = span(m, n);
    if (!p) continue;
    out.push({
      n,
      ...p,
      income: sum(inSpan(m, n, earned), (t) => t.a),
      spent: sum(pays(m, n), (t) => t.a),
      saved: n ? savedAt(m, p.end) : m.sav(),
    });
  }
  return out;
}
const totals = (xs: Tx[]) => {
  const c = new Map<string, Millimes>();
  xs.forEach((t) => c.set(t.w, (c.get(t.w) ?? 0) + t.a));
  return c;
};

/** A name's place in the full list picks its colour, so it keeps it from month to month; a taken colour moves to the next. */
function coloursFor(m: Money, shown: string[]) {
  const all = [
    ...new Set([...m.baskets().map((j) => j.name), ...m.s.cats, ...m.s.tx.map((t) => t.w).reverse()]),
  ];
  const used = new Set<number>();
  const colours = new Map([[REST, REST_COL]]);
  all.forEach((name, place) => {
    if (name === REST || !shown.includes(name)) return;
    let i = place % PIE.length;
    while (used.has(i)) i = (i + 1) % PIE.length;
    used.add(i);
    colours.set(name, PIE[i]);
  });
  return colours;
}

/** Biggest 6 at most, the others together. */
export function slices(m: Money, xs: Tx[]): Slice[] {
  let r = [...totals(xs)].sort((a, b) => b[1] - a[1]);
  if (r.length > 6) r = [...r.slice(0, 5), [REST, sum(r.slice(5), (x) => x[1])]];
  const colours = coloursFor(
    m,
    r.map(([name]) => name),
  );
  return r.map(([name, v]) => ({ name, v, col: colours.get(name)! }));
}

/** The last 7 days, today last, counted like the number on Home. */
export const lastWeek = (m: Money) =>
  Array.from({ length: 7 }, (_, i) => {
    const d = addDays(m.s.date, i - 6);
    return { d, v: m.spentOn(d) };
  });

export function monthView(m: Money, want: number, noAuto: boolean) {
  const off = span(m, want) ? want : 0; // a restored copy can have fewer months
  const p = span(m, off)!;
  const prev = span(m, off - 1);
  const ok = (t: Tx) => !noAuto || !t.job;
  const all = pays(m, off);
  const xs = all.filter(ok);
  const total = sum(xs, (t) => t.a);
  // compare like with like: a month still running is compared up to the same day
  const till = prev && (off === 0 ? addDays(prev.start, daysBetween(p.start, m.s.date)) : prev.end);
  const before = pays(m, off - 1);
  const ps = before.filter((t) => ok(t) && t.d <= till!);
  const diff = total - sum(ps, (t) => t.a);
  const change = totals(xs);
  totals(ps).forEach((v, k) => change.set(k, (change.get(k) ?? 0) - v));
  const cards = new Map<string, Millimes>();
  for (const t of xs) for (const [k, v] of t.mv) if (k[0] === 'c') cards.set(k, (cards.get(k) ?? 0) - v);
  return {
    ...p,
    off,
    all,
    xs,
    total,
    diff,
    compared: before.length > 0 && xs.length > 0,
    changed:
      before.length && xs.length
        ? [...change]
            .filter((x) => Math.abs(x[1]) >= 1000)
            .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
            .slice(0, 3)
        : [],
    paidWith: [...cards].filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]),
  };
}

/** The four things I pay for most, and one of them month by month. */
export function follow(m: Money, pick: string) {
  const c = totals([0, -1].flatMap((n) => pays(m, n).filter((t) => !t.job)));
  const names = [...c]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map((x) => x[0]);
  if (!names.length) return null;
  const name = names.includes(pick) ? pick : names[0];
  const xs = months(m)
    .filter((x) => x.n === 0 || x.spent > 0)
    .map((x) => ({
      n: x.n,
      end: x.end,
      v: sum(
        pays(m, x.n).filter((t) => t.w === name),
        (t) => t.a,
      ),
    }));
  const full = xs.filter((x) => x.n < 0);
  return { names, name, xs, usual: full.length ? sum(full, (x) => x.v) / full.length : 0 };
}

export function forecast(m: Money) {
  const ms = months(m);
  const full = ms.filter((x) => x.n < 0 && x.income > 0);
  const first = m.s.tx.length ? m.s.tx[m.s.tx.length - 1].d : m.s.date;
  const sv = ms.filter((x) => x.end >= first);
  const pace = sv.length > 1 ? Math.max(0, (sv[sv.length - 1].saved - sv[0].saved) / (sv.length - 1)) : 0;
  const open = m.s.goals.filter((g) => g.saved < g.target);
  return {
    ms,
    full,
    sv,
    pace,
    open,
    earned: sum(full, (x) => x.income),
    spent: sum(full, (x) => x.spent),
    need: sum(open, (g) => m.per(g)),
    owe: sum(
      m.s.debts.filter((d) => d.dir === 'owe'),
      (d) => d.left,
    ),
    owed: sum(
      m.s.debts.filter((d) => d.dir === 'owed'),
      (d) => d.left,
    ),
    onCards: sum(m.pool(), (c) => c.bal),
  };
}

/** INS household survey 2021, share of spending per person. Only for context. */
export const INS: [string, number, RegExp][] = [
  ['Home and bills', 23.9, /rent|bill|electric|water|home|steg|sonede|internet/i],
  ['Food', 30.1, /grocer|food/i],
  ['Going out and fun', 3.8, /going out|fun|coffee|restaurant/i],
  ['Clothes', 11.6, /cloth/i],
  ['Transport', 6.9, /transport|taxi|louage|fuel/i],
  ['Health and care', 11.1, /health|pharma|doctor/i],
];
/** Average spent on each weekday, Monday first, over `days` days from `first`. */
function weekdayAverages(payments: Tx[], first: ISODate, days: number) {
  const total = Array<number>(7).fill(0);
  const count = Array<number>(7).fill(0);
  for (let i = 0; i < days; i++) count[weekday(addDays(first, i)) - 1]++;
  for (const t of payments) total[weekday(t.d) - 1] += t.a;
  return total.map((v, i) => (count[i] ? v / count[i] : 0));
}
export function aboutMe(m: Money) {
  const px = m.s.tx.filter((t) => t.k === 'pay' && !t.job && !t.fix);
  if (!px.length) return null;
  const f = forecast(m);
  const average = f.full.length ? f.spent / f.full.length : 0;
  const s = m.s;
  const fixed = sum(
    s.jobs.filter((j) => (j.kind === 'out' && !j.to) || j.kind === 'pot'),
    (j) => (j.kind === 'pot' || j.freq !== 'week' ? j.amt : j.amt * (j.days?.length ?? 0) * 4.33),
  );
  const first = px[px.length - 1].d;
  const days = Math.max(1, daysBetween(first, s.date) + 1);
  const week = weekdayAverages(px, first, days);
  const count = new Map<string, number>();
  px.forEach((t) => count.set(t.w, (count.get(t.w) ?? 0) + 1));
  const last = pays(m, -1);
  const lastTotal = sum(last, (t) => t.a);
  const seen = new Set<Tx>();
  return {
    average,
    months: average ? m.sav() / average : 0,
    spends: f.earned ? f.spent / f.earned : null,
    fixed,
    fixedShare: s.salary ? fixed / s.salary : null,
    owe: f.owe,
    oweShare: s.salary ? f.owe / s.salary : null,
    first,
    days,
    normal: sum(px, (t) => t.a) / days,
    freeDays: days - new Set(px.map((t) => t.d)).size,
    week,
    top: week.indexOf(Math.max(...week)),
    often: [...count].sort((a, b) => b[1] - a[1])[0],
    biggest: px.reduce((a, t) => (t.a > a.a ? t : a), px[0]),
    // an entry counts once, in the first group it fits
    versus: lastTotal
      ? INS.map(([name, avg, re]) => {
          const mine = last.filter((t) => !seen.has(t) && re.test(t.w));
          mine.forEach((t) => seen.add(t));
          return { name, avg, me: (sum(mine, (t) => t.a) / lastTotal) * 100 };
        })
      : null,
  };
}
