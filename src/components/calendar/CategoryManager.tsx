import { useState } from 'react';
import { deleteCalCategory, updateCalCategory } from '../../db/calOps';
import type { CalCategory, CalEvent } from '../../db/types';
import Sheet from '../Sheet';
import { inputCls } from '../todo/fields';
import { ColorSwatches, NewCategory } from './CategoryFields';

interface Props {
  open: boolean;
  categories: CalCategory[];
  events: CalEvent[];
  onClose: () => void;
}

export default function CategoryManager({ open, categories, events, onClose }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const remove = async (c: CalCategory) => {
    const n = events.filter((e) => e.categoryId === c.id).length;
    if (!confirm(n ? `刪除「${c.name}」？${n} 個行程會變成未分類（行程不會被刪除）。` : `刪除「${c.name}」？`)) return;
    await deleteCalCategory(c.id);
    setEditing(null);
  };

  return (
    <Sheet open={open} onClose={onClose} title="分類管理">
      <div className="space-y-2">
        {categories.map((c) => {
          const count = events.filter((e) => e.categoryId === c.id).length;
          if (editing === c.id) {
            return (
              <div key={c.id} className="space-y-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <input
                  defaultValue={c.name}
                  aria-label="分類名稱"
                  onBlur={(e) => e.target.value.trim() && void updateCalCategory(c.id, { name: e.target.value.trim() })}
                  className={inputCls}
                />
                <ColorSwatches value={c.color} onChange={(color) => void updateCalCategory(c.id, { color })} />
                <div className="flex gap-2">
                  <button onClick={() => void remove(c)} className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-600 dark:bg-red-950 dark:text-red-300">
                    刪除
                  </button>
                  <button onClick={() => setEditing(null)} className="flex-1 rounded-xl bg-sky-500 py-2 text-sm font-medium text-white">
                    完成
                  </button>
                </div>
              </div>
            );
          }
          return (
            <button key={c.id} onClick={() => setEditing(c.id)} className="flex w-full items-center gap-3 rounded-2xl bg-slate-50 px-4 py-3 text-left dark:bg-slate-800/60">
              <span className="h-4 w-4 rounded-full" style={{ backgroundColor: c.color }} />
              <span className="flex-1">{c.name}</span>
              <span className="text-sm text-slate-400">{count} 個行程 ›</span>
            </button>
          );
        })}
        {adding ? (
          <NewCategory onCreated={() => setAdding(false)} onCancel={() => setAdding(false)} />
        ) : (
          <button onClick={() => setAdding(true)} className="w-full rounded-2xl border-2 border-dashed border-slate-300 py-3 text-sm text-slate-500 dark:border-slate-700">
            ＋ 新增分類
          </button>
        )}
      </div>
    </Sheet>
  );
}
