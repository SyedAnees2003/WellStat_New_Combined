import { useMemo } from 'react';
import { Radio, ShieldOff, Link2, Flame } from 'lucide-react';
import type { Alert, Correlation, OccupancyWasteAlert } from '@/types';
import { severityColor, relativeTime, formatTime } from '@/utils';

interface FeedItem {
  id: string;
  kind: 'alert' | 'correlation' | 'waste';
  severity: string;
  suppressed?: boolean;
  timestamp?: string;
  source: string;
  message: string;
  action?: string;
  wasteInr?: number;
  floor?: number;
}

interface ActivityFeedProps {
  alerts: Alert[];
  correlations: Correlation[];
  wasteAlerts: OccupancyWasteAlert[];
  lastUpdated: Date;
}

export function ActivityFeed({ alerts, correlations, wasteAlerts, lastUpdated }: ActivityFeedProps) {
  const items = useMemo<FeedItem[]>(() => {
    const alertItems: FeedItem[] = (alerts ?? []).map((a, i) => ({
      id: `a-${i}-${a.timestamp}-${a.type}`,
      kind: 'alert',
      severity: a.severity,
      suppressed: a.suppressed,
      timestamp: a.timestamp,
      source: a.type || 'system',
      message: a.message,
      action: a.action,
    }));
    const corrItems: FeedItem[] = (correlations ?? []).map((c, i) => ({
      id: `c-${i}-${c.description}`,
      kind: 'correlation',
      severity: c.severity ?? 'info',
      timestamp: c.timestamp,
      source: c.domains || 'correlation',
      message: c.description,
      action: undefined,
    }));
    const wasteItems: FeedItem[] = (wasteAlerts ?? []).map((w, i) => ({
      id: `w-${i}-${w.floor}-${w.type}`,
      kind: 'waste',
      severity: 'high',
      timestamp: undefined,
      source: 'occupancy',
      message: w.type,
      action: w.action,
      wasteInr: w.estimated_waste_inr,
      floor: w.floor,
    }));
    const merged = [...alertItems, ...corrItems, ...wasteItems];
    merged.sort((a, b) => {
      const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return tb - ta;
    });
    return merged;
  }, [alerts, correlations, wasteAlerts]);

  return (
    <div className="flex h-full flex-col rounded-2xl border border-navy-700/60 bg-navy-900/60 p-4 backdrop-blur">
      <div className="mb-2 flex items-center gap-2">
        <Radio className="h-5 w-5 text-teal" />
        <h2 className="text-sm font-semibold tracking-wide text-slate-200">
          Agent Activity Feed
        </h2>
        <span className="ml-auto flex items-center gap-1.5 text-[11px] text-slate-500">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 pulse-dot" />
          {items.length} events
        </span>
      </div>

      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto scrollbar-thin pr-1">
        {items.length === 0 && (
          <p className="py-8 text-center text-xs text-slate-500">No recent activity</p>
        )}
        {items.map((item) => {
          const isSupp = item.suppressed;
          const isCorr = item.kind === 'correlation';
          const isWaste = item.kind === 'waste';
          const dot = isWaste
            ? 'bg-orange-500'
            : isCorr
              ? 'bg-violet-400'
              : isSupp
                ? 'bg-slate-600'
                : severityColor(item.severity);
          return (
            <div
              key={item.id}
              className={`flex gap-2.5 rounded-lg border px-3 py-2 transition-colors ${
                isSupp
                  ? 'border-navy-700/30 bg-navy-950/30 opacity-70'
                  : 'border-navy-700/40 bg-navy-950/40 hover:border-teal/30'
              }`}
            >
              <div className="mt-1 flex flex-col items-center gap-1">
                <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
                <span className="text-[9px] uppercase tracking-wider text-slate-600">
                  {isCorr ? 'xlink' : item.severity}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <span className="font-medium text-slate-300">{item.source}</span>
                  <span className="text-slate-600">·</span>
                  <span>{formatTime(item.timestamp)}</span>
                  <span className="text-slate-600">·</span>
                  <span>{relativeTime(lastUpdated, item.timestamp)}</span>
                  {isSupp && (
                    <span className="ml-auto flex items-center gap-1 rounded bg-slate-700/40 px-1.5 py-0.5 text-[9px] font-medium text-slate-400">
                      <ShieldOff className="h-2.5 w-2.5" />
                      Device Fault — Not Air Quality Event
                    </span>
                  )}
                  {isCorr && !isSupp && (
                    <span className="ml-auto flex items-center gap-1 rounded bg-violet-500/15 px-1.5 py-0.5 text-[9px] font-medium text-violet-300">
                      <Link2 className="h-2.5 w-2.5" />
                      Cross-Domain
                    </span>
                  )}
                  {isWaste && (
                    <span className="ml-auto flex items-center gap-1 rounded bg-orange-500/15 px-1.5 py-0.5 text-[9px] font-medium text-orange-300">
                      <Flame className="h-2.5 w-2.5" />
                      OCCUPANCY WASTE — ₹{item.wasteInr?.toLocaleString('en-IN')} today
                    </span>
                  )}
                </div>
                <div
                  className={`mt-0.5 text-xs leading-snug ${
                    isSupp ? 'text-slate-500' : 'text-slate-200'
                  }`}
                >
                  {isWaste
                    ? `Floor ${item.floor} — ${item.message}`
                    : item.message}
                </div>
                {item.action && (
                  <div className="mt-1 flex items-start gap-1 text-[11px] text-teal-400/90">
                    <span className="mt-0.5 text-teal-500">→</span>
                    <span>{item.action}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
