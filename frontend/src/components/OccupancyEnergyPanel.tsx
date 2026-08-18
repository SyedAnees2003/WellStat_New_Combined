import { useEffect, useState, useCallback } from 'react';
import { Users, Zap, TrendingUp, TrendingDown } from 'lucide-react';
import { api, ApiError } from '@/api';
import type { EmsCost, FootfallSummary } from '@/types';

const POLL_MS = 60_000;

const FLOOR_DISTRIBUTION: Record<number, number> = {
  1: 0.3,
  2: 0.25,
  3: 0.2,
  4: 0.15,
  5: 0.1,
};

function formatRs(n: number): string {
  return `Rs ${Math.round(n).toLocaleString('en-IN')}`;
}

interface FloorRow {
  floor: number;
  people: number;
  cost: number;
  costPerPerson: number;
  efficiency: 'Good' | 'Moderate' | 'Poor';
}

function efficiencyFor(costPerPerson: number): FloorRow['efficiency'] {
  if (costPerPerson < 300) return 'Good';
  if (costPerPerson <= 500) return 'Moderate';
  return 'Poor';
}

const EFFICIENCY_STYLES: Record<FloorRow['efficiency'], { dot: string; text: string }> = {
  Good: { dot: 'text-emerald-400', text: 'text-emerald-300' },
  Moderate: { dot: 'text-amber-400', text: 'text-amber-300' },
  Poor: { dot: 'text-red-400', text: 'text-red-300' },
};

export function OccupancyEnergyPanel() {
  const [cost, setCost] = useState<EmsCost | null>(null);
  const [footfall, setFootfall] = useState<FootfallSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const poll = useCallback(async () => {
    try {
      const [c, f] = await Promise.all([api.emsCost(), api.footfallSummary()]);
      setCost(c);
      setFootfall(f);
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

  const rows: FloorRow[] = [];
  if (cost && footfall) {
    const currentOccupancy = footfall.current ?? 0;
    for (const [floorStr, pct] of Object.entries(FLOOR_DISTRIBUTION)) {
      const floor = Number(floorStr);
      const floorCost = cost.per_floor_cost_today[String(floor)] ?? cost.per_floor_cost_today[floor] ?? 0;
      const people = Math.round(currentOccupancy * pct);
      const costPerPerson = people > 0 ? floorCost / people : 0;
      rows.push({
        floor,
        people,
        cost: floorCost,
        costPerPerson,
        efficiency: efficiencyFor(costPerPerson),
      });
    }
  }

  const sorted = [...rows].sort((a, b) => a.costPerPerson - b.costPerPerson);
  const mostEfficient = sorted[0];
  const leastEfficient = sorted[sorted.length - 1];

  return (
    <div className="rounded-2xl border border-navy-700/60 bg-navy-900/60 p-3 backdrop-blur">
      <div className="mb-1 flex items-center gap-2">
        <Users className="h-4 w-4 text-teal" />
        <h3 className="text-xs font-semibold tracking-wide text-slate-200">
          Occupancy vs Energy Efficiency
        </h3>
        <span className="ml-auto text-[10px] text-slate-500">auto-refresh 60s</span>
      </div>
      <p className="mb-2 text-[10px] text-slate-500">
        Cost per person per floor today
      </p>

      {loading ? (
        <p className="py-6 text-center text-[11px] text-slate-500">Loading...</p>
      ) : error || rows.length === 0 ? (
        <div className="flex flex-col items-center py-4 text-center">
          <Zap className="mb-2 h-6 w-6 text-slate-500" />
          <p className="text-[11px] text-slate-500">
            {error ? 'Data API offline' : 'No occupancy data'}
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-hidden rounded-lg border border-navy-700/50">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="border-b border-navy-700/60 bg-navy-950/40 text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="px-2 py-1.5 text-left font-medium">Floor</th>
                  <th className="px-2 py-1.5 text-right font-medium">People</th>
                  <th className="px-2 py-1.5 text-right font-medium">Energy Cost</th>
                  <th className="px-2 py-1.5 text-right font-medium">Cost/Person</th>
                  <th className="px-2 py-1.5 text-left font-medium">Efficiency</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const style = EFFICIENCY_STYLES[r.efficiency];
                  return (
                    <tr
                      key={r.floor}
                      className="border-b border-navy-800/40 last:border-0"
                    >
                      <td className="px-2 py-1.5 font-medium text-slate-300">F{r.floor}</td>
                      <td className="px-2 py-1.5 text-right text-slate-300">{r.people}</td>
                      <td className="px-2 py-1.5 text-right text-slate-300">{formatRs(r.cost)}</td>
                      <td className="px-2 py-1.5 text-right font-semibold text-slate-100">
                        {r.costPerPerson > 0 ? `Rs ${Math.round(r.costPerPerson).toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td className="px-2 py-1.5">
                        <span className={`flex items-center gap-1 ${style.text}`}>
                          <span className={style.dot}>●</span>
                          {r.efficiency}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {mostEfficient && leastEfficient && mostEfficient.floor !== leastEfficient.floor && (
            <div className="mt-2 space-y-1 text-[10px]">
              <div className="flex items-center gap-1.5 text-emerald-300">
                <TrendingDown className="h-3 w-3" />
                <span>
                  Most efficient: Floor {mostEfficient.floor} at Rs {Math.round(mostEfficient.costPerPerson).toLocaleString('en-IN')}/person
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-red-300">
                <TrendingUp className="h-3 w-3" />
                <span>
                  Least efficient: Floor {leastEfficient.floor} at Rs {Math.round(leastEfficient.costPerPerson).toLocaleString('en-IN')}/person — consider reducing HVAC
                </span>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
