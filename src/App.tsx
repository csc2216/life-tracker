import { useEffect, useMemo, useState } from 'react';
import UpdateBanner from './components/UpdateBanner';
import { ReminderSheet, useTimedReminders, type ReminderPopup } from './components/calendar/Reminders';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, dbStatus } from './db/db';
import { logTriggers } from './lib/calendar';
import { firedSet, markFired } from './lib/reminders';
import { useApplyTheme } from './lib/theme';
import CalendarPage from './pages/CalendarPage';
import LogPage from './pages/LogPage';
import SettingsPage from './pages/SettingsPage';
import TodoPage from './pages/TodoPage';

type Tab = 'log' | 'todo' | 'calendar' | 'settings';

const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: 'log', icon: '📝', label: '紀錄' },
  { id: 'todo', icon: '✅', label: '待辦' },
  { id: 'calendar', icon: '📅', label: '日曆' },
  { id: 'settings', icon: '⚙️', label: '設定' },
];

function FatalScreen({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="pt-safe flex h-full flex-col items-center justify-center gap-4 px-8 text-center">
      <p className="text-4xl">⚠️</p>
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="text-sm text-slate-500">{detail}</p>
      <button onClick={() => location.reload()} className="rounded-xl bg-sky-500 px-6 py-3 font-medium text-white">
        重新整理
      </button>
    </div>
  );
}

/** `?cal=YYYY-MM-DD` (from tapping a reminder notification) opens the calendar on that day. */
function initialJump(): { date: string; n: number } | null {
  const v = new URLSearchParams(location.search).get('cal');
  if (v === null) return null;
  history.replaceState(null, '', location.pathname);
  return { date: /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '', n: 0 };
}

export default function App() {
  const [jump, setJump] = useState(initialJump);
  const [tab, setTab] = useState<Tab>(jump ? 'calendar' : 'log');
  const calEvents = useLiveQuery(() => db.calEvents.toArray(), []);
  const calCats = useLiveQuery(() => db.calCategories.toArray(), []);
  const catMap = useMemo(() => new Map((calCats ?? []).map((c) => [c.id, c])), [calCats]);
  const [popup, setPopup] = useState<ReminderPopup | null>(null);

  const openCalendar = (date: string) => {
    setPopup(null);
    setJump((j) => ({ date, n: (j?.n ?? 0) + 1 }));
    setTab('calendar');
  };

  useTimedReminders(calEvents, (triggers) =>
    setPopup((p) => ({ title: '⏰ 行程提醒', triggers: [...(p?.title === '⏰ 行程提醒' ? p.triggers : []), ...triggers] })),
  );

  /** After logging 睡覺 / 起床: show that day's events that asked for it. */
  const onSleepWake = async (kind: 'sleep' | 'wake', ts: number) => {
    const events = calEvents ?? (await db.calEvents.toArray());
    const triggers = logTriggers(events, kind, ts, firedSet());
    if (!triggers.length) return;
    markFired(triggers.map((t) => t.key), ts);
    setPopup({ title: kind === 'sleep' ? '😴 明天的行程' : '☀️ 今天的行程', triggers });
  };

  // a reminder notification was tapped while the app was already open
  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'open-calendar') openCalendar(typeof e.data.date === 'string' ? e.data.date : '');
    };
    sw.addEventListener('message', onMsg);
    return () => sw.removeEventListener('message', onMsg);
  }, []);
  const [dbError, setDbError] = useState<Error | null>(null);
  const [blocked, setBlocked] = useState(dbStatus.blockedByNewerVersion);
  // null while loading (keep the theme index.html applied), undefined if never saved
  const stored = useLiveQuery(() => db.settings.get('main'), [], null);
  useApplyTheme(stored === null ? null : (stored?.theme ?? 'clean'));

  useEffect(() => {
    // Open explicitly so failures (e.g. an older app opening newer data) show
    // a message instead of silently broken pages. We never delete on failure.
    db.open().catch((e: Error) => setDbError(e));
    const l = () => setBlocked(true);
    dbStatus.listeners.add(l);
    return () => void dbStatus.listeners.delete(l);
  }, []);

  if (blocked) {
    return <FatalScreen title="App 已在別處更新" detail="另一個分頁升級了資料格式，請重新整理以使用新版本。你的資料不受影響。" />;
  }
  if (dbError) {
    const newer = dbError.name === 'VersionError';
    return (
      <>
        <UpdateBanner />
        <FatalScreen
          title={newer ? '資料來自較新的版本' : '無法開啟資料庫'}
          detail={
            newer
              ? '這台裝置上的資料是由較新版的 App 建立的。請重新整理或等待更新完成，資料不會被刪除。'
              : `${dbError.name}: ${dbError.message}。資料沒有被刪除，請重新整理再試一次。`
          }
        />
      </>
    );
  }

  return (
    <div className="mx-auto flex h-full max-w-md flex-col">
      <UpdateBanner />
      <main className="pt-safe flex-1 overflow-y-auto pb-24">
        {tab === 'log' && <LogPage onSleepWake={(k, ts) => void onSleepWake(k, ts)} />}
        {tab === 'todo' && <TodoPage />}
        {tab === 'calendar' && <CalendarPage jump={jump} />}
        {tab === 'settings' && <SettingsPage />}
      </main>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-md">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-xs ${
                tab === t.id ? 'text-sky-600 dark:text-sky-400' : 'text-slate-500'
              }`}
            >
              <span className="text-xl leading-none">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
      </nav>
      <ReminderSheet popup={popup} categories={catMap} onClose={() => setPopup(null)} onOpenCalendar={openCalendar} />
    </div>
  );
}
