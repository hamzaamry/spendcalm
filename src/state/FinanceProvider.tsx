import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, AppState } from 'react-native';
import type { Bill, IncomeSource, Rule } from '../engine/auto';
import { derive, effectivePeriod, reminderItems, type Data } from '../engine/derive';
import { todayISO } from '../engine/period';
import type { Basket, Category, Tx } from '../engine/plan';
import type { ISODate } from '../engine/types';
import { serial } from '../db/lock';
import * as money from '../db/money';
import * as repo from '../db/repo';
import type { Debt } from '../engine/debts';
import type { Goal } from '../engine/goals';
import type { Challenge } from '../engine/insights';
import { autoBackup } from '../system/backup';
import { scheduleReminders } from '../system/notifications';

async function loadData(db: ReturnType<typeof useSQLiteContext>, from: ISODate, to: ISODate): Promise<Data> {
  const [accounts, incomes, baskets, categories, bills, rules, txs, settings, movements, goals, goalMoves, investments, invEntries, debts, debtPayments, carry, challenges, snapshots, pending] = await Promise.all([
    repo.listAccounts(db), repo.listIncomes(db), repo.listBaskets(db), repo.listCategories(db),
    repo.listBills(db), repo.listRules(db), repo.listTx(db, { from, to }), repo.getSettings(db), repo.accountMovements(db),
    repo.listGoals(db), repo.listGoalMoves(db), repo.listInvestments(db), repo.listInvEntries(db), repo.listDebts(db), repo.listDebtPayments(db),
    repo.listCarry(db, from), repo.listChallenges(db), repo.listSnapshots(db), repo.listPending(db),
  ]);
  return { accounts, incomes, baskets, categories, bills, rules, txs, settings, movements, goals, goalMoves, investments, invEntries, debts, debtPayments, carry, challenges, snapshots, pending };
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
      await money.runAuto(db, t);
      const s = await repo.getSettings(db);
      const p = effectivePeriod(t, s);
      const d = await loadData(db, p.start, p.end);
      setToday(t);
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
    const wrap = <A extends any[], R>(fn: (...a: A) => Promise<R>) => async (...a: A): Promise<R> => {
      try {
        const out = await fn(...a);
        await refresh();
        return out;
      } catch (e) {
        Alert.alert("That didn't save", (e as Error).message);
        throw e; // keeps the sheet or screen open
      }
    };
    /** Single-row writes queue too, so they can't join (and roll back with) someone else's transaction. */
    const write = <A extends any[]>(fn: (...a: A) => Promise<unknown>) => wrap((...a: A) => serial(() => fn(...a)));
    return {
      refresh,
      addTx: write((t: Omit<Tx, 'id'>) => repo.saveTx(db, { ...t, id: repo.newId() })),
      updateTx: write((t: Tx) => repo.saveTx(db, t)),
      /** Also removes the goal, debt and investment rows the entry created; the result feeds undoDelete. */
      deleteTx: wrap((id: string) => money.deleteTx(db, id)),
      undoDelete: wrap((gone: money.Deleted) => money.undoDelete(db, gone)),
      confirmTx: write((id: string) => repo.confirmTx(db, id)),
      // skipping a pending auto entry deletes it; last_auto_run stops it from coming back
      skipTx: wrap((id: string) => money.deleteTx(db, id)),
      saveAccount: write((a: repo.Account) => repo.saveAccount(db, a)),
      saveIncome: write((s: IncomeSource) => repo.saveIncome(db, s)),
      saveBasket: write((b: Basket) => repo.saveBasket(db, b)),
      saveCategory: write((c: Category) => repo.saveCategory(db, c)),
      saveBill: write((b: Bill) => repo.saveBill(db, b)),
      saveRule: write((r: Rule) => repo.saveRule(db, r)),
      deleteRule: write((id: string) => repo.deleteRule(db, id)),
      archive: wrap((table: Parameters<typeof repo.archive>[1], id: string) => money.archive(db, table, id)),
      setSetting: write((k: string, v: string) => repo.setSetting(db, k, v)),
      saveGoal: wrap((g: Goal, assign = 0) => money.saveGoal(db, g, assign, todayISO())),
      relabel: wrap((a: Omit<Parameters<typeof money.relabel>[1], 'today'>) => money.relabel(db, { ...a, today: todayISO() })),
      withdraw: wrap((a: Omit<Parameters<typeof money.withdraw>[1], 'today'>) => money.withdraw(db, { ...a, today: todayISO() })),
      confirmSavings: wrap((a: Omit<Parameters<typeof money.confirmSavings>[1], 'today'>) => money.confirmSavings(db, { ...a, today: todayISO() })),
      borrowFromGoal: wrap((a: Omit<Parameters<typeof money.borrowFromGoal>[1], 'today'>) => money.borrowFromGoal(db, { ...a, today: todayISO() })),
      addDebt: wrap((d: Debt) => money.addDebt(db, d)),
      repayDebt: wrap((a: Parameters<typeof money.repayDebt>[1]) => money.repayDebt(db, a)),
      saveInvestment: write((i: repo.Investment) => repo.saveInvestment(db, i)),
      investmentEntry: wrap((a: Omit<Parameters<typeof money.investmentEntry>[1], 'today'> & { today?: string }) => money.investmentEntry(db, { today: todayISO(), ...a })),
      autoBackup: (force = false) => autoBackup(db, force),
      saveChallenge: write((c: Challenge) => repo.saveChallenge(db, c)),
      closeReview: wrap((a: Parameters<typeof money.closeReview>[1]) => money.closeReview(db, a)),
      restoreAll: wrap((tables: Parameters<typeof money.restoreAll>[1]) => money.restoreAll(db, tables)),
      /** Derived numbers for any period (Insights, Month review). Balances stay live. */
      viewPeriod: async (date: ISODate) => {
        const s = await repo.getSettings(db);
        const p = effectivePeriod(date, s);
        const t = todayISO();
        const data = await loadData(db, p.start, p.end);
        return { ...derive(data, p.end < t ? p.end : t, p.end < t ? p.end : undefined), txs: data.txs };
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
