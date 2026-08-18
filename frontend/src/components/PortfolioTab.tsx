import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Building2,
  MapPin,
  AlertCircle,
  RefreshCw,
  Activity,
  AlertTriangle,
  Cpu,
  ArrowRight,
} from 'lucide-react';
import { api, ApiError } from '@/api';
import type { Building } from '@/types';
import { displayTenantName, formatDateTime } from '@/utils';

const POLL_MS = 60_000;

function scoreColor(score: number): string {
  if (score >= 75) return '#1D9E75';
  if (score >= 50) return '#EF9F27';
  return '#E24B4A';
}

function statusBadge(status: string): { label: string; cls: string } {
  if (status === 'critical' || status === 'Critical') {
    return { label: 'Critical', cls: 'bg-red-500/15 text-red-300 border-red-500/30' };
  }
  if (status === 'warning' || status === 'at_risk' || status === 'At Risk') {
    return { label: 'At Risk', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' };
  }
  return { label: 'Healthy', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' };
}

function loadColor(pct: number): string {
  if (pct > 80) return '#E24B4A';
  if (pct >= 60) return '#EF9F27';
  return '#1D9E75';
}

const CITY_EMOJI: Record<string, string> = {
  Hosur: '🏭',
  Chennai: '🏢',
  Bangalore: '🏙️',
};

function cityEmoji(city: string): string {
  return CITY_EMOJI[city] ?? '🏢';
}

export function PortfolioTab({ onSelectBuilding }: { onSelectBuilding: (b: Building) => void }) {
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const poll = useCallback(async () => {
    try {
      const data = await api.buildings();
      setBuildings(data ?? []);
      setError(false);
      setLoading(false);
      setLastUpdated(new Date());
    } catch (e) {
      if (e instanceof ApiError || e instanceof Error) {
        setError(true);
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    poll();
    timerRef.current = setInterval(poll, POLL_MS);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [poll]);

  const totalBuildings = buildings.length;
  const onlineCount = buildings.filter((b) => b.status === 'online').length;
  const totalAlerts = buildings.reduce((s, b) => s + (b.active_alerts ?? 0), 0);
  const totalCritical = buildings.reduce((s, b) => s + (b.critical_alerts ?? 0), 0);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center fade-in">
        <div className="space-y-3">
          <div className="h-6 w-48 animate-pulse rounded bg-navy-700/50" />
          <div className="h-32 w-full animate-pulse rounded bg-navy-700/40" />
          <div className="h-32 w-full animate-pulse rounded bg-navy-700/30" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center fade-in">
        <AlertCircle className="mb-3 h-10 w-10 text-red-400" />
        <p className="text-sm text-slate-300">API offline</p>
        <button
          onClick={poll}
          className="mt-4 flex items-center gap-1.5 rounded-lg border border-teal/30 bg-teal/10 px-3 py-1.5 text-[11px] font-medium text-teal-300 transition-colors hover:bg-teal/20"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto scrollbar-thin fade-in pr-1">
      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryStat
          icon={<Building2 className="h-4 w-4 text-teal" />}
          label="Total Buildings"
          value={totalBuildings}
          color="text-teal-300"
        />
        <SummaryStat
          icon={<Activity className="h-4 w-4 text-emerald-400" />}
          label="Online"
          value={onlineCount}
          color="text-emerald-300"
        />
        <SummaryStat
          icon={<AlertTriangle className="h-4 w-4 text-amber-400" />}
          label="Total Alerts"
          value={totalAlerts}
          color="text-amber-300"
        />
        <SummaryStat
          icon={<AlertCircle className="h-4 w-4 text-red-400" />}
          label="Critical Alerts"
          value={totalCritical}
          color={totalCritical > 0 ? 'text-red-400' : 'text-slate-300'}
        />
      </div>

      {/* Building Cards Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {buildings.length === 0 && (
          <p className="col-span-full py-8 text-center text-xs text-slate-500">
            No buildings data
          </p>
        )}
        {buildings.map((b) => {
          const sc = scoreColor(b.health_score);
          const badge = statusBadge(b.health_status || b.status);
          const lc = loadColor(b.load_pct);
          const isCritical = b.critical_alerts > 0;

          return (
            <div
              key={b.building_id}
              onClick={() => onSelectBuilding(b)}
              className="group relative cursor-pointer overflow-hidden rounded-2xl border bg-[#0F2033] backdrop-blur transition-all duration-200 hover:scale-[1.02] hover:border-teal/50"
              style={{ borderLeft: `3px solid ${sc}` }}
            >
              {/* Top color bar */}
              <div className="h-1.5 w-full" style={{ background: sc }} />

              <div className="p-4">
                {/* Alert indicator */}
                <div className="absolute right-3 top-4 flex items-center gap-1.5">
                  {isCritical ? (
                    <span className="flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5">
                      <span className="relative flex h-2 w-2">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
                      </span>
                      <span className="text-[10px] font-semibold text-red-300">{b.critical_alerts}</span>
                    </span>
                  ) : b.active_alerts > 0 ? (
                    <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5">
                      <span className="h-2 w-2 rounded-full bg-amber-400" />
                      <span className="text-[10px] font-semibold text-amber-300">{b.active_alerts}</span>
                    </span>
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  )}
                </div>

                {/* Name + city emoji */}
                <div className="mb-1 flex items-center gap-1.5">
                  <span className="text-base">{cityEmoji(b.city)}</span>
                  <h3 className="text-base font-bold text-slate-100">{displayTenantName(b.name)}</h3>
                </div>
                <p className="text-[11px] text-slate-500">{displayTenantName(b.client)}</p>

                {/* City */}
                <div className="mb-3 mt-1 flex items-center gap-1 text-[11px] text-slate-400">
                  <MapPin className="h-3 w-3 text-teal/70" />
                  {b.city}
                </div>

                {/* Health score + status badge */}
                <div className="mb-3 flex items-center gap-3">
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-bold" style={{ color: sc }}>
                      {b.health_score}
                    </span>
                    <span className="text-[10px] text-slate-500">/ 100</span>
                  </div>
                  <span
                    className={`ml-auto rounded border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                </div>

                {/* Stats row */}
                <div className="mb-3 text-[11px] text-slate-400">
                  {b.floors} floors · {b.total_devices} devices ·{' '}
                  {b.occupancy} people
                </div>

                {/* Load bar */}
                <div className="mb-3">
                  <div className="mb-1 flex items-center justify-between text-[10px]">
                    <span className="text-slate-500">Load</span>
                    <span style={{ color: lc }}>{b.load_pct.toFixed(0)}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-navy-700/40">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${b.load_pct}%`, background: lc }}
                    />
                  </div>
                </div>

                {/* Alerts row */}
                <div className="mb-3 flex items-center gap-3 text-[11px]">
                  <span
                    className={
                      b.active_alerts > 0 ? 'text-amber-400' : 'text-slate-500'
                    }
                  >
                    {b.active_alerts} alerts
                  </span>
                  <span
                    className={
                      b.critical_alerts > 0 ? 'text-red-400' : 'text-slate-500'
                    }
                  >
                    {b.critical_alerts} critical
                  </span>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between border-t border-navy-700/40 pt-2">
                  <span className="flex items-center gap-1 text-[10px] text-teal-400">
                    <Cpu className="h-3 w-3" />
                    {b.agents_running} agents running
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {formatDateTime(b.last_updated)}
                  </span>
                </div>

                {/* View Control Room link */}
                <div
                  className="mt-2 flex items-center gap-1 text-[12px] font-medium opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                  style={{ color: '#28B5C8' }}
                >
                  View Control Room
                  <ArrowRight className="h-3 w-3" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Note */}
      <div className="shrink-0 rounded-xl border border-navy-700/40 bg-navy-900/40 p-3">
        <p className="text-[11px] leading-relaxed text-slate-500">
          Multi-building hub architecture — each building runs independent agents
          reporting to this central dashboard. Production: buildings POST data
          every 5 minutes.
        </p>
      </div>

      {/* Last updated */}
      <div className="shrink-0 text-right text-[10px] text-slate-500">
        Last updated: {lastUpdated.toLocaleTimeString('en-US', { hour12: false })}
      </div>
    </div>
  );
}

function SummaryStat({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div className="rounded-2xl border border-navy-700/60 bg-[#0F2033] p-3 backdrop-blur">
      <div className="mb-1 flex items-center gap-1.5">
        {icon}
        <span className="text-[10px] uppercase tracking-wider text-slate-500">
          {label}
        </span>
      </div>
      <span className={`text-2xl font-bold ${color}`}>{value}</span>
    </div>
  );
}
