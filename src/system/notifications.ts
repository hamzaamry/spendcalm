import * as Notifications from 'expo-notifications';
import { addDays, todayISO } from '../engine/period';
import { formatTND } from '../engine/money';
import type { ISODate, Millimes } from '../engine/types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function askPermission() {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

const at = (d: ISODate, h: number) => { const [y, m, day] = d.split('-').map(Number); return new Date(y, m - 1, day, h, 0, 0); };

// same inputs as last time → alarms already set; also stops two overlapping calls from scheduling duplicates
let lastKey = '';
/** Replace all reminders: daily 21:00 "Anything to log?", and each bill/debt 2 days before at 09:00 (next 30 days). */
export async function scheduleReminders(a: { daily: boolean; bills: boolean; upcoming: { date: ISODate; label: string; amount: Millimes }[] }) {
  const granted = (await Notifications.getPermissionsAsync()).granted;
  const key = JSON.stringify([a, granted, todayISO()]);
  if (key === lastKey) return;
  lastKey = key;
  try {
    await scheduleNow(a, granted);
  } catch (e) { lastKey = ''; throw e; }
}
async function scheduleNow(a: Parameters<typeof scheduleReminders>[0], granted: boolean) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if ((!a.daily && !a.bills) || !granted) return;
  if (a.daily) await Notifications.scheduleNotificationAsync({
    content: { title: 'Anything to log?', body: 'Ten seconds now keeps tomorrow\'s number right.' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 21, minute: 0 },
  });
  if (a.bills) {
    const now = new Date(), limit = addDays(todayISO(), 30);
    for (const u of a.upcoming) {
      const when = at(addDays(u.date, -2), 9);
      if (when <= now || u.date > limit) continue;
      await Notifications.scheduleNotificationAsync({
        content: { title: `${u.label} in 2 days`, body: u.amount ? `${formatTND(u.amount)} TND` : 'Due on salary day' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when },
      });
    }
  }
}
