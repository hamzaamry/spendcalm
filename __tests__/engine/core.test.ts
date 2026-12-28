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

test('automatic payments: reserved, paid on their day, and paid early once', () => {
  const m = demo();
  m.saveJob({ name: 'Taxi', amt: K(5), kind: 'out', freq: 'week', days: [5, 1, 2, 3, 4], from: '1' });
  expect(m.free() / 1000).toBe(475);
  m.roll('2027-01-04');
  expect([m.free(), m.left(), m.card('1')!.bal].map((x) => x / 1000)).toEqual([475, 22, 1292.5]);
  m.roll('2027-01-05');
  expect([m.free() / 1000, m.card('1')!.bal / 1000]).toEqual([475, 787.5]);
  m.delJob(m.s.jobs.find((j) => j.name === 'Taxi')!.id);
  expect(m.free() / 1000).toBe(540);
  m.payNow('12');
  expect([m.free() / 1000, m.card('1')!.bal / 1000]).toEqual([540, 742.5]);
  const early = last(m).id;
  const c = m.copy();
  c.roll('2027-01-10');
  expect(c.card('1')!.bal / 1000).toBe(742.5);
  m.delTx(early);
  m.roll('2027-01-10');
  expect(m.card('1')!.bal / 1000).toBe(742.5); // deleted, so it is due again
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

test('a bill paid early, edited and then deleted is due again', () => {
  const m = demo();
  const free = m.free();
  const due = m.next(m.job('11')!);
  m.payNow('11');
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

test('a new day never repeats a payment I made early', () => {
  const { m, main } = biat();
  const save = (day: number, id?: string) =>
    m.saveJob({ id, name: 'Rent', amt: K(500), kind: 'out', from: main.id, freq: 'month', day });
  save(15);
  const { id } = m.s.jobs[0];
  m.payNow(id);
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
