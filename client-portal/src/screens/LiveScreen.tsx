import { Play, Users, Radio, Zap } from 'lucide-react';
import { useWellStat } from '@/data/WellStatContext';
import { API_BASE } from '@/lib/api';
import { KpiGate } from '@/components/KpiGate';

export function LiveScreen() {
  const { data, live } = useWellStat();
  const { clientInfo, occupancy, powerNow } = data;
  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <div className="animate-fade-in-up">
        <p className="text-sm font-medium text-teal">Live View</p>
        <h1 className="mt-1 text-3xl font-semibold text-white sm:text-4xl">
          See who's on your floor right now
        </h1>
        <p className="mt-2 text-navy-200">
          {clientInfo.building} · {clientInfo.floor}
        </p>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.6fr,1fr]">
        <div
          className="relative flex aspect-video items-center justify-center overflow-hidden rounded-2xl bg-navy-950/80 ring-1 ring-white/5 animate-fade-in-up"
          style={{ animationDelay: '80ms' }}
        >
          {live ? (
            <img
              src={`${API_BASE}/api/video/stream`}
              alt="Live camera view"
              className="absolute inset-0 h-full w-full object-cover"
              onError={(e) => {
                (e.currentTarget.style.display = 'none');
              }}
            />
          ) : null}
          <div
            className="absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                'radial-gradient(circle at 30% 20%, rgba(40,181,200,0.18), transparent 40%), radial-gradient(circle at 80% 70%, rgba(40,181,200,0.10), transparent 45%)',
            }}
          />
          <div className="relative flex flex-col items-center gap-4">
            <div className="relative">
              <span className="absolute -inset-3 rounded-full bg-teal/10 blur-md" />
              <button
                className="relative flex h-16 w-16 items-center justify-center rounded-full bg-teal/20 text-teal ring-1 ring-teal/40 transition-transform hover:scale-105"
                aria-label="Play live camera view"
              >
                <Play className="ml-1 h-7 w-7 fill-current" />
              </button>
            </div>
            <p className="text-base font-medium text-navy-100">Live camera view</p>
            <p className="text-sm text-navy-300">Camera feed is a concept preview in this demo</p>
          </div>

          <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-navy-900/70 px-3 py-1.5 backdrop-blur-sm ring-1 ring-white/10">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-fault opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-fault" />
            </span>
            <span className="text-xs font-semibold tracking-wider text-white">LIVE</span>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          <KpiGate
            kpiId="occupancy"
            placeholderText="Occupancy sensor — not yet integrated"
            className="animate-fade-in-up"
            style={{ animationDelay: '160ms' }}
          >
            <div
              className="flex flex-col justify-center rounded-2xl bg-gradient-to-b from-navy-800/80 to-navy-900/40 p-8 ring-1 ring-white/5"
            >
              <div className="flex items-center gap-2 text-navy-200">
                <Radio className="h-4 w-4 text-teal" />
                <span className="text-sm font-medium">Real-time count</span>
              </div>
              <div className="mt-4 flex items-end gap-3">
                <span className="text-7xl font-bold tracking-tight text-white tabular-nums">
                  {occupancy.count}
                </span>
                <span className="mb-3 text-lg text-navy-200">people right now</span>
              </div>
              <div className="mt-6 flex items-center gap-3 rounded-xl bg-teal/10 p-4 ring-1 ring-teal/20">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal/20 text-teal">
                  <Users className="h-5 w-5" />
                </div>
                <p className="text-sm text-navy-100">
                  A comfortable crowd for a mid-week afternoon. Your floor is open and active.
                </p>
              </div>
            </div>
          </KpiGate>

          <KpiGate
            kpiId="powerNow"
            placeholderText="Power meter — not yet integrated"
            className="animate-fade-in-up"
            style={{ animationDelay: '240ms' }}
          >
            <div className="flex items-center gap-4 rounded-2xl bg-navy-800/60 p-6 ring-1 ring-white/5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal/15 text-teal ring-1 ring-teal/30">
                <Zap className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-navy-300">Power consumption</p>
                <p className="mt-1 text-3xl font-semibold text-white tabular-nums">
                  {powerNow.kw.toFixed(1)} <span className="text-lg text-navy-200">kW</span>
                </p>
                <p className="mt-0.5 text-sm text-navy-200">{powerNow.label}</p>
              </div>
            </div>
          </KpiGate>
        </div>
      </div>
    </div>
  );
}
