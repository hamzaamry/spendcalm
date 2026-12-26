import type { ISODate, Period } from './types';

// Date.UTC is used only as a day counter on {y,m,d}; "today" always comes from local time.
const DAY = 86_400_000;
const parse = (d: ISODate) => d.split('-').map(Number) as [number, number, number];
const fmt = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const toNum = (d: ISODate) => { const [y, m, dd] = parse(d); return Date.UTC(y, m - 1, dd) / DAY; };
const fromNum = (n: number) => { const t = new Date(n * DAY); return fmt(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };

export const todayISO = (now = new Date()): ISODate => fmt(now.getFullYear(), now.getMonth() + 1, now.getDate());
export const addDays = (d: ISODate, n: number): ISODate => fromNum(toNum(d) + n);
/** Real calendar date in YYYY-MM-DD: rejects 2026-13-45. */
export const isValidDate = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && addDays(d, 0) === d;
export const daysBetween = (a: ISODate, b: ISODate): number => toNum(b) - toNum(a);

const monthLen = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** The day in month (y, m) — m may overflow ±12 — clamped to the month's length. */
export function dayInMonth(y: number, m: number, day: number): ISODate {
  const yy = y + Math.floor((m - 1) / 12);
  const mm = ((((m - 1) % 12) + 12) % 12) + 1;
  return fmt(yy, mm, Math.min(day, monthLen(yy, mm)));
}

export function periodFor(date: ISODate, salaryDay: number): Period {
  const [y, m] = parse(date);
  const thisMonth = dayInMonth(y, m, salaryDay);
  const start = thisMonth <= date ? thisMonth : dayInMonth(y, m - 1, salaryDay);
  const [sy, sm] = parse(start);
  return { start, end: addDays(dayInMonth(sy, sm + 1, salaryDay), -1) };
}

export const daysLeft = (today: ISODate, period: { end: ISODate }): number =>
  Math.max(1, daysBetween(today, period.end) + 1);
