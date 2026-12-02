import type { EventType, LogEvent } from '../db/types';
import type { PairingResult } from '../lib/pairing';
import { dateKey, dayLabel, formatTime } from '../lib/time';

interface Props {
  events: LogEvent[]; // newest first, already filtered to range
  pairing: PairingResult;
  now: number;
  onSelect: (e: LogEvent) => void;
}

/** Left → right: 睡眠（睡覺+起床）| 吃飯 | 運動 */
const COLUMNS: { label: string; icon: string; types: EventType[] }[] = [
  { label: '睡眠', icon: '😴', types: ['sleep', 'wake'] },
  { label: '吃飯', icon: '🍚', types: ['meal'] },
  { label: '運動', icon: '🏃', types: ['exercise_start', 'exercise_end'] },
];

/** One cell entry: a single event, or a start→end pair shown as "start ~ end". */
interface Entry {
  first: LogEvent;
  second?: LogEvent;
  /** started but not ended yet (sleeping now / exercising now) */
  ongoing?: boolean;
}

function toEntries(items: LogEvent[], p: PairingResult): Entry[] {
  const byId = new Map(items.map((e) => [e.id, e]));
  const out: Entry[] = [];
  for (const e of items) {
    const seg = p.segmentByEventId.get(e.id);
    if (seg && seg.endId === e.id && byId.has(seg.startId)) continue; // shown with its start
    if (seg && seg.startId === e.id) {
      const second = seg.endId ? byId.get(seg.endId) : undefined;
      out.push({ first: e, second, ongoing: seg.end === undefined });
    } else {
      out.push({ first: e });
    }
  }
  return out;
}

/**
 * The day an event is listed under. A sleep/exercise start goes to the day it ended, so
 * falling asleep last night shows up together with this morning's wake; a still-running
 * one goes to today.
 */
function dayOf(ev: LogEvent, p: PairingResult, now: number): string {
  if (ev.type === 'sleep' || ev.type === 'exercise_start') {
    const seg = p.segmentByEventId.get(ev.id);
    if (seg?.end !== undefined) return dateKey(seg.end);
    if (seg) return dateKey(now);
  }
  return dateKey(ev.timestamp);
}

export default function EventList({ events, pairing, now, onSelect }: Props) {
  if (events.length === 0) {
    return <p className="py-10 text-center text-slate-500">還沒有紀錄，按上面的按鈕開始吧</p>;
  }

  const byDay = new Map<string, LogEvent[]>();
  for (const e of events) {
    const key = dayOf(e, pairing, now);
    const list = byDay.get(key);
    if (list) list.push(e);
    else byDay.set(key, [e]);
  }
  const groups = [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([key, items]) => ({ key, items }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 px-1 text-center text-xs font-medium text-slate-500">
        {COLUMNS.map((c) => (
          <span key={c.label}>
            {c.icon} {c.label}
          </span>
        ))}
      </div>

      {groups.map((g) => {
        // within a day: earliest at the top
        const chrono = [...g.items].sort((a, b) => a.timestamp - b.timestamp);
        const rowOf = new Map(chrono.map((e, i) => [e.id, i + 1]));
        return (
          <section key={g.key}>
            <h3 className="mb-1 px-1 text-sm font-medium text-slate-500">{dayLabel(g.key, now)}</h3>
            {/* every time point gets its own row, earliest at the top, so no two columns share a line */}
            <div className="ui-card relative grid grid-cols-3 gap-x-1.5 gap-y-1 overflow-hidden rounded-2xl bg-white px-1.5 py-1.5 shadow-sm dark:bg-slate-900">
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-slate-100 dark:bg-slate-800" />
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-2/3 w-px bg-slate-100 dark:bg-slate-800" />
              {COLUMNS.flatMap((c, col) =>
                toEntries(chrono.filter((e) => c.types.includes(e.type)), pairing).map(({ first, second, ongoing }) => {
                  const unpaired = pairing.unpairedIds.has(first.id);
                  const note = first.type === 'meal' ? first.note : undefined;
                  const rowStart = rowOf.get(first.id)!;
                  // a pair spans down to its end's row; a running one spans to the bottom of the day
                  const rowEnd = second ? rowOf.get(second.id)! + 1 : ongoing ? chrono.length + 1 : rowStart + 1;
                  return (
                    <div
                      key={first.id}
                      title={unpaired ? '未配對' : undefined}
                      style={{ gridColumn: col + 1, gridRow: `${rowStart} / ${rowEnd}` }}
                      className={`flex min-w-0 flex-col items-center rounded-lg ${
                        unpaired ? 'bg-amber-100 ring-1 ring-amber-400 dark:bg-amber-900/50' : ''
                      }`}
                    >
                      <TimeButton ev={first} onSelect={onSelect} />
                      {note && <span className="block max-w-full truncate text-[11px] leading-tight text-slate-500">{note}</span>}
                      {(second || ongoing) && (
                        <span className="flex flex-1 items-center leading-none text-slate-400">~</span>
                      )}
                      {second && <TimeButton ev={second} onSelect={onSelect} />}
                      {ongoing && <span className="py-1 text-xs text-sky-600">進行中</span>}
                    </div>
                  );
                }),
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function TimeButton({ ev, onSelect }: { ev: LogEvent; onSelect: (e: LogEvent) => void }) {
  return (
    <button
      onClick={() => onSelect(ev)}
      className="w-full rounded-md py-1 font-mono text-sm tabular-nums active:bg-slate-100 dark:active:bg-slate-800"
    >
      {formatTime(ev.timestamp)}
    </button>
  );
}
