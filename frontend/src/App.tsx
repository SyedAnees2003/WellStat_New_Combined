import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, WifiOff, RefreshCw, Building as BuildingIcon, ShieldCheck, LayoutDashboard, Radio, Receipt, Briefcase, ArrowLeft, ExternalLink } from 'lucide-react';
import { api, REFRESH_MS, ApiError } from '@/api';
import type {
  HealthResponse,
  Alert,
  Device,
  FootfallReading,
  EmsCurrent,
  EmsForecast,
  Briefing,
  Correlation,
  IaqReading,
  BillingAlert,
  CivilScore,
  FloorLoad,
  OccupancyWasteAlert,
  FootfallLive,
} from '@/types';
import type { Building } from '@/types';
import { displayTenantName } from '@/utils';
import { BuildingMap } from '@/components/BuildingMap';
import { FloorLoadBreakdown } from '@/components/FloorLoadBreakdown';
import { EnergyCostPanel } from '@/components/EnergyCostPanel';
import { LoadForecastPanel } from '@/components/LoadForecastPanel';
import { OccupancyEnergyPanel } from '@/components/OccupancyEnergyPanel';
import { KpiCards } from '@/components/KpiCards';
import { ActivityFeed } from '@/components/ActivityFeed';
import { NotificationLogPanel } from '@/components/NotificationLogPanel';
import { BriefingPanel } from '@/components/BriefingPanel';
import { BillingAlerts } from '@/components/BillingAlerts';
import { SmartOccupancyActionsPanel } from '@/components/SmartOccupancyActionsPanel';
import { FootfallLivePanel } from '@/components/FootfallLivePanel';
import { LiveTrackingTab } from '@/components/LiveTrackingTab';
import { BillingTab } from '@/components/BillingTab';
import { PortfolioTab } from '@/components/PortfolioTab';

type TabId = 'control' | 'live' | 'billing' | 'portfolio';

interface DashData {
  health: HealthResponse | null;
  alerts: Alert[];
  devices: Device[];
  footfall: FootfallReading[];
  ems: EmsCurrent | null;
  forecast: EmsForecast | null;
  briefing: Briefing | null;
  correlations: Correlation[];
  iaq: IaqReading[];
  billingAlerts: BillingAlert[];
  civilScore: CivilScore | null;
  floorLoads: FloorLoad[];
  wasteAlerts: OccupancyWasteAlert[];
  footfallLive: FootfallLive | null;
}

const EMPTY: DashData = {
  health: null,
  alerts: [],
  devices: [],
  footfall: [],
  ems: null,
  forecast: null,
  briefing: null,
  correlations: [],
  iaq: [],
  billingAlerts: [],
  civilScore: null,
  floorLoads: [],
  wasteAlerts: [],
  footfallLive: null,
};

function App() {
  const [data, setData] = useState<DashData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [now, setNow] = useState(new Date());
  const [activeTab, setActiveTab] = useState<TabId>('portfolio');
  const [selectedBuilding, setSelectedBuilding] = useState<Building | null>(null);
  const firstLoad = useRef(true);

  const handleSelectBuilding = useCallback((b: Building) => {
    setSelectedBuilding(b);
    setActiveTab('control');
  }, []);

  const handleBackToPortfolio = useCallback(() => {
    setSelectedBuilding(null);
    setActiveTab('portfolio');
  }, []);

  const fetchAll = useCallback(async () => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);
    try {
      const [
        health,
        alerts,
        devices,
        footfall,
        ems,
        forecast,
        briefing,
        correlations,
        iaq,
        billingAlerts,
        civilScore,
        floorLoads,
        wasteAlerts,
        footfallLive,
      ] = await Promise.all([
        api.health(ctrl.signal),
        api.alerts(ctrl.signal),
        api.devices(ctrl.signal),
        api.footfall(ctrl.signal),
        api.emsCurrent(ctrl.signal),
        api.emsForecast(ctrl.signal),
        api.briefing(ctrl.signal),
        api.correlations(ctrl.signal),
        api.iaqLatest(ctrl.signal),
        api.billingAlerts(ctrl.signal),
        api.civilScore(ctrl.signal),
        api.emsFloors(ctrl.signal),
        api.footfallAlerts(ctrl.signal),
        api.footfallLive(ctrl.signal),
      ]);
      setData({
        health,
        alerts: alerts ?? [],
        devices: devices ?? [],
        footfall: footfall ?? [],
        ems,
        forecast,
        briefing,
        correlations: correlations ?? [],
        iaq: iaq ?? [],
        billingAlerts: billingAlerts ?? [],
        civilScore,
        floorLoads: floorLoads ?? [],
        wasteAlerts: wasteAlerts ?? [],
        footfallLive,
      });
      setOffline(false);
      setLastUpdated(new Date());
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      if (err instanceof ApiError) setOffline(true);
      else setOffline(true);
    } finally {
      clearTimeout(t);
      if (firstLoad.current) {
        setLoading(false);
        firstLoad.current = false;
      }
    }
  }, []);

  useEffect(() => {
    fetchAll();
    const id = setInterval(fetchAll, REFRESH_MS);
    return () => clearInterval(id);
  }, [fetchAll]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const statusText = data.health?.status ?? '—';
  const statusColor =
    (data.health?.composite ?? 0) >= 75
      ? 'text-emerald-400'
      : (data.health?.composite ?? 0) >= 50
        ? 'text-amber-400'
        : 'text-red-400';

  return (
    <div className="flex h-screen flex-col bg-navy-950 text-slate-200">
      <header className="flex shrink-0 items-center gap-3 border-b border-navy-700/50 bg-navy-900/70 px-5 py-3 backdrop-blur">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal/15">
            <BuildingIcon className="h-5 w-5 text-teal" />
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-wide text-slate-100">
              WellStat CBP
            </h1>
            <p className="text-[10px] uppercase tracking-widest text-slate-500">
              Cognitive Building Platform · Operations
            </p>
          </div>
        </div>

        {/* Tab Navigation */}
        <nav className="ml-6 flex items-center gap-1">
          <TabButton
            active={activeTab === 'portfolio'}
            onClick={() => setActiveTab('portfolio')}
            icon={<Briefcase className="h-3.5 w-3.5" />}
            label="Portfolio"
          />
          <TabButton
            active={activeTab === 'control'}
            onClick={() => setActiveTab('control')}
            icon={<LayoutDashboard className="h-3.5 w-3.5" />}
            label="Control Room"
          />
          <TabButton
            active={activeTab === 'live'}
            onClick={() => setActiveTab('live')}
            icon={<Radio className="h-3.5 w-3.5" />}
            label="Live Tracking"
          />
          <TabButton
            active={activeTab === 'billing'}
            onClick={() => setActiveTab('billing')}
            icon={<Receipt className="h-3.5 w-3.5" />}
            label="Billing"
          />
        </nav>

        <div className="ml-auto flex items-center gap-4">
          <div className="flex items-center gap-1.5 text-xs">
            <ShieldCheck className={`h-4 w-4 ${statusColor}`} />
            <span className="text-slate-400">System</span>
            <span className={`font-medium ${statusColor}`}>{statusText}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <RefreshCw className="h-3.5 w-3.5 text-teal/70" />
            <span>30s auto-refresh</span>
          </div>
          <div className="text-xs text-slate-400">
            <span className="text-slate-500">Last updated:</span>{' '}
            {lastUpdated ? lastUpdated.toLocaleTimeString() : '—'}
          </div>
        </div>
      </header>

      {loading ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-teal" />
          <p className="text-sm text-slate-400">Initialising control room…</p>
        </div>
      ) : offline ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-500/10">
            <WifiOff className="h-7 w-7 text-red-400" />
          </div>
          <p className="text-sm font-medium text-slate-200">API offline</p>
          <p className="text-xs text-slate-500">
            Start the backend — run <code className="text-teal">main.py</code> on port 5001
          </p>
          <button
            onClick={fetchAll}
            className="mt-2 flex items-center gap-1.5 rounded-lg border border-navy-700 bg-navy-800 px-3 py-1.5 text-xs text-slate-200 hover:border-teal/50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry now
          </button>
        </div>
      ) : (
        <main className="flex flex-1 flex-col overflow-y-auto p-3">
          {activeTab === 'control' && (
            <div className="flex flex-1 flex-col gap-3 fade-in">
              {selectedBuilding && (
                <div
                  className="flex items-center justify-between rounded-xl px-5 py-2"
                  style={{
                    background: 'rgba(40, 181, 200, 0.08)',
                    borderBottom: '1px solid rgba(40, 181, 200, 0.2)',
                  }}
                >
                  <button
                    onClick={handleBackToPortfolio}
                    className="flex items-center gap-1 border-none bg-transparent text-[12px] text-teal-300 transition-colors hover:text-teal-200"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    All Buildings
                  </button>
                  <div className="flex items-center gap-2 text-sm">
                    <a
                      href="https://well-stat-new-combined-1en7.vercel.app/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 font-bold text-teal-300 transition-colors hover:text-teal-100 hover:underline"
                      title="Open Client Portal"
                    >
                      {displayTenantName(selectedBuilding.name)}
                      <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                    </a>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-400">{displayTenantName(selectedBuilding.client)}</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-400">{selectedBuilding.city}</span>
                  </div>
                  <span
                    className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                      selectedBuilding.health_score >= 75
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : selectedBuilding.health_score >= 50
                          ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                          : 'border-red-500/30 bg-red-500/10 text-red-300'
                    }`}
                  >
                    {selectedBuilding.health_score} · {selectedBuilding.health_status || selectedBuilding.status}
                  </span>
                </div>
              )}
              <div className="flex flex-1 flex-col gap-3 lg:flex-row">
              <aside className="flex w-full flex-col gap-3 lg:w-[30%] lg:min-w-[300px]">
                <div className="flex-1">
                  <BuildingMap devices={data.devices} alerts={data.alerts} />
                </div>
                <div className="shrink-0">
                  <FloorLoadBreakdown floors={data.floorLoads} />
                </div>
                <div className="shrink-0">
                  <EnergyCostPanel />
                </div>
                <div className="shrink-0">
                  <LoadForecastPanel />
                </div>
                <div className="shrink-0">
                  <OccupancyEnergyPanel />
                </div>
              </aside>

              <section className="flex min-w-0 flex-1 flex-col gap-3">
                <div className="shrink-0">
                  <KpiCards
                    health={data.health}
                    ems={data.ems}
                    devices={data.devices}
                    iaq={data.iaq}
                    forecastRisk={data.forecast?.risk_level}
                    civilScore={data.civilScore}
                  />
                </div>
                <div className="shrink-0" style={{ minHeight: 180 }}>
                  <ActivityFeed
                    alerts={data.alerts}
                    correlations={data.correlations}
                    wasteAlerts={data.wasteAlerts}
                    lastUpdated={now}
                  />
                </div>
                <div className="shrink-0" style={{ minHeight: 160 }}>
                  <BillingAlerts alerts={data.billingAlerts} />
                </div>
                <div className="shrink-0">
                  <SmartOccupancyActionsPanel wasteAlerts={data.wasteAlerts} />
                </div>
                <div className="shrink-0" style={{ minHeight: 200 }}>
                  <NotificationLogPanel />
                </div>
                <div className="grid flex-1 gap-3 sm:grid-cols-2" style={{ minHeight: 200 }}>
                  <BriefingPanel
                    briefing={data.briefing}
                    footfall={data.footfall}
                    forecast={data.forecast}
                  />
                  <FootfallLivePanel data={data.footfallLive} />
                </div>
              </section>
              </div>
            </div>
          )}

          {activeTab === 'live' && (
            <LiveTrackingTab footfallLive={data.footfallLive} />
          )}

          {activeTab === 'billing' && <BillingTab />}

          {activeTab === 'portfolio' && (
            <PortfolioTab onSelectBuilding={handleSelectBuilding} />
          )}
        </main>
      )}

      {!loading && !offline && (
        <footer className="flex shrink-0 items-center justify-between border-t border-navy-700/50 bg-navy-900/70 px-5 py-1.5 text-[11px] text-slate-500 backdrop-blur">
          <span>WellStat CBP · Cognitive Building Platform</span>
          <span>
            Last updated:{' '}
            {lastUpdated ? lastUpdated.toLocaleTimeString() : '—'} ·{' '}
            {now.toLocaleTimeString()}
          </span>
        </footer>
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium transition-all duration-200 ${
        active
          ? 'bg-teal/15 text-teal-300 border border-teal/40'
          : 'text-slate-400 hover:text-slate-200 border border-transparent hover:bg-navy-800/50'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

export default App;
