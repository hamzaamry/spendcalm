import type { Millimes } from './types';

export function formatTND(m: Millimes, opts: { decimals?: boolean } = {}): string {
  const abs = Math.abs(m);
  const whole = Math.floor(abs / 1000).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const frac = (opts.decimals ?? true) ? '.' + String(abs % 1000).padStart(3, '0') : '';
  return (m < 0 ? '−' : '') + whole + frac;
}

/** Millimes as editable text ("12.5"); empty for 0 so the placeholder shows. */
export const toInput = (m?: Millimes): string => (m ? String(m / 1000) : '');

/** "12,5" / "12.500" / "3,200.000" → millimes; null for empty, zero, negative, >3 decimals, garbage, or an ambiguous "3,200". */
export function parseAmount(input: string): Millimes | null {
  let t = input.trim();
  if (/^\d{1,3}(,\d{3})+\.\d{0,3}$|^\d{1,3}(,\d{3}){2,}$/.test(t)) t = t.replace(/,/g, ''); // grouped, as formatTND shows it
  else if (/^[1-9]\d{0,2},\d{3}$/.test(t)) return null; // thousands or decimals? don't guess by a factor of 1000
  const match = /^(\d+)(?:[.,](\d{0,3}))?$/.exec(t);
  if (!match) return null;
  const m = Number(match[1]) * 1000 + Number((match[2] ?? '').padEnd(3, '0'));
  return m > 0 && Number.isSafeInteger(m) ? m : null;
}

/** Like parseAmount, for account balances: zero and negative are real values. */
export function parseBalance(input: string): Millimes | null {
  const t = input.trim();
  const neg = /^[-−]/.test(t);
  const body = neg ? t.slice(1) : t;
  if (/^0+([.,]0{0,3})?$/.test(body)) return 0;
  const m = parseAmount(body);
  return m === null || !neg ? m : -m;
}

/** Apply one key to the typed amount string: one dot, max 3 decimals, no leading zeros. */
export function pressKey(cur: string, key: string): string {
  if (key === '⌫') return cur.slice(0, -1);
  if (key === '.') return cur.includes('.') ? cur : (cur || '0') + '.';
  const [whole, dec] = cur.split('.');
  if (dec !== undefined) return dec.length >= 3 ? cur : cur + key;
  if (whole.length >= 7) return cur;
  return whole === '0' ? key : cur + key;
}
