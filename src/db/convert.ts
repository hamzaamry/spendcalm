import type { SQLiteDatabase } from 'expo-sqlite';
import {
  DEFAULT_CATS,
  emptyState,
  endAfter,
  sum,
  type Key,
  type Move,
  type State,
  type Tx,
} from '../engine/core';
import { addDays, inMonth, periodFor } from '../engine/period';
import type { ISODate, Millimes } from '../engine/types';

type Row = Record<string, any>;
const FOOD = /pluxee|sodexo|ticket|resto|meal|food/i;

/** When a goal should be ready; empty when it has no date. */
function goalDate(g: Row, saved: Millimes, ran: ISODate): ISODate | '' {
  if (g.paused) return '';
  if (g.plan_kind === 'date') return g.plan_value;
  if (g.plan_kind === 'months') return inMonth(g.start_date, Number(g.plan_value) || 1);
  const left = Math.max(0, g.target - saved);
  return g.monthly > 0 && left ? inMonth(ran, Math.ceil(left / g.monthly)) : '';
}
/** First day of every month so far, from the first entry or the first day of use. */
function monthStarts(ran: ISODate, payDay: number, oldest: ISODate, firstPeriod?: ISODate) {
  const begun = firstPeriod ?? ran;
  const first = oldest < begun ? oldest : begun;
  const starts = [periodFor(ran, payDay).start];
  while (starts[0] > first && starts.length < 240)
    starts.unshift(periodFor(addDays(starts[0], -1), payDay).start);
  if (firstPeriod && starts.length === 1 && firstPeriod > starts[0]) starts[0] = firstPeriod;
  return starts;
}
function incomeName(t: Row, born: Row | undefined, repayment: Row | undefined, who?: string): string {
  if (born) return `Borrowed from ${who}`;
  if (repayment) return `${who} paid me back`;
  if (t.income_id || t.source === 'regular_income') return 'Salary';
  return t.note || 'Extra money';
}

/**
 * Builds today's data from the first version's tables, which are only read.
 * Every balance comes out the same: cards as they were, all savings accounts as one savings card.
 */
export async function convertOld(db: SQLiteDatabase, today: ISODate): Promise<State | null> {
  const all = (t: string, order = 'rowid') => db.getAllAsync<Row>(`SELECT * FROM ${t} ORDER BY ${order}`);
  const set: Record<string, string> = Object.fromEntries(
    (await all('settings')).map((r) => [r.key, r.value]),
  );
  if (set.onboarded !== '1') return null;
  const [accounts, incomes, baskets, categories, bills, rules, txs, goals, moves, debts, repaid, carry] =
    await Promise.all([
      all('accounts', 'sort, name'),
      all('income_sources', 'day'),
      all('baskets', 'sort, name'),
      all('categories', 'sort, name'),
      all('bills', 'due_day'),
      all('rules', 'name'),
      all('transactions', 'date DESC, created_at DESC'),
      all('goals', 'sort, name'),
      all('goal_moves'),
      all('debts', 'start_date'),
      all('debt_payments'),
      all('carry'),
    ]);
  const live = (xs: Row[]) => xs.filter((r) => !r.archived);
  const payDay = Number(set.salary_day) || 25;
  const ran = set.last_auto_run && set.last_auto_run <= today ? set.last_auto_run : today;
  const s: State = {
    ...emptyState(ran),
    payDay,
    end: endAfter(ran, payDay),
    salary: sum(live(incomes), (i) => i.amount),
  };

  // cards: the account the salary lands on comes first, it's the one that covers bills and baskets
  const balance = new Map<string, Millimes>(accounts.map((a) => [a.id, a.opening_balance]));
  const add = (id: string | null, v: Millimes) => {
    if (id && balance.has(id)) balance.set(id, balance.get(id)! + v);
  };
  for (const t of txs) {
    add(t.account_id, t.type === 'income' ? t.amount : -t.amount);
    if (t.type === 'transfer') add(t.to_account_id, t.amount);
  }
  const saving = new Set(accounts.filter((a) => a.type === 'savings').map((a) => a.id));
  const salaryCard = live(incomes)[0]?.account_id;
  const shown = accounts.filter((a) => !a.archived || balance.get(a.id));
  shown
    .filter((a) => !saving.has(a.id))
    .sort((a, b) => Number(b.id === salaryCard) - Number(a.id === salaryCard))
    .forEach((a) => {
      const food = FOOD.test(a.name) && a.id !== salaryCard;
      s.cards.push({
        id: a.id,
        name: a.name,
        col: 0,
        type: food ? 'food' : 'normal',
        bal: balance.get(a.id)!,
      });
    });
  s.cards.forEach((c, i) => (c.col = c.type === 'food' ? 1 : [0, 3, 4, 5][i % 4]));
  const saves = shown.filter((a) => saving.has(a.id));
  const saved = sum(saves, (a) => balance.get(a.id)!);
  if (saves.length)
    s.cards.push({
      id: saves[0].id,
      name: saves.length === 1 ? saves[0].name : 'Savings',
      col: 2,
      type: 'save',
      bal: 0,
    });
  for (const a of accounts) if (!shown.includes(a)) s.gone[`c:${a.id}`] = a.name;

  // goals are labels on the savings money
  const inGoal = (id: string) =>
    sum(
      moves.filter((m) => m.goal_id === id),
      (m) => m.amount,
    );
  s.goals = live(goals).map((g) => {
    const has = Math.max(0, inGoal(g.id));
    return { id: g.id, name: g.name, saved: has, target: g.target, by: goalDate(g, has, ran) };
  });
  for (const g of goals) if (g.archived) s.gone[`g:${g.id}`] = g.name;
  s.loose = saved - sum(s.goals, (g) => g.saved);
  // more labelled than there is: take it off the last goals, never off the total
  for (let i = s.goals.length - 1; i >= 0 && s.loose < 0; i--) {
    const cut = Math.min(-s.loose, s.goals[i].saved);
    s.goals[i].saved -= cut;
    s.loose += cut;
  }

  const paid = (id: string) =>
    sum(
      repaid.filter((p) => p.debt_id === id),
      (p) => p.amount,
    );
  s.debts = live(debts)
    .filter((d) => d.kind !== 'self' && paid(d.id) < d.amount)
    .map((d) => ({ id: d.id, dir: d.kind, name: d.person, total: d.amount, left: d.amount - paid(d.id) }));
  const debtIds = new Set(s.debts.map((d) => d.id));

  // months so far, from the first entry
  const oldest = txs[txs.length - 1]?.date ?? ran;
  const starts = monthStarts(ran, payDay, oldest, set.first_period_start);
  s.starts = starts;
  const start = starts[starts.length - 1];
  const now = (t: Row) => t.date >= start && t.date <= s.end;

  // baskets, bills and automatic entries
  const cat = new Map(categories.map((c) => [c.id, c]));
  const basketOf = (t: Row) =>
    t.type === 'expense' && cat.get(t.category_id)?.spending ? cat.get(t.category_id)!.basket_id : null;
  const pool = s.cards.filter((c) => c.type !== 'save');
  const from = (id: string) => (pool.some((c) => c.id === id) ? id : pool[0]?.id);
  for (const b of live(baskets)) {
    const has =
      b.budget +
      sum(
        carry.filter((c) => c.basket_id === b.id && c.period_start === start),
        (c) => c.amount,
      );
    s.jobs.push({
      id: b.id,
      name: b.name,
      amt: b.budget,
      kind: 'basket',
      from: '',
      held: Math.max(
        0,
        has -
          sum(
            txs.filter((t) => now(t) && basketOf(t) === b.id),
            (t) => t.amount,
          ),
      ),
    });
  }
  if (pool.length) {
    for (const b of live(bills)) {
      const dueThisMonth = inMonth(ran, 0, b.due_day);
      const due = dueThisMonth > ran ? dueThisMonth : inMonth(ran, 1, b.due_day);
      const done = due <= s.end && txs.some((t) => t.bill_id === b.id && now(t));
      s.jobs.push({
        id: b.id,
        name: b.name,
        amt: b.amount,
        kind: 'out',
        from: from(b.account_id),
        held: 0,
        freq: 'month',
        day: b.due_day,
        ...(done && { skip: due }),
      });
    }
    for (const r of rules)
      if (r.active) {
        const at = JSON.parse(r.schedule_json);
        const days = JSON.parse(set.office_days || '[]');
        if (at.kind === 'office_days' && !days.length) continue;
        s.jobs.push({
          id: r.id,
          name: r.name,
          amt: r.amount,
          kind: 'out',
          from: from(r.account_id),
          held: 0,
          ...(at.kind === 'monthly' ? { freq: 'month', day: at.day } : { freq: 'week', days }),
        });
      }
  }

  // entries keep their exact moves, so deleting one still puts the money back where it was
  const basketIds = new Set(s.jobs.map((j) => j.id));
  const nameOf = (id: string) => accounts.find((a) => a.id === id)?.name ?? '';
  s.seq = txs.length;
  s.tx = txs.map((t, i): Tx => {
    const c = cat.get(t.category_id);
    const mv: Move[] = [];
    const labels = moves.filter((m) => m.tx_id === t.id && s.goals.some((g) => g.id === m.goal_id));
    const pay = repaid.find((x) => x.tx_id === t.id);
    const born = debts.find((d) => d.tx_id === t.id);
    const side = (id: string, v: Millimes) => {
      if (!saving.has(id)) {
        mv.push([`c:${id}`, v]);
        return;
      }
      labels.forEach((m) => mv.push([`g:${m.goal_id}`, m.amount]));
      const rest = v - sum(labels, (m) => m.amount);
      if (rest) mv.push(['l:', rest]);
    };
    const basket = basketOf(t);
    if (basket && basketIds.has(basket) && now(t)) mv.push([`p:${basket}`, -t.amount]);
    if (t.type === 'transfer') {
      if (!(saving.has(t.account_id) && saving.has(t.to_account_id))) {
        side(t.account_id, -t.amount);
        if (t.to_account_id) side(t.to_account_id, t.amount);
      }
    } else side(t.account_id, t.type === 'income' ? t.amount : -t.amount);
    if (pay && debtIds.has(pay.debt_id)) mv.push([`d:${pay.debt_id}`, -t.amount]);
    const base = {
      id: t.id,
      n: txs.length - i,
      d: t.date,
      a: t.amount,
      mv,
      src: (saving.has(t.account_id) ? 'l:' : `c:${t.account_id}`) as Key,
    };
    const who = debts.find((d) => d.id === (pay?.debt_id ?? born?.id))?.person;
    const extra = { ...(born && debtIds.has(born.id) && { nd: born.id }) };
    if (t.type === 'transfer')
      return {
        ...base,
        k: 'move',
        w: `To ${nameOf(t.to_account_id) || 'savings'}`,
        sub: `from ${nameOf(t.account_id)}`,
        ...(t.note && { note: t.note }),
      };
    if (saving.has(t.account_id))
      return {
        ...base,
        k: 'move',
        w: 'Savings corrected',
        fix: true,
        sub: t.type === 'income' ? 'more than expected' : 'less than expected',
      };
    if (t.type === 'income')
      return {
        ...base,
        ...extra,
        k: 'in',
        w: incomeName(t, born, pay, who),
      };
    if (t.category_id === 'debts')
      return { ...base, ...extra, k: 'debt', w: born ? `Lent to ${who}` : `Paid back ${who ?? 'a debt'}` };
    if (t.category_id === 'savings') return { ...base, k: 'move', w: t.note || 'Savings' };
    const auto = t.source === 'auto' || t.source === 'bill';
    if (t.bill_id || t.category_id === 'bills')
      return { ...base, k: 'pay', w: t.note || 'Bill', job: true, ...(auto && { auto: true }) };
    if (t.category_id === 'untracked') return { ...base, k: 'pay', w: 'Forgotten', fix: true };
    return {
      ...base,
      k: 'pay',
      w: c?.name ?? 'Other',
      ...(auto ? { auto: true, job: true } : t.note && { note: t.note }),
      ...(basket && basketIds.has(basket) && { bk: basket }),
    };
  });

  // names I really used, instead of a fixed list
  const used = new Set(txs.map((t) => t.category_id));
  const mine = categories
    .filter(
      (c) => c.kind === 'expense' && c.spending && !c.archived && c.id !== 'untracked' && used.has(c.id),
    )
    .map((c) => c.name as string);
  s.cats = mine.length ? [...new Set([...mine, 'Bill', 'Other'])] : [...DEFAULT_CATS];
  const isFirst = !!set.first_period_start && set.first_period_start >= periodFor(ran, payDay).start;
  s.due = s.salary > 0 && !isFirst && !txs.some((t) => t.income_id && now(t));
  return s;
}
