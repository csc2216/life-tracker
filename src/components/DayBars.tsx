import { useState, type ReactNode } from 'react';
import type { DayValue } from '../lib/hp';
import { dayLabel } from '../lib/time';

interface Props {
  data: DayValue[];
  /** target in the same unit as minutes; drawn as a dashed line */
  target: number;
  targetLabel: string;
  format: (minutes: number) => string;
  barClass: string;
  now: number;
  /** content above each bar (e.g. sleep onset time, exercise icons) */
  top?: (d: DayValue) => ReactNode;
}

const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];
const CHART_H = 96;

/** Single-series daily bar chart. Tap a bar to read its value. */
export default function DayBars({ data, target, targetLabel, format, barClass, now, top }: Props) {
  const [sel, setSel] = useState(data.length - 1);
  const max = Math.max(target * 1.25, ...data.map((d) => d.minutes)) || 1;
  const y = (v: number) => (v / max) * CHART_H;
  const selected = data[Math.min(sel, data.length - 1)];

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2 text-sm">
        <p className="min-w-0">
          <span className="text-slate-500">{dayLabel(selected.key, now)}　</span>
          <span className="font-semibold tabular-nums">{selected.minutes > 0 ? format(selected.minutes) : '沒有紀錄'}</span>
          {selected.detail && <span className="text-slate-500">　{selected.detail}</span>}
        </p>
        {/* legend for the dashed target line, kept outside the plot so bars never hide it */}
        <span className="flex shrink-0 items-center gap-1 text-[11px] text-slate-500">
          <span className="w-4 border-t border-dashed border-slate-400 dark:border-slate-500" aria-hidden />
          {targetLabel}
        </span>
      </div>
      {top && (
        <div className="mb-1 flex justify-between" data-testid="bar-tops">
          {data.map((d, i) => (
            <span
              key={d.key}
              className={`flex h-4 flex-1 items-center justify-center overflow-hidden text-[10px] leading-none whitespace-nowrap tabular-nums ${
                i === sel ? 'font-semibold text-slate-900 dark:text-slate-100' : 'text-slate-500'
              }`}
            >
              {top(d)}
            </span>
          ))}
        </div>
      )}
      <div className="relative" style={{ height: CHART_H }}>
        <div
          className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-slate-400 dark:border-slate-500"
          style={{ bottom: y(target) }}
        />
        <div className="absolute inset-0 flex items-end justify-between border-b border-slate-200 dark:border-slate-700">
          {data.map((d, i) => (
            <button
              key={d.key}
              onClick={() => setSel(i)}
              aria-label={`${dayLabel(d.key, now)} ${d.minutes > 0 ? format(d.minutes) : '沒有紀錄'}`}
              className="flex h-full flex-1 items-end justify-center"
            >
              {d.parts && d.parts.length > 1 ? (
                // one segment per exercise type, largest at the bottom
                <span className={`flex w-4 flex-col-reverse gap-[2px] ${i === sel ? '' : 'opacity-60'}`} style={{ height: y(d.minutes) }}>
                  {d.parts.map((p, j) => (
                    <span
                      key={p.type ?? '?'}
                      className={`${barClass} ${j === d.parts!.length - 1 ? 'rounded-t' : ''}`}
                      style={{ height: `${(p.minutes / d.minutes) * 100}%`, minHeight: 2 }}
                    />
                  ))}
                </span>
              ) : (
                <span
                  className={`w-4 rounded-t ${barClass} ${i === sel ? '' : 'opacity-60'}`}
                  style={{ height: Math.max(d.minutes > 0 ? 3 : 0, y(d.minutes)) }}
                />
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-1 flex justify-between">
        {data.map((d, i) => {
          const [yy, m, dd] = d.key.split('-').map(Number);
          return (
            <span
              key={d.key}
              className={`flex-1 text-center text-[11px] ${i === sel ? 'font-semibold text-slate-900 dark:text-slate-100' : 'text-slate-500'}`}
            >
              {WEEKDAY[new Date(yy, m - 1, dd).getDay()]}
            </span>
          );
        })}
      </div>
    </div>
  );
}
