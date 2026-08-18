import { useEffect, useState, useCallback, useRef } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  Receipt,
  TrendingUp,
  TrendingDown,
  Building2,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { api, ApiError } from '@/api';
import type { BillingAlert, BillingSummary } from '@/types';
import { BillingAlerts } from '@/components/BillingAlerts';
import { displayTenantName } from '@/utils';

const POLL_MS = 60_000;
const TENANT_COLORS: Record<string, string> = {
  'GWC Technologies': '#E24B4A',
  'Elcart Systems': '#28B5C8',
  'Meridian Finance': '#1D9E75',
};
const FALLBACK_COLORS = ['#28B5C8', '#1D9E75', '#E24B4A', '#EF9F27'];

function formatINR(amount: number): string {
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}K`;
  return `₹${amount.toFixed(0)}`;
}

function severityRow(sev: string): string {
  const s = (sev || '').toUpperCase();
  if (s === 'CRITICAL') return 'bg-red-500/10 border-l-2 border-red-500';
  if (s === 'WARNING') return 'bg-amber-500/10 border-l-2 border-amber-500';
  return 'bg-navy-950/40 border-l-2 border-navy-700';
}

function severityText(sev: string): string {
  const s = (sev || '').toUpperCase();
  if (s === 'CRITICAL') return 'text-red-400';
  if (s === 'WARNING') return 'text-amber-400';
  return 'text-slate-400';
}

interface TenantCard {
  tenant: string;
  latestTotal: number;
  latestMonth: string;
  prevTotal: number;
  pctChange: number;
  status: 'Normal' | 'Warning' | 'Critical';
}

function computeTenantCards(summaries: BillingSummary[]): TenantCard[] {
  const byTenant = new Map<string, BillingSummary[]>();
  for (const s of summaries) {
    const arr = byTenant.get(s.tenant) ?? [];
    arr.push(s);
    byTenant.set(s.tenant, arr);
  }

  const cards: TenantCard[] = [];
  for (const [tenant, entries] of byTenant) {
    const sorted = entries.sort(
      (a, b) => new Date(a.month).getTime() - new Date(b.month).getTime(),
    );
    if (sorted.length === 0) continue;
    const latest = sorted[sorted.length - 1];
    const prev = sorted.length > 1 ? sorted[sorted.length - 2] : latest;
    const pctChange =
      prev.total_amount > 0
        ? ((latest.total_amount - prev.total_amount) / prev.total_amount) * 100
        : 0;

    let status: TenantCard['status'] = 'Normal';
    if (pctChange > 50) status = 'Critical';
    else if (pctChange > 20) status = 'Warning';

    cards.push({
      tenant,
      latestTotal: latest.total_amount,
      latestMonth: latest.month,
      prevTotal: prev.total_amount,
      pctChange,
      status,
    });
  }
  return cards.sort((a, b) => b.latestTotal - a.latestTotal);
}

export function BillingTab() {
  const [alerts, setAlerts] = useState<BillingAlert[]>([]);
  const [summaries, setSummaries] = useState<BillingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const poll = useCallback(async () => {
    try {
      const [a, s] = await Promise.all([api.billingAlerts(), api.billingSummary()]);
      setAlerts(a ?? []);
      setSummaries(s ?? []);
      setError(false);
      setLoading(false);
      setLastUpdated(new Date());
    } catch (e) {
      if (e instanceof ApiError || e instanceof Error) {
        setError(true);
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    poll();
    timerRef.current = setInterval(poll, POLL_MS);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [poll]);

  const chartData = computeMonthlyChartData(summaries);
  const tenants = Array.from(new Set(summaries.map((s) => s.tenant)));
  const tenantCards = computeTenantCards(summaries);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center fade-in">
        <div className="space-y-3">
          <div className="h-6 w-48 animate-pulse rounded bg-navy-700/50" />
          <div className="h-32 w-full animate-pulse rounded bg-navy-700/40" />
          <div className="h-32 w-full animate-pulse rounded bg-navy-700/30" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center fade-in">
        <AlertCircle className="mb-3 h-10 w-10 text-red-400" />
        <p className="text-sm text-slate-300">API offline</p>
        <button
          onClick={poll}
          className="mt-4 flex items-center gap-1.5 rounded-lg border border-teal/30 bg-teal/10 px-3 py-1.5 text-[11px] font-medium text-teal-300 transition-colors hover:bg-teal/20"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto scrollbar-thin fade-in pr-1">
      {/* Section 1: Anomaly Alerts */}
      <div className="shrink-0">
        <div className="mb-2 flex items-center gap-2">
          <Receipt className="h-5 w-5 text-teal" />
          <h2 className="text-sm font-semibold tracking-wide text-slate-200">
            Billing Anomaly Alerts
          </h2>
          <span className="ml-1 rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold text-red-300">
            {alerts.length} alerts
          </span>
          <span className="ml-auto text-[10px] text-slate-500">
            Last updated: {lastUpdated.toLocaleTimeString('en-US', { hour12: false })}
          </span>
        </div>
        <BillingAlerts alerts={alerts} />
      </div>

      {/* Section 2: Monthly Totals Chart */}
      <div className="shrink-0 rounded-2xl border border-navy-700/60 bg-navy-900/60 p-4 backdrop-blur">
        <div className="mb-2 flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-teal" />
          <h2 className="text-sm font-semibold tracking-wide text-slate-200">
            Tenant Monthly Totals
          </h2>
        </div>
        <div style={{ height: 240 }}>
          {chartData.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">No billing data</p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 12, bottom: 4, left: -8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#244264" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#7A8CA0', fontSize: 10 }}
                  tickLine={false}
                  axisLine={{ stroke: '#244264' }}
                />
                <YAxis
                  tick={{ fill: '#7A8CA0', fontSize: 9 }}
                  tickLine={false}
                  axisLine={{ stroke: '#244264' }}
                  width={56}
                  tickFormatter={(v: number) => formatINR(v)}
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
                  formatter={(v, name) => [formatINR(Number(v)), String(name)]}
                  cursor={{ fill: 'rgba(40,181,200,0.08)' }}
                />
                <Legend wrapperStyle={{ fontSize: 11, color: '#7A8CA0' }} />
                {tenants.map((t, i) => (
                  <Bar
                    key={t}
                    dataKey={t}
                    name={displayTenantName(t)}
                    fill={TENANT_COLORS[t] ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length]}
                    radius={[3, 3, 0, 0]}
                    isAnimationActive={false}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Section 3: Tenant Cards */}
      <div className="shrink-0">
        <div className="mb-2 flex items-center gap-2">
          <Building2 className="h-5 w-5 text-teal" />
          <h2 className="text-sm font-semibold tracking-wide text-slate-200">
            Tenant Summary
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tenantCards.length === 0 && (
            <p className="col-span-full py-6 text-center text-xs text-slate-500">
              No tenant data
            </p>
          )}
          {tenantCards.map((c) => {
            const statusColor =
              c.status === 'Critical'
                ? 'border-red-500/40 bg-red-500/5'
                : c.status === 'Warning'
                  ? 'border-amber-500/40 bg-amber-500/5'
                  : 'border-navy-700/60 bg-navy-900/60';

            const statusBadge =
              c.status === 'Critical'
                ? 'bg-red-500/15 text-red-300 border-red-500/30'
                : c.status === 'Warning'
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';

            const tenantBorder =
              c.tenant === 'GWC Technologies'
                ? '3px solid #E24B4A'
                : c.tenant === 'Elcart Systems'
                  ? '3px solid #28B5C8'
                  : c.tenant === 'Meridian Finance'
                    ? '3px solid #1D9E75'
                    : '3px solid #28B5C8';

            return (
              <div
                key={c.tenant}
                className={`rounded-2xl border p-4 backdrop-blur ${statusColor}`}
                style={{ borderLeft: tenantBorder }}
              >
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-teal" />
                  <span className="text-sm font-semibold text-slate-100">{displayTenantName(c.tenant)}</span>
                  <span
                    className={`ml-auto rounded border px-1.5 py-0.5 text-[9px] font-semibold ${statusBadge}`}
                  >
                    {c.status}
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold text-teal-300">
                    {formatINR(c.latestTotal)}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    · {c.latestMonth}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-1 text-[11px]">
                  {c.pctChange > 0 ? (
                    <span className="flex items-center gap-0.5 text-red-400">
                      <TrendingUp className="h-3 w-3" />
                      +{c.pctChange.toFixed(1)}% vs last month
                    </span>
                  ) : c.pctChange < 0 ? (
                    <span className="flex items-center gap-0.5 text-emerald-400">
                      <TrendingDown className="h-3 w-3" />
                      {c.pctChange.toFixed(1)}% vs last month
                    </span>
                  ) : (
                    <span className="text-slate-500">No change vs last month</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function computeMonthlyChartData(summaries: BillingSummary[]) {
  const months = Array.from(new Set(summaries.map((s) => s.month))).sort();
  const tenants = Array.from(new Set(summaries.map((s) => s.tenant)));

  return months.map((month) => {
    const row: Record<string, number | string> = { month };
    for (const t of tenants) {
      const entry = summaries.find((s) => s.tenant === t && s.month === month);
      row[t] = entry ? entry.total_amount : 0;
    }
    return row;
  });
}
