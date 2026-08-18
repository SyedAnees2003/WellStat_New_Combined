import { Receipt, TrendingUp } from 'lucide-react';
import type { BillingAlert } from '@/types';

interface BillingAlertsProps {
  alerts: BillingAlert[];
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

function formatINR(amount: number): string {
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}k`;
  return `₹${amount.toFixed(0)}`;
}

export function BillingAlerts({ alerts }: BillingAlertsProps) {
  return (
    <div className="flex h-full flex-col rounded-2xl border border-navy-700/60 bg-navy-900/60 p-4 backdrop-blur">
      <div className="mb-2 flex items-center gap-2">
        <Receipt className="h-5 w-5 text-teal" />
        <h2 className="text-sm font-semibold tracking-wide text-slate-200">
          Tenant Billing Anomalies
        </h2>
        <span className="ml-auto text-[11px] text-slate-500">
          {alerts.length} alerts
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto scrollbar-thin">
        {alerts.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            No billing anomalies detected
          </p>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-navy-900/95 backdrop-blur">
              <tr className="text-[10px] uppercase tracking-wider text-slate-500">
                <th className="px-2 py-2 font-medium">Tenant</th>
                <th className="px-2 py-2 font-medium">Bill Type</th>
                <th className="px-2 py-2 text-right font-medium">Amount</th>
                <th className="px-2 py-2 text-right font-medium">vs Last Month</th>
                <th className="px-2 py-2 font-medium">Severity</th>
                <th className="px-2 py-2 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {alerts.map((a, i) => (
                <tr
                  key={`${a.tenant}-${a.bill_type}-${i}`}
                  className={`border-b border-navy-700/30 text-xs ${severityRow(
                    a.severity,
                  )}`}
                >
                  <td className="px-2 py-2 font-medium text-slate-200">
                    {a.tenant}
                  </td>
                  <td className="px-2 py-2 text-slate-300">{a.bill_type}</td>
                  <td className="px-2 py-2 text-right text-slate-200">
                    {formatINR(a.current_amount)}
                  </td>
                  <td className="px-2 py-2 text-right">
                    <span
                      className={`inline-flex items-center gap-0.5 ${
                        a.pct_increase > 0 ? 'text-red-400' : 'text-emerald-400'
                      }`}
                    >
                      <TrendingUp className="h-3 w-3" />
                      {a.pct_increase > 0 ? '+' : ''}
                      {a.pct_increase.toFixed(0)}%
                    </span>
                    <div className="text-[10px] text-slate-500">
                      from {formatINR(a.previous_amount)}
                    </div>
                  </td>
                  <td className={`px-2 py-2 font-medium ${severityText(a.severity)}`}>
                    {a.severity}
                  </td>
                  <td className="max-w-[180px] truncate px-2 py-2 text-[11px] text-teal-400/90" title={a.action}>
                    {a.action}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
