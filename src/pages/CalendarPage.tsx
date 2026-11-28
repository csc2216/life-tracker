import { AnimatePresence, motion } from 'framer-motion';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useState } from 'react';
import CategoryManager from '../components/calendar/CategoryManager';
import EventRow from '../components/calendar/EventRow';
import EventSheet, { type EventDraft } from '../components/calendar/EventSheet';
import MonthGrid from '../components/calendar/MonthGrid';
import Toast, { type ToastState } from '../components/Toast';
import { db } from '../db/db';
import { eventsOnDay, shiftMonth } from '../lib/calendar';
import { notifyPermission, requestNotify, type NotifyPermission } from '../lib/reminders';
import { dateKey, dayLabel } from '../lib/time';
import { useNow } from '../lib/useNow';

const ymOf = (day: string) => ({ year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) - 1 });
const NOTIFY_DISMISSED = 'lt-notify-card-dismissed';

export default function CalendarPage({ jump }: { jump: { date: string; n: number } | null }) {
  const events = useLiveQuery(() => db.calEvents.toArray(), []);
  const catList = useLiveQuery(() => db.calCategories.toArray(), []);
  const categories = useMemo(() => [...(catList ?? [])].sort((a, b) => a.order - b.order), [catList]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const now = useNow(60_000);
  const today = dateKey(now);

  const [selected, setSelected] = useState(() => jump?.date || today);
  const [ym, setYm] = useState(() => ymOf(jump?.date || today));
  const [dir, setDir] = useState(0);
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [managing, setManaging] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [perm, setPerm] = useState<NotifyPermission>(notifyPermission);
  const [cardDismissed, setCardDismissed] = useState(() => localStorage.getItem(NOTIFY_DISMISSED) === '1');
  const clearToast = useCallback(() => setToast(null), []);

  // "open calendar on this day" from a reminder
  useEffect(() => {
    if (!jump?.date) return;
    setSelected(jump.date);
    setYm(ymOf(jump.date));
  }, [jump]);

  const goMonth = (n: number) => {
    setDir(n);
    const next = shiftMonth(ym, n);
    setYm(next);
    // keep the same day-of-month where possible, today if it's in that month
    const t = ymOf(today);
    if (t.year === next.year && t.month === next.month) setSelected(today);
    else {
      const last = new Date(next.year, next.month + 1, 0).getDate();
      const d = Math.min(Number(selected.slice(8)), last);
      setSelected(dateKey(new Date(next.year, next.month, d).getTime()));
    }
  };
  const select = (d: string) => {
    const t = ymOf(d);
    if (t.year !== ym.year || t.month !== ym.month) {
      setDir(t.year * 12 + t.month > ym.year * 12 + ym.month ? 1 : -1);
      setYm(t);
    }
    setSelected(d);
  };
  const goToday = () => select(today);

  const dayEvents = eventsOnDay(events ?? [], selected);

  return (
    <div className="space-y-4 px-4 pt-4">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-2xl font-bold">日曆</h1>
        <button onClick={goToday} className="rounded-full bg-slate-100 px-3 py-1.5 text-sm dark:bg-slate-800">
          今天
        </button>
        <button onClick={() => setManaging(true)} className="rounded-full bg-slate-100 px-3 py-1.5 text-sm dark:bg-slate-800">
          🏷️ 分類
        </button>
      </div>

      {perm !== 'granted' && perm !== 'unsupported' && !cardDismissed && (
        <div className="flex items-start gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <span className="text-lg">🔔</span>
          <div className="flex-1">
            {perm === 'denied' ? (
              <p>通知被封鎖了。要收到活動前的提醒，請到瀏覽器／App 設定裡允許通知。</p>
            ) : (
              <>
                <p>開啟通知，活動前 1／3／5 小時提醒你。</p>
                <button onClick={() => void requestNotify().then(setPerm)} className="mt-2 rounded-xl bg-amber-500 px-4 py-1.5 font-medium text-white">
                  開啟通知
                </button>
              </>
            )}
          </div>
          <button
            aria-label="不再顯示"
            onClick={() => {
              localStorage.setItem(NOTIFY_DISMISSED, '1');
              setCardDismissed(true);
            }}
            className="px-1 opacity-60"
          >
            ✕
          </button>
        </div>
      )}

      <div className="flex items-center">
        <button aria-label="上個月" onClick={() => goMonth(-1)} className="rounded-full px-4 py-1 text-xl text-slate-500">
          ‹
        </button>
        <h2 className="flex-1 text-center text-lg font-semibold">
          {ym.year}年{ym.month + 1}月
        </h2>
        <button aria-label="下個月" onClick={() => goMonth(1)} className="rounded-full px-4 py-1 text-xl text-slate-500">
          ›
        </button>
      </div>

      <motion.div
        className="overflow-x-clip"
        style={{ touchAction: 'pan-y' }}
        onPanEnd={(_, info) => {
          if (Math.abs(info.offset.x) > 60 && Math.abs(info.offset.x) > Math.abs(info.offset.y) * 1.5) goMonth(info.offset.x < 0 ? 1 : -1);
        }}
      >
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div
            key={`${ym.year}-${ym.month}`}
            custom={dir}
            variants={{
              enter: (d: number) => ({ x: `${d * 100}%`, opacity: 0 }),
              center: { x: 0, opacity: 1 },
              exit: (d: number) => ({ x: `${-d * 100}%`, opacity: 0 }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
          >
            <MonthGrid year={ym.year} month={ym.month} events={events ?? []} categories={catMap} today={today} selected={selected} onSelect={select} />
          </motion.div>
        </AnimatePresence>
      </motion.div>

      <section className="space-y-2 pb-4">
        <h2 className="px-1 font-semibold">
          {dayLabel(selected, now)} <span className="text-sm font-normal text-slate-500">· {dayEvents.length} 個行程</span>
        </h2>
        {dayEvents.length === 0 && <p className="py-6 text-center text-sm text-slate-500">沒有行程，點右下角 ＋ 新增</p>}
        {dayEvents.map((ev) => (
          <EventRow key={ev.id} event={ev} categories={catMap} day={selected} onClick={() => setDraft({ mode: 'edit', event: ev })} />
        ))}
      </section>

      <motion.button
        whileTap={{ scale: 0.9 }}
        onClick={() => setDraft({ mode: 'new', day: selected })}
        aria-label="新增行程"
        className="fixed right-5 z-20 flex h-14 w-14 items-center justify-center rounded-full bg-sky-500 text-3xl text-white shadow-lg"
        style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom))' }}
      >
        ＋
      </motion.button>

      <EventSheet
        draft={draft}
        events={events ?? []}
        categories={categories}
        onClose={() => setDraft(null)}
        onDeleted={(title, undo) => setToast({ key: Date.now(), message: `已刪除「${title}」`, onUndo: () => void undo() })}
      />
      <CategoryManager open={managing} categories={categories} events={events ?? []} onClose={() => setManaging(false)} />
      <Toast toast={toast} onDone={clearToast} />
    </div>
  );
}
