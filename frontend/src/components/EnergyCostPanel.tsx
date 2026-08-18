import { useEffect, useState, useCallback } from 'react';
import { Zap } from 'lucide-react';
import { api } from '@/api';
import type { EmsCost } from '@/types';

function formatRs(n: number): string {
  return `Rs ${Math.round(n).toLocaleString('en-IN')}`;
}

function formatLakh(n: number): string {
  return `Rs ${(n / 100000).toFixed(1)}L`;
}

interface StatCardProps {
  label: string;
  value: string;
  subtitle: string;
  valueClass?: string;
}

function StatCard({ label, value, subtitle, valueClass }: StatCardProps) {
  return (
    <div className="flex flex-col rounded-xl border border-navy-700/50 bg-navy-950/40 px-3 py-2.5">
      <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
        {label}
      </span>
      <span className={`mt-1 text-base font-bold ${valueClass ?? 'text-slate-100'}`}>
        {value}
      </span>
      <span className="mt-0.5 text-[10px] text-slate-500">{subtitle}</span>
    </div>
  );
}

export function EnergyCostPanel() {
  const [cost, setCost] = useState<EmsCost | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchCost = useCallback(async () => {
    try {
      const data = await api.emsCost();
      setCost(data);
    } catch {
      // keep last data
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCost();
    const id = setInterval(fetchCost, 60_000);
    return () => clearInterval(id);
  }, [fetchCost]);

  if (loading && !cost) {
    return (
      <div className="rounded-2xl border border-navy-700/60 bg-navy-900/60 p-3 backdrop-blur">
        <div className="mb-2 flex items-center gap-2">
          <Zap className="h-4 w-4 text-teal" />
          <h3 className="text-xs font-semibold tracking-wide text-slate-200">
            Energy Cost Today
          </h3>
        </div>
        <p className="py-3 text-center text-[11px] text-slate-500">Loading cost data...</p>
      </div>
    );
  }

  if (!cost) {
    return (
      <div className="rounded-2xl border border-navy-700/60 bg-navy-900/60 p-3 backdrop-blur">
        <div className="mb-2 flex items-center gap-2">
          <Zap className="h-4 w-4 text-teal" />
          <h3 className="text-xs font-semibold tracking-wide text-slate-200">
            Energy Cost Today
          </h3>
        </div>
        <p className="py-3 text-center text-[11px] text-slate-500">Cost data unavailable</p>
      </div>
    );
  }

  const todayLower = cost.today_cost_inr < cost.yesterday_cost_inr;
  const floorEntries = Object.entries(cost.per_floor_cost_today)
    .map(([floor, c]) => ({ floor: Number(floor), cost: c }))
    .sort((a, b) => a.floor - b.floor);

  const costs = floorEntries.map((f) => f.cost);
  const minCost = Math.min(...costs);
  const maxCost = Math.max(...costs);

  return (
    <div className="rounded-2xl border border-navy-700/60 bg-navy-900/60 p-3 backdrop-blur">
      <div className="mb-2 flex items-center gap-2">
        <Zap className="h-4 w-4 text-teal" />
        <h3 className="text-xs font-semibold tracking-wide text-slate-200">
          Energy Cost Today
        </h3>
        <span className="ml-auto text-[10px] text-slate-500">auto-refresh 60s</span>
      </div>

      <div className="mb-3 grid grid-cols-3 gap-2">
        <StatCard
          label="Today"
          value={formatRs(cost.today_cost_inr)}
          subtitle={`vs ${formatRs(cost.yesterday_cost_inr)} yesterday`}
          valueClass={todayLower ? 'text-emerald-400' : 'text-red-400'}
        />
        <StatCard
          label="This Month"
          value={formatLakh(cost.mtd_cost_inr)}
          subtitle={`Projected: ${formatRs(cost.projected_month_cost)} / month`}
        />
        <StatCard
          label="Peak Hours"
          value={formatRs(cost.peak_hour_cost)}
          subtitle="Rs 7.50/kWh tariff"
        />
      </div>

      <div className="space-y-1.5">
        {floorEntries.map(({ floor, cost: fc }) => {
          const isMax = fc === maxCost && maxCost !== minCost;
          const isMin = fc === minCost && maxCost !== minCost;
          const pct = maxCost > 0 ? Math.round((fc / maxCost) * 100) : 0;
          const barColor = isMax
            ? 'bg-red-500'
            : isMin
              ? 'bg-emerald-500'
              : 'bg-amber-500';
          const textColor = isMax
            ? 'text-red-400'
            : isMin
              ? 'text-emerald-400'
              : 'text-slate-400';
          return (
            <div key={floor} className="flex items-center gap-2">
              <span className="w-8 shrink-0 text-[10px] font-medium text-slate-400">
                F{floor}
              </span>
              <span className={`w-16 shrink-0 text-right text-[10px] font-semibold ${textColor}`}>
                {formatRs(fc)}
              </span>
              <div className="relative h-4 flex-1 overflow-hidden rounded bg-navy-700/50">
                <div
                  className={`h-full rounded transition-all duration-500 ${barColor}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className={`w-10 shrink-0 text-right text-[10px] font-semibold ${textColor}`}>
                {pct}%
              </span>
              {isMax && (
                <span className="shrink-0 rounded border border-red-500/30 bg-red-500/10 px-1.5 py-0.5 text-[9px] font-medium text-red-300">
                  Highest cost floor
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
