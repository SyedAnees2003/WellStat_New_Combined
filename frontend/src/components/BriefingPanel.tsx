import { useMemo } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Sunrise, FileText } from 'lucide-react';
import type { Briefing, FootfallReading, EmsForecast } from '@/types';
import { formatDateTime, formatTime } from '@/utils';

interface BriefingPanelProps {
  briefing: Briefing | null;
  footfall: FootfallReading[];
  forecast: EmsForecast | null;
}

export function BriefingPanel({ briefing, footfall, forecast }: BriefingPanelProps) {
  const chartData = useMemo(() => {
    const sorted = [...footfall].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
    );
    return sorted.map((r) => ({
      time: formatTime(r.timestamp),
      count: r.person_count,
      zone: r.zone,
    }));
  }, [footfall]);

  const peak = useMemo(() => {
    if (chartData.length === 0) return 0;
    return Math.max(...chartData.map((d) => d.count));
  }, [chartData]);

  const riskBadge =
    forecast?.risk_level === 'high' || forecast?.risk_level === 'critical'
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
      : forecast?.risk_level === 'elevated'
        ? 'bg-teal/10 text-teal-300 border-teal/30'
        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';

  return (
    <div className="flex h-full gap-3">
      <div className="flex w-1/2 flex-col rounded-2xl border border-navy-700/60 bg-navy-900/60 p-4 backdrop-blur">
        <div className="mb-2 flex items-center gap-2">
          <Sunrise className="h-5 w-5 text-teal" />
          <h2 className="text-sm font-semibold tracking-wide text-slate-200">
            Morning Briefing
          </h2>
          <span className="ml-auto text-[10px] text-slate-500">
            {formatDateTime(briefing?.generated_at)}
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin pr-1">
          {briefing?.briefing ? (
            <div className="whitespace-pre-wrap rounded-lg border border-navy-700/40 bg-navy-950/40 p-3 text-xs leading-relaxed text-slate-300">
              {briefing.briefing}
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-slate-500">
              No briefing available
            </p>
          )}
          {forecast && (
            <div className="mt-2 rounded-lg border border-navy-700/40 bg-navy-950/40 p-3">
              <div className="flex items-center gap-2">
                <FileText className="h-3.5 w-3.5 text-teal" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Energy Forecast
                </span>
                <span
                  className={`ml-auto rounded border px-1.5 py-0.5 text-[10px] font-medium ${riskBadge}`}
                >
                  {forecast.risk_level}
                </span>
              </div>
              <div className="mt-1.5 text-[11px] text-slate-300">
                Peak {forecast.predicted_peak_kw?.toFixed(1)} kW at{' '}
                {formatTime(forecast.predicted_peak_time)}
              </div>
              {forecast.recommended_action && (
                <div className="mt-1 text-[11px] text-teal-400/90">
                  → {forecast.recommended_action}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex w-1/2 flex-col rounded-2xl border border-navy-700/60 bg-navy-900/60 p-4 backdrop-blur">
        <div className="mb-2 flex items-center gap-2">
          <h2 className="text-sm font-semibold tracking-wide text-slate-200">
            Occupancy Footfall
          </h2>
          <span className="ml-auto text-[10px] text-slate-500">
            peak {peak} · {chartData.length} pts
          </span>
        </div>
        <div className="min-h-0 flex-1">
          {chartData.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No footfall data</p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 5, right: 8, bottom: 0, left: -20 }}>
                <defs>
                  <linearGradient id="footfallFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#28B5C8" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#28B5C8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#244264" vertical={false} />
                <XAxis
                  dataKey="time"
                  tick={{ fill: '#7A8CA0', fontSize: 9 }}
                  tickLine={false}
                  axisLine={{ stroke: '#244264' }}
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fill: '#7A8CA0', fontSize: 9 }}
                  tickLine={false}
                  axisLine={{ stroke: '#244264' }}
                  width={32}
                />
                <Tooltip
                  contentStyle={{
                    background: '#13263A',
                    border: '1px solid #244264',
                    borderRadius: 8,
                    fontSize: 11,
                    color: '#e6edf3',
                  }}
                  labelStyle={{ color: '#7A8CA0' }}
                />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke="#28B5C8"
                  strokeWidth={2}
                  fill="url(#footfallFill)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}
