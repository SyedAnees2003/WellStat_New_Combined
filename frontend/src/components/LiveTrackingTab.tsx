import { useEffect, useState, useRef, useCallback } from 'react';
import {
  Camera,
  Radio,
  TrendingUp,
  Activity,
  Video,
  RefreshCw,
  Wifi,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { api, API_BASE, ApiError } from '@/api';
import type { FootfallLive, LiveCameraResponse } from '@/types';

interface LiveTrackingTabProps {
  footfallLive: FootfallLive | null;
}

function formatINRShort(amount: number): string {
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}K`;
  return `₹${amount.toFixed(0)}`;
}

const POLL_MS = 5_000;

export function LiveTrackingTab({ footfallLive }: LiveTrackingTabProps) {
  return (
    <div className="flex h-full gap-4 fade-in">
      <div className="flex w-1/2 flex-col">
        <VideoFootfallPanel data={footfallLive} />
      </div>
      <div className="flex w-1/2 flex-col">
        <LiveCameraPanel />
      </div>
    </div>
  );
}

function VideoFootfallPanel({ data }: { data: FootfallLive | null }) {
  const chartData = (data?.data ?? [])
    .slice()
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    .map((d) => ({ timestamp: d.timestamp, person_count: d.person_count }));

  const peak = data?.peak ?? 0;
  const average = data?.average ?? 0;
  const count = data?.count ?? 0;
  const zone = (data?.zone ?? 'MAIN_ENTRANCE').replace(/_/g, ' ');

  return (
    <div className="flex h-full flex-col rounded-2xl border border-navy-700/60 bg-navy-900/60 p-4 backdrop-blur">
      <div className="mb-3 flex items-center gap-2">
        <Video className="h-5 w-5 text-teal" />
        <h2 className="text-sm font-semibold tracking-wide text-slate-200">
          Occupancy Over Time — MAIN ENTRANCE
        </h2>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
          <TrendingUp className="h-3.5 w-3.5" />
          Peak: {peak}
        </span>
        <span className="flex items-center gap-1.5 rounded-lg border border-teal/30 bg-teal/10 px-2.5 py-1 text-[11px] font-medium text-teal-300">
          <Activity className="h-3.5 w-3.5" />
          Avg: {average}
        </span>
      </div>

      <div className="min-h-0 flex-1">
        {chartData.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <div className="space-y-2">
              <div className="h-4 w-48 animate-pulse rounded bg-navy-700/50" />
              <div className="h-4 w-36 animate-pulse rounded bg-navy-700/40" />
            </div>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 5, right: 8, bottom: 4, left: -18 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#244264" vertical={false} />
              <XAxis
                dataKey="timestamp"
                name="Time"
                tick={{ fill: '#7A8CA0', fontSize: 9 }}
                tickLine={false}
                axisLine={{ stroke: '#244264' }}
                minTickGap={8}
                tickFormatter={(value) => {
                  try {
                    return new Date(value).toLocaleTimeString(
                      'en-IN', {hour:'2-digit', minute:'2-digit', hour12:true}
                    );
                  } catch { return value; }
                }}
                label={{ value: 'Time', position: 'insideBottom', offset: -2, style: { fill: '#7A8CA0', fontSize: 10 } }}
              />
              <YAxis
                dataKey="person_count"
                domain={[0, 'auto']}
                tick={{ fill: '#7A8CA0', fontSize: 9 }}
                tickLine={false}
                axisLine={{ stroke: '#244264' }}
                width={40}
                label={{ value: 'People Count', angle: -90, position: 'insideLeft', style: { fill: '#7A8CA0', fontSize: 10 } }}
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
                labelFormatter={(v) => {
                  try {
                    return `Time: ${new Date(v).toLocaleTimeString('en-IN', {hour:'2-digit', minute:'2-digit', hour12:true})}`;
                  } catch { return `Time: ${v}`; }
                }}
                formatter={(v) => [`People: ${v}`, '']}
                cursor={{ fill: 'rgba(40,181,200,0.08)' }}
              />
              <Bar dataKey="person_count" fill="#28B5C8" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      <p className="mt-2 text-[11px] text-slate-500">
        People count per 15-minute interval
      </p>
    </div>
  );
}

function LiveCameraPanel() {
  const [subTab, setSubTab] = useState<'count' | 'feed'>('count');
  const [cameraData, setCameraData] = useState<LiveCameraResponse | null>(null);
  const [cameraError, setCameraError] = useState(false);
  const [lastPoll, setLastPoll] = useState<Date>(new Date());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const poll = useCallback(async () => {
    try {
      const data = await api.liveCamera();
      setCameraData(data);
      setCameraError(false);
      setLastPoll(new Date());
    } catch {
      setCameraError(true);
    }
  }, []);

  useEffect(() => {
    poll();
    timerRef.current = setInterval(poll, POLL_MS);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [poll]);

  const isOffline = cameraError || cameraData?.status === 'offline';
  const secondsAgo = Math.round((Date.now() - lastPoll.getTime()) / 1000);

  return (
    <div className="flex h-full flex-col rounded-2xl border border-navy-700/60 bg-navy-900/60 p-4 backdrop-blur">
      <div className="mb-3 flex items-center gap-2">
        <Camera className="h-5 w-5 text-teal" />
        <h2 className="text-sm font-semibold tracking-wide text-slate-200">
          Live Camera Feed
        </h2>
        <div className="ml-auto flex gap-1">
          <button
            onClick={() => setSubTab('count')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-all ${
              subTab === 'count'
                ? 'bg-teal/15 text-teal-300 border border-teal/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            Live Count
          </button>
          <button
            onClick={() => setSubTab('feed')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-all ${
              subTab === 'feed'
                ? 'bg-teal/15 text-teal-300 border border-teal/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Video className="h-3.5 w-3.5" />
            Video Feed
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto scrollbar-thin">
        {subTab === 'count' ? (
          <LiveCountView
            data={cameraData}
            isOffline={isOffline}
            secondsAgo={secondsAgo}
            onRetry={poll}
          />
        ) : (
          <VideoFeedView />
        )}
      </div>
    </div>
  );
}

function LiveCountView({
  data,
  isOffline,
  secondsAgo,
  onRetry,
}: {
  data: LiveCameraResponse | null;
  isOffline: boolean;
  secondsAgo: number;
  onRetry: () => void;
}) {
  if (isOffline) {
    return (
      <div className="flex h-full flex-col items-center justify-center rounded-xl border border-red-500/20 bg-navy-950/50 p-6 text-center">
        <div className="mb-3 flex items-center gap-2">
          <span className="red-pulse-dot h-3 w-3 rounded-full bg-red-500" />
          <span className="text-sm font-semibold text-red-400">Camera Offline</span>
        </div>
        <p className="text-[11px] text-slate-500">
          Run live_tracker.py on the camera laptop
        </p>
        <p className="mt-1 text-[11px] text-slate-500">
          or connect CCTV via Ethernet
        </p>
        <button
          onClick={onRetry}
          className="mt-4 flex items-center gap-1.5 rounded-lg border border-teal/30 bg-teal/10 px-3 py-1.5 text-[11px] font-medium text-teal-300 transition-colors hover:bg-teal/20"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  const cameras = data?.cameras ?? {};
  const cameraEntries = Object.entries(cameras);

  return (
    <div className="fade-in">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-baseline gap-2">
          <span className="text-4xl font-bold text-teal-300">
            {data?.total ?? 0}
          </span>
          <span className="text-[11px] text-slate-400">Total People Detected</span>
        </div>
        <span className="flex items-center gap-1 rounded-lg border border-teal/20 bg-teal/5 px-2 py-1 text-[10px] text-slate-400">
          <RefreshCw className="h-3 w-3 text-teal-400" />
          Updated {secondsAgo}s ago
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {cameraEntries.length === 0 ? (
          <p className="col-span-full py-4 text-center text-xs text-slate-500">
            No cameras reporting
          </p>
        ) : (
          cameraEntries.map(([name, info]) => (
            <div
              key={name}
              className="rounded-xl border border-navy-700/50 bg-navy-950/50 p-3"
            >
              <div className="flex items-center gap-2">
                <Camera className="h-3.5 w-3.5 text-slate-400" />
                <span className="text-xs font-medium text-slate-200">{name}</span>
                <span className="ml-auto flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
                  <Wifi className="h-2.5 w-2.5" />
                  LIVE
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-teal-300">{info.count}</span>
                <span className="text-[10px] text-slate-500">people</span>
              </div>
              <div className="mt-1 text-[10px] text-slate-500">
                {info.zone} · {new Date(info.timestamp).toLocaleTimeString('en-US', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function VideoFeedView() {
  const [streamKey, setStreamKey] = useState(Date.now());
  const [streamLoaded, setStreamLoaded] = useState(false);
  const [streamError, setStreamError] = useState(false);
  const [useFallback, setUseFallback] = useState(false);

  const primaryUrl = import.meta.env.VITE_LIVE_TRACKER_URL || 'http://localhost:5002/stream';
  const fallbackUrl = `${API_BASE}/api/video/stream`;
  const currentStreamUrl = useFallback ? fallbackUrl : primaryUrl;

  useEffect(() => {
    setStreamLoaded(false);
    setStreamError(false);
    const timer = setTimeout(() => {
      if (!streamLoaded) {
        if (!useFallback) {
          console.warn('[VideoFeed] Primary stream response slow, trying backend stream...');
          setUseFallback(true);
        } else {
          setStreamError(true);
        }
      }
    }, 10000);
    return () => clearTimeout(timer);
  }, [streamKey, useFallback]);

  const handleStreamError = () => {
    if (!useFallback) {
      console.warn('[VideoFeed] Primary stream failed, trying backend stream...');
      setUseFallback(true);
      setStreamKey(Date.now());
    } else {
      setStreamError(true);
    }
  };

  return (
    <div className="fade-in flex h-full flex-col">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] text-slate-400">
          Source: <strong className="text-teal-300">{useFallback ? 'Backend Stream (Port 5001 / Cloud)' : 'Live Tracker (Port 5002)'}</strong>
        </span>
        <button
          onClick={() => {
            setUseFallback(!useFallback);
            setStreamKey(Date.now());
            setStreamLoaded(false);
            setStreamError(false);
          }}
          className="rounded border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[10px] text-teal-300 transition-colors hover:bg-teal-500/20"
        >
          Switch to {useFallback ? 'Live Tracker (5002)' : 'Backend Stream (API)'}
        </button>
      </div>

      <div
        style={{
          position: 'relative',
          width: '100%',
          minHeight: '380px',
          background: '#000',
          borderRadius: '8px',
          overflow: 'hidden',
        }}
      >
        <img
          key={`${streamKey}-${useFallback ? 'fallback' : 'primary'}`}
          src={currentStreamUrl}
          style={{
            width: '100%',
            height: 'auto',
            display: 'block',
            opacity: streamLoaded ? 1 : 0,
            transition: 'opacity 0.5s',
          }}
          onLoad={() => {
            setStreamLoaded(true);
            setStreamError(false);
          }}
          onError={handleStreamError}
          alt="YOLO detection stream"
        />

        {!streamLoaded && !streamError && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '12px',
              color: '#28B5C8',
            }}
          >
            <div
              style={{
                width: '32px',
                height: '32px',
                border: '3px solid #28B5C8',
                borderTopColor: 'transparent',
                borderRadius: '50%',
                animation: 'spin 1s linear infinite',
              }}
            />
            <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
            <span style={{ fontSize: '13px' }}>
              {useFallback ? 'Connecting to backend video stream...' : 'Connecting to live camera tracker (port 5002)...'}
            </span>
          </div>
        )}

        {streamError && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '12px',
              padding: '24px',
              textAlign: 'center',
              background: 'rgba(15, 23, 42, 0.9)',
            }}
          >
            <span style={{ fontSize: '13px', color: '#94a3b8' }}>
              Stream unavailable — run <code className="text-teal-300">python main.py</code> or <code className="text-teal-300">python live_tracker.py</code> locally, or wait for Render cloud backend cold start.
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setStreamKey(Date.now());
                  setStreamLoaded(false);
                  setStreamError(false);
                }}
                style={{
                  padding: '8px 16px',
                  background: 'transparent',
                  border: '1px solid #28B5C8',
                  color: '#28B5C8',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '13px',
                }}
              >
                ↺ Retry Stream
              </button>
              <button
                onClick={() => {
                  setUseFallback(!useFallback);
                  setStreamKey(Date.now());
                  setStreamLoaded(false);
                  setStreamError(false);
                }}
                style={{
                  padding: '8px 16px',
                  background: 'rgba(40,181,200,0.15)',
                  border: '1px solid rgba(40,181,200,0.4)',
                  color: '#5eead4',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '13px',
                }}
              >
                Try {useFallback ? 'Port 5002 Stream' : 'Backend Stream'}
              </button>
            </div>
          </div>
        )}
      </div>

      <p className="mt-2 text-[11px] text-slate-500">
        Streaming with YOLO person detection ({useFallback ? 'Backend Stream' : 'Live Camera Tracker'})
      </p>
    </div>
  );
}
