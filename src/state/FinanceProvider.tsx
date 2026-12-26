import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { dueAutoEntries, dueBillPayments, dueIncomeConfirmations, monthlyDates, type Bill, type IncomeSource, type Rule } from '../engine/auto';
import { addDays, daysBetween, daysLeft as daysLeftFn, periodFor, todayISO } from '../engine/period';
import { basketOverspend, billsDueBetween, buildPlan, regularIncomeTotal, safeToSpend, spentByBucket, type Basket, type Category, type Tx } from '../engine/plan';
import type { ISODate, Millimes } from '../engine/types';
import { serial } from '../db/lock';
import * as money from '../db/money';
import * as repo from '../db/repo';
import { debtRemaining, installmentDue, type Debt } from '../engine/debts';
import { finishDate, goalStatus, notAssigned, type Goal } from '../engine/goals';
import { challengeProgress, type Challenge } from '../engine/insights';
import { autoBackup } from '../system/backup';
import { scheduleReminders } from '../system/notifications';

type Data = {
  accounts: repo.Account[]; incomes: IncomeSource[]; baskets: Basket[]; categories: Category[];
  bills: Bill[]; rules: Rule[]; txs: Tx[]; settings: Record<string, string>; movements: Record<string, Millimes>;
  goals: Goal[]; goalMoves: repo.GoalMove[]; investments: repo.Investment[]; invEntries: repo.InvEntry[]; debts: Debt[]; debtPayments: repo.DebtPayment[];
  carry: repo.Carry[]; challenges: Challenge[]; snapshots: repo.Snapshot[];
};

async function loadData(db: ReturnType<typeof useSQLiteContext>, from: ISODate, to: ISODate): Promise<Data> {
  const [accounts, incomes, baskets, categories, bills, rules, txs, settings, movements, goals, goalMoves, investments, invEntries, debts, debtPayments, carry, challenges, snapshots] = await Promise.all([
    repo.listAccounts(db), repo.listIncomes(db), repo.listBaskets(db), repo.listCategories(db),
    repo.listBills(db), repo.listRules(db), repo.listTx(db, { from, to }), repo.getSettings(db), repo.accountMovements(db),
    repo.listGoals(db), repo.listGoalMoves(db), repo.listInvestments(db), repo.listInvEntries(db), repo.listDebts(db), repo.listDebtPayments(db),
    repo.listCarry(db, from), repo.listChallenges(db), repo.listSnapshots(db),
  ]);
  return { accounts, incomes, baskets, categories, bills, rules, txs, settings, movements, goals, goalMoves, investments, invEntries, debts, debtPayments, carry, challenges, snapshots };
}

/** The current period, shortened to start at onboarding during the first month. */
function effectivePeriod(today: ISODate, s: Record<string, string>) {
  const p = periodFor(today, Number(s.salary_day) || 25);
  const first = s.first_period_start;
  const isFirst = !!first && first >= p.start && first <= p.end;
  return { ...p, start: isFirst ? first : p.start, isFirst };
}

/** Insert auto entries and auto-paid bills for days not processed yet. Idempotent. */
const runAuto = (db: ReturnType<typeof useSQLiteContext>, today: ISODate) => serial(() => runAutoNow(db, today));
async function runAutoNow(db: ReturnType<typeof useSQLiteContext>, today: ISODate) {
  const s = await repo.getSettings(db);
  if (s.onboarded !== '1') return;
  const period = effectivePeriod(today, s);
  const next = s.last_auto_run ? addDays(s.last_auto_run, 1) : period.start;
  const from = next > period.start ? next : period.start;
  if (from <= today) {
    const [rules, bills, existing] = await Promise.all([repo.listRules(db), repo.listBills(db), repo.listTx(db, { from: period.start, to: period.end })]);
    const fresh = [
      ...dueAutoEntries({ from, to: today, rules, officeDays: JSON.parse(s.office_days || '[]'), existing }),
      ...dueBillPayments({ from, to: today, bills, existing, billsCategoryId: 'bills' }),
    ];
    await db.withTransactionAsync(async () => {
      for (const t of fresh) await repo.saveTx(db, { ...t, id: repo.newId() });
    });
  }
  if (s.last_auto_run !== today) await repo.setSetting(db, 'last_auto_run', today);
}

function derive(d: Data, today: ISODate) {
  const period = effectivePeriod(today, d.settings);
  const periodDays = daysBetween(period.start, period.end) + 1;
  const daysLeft = daysLeftFn(today, period);
  const inPeriod = (d: ISODate) => d >= period.start && d <= period.end;
  const accounts = d.accounts.map((a) => ({ ...a, balance: a.openingBalance + (d.movements[a.id] ?? 0) }));
  const savingsAccount = accounts.find((a) => a.type === 'savings');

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

  const debts = d.debts.map((x) => {
    const pays = d.debtPayments.filter((p) => p.debtId === x.id);
    const paidTotal = pays.reduce((s, p) => s + p.amount, 0);
    const paidThisPeriod = pays.filter((p) => inPeriod(p.date)).reduce((s, p) => s + p.amount, 0);
    const due = installmentDue({ debt: x, paidTotal, paidThisPeriod, period });
    // locked installments stay reserved for the whole period, paid or not
    const reserved = x.lock ? installmentDue({ debt: x, paidTotal: paidTotal - paidThisPeriod, paidThisPeriod: 0, period }) : 0;
    return { ...x, paidTotal, paidThisPeriod, remaining: debtRemaining(x, paidTotal), due, reserved, payments: pays };
  }).filter((x) => x.remaining > 0 || x.paidThisPeriod > 0);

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
  const everydayTotal = accounts.filter((a) => a.type === 'everyday').reduce((s, a) => s + a.balance, 0);
  const netWorth = everydayTotal + accounts.filter((a) => a.type === 'savings').reduce((s, a) => s + a.balance, 0)
    + investments.reduce((s, i) => s + i.value, 0)
    - debts.filter((x) => x.kind === 'owe').reduce((s, x) => s + x.remaining, 0)
    + debts.filter((x) => x.kind === 'owed').reduce((s, x) => s + x.remaining, 0);
  const needsAttention = {
    savingsDue, savingsDueTotal,
    debtsDue: debts.filter((x) => x.due > 0),
    pending: d.txs.filter((t) => t.status === 'pending' && t.date <= today),
    // first month: balances entered at setup already include income due that day
    incomes: dueIncomeConfirmations({ from: period.isFirst ? addDays(period.start, 1) : period.start, to: today, sources: d.incomes, existing: d.txs }),
    basketsNearLimit: baskets.filter((b) => b.budget > 0 && (spent.byBasket[b.id] ?? 0) >= 0.8 * b.budget),
  };
  const challenges = d.challenges.filter((c) => c.endDate >= period.start && c.startDate <= period.end).map((c) => ({ ...c, progress: challengeProgress(c, d.txs) }));
  const reviewDue = d.settings.onboarded === '1' && !period.isFirst && (d.settings.last_review ?? '') < period.start;
  return { today, period, periodDays, daysLeft, plan, spent, safe, allowanceIf, baskets, challenges, reviewDue, accounts, upcoming, needsAttention, goals, unassigned, savingsAccount, investments, debts, netWorth };
}

/** Unpaid bills over the next ~month, plus debt installments due at the next salary day. */
function reminderItems(d: Data, today: ISODate) {
  const paid = new Set(d.txs.map((t) => t.billId).filter(Boolean));
  const bills = d.bills.filter((b) => b.active !== false).flatMap((b) => monthlyDates(b.dueDay, today, addDays(today, 32))
    .filter((date) => !(paid.has(b.id) && date <= effectivePeriod(today, d.settings).end))
    .map((date) => ({ date, label: b.name, amount: b.amount })));
  const next = addDays(effectivePeriod(today, d.settings).end, 1);
  const debts = d.debts.filter((x) => x.lock).map((x) => ({ date: next, label: x.kind === 'self' ? `Pay back ${x.person}` : `Repay ${x.person}`, amount: 0 }));
  return [...bills, ...debts];
}

function useFinanceState() {
  const db = useSQLiteContext();
  const [data, setData] = useState<Data | null>(null);
  const [today, setToday] = useState(todayISO());

  const [error, setError] = useState<string | null>(null);
  // one refresh at a time: overlapping loads (foreground + a write) could land out of order and show stale data
  const queue = useRef<Promise<void>>(Promise.resolve());
  const refresh = useCallback(() => (queue.current = queue.current.then(load)), [db]);
  const load = async () => {
    try {
      const t = todayISO();
      await runAuto(db, t);
      const s = await repo.getSettings(db);
      const p = effectivePeriod(t, s);
      setToday(t);
      const d = await loadData(db, p.start, p.end);
      setData(d);
      setError(null);
      // side jobs: never block or break loading
      autoBackup(db).catch((e) => console.warn('[backup]', e));
      scheduleReminders({ daily: s.remind_daily === '1', bills: s.remind_bills === '1', upcoming: reminderItems(d, t) }).catch((e) => console.warn('[reminders]', e));
    } catch (e) {
      console.error('[finance] load failed', e);
      setError(String((e as Error)?.message ?? e));
    }
  };

  useEffect(() => {
    refresh();
    let prev = AppState.currentState;
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active' && prev !== 'active') refresh(); prev = st; });
    return () => sub.remove();
  }, [refresh]);

  // app left open past midnight: roll over to the new day
  useEffect(() => {
    const id = setInterval(() => { if (todayISO() !== today) refresh(); }, 60_000);
    return () => clearInterval(id);
  }, [today, refresh]);

  const actions = useMemo(() => {
    const wrap = <A extends any[]>(fn: (...a: A) => Promise<unknown>) => async (...a: A) => { await fn(...a); await refresh(); };
    return {
      refresh,
      addTx: wrap((t: Omit<Tx, 'id'>) => repo.saveTx(db, { ...t, id: repo.newId() })),
      updateTx: wrap((t: Tx) => repo.saveTx(db, t)),
      deleteTx: wrap((id: string) => repo.deleteTx(db, id)),
      confirmTx: wrap((id: string) => repo.confirmTx(db, id)),
      // skipping a pending auto entry deletes it; last_auto_run stops it from coming back
      skipTx: wrap((id: string) => repo.deleteTx(db, id)),
      confirmIncome: wrap((x: { sourceId: string; date: ISODate; amount: Millimes; accountId: string }) =>
        repo.saveTx(db, { id: repo.newId(), date: x.date, amount: x.amount, type: 'income', accountId: x.accountId, categoryId: 'income', status: 'confirmed', source: 'regular_income', incomeId: x.sourceId })),
      saveAccount: wrap((a: repo.Account) => repo.saveAccount(db, a)),
      saveIncome: wrap((s: IncomeSource) => repo.saveIncome(db, s)),
      saveBasket: wrap((b: Basket) => repo.saveBasket(db, b)),
      saveCategory: wrap((c: Category) => repo.saveCategory(db, c)),
      saveBill: wrap((b: Bill) => repo.saveBill(db, b)),
      saveRule: wrap((r: Rule) => repo.saveRule(db, r)),
      deleteRule: wrap((id: string) => repo.deleteRule(db, id)),
      archive: wrap((table: Parameters<typeof repo.archive>[1], id: string) => repo.archive(db, table, id)),
      setSetting: wrap((k: string, v: string) => repo.setSetting(db, k, v)),
      saveGoal: wrap((g: Goal, assign = 0) => money.saveGoal(db, g, assign, todayISO())),
      relabel: wrap((a: Omit<Parameters<typeof money.relabel>[1], 'today'>) => money.relabel(db, { ...a, today: todayISO() })),
      withdraw: wrap((a: Omit<Parameters<typeof money.withdraw>[1], 'today'>) => money.withdraw(db, { ...a, today: todayISO() })),
      confirmSavings: wrap((a: Omit<Parameters<typeof money.confirmSavings>[1], 'today'>) => money.confirmSavings(db, { ...a, today: todayISO() })),
      borrowFromGoal: wrap((a: Omit<Parameters<typeof money.borrowFromGoal>[1], 'today'>) => money.borrowFromGoal(db, { ...a, today: todayISO() })),
      addDebt: wrap((d: Debt) => money.addDebt(db, d)),
      repayDebt: wrap((a: Parameters<typeof money.repayDebt>[1]) => money.repayDebt(db, a)),
      saveInvestment: wrap((i: repo.Investment) => repo.saveInvestment(db, i)),
      investmentEntry: wrap((a: Omit<Parameters<typeof money.investmentEntry>[1], 'today'> & { today?: string }) => money.investmentEntry(db, { today: todayISO(), ...a })),
      autoBackup: (force = false) => autoBackup(db, force),
      saveChallenge: wrap((c: Challenge) => repo.saveChallenge(db, c)),
      closeReview: wrap((a: Parameters<typeof money.closeReview>[1]) => money.closeReview(db, a)),
      restoreAll: wrap((tables: Parameters<typeof money.restoreAll>[1]) => money.restoreAll(db, tables)),
      /** Derived numbers for any period (Insights, Month review). Balances stay live. */
      viewPeriod: async (date: ISODate) => {
        const s = await repo.getSettings(db);
        const p = effectivePeriod(date, s);
        const t = todayISO();
        const data = await loadData(db, p.start, p.end);
        return { ...derive(data, p.end < t ? p.end : t), txs: data.txs };
      },
      placeExtraIncome: wrap((a: Parameters<typeof money.placeExtraIncome>[1]) => money.placeExtraIncome(db, a)),
    };
  }, [db, refresh]);

  const derived = useMemo(() => (data ? derive(data, today) : null), [data, today]);
  return { ready: !!derived, error, data, actions, ...(derived ?? ({} as Partial<ReturnType<typeof derive>>)) };
}

type Finance = ReturnType<typeof useFinanceState>;
const Ctx = createContext<Finance | null>(null);

export function FinanceProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useFinanceState()}>{children}</Ctx.Provider>;
}

/** Only call below a `ready` gate; derived fields are non-null there. */
export function useFinance() {
  const f = useContext(Ctx);
  if (!f) throw new Error('useFinance outside FinanceProvider');
  return f as Finance & ReturnType<typeof derive> & { data: Data };
}
