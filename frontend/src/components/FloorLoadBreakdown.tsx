import { useMemo } from 'react';
import { Gauge } from 'lucide-react';
import type { FloorLoad } from '@/types';

interface FloorLoadBreakdownProps {
  floors: FloorLoad[];
}

const PER_FLOOR_LIMIT_KW = 100;

function loadColor(loadKw: number): { bar: string; text: string } {
  const pct = (loadKw / PER_FLOOR_LIMIT_KW) * 100;
  if (pct > 80) return { bar: 'bg-red-500', text: 'text-red-400' };
  if (pct >= 60) return { bar: 'bg-amber-500', text: 'text-amber-400' };
  return { bar: 'bg-emerald-500', text: 'text-emerald-400' };
}

export function FloorLoadBreakdown({ floors }: FloorLoadBreakdownProps) {
  const sorted = useMemo(
    () => [...floors].sort((a, b) => b.floor - a.floor),
    [floors],
  );
  const maxKw = PER_FLOOR_LIMIT_KW;

  return (
    <div className="rounded-2xl border border-navy-700/60 bg-navy-900/60 p-3 backdrop-blur">
      <div className="mb-2 flex items-center gap-2">
        <Gauge className="h-4 w-4 text-teal" />
        <h3 className="text-xs font-semibold tracking-wide text-slate-200">
          Floor Load Breakdown
        </h3>
        <span className="ml-auto text-[10px] text-slate-500">
          limit {PER_FLOOR_LIMIT_KW} kW/floor
        </span>
      </div>

      <div className="space-y-1.5">
        {sorted.length === 0 && (
          <p className="py-3 text-center text-[11px] text-slate-500">No load data</p>
        )}
        {sorted.map((f) => {
          const { bar, text } = loadColor(f.load_kw);
          const pct = Math.min(100, (f.load_kw / maxKw) * 100);
          return (
            <div key={f.floor} className="flex items-center gap-2">
              <span className="w-8 shrink-0 text-[10px] font-medium text-slate-400">
                F{f.floor}
              </span>
              <div className="relative h-4 flex-1 overflow-hidden rounded bg-navy-700/50">
                <div
                  className={`h-full rounded transition-all duration-500 ${bar}`}
                  style={{ width: `${pct}%` }}
                />
                <span className="absolute inset-0 flex items-center px-1.5 text-[9px] font-medium text-slate-100 mix-blend-screen">
                  {f.load_kw.toFixed(1)} kW
                </span>
              </div>
              <span className={`w-10 shrink-0 text-right text-[10px] font-semibold ${text}`}>
                {Math.round(pct)}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
