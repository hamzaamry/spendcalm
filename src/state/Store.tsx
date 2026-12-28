import { useSQLiteContext } from 'expo-sqlite';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { serial } from '../db/lock';
import * as store from '../db/store';
import { Money, Say } from '../engine/core';
import { formatTND } from '../engine/money';
import { todayISO } from '../engine/period';
import { autoBackup } from '../system/backup';
import { keepDetailsOf } from '../system/details';
import { scheduleReminders } from '../system/notifications';

export const tnd = (x: number) => `${formatTND(x)}TND`;
export type Toast = { text: string; undo?: string; n: number };
type Settings = Record<string, string>;

function useStoreState() {
  const db = useSQLiteContext();
  const [m, setM] = useState<Money | null>(null);
  const [settings, setSettings] = useState<Settings>({});
  const [error, setError] = useState('');
  const [toast, setToast] = useState<Toast | null>(null);
  const cur = useRef<Money | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const count = useRef(0);

  const say = useCallback((text: string, undo?: string) => setToast({ text, undo, n: ++count.current }), []);
  const hush = useCallback(() => setToast(null), []);
  /** One thing at a time, so two quick taps can't both start from the same numbers. */
  const line = useCallback(<R,>(fn: () => Promise<R>): Promise<R> => {
    const p = queue.current.then(fn, fn);
    queue.current = p.catch(() => {});
    return p;
  }, []);
  const show = useCallback((n: Money) => {
    const was = cur.current;
    const ids = n.s.cards.map((c) => c.id);
    cur.current = n;
    setM(n);
    if (was?.s.cards.some((c) => !ids.includes(c.id)))
      keepDetailsOf(ids).catch((e) => console.warn('[card numbers]', e));
  }, []);
  // side jobs: they never block or break the app
  const after = useCallback(async () => {
    const s = await store.getSettings(db);
    const n = cur.current;
    setSettings((old) => (JSON.stringify(old) === JSON.stringify(s) ? old : s)); // the same object draws nothing again
    if (!n || s.onboarded !== '1') return;
    autoBackup(db)
      .catch((e) => {
        console.warn('[backup]', e);
        return true;
      })
      .then(async (news) => {
        if (news) setSettings(await store.getSettings(db));
      })
      .catch((e) => console.warn('[backup]', e));
    scheduleReminders({
      daily: s.remind_daily === '1',
      bills: s.remind_bills === '1',
      hide: n.s.hide,
      upcoming: n.upcoming(),
    }).catch((e) => console.warn('[reminders]', e));
  }, [db]);

  /** Loads the first time; later it only brings the app to today. */
  const refresh = useCallback(
    () =>
      line(async () => {
        try {
          const today = todayISO();
          const was = cur.current;
          const old = was ?? new Money(await store.load(db, today));
          if (!was || old.s.date !== today) {
            const n = old.copy();
            const had = n.s.seq;
            n.roll(today);
            await store.save(db, old.s, n.s);
            const auto = n.s.tx.filter((t) => t.n > had && t.auto);
            const some = auto.some((t) => t.k === 'in') ? 'payments and top-ups' : 'payments';
            if (auto.length)
              say(
                auto.length > 2
                  ? `${auto.length} automatic ${some} were made.`
                  : auto.map((t) => `${t.w} ${t.k === 'in' ? 'arrived' : 'paid'}: ${tnd(t.a)}.`).join(' '),
              );
            // settings first: the lock and the setup screen depend on them
            if (!was) setSettings(await store.getSettings(db));
            show(n);
          }
          await after();
          setError('');
        } catch (e) {
          console.error('[store]', e);
          setError(String((e as Error)?.message ?? e));
        }
      }),
    [db, line, show, after, say],
  );

  useEffect(() => {
    refresh();
    let prev = AppState.currentState;
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active' && prev !== 'active') refresh();
      prev = st;
    });
    // left open past midnight: move to the new day
    const id = setInterval(() => {
      if (cur.current && cur.current.s.date !== todayISO()) refresh();
    }, 30_000);
    return () => {
      sub.remove();
      clearInterval(id);
    };
  }, [refresh]);

  /** Runs an action on a copy, saves it, then shows it. False when it was refused or couldn't be saved: nothing changed. */
  const act = useCallback(
    (fn: (n: Money) => string, o: { undo?: boolean } = {}) =>
      line(async () => {
        const old = cur.current;
        if (!old) return false;
        try {
          const n = old.copy();
          n.roll(todayISO());
          const free = n.free();
          const msg = fn(n);
          const now = n.free();
          await store.save(db, old.s, n.s);
          show(n);
          if (msg)
            say(
              msg + (free !== now ? ` Free: ${tnd(free)} → ${tnd(now)}` : ''),
              o.undo ? n.s.tx.reduce((a, t) => (t.n > a.n ? t : a)).id : undefined,
            );
          after();
          return true;
        } catch (e) {
          if (!(e instanceof Say)) console.error('[store]', e);
          say(e instanceof Say ? e.message : `That didn't save. ${(e as Error)?.message ?? e}`);
          return false;
        }
      }),
    [db, line, show, say, after],
  );

  const setSetting = useCallback(
    async (key: string, value: string) => {
      await serial(() => store.setSetting(db, key, value));
      await after();
    },
    [db, after],
  );
  const restore = useCallback(
    (tables: Parameters<typeof store.restoreAll>[1]) =>
      line(async () => {
        const n = new Money(await store.restoreAll(db, tables, todayISO()));
        const had = n.copy();
        n.roll(todayISO());
        await store.save(db, had.s, n.s);
        setSettings(await store.getSettings(db));
        show(n);
        await after();
      }),
    [db, line, show, after],
  );

  return useMemo(
    () => ({ m, settings, error, toast, act, say, hush, setSetting, restore, refresh }),
    [m, settings, error, toast, act, say, hush, setSetting, restore, refresh],
  );
}
type Store = ReturnType<typeof useStoreState>;
const Ctx = createContext<Store | null>(null);
export const StoreProvider = ({ children }: { children: ReactNode }) => (
  <Ctx.Provider value={useStoreState()}>{children}</Ctx.Provider>
);
export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
/** Only below the loading gate, where the money is always there. */
export const useMoney = () => useStore().m!;
