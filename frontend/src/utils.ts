export function scoreColor(score: number): string {
  if (score >= 75) return 'text-emerald-400';
  if (score >= 50) return 'text-amber-400';
  return 'text-red-400';
}

export function scoreBg(score: number): string {
  if (score >= 75) return 'bg-emerald-500';
  if (score >= 50) return 'bg-amber-500';
  return 'bg-red-500';
}

export function severityColor(sev: string): string {
  switch (sev) {
    case 'critical':
      return 'bg-red-500';
    case 'high':
      return 'bg-orange-500';
    case 'medium':
      return 'bg-amber-400';
    case 'low':
      return 'bg-teal-400';
    case 'info':
      return 'bg-sky-400';
    default:
      return 'bg-slate-400';
  }
}

export function deviceDotColor(color: string): string {
  switch (color) {
    case 'green':
      return 'bg-emerald-500';
    case 'amber':
      return 'bg-amber-400';
    case 'red':
      return 'bg-red-500';
    default:
      return 'bg-slate-500';
  }
}

export function floorStatusColor(level: string): string {
  switch (level) {
    case 'healthy':
      return 'from-emerald-600/80 to-emerald-700/40 border-emerald-500/40';
    case 'warning':
      return 'from-amber-600/80 to-amber-700/40 border-amber-500/40';
    case 'fault':
      return 'from-red-600/80 to-red-700/40 border-red-500/40';
    default:
      return 'from-slate-700/80 to-slate-800/40 border-slate-500/40';
  }
}

export function formatTime(iso: string | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatDateTime(iso: string | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function displayTenantName(name: string | undefined | null): string {
  if (!name) return '';
  return name.replace(/Elcart Systems/gi, 'ELCOT SEZ').replace(/Elcart/gi, 'ELCOT SEZ');
}

export function relativeTime(from: Date, iso?: string): string {
  if (!iso) return '—';
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return '—';
  const diff = Math.max(0, from.getTime() - t.getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
