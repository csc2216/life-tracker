import { REMINDER_META, type CalCategory, type CalEvent } from '../../db/types';
import { timeRange } from '../../lib/calendar';
import { categoryColor } from './MonthGrid';

interface Props {
  event: CalEvent;
  categories: Map<string, CalCategory>;
  /** the day being listed, for multi-day events */
  day?: string;
  extra?: string;
  onClick?: () => void;
}

export default function EventRow({ event: ev, categories, day, extra, onClick }: Props) {
  const cat = ev.categoryId ? categories.get(ev.categoryId) : undefined;
  return (
    <button onClick={onClick} className="ui-card flex w-full items-stretch gap-3 rounded-2xl bg-white p-3 text-left dark:bg-slate-900">
      <span className="w-1.5 shrink-0 rounded-full" style={{ backgroundColor: categoryColor(ev, categories) }} />
      <span className="w-14 shrink-0 pt-0.5 text-sm text-slate-500 tabular-nums">{timeRange(ev, day)}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium break-words">{ev.title}</span>
        {(cat || ev.location) && (
          <span className="mt-0.5 block truncate text-xs text-slate-500">
            {[cat?.name, ev.location && `📍 ${ev.location}`].filter(Boolean).join(' · ')}
          </span>
        )}
        {ev.date !== ev.endDate && (
          <span className="mt-0.5 block text-xs text-slate-500">
            {ev.date.slice(5).replace('-', '/')} – {ev.endDate.slice(5).replace('-', '/')}
          </span>
        )}
        {(ev.tags.length > 0 || ev.reminders.length > 0) && (
          <span className="mt-1 flex flex-wrap gap-1">
            {ev.tags.map((t) => (
              <span key={t} className="rounded-md bg-slate-100 px-1.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                #{t}
              </span>
            ))}
            {ev.reminders.length > 0 && (
              <span className="px-0.5 text-xs text-slate-400">🔔 {ev.reminders.map((r) => REMINDER_META[r].short).join('、')}</span>
            )}
          </span>
        )}
        {extra && <span className="mt-1 block text-xs font-medium text-sky-600 dark:text-sky-400">{extra}</span>}
      </span>
    </button>
  );
}
