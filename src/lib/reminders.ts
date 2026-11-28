/*
 * Device-local reminder state and system notifications.
 * Which reminders already fired is kept in localStorage (not the DB / backups):
 * it only prevents the same reminder showing twice on this device.
 */
import { DAY } from './time';

const FIRED_KEY = 'lt-fired-reminders';
const KEEP = 60 * DAY;

function readFired(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(FIRED_KEY) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

export function firedSet(): Set<string> {
  return new Set(Object.keys(readFired()));
}

export function markFired(keys: string[], now = Date.now()) {
  if (!keys.length) return;
  const cur = readFired();
  for (const k of keys) cur[k] = now;
  for (const [k, t] of Object.entries(cur)) if (now - t > KEEP) delete cur[k];
  try {
    localStorage.setItem(FIRED_KEY, JSON.stringify(cur));
  } catch {
    /* storage full: worst case a reminder shows again */
  }
}

export type NotifyPermission = NotificationPermission | 'unsupported';

export function notifyPermission(): NotifyPermission {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

export async function requestNotify(): Promise<NotifyPermission> {
  if (typeof Notification === 'undefined') return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/** Show a system notification (via the service worker when available, required on Android). */
export async function showNotification(title: string, body: string, date: string, tag: string) {
  if (notifyPermission() !== 'granted') return false;
  const options: NotificationOptions = { body, tag, icon: './pwa-192.png', badge: './pwa-192.png', data: { date } };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, options);
      return true;
    }
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}
