import { useState } from 'react';
import { addExerciseType, updateSettings, useSettings } from '../db/db';
import { DEFAULT_EXERCISE_ICONS, EXERCISE_ICON_CHOICES, exerciseIcon, FALLBACK_EXERCISE_ICON } from '../lib/exerciseIcons';
import Sheet from './Sheet';

/** Exercise types with their chart icons: tap a type to change its icon. */
export default function ExerciseTypeSettings() {
  const settings = useSettings();
  const [newType, setNewType] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [custom, setCustom] = useState('');

  const setIcon = async (type: string, icon: string | undefined) => {
    const icons = { ...settings.exerciseIcons };
    if (icon) icons[type] = icon;
    else delete icons[type];
    await updateSettings({ exerciseIcons: icons });
  };
  const current = editing ? exerciseIcon(editing, settings) : '';

  return (
    <>
      <p className="text-xs text-slate-500">點類型可以換它在運動圖表上的小圖示</p>
      <div className="flex flex-wrap gap-2">
        {settings.exerciseTypes.map((t) => (
          <span key={t} className="flex items-center rounded-full bg-slate-100 text-sm dark:bg-slate-800">
            <button
              aria-label={`更換 ${t} 的圖示`}
              onClick={() => {
                setCustom('');
                setEditing(t);
              }}
              className="flex items-center gap-1.5 py-1.5 pl-3"
            >
              <span className="text-base leading-none">{exerciseIcon(t, settings)}</span>
              {t}
            </button>
            <button
              aria-label={`刪除 ${t}`}
              className="px-2 py-1.5 text-slate-400"
              onClick={() => updateSettings({ exerciseTypes: settings.exerciseTypes.filter((x) => x !== t) })}
            >
              ✕
            </button>
          </span>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          await addExerciseType(newType);
          setNewType('');
        }}
      >
        <input
          value={newType}
          onChange={(e) => setNewType(e.target.value)}
          placeholder="新增運動類型"
          className="min-w-0 flex-1 rounded-xl bg-slate-100 px-3 py-2 dark:bg-slate-800"
        />
        <button className="rounded-xl bg-sky-500 px-4 text-white">新增</button>
      </form>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={`${editing ?? ''} 的圖示`}>
        <div className="space-y-4">
          <p className="text-center text-5xl">{current}</p>
          <div className="grid grid-cols-8 gap-1">
            {EXERCISE_ICON_CHOICES.map((icon) => (
              <button
                key={icon}
                aria-label={`選 ${icon}`}
                aria-pressed={icon === current}
                onClick={() => editing && void setIcon(editing, icon).then(() => setEditing(null))}
                className={`flex aspect-square items-center justify-center rounded-xl text-2xl ${
                  icon === current ? 'bg-sky-100 ring-2 ring-sky-500 dark:bg-sky-900' : 'active:bg-slate-100 dark:active:bg-slate-800'
                }`}
              >
                {icon}
              </button>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              // first character only (an emoji may be several code points)
              const v = [...new Intl.Segmenter().segment(custom.trim())][0]?.segment ?? '';
              if (editing && v) void setIcon(editing, v).then(() => setEditing(null));
            }}
          >
            <input
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="或輸入任一個 emoji／字"
              className="min-w-0 flex-1 rounded-xl bg-slate-100 px-3 py-2 dark:bg-slate-800"
            />
            <button className="rounded-xl bg-sky-500 px-4 text-white">使用</button>
          </form>
          {editing && settings.exerciseIcons?.[editing] && (
            <button
              onClick={() => void setIcon(editing, undefined).then(() => setEditing(null))}
              className="w-full py-2 text-sm text-slate-500"
            >
              恢復預設（{DEFAULT_EXERCISE_ICONS[editing] ?? FALLBACK_EXERCISE_ICON}）
            </button>
          )}
        </div>
      </Sheet>
    </>
  );
}
