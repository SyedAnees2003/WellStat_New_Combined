import { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { Video, TrendingUp, Activity, Cpu } from 'lucide-react';
import type { FootfallLive } from '@/types';

interface FootfallLivePanelProps {
  data: FootfallLive | null;
}

export function FootfallLivePanel({ data }: FootfallLivePanelProps) {
  const chartData = useMemo(
    () =>
      (data?.data ?? [])
        .slice()
        .sort((a, b) => a.frame - b.frame)
        .map((d) => ({
          frame: d.frame,
          person_count: d.person_count,
        })),
    [data],
  );

  const peak = data?.peak ?? 0;
  const average = data?.average ?? 0;
  const count = data?.count ?? 0;
  const source = data?.source ?? '—';
  const zone = (data?.zone ?? 'MAIN_ENTRANCE').replace(/_/g, ' ');

  const maxFrame = useMemo(
    () => chartData.reduce((m, d) => Math.max(m, d.frame), 0),
    [chartData],
  );

  return (
    <div className="flex h-full flex-col rounded-2xl border border-navy-700/60 bg-navy-900/60 p-4 backdrop-blur">
      <div className="mb-2 flex items-center gap-2">
        <Video className="h-5 w-5 text-teal" />
        <h2 className="text-sm font-semibold tracking-wide text-slate-200">
          Video Footfall — {zone}{' '}
          <span className="text-teal-400">(YOLOv8 Real Detection)</span>
        </h2>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
          <TrendingUp className="h-3.5 w-3.5" />
          Peak: {peak} people
        </span>
        <span className="flex items-center gap-1.5 rounded-lg border border-teal/30 bg-teal/10 px-2.5 py-1 text-[11px] font-medium text-teal-300">
          <Activity className="h-3.5 w-3.5" />
          Average: {average} people
        </span>
        <span className="flex items-center gap-1.5 rounded-lg border border-teal/30 bg-teal/10 px-2.5 py-1 text-[11px] font-medium text-teal-300">
          <Cpu className="h-3.5 w-3.5" />
          Source: {source}
        </span>
      </div>

      <div className="min-h-0 flex-1">
        {chartData.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No live footfall data
          </p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 5, right: 8, bottom: 0, left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#244264" vertical={false} />
              <XAxis
                dataKey="frame"
                tick={{ fill: '#7A8CA0', fontSize: 9 }}
                tickLine={false}
                axisLine={{ stroke: '#244264' }}
                minTickGap={8}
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
                labelFormatter={(v) => `Frame ${v}`}
                cursor={{ fill: 'rgba(40,181,200,0.08)' }}
              />
              <Bar dataKey="person_count" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                {chartData.map((d) => (
                  <Cell key={`c-${d.frame}`} fill={d.person_count >= peak ? '#3FC9DA' : '#28B5C8'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      <p className="mt-2 text-[11px] text-slate-500">
        Processed from sample_video.mp4 — {count} samples from {maxFrame} frames
      </p>
    </div>
  );
}
