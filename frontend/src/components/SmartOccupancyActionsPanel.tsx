import { useState } from 'react';
import { Lightbulb, Check, ChevronDown, ChevronRight, Zap } from 'lucide-react';
import type { OccupancyWasteAlert } from '@/types';

interface SmartOccupancyActionsPanelProps {
  wasteAlerts: OccupancyWasteAlert[];
}

function formatINRShort(amount: number): string {
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}K`;
  return `₹${amount.toFixed(0)}`;
}

interface AlertEntry extends OccupancyWasteAlert {
  _id: string;
}

function alertKey(w: OccupancyWasteAlert, i: number): string {
  return `${w.floor}-${w.type}-${i}`;
}

export function SmartOccupancyActionsPanel({ wasteAlerts }: SmartOccupancyActionsPanelProps) {
  const [acknowledged, setAcknowledged] = useState<Set<string>>(new Set());
  const [showAcknowledged, setShowAcknowledged] = useState(false);

  const entries: AlertEntry[] = (wasteAlerts ?? []).map((w, i) => ({
    ...w,
    _id: alertKey(w, i),
  }));

  const active = entries.filter((e) => !acknowledged.has(e._id));
  const acked = entries.filter((e) => acknowledged.has(e._id));

  const totalSaving = active.reduce((sum, w) => sum + (w.estimated_waste_inr ?? 0), 0);

  function handleAck(id: string) {
    setAcknowledged((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }

  return (
    <div className="rounded-2xl border border-teal/30 bg-navy-900/60 p-4 backdrop-blur">
      <div className="mb-3 flex items-center gap-2">
        <Lightbulb className="h-4 w-4 text-teal" />
        <h3 className="text-xs font-semibold tracking-wide text-slate-200">
          Smart Occupancy Actions
        </h3>
        {active.length > 0 && (
          <span className="ml-auto rounded-lg border border-warning/30 bg-warning/10 px-2 py-0.5 text-[10px] font-medium text-amber-300">
            {active.length} active
          </span>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="flex flex-col items-center py-6 text-center">
          <Check className="mb-2 h-6 w-6 text-emerald-400" />
          <p className="text-[11px] text-slate-400">
            No occupancy-energy mismatches detected right now
          </p>
        </div>
      ) : (
        <>
          {active.length > 0 && (
            <>
              {totalSaving > 0 && (
                <div className="mb-2 flex items-center justify-between rounded-lg border border-navy-700/60 bg-navy-950/40 px-2.5 py-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500">
                    Est. savings if resolved
                  </span>
                  <span className="text-sm font-semibold text-teal-300">
                    {formatINRShort(totalSaving)}
                    <span className="ml-1 text-[10px] font-normal text-slate-500">/mo</span>
                  </span>
                </div>
              )}

              <div className="space-y-2">
                {active.map((w) => (
                  <div
                    key={w._id}
                    className="rounded-xl border border-warning/30 bg-navy-950/40 p-2.5 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-warning/15 text-[10px] font-bold text-amber-300">
                          F{w.floor}
                        </span>
                        <span className="text-[11px] font-medium text-slate-200">
                          Floor {w.floor}
                        </span>
                      </div>
                      <span className="flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                        <Zap className="h-3 w-3" />
                        Save {formatINRShort(w.estimated_waste_inr ?? 0)}
                      </span>
                    </div>

                    <p className="mt-1.5 text-[11px] text-slate-400">{w.type}</p>

                    <div className="mt-1.5 flex items-start gap-1 text-[11px] text-teal-400/90">
                      <span className="mt-0.5 text-teal-500">→</span>
                      <span>{w.action}</span>
                    </div>

                    <button
                      onClick={() => handleAck(w._id)}
                      className="mt-2 flex items-center gap-1 rounded-lg border border-navy-700/60 bg-navy-900/60 px-2.5 py-1 text-[10px] font-medium text-slate-400 transition-colors hover:border-teal/40 hover:text-teal-300"
                    >
                      <Check className="h-3 w-3" />
                      Acknowledge
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {acked.length > 0 && (
            <div className="mt-3 border-t border-navy-700/50 pt-2">
              <button
                onClick={() => setShowAcknowledged((v) => !v)}
                className="flex w-full items-center gap-1 text-[10px] font-medium text-slate-500 hover:text-slate-300"
              >
                {showAcknowledged ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
                Acknowledged ({acked.length})
              </button>
              {showAcknowledged && (
                <div className="mt-1.5 space-y-1.5">
                  {acked.map((w) => (
                    <div
                      key={w._id}
                      className="flex items-center justify-between rounded-lg border border-navy-700/40 bg-navy-950/20 px-2.5 py-1.5 opacity-50"
                    >
                      <span className="text-[11px] text-slate-500">
                        Floor {w.floor} — {w.type}
                      </span>
                      <Check className="h-3 w-3 text-emerald-400" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
