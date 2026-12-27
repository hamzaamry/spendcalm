import { Say } from './core';

/** What a website asks for. Digits only, `exp` is MM/YY. */
export type Details = { num: string; exp: string; cvc: string };

export type Network = 'visa' | 'mastercard' | '';
export const network = (num: string): Network =>
  /^4/.test(num) ? 'visa' : /^(5[1-5]|2[2-7])/.test(num) ? 'mastercard' : '';

const digits = (t: string) => t.replace(/\D/g, '');
export const groups = (num: string) =>
  digits(num)
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, '$1 ');
export const expiry = (t: string) => {
  const d = digits(t).slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

/** The check digit every bank card has (Luhn): catches one mistyped digit. */
export const looksRight = (num: string) =>
  [...digits(num)].reverse().reduce((s, c, i) => {
    const n = +c * (i % 2 ? 2 : 1);
    return s + (n > 9 ? n - 9 : n);
  }, 0) %
    10 ===
  0;

export function readDetails(f: Details): Details {
  const num = digits(f.num);
  const exp = expiry(f.exp);
  const cvc = digits(f.cvc);
  if (num.length < 12) throw new Say('The card number is too short.');
  if (exp && !/^(0[1-9]|1[0-2])\/\d\d$/.test(exp))
    throw new Say('Type the date like on the card: month, then year.');
  if (cvc && cvc.length < 3) throw new Say('The code has 3 digits.');
  return { num, exp, cvc };
}
