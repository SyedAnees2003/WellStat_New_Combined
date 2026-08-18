import { useEffect, useState, useCallback } from 'react';
import { Bell, Zap } from 'lucide-react';
import { api, ApiError } from '@/api';
import type { Notification } from '@/types';

const EVENT_COLORS: Record<string, string> = {
  OCCUPANCY_WASTE: '#EF9F27',
  IAQ_CRITICAL: '#E24B4A',
  LOAD_BREACH: '#E24B4A',
  DEVICE_FAULT: '#EF9F27',
  BILLING_ANOMALY: '#E24B4A',
};

const EVENT_LABELS: Record<string, string> = {
  OCCUPANCY_WASTE: 'Occupancy Waste',
  IAQ_CRITICAL: 'Air Quality Critical',
  LOAD_BREACH: 'Load Breach',
  DEVICE_FAULT: 'Device Fault',
  BILLING_ANOMALY: 'Billing Anomaly',
};

function hhmm(ts: string): string {
  const d = new Date(ts);
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function NotificationLogPanel() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [testStatus, setTestStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const fetchNotifications = useCallback(async () => {
    try {
      const data = await api.notifications();
      setNotifications(data ?? []);
    } catch {
      // silently ignore — panel just keeps last data
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const id = setInterval(fetchNotifications, 30_000);
    return () => clearInterval(id);
  }, [fetchNotifications]);

  const sendTest = useCallback(async () => {
    setTestStatus('idle');
    try {
      await api.sendTestNotification();
      setTestStatus('success');
    } catch {
      setTestStatus('error');
    }
    setTimeout(() => setTestStatus('idle'), 3000);
  }, []);

  return (
    <div className="flex h-full flex-col rounded-2xl border border-navy-700/60 bg-navy-900/60 p-4 backdrop-blur">
      <div className="mb-2 flex items-center gap-2">
        <Bell className="h-5 w-5 text-teal" />
        <h2 className="text-sm font-semibold tracking-wide text-slate-200">
          Notification Log
        </h2>
        <span className="ml-auto flex items-center gap-1.5 text-[11px] text-slate-500">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 pulse-dot" />
          {notifications.length} sent
        </span>
      </div>

      <div
        className="min-h-0 flex-1 space-y-1.5 overflow-y-auto scrollbar-thin pr-1"
        style={{ maxHeight: 180 }}
      >
        {notifications.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center py-6 text-center">
            <p className="text-xs text-slate-500">No notifications sent yet</p>
            <p className="mt-1 text-[10px] text-slate-600">
              Configure Teams webhook in .env to enable alerts
            </p>
          </div>
        )}

        {notifications.map((n, i) => {
          const color = EVENT_COLORS[n.event_type] ?? '#7A8CA0';
          const label = EVENT_LABELS[n.event_type] ?? n.event_type;
          return (
            <div
              key={`${n.timestamp}-${i}`}
              className="flex items-center gap-2.5 rounded-lg border border-navy-700/40 bg-navy-950/40 px-3 py-2 transition-colors hover:border-teal/30"
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: color }}
              />
              <span className="text-[11px] font-medium text-slate-400">
                {hhmm(n.timestamp)}
              </span>
              <span className="text-xs text-slate-200">{label}</span>
              {n.floor != null && (
                <span className="text-[11px] text-slate-500">· Floor {n.floor}</span>
              )}
              <span className="ml-auto text-[11px] font-medium">
                {n.success ? (
                  <span className="text-teal-300">✓ Sent</span>
                ) : (
                  <span className="text-red-400">✗ Failed</span>
                )}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex items-center gap-3">
        <button
          onClick={sendTest}
          className="flex items-center gap-1.5 rounded-lg border border-teal/40 bg-transparent px-3 py-1.5 text-[11px] font-medium text-teal-300 transition-colors hover:bg-teal/10"
        >
          <Zap className="h-3.5 w-3.5" />
          Send Test Alert
        </button>
        {testStatus === 'success' && (
          <span className="text-[11px] font-medium text-emerald-400">✓ Test sent</span>
        )}
        {testStatus === 'error' && (
          <span className="text-[11px] font-medium text-red-400">✗ Failed — check .env</span>
        )}
      </div>
    </div>
  );
}
