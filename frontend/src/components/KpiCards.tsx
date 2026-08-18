import { Activity, Wind, Zap, AlertTriangle, TrendingUp, Gavel } from 'lucide-react';
import type { HealthResponse, EmsCurrent, Device, IaqReading, CivilScore } from '@/types';
import { scoreColor } from '@/utils';

interface KpiCardsProps {
  health: HealthResponse | null;
  ems: EmsCurrent | null;
  devices: Device[];
  iaq: IaqReading[];
  forecastRisk?: string;
  civilScore: CivilScore | null;
}

function Card({
  icon,
  label,
  children,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  accent?: string;
}) {
  return (
    <div className="flex flex-1 flex-col rounded-xl border border-navy-700/60 bg-navy-900/60 p-3 backdrop-blur">
      <div className="mb-1.5 flex items-center gap-1.5">
        <span className={accent ?? 'text-teal'}>{icon}</span>
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
          {label}
        </span>
      </div>
      {children}
    </div>
  );
}

function iaqAverage(readings: IaqReading[]): { status: string; score: number } {
  const active = readings.filter((r) => r.status && r.status.toLowerCase() !== 'offline');
  if (active.length === 0) return { status: '—', score: 0 };
  const statusToScore: Record<string, number> = {
    excellent: 95,
    good: 80,
    fair: 60,
    moderate: 50,
    poor: 30,
    bad: 20,
  };
  let total = 0;
  let counted = 0;
  for (const r of active) {
    const key = r.status.toLowerCase();
    const s = statusToScore[key];
    if (s !== undefined) {
      total += s;
      counted++;
    }
  }
  if (counted === 0) {
    const ok = active.filter(
      (r) => !['fault', 'error', 'alert'].includes(r.status.toLowerCase()),
    ).length;
    return {
      status: ok > active.length / 2 ? 'Good' : 'Check',
      score: Math.round((ok / active.length) * 100),
    };
  }
  const avg = total / counted;
  const label = avg >= 85 ? 'Excellent' : avg >= 70 ? 'Good' : avg >= 50 ? 'Fair' : 'Poor';
  return { status: label, score: Math.round(avg) };
}

export function KpiCards({ health, ems, devices, iaq, forecastRisk, civilScore }: KpiCardsProps) {
  const composite = health?.composite ?? 0;
  const iaqStat = iaqAverage(iaq);
  const pct = ems?.pct_of_limit ?? 0;
  const atRisk = devices.filter(
    (d) => d.color !== 'green' && d.status?.toLowerCase() !== 'healthy',
  ).length;

  const loadColor =
    pct >= 90 ? 'text-red-400' : pct >= 75 ? 'text-amber-400' : 'text-emerald-400';
  const loadBar =
    pct >= 90 ? 'bg-red-500' : pct >= 75 ? 'bg-amber-500' : 'bg-emerald-500';

  const iaqColor =
    iaqStat.score >= 75
      ? 'text-emerald-400'
      : iaqStat.score >= 50
        ? 'text-amber-400'
        : 'text-red-400';

  const forecastBadge =
    forecastRisk === 'high' || forecastRisk === 'critical'
      ? 'text-amber-300'
      : forecastRisk === 'elevated'
        ? 'text-teal-400'
        : 'text-emerald-400';

  const civil = civilScore?.score ?? 0;
  const civilColor =
    civil >= 80 ? 'text-emerald-400' : civil >= 60 ? 'text-amber-400' : 'text-red-400';
  const civilAccent =
    civil >= 80 ? 'text-emerald-400' : civil >= 60 ? 'text-amber-400' : 'text-red-400';

  return (
    <div className="flex h-full gap-3">
      <Card
        icon={<Activity className="h-4 w-4" />}
        label="Building Score"
        accent={scoreColor(composite)}
      >
        <div className="flex items-end gap-1.5">
          <span className={`text-3xl font-bold leading-none ${scoreColor(composite)}`}>
            {composite}
          </span>
          <span className="mb-0.5 text-xs text-slate-500">/100</span>
        </div>
        <div className="mt-1 text-[11px] text-slate-400">
          {health?.status ?? '—'}
        </div>
      </Card>

      <Card icon={<Wind className="h-4 w-4" />} label="Air Quality">
        <div className={`text-2xl font-bold leading-tight ${iaqColor}`}>
          {iaqStat.status}
        </div>
        <div className="mt-1 text-[11px] text-slate-400">
          {iaq.length} sensors active
        </div>
      </Card>

      <Card icon={<Zap className="h-4 w-4" />} label="Load / Limit">
        <div className="flex items-end gap-1.5">
          <span className={`text-3xl font-bold leading-none ${loadColor}`}>
            {Math.round(pct)}
            <span className="text-lg">%</span>
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-navy-700/70">
          <div
            className={`h-full rounded-full transition-all duration-700 ${loadBar}`}
            style={{ width: `${Math.min(100, pct)}%` }}
          />
        </div>
        <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
          <TrendingUp className={`h-3 w-3 ${forecastBadge}`} />
          {ems ? `${ems.current_load_kw.toFixed(1)} kW` : '—'}
        </div>
      </Card>

      <Card
        icon={<AlertTriangle className="h-4 w-4" />}
        label="Devices at Risk"
        accent={atRisk > 0 ? 'text-red-400' : 'text-emerald-400'}
      >
        <div
          className={`text-3xl font-bold leading-none ${
            atRisk > 0 ? 'text-red-400' : 'text-emerald-400'
          }`}
        >
          {atRisk}
        </div>
        <div className="mt-1 text-[11px] text-slate-400">
          of {devices.length} devices
        </div>
      </Card>

      <Card
        icon={<Gavel className="h-4 w-4" />}
        label="Energy Civil Score"
        accent={civilAccent}
      >
        <div className="flex items-end gap-1.5">
          <span className={`text-3xl font-bold leading-none ${civilColor}`}>
            {civil || '—'}
          </span>
          {civil > 0 && <span className="mb-0.5 text-xs text-slate-500">/100</span>}
        </div>
        <div className={`mt-1 text-[11px] ${civilColor}`}>
          {civilScore?.rating ?? '—'}
        </div>
        <div className="text-[10px] text-slate-500">
          {civilScore ? `${civilScore.breaches_this_month} breaches / mo` : ''}
        </div>
      </Card>
    </div>
  );
}
