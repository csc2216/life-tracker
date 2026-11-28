import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { deleteCalEvent, saveCalEvent } from '../../db/calOps';
import { db } from '../../db/db';
import { REMINDER_IDS, REMINDER_META, type CalCategory, type CalEvent, type ReminderId } from '../../db/types';
import { allTags, toIcs } from '../../lib/calendar';
import { dateKey, formatTime, HOUR } from '../../lib/time';
import Sheet from '../Sheet';
import { Field, inputCls } from '../todo/fields';
import { NewCategory } from './CategoryFields';

export type EventDraft = { mode: 'new'; day: string } | { mode: 'edit'; event: CalEvent };

interface Props {
  draft: EventDraft | null;
  events: CalEvent[];
  categories: CalCategory[];
  onClose: () => void;
  onDeleted: (title: string, undo: () => Promise<void>) => void;
}

const DEFAULT_REMINDERS: ReminderId[] = ['wake_day', 'h1'];

function defaultTimes(day: string): [string, string] {
  const now = Date.now();
  if (day !== dateKey(now)) return ['09:00', '10:00'];
  const next = Math.ceil(now / HOUR) * HOUR;
  if (dateKey(next) !== day || dateKey(next + HOUR) !== day) return ['23:00', '23:59'];
  return [formatTime(next), formatTime(next + HOUR)];
}

const dtCls = 'min-w-0 rounded-xl bg-slate-100 px-3 py-2.5 dark:bg-slate-800';

const chip = (on: boolean) =>
  `rounded-full px-3 py-1.5 text-sm ${on ? 'bg-sky-500 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`;

export default function EventSheet({ draft, events, categories, onClose, onDeleted }: Props) {
  const [title, setTitle] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [date, setDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [time, setTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [reminders, setReminders] = useState<ReminderId[]>(DEFAULT_REMINDERS);
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);
  // keep the latest categories (a just-created one appears via the live query)
  const liveCats = useLiveQuery(() => db.calCategories.orderBy('id').toArray(), []);
  const cats = useMemo(() => [...(liveCats ?? categories)].sort((a, b) => a.order - b.order), [liveCats, categories]);

  useEffect(() => {
    if (!draft) return;
    setCreatingCat(false);
    setTagDraft('');
    if (draft.mode === 'new') {
      const [t, et] = defaultTimes(draft.day);
      setTitle('');
      setAllDay(false);
      setDate(draft.day);
      setEndDate(draft.day);
      setTime(t);
      setEndTime(et);
      setCategoryId(undefined);
      setTags([]);
      setReminders(DEFAULT_REMINDERS);
      setLocation('');
      setNote('');
    } else {
      const e = draft.event;
      setTitle(e.title);
      setAllDay(!e.time);
      setDate(e.date);
      setEndDate(e.endDate);
      setTime(e.time ?? '09:00');
      setEndTime(e.endTime ?? e.time ?? '10:00');
      setCategoryId(e.categoryId);
      setTags(e.tags);
      setReminders(e.reminders);
      setLocation(e.location ?? '');
      setNote(e.note ?? '');
    }
  }, [draft]);

  const suggestions = useMemo(() => allTags(events).filter((t) => !tags.includes(t)), [events, tags]);
  const addTag = (raw: string) => {
    const t = raw.trim().replace(/^#/, '');
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setTagDraft('');
  };

  const onStartDate = (v: string) => {
    if (!v) return;
    // keep the length of multi-day events when moving the start
    if (endDate < v || endDate === date) setEndDate(v);
    setDate(v);
  };
  const onStartTime = (v: string) => {
    if (!v) return;
    // same-day event: push the end along so it stays after the start
    if (endDate === date && endTime <= v) {
      const [h, m] = v.split(':').map(Number);
      setEndTime(h < 23 ? `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}` : '23:59');
    }
    setTime(v);
  };

  const invalid = !title.trim() || !date || endDate < date || (!allDay && endDate === date && endTime < time);

  const build = (): Omit<CalEvent, 'id' | 'createdAt'> => ({
    title: title.trim(),
    date,
    endDate,
    ...(allDay ? {} : { time, endTime }),
    ...(categoryId ? { categoryId } : {}),
    tags,
    // hour-based reminders need a start time
    reminders: allDay ? reminders.filter((r) => REMINDER_META[r].hours === undefined) : reminders,
    ...(location.trim() ? { location: location.trim() } : {}),
    ...(note.trim() ? { note: note.trim() } : {}),
  });

  const save = async () => {
    if (invalid || !draft) return;
    const base = build();
    if (draft.mode === 'edit') await saveCalEvent({ ...base, id: draft.event.id, createdAt: draft.event.createdAt });
    else await saveCalEvent(base);
    onClose();
  };

  const remove = async () => {
    if (draft?.mode !== 'edit') return;
    const undo = await deleteCalEvent(draft.event.id);
    onDeleted(draft.event.title, undo);
    onClose();
  };

  const exportIcs = async () => {
    if (invalid) return;
    const ev: CalEvent = { ...build(), id: draft?.mode === 'edit' ? draft.event.id : 'draft', createdAt: Date.now() };
    const text = toIcs(ev, cats.find((c) => c.id === categoryId), Date.now());
    const name = `${ev.title.replace(/[\\/:*?"<>|]/g, '').slice(0, 40) || 'event'}.ics`;
    const file = new File([text], name, { type: 'text/calendar' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: ev.title });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Sheet open={!!draft} onClose={onClose} title={draft?.mode === 'edit' ? '編輯行程' : '新增行程'}>
      <div className="space-y-4">
        <Field label="標題">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：牙醫、朋友聚餐" className={inputCls} />
        </Field>

        <div className="space-y-2">
          <label className="flex items-center justify-between">
            <span className="text-sm text-slate-500">全天</span>
            <input type="checkbox" role="switch" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="h-5 w-5 accent-sky-500" />
          </label>
          <div className={`grid items-center gap-2 ${allDay ? 'grid-cols-[2rem_1fr]' : 'grid-cols-[2rem_1fr_7.5rem]'}`}>
            <span className="text-sm text-slate-500">開始</span>
            <input type="date" aria-label="開始日期" value={date} onChange={(e) => onStartDate(e.target.value)} className={dtCls} />
            {!allDay && <input type="time" aria-label="開始時間" value={time} onChange={(e) => onStartTime(e.target.value)} className={dtCls} />}
            <span className="text-sm text-slate-500">結束</span>
            <input type="date" aria-label="結束日期" value={endDate} min={date} onChange={(e) => e.target.value && setEndDate(e.target.value)} className={dtCls} />
            {!allDay && <input type="time" aria-label="結束時間" value={endTime} onChange={(e) => e.target.value && setEndTime(e.target.value)} className={dtCls} />}
          </div>
          {endDate < date || (!allDay && endDate === date && endTime < time) ? <p className="text-sm text-red-500">結束時間早於開始時間</p> : null}
        </div>

        <div>
          <span className="mb-1.5 block text-sm text-slate-500">分類</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setCategoryId(undefined)} className={chip(!categoryId)}>
              未分類
            </button>
            {cats.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategoryId(c.id)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm ${
                  categoryId === c.id ? 'text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
                style={categoryId === c.id ? { backgroundColor: c.color } : undefined}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: categoryId === c.id ? '#fff' : c.color }} />
                {c.name}
              </button>
            ))}
            {!creatingCat && (
              <button type="button" onClick={() => setCreatingCat(true)} className="rounded-full border border-dashed border-slate-300 px-3 py-1.5 text-sm text-slate-500 dark:border-slate-600">
                ＋ 新分類
              </button>
            )}
          </div>
          {creatingCat && (
            <div className="mt-2">
              <NewCategory
                onCreated={(id) => {
                  setCategoryId(id);
                  setCreatingCat(false);
                }}
                onCancel={() => setCreatingCat(false)}
              />
            </div>
          )}
        </div>

        <div>
          <span className="mb-1.5 block text-sm text-slate-500">標籤</span>
          <div className="flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <button key={t} type="button" onClick={() => setTags(tags.filter((x) => x !== t))} className="rounded-full bg-sky-100 px-2.5 py-1 text-sm text-sky-800 dark:bg-sky-900/60 dark:text-sky-100" aria-label={`移除標籤 ${t}`}>
                #{t} ✕
              </button>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',' || e.key === '，') {
                  e.preventDefault();
                  addTag(tagDraft);
                }
              }}
              placeholder="輸入新標籤"
              className={`${inputCls} flex-1 py-2`}
            />
            <button type="button" onClick={() => addTag(tagDraft)} className="shrink-0 rounded-xl bg-slate-200 px-4 text-sm dark:bg-slate-700">
              加入
            </button>
          </div>
          {suggestions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {suggestions.slice(0, 12).map((t) => (
                <button key={t} type="button" onClick={() => addTag(t)} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  ＋#{t}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <span className="mb-1.5 block text-sm text-slate-500">提醒</span>
          <div className="flex flex-wrap gap-2">
            {REMINDER_IDS.map((r) => {
              const needsTime = REMINDER_META[r].hours !== undefined;
              const disabled = allDay && needsTime;
              const on = reminders.includes(r) && !disabled;
              return (
                <button
                  key={r}
                  type="button"
                  disabled={disabled}
                  aria-pressed={on}
                  onClick={() => setReminders(on ? reminders.filter((x) => x !== r) : [...reminders, r])}
                  className={`${chip(on)} disabled:opacity-30`}
                >
                  {r === 'sleep_before' ? '😴 ' : r === 'wake_day' ? '☀️ ' : '⏰ '}
                  {REMINDER_META[r].label}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-xs text-slate-400">睡前／起床提醒會在你按「睡覺」「起床」紀錄時跳出。</p>
        </div>

        <Field label="地點">
          <input value={location} onChange={(e) => setLocation(e.target.value)} className={inputCls} />
        </Field>
        <Field label="備註">
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={inputCls} />
        </Field>

        <button
          type="button"
          onClick={() => void exportIcs()}
          disabled={invalid}
          className="w-full rounded-xl border border-slate-200 py-2.5 text-sm text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
        >
          📲 加到手機日曆（App 關著也會準時通知）
        </button>

        <div className="flex gap-3 pt-1">
          {draft?.mode === 'edit' && (
            <button onClick={() => void remove()} className="rounded-xl bg-red-50 px-4 py-3 font-medium text-red-600 dark:bg-red-950 dark:text-red-300">
              刪除
            </button>
          )}
          <button onClick={() => void save()} disabled={invalid} className="flex-1 rounded-xl bg-sky-500 py-3 font-medium text-white disabled:opacity-40">
            儲存
          </button>
        </div>
      </div>
    </Sheet>
  );
}
