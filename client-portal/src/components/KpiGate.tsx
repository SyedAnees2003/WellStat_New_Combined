import type { ReactNode } from 'react';
import { PlugZap } from 'lucide-react';
import { isKpiEnabled, getKpiStatus } from '@/config/kpiConfig';

interface KpiGateProps {
  kpiId: string;
  placeholderText: string;
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

export function KpiGate({ kpiId, placeholderText, children, className, style }: KpiGateProps) {
  if (!isKpiEnabled(kpiId)) return null;

  if (getKpiStatus(kpiId) === 'unavailable') {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-navy-600/50 bg-navy-800/20 p-5 text-center ${className ?? ''}`}
        style={style}
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-700/40 text-navy-300">
          <PlugZap className="h-5 w-5" />
        </div>
        <p className="text-sm font-medium text-navy-200">{placeholderText}</p>
        <p className="text-xs text-navy-400">Not yet integrated</p>
      </div>
    );
  }

  return (
    <div className={className} style={style}>
      {children}
    </div>
  );
}
