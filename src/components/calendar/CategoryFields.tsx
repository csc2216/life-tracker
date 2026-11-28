import { useState } from 'react';
import { addCalCategory } from '../../db/calOps';
import { CAL_COLORS } from '../../lib/calendar';
import { inputCls } from '../todo/fields';

export function ColorSwatches({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {CAL_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`顏色 ${c}`}
          aria-pressed={value === c}
          onClick={() => onChange(c)}
          className={`h-8 w-8 rounded-full ${value === c ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900' : ''}`}
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  );
}

/** Inline "new category" form; calls onCreated with the new id. */
export function NewCategory({ onCreated, onCancel }: { onCreated: (id: string) => void; onCancel: () => void }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(CAL_COLORS[6]);
  const create = async () => {
    if (!name.trim()) return;
    onCreated(await addCalCategory(name, color));
  };
  return (
    <div className="space-y-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void create())}
        placeholder="分類名稱，例如：家庭"
        className={inputCls}
      />
      <ColorSwatches value={color} onChange={setColor} />
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="rounded-xl px-4 py-2 text-sm text-slate-500">
          取消
        </button>
        <button type="button" disabled={!name.trim()} onClick={() => void create()} className="flex-1 rounded-xl bg-sky-500 py-2 text-sm font-medium text-white disabled:opacity-40">
          建立分類
        </button>
      </div>
    </div>
  );
}
