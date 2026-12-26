import type * as repo from '../db/repo';
import { dueIncomeConfirmations, monthlyDates, type Bill, type IncomeSource, type Rule } from './auto';
import { debtState, type Debt } from './debts';
import { finishDate, goalStatus, notAssigned, type Goal } from './goals';
import { challengeProgress, type Challenge } from './insights';
import { addDays, daysBetween, daysLeft as daysLeftFn, periodFor } from './period';
import { basketOverspend, billsDueBetween, buildPlan, regularIncomeTotal, safeToSpend, spentByBucket, type Basket, type Category, type Tx } from './plan';
import type { ISODate, Millimes } from './types';

export type Data = {
  accounts: repo.Account[]; incomes: IncomeSource[]; baskets: Basket[]; categories: Category[];
  bills: Bill[]; rules: Rule[]; txs: Tx[]; pending: Tx[]; settings: Record<string, string>; movements: Record<string, Millimes>;
  goals: Goal[]; goalMoves: repo.GoalMove[]; investments: repo.Investment[]; invEntries: repo.InvEntry[]; debts: Debt[]; debtPayments: repo.DebtPayment[];
  carry: repo.Carry[]; challenges: Challenge[]; snapshots: repo.Snapshot[];
};

/** The current period, shortened to start at onboarding during the first month. */
export function effectivePeriod(today: ISODate, s: Record<string, string>) {
  const p = periodFor(today, Number(s.salary_day) || 25);
  const first = s.first_period_start;
  const isFirst = !!first && first >= p.start && first <= p.end;
  return { ...p, start: isFirst ? first : p.start, isFirst };
}

/** `asOf` (past periods only) ignores everything recorded after that day. */
export function derive(data: Data, today: ISODate, asOf?: ISODate) {
  const upTo = <T,>(xs: T[], date: (x: T) => ISODate) => (asOf ? xs.filter((x) => date(x) <= asOf) : xs);
  const d: Data = {
    ...data,
    goals: upTo(data.goals, (g) => g.startDate), goalMoves: upTo(data.goalMoves, (m) => m.date),
    invEntries: upTo(data.invEntries, (e) => e.date),
    debts: upTo(data.debts, (x) => x.startDate), debtPayments: upTo(data.debtPayments, (p) => p.date),
  };
  const period = effectivePeriod(today, d.settings);
  const periodDays = daysBetween(period.start, period.end) + 1;
  const daysLeft = daysLeftFn(today, period);
  const inPeriod = (d: ISODate) => d >= period.start && d <= period.end;
  const accounts = d.accounts.map((a) => ({ ...a, balance: a.openingBalance + (d.movements[a.id] ?? 0) }));
  const everyday = accounts.filter((a) => a.type === 'everyday');
  const savingsAccount = accounts.find((a) => a.type === 'savings');
  /** Categories you can pick for spending. */
  const spendCategories = d.categories.filter((c) => c.kind === 'expense' && c.spending && !c.archived && c.id !== 'untracked');

  const goals = d.goals.map((g) => {
    const moves = d.goalMoves.filter((m) => m.goalId === g.id);
    const saved = moves.reduce((s, m) => s + m.amount, 0);
    const status = goalStatus({ target: g.target, saved, monthly: g.monthly, startDate: g.startDate, today, paused: g.paused, baseline: moves.filter((m) => m.date <= g.startDate).reduce((s, m) => s + m.amount, 0) });
    const monthlyNow = status === 'done' || g.paused ? 0 : Math.min(g.monthly, g.target - saved + moves.filter((m) => m.kind === 'contribution' && inPeriod(m.date)).reduce((s, m) => s + m.amount, 0));
    const contributed = moves.filter((m) => m.kind === 'contribution' && inPeriod(m.date)).reduce((s, m) => s + m.amount, 0);
    return { ...g, saved, status, monthlyNow, contributedThisPeriod: contributed, finish: finishDate({ target: g.target, saved, monthly: g.monthly, today }), moves };
  });
  const unassigned = notAssigned(savingsAccount?.balance ?? 0, goals.map((g) => g.saved));

  const investments = d.investments.map((i) => {
    const es = d.invEntries.filter((e) => e.investmentId === i.id);
    const net = (xs: typeof es) => xs.reduce((s, e) => s + (e.kind === 'contribution' ? e.amount : e.kind === 'withdrawal' ? -e.amount : 0), 0);
    const lastValueAt = es.map((e) => e.kind).lastIndexOf('value');
    const value = lastValueAt < 0 ? net(es) : es[lastValueAt].amount + net(es.slice(lastValueAt + 1));
    const contributed = net(es);
    const contributedThisPeriod = es.filter((e) => e.kind === 'contribution' && inPeriod(e.date)).reduce((s, e) => s + e.amount, 0);
    return { ...i, value, contributed, gain: value - contributed, contributedThisPeriod, entries: es };
  });

  const debts = d.debts.map((x) => ({ ...x, ...debtState(x, d.debtPayments, period) })).filter((x) => x.remaining > 0 || x.paidThisPeriod > 0);

  const savingsPlan = goals.reduce((s, g) => s + g.monthlyNow, 0) + investments.reduce((s, i) => s + i.monthly, 0);
  const debtsPlan = debts.reduce((s, x) => s + x.reserved, 0);
  // leftover carried in at Month review: adds to spending money; basket carry also raises that basket's budget
  const carryFor = (basketId: string | null) => d.carry.filter((c) => c.basketId === basketId).reduce((s, c) => s + c.amount, 0);
  const baskets = d.baskets.map((b) => ({ ...b, budget: b.budget + carryFor(b.id) }));
  const extra = d.txs.filter((t) => inPeriod(t.date)).reduce((s, t) => s + (t.planDelta ?? 0), 0) + d.carry.reduce((s, c) => s + c.amount, 0);
  const plan = buildPlan(period.isFirst
    ? { income: Number(d.settings.first_period_income) || 0, bills: billsDueBetween(d.bills, period.start, period.end), savings: savingsPlan, debts: debtsPlan, baskets, extra }
    : { income: regularIncomeTotal(d.incomes), bills: d.bills.reduce((s, b) => s + b.amount, 0), savings: savingsPlan, debts: debtsPlan, baskets, extra });
  const spent = spentByBucket(d.txs, d.categories, period);
  const spentToday = spent.dailyByDate[today] ?? 0;
  const safeArgs = {
    dailySpentBeforeToday: spent.daily - spentToday, dailySpentToday: spentToday,
    basketOverspend: basketOverspend(spent.byBasket, baskets), daysLeft, periodDays,
  };
  const safe = safeToSpend({ ...safeArgs, dailyBudget: plan.daily });
  /** Today's allowance if the daily budget were this instead (for "Daily ~A → ~B" previews). */
  const allowanceIf = (dailyBudget: number) => safeToSpend({ ...safeArgs, dailyBudget: Math.max(0, dailyBudget) }).allowance;
  const paidBills = new Set(d.txs.map((t) => t.billId).filter(Boolean));
  const upcoming = d.bills
    .filter((b) => !paidBills.has(b.id))
    .flatMap((b) => monthlyDates(b.dueDay, today, addDays(today, 6)).map((date) => ({ date, label: b.name, amount: b.amount, billId: b.id, autopay: b.autopay })))
    .concat(debts.filter((x) => x.due > 0).map((x) => ({ date: today, label: x.kind === 'self' ? `Back to ${x.person}` : `Repay ${x.person}`, amount: x.due, billId: 'debt:' + x.id, autopay: false })))
    .sort((a, b) => a.date.localeCompare(b.date));
  const savingsDue = {
    goals: goals.filter((g) => g.monthlyNow > g.contributedThisPeriod).map((g) => ({ goalId: g.id, amount: g.monthlyNow - g.contributedThisPeriod })),
    investments: investments.filter((i) => i.monthly > i.contributedThisPeriod).map((i) => ({ investmentId: i.id, amount: i.monthly - i.contributedThisPeriod })),
  };
  const savingsDueTotal = [...savingsDue.goals, ...savingsDue.investments].reduce((s, x) => s + x.amount, 0);
  const everydayTotal = everyday.reduce((s, a) => s + a.balance, 0);
  const netWorth = everydayTotal + accounts.filter((a) => a.type === 'savings').reduce((s, a) => s + a.balance, 0)
    + investments.reduce((s, i) => s + i.value, 0)
    - debts.filter((x) => x.kind === 'owe').reduce((s, x) => s + x.remaining, 0)
    + debts.filter((x) => x.kind === 'owed').reduce((s, x) => s + x.remaining, 0);
  const needsAttention = {
    savingsDue, savingsDueTotal,
    debtsDue: debts.filter((x) => x.due > 0),
    pending: d.pending.filter((t) => t.date <= today),
    // first month: balances entered at setup already include income due that day
    incomes: dueIncomeConfirmations({ from: period.isFirst ? addDays(period.start, 1) : period.start, to: today, sources: d.incomes, existing: d.txs }),
    basketsNearLimit: baskets.filter((b) => b.budget > 0 && (spent.byBasket[b.id] ?? 0) >= 0.8 * b.budget),
  };
  const challenges = d.challenges.filter((c) => c.endDate >= period.start && c.startDate <= period.end).map((c) => ({ ...c, progress: challengeProgress(c, d.txs) }));
  const reviewDue = d.settings.onboarded === '1' && !period.isFirst && (d.settings.last_review ?? '') < period.start;
  return { today, period, periodDays, daysLeft, plan, spent, safe, allowanceIf, baskets, challenges, reviewDue, accounts, everyday, spendCategories, upcoming, needsAttention, goals, unassigned, savingsAccount, investments, debts, netWorth };
}

/** Unpaid bills over the next ~month, plus debt installments due at the next salary day. */
export function reminderItems(d: Data, today: ISODate) {
  const paid = new Set(d.txs.map((t) => t.billId).filter(Boolean));
  const period = effectivePeriod(today, d.settings);
  const bills = d.bills.filter((b) => b.active !== false).flatMap((b) => monthlyDates(b.dueDay, today, addDays(today, 32))
    .filter((date) => !(paid.has(b.id) && date <= period.end))
    .map((date) => ({ date, label: b.name, amount: b.amount })));
  const next = effectivePeriod(addDays(period.end, 1), d.settings);
  const debts = d.debts.filter((x) => x.lock)
    .map((x) => ({ date: next.start, label: x.kind === 'self' ? `Pay back ${x.person}` : `Repay ${x.person}`, amount: debtState(x, d.debtPayments, next).due }))
    .filter((x) => x.amount > 0);
  return [...bills, ...debts];
}
