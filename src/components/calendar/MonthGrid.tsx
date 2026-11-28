import type { CalCategory, CalEvent } from '../../db/types';
import { eventsOnDay, monthGrid, monthKey, UNCATEGORISED_COLOR } from '../../lib/calendar';

const HEAD = ['一', '二', '三', '四', '五', '六', '日'];
const MAX_CHIPS = 3;

interface Props {
  year: number;
  month: number;
  events: CalEvent[];
  categories: Map<string, CalCategory>;
  today: string;
  selected: string;
  onSelect: (day: string) => void;
}

export function categoryColor(ev: CalEvent, categories: Map<string, CalCategory>) {
  return (ev.categoryId && categories.get(ev.categoryId)?.color) || UNCATEGORISED_COLOR;
}

export default function MonthGrid({ year, month, events, categories, today, selected, onSelect }: Props) {
  const days = monthGrid(year, month);
  const mk = monthKey(year, month);
  // drop a trailing week that lies entirely in the next month
  const weeks = days.slice(35).every((d) => d.slice(0, 7) !== mk) ? 5 : 6;

  return (
    <div className="ui-card overflow-hidden rounded-2xl bg-white dark:bg-slate-900">
      <div className="grid grid-cols-7 border-b border-slate-100 py-1.5 text-center text-xs text-slate-500 dark:border-slate-800">
        {HEAD.map((h, i) => (
          <span key={h} className={i === 5 ? 'text-sky-600 dark:text-sky-400' : i === 6 ? 'text-red-500' : ''}>
            {h}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.slice(0, weeks * 7).map((d, i) => {
          const inMonth = d.slice(0, 7) === mk;
          const list = eventsOnDay(events, d);
          const isSel = d === selected;
          const isToday = d === today;
          const dow = i % 7;
          return (
            <button
              key={d}
              data-day={d}
              onClick={() => onSelect(d)}
              aria-label={d}
              aria-pressed={isSel}
              className={`flex min-h-[4.6rem] flex-col items-stretch gap-0.5 border-b border-slate-100 px-0.5 pt-1 pb-1 text-left dark:border-slate-800 ${
                isSel ? 'bg-sky-50 dark:bg-sky-950/60' : ''
              } ${inMonth ? '' : 'opacity-40'}`}
            >
              <span
                className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                  isToday ? 'bg-sky-500 font-bold text-white' : dow === 6 ? 'text-red-500' : dow === 5 ? 'text-sky-600 dark:text-sky-400' : ''
                }`}
              >
                {Number(d.slice(8))}
              </span>
              {list.slice(0, MAX_CHIPS).map((ev) => (
                <span
                  key={ev.id}
                  className="truncate rounded px-1 text-[10px] leading-4 text-white"
                  style={{ backgroundColor: categoryColor(ev, categories) }}
                >
                  {ev.title}
                </span>
              ))}
              {list.length > MAX_CHIPS && <span className="px-1 text-[10px] leading-3 text-slate-500">+{list.length - MAX_CHIPS}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
