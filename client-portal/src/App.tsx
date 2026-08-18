import { useState } from 'react';
import { TopNav } from '@/components/TopNav';
import type { Screen } from '@/components/TopNav';
import { LiveBadge } from '@/components/LiveBadge';
import { TodayScreen } from '@/screens/TodayScreen';
import { LiveScreen } from '@/screens/LiveScreen';
import { DevicesScreen } from '@/screens/DevicesScreen';
import { EnergyScreen } from '@/screens/EnergyScreen';
import { InsightsScreen } from '@/screens/InsightsScreen';
import { WellStatProvider, useWellStat } from '@/data/WellStatContext';

function AppInner() {
  const [screen, setScreen] = useState<Screen>('today');
  const { live } = useWellStat();

  return (
    <div className="min-h-screen bg-navy-900 text-navy-50">
      <div
        className="pointer-events-none fixed inset-0 opacity-60"
        style={{
          backgroundImage:
            'radial-gradient(circle at 15% 0%, rgba(40,181,200,0.10), transparent 35%), radial-gradient(circle at 90% 10%, rgba(40,181,200,0.06), transparent 30%)',
        }}
      />
      <div className="relative">
        <div className="relative">
          <TopNav active={screen} onChange={setScreen} />
          <div className="pointer-events-none absolute right-5 top-3.5 sm:right-8 sm:top-4">
            <div className="pointer-events-auto">
              <LiveBadge live={live} />
            </div>
          </div>
        </div>
        <main>
          {screen === 'today' && <TodayScreen />}
          {screen === 'live' && <LiveScreen />}
          {screen === 'devices' && <DevicesScreen />}
          {screen === 'energy' && <EnergyScreen />}
          {screen === 'insights' && <InsightsScreen />}
        </main>
        <footer className="mx-auto max-w-6xl px-5 pb-10 pt-4 text-center text-xs text-navy-300 sm:px-8">
          WellStat CBP · Concept demo for {`GWC Data.AI`}
        </footer>
      </div>
    </div>
  );
}

function App() {
  return (
    <WellStatProvider>
      <AppInner />
    </WellStatProvider>
  );
}

export default App;
