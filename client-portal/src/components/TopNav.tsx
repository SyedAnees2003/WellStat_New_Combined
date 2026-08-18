import { Building2, LayoutDashboard, Video, Cpu, Zap, Sparkles } from 'lucide-react';
import { clientInfo } from '@/data/building';

export type Screen = 'today' | 'live' | 'devices' | 'energy' | 'insights';

interface TopNavProps {
  active: Screen;
  onChange: (s: Screen) => void;
}

const items: { id: Screen; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'today', label: 'Your Building Today', icon: LayoutDashboard },
  { id: 'live', label: 'Live View', icon: Video },
  { id: 'devices', label: 'Devices', icon: Cpu },
  { id: 'energy', label: 'Energy', icon: Zap },
  { id: 'insights', label: 'Insights', icon: Sparkles },
];

export function TopNav({ active, onChange }: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/5 bg-navy-900/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-4 sm:px-8 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-teal/15 text-teal ring-1 ring-teal/30">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-wide text-white">WellStat CBP</p>
            <p className="text-xs text-navy-300">{clientInfo.building}</p>
          </div>
        </div>

        <nav className="flex items-center gap-1 overflow-x-auto rounded-2xl bg-navy-800/60 p-1 ring-1 ring-white/5">
          {items.map(({ id, label, icon: Icon }) => {
            const isActive = id === active;
            return (
              <button
                key={id}
                onClick={() => onChange(id)}
                className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-teal text-navy-900 shadow-sm'
                    : 'text-navy-200 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
