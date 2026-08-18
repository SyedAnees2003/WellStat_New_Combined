import { Users, Wind, IndianRupee, Receipt, TrendingUp, AlertTriangle, Zap, Cpu, Gauge, Leaf } from 'lucide-react';
import { HealthRing } from '@/components/HealthRing';
import { StatusDot, statusColor } from '@/components/StatusDot';
import { KpiGate } from '@/components/KpiGate';
import { useWellStat } from '@/data/WellStatContext';

const statusLabel: Record<string, string> = {
  healthy: 'Healthy',
  warning: 'Attention',
  fault: 'Needs review',
};

interface StatCardProps {
  icon: typeof Users;
  label: string;
  value: string;
  sub: string;
  status?: 'healthy' | 'warning' | 'fault';
  accent?: boolean;
}

function StatCard({ icon: Icon, label, value, sub, status, accent = false }: StatCardProps) {
  return (
    <div
      className={`group relative flex flex-col gap-3 rounded-2xl p-5 backdrop-blur-sm transition-transform duration-300 hover:-translate-y-0.5 ${
        accent ? 'bg-teal/10 ring-1 ring-teal/25' : 'bg-navy-800/60 ring-1 ring-white/5'
      }`}
    >
      <div className="flex items-center justify-between">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${
            accent ? 'bg-teal/20 text-teal' : 'bg-white/5 text-navy-100'
          }`}
        >
          <Icon className="h-5 w-5" />
        </div>
        {status && (
          <span className="flex items-center gap-1.5 text-xs font-medium text-navy-200">
            <StatusDot status={status} />
            {statusLabel[status]}
          </span>
        )}
      </div>
      <div>
        <p className="text-xs font-medium uppercase tracking-wider text-navy-300">{label}</p>
        <p className="mt-1 text-2xl font-semibold text-white">{value}</p>
        <p className="mt-0.5 text-sm text-navy-200">{sub}</p>
      </div>
    </div>
  );
}

export function TodayScreen() {
  const { data } = useWellStat();
  const { clientInfo, healthScore, occupancy, airQuality, energyCost, billing, powerNow, deviceSummary, efficiencyScore } = data;
  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <div className="animate-fade-in-up">
        <p className="text-sm font-medium text-teal">{clientInfo.client}</p>
        <h1 className="mt-1 text-3xl font-semibold text-white sm:text-4xl">
          Your floor is looking good today
        </h1>
        <p className="mt-2 text-navy-200">
          {clientInfo.building} · {clientInfo.floor}
        </p>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[auto,1fr]">
        <KpiGate
          kpiId="healthScore"
          placeholderText="Building Health Score — not yet integrated"
          className="animate-fade-in-up"
          style={{ animationDelay: '60ms' }}
        >
          <div
            className="flex flex-col items-center justify-center rounded-2xl bg-gradient-to-b from-navy-800/80 to-navy-900/40 p-8 ring-1 ring-white/5"
          >
            <HealthRing score={healthScore.score} outOf={healthScore.outOf} />
            <div className="mt-5 flex items-center gap-2 rounded-full bg-healthy/15 px-3 py-1.5 ring-1 ring-healthy/30">
              <StatusDot status={healthScore.status} pulse />
              <span className="text-sm font-medium text-healthy">{healthScore.label}</span>
            </div>
            <p className="mt-3 max-w-xs text-center text-sm text-navy-200">
              A friendly snapshot of how your space is doing across comfort, air, and energy.
            </p>
          </div>
        </KpiGate>

        <div className="grid gap-4 sm:grid-cols-2">
          <KpiGate
            kpiId="occupancy"
            placeholderText="Occupancy sensor — not yet integrated"
            style={{ animationDelay: '120ms' }}
            className="animate-fade-in-up"
          >
            <StatCard
              icon={Users}
              label="Occupancy right now"
              value={`${occupancy.count}`}
              sub={occupancy.label}
            />
          </KpiGate>
          <KpiGate
            kpiId="airQuality"
            placeholderText="Air Quality sensor — not yet integrated"
            style={{ animationDelay: '180ms' }}
            className="animate-fade-in-up"
          >
            <StatCard
              icon={Wind}
              label="Air quality"
              value={airQuality.rating}
              sub={`CO₂ ${airQuality.co2} ppm`}
              status={airQuality.status}
              accent
            />
          </KpiGate>
          <KpiGate
            kpiId="costToday"
            placeholderText="Energy cost — not yet integrated"
            style={{ animationDelay: '240ms' }}
            className="animate-fade-in-up"
          >
            <StatCard
              icon={IndianRupee}
              label="Energy cost today"
              value={energyCost.today}
              sub={`₹${energyCost.monthToDate.replace('₹', '')} so far this month`}
            />
          </KpiGate>
          <KpiGate
            kpiId="billingTrend"
            placeholderText="Billing — not yet integrated"
            style={{ animationDelay: '300ms' }}
            className="animate-fade-in-up"
          >
            <StatCard
              icon={Receipt}
              label="Billing"
              value="₹2.9L"
              sub={`vs ₹86.2K last month`}
              status="warning"
            />
          </KpiGate>
          <KpiGate
            kpiId="powerNow"
            placeholderText="Power meter — not yet integrated"
            style={{ animationDelay: '360ms' }}
            className="animate-fade-in-up"
          >
            <StatCard
              icon={Zap}
              label="Power consumption"
              value={`${powerNow.kw.toFixed(1)} kW`}
              sub={powerNow.label}
            />
          </KpiGate>
          <KpiGate
            kpiId="deviceHealth"
            placeholderText="Device health — not yet integrated"
            style={{ animationDelay: '420ms' }}
            className="animate-fade-in-up"
          >
            <StatCard
              icon={Cpu}
              label="Device health"
              value={`${deviceSummary.healthy}/${deviceSummary.total}`}
              sub={deviceSummary.label}
            />
          </KpiGate>
          <KpiGate
            kpiId="efficiencyScore"
            placeholderText="Energy efficiency — not yet integrated"
            style={{ animationDelay: '480ms' }}
            className="animate-fade-in-up"
          >
            <StatCard
              icon={Gauge}
              label="Energy efficiency"
              value={`${efficiencyScore.score}`}
              sub={`${efficiencyScore.label} · out of ${efficiencyScore.outOf}`}
              status={efficiencyScore.status}
              accent
            />
          </KpiGate>
          <KpiGate
            kpiId="carbonFootprint"
            placeholderText="Carbon Footprint — not yet integrated"
            style={{ animationDelay: '540ms' }}
            className="animate-fade-in-up"
          >
            <StatCard
              icon={Leaf}
              label="Carbon footprint"
              value="—"
              sub="Coming soon"
            />
          </KpiGate>
        </div>
      </div>

      <div
        className="mt-6 flex items-start gap-3 rounded-2xl bg-warning/10 p-4 ring-1 ring-warning/25 animate-fade-in-up"
        style={{ animationDelay: '360ms' }}
      >
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warning/20 text-warning">
          <AlertTriangle className="h-4 w-4" />
        </div>
        <div>
          <p className="text-sm font-medium text-white">{billing.anomalyNote}</p>
          <p className="mt-0.5 text-sm text-navy-200">
            This month's bill is tracking about {Math.round((billing.thisMonth / billing.lastMonth) * 100)}% of last month. We've flagged it so you can keep an eye on it.
          </p>
        </div>
      </div>
    </div>
  );
}
