import { Leaf, Wind, AlertTriangle, TrendingUp } from 'lucide-react';
import { useWellStat } from '@/data/WellStatContext';
import type { Insight } from '@/data/building';

const iconMap = { leaf: Leaf, wind: Wind };

function InsightCard({ insight, index }: { insight: Insight; index: number }) {
  const Icon = iconMap[insight.icon];
  const tone =
    insight.tone === 'positive'
      ? { ring: 'ring-healthy/25', chip: 'bg-healthy/15 text-healthy', icon: 'bg-healthy/20 text-healthy' }
      : { ring: 'ring-teal/25', chip: 'bg-teal/15 text-teal', icon: 'bg-teal/20 text-teal' };

  return (
    <div
      className={`flex gap-4 rounded-2xl bg-navy-800/60 p-5 ring-1 ${tone.ring} animate-fade-in-up`}
      style={{ animationDelay: `${index * 90}ms` }}
    >
      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tone.icon}`}>
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <h3 className="text-lg font-semibold text-white">{insight.title}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-navy-200">{insight.body}</p>
        <span className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${tone.chip}`}>
          {insight.tone === 'positive' ? 'Good news' : 'Heads up'}
        </span>
      </div>
    </div>
  );
}

function BillingBars({ billing }: { billing: import('@/data/building').Billing }) {
  const max = Math.max(billing.thisMonth, billing.lastMonth);
  const thisPct = Math.round((billing.thisMonth / max) * 100);
  const lastPct = Math.round((billing.lastMonth / max) * 100);

  const fmt = (n: number) =>
    n >= 100000 ? `₹${(n / 100000).toFixed(1)}L` : `₹${(n / 1000).toFixed(1)}K`;

  return (
    <div className="rounded-2xl bg-navy-800/60 p-6 ring-1 ring-white/5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-white">Billing this month vs last month</h3>
          <p className="mt-0.5 text-sm text-navy-200">Comparing total charges side by side</p>
        </div>
        <span className="flex items-center gap-1.5 rounded-full bg-warning/15 px-3 py-1.5 text-xs font-medium text-warning ring-1 ring-warning/30">
          <AlertTriangle className="h-3.5 w-3.5" />
          Anomaly
        </span>
      </div>

      <div className="mt-6 space-y-5">
        <div>
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-navy-100">
              <span className="h-2.5 w-2.5 rounded-full bg-warning" />
              {billing.thisMonthLabel}
            </span>
            <span className="font-semibold text-white">{fmt(billing.thisMonth)}</span>
          </div>
          <div className="h-5 w-full overflow-hidden rounded-full bg-navy-700/60">
            <div
              className="h-full rounded-full bg-gradient-to-r from-warning to-warning/80 transition-all duration-1000"
              style={{ width: `${thisPct}%` }}
            />
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-navy-100">
              <span className="h-2.5 w-2.5 rounded-full bg-navy-300" />
              {billing.lastMonthLabel}
            </span>
            <span className="font-semibold text-white">{fmt(billing.lastMonth)}</span>
          </div>
          <div className="h-5 w-full overflow-hidden rounded-full bg-navy-700/60">
            <div
              className="h-full rounded-full bg-navy-300 transition-all duration-1000"
              style={{ width: `${lastPct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-6 flex items-start gap-3 rounded-xl bg-warning/10 p-4 ring-1 ring-warning/25">
        <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
        <p className="text-sm text-navy-100">
          This month is about <span className="font-semibold text-white">{Math.round((billing.thisMonth / billing.lastMonth) * 100)}%</span> of last month's bill. {billing.anomalyNote}.
        </p>
      </div>
    </div>
  );
}

export function InsightsScreen() {
  const { data } = useWellStat();
  const { insights, billing } = data;
  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <div className="animate-fade-in-up">
        <p className="text-sm font-medium text-teal">Insights</p>
        <h1 className="mt-1 text-3xl font-semibold text-white sm:text-4xl">
          What we've noticed about your space
        </h1>
        <p className="mt-2 text-navy-200">
          Simple updates about how your floor has been doing lately.
        </p>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr,1fr]">
        <div className="space-y-4">
          {insights.map((insight, i) => (
            <InsightCard key={insight.id} insight={insight} index={i} />
          ))}
        </div>
        <div className="animate-fade-in-up" style={{ animationDelay: '180ms' }}>
          <BillingBars billing={billing} />
        </div>
      </div>
    </div>
  );
}
