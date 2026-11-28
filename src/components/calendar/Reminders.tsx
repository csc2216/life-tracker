import { useEffect, useRef } from 'react';
import type { CalCategory, CalEvent } from '../../db/types';
import { dueTriggers, timeRange, untilText, type Trigger } from '../../lib/calendar';
import { firedSet, markFired, showNotification } from '../../lib/reminders';
import { dayLabel } from '../../lib/time';
import Sheet from '../Sheet';
import EventRow from './EventRow';

export interface ReminderPopup {
  title: string;
  triggers: Trigger[];
}

const CHECK_EVERY = 30_000;

/**
 * Fires time-based reminders (準時 / 1h / 3h / 5h) while the app is running,
 * and catches up on ones missed while it was closed (if the event hasn't started).
 */
export function useTimedReminders(events: CalEvent[] | undefined, onFire: (triggers: Trigger[]) => void) {
  const fire = useRef(onFire);
  fire.current = onFire;

  useEffect(() => {
    if (!events) return;
    const check = () => {
      const now = Date.now();
      const due = dueTriggers(events, now, firedSet());
      if (!due.length) return;
      markFired(due.map((t) => t.key), now);
      if (document.visibilityState !== 'visible') {
        for (const t of due) {
          void showNotification(
            `${t.event.title} · ${timeRange(t.event)}`,
            `${untilText(t.event, now)}${t.event.location ? ` · ${t.event.location}` : ''}`,
            t.event.date,
            t.key,
          );
        }
      }
      fire.current(due);
    };
    check();
    const id = setInterval(check, CHECK_EVERY);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, [events]);
}

function extraFor(t: Trigger, now: number) {
  if (t.reminder === 'sleep_before' || t.reminder === 'wake_day') return dayLabel(t.event.date, now);
  return untilText(t.event, now);
}

export function ReminderSheet({
  popup,
  categories,
  onClose,
  onOpenCalendar,
}: {
  popup: ReminderPopup | null;
  categories: Map<string, CalCategory>;
  onClose: () => void;
  onOpenCalendar: (date: string) => void;
}) {
  const now = Date.now();
  const first = popup?.triggers[0]?.event.date;
  return (
    <Sheet open={!!popup} onClose={onClose} title={popup?.title ?? ''}>
      <div className="space-y-2">
        {popup?.triggers.map((t) => (
          <EventRow
            key={t.key}
            event={t.event}
            categories={categories}
            day={t.event.date}
            extra={extraFor(t, now)}
            onClick={() => onOpenCalendar(t.event.date)}
          />
        ))}
        <div className="flex gap-3 pt-2">
          <button onClick={onClose} className="rounded-xl bg-slate-100 px-5 py-3 font-medium dark:bg-slate-800">
            知道了
          </button>
          {first && (
            <button onClick={() => onOpenCalendar(first)} className="flex-1 rounded-xl bg-sky-500 py-3 font-medium text-white">
              📅 打開日曆
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
