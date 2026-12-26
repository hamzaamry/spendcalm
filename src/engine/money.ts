import type { Millimes } from './types';

export function formatTND(m: Millimes, opts: { decimals?: boolean } = {}): string {
  const abs = Math.abs(m);
  const whole = Math.floor(abs / 1000).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const frac = (opts.decimals ?? true) ? '.' + String(abs % 1000).padStart(3, '0') : '';
  return (m < 0 ? '−' : '') + whole + frac;
}

/** "12,5" / "12.500" → millimes; null for empty, zero, negative, >3 decimals, garbage. */
export function parseAmount(input: string): Millimes | null {
  const match = /^(\d+)(?:[.,](\d{0,3}))?$/.exec(input.trim());
  if (!match) return null;
  const m = Number(match[1]) * 1000 + Number((match[2] ?? '').padEnd(3, '0'));
  return m > 0 && Number.isSafeInteger(m) ? m : null;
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
