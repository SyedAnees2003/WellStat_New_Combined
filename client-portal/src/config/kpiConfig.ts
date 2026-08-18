export type KpiStatus = 'live' | 'unavailable';

export interface KpiConfig {
  id: string;
  label: string;
  enabled: boolean;
  status: KpiStatus;
}

export const KPI_CONFIG: KpiConfig[] = [
  { id: 'occupancy', label: 'Real-time Occupancy', enabled: true, status: 'live' },
  { id: 'airQuality', label: 'Air Quality', enabled: true, status: 'live' },
  { id: 'hvacLoad', label: 'HVAC Activity', enabled: true, status: 'live' },
  { id: 'powerNow', label: 'Power Consumption', enabled: true, status: 'live' },
  { id: 'costToday', label: 'Energy Cost Today', enabled: true, status: 'live' },
  { id: 'billingTrend', label: 'Billing vs Last Month', enabled: true, status: 'live' },
  { id: 'healthScore', label: 'Building Health Score', enabled: true, status: 'live' },
  { id: 'deviceHealth', label: 'Device Health Summary', enabled: true, status: 'live' },
  { id: 'efficiencyScore', label: 'Energy Efficiency Score', enabled: true, status: 'live' },
  { id: 'tempHumidity', label: 'Temperature & Humidity', enabled: true, status: 'unavailable' },
  { id: 'carbonFootprint', label: 'Carbon Footprint', enabled: true, status: 'unavailable' },
  { id: 'deviceFaultStatus', label: 'Device Fault Status Line', enabled: true, status: 'live' },
  { id: 'energyTrend', label: 'Energy Day-over-Day Trend', enabled: true, status: 'live' },
];

const configMap = new Map(KPI_CONFIG.map((k) => [k.id, k]));

export function getKpi(id: string): KpiConfig | undefined {
  return configMap.get(id);
}

export function isKpiEnabled(id: string): boolean {
  return getKpi(id)?.enabled ?? false;
}

export function getKpiStatus(id: string): KpiStatus {
  return getKpi(id)?.status ?? 'live';
}
