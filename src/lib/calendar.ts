/*
 * Pure calendar helpers: month grid, which events fall on a day, when
 * reminders fire, and .ics export. No DOM / Dexie so it is unit-testable.
 */
import { REMINDER_META, type CalCategory, type CalEvent, type ReminderId } from '../db/types';
import { addDays, combine, dateKey, HOUR, MINUTE } from './time';

export const CAL_COLORS = [
  '#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6',
  '#0ea5e9', '#6366f1', '#a855f7', '#ec4899', '#64748b',
];
export const UNCATEGORISED_COLOR = '#94a3b8';

/** The calendar shows this many weeks, starting on the Monday of the anchor day's week. */
export const GRID_WEEKS = 5;
export const GRID_DAYS = GRID_WEEKS * 7;

/** Date keys of the grid starting at `start` (a Monday). */
export function rangeGrid(start: string): string[] {
  return Array.from({ length: GRID_DAYS }, (_, i) => addDays(start, i));
}

/** "2026年12月", "2026年11–12月" or "2026年12月 – 2027年1月" for the grid's span. */
export function rangeTitle(start: string): string {
  const end = addDays(start, GRID_DAYS - 1);
  const [y1, m1] = start.split('-').map(Number);
  const [y2, m2] = end.split('-').map(Number);
  if (y1 === y2 && m1 === m2) return `${y1}年${m1}月`;
  if (y1 === y2) return `${y1}年${m1}–${m2}月`;
  return `${y1}年${m1}月 – ${y2}年${m2}月`;
}

export function eventCovers(ev: CalEvent, day: string): boolean {
  return ev.date <= day && day <= ev.endDate;
}

/** Events on a day: all-day first, then by start time, then title. */
export function eventsOnDay(events: CalEvent[], day: string): CalEvent[] {
  return events
    .filter((e) => eventCovers(e, day))
    .sort((a, b) => {
      if (!a.time !== !b.time) return a.time ? 1 : -1;
      return (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title);
    });
}

export function eventStart(ev: CalEvent): number {
  return combine(ev.date, ev.time ?? '00:00');
}

/** End timestamp; all-day events end at the start of the day after endDate. */
export function eventEnd(ev: CalEvent): number {
  if (!ev.time) return combine(addDays(ev.endDate, 1), '00:00');
  return combine(ev.endDate, ev.endTime ?? ev.time);
}

export function timeRange(ev: CalEvent, day?: string): string {
  if (!ev.time) return '全天';
  const multi = ev.date !== ev.endDate;
  if (multi && day && day !== ev.date) return day === ev.endDate && ev.endTime ? `～${ev.endTime}` : '全天';
  return ev.endTime && ev.endTime !== ev.time && !multi ? `${ev.time}–${ev.endTime}` : ev.time;
}

/* ──────────────── reminders ──────────────── */

/** Identifies one reminder of one event; editing the date/time re-arms it. */
export function reminderKey(ev: CalEvent, r: ReminderId): string {
  return `${ev.id}|${r}|${ev.date}T${ev.time ?? ''}`;
}

export interface Trigger {
  key: string;
  event: CalEvent;
  reminder: ReminderId;
  at: number;
}

/** Time-based reminders (準時 / 1h / 3h / 5h before); only for timed events. */
export function timedTriggers(events: CalEvent[]): Trigger[] {
  const out: Trigger[] = [];
  for (const ev of events) {
    if (!ev.time) continue;
    const start = eventStart(ev);
    for (const r of ev.reminders) {
      const h = REMINDER_META[r].hours;
      if (h === undefined) continue;
      out.push({ key: reminderKey(ev, r), event: ev, reminder: r, at: start - h * HOUR });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Grace period for 準時 reminders after the event started (app opened late). */
export const AT_GRACE = 30 * MINUTE;

/**
 * Timed reminders that should fire now: their moment has passed, the event
 * hasn't started yet (or just started, for 準時), and they haven't fired before.
 */
export function dueTriggers(events: CalEvent[], now: number, fired: Set<string>): Trigger[] {
  return timedTriggers(events).filter((t) => {
    if (t.at > now || fired.has(t.key)) return false;
    const start = eventStart(t.event);
    return t.reminder === 'at' ? now < start + AT_GRACE : now < start;
  });
}

/** Hour boundary used to decide which day a sleep belongs to (matches the HP sleep day). */
const SLEEP_SHIFT = 6 * HOUR;

/** The day whose events a sleep logged at `ts` should remind about ("tomorrow" for a night sleep). */
export function sleepTargetDay(ts: number): string {
  return dateKey(ts + SLEEP_SHIFT);
}

/** Events to show when logging 睡覺 / 起床 at `ts`. */
export function logTriggers(events: CalEvent[], kind: 'sleep' | 'wake', ts: number, fired: Set<string>): Trigger[] {
  const reminder: ReminderId = kind === 'sleep' ? 'sleep_before' : 'wake_day';
  const day = kind === 'sleep' ? sleepTargetDay(ts) : dateKey(ts);
  return eventsOnDay(events, day)
    .filter((ev) => ev.date === day && ev.reminders.includes(reminder) && eventEnd(ev) > ts)
    .map((ev) => ({ key: reminderKey(ev, reminder), event: ev, reminder, at: ts }))
    .filter((t) => !fired.has(t.key));
}

/** "還有 1 小時 20 分" style text until the event starts. */
export function untilText(ev: CalEvent, now: number): string {
  const ms = eventStart(ev) - now;
  if (ms <= 0) return '已開始';
  const total = Math.round(ms / MINUTE);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `還有${h ? ` ${h} 小時` : ''}${m ? ` ${m} 分` : ''}`;
}

/** All tags in use, most-used first. */
export function allTags(events: CalEvent[]): string[] {
  const n = new Map<string, number>();
  for (const e of events) for (const t of e.tags) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
}

/* ──────────────── .ics export ──────────────── */

const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const icsDate = (key: string) => key.replaceAll('-', '');
const icsDateTime = (key: string, time: string) => `${icsDate(key)}T${time.replace(':', '')}00`;

/**
 * A one-event .ics file (floating local time) with an alarm for each
 * time-based reminder, so the phone's own calendar can notify reliably.
 */
export function toIcs(ev: CalEvent, category: CalCategory | undefined, now: number): string {
  const stamp = new Date(now).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Life Tracker//ZH-TW', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT'];
  lines.push(`UID:${ev.id}@life-tracker`, `DTSTAMP:${stamp}`);
  if (ev.time) {
    lines.push(`DTSTART:${icsDateTime(ev.date, ev.time)}`);
    const endTime = ev.endTime ?? ev.time;
    const sameMoment = ev.endDate === ev.date && endTime <= ev.time;
    lines.push(`DTEND:${sameMoment ? icsDateTime(ev.date, ev.time) : icsDateTime(ev.endDate, endTime)}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${icsDate(ev.date)}`, `DTEND;VALUE=DATE:${icsDate(addDays(ev.endDate, 1))}`);
  }
  lines.push(`SUMMARY:${icsEscape(ev.title)}`);
  if (ev.location) lines.push(`LOCATION:${icsEscape(ev.location)}`);
  const desc = [ev.note, ev.tags.length ? ev.tags.map((t) => `#${t}`).join(' ') : ''].filter(Boolean).join('\n');
  if (desc) lines.push(`DESCRIPTION:${icsEscape(desc)}`);
  if (category) lines.push(`CATEGORIES:${icsEscape(category.name)}`);
  if (ev.time) {
    for (const r of ev.reminders) {
      const h = REMINDER_META[r].hours;
      if (h === undefined) continue;
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(ev.title)}`, `TRIGGER:${h ? `-PT${h}H` : 'PT0S'}`, 'END:VALARM');
    }
  }
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
