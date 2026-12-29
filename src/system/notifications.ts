import * as Notifications from 'expo-notifications';
import { addDays, todayISO } from '../engine/period';
import { formatTND } from '../engine/money';
import type { ISODate, Millimes } from '../engine/types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function askPermission() {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

const at = (d: ISODate, h: number) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day, h, 0, 0);
};

type Plan = {
  daily: boolean;
  bills: boolean;
  hide: boolean;
  upcoming: { date: ISODate; label: string; amount: Millimes; save?: boolean }[];
};
// same inputs as last time → alarms already set; also stops two overlapping calls from scheduling duplicates
let lastKey = '';
let chain: Promise<unknown> = Promise.resolve();
/** Replace all reminders: every evening at 21:00, and each monthly automatic payment the day before at 09:00 (next 30 days). */
export async function scheduleReminders(a: Plan) {
  const granted = (await Notifications.getPermissionsAsync()).granted;
  const key = JSON.stringify([a, granted, todayISO()]);
  if (key === lastKey) return;
  lastKey = key;
  const run = chain.then(() => scheduleNow(a, granted)); // never two at once: the second would leave the first's alarms behind
  chain = run.catch(() => {});
  try {
    await run;
  } catch (e) {
    lastKey = '';
    throw e;
  }
}
async function scheduleNow(a: Plan, granted: boolean) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!granted) return;
  if (a.daily)
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Did you pay for anything today?',
        body: "Ten seconds now keeps tomorrow's number right.",
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 21, minute: 0 },
    });
  if (a.bills)
    for (const u of a.upcoming) {
      const when = at(addDays(u.date, -1), 9);
      if (when <= new Date()) continue;
      await Notifications.scheduleNotificationAsync({
        content: {
          title: u.save ? `${u.label.slice(3)} gets its money tomorrow` : `${u.label} is paid tomorrow`,
          body: a.hide ? `Automatic ${u.save ? 'saving' : 'payment'}` : `${formatTND(u.amount)}TND`,
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when },
      });
    }
}
