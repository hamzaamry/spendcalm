import { expect, test } from '@jest/globals';
import type { Money } from '../../src/engine/core';
import { addDays } from '../../src/engine/period';
import { dayAfter, outlook, usualDay, whatIf } from '../../src/engine/whatif';
import { demo, K, T } from '../../test-utils/helpers';

const ask = (m: Money, price: number) => whatIf(outlook(m), K(price));
/** The demo with a payment of `a` TND on each of the 40 days before today, outside its balances. */
function regular(a: number) {
  const m = demo();
  const t = { ...m.s.tx[0], a: K(a), mv: [['c:1', -K(a)]] as [`c:${string}`, number][] };
  m.s.tx = [m.s.tx[0]].concat(
    Array.from({ length: 40 }, (_, i) => ({ ...t, id: `r${i}`, n: -i, d: addDays(m.s.date, -1 - i) })),
  );
  return m;
}

test('says the same as really buying it', () => {
  for (const price of [10, 17, 90, 185, 400, 550]) {
    const m = demo();
    const day = ask(m, price).day;
    m.pay({ amt: K(price), what: 'Clothes', from: 'c:1' }, T);
    expect([price, day]).toEqual([price, m.tomorrow()]);
  }
});

test('how much it hurts, before the app knows my habits', () => {
  expect(usualDay(demo())).toBe(0); // 18 days of payments are not enough
  const level = (p: number) => ask(demo(), p).level;
  expect([17, 60, 200, 400, 551].map(level)).toEqual(['fits', 'fine', 'feel', 'hurt', 'no']);
});

test('compared with what I usually spend', () => {
  const m = regular(12);
  expect(usualDay(m) / 1000).toBe(12);
  // 200TND leaves 16 a day: less than the plan, but more than I need
  expect([200, 320, 480].map((p) => ask(m, p).level)).toEqual(['fine', 'feel', 'hurt']);
  m.s.tx = m.s.tx.map((t) => ({ ...t, job: true }));
  expect(usualDay(m)).toBe(0); // automatic payments are not my habits
});

test('money that is only on the food card buys nothing else', () => {
  const m = demo();
  m.card('2')!.bal += K(300);
  const o = outlook(m);
  expect([o.free / 1000, o.can / 1000]).toEqual([850, 652.5]);
  expect(whatIf(o, K(700)).level).toBe('no');
});

test('waiting for the salary promises what payday really gives', () => {
  const m = demo();
  const next = outlook(m).next!;
  expect([next.on, next.days]).toEqual(['2027-01-25', 31]);
  // use up this month: free money and baskets, then let payday come
  m.pay({ amt: K(65), what: 'b:14', from: 'c:1' }, T);
  m.pay({ amt: K(157.5), what: 'b:15', from: 'c:1' }, T);
  m.pay({ amt: m.free() - m.foodOnly(), what: 'Other', from: 'c:1' }, T);
  m.roll('2027-01-25');
  m.payday(m.paydaySuggestion());
  expect(next.free / 1000).toBe((m.free() - K(120)) / 1000); // the 120TND on the food card are still there
});

test('one better idea, and only when it is needed', () => {
  const m = demo();
  expect([ask(m, 17).better, ask(m, 60).better]).toEqual([null, null]);
  expect(ask(m, 200).better).toEqual({ kind: 'wait', on: '2027-01-25', day: K(19), base: K(25) });
  // too much for next month too: from the goal with the most in it, which then comes later
  expect(ask(m, 400).better).toEqual({
    kind: 'savings',
    goal: 'Car',
    left: K(1000),
    by: '2028-07-01',
    later: '2028-09-01',
  });
  m.s.loose = K(500); // savings outside a goal go first
  expect(ask(m, 400).better).toEqual({ kind: 'savings', left: K(100) });
  // no salary known and no savings: no idea is better than a wrong one
  const poor = demo();
  poor.s.salary = 0;
  poor.s.goals = [];
  expect(ask(poor, 400)).toMatchObject({ level: 'hurt', better: null });
});

test('saving up: that much from each salary is really enough on the day', () => {
  const m = demo();
  const b = ask(m, 1200).better!;
  expect(b).toMatchObject({ kind: 'up', by: '2027-07-01', per: K(200), mon: 6 });
  if (b.kind !== 'up') throw new Error();
  m.saveGoal({ name: 'Phone', amt: K(1200), mon: b.mon });
  const g = m.s.goals[m.s.goals.length - 1];
  expect([g.by, m.per(g)]).toEqual([b.by, b.per]);
  let salaries = 0;
  while (g.saved < g.target) {
    m.roll(addDays(m.s.end, 1));
    const f = m.paydaySuggestion();
    expect(f.goals[g.id]).toBe(b.per); // the same amount every time
    m.payday({ ...f, goals: { [g.id]: b.per } });
    salaries++;
  }
  expect([salaries, m.s.date < b.by]).toEqual([6, true]);
});

test('the last day, no money and a late salary', () => {
  const m = demo();
  m.roll('2027-01-24');
  const o = outlook(m);
  expect([o.days, dayAfter(o, 0)]).toEqual([0, o.free - (o.free % 1000)]);
  expect(whatIf(o, o.left).level).toBe('fits');
  m.roll('2027-01-26'); // due, not logged yet
  expect(outlook(m).next?.on).toBe('');
  const none = demo();
  none.card('1')!.bal = 0;
  expect(outlook(none).can).toBe(0);
  expect(ask(none, 5).level).toBe('no');
});

test('nothing a day is never enough', () => {
  const m = demo();
  m.card('1')!.bal -= m.free() - m.foodOnly() - K(15); // 15TND for 22 days
  expect(ask(m, 10)).toMatchObject({ level: 'hurt', day: 0 });
  const none = demo();
  none.card('1')!.bal = 0;
  expect(ask(none, 57).better?.kind).not.toBe('wait'); // it would leave 0 a day next month
});

test('a goal that is already late gets no new date', () => {
  const m = demo();
  m.s.goals[0].by = '2026-10-01';
  expect(ask(m, 400).better).toEqual({ kind: 'savings', goal: 'Car', left: K(1000) });
});

test('saving up: same amount in the goal when the salary is late, and only with a savings card', () => {
  const m = demo();
  m.s.payDay = 30;
  m.s.end = '2027-01-29';
  m.roll('2027-02-02'); // due since 30 January
  const b = ask(m, 1200).better;
  if (b?.kind !== 'up') throw new Error();
  m.saveGoal({ name: 'Phone', amt: K(1200), mon: b.mon });
  expect(m.per(m.s.goals[m.s.goals.length - 1])).toBe(b.per);
  const bare = demo();
  bare.s.cards = bare.s.cards.filter((c) => c.type !== 'save');
  bare.s.goals = [];
  expect(ask(bare, 1200).better).toBeNull();
});

test('waiting for the salary never counts a food top-up as money for anything', () => {
  const m = demo();
  const before = outlook(m).next!.free;
  const add = (from: string, amt: number) =>
    m.saveJob({ name: `Top-up ${from}`, amt: K(amt), kind: 'in', from, freq: 'month', day: 20 });
  add('2', 1000); // baskets need 300 of it, the rest only buys food
  expect((outlook(m).next!.free - before) / 1000).toBe(300);
  add('1', 50);
  expect((outlook(m).next!.free - before) / 1000).toBe(350);
});
