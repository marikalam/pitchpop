import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

// Apple's free week of PitchPop Family: a reminder two days before it
// ends, so the first charge is never a surprise. A notification on this
// phone at 6 pm two days before (asked for right after starting the free
// week). Nothing leaves the device.
const ID = 301;
const KEY = 'pitchpop-trial-reminder-v1';
const DAY = 86400000;

export const weekdayName = (iso) => new Date(iso).toLocaleDateString('en-US', { weekday: 'long' });

// When the free week ends, if it's on and set to carry on into the plan.
export function freeWeekEnds(plan) {
  return plan?.active && plan.trial && plan.willRenew && !plan.lifetime && plan.expires && new Date(plan.expires) > new Date() ? plan.expires : null;
}

// Days left in the free week (1 on its last day), or 0.
export function freeWeekDaysLeft(plan) {
  const ends = freeWeekEnds(plan);
  return ends ? Math.ceil((new Date(ends) - Date.now()) / DAY) : 0;
}

// Sets the reminder; `ask`: may ask for permission to send notifications.
export async function remindBeforeTrialEnds(endsIso, ask = false) {
  if (!Capacitor.isNativePlatform() || !endsIso) return false;
  try {
    if (localStorage.getItem(KEY) === endsIso) return true;
    const at = new Date(new Date(endsIso).getTime() - 2 * DAY);
    at.setHours(18, 0, 0, 0);
    if (at.getTime() < Date.now() + 10 * 60000) return false;
    let perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted' && ask) perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return false;
    await LocalNotifications.cancel({ notifications: [{ id: ID }] });
    await LocalNotifications.schedule({
      notifications: [
        {
          id: ID,
          title: 'PitchPop Family',
          body: `Your free week ends on ${weekdayName(endsIso)}, and then your plan starts. Tap to see how your kids did this week. You can cancel any time in Settings.`,
          schedule: { at, allowWhileIdle: true },
        },
      ],
    });
    localStorage.setItem(KEY, endsIso);
    return true;
  } catch {
    return false;
  }
}

export async function cancelTrialReminder() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    if (!localStorage.getItem(KEY)) return;
    localStorage.removeItem(KEY);
    await LocalNotifications.cancel({ notifications: [{ id: ID }] });
  } catch {
    /* nothing set */
  }
}
