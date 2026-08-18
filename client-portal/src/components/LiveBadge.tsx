import { Radio, CircleSlash } from 'lucide-react';

interface LiveBadgeProps {
  live: boolean;
}

export function LiveBadge({ live }: LiveBadgeProps) {
  return (
    <span
      className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition-colors ${
        live
          ? 'bg-healthy/15 text-healthy ring-healthy/30'
          : 'bg-navy-800/70 text-navy-200 ring-white/10'
      }`}
      title={live ? 'Showing live data from the building backend' : 'Backend not reachable — showing demo data'}
    >
      {live ? (
        <>
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-healthy opacity-75" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-healthy" />
          </span>
          Live
        </>
      ) : (
        <>
          <CircleSlash className="h-3 w-3" />
          Demo data
        </>
      )}
    </span>
  );
}

export { Radio };
