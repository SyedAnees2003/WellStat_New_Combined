import type { Status } from '@/data/building';

const statusColor: Record<Status, string> = {
  healthy: 'bg-healthy',
  warning: 'bg-warning',
  fault: 'bg-fault',
};

const statusText: Record<Status, string> = {
  healthy: 'text-healthy',
  warning: 'text-warning',
  fault: 'text-fault',
};

interface StatusDotProps {
  status: Status;
  size?: 'sm' | 'md';
  pulse?: boolean;
  className?: string;
}

export function StatusDot({ status, size = 'sm', pulse = false, className = '' }: StatusDotProps) {
  const dot = size === 'sm' ? 'h-2.5 w-2.5' : 'h-3 w-3';
  return (
    <span className={`relative inline-flex ${dot} ${statusColor[status]} rounded-full ${className}`}>
      {pulse && (
        <span
          className={`absolute inset-0 ${statusColor[status]} rounded-full opacity-75 animate-ping`}
        />
      )}
    </span>
  );
}

export { statusColor, statusText };
