import { expect, test } from '@jest/globals';
import { emptyState, merge, Money, Say, type Key, type Tx } from '../../src/engine/core';
import { addDays } from '../../src/engine/period';
import { whatRan } from '../../src/ui/date';
import { demo, K, T } from '../../test-utils/helpers';

const see = (m: Money) => [m.free(), m.left(), m.card('1')!.bal, m.card('2')!.bal].map((x) => x / 1000);
const START = [550, 17, 1297.5, 120];
const last = (m: Money) => m.s.tx.reduce((a, t) => (t.n > a.n ? t : a));
const bk = (m: Money) => m.baskets().map((j) => j.held / 1000);

test('the numbers on Home', () => {
  const m = demo();
  expect([...see(m), m.allow() / 1000, m.days(), m.sav() / 1000]).toEqual([...START, 25, 22, 2300]);
  expect(m.s.cards.map((c) => m.cFree(c) / 1000)).toEqual([550, 120, 2300]);
});

test('a payment lowers today; editing and deleting put it right', () => {
  const m = demo();
  m.pay({ amt: K(13.2), what: 'Transport', from: 'c:1' }, T);
  expect(see(m)).toEqual([536.8, 3.8, 1284.3, 120]);
  const id = last(m).id;
  m.pay({ id, amt: K(5), what: 'Transport', from: 'c:1' }, T);
  expect(see(m)).toEqual([545, 12, 1292.5, 120]);
  expect(last(m).id).toBe(id);
  m.delTx(id);
  expect(see(m)).toEqual(START);
});

test('baskets: any card pays, today is untouched, and only what is over comes from free money', () => {
  const m = demo();
  expect(m.pay({ amt: K(10), what: 'b:15', from: 'c:2' }, T)).toBe('Groceries & food: 147.5TND left.');
  expect([bk(m), see(m)]).toEqual([
    [65, 147.5],
    [550, 17, 1297.5, 110],
  ]);
  m.delTx(last(m).id);
  m.pay({ amt: K(70), what: 'b:14', from: 'c:1' }, T);
  expect([bk(m), see(m).slice(0, 2)]).toEqual([
    [0, 157.5],
    [545, 12],
  ]);
  m.delTx(last(m).id);
  expect([bk(m), see(m)]).toEqual([[65, 157.5], START]);
});

test('a food card that is too small takes the rest from the main card', () => {
  const m = demo();
  m.pay({ amt: K(150), what: 'b:15', from: 'c:2' }, T);
  expect([bk(m), see(m)]).toEqual([
    [65, 7.5],
    [550, 17, 1267.5, 0],
  ]);
  expect(last(m).sub).toBe('Pluxee + Attijari');
  m.delTx(last(m).id);
  expect(see(m)).toEqual(START);
});

test("last month's payments never touch this month's baskets", () => {
  const m = demo();
  m.delTx('t6'); // 110TND of groceries, last month
  expect([bk(m), m.card('1')!.bal]).toEqual([[65, 157.5], K(1407.5)]);
  const old = demo();
  old.s.tx = old.s.tx.map((t) =>
    t.id === 't6'
      ? {
          ...t,
          bk: '15',
          mv: [
            ['p:15', -K(110)],
            ['c:1', -K(110)],
          ],
        }
      : t,
  );
  old.delTx('t6');
  expect(bk(old)).toEqual([65, 157.5]);
  m.pay({ amt: K(20), what: 'b:15', from: 'c:1', d: '2026-12-24' }, T);
  expect(bk(m)).toEqual([65, 157.5]);
});

test('a bill paid from its pot; the part the pot lacks comes from free money', () => {
  const m = demo();
  m.pay({ amt: K(120), what: 'Bill', from: 'p:13' }, T);
  expect([m.job('13')!.held, m.free() / 1000]).toEqual([0, 530]);
  m.delTx(last(m).id);
  expect([m.job('13')!.held / 1000, see(m)]).toEqual([100, START]);
});

test('refused actions explain why and change nothing', () => {
  const m = demo();
  const before = JSON.stringify(m.s);
  const no = (fn: (c: Money) => unknown, text: string) => {
    const c = m.copy();
    expect(() => fn(c)).toThrow(new Say(text));
  };
  no(
    (c) => c.pay({ amt: K(9999), what: 'Other', from: 'c:1' }, T),
    "There's only 1297.5TND there. Pick another place.",
  );
  no((c) => c.pay({ amt: 0, what: 'Other', from: 'c:1' }, T), 'Type an amount, like 13.2');
  no((c) => c.pay({ amt: NaN, what: 'Other', from: 'c:1' }, T), 'Type an amount, like 13.2');
  no(
    (c) => c.transfer({ amt: K(600), from: 'c:1', to: 'g:21' }, T),
    "There's only 550TND there. Pick another place.",
  );
  no((c) => c.transfer({ amt: K(1), from: 'c:1', to: '' }, T), 'Pick where it goes.');
  no((c) => c.settle({ id: '31', amt: K(90), from: 'c:1' }, T), 'Only 80TND is left.');
  no((c) => c.settle({ id: '32', amt: K(90), from: 'c:1' }, T), 'Ines only owes you 40TND.');
  no((c) => c.saveBasket({ name: ' ', amt: K(5) }), 'Give it a name.');
  no(
    (c) => c.saveBasket({ name: 'groceries & FOOD', amt: K(5) }),
    'You already have a basket called groceries & FOOD.',
  );
  no((c) => c.delCard('1', T), 'Attijari still has 1297.5TND. Move or correct it first.');
  no(
    (c) => c.saveJob({ name: 'Taxi', amt: K(5), kind: 'out', freq: 'week', days: [], from: '1' }),
    'Pick at least one day.',
  );
  expect(JSON.stringify(m.s)).toBe(before);
});

test('debts: paying one back costs money, and deleting the entry brings the debt back', () => {
  const m = demo();
  m.settle({ id: '31', amt: K(30), from: 'c:1' }, T);
  expect([m.free() / 1000, m.debt('31')!.left / 1000]).toEqual([520, 50]);
  m.delTx(last(m).id);
  expect([m.free() / 1000, m.debt('31')!.left / 1000]).toEqual([550, 80]);
  m.addDebt({ dir: 'owe', name: 'Bank', amt: K(100), from: '' }, T);
  expect(m.free() / 1000).toBe(550);
  m.addDebt({ dir: 'owe', name: 'Mum', amt: K(100), from: 'c:1' }, T);
  expect(m.free() / 1000).toBe(650);
  const borrowed = last(m);
  const mum = m.s.debts.find((d) => d.name === 'Mum')!;
  m.settle({ id: mum.id, amt: K(10), from: 'c:1' }, T);
  expect(() => m.copy().delTx(borrowed.id)).toThrow('repayments');
  m.delTx(last(m).id);
  m.delTx(borrowed.id);
  expect([m.free() / 1000, m.s.debts.some((d) => d.name === 'Mum')]).toEqual([550, false]);
  m.receive({ amt: K(40), what: 'd:32', from: 'c:1' }, T);
  expect([m.free() / 1000, m.debt('32')!.left]).toEqual([590, 0]);
});

test('automatic payments: reserved, and paid on their day', () => {
  const m = demo();
  m.saveJob({ name: 'Taxi', amt: K(5), kind: 'out', freq: 'week', days: [5, 1, 2, 3, 4], from: '1' });
  expect(m.free() / 1000).toBe(475);
  m.roll('2027-01-04');
  expect([m.free(), m.left(), m.card('1')!.bal].map((x) => x / 1000)).toEqual([475, 22, 1292.5]);
  m.roll('2027-01-05');
  expect([m.free() / 1000, m.card('1')!.bal / 1000]).toEqual([475, 787.5]);
  m.delJob(m.s.jobs.find((j) => j.name === 'Taxi')!.id);
  expect(m.free() / 1000).toBe(540);
});

test('opening twice in a day, or with the clock set back, pays nothing twice', () => {
  const m = demo();
  m.roll('2027-01-05');
  const bal = m.card('1')!.bal;
  const n = m.s.tx.length;
  m.roll('2027-01-05');
  m.roll('2027-01-04');
  expect([m.card('1')!.bal, m.s.tx.length, m.free() / 1000]).toEqual([bal, n, 550]);
  m.roll('2027-01-05');
  m.roll('2027-01-06');
  expect(m.card('1')!.bal).toBe(bal);
});

test('payday a few days early, on the day, and after a long time away', () => {
  const m = demo();
  m.s.date = m.s.ran = '2027-01-20';
  m.s.jobs = m.s.jobs.filter((j) => j.kind !== 'out');
  const f = m.paydaySuggestion();
  const left = m.paydayLeft(f);
  m.payday(f);
  expect([m.free(), m.s.end, m.start, m.s.due]).toEqual([left, '2027-02-24', '2027-01-20', false]);
  expect(bk(m)).toEqual([100, 200]);
  expect(m.job('13')!.held / 1000).toBe(150);

  const d = demo();
  d.roll('2027-01-25');
  expect([d.s.due, d.start, d.s.end, d.s.starts.length]).toEqual([true, '2027-01-25', '2027-02-24', 3]);
  const g = d.paydaySuggestion();
  const l = d.paydayLeft(g);
  d.payday(g);
  expect(d.free()).toBe(l);
  expect(d.s.chk).toBe(true);

  const away = demo();
  away.roll('2027-04-02');
  expect([away.start, away.s.end, away.s.tx.filter((t) => t.w === 'Rent').map((t) => t.d)]).toEqual([
    '2027-03-25',
    '2027-04-24',
    ['2027-03-05', '2027-02-05', '2027-01-05'],
  ]);
});

test('a salary logged late in the month stays in that month and fills no pot twice', () => {
  const m = demo();
  const end = m.s.end;
  const f = m.paydaySuggestion();
  const left = m.paydayLeft(f);
  m.payday(f);
  expect([m.s.end, m.start, m.job('13')!.held / 1000, m.free()]).toEqual([end, '2026-12-25', 100, left]);
});

test.each([
  [31, '2027-01-31', '2027-02-27', '2027-03-30'],
  [30, '2027-01-30', '2027-02-27', '2027-03-29'],
  [1, '2027-02-01', '2027-02-28', '2027-03-31'],
])('payday on the %i: every month starts and ends on a payday', (payDay, first, end1, end2) => {
  const m = demo();
  m.saveSalary({ amt: K(2000), day: payDay });
  m.roll(first);
  expect([m.start, m.s.end]).toEqual([first, end1]);
  m.roll(addDays(end1, 1));
  expect([m.start, m.s.end]).toEqual([addDays(end1, 1), end2]);
});

test('the balance check never counts as spending of the day', () => {
  const m = demo();
  expect(
    m.check([
      { id: '1', bal: K(1297.5) },
      { id: '2', bal: K(120) },
    ]),
  ).toBe('Everything matches.');
  m.check([{ id: '1', bal: K(1285) }]);
  expect([...see(m), last(m).w]).toEqual([537.5, 16, 1285, 120, 'Forgotten']);
  m.pay({ id: last(m).id, amt: K(12.5), what: 'Health', from: 'c:1' }, T);
  expect(see(m)).toEqual([537.5, 16, 1285, 120]);
  m.check([{ id: '1', bal: K(1300) }]);
  expect([last(m).w, m.card('1')!.bal]).toEqual(['Found', K(1300)]);
});

test('goals: removing one keeps its money; used money cannot be un-saved', () => {
  const m = demo();
  m.transfer({ amt: K(50), from: 'c:1', to: 'g:21' }, T);
  const saved = last(m).id;
  expect([m.free() / 1000, m.sav() / 1000]).toEqual([500, 2350]);
  m.transfer({ amt: K(1440), from: 'g:21', to: 'c:1' }, T);
  expect(() => m.copy().delTx(saved)).toThrow('already left');
  m.delGoal('22');
  expect([m.s.loose / 1000, m.nm('g:22')]).toEqual([900, 'Trip']);
});

test('pay again uses the last amount, card and basket', () => {
  const m = demo();
  expect(m.usual().map((t) => t.w)).toEqual(['Groceries & food', 'Going out & fun', 'Transport', 'Clothes']);
  m.again('t0', T);
  expect(see(m)).toEqual([542, 9, 1289.5, 120]);
});

test('sections that come and go keep their place', () => {
  expect(merge(['b', 'a'], ['a', 'b', 'c'])).toEqual(['b', 'c', 'a']);
  expect(merge(['a'], ['x', 'a'])).toEqual(['x', 'a']);
});

/** Hundreds of random actions: whatever happens, the books balance and undoing everything returns to the start. */
test.each([1, 2, 3, 4, 5, 6, 7, 8])('random use, seed %i', (seed) => {
  let x = seed * 7919;
  const rnd = (n: number) => (x = (x * 48271) % 2147483647) % n;
  let m = demo();
  const total = (q: Money) => q.pool().reduce((s, c) => s + c.bal, 0) + q.sav();
  const flows = (q: Money) =>
    q.s.tx.reduce(
      (s, t) => s + t.mv.filter(([k]) => k[0] !== 'p' && k[0] !== 'd').reduce((a, v) => a + v[1], 0),
      0,
    );
  const base = total(m) - flows(m);
  for (let i = 0; i < 400; i++) {
    const c = m.copy();
    const amt = 1 + rnd(120_000);
    const places: Key[] = ['c:1', 'c:2', 'p:13', 'g:21', 'g:22', 'l:'];
    const pick = <V>(v: V[]) => v[rnd(v.length)];
    try {
      const act = rnd(16);
      if (act < 4)
        c.pay(
          {
            amt,
            what: pick(['b:14', 'b:15', 'Transport', 'Bill']),
            from: pick(places),
            d: addDays(c.s.date, -rnd(3)),
          },
          T,
        );
      else if (act === 4) c.pay({ id: pick(c.s.tx).id, amt, what: 'b:15', from: 'c:1' }, T);
      else if (act === 5) c.receive({ amt, what: 'Extra money', from: pick(['c:1', 'c:2', 'p:13']) }, T);
      else if (act < 8) c.transfer({ amt, from: pick(places), to: pick(places) }, T);
      else if (act === 8 && c.s.debts.length) c.settle({ id: pick(c.s.debts).id, amt, from: 'c:1' }, T);
      else if (act === 9) c.addDebt({ dir: pick(['owe', 'owed'] as const), name: 'X', amt, from: 'c:1' }, T);
      else if (act < 12) c.delTx(pick(c.s.tx).id);
      else if (act === 12) c.check([{ id: '1', bal: rnd(3_000_000) }]);
      else if (act === 13) c.saveBasket({ id: '14', name: 'Fun', amt });
      else if (act === 14) c.roll(addDays(c.s.date, 1 + rnd(12)));
      else if (c.s.due) c.payday(c.paydaySuggestion());
      m = c;
    } catch (e) {
      if (!(e instanceof Say)) throw e;
    }
    expect(total(m) - flows(m)).toBe(base);
    expect(m.s.jobs.every((j) => j.held >= 0)).toBe(true);
    expect(m.s.debts.every((d) => d.left >= 0 && d.left <= d.total)).toBe(true);
    expect(m.left()).toBeLessThanOrEqual(m.allow());
    expect(
      m.s.tx.every((t, k, a) => !k || a[k - 1].d > t.d || (a[k - 1].d === t.d && a[k - 1].n > t.n)),
    ).toBe(true);
  }
});

test('money can move out of a basket and into one, and nothing gets lost', () => {
  const m = demo();
  const all = () => m.s.cards.reduce((x, c) => x + m.cBal(c), 0);
  const total = all();
  const free = m.free();
  m.transfer({ amt: K(20), from: 'p:14', to: 'g:21' }, T);
  expect([m.job('14')!.held / 1000, m.goal('21')!.saved / 1000, all(), m.free()]).toEqual([
    45,
    1420,
    total,
    free,
  ]);
  m.transfer({ amt: K(30), from: 'c:1', to: 'p:14' }, T);
  expect([m.job('14')!.held / 1000, all(), m.free()]).toEqual([75, total, free - K(30)]);
  m.transfer({ amt: K(10), from: 'p:14', to: 'c:1' }, T);
  expect([m.job('14')!.held / 1000, all(), m.free()]).toEqual([65, total, free - K(20)]);
  for (const t of [...m.s.tx].slice(0, 3)) m.delTx(t.id);
  expect([m.job('14')!.held / 1000, all(), m.free()]).toEqual([65, total, free]);
});

test('a bill paid early with the button of version 1.1, edited and then deleted, is due again', () => {
  const m = demo();
  const free = m.free();
  const due = m.next(m.job('11')!)!;
  m.pay({ amt: K(500), what: 'Rent', from: 'c:1' }, T);
  m.s.tx[0] = { ...m.s.tx[0], job: true, jid: '11', skip: '' };
  m.job('11')!.skip = due;
  const t = m.s.tx[0];
  m.pay({ id: t.id, amt: K(480), what: t.w, from: t.src, d: t.d }, T);
  m.delTx(t.id);
  expect([m.next(m.job('11')!), m.free()]).toEqual([due, free]);
});

test('a hidden section keeps its place when I move the others', () => {
  const m = demo();
  m.s.ord.home = ['cards', 'attention', 'bills', 'last'];
  m.order('home', ['cards', 'last', 'bills']);
  expect(m.s.ord.home).toEqual(['cards', 'attention', 'last', 'bills']);
});

test('monthly payments are counted the same way as day by day', () => {
  const m = demo();
  for (const day of [1, 28, 30, 31])
    for (const skip of [undefined, '2027-02-10', '2027-03-31']) {
      const j = { ...m.job('11')!, day, skip };
      for (const [a, b] of [
        ['2027-01-03', '2027-01-24'],
        ['2027-01-31', '2027-04-30'],
        ['2027-02-28', '2027-02-28'],
        ['2027-05-02', '2027-05-01'],
      ]) {
        let n = 0;
        for (let d = a; d <= b; d = addDays(d, 1)) if (m.hit(j, d)) n++;
        expect(m.occ(j, a, b)).toBe(n);
      }
    }
});

/** The salary came five days early, so the month already runs to the February payday. */
const paidEarly = () => {
  const m = demo();
  m.roll('2027-01-20');
  m.payday(m.paydaySuggestion());
  return m;
};
test.each([
  [25, '2027-02-24'], // saved without changing anything
  [28, '2027-02-27'],
  [31, '2027-02-27'],
  [1, '2027-01-31'],
])('after an early salary, payday on the %i ends the month on %s', (day, end) => {
  const m = paidEarly();
  m.saveSalary({ amt: K(2000), day });
  expect([m.start, m.s.end]).toEqual(['2027-01-20', end]);
  m.roll(end);
  expect(m.s.due).toBe(false); // not asked twice
});

test('a new payday never asks for a salary that already came, and still counts one that did not', () => {
  const paid = demo();
  paid.roll('2027-01-25');
  paid.payday(paid.paydaySuggestion());
  paid.saveSalary({ amt: K(2000), day: 28 });
  expect(paid.s.end).toBe('2027-02-27');
  const waiting = demo();
  waiting.saveSalary({ amt: K(2000), day: 10 });
  expect(waiting.s.end).toBe('2027-01-09');
});

test('without a salary, baskets and pots still fill up again on payday', () => {
  const m = demo();
  m.s.salary = 0;
  m.roll('2027-01-25');
  expect([bk(m), m.job('13')!.held / 1000, m.s.due]).toEqual([[100, 200], 150, false]);
  m.payday({ ...m.paydaySuggestion(), sal: K(2000) }); // logged by hand the same day
  expect([bk(m), m.job('13')!.held / 1000]).toEqual([[100, 200], 150]);
});

test('deleting the salary asks for it again, and logging it again fills no pot twice', () => {
  const m = demo();
  m.job('13')!.limit = undefined;
  m.roll('2027-01-25');
  const before = [m.card('1')!.bal, m.job('13')!.held];
  const log = () => m.payday({ ...m.paydaySuggestion(), goals: {} });
  log();
  const after = [m.card('1')!.bal, m.job('13')!.held];
  m.delTx(last(m).id);
  expect([m.s.due, m.card('1')!.bal, m.job('13')!.held]).toEqual([true, ...before]);
  log();
  expect([m.card('1')!.bal, m.job('13')!.held]).toEqual(after);
});

test('a move with a card that was removed since stays: its money has nowhere to go back to', () => {
  const m = demo();
  m.saveCard({ name: 'Old', col: 3, type: 'normal', bal: K(100) });
  const old: Key = `c:${m.s.cards.at(-1)!.id}`;
  m.transfer({ amt: K(100), from: old, to: 'c:1' }, T);
  const id = last(m).id;
  m.copy().delTx(id); // fine while the card is there
  m.delCard(old.slice(2), T);
  const free = m.free();
  expect(() => m.delTx(id)).toThrow('Old was removed');
  expect(m.free()).toBe(free);
});

test('a basket paid from a pot takes the money from the card under it, and deleting it gives all back', () => {
  const m = demo();
  m.pay({ amt: K(20), what: 'b:14', from: 'p:13' }, T);
  expect([m.card('1')!.bal, m.job('13')!.held, m.job('14')!.held].map((x) => x / 1000)).toEqual([
    1277.5, 80, 45,
  ]);
  m.delTx(last(m).id);
  expect([m.card('1')!.bal, m.job('13')!.held, m.job('14')!.held].map((x) => x / 1000)).toEqual([
    1297.5, 100, 65,
  ]);
});

test('a goal is late once its month is over, not before, and not when it is reached', () => {
  const m = demo();
  const g = m.goal('21')!;
  const late = (by: typeof g.by) => m.late({ ...g, by });
  expect([late('2026-12-01'), late('2027-01-01'), late('2027-02-01'), late('')]).toEqual([
    true,
    false,
    false,
    false,
  ]);
  expect(m.late({ ...g, by: '2026-12-01', saved: g.target })).toBe(false);
});

/** 200TND on Pluxee, on the 1st of each month. */
const vouchers = (m: Money, x: object = {}) =>
  m.saveJob({ name: 'Meal vouchers', amt: K(200), kind: 'in', from: '2', freq: 'month', day: 1, ...x });

test('a top-up arrives on its card by itself, and counts only from that day', () => {
  const m = demo();
  vouchers(m);
  expect(see(m)).toEqual(START); // not here yet
  m.roll('2027-01-31');
  const [free, food] = [m.free(), m.card('2')!.bal];
  m.roll('2027-02-01');
  expect([m.free() - free, m.card('2')!.bal - food]).toEqual([K(200), K(200)]);
  expect(last(m)).toMatchObject({ w: 'Meal vouchers', k: 'in', d: '2027-02-01', auto: true, src: 'c:2' });
  expect(m.spentToday()).toBe(0);
  m.roll('2027-02-01');
  expect(m.card('2')!.bal - food).toBe(K(200)); // once
  m.delTx(last(m).id);
  expect(m.card('2')!.bal).toBe(food);
});

test('a long time away: every top-up lands on its own day, short months included', () => {
  const m = demo();
  vouchers(m, { day: 31, from: '1' });
  m.roll('2027-04-30');
  expect(m.s.tx.filter((t) => t.w === 'Meal vouchers').map((t) => t.d)).toEqual([
    '2027-04-30',
    '2027-03-31',
    '2027-02-28',
    '2027-01-31',
  ]);
});

test('a top-up is never a bill: no reminder, nothing set aside, and its card stays while it is used', () => {
  const m = demo();
  const bills = m.upcoming();
  const need = m.nextJobs();
  vouchers(m);
  expect([m.upcoming(), m.nextJobs(), m.cHeld('2')]).toEqual([bills, need, 0]);
  m.card('2')!.bal = 0;
  expect(() => m.delCard('2', T)).toThrow(new Say('Meal vouchers still uses it. Change that in Plan first.'));
  expect(() => vouchers(m, { freq: 'week', days: [] })).toThrow(new Say('Pick at least one day.'));
});

test('the salary and what goes to goals use the card I chose', () => {
  const m = demo();
  m.saveCard({ name: 'BIAT', col: 3, type: 'normal', bal: 0 });
  const id = m.s.cards[3].id;
  expect(m.salaryCard()!.id).toBe('1'); // the first normal card until I choose
  m.saveSalary({ amt: K(2000), day: 25, card: id });
  m.roll('2027-01-25');
  const before = m.card('1')!.bal;
  const f = m.paydaySuggestion();
  m.payday(f);
  const goals = Object.values(f.goals).reduce((a, b) => a + b, 0);
  expect([m.card(id)!.bal, m.card('1')!.bal]).toEqual([K(2000) - goals, before]);
  expect(() => m.saveSalary({ amt: K(2000), day: 25, card: '2' })).toThrow(new Say('Pick a card.')); // food only
  m.saveSalary({ amt: K(2100), day: 25 }); // the card stays when only the amount changes
  expect(m.salaryCard()!.id).toBe(id);
});

/** 2000TND of salary goes to BIAT, not to the first card, which is empty. */
const biat = (food = 0) => {
  const m = new Money(emptyState('2027-01-10'));
  m.saveCard({ name: 'Attijari', col: 0, type: 'normal', bal: 0 });
  m.saveCard({ name: 'BIAT', col: 1, type: 'normal', bal: 0 });
  m.saveCard({ name: 'Pluxee', col: 2, type: 'food', bal: K(food) });
  const [first, main, pluxee] = m.s.cards;
  m.saveSalary({ amt: K(2000), day: 25, card: main.id });
  return { m, first, main, pluxee };
};

test('baskets are kept on the card the salary arrives on', () => {
  const { m, first, main } = biat();
  m.saveBasket({ name: 'Groceries', amt: K(300) });
  m.roll('2027-01-25');
  m.payday(m.paydaySuggestion());
  expect([m.cFree(first), m.cFree(main), m.free()]).toEqual([0, K(1700), K(1700)]);
  const move = (amt: number) => m.transfer({ amt: K(amt), from: `c:${main.id}`, to: `c:${first.id}` }, T);
  expect(() => move(1701)).toThrow(Say); // the baskets need the rest
  const basket: Key = `p:${m.baskets()[0].id}`;
  m.transfer({ amt: K(100), from: basket, to: `c:${first.id}` }, T);
  expect([first.bal, main.bal]).toEqual([K(100), K(1900)]);
});

test('a food card that is too small takes the rest from the card the salary arrives on', () => {
  const { m, first, main, pluxee } = biat(10);
  first.bal = K(5);
  main.bal = K(2000);
  m.pay({ amt: K(30), what: 'Groceries', from: `c:${pluxee.id}` }, T);
  expect([pluxee.bal, first.bal, main.bal]).toEqual([0, K(5), K(1980)]);
});

test.each(['in', 'out'] as const)('a new day never repeats what already ran this month (%s)', (kind) => {
  const { m, pluxee } = biat();
  const save = (day: number, id?: string) =>
    m.saveJob({ id, name: 'Monthly', amt: K(200), kind, from: pluxee.id, freq: 'month', day });
  const days = () => m.s.tx.map((t) => t.d);
  save(5); // the 5th is already over: nothing ran in January
  const { id } = m.s.jobs[0];
  save(12, id);
  m.roll('2027-01-13');
  expect(days()).toEqual(['2027-01-12']);
  save(20, id);
  expect(m.next(m.job(id)!)).toBe('2027-02-20');
  m.roll('2027-02-21');
  expect(days()).toEqual(['2027-02-20', '2027-01-12']);
  // it hadn't really happened: deleting it lets the new day count
  save(25, id);
  m.delTx(last(m).id);
  m.roll('2027-02-26');
  expect(days()).toEqual(['2027-02-25', '2027-01-12']);
});

test('a new day never wakes up a payment that sleeps', () => {
  const { m, main } = biat();
  const save = (day: number, id?: string) =>
    m.saveJob({ id, name: 'Rent', amt: K(500), kind: 'out', from: main.id, freq: 'month', day, z: 0 });
  save(15);
  const { id } = m.s.jobs[0];
  expect(m.next(m.job(id)!)).toBe('2027-02-15');
  save(20, id);
  expect(m.next(m.job(id)!)).toBe('2027-02-20');
});

test('the card the salary arrives on stays until I choose another one', () => {
  const { m, first, main } = biat();
  expect(() => m.delCard(main.id, T)).toThrow(new Say('Salary still uses it. Change that in Plan first.'));
  m.saveSalary({ amt: K(2000), day: 25, card: first.id });
  expect(m.delCard(main.id, T)).toBe('BIAT removed.');
  expect(m.delCard(first.id, T)).toBe('Attijari removed.'); // the last one: there is no other to choose
});

test('payday knows when top-ups already arrived in the new month', () => {
  const { m, pluxee } = biat();
  m.saveJob({ name: 'Vouchers', amt: K(200), kind: 'in', from: pluxee.id, freq: 'month', day: 25 });
  m.roll('2027-01-24');
  expect(m.toppedUp).toBe(false);
  m.roll('2027-01-25');
  expect([m.toppedUp, m.carry()]).toEqual([true, K(200)]);
  m.payday(m.paydaySuggestion());
  m.roll('2027-02-23'); // a salary that comes early closes this month: its top-ups are left from it
  expect([m.early, m.toppedUp]).toEqual([true, false]);
});

test('saving up for a payment and back never repeats what already ran this month', () => {
  const { m, main } = biat();
  const save = (kind: 'out' | 'pot', day: number, id?: string) =>
    m.saveJob({ id, name: 'Power', amt: K(50), kind, from: main.id, freq: 'month', day });
  save('out', 12);
  const { id } = m.s.jobs[0];
  m.roll('2027-01-13');
  save('pot', 12, id);
  save('out', 20, id);
  expect(m.next(m.job(id)!)).toBe('2027-02-20');
});

test('the message after a time away says what really happened', () => {
  const tx = (...ks: Tx['k'][]) => ks.map((k) => ({ w: k === 'in' ? 'Vouchers' : 'Rent', a: K(5), k }) as Tx);
  expect(whatRan(tx('in', 'pay'), T)).toBe(`Vouchers arrived: ${T(K(5))}. Rent paid: ${T(K(5))}.`);
  expect(whatRan(tx('in', 'in', 'in'), T)).toBe('3 top-ups arrived.');
  expect(whatRan(tx('pay', 'pay', 'pay'), T)).toBe('3 automatic payments were made.');
  expect(whatRan(tx('pay', 'in', 'in'), T)).toBe('1 automatic payment was made. 2 top-ups arrived.');
});

/** The first day with the app: 28 December, payday on the 25th, 1000TND on Attijari and January's gym already paid. */
const firstDay = (date = '2026-12-28') => {
  const m = new Money(emptyState(date));
  m.saveCard({ name: 'Attijari', col: 0, type: 'normal', bal: K(1000) });
  m.saveSalary({ amt: K(2000), day: 25 });
  const from = m.s.cards[0].id;
  const gym = (z?: number, x: object = {}) =>
    m.saveJob({ name: 'Gym', amt: K(80), kind: 'out', freq: 'month', day: 5, from, z, ...x });
  return { m, from, gym, card: () => m.s.cards[0].bal / 1000, free: () => m.free() / 1000 };
};

test('a sleeping payment never touches my money, wakes up on payday and then leaves by itself', () => {
  const { m, gym, card, free } = firstDay();
  gym();
  expect([card(), free(), m.asleep(m.s.jobs[0])]).toEqual([1000, 920, false]);
  gym(0, { id: m.s.jobs[0].id });
  const j = () => m.s.jobs[0];
  expect([card(), free(), m.asleep(j()), m.next(j())]).toEqual([1000, 1000, true, '2027-02-05']);
  m.roll('2027-01-24');
  expect([card(), free(), m.asleep(j())]).toEqual([1000, 1000, true]);
  m.roll('2027-01-25');
  expect([card(), free(), m.asleep(j())]).toEqual([1000, 920, false]);
  m.roll('2027-02-05');
  expect([card(), free(), m.asleep(j()), m.next(j())]).toEqual([920, 920, true, '2027-03-05']);
});

test('paid for longer: each month more moves the next payment, and it can wake up again', () => {
  const { m, gym, free } = firstDay();
  gym(0);
  const { id } = m.s.jobs[0];
  const seen = [0, 1, 2, 11].map((z) => {
    gym(z, { id });
    return [m.next(m.job(id)!), m.extra(m.job(id)!)];
  });
  expect(seen).toEqual([
    ['2027-02-05', 0],
    ['2027-03-05', 1],
    ['2027-04-05', 2],
    ['2028-01-05', 11],
  ]);
  m.roll('2027-03-05');
  expect(m.s.tx.some((t) => t.w === 'Gym')).toBe(false);
  const back = firstDay();
  back.gym(3);
  back.gym(undefined, { id: back.m.s.jobs[0].id });
  expect([free(), back.free(), back.m.next(back.m.s.jobs[0])]).toEqual([1000, 920, '2027-01-05']);
});

test('a payment with nothing left before payday sleeps by itself; days of the week sleep until payday', () => {
  const { m, gym, free } = firstDay();
  gym(undefined, { day: 28 });
  expect([m.asleep(m.s.jobs[0]), m.next(m.s.jobs[0]), free()]).toEqual([true, '2027-01-28', 1000]);
  gym(0, { name: 'Taxi', freq: 'week', days: [1] });
  expect([m.asleep(m.s.jobs[1]), m.next(m.s.jobs[1]), free()]).toEqual([true, '2027-01-25', 1000]);
});

test('a new day keeps a sleeping payment asleep for the month I paid', () => {
  const { m, gym } = firstDay();
  gym(0);
  gym(0, { id: m.s.jobs[0].id, day: 10 });
  expect(m.next(m.s.jobs[0])).toBe('2027-02-10');
});

test('a sleeping basket gives its money back until payday, and can wake up before', () => {
  const { m, free } = firstDay();
  const save = (left?: number) => m.saveBasket({ id: m.s.jobs[0]?.id, name: 'Food', amt: K(300), left });
  save();
  expect([free(), m.asleep(m.baskets()[0])]).toEqual([700, false]);
  save(0);
  expect([free(), m.asleep(m.baskets()[0])]).toEqual([1000, true]);
  save(); // only its name changed
  expect(m.asleep(m.baskets()[0])).toBe(true);
  save(K(300));
  expect([free(), m.asleep(m.baskets()[0])]).toEqual([700, false]);
  save(0);
  m.roll('2027-01-25');
  expect(m.asleep(m.baskets()[0])).toBe(true); // the salary isn't here yet
  m.payday(m.paydaySuggestion());
  expect([m.baskets()[0].held, m.asleep(m.baskets()[0])]).toEqual([K(300), false]);
  m.pay({ amt: K(300), what: `b:${m.baskets()[0].id}`, from: m.s.tx[0].src }, T);
  expect(m.asleep(m.baskets()[0])).toBe(false); // empty is not asleep
});

test('a basket that is already half spent only sets aside what is left, and is full again on payday', () => {
  const { m, card, free } = firstDay();
  const save = (x: object) => m.saveBasket({ id: m.s.jobs[0]?.id, name: 'Food', amt: K(300), ...x });
  save({ left: K(100) });
  const j = () => m.baskets()[0];
  expect([card(), free(), j().held, m.asleep(j())]).toEqual([1000, 900, K(100), false]);
  save({ amt: K(350) }); // more each month: what was spent stays spent
  expect(j().held).toBe(K(150));
  expect(() => save({ left: K(400) })).toThrow("There can't be more left than it gets in a month.");
  save({ left: K(120) });
  m.roll('2027-01-25');
  const f = m.paydaySuggestion();
  expect(m.carry()).toBe(K(1000)); // the 120 left are free money again
  m.payday(f);
  expect([j().held, card(), free()]).toEqual([K(300), 3000, 2700]);
});

test('a salary that was already in the first balance I typed opens the month and adds nothing', () => {
  for (const [day, open] of [
    ['2027-01-24', '2027-01-24'],
    ['2027-01-16', '2027-01-16'],
  ]) {
    const { m, gym, card } = firstDay(day);
    gym();
    m.saveBasket({ name: 'Food', amt: K(300) });
    m.s.cards[0].bal = K(2985);
    expect(m.maybeIn).toBe(true);
    const f = { ...m.paydaySuggestion(), in: true };
    const left = m.paydayLeft(f);
    expect(left).toBe(m.paydayLeft({ ...f, in: false }) - K(2000));
    m.payday(f);
    expect([card(), m.free(), left, m.start, m.maybeIn]).toEqual([2985, K(2605), K(2605), open, false]);
    const t = m.s.tx.find((x) => x.w === 'Salary')!;
    expect([t.a, t.sub]).toEqual([K(2000), 'already in the balance you typed']);
    m.delTx(t.id);
    expect([card(), m.s.due, m.maybeIn]).toEqual([2985, true, true]);
  }
  // typed long before payday: it can't be in there
  const { m } = firstDay();
  m.roll('2027-01-24');
  expect(m.maybeIn).toBe(false);
  m.roll('2027-01-25');
  expect(m.maybeIn).toBe(false);
  expect(demo().maybeIn).toBe(false);
});

test('money moved into a sleeping basket wakes it up', () => {
  const { m, from } = firstDay();
  m.saveBasket({ name: 'Food', amt: K(300), left: 0 });
  m.transfer({ amt: K(20), from: `c:${from}`, to: `p:${m.baskets()[0].id}` }, T);
  expect([m.asleep(m.baskets()[0]), m.free()]).toEqual([false, K(980)]);
});

test('a bill I save up for can start with the next salary', () => {
  const { m, gym, free } = firstDay();
  gym(0, { kind: 'pot' });
  expect([free(), m.asleep(m.s.jobs[0])]).toEqual([1000, true]);
  m.roll('2027-01-25');
  m.payday(m.paydaySuggestion());
  expect([m.s.jobs[0].held, m.asleep(m.s.jobs[0])]).toEqual([K(80), false]);
});

test('without a salary, sleeping baskets and pots wake up on payday too', () => {
  const m = demo();
  m.s.salary = 0;
  m.saveBasket({ id: '14', name: 'Fun', amt: K(100), left: 0 });
  m.roll('2027-01-25');
  expect([m.job('14')!.held, m.asleep(m.job('14')!)]).toEqual([K(100), false]);
});

test('a payment from before I added the card is only history: the balance I typed already had it', () => {
  const { m, from, card, free } = firstDay();
  m.saveBasket({ name: 'Food', amt: K(300) });
  const what = `b:${m.baskets()[0].id}`;
  const pay = (d: string, amt = 200) => m.pay({ amt: K(amt), what, from: `c:${from}`, d }, T);
  expect(pay('2026-12-26')).toBe(
    'Saved in your history. Attijari stays the same. Food: ' + T(K(100)) + ' left.',
  );
  expect([card(), free(), m.baskets()[0].held]).toEqual([1000, 900, K(100)]); // that part is already gone
  // last month, and more than I have now
  expect(pay('2026-12-20', 5000)).toBe('Saved in your history. Attijari stays the same.');
  expect([card(), free(), m.baskets()[0].held]).toEqual([1000, 900, K(100)]);
  expect(m.spentOn('2026-12-20', '2026-12-28')).toBe(0); // from a basket, like any other
  const id = m.s.tx.find((t) => t.d === '2026-12-26')!.id;
  m.pay({ id, amt: K(200), what, from: `c:${from}`, d: '2026-12-28' }, T); // it was today after all
  expect([card(), m.baskets()[0].held]).toEqual([800, K(100)]);
  m.pay({ id, amt: K(400), what, from: `c:${from}`, d: '2026-12-26' }, T); // more than the basket
  expect([card(), free(), m.baskets()[0].held, m.spentOn('2026-12-26')]).toEqual([1000, 1000, 0, 0]);
  m.delTx(id);
  expect([card(), free(), m.baskets()[0].held]).toEqual([1000, 700, K(300)]);
});

test('a bill the bank took early: the balance check knows it, so it never leaves twice', () => {
  const { m, from, gym, card, free } = firstDay();
  gym();
  expect(m.check([{ id: from, bal: K(920) }])).toBe('Fixed. The bank took Gym early, so it sleeps now.');
  const j = () => m.s.jobs[0];
  expect([card(), free(), m.asleep(j()), m.next(j()), m.s.tx.map((t) => t.w)]).toEqual([
    920,
    920,
    true,
    '2027-02-05',
    ['Gym'],
  ]);
  const id = m.s.tx[0].id;
  m.roll('2027-01-10');
  expect(card()).toBe(920);
  m.delTx(id); // it was something else
  expect([card(), m.asleep(j())]).toEqual([1000, true]);
  const again = firstDay();
  again.gym();
  again.m.check([{ id: again.from, bal: K(920) }]);
  again.m.delTx(again.m.s.tx[0].id);
  expect([again.card(), again.free(), again.m.next(again.m.s.jobs[0])]).toEqual([1000, 920, '2027-01-05']);
});

test('the balance check only knows a bill by its exact amount, its card and a day that is near', () => {
  const said = (bal: number, z?: number, x?: object) => {
    const { m, from, gym } = firstDay();
    gym(z, x);
    return [m.check([{ id: from, bal: K(bal) }]), m.s.tx[0].w];
  };
  const no = ['Fixed.', 'Forgotten'];
  expect(said(919)).toEqual(no);
  expect(said(920, 0)).toEqual(no); // January's is already paid, February is far
  expect(said(920, undefined, { freq: 'week', days: [2] })).toEqual(no); // small and often: too easy to mix up
  const { m, gym } = firstDay();
  gym();
  m.saveCard({ name: 'Biat', col: 1, type: 'normal', bal: K(500) });
  m.check([{ id: m.s.cards[1].id, bal: K(420) }]);
  expect(m.s.tx[0].w).toBe('Forgotten');
  // due just after payday, taken just before it
  const late = firstDay('2027-01-23');
  late.gym(undefined, { day: 26 });
  late.m.check([{ id: late.from, bal: K(920) }]);
  late.m.roll('2027-01-26');
  expect([late.card(), late.m.next(late.m.s.jobs[0])]).toEqual([920, '2027-02-26']);
});

test('a salary the balance check already found is not added twice', () => {
  for (const day of ['2027-01-23', '2027-01-26']) {
    const { m, from, card } = firstDay();
    m.roll(day); // early, then late
    m.check([{ id: from, bal: K(2985) }]); // 15TND were forgotten too
    const f = m.paydaySuggestion();
    const seen = m.copy();
    seen.already(f.sal);
    const left = seen.paydayLeft(f);
    m.payday(f);
    expect([card(), m.free(), m.start]).toEqual([2985, left, m.s.starts[m.s.starts.length - 1]]);
    expect(m.s.tx.map((t) => [t.w, t.a / 1000]).sort()).toEqual([
      ['Forgotten', 15],
      ['Salary', 2000],
    ]);
  }
  const { m, from, card } = firstDay();
  m.check([{ id: from, bal: K(3000) }]); // weeks before payday: something else
  m.roll('2027-01-25');
  m.payday(m.paydaySuggestion());
  expect(card()).toBe(5000);
  const small = firstDay('2027-01-23');
  small.m.check([{ id: small.from, bal: K(1100) }]);
  small.m.payday(small.m.paydaySuggestion());
  expect(small.card()).toBe(3100);
});

test('the first month starts on the last payday, so its payments show in Stats', () => {
  const { m, from } = firstDay();
  expect([m.start, m.s.end]).toEqual(['2026-12-25', '2027-01-24']);
  m.saveSalary({ amt: K(2000), day: 1 });
  expect([m.start, m.s.end]).toEqual(['2026-12-01', '2026-12-31']);
  m.pay({ amt: K(5), what: 'Other', from: `c:${from}` }, T);
  m.saveSalary({ amt: K(2000), day: 25 });
  expect(m.start).toBe('2026-12-01'); // never moved once there is something in it
});

/** 3 January, 550TND free, Trip has 900 of 1500TND. */
const saving = (x: object = {}) => {
  const m = demo();
  m.saveJob({ name: '', amt: K(150), kind: 'out', to: 'g:22', freq: 'month', day: 5, from: '1', ...x });
  const j = () => m.s.jobs[m.s.jobs.length - 1];
  return { m, j, trip: () => m.goal('22')!.saved / 1000 };
};

test('money goes to a goal by itself: set aside, moved on its day, in the history, and never spending', () => {
  const { m, j, trip } = saving();
  expect([m.free(), m.sav(), j().name, m.asleep(j())]).toEqual([K(400), K(2300), 'To Trip', false]);
  const today = m.left();
  m.roll('2027-01-05'); // rent leaves too
  expect([m.free(), m.sav(), trip(), m.card('1')!.bal]).toEqual([K(400), K(2450), 1050, K(647.5)]);
  expect([m.spentToday(), m.left() >= today, m.asleep(j()), m.next(j())]).toEqual([
    0,
    true,
    true,
    '2027-02-05',
  ]);
  expect(last(m)).toMatchObject({
    w: 'To Trip',
    k: 'move',
    a: K(150),
    sub: 'from Attijari',
    auto: true,
    src: 'c:1',
  });
  m.delTx(last(m).id);
  expect([trip(), m.card('1')!.bal]).toEqual([900, K(797.5)]);
});

test('a goal takes only what it still needs, then nothing more is set aside or moved', () => {
  const { m, j, trip } = saving({ amt: K(250) });
  expect([m.ready(j()), m.once(j())]).toEqual(['2027-03-05', K(250)]);
  m.roll('2027-02-05');
  expect([trip(), m.once(j())]).toEqual([1400, K(100)]);
  m.roll('2027-02-28'); // the new month sets only the rest aside
  expect(m.held(j())).toBe(K(100));
  m.roll('2027-06-30');
  expect([trip(), m.held(j()), m.next(j()), m.asleep(j())]).toEqual([1500, 0, undefined, true]);
  expect(m.s.tx.filter((t) => t.jid === j().id).map((t) => t.a / 1000)).toEqual([100, 250, 250]);
  m.transfer({ amt: K(200), from: 'g:22', to: 'c:1' }, T); // I took some out: it starts again
  expect([m.next(j()), m.once(j())]).toEqual(['2027-07-05', K(200)]);
});

test('days of the week: what is set aside never passes the goal, and the day it is ready is right', () => {
  const { m, j, trip } = saving({ freq: 'week', days: [1, 4], amt: K(130) }); // 600 to go: 5 times
  expect(m.held(j())).toBe(K(600));
  const ready = m.ready(j())!;
  m.roll(addDays(ready, -1));
  expect(trip()).toBe(1420);
  m.roll(ready);
  expect(trip()).toBe(1500);
});

test('payday never asks for a goal that fills by itself, and counts its money once', () => {
  const plain = demo();
  const { m } = saving();
  for (const x of [plain, m]) x.roll('2027-01-25');
  expect(Object.keys(plain.paydaySuggestion().goals)).toEqual(['21', '22']);
  expect(Object.keys(m.paydaySuggestion().goals)).toEqual(['21']);
  expect(m.nextJobs() - plain.nextJobs()).toBe(K(150));
  const f = m.paydaySuggestion();
  const left = m.paydayLeft(f);
  m.payday(f);
  expect(m.free()).toBe(left);
  // a few days early, when this month still brings the goal its last money
  const early = saving({ amt: K(600), day: 24 }).m;
  early.roll('2027-01-20');
  const e = early.paydaySuggestion();
  const rest = early.paydayLeft(e);
  early.payday(e);
  expect(early.free()).toBe(rest);
});

test('an automatic saving follows its goal: a new name, no second one, and gone with it', () => {
  const { m, j } = saving();
  const again = (x: object) => () =>
    m.saveJob({ name: '', amt: K(10), kind: 'out', freq: 'month', day: 1, from: '1', ...x });
  expect(again({ to: 'g:22' })).toThrow('Trip already gets money by itself');
  expect(again({ to: 'g:no' })).toThrow('Pick a goal.');
  expect(again({ to: 'l:', from: '2' })).toThrow('Pick a card.'); // food money can't be saved
  m.saveGoal({ id: '22', name: 'Japan', amt: K(1500), mon: 6 });
  expect(j().name).toBe('To Japan');
  expect(again({ id: j().id, to: 'g:22' })).not.toThrow();
  expect(m.delGoal('22')).toContain('nothing goes there by itself');
  expect(m.s.jobs.some((x) => x.to)).toBe(false);
  expect(again({ to: 'l:' })).not.toThrow();
  m.roll('2027-02-01');
  expect([last(m).w, m.s.loose]).toEqual(['To Savings', K(910)]);
  m.s.goals = [];
  m.s.loose = 0;
  expect(() => m.delCard('3', T)).toThrow('To Savings still uses it');
});

test('a saving the bank moved early: the balance check moves it, and it never leaves twice', () => {
  const { m, j, trip } = saving({ day: 8 });
  expect(m.check([{ id: '1', bal: m.card('1')!.bal - K(150) }])).toContain('To Trip already left the bank');
  expect([trip(), last(m).k, m.spentToday()]).toEqual([1050, 'move', K(8)]);
  expect(m.next(j())).toBe('2027-02-08');
  m.delTx(last(m).id);
  expect([trip(), m.next(j())]).toEqual([900, '2027-01-08']);
});

test('messages about money that went to savings by itself', () => {
  const tx = (...ks: Tx['k'][]) =>
    ks.map((k) => ({ w: k === 'move' ? 'To Trip' : 'Rent', a: K(5), k }) as Tx);
  expect(whatRan(tx('move'), T)).toBe(`${T(K(5))} moved to Trip.`);
  expect(whatRan(tx('pay', 'pay', 'move'), T)).toBe(
    '2 automatic payments were made. Money went to savings once.',
  );
  expect(saving().m.upcoming()[0]).toMatchObject({ label: 'Rent' });
  expect(
    saving()
      .m.upcoming()
      .find((u) => u.save),
  ).toEqual({
    date: '2027-01-05',
    label: 'To Trip',
    amount: K(150),
    save: true,
  });
});

test('a saving that sleeps keeps sleeping while its goal is full, even when I edit it', () => {
  const { m, j } = saving({ z: 2 });
  const asleepUntil = j().skip;
  expect([m.next(j()), m.extra(j())]).toEqual(['2027-04-05', 2]);
  m.goal('22')!.saved = K(1500);
  expect([m.next(j()), m.extra(j())]).toEqual([undefined, 2]);
  m.saveJob({ ...j(), amt: K(100), z: m.extra(j()) });
  expect(j().skip).toBe(asleepUntil);
  m.goal('22')!.saved = K(900);
  expect(m.next(j())).toBe('2027-04-05');
});

test('no reminder for a saving once an earlier one fills the goal', () => {
  const { m } = saving({ amt: K(400), day: 31 });
  const told = () =>
    m
      .upcoming()
      .filter((u) => u.save)
      .map((u) => [u.date, u.amount / 1000]);
  m.s.date = m.s.ran = '2027-01-30';
  expect(told()).toEqual([
    ['2027-01-31', 400],
    ['2027-02-28', 200],
  ]);
  m.goal('22')!.saved = K(1100);
  expect(told()).toEqual([['2027-01-31', 400]]);
});
