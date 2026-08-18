import { useEffect, useState, useCallback } from 'react';
import {
  ComposedChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Cell,
} from 'recharts';
import { CalendarClock, AlertTriangle } from 'lucide-react';
import { api, ApiError } from '@/api';
import type { EmsWeekForecastDay } from '@/types';

const POLL_MS = 60_000;

const RISK_COLORS: Record<EmsWeekForecastDay['risk_level'], string> = {
  HIGH: '#E24B4A',
  MODERATE: '#EF9F27',
  LOW: '#1D9E75',
};

interface ChartRow {
  day_label: string;
  predicted_peak_kw: number;
  risk_level: EmsWeekForecastDay['risk_level'];
  predicted_peak_time: string;
  event_notes: string;
}

function CustomTooltip({ active, payload }: {
  active?: boolean;
  payload?: Array<{ payload: ChartRow }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const d = payload[0].payload;
  const riskColor = RISK_COLORS[d.risk_level];
  return (
    <div className="rounded-lg border border-navy-700 bg-navy-950/95 px-3 py-2 text-[11px] shadow-xl">
      <div className="mb-1 font-semibold text-slate-200">{d.day_label}</div>
      <div className="flex items-center gap-1.5 text-slate-300">
        <span>Predicted peak:</span>
        <span className="font-semibold" style={{ color: riskColor }}>
          {d.predicted_peak_kw} kW
        </span>
      </div>
      <div className="text-slate-400">Peak time: {d.predicted_peak_time}</div>
      <div className="flex items-center gap-1.5">
        <span className="text-slate-400">Risk:</span>
        <span className="font-semibold" style={{ color: riskColor }}>
          {d.risk_level}
        </span>
      </div>
      {d.event_notes && (
        <div className="mt-1 max-w-[220px] border-t border-navy-700/60 pt-1 text-[10px] italic text-slate-500">
          {d.event_notes}
        </div>
      )}
    </div>
  );
}

export function LoadForecastPanel() {
  const [forecast, setForecast] = useState<EmsWeekForecastDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const poll = useCallback(async () => {
    try {
      const data = await api.emsForecastWeek();
      setForecast(data ?? []);
      setError(false);
      setLoading(false);
    } catch (e) {
      if (e instanceof ApiError || e instanceof Error) {
        setError(true);
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    poll();
    const id = setInterval(poll, POLL_MS);
    return () => clearInterval(id);
  }, [poll]);

  const chartData: ChartRow[] = forecast.map((d) => ({
    day_label: d.day_label,
    predicted_peak_kw: d.predicted_peak_kw,
    risk_level: d.risk_level,
    predicted_peak_time: d.predicted_peak_time,
    event_notes: d.event_notes,
  }));

  const highRiskCount = forecast.filter((d) => d.risk_level === 'HIGH').length;

  return (
    <div className="rounded-2xl border border-navy-700/60 bg-navy-900/60 p-3 backdrop-blur">
      <div className="mb-1 flex items-center gap-2">
        <CalendarClock className="h-4 w-4 text-teal" />
        <h3 className="text-xs font-semibold tracking-wide text-slate-200">
          7-Day Load Forecast
        </h3>
        <span className="ml-auto text-[10px] text-slate-500">auto-refresh 60s</span>
      </div>
      <p className="mb-2 text-[10px] text-slate-500">
        Predicted peak load per day — calendar aware
      </p>

      {loading ? (
        <p className="py-6 text-center text-[11px] text-slate-500">Loading forecast...</p>
      ) : error ? (
        <div className="flex flex-col items-center py-4 text-center">
          <AlertTriangle className="mb-2 h-6 w-6 text-red-400" />
          <p className="text-[11px] text-slate-500">Forecast API offline</p>
        </div>
      ) : chartData.length === 0 ? (
        <p className="py-6 text-center text-[11px] text-slate-500">No forecast data</p>
      ) : (
        <>
          <div style={{ height: 180 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#244264" vertical={false} />
                <XAxis
                  dataKey="day_label"
                  tick={{ fill: '#7A8CA0', fontSize: 10 }}
                  tickLine={false}
                  axisLine={{ stroke: '#244264' }}
                />
                <YAxis
                  domain={[0, 500]}
                  tick={{ fill: '#7A8CA0', fontSize: 9 }}
                  tickLine={false}
                  axisLine={{ stroke: '#244264' }}
                  width={38}
                  unit="kW"
                />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(40,181,200,0.08)' }} />
                <ReferenceLine
                  y={500}
                  stroke="#E24B4A"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Sanctioned Limit 500kW',
                    position: 'right',
                    fill: '#E24B4A',
                    fontSize: 9,
                  }}
                />
                <ReferenceLine
                  y={400}
                  stroke="#EF9F27"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Warning 80%',
                    position: 'right',
                    fill: '#EF9F27',
                    fontSize: 9,
                  }}
                />
                <Bar dataKey="predicted_peak_kw" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  {chartData.map((d, i) => (
                    <Cell key={`cell-${i}`} fill={RISK_COLORS[d.risk_level]} />
                  ))}
                </Bar>
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-2 flex flex-wrap gap-2">
            <span className="rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1 text-[10px] font-medium text-red-300">
              HIGH risk days: {highRiskCount}
            </span>
            <span className="rounded-lg border border-navy-700/60 bg-navy-950/40 px-2 py-1 text-[10px] text-slate-400">
              Sanctioned limit: 500 kW
            </span>
            <span className="rounded-lg border border-navy-700/60 bg-navy-950/40 px-2 py-1 text-[10px] italic text-slate-500">
              Forecast based on: historical patterns + calendar
            </span>
          </div>
        </>
      )}
    </div>
  );
}
