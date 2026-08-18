import { IndianRupee, Zap, TrendingDown, CalendarDays, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { useWellStat } from '@/data/WellStatContext';
import { isKpiEnabled } from '@/config/kpiConfig';

function CostRing({ label, value, sub, trend }: { label: string; value: string; sub: string; trend?: { pct: number; direction: 'up' | 'down' } }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl bg-gradient-to-b from-navy-800/80 to-navy-900/40 p-8 ring-1 ring-white/5">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-teal/15 text-teal ring-1 ring-teal/30">
        <IndianRupee className="h-7 w-7" />
      </div>
      <p className="mt-5 text-xs font-medium uppercase tracking-wider text-navy-300">{label}</p>
      <span className="mt-2 text-6xl font-bold tracking-tight text-white tabular-nums">{value}</span>
      <span className="mt-1 text-sm text-navy-200">{sub}</span>
      {trend && isKpiEnabled('energyTrend') && (
        <span
          className={`mt-3 flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ring-1 ${
            trend.direction === 'up'
              ? 'bg-warning/15 text-warning ring-warning/30'
              : 'bg-healthy/15 text-healthy ring-healthy/30'
          }`}
        >
          {trend.direction === 'up' ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
          {trend.pct}% vs yesterday
        </span>
      )}
    </div>
  );
}

export function EnergyScreen() {
  const { data } = useWellStat();
  const { energyScreen, clientInfo } = data;
  const maxFloor = Math.max(...energyScreen.perFloor.map((f) => f.cost));
  const maxWeekly = Math.max(...energyScreen.weekly.map((d) => d.cost));
  const flagged = energyScreen.weekly.find((d) => d.flag);
  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <div className="animate-fade-in-up">
        <p className="text-sm font-medium text-teal">Energy</p>
        <h1 className="mt-1 text-3xl font-semibold text-white sm:text-4xl">
          Your energy use today, at a glance
        </h1>
        <p className="mt-2 text-navy-200">
          {clientInfo.building} · {clientInfo.floor}
        </p>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[auto,1fr]">
        <div className="animate-fade-in-up" style={{ animationDelay: '60ms' }}>
          <CostRing label="Today's cost" value={energyScreen.todayCost} sub={energyScreen.todayCostSub} trend={energyScreen.trend} />
        </div>

        <div
          className="rounded-2xl bg-navy-800/60 p-6 ring-1 ring-white/5 animate-fade-in-up"
          style={{ animationDelay: '120ms' }}
        >
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-teal" />
            <h3 className="text-lg font-semibold text-white">Cost per floor</h3>
          </div>
          <p className="mt-0.5 text-sm text-navy-200">How today's spend is spread across floors</p>

          <div className="mt-6 space-y-4">
            {energyScreen.perFloor.map((f) => {
              const pct = Math.round((f.cost / maxFloor) * 100);
              return (
                <div key={f.floor}>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <span className="text-navy-100">{f.floor}</span>
                    <span className="font-semibold text-white">{f.costLabel}</span>
                  </div>
                  <div className="h-3.5 w-full overflow-hidden rounded-full bg-navy-700/60">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-teal to-teal/70 transition-all duration-1000"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div
        className="mt-6 rounded-2xl bg-navy-800/60 p-6 ring-1 ring-white/5 animate-fade-in-up"
        style={{ animationDelay: '180ms' }}
      >
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-teal" />
            <h3 className="text-lg font-semibold text-white">This week</h3>
          </div>
          {flagged && (
            <span className="flex items-center gap-1.5 rounded-full bg-warning/15 px-3 py-1.5 text-xs font-medium text-warning ring-1 ring-warning/30">
              {flagged.flag}
            </span>
          )}
        </div>
        <p className="mt-0.5 text-sm text-navy-200">Daily energy cost over the last 7 days</p>

        <div className="mt-6 flex h-52 items-end justify-between gap-2 sm:gap-4">
          {energyScreen.weekly.map((d) => {
            const pct = Math.max(4, Math.round((d.cost / maxWeekly) * 100));
            const isFlagged = !!d.flag;
            return (
              <div key={d.day} className="flex flex-1 flex-col items-center gap-2">
                <span className="text-xs font-medium text-navy-200 tabular-nums">
                  ₹{d.cost >= 1000 ? `${(d.cost / 1000).toFixed(0)}K` : d.cost}
                </span>
                <div className="flex w-full flex-1 items-end">
                  <div
                    className={`w-full rounded-t-lg transition-all duration-1000 ${
                      isFlagged
                        ? 'bg-gradient-to-t from-warning to-warning/70'
                        : 'bg-gradient-to-t from-teal/80 to-teal/40'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className={`text-xs font-medium ${isFlagged ? 'text-warning' : 'text-navy-200'}`}>
                  {d.day}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div
        className="mt-6 flex items-start gap-3 rounded-2xl bg-healthy/10 p-5 ring-1 ring-healthy/25 animate-fade-in-up"
        style={{ animationDelay: '240ms' }}
      >
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-healthy/20 text-healthy">
          <TrendingDown className="h-4 w-4" />
        </div>
        <div>
          <p className="text-base font-semibold text-white">{energyScreen.weeklyInsight}</p>
          <p className="mt-0.5 text-sm text-navy-200">A nice drop — keep it up and you may see it reflected in next month's bill.</p>
        </div>
      </div>
    </div>
  );
}
