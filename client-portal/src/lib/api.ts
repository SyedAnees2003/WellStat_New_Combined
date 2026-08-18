import {
  clientInfo,
  healthScore as defaultHealth,
  occupancy as defaultOccupancy,
  airQuality as defaultAir,
  energyCost as defaultEnergy,
  billing as defaultBilling,
  devices as defaultDevices,
  deviceSummary as defaultDeviceSummary,
  energyScreen as defaultEnergyScreen,
  insights as defaultInsights,
} from '@/data/building';
import type {
  Status,
  HealthScore,
  Occupancy,
  AirQuality,
  EnergyCost,
  EnergyTrend,
  Billing,
  Device,
  DeviceSummary,
  EnergyScreenData,
  Insight,
} from '@/data/building';

export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5001';

const REFRESH_MS = 20000;

export { clientInfo, REFRESH_MS };

async function getJSON<T>(path: string, timeoutMs = 4000): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(t);
  }
}

function pick<T = unknown>(obj: unknown, keys: string[]): T | undefined {
  if (!obj || typeof obj !== 'object') return undefined;
  const o = obj as Record<string, unknown>;
  for (const k of keys) {
    if (o[k] !== undefined && o[k] !== null) return o[k] as T;
  }
  return undefined;
}

function pickDeep<T = unknown>(obj: unknown, paths: string[][]): T | undefined {
  if (!obj || typeof obj !== 'object') return undefined;
  for (const path of paths) {
    let cur: unknown = obj;
    let found = true;
    for (const seg of path) {
      if (cur && typeof cur === 'object' && (cur as Record<string, unknown>)[seg] !== undefined) {
        cur = (cur as Record<string, unknown>)[seg];
      } else {
        found = false;
        break;
      }
    }
    if (found && cur !== undefined && cur !== null) return cur as T;
  }
  return undefined;
}

function toNum(v: unknown): number | undefined {
  if (v === undefined || v === null) return undefined;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^\d.\-]/g, ''));
  return Number.isFinite(n) ? n : undefined;
}

function normalizeStatus(raw: unknown): Status {
  const s = String(raw ?? '').toLowerCase().trim();
  if (['healthy', 'ok', 'good', 'normal', 'green', 'online', 'active', 'low'].includes(s)) return 'healthy';
  if (['fault', 'critical', 'error', 'down', 'offline', 'red', 'bad', 'fail', 'dead'].includes(s)) return 'fault';
  if (['warning', 'warn', 'alert', 'caution', 'amber', 'yellow', 'elevated', 'medium'].includes(s)) return 'warning';
  if (toNum(raw) !== undefined) {
    const n = toNum(raw)!;
    if (n >= 2) return 'fault';
    if (n >= 1) return 'warning';
    return 'healthy';
  }
  return 'healthy';
}

function inferAirStatus(co2: number): Status {
  if (co2 >= 1000) return 'warning';
  return 'healthy';
}

function inferHealthLabel(score: number): string {
  if (score >= 80) return 'Looking great';
  if (score >= 65) return 'Looking good';
  if (score >= 50) return 'Could be better';
  return 'Needs attention';
}

function inferAirRating(co2: number): string {
  if (co2 < 700) return 'Good';
  if (co2 < 1000) return 'Fair';
  return 'Poor';
}

function fmtINR(n: number): string {
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(1)}K`;
  return `₹${n}`;
}

export async function fetchHealth(): Promise<HealthScore> {
  try {
    const d = await getJSON<unknown>('/api/health');
    const score = toNum(pick(d, ['score', 'health_score', 'value', 'healthScore'])) ?? defaultHealth.score;
    const outOf = toNum(pick(d, ['out_of', 'max', 'total', 'outOf'])) ?? defaultHealth.outOf;
    const status = normalizeStatus(pick(d, ['status', 'state'])) ?? 'healthy';
    const label = pick<string>(d, ['label', 'summary', 'message']) ?? inferHealthLabel(score);
    return { score, outOf, status, label };
  } catch {
    return defaultHealth;
  }
}

export async function fetchAirQuality(): Promise<AirQuality> {
  try {
    const d = await getJSON<unknown>('/api/iaq/latest');
    const raw = Array.isArray(d) ? d[0] : d;
    const co2 = toNum(pick(raw, ['co2', 'co_2', 'co2_ppm', 'co2Ppm'])) ?? defaultAir.co2;
    const rating = pick<string>(raw, ['rating', 'quality', 'aqi_label', 'label']) ?? inferAirRating(co2);
    const status = normalizeStatus(pick(raw, ['status', 'state'])) ?? inferAirStatus(co2);
    return { rating, co2, status };
  } catch {
    return defaultAir;
  }
}

export async function fetchOccupancy(): Promise<Occupancy> {
  try {
    const d = await getJSON<unknown>('/api/footfall/live-camera');
    const count =
      toNum(pick(d, ['count', 'people', 'occupancy', 'live_count', 'liveCount', 'current', 'present'])) ??
      toNum(pickDeep(d, [['data', 'count'], ['data', 'people'], ['live', 'count']])) ??
      defaultOccupancy.count;
    return { count, label: defaultOccupancy.label };
  } catch {
    return defaultOccupancy;
  }
}

export async function fetchEnergyCost(): Promise<{ energyCost: EnergyCost; energyScreen: EnergyScreenData }> {
  try {
    const d = await getJSON<unknown>('/api/ems/cost');
    const todayNum = toNum(pick(d, ['today', 'today_cost', 'todayCost', 'cost_today', 'costToday']));
    const mtdNum = toNum(pick(d, ['month_to_date', 'monthToDate', 'mtd', 'month', 'month_so_far']));

    const today = todayNum !== undefined ? fmtINR(todayNum) : defaultEnergy.today;
    const monthToDate = mtdNum !== undefined ? fmtINR(mtdNum) : defaultEnergy.monthToDate;

    const perFloorRaw = pick<unknown[]>(d, ['per_floor', 'perFloor', 'floors', 'by_floor', 'byFloor']);
    let perFloor = defaultEnergyScreen.perFloor;
    if (Array.isArray(perFloorRaw) && perFloorRaw.length) {
      perFloor = perFloorRaw.slice(0, 8).map((f, i) => {
        const cost = toNum(pick(f, ['cost', 'value', 'amount'])) ?? 0;
        const floor = pick<string>(f, ['floor', 'name', 'label']) ?? `Floor ${i + 3}`;
        return { floor, cost, costLabel: fmtINR(cost) };
      });
    }

    const todayCostSub = defaultEnergyScreen.todayCostSub;
    const weekly = defaultEnergyScreen.weekly;
    const weeklyInsight = defaultEnergyScreen.weeklyInsight;

    let trend: EnergyTrend | undefined;
    const yesterdayNum = toNum(pick(d, ['yesterday', 'yesterday_cost', 'yesterdayCost', 'cost_yesterday', 'prev_day', 'previous_day', 'comparison', 'vs_yesterday']));
    if (todayNum !== undefined && yesterdayNum !== undefined && yesterdayNum > 0) {
      const pct = Math.round(((todayNum - yesterdayNum) / yesterdayNum) * 100);
      trend = { pct: Math.abs(pct), direction: pct >= 0 ? 'up' : 'down' };
    }

    return {
      energyCost: { today, monthToDate },
      energyScreen: { todayCost: today, todayCostSub, perFloor, weekly, weeklyInsight, ...(trend ? { trend } : {}) },
    };
  } catch {
    return { energyCost: defaultEnergy, energyScreen: defaultEnergyScreen };
  }
}

export async function fetchWeeklyForecast(): Promise<{ weekly: EnergyScreenData['weekly']; weeklyInsight: string }> {
  try {
    const d = await getJSON<unknown>('/api/ems/forecast/week');
    const arr = pick<unknown[]>(d, ['days', 'forecast', 'week', 'data', 'series']);
    let weekly = defaultEnergyScreen.weekly;
    if (Array.isArray(arr) && arr.length) {
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      weekly = arr.slice(0, 7).map((day, i) => {
        const cost = toNum(pick(day, ['cost', 'value', 'amount', 'total'])) ?? 0;
        const dayName = pick<string>(day, ['day', 'label', 'name']) ?? days[i] ?? `Day ${i + 1}`;
        const flag = pick<string>(day, ['flag', 'note', 'alert', 'anomaly']) ?? undefined;
        return { day: dayName, cost, ...(flag ? { flag } : {}) };
      });
    }
    const insight = pick<string>(d, ['insight', 'summary', 'note', 'message']) ?? defaultEnergyScreen.weeklyInsight;
    return { weekly, weeklyInsight: insight };
  } catch {
    return { weekly: defaultEnergyScreen.weekly, weeklyInsight: defaultEnergyScreen.weeklyInsight };
  }
}

const deviceTypeHints: Record<string, Device['type']> = {
  iaq: 'iaq',
  air: 'iaq',
  co2: 'iaq',
  hvac: 'hvac',
  therm: 'hvac',
  temp: 'hvac',
  occ: 'occupancy',
  footfall: 'occupancy',
  people: 'occupancy',
  meter: 'meter',
  smart: 'meter',
  ems: 'meter',
  energy: 'meter',
};

function inferDeviceType(name: string): Device['type'] {
  const n = name.toLowerCase();
  for (const key of Object.keys(deviceTypeHints)) {
    if (n.includes(key)) return deviceTypeHints[key];
  }
  return 'iaq';
}

export async function fetchDevices(): Promise<{ devices: Device[]; deviceSummary: DeviceSummary }> {
  try {
    const d = await getJSON<unknown>('/api/devices');
    const arr = pick<unknown[]>(d, ['devices', 'data', 'items', 'list']);
    if (!Array.isArray(arr) || !arr.length) {
      return { devices: defaultDevices, deviceSummary: defaultDeviceSummary };
    }
    const devices: Device[] = arr.map((dev, i) => {
      const name = pick<string>(dev, ['name', 'device_id', 'id', 'deviceName']) ?? `Device ${i + 1}`;
      const id = pick<string>(dev, ['id', 'device_id', 'deviceId']) ?? name.toLowerCase().replace(/\s+/g, '-');
      const location = pick<string>(dev, ['location', 'room', 'zone', 'floor_room', 'place']) ?? '—';
      const status = normalizeStatus(pick(dev, ['status', 'state', 'health']));
      const typeRaw = pick<string>(dev, ['type', 'kind', 'category']) ?? '';
      const type = (['iaq', 'hvac', 'occupancy', 'meter'].includes(typeRaw) ? typeRaw : inferDeviceType(name)) as Device['type'];
      const reading = pick<string>(dev, ['reading', 'value', 'latest', 'current', 'last_reading']) ?? '—';
      const note = pick<string>(dev, ['note', 'message', 'issue', 'alert']) ?? undefined;
      return { id, name, type, location, status, reading, ...(note ? { note } : {}) };
    });

    const total = devices.length;
    const healthy = devices.filter((x) => x.status === 'healthy').length;
    const deviceSummary: DeviceSummary = {
      total,
      healthy,
      label: `${healthy} of ${total} devices healthy`,
    };
    return { devices, deviceSummary };
  } catch {
    return { devices: defaultDevices, deviceSummary: defaultDeviceSummary };
  }
}

export async function fetchBilling(): Promise<Billing> {
  try {
    const d = await getJSON<unknown>('/api/billing/alerts');
    const arr = Array.isArray(d) ? d : pick<unknown[]>(d, ['alerts', 'data', 'items']);
    const item = arr && arr.length ? arr[0] : d;
    const thisMonth = toNum(pick(item, ['this_month', 'thisMonth', 'current', 'amount', 'cost'])) ?? defaultBilling.thisMonth;
    const lastMonth = toNum(pick(item, ['last_month', 'lastMonth', 'previous', 'baseline'])) ?? defaultBilling.lastMonth;
    const anomalyNote = pick<string>(item, ['note', 'message', 'reason', 'description', 'anomaly_note']) ?? defaultBilling.anomalyNote;
    const anomaly = pick<boolean>(item, ['anomaly', 'flagged', 'is_anomaly']) ?? thisMonth > lastMonth * 1.5;
    return {
      thisMonth,
      lastMonth,
      thisMonthLabel: defaultBilling.thisMonthLabel,
      lastMonthLabel: defaultBilling.lastMonthLabel,
      anomaly: !!anomaly,
      anomalyNote,
    };
  } catch {
    return defaultBilling;
  }
}

export interface PowerNow {
  kw: number;
  label: string;
}

export interface EfficiencyScore {
  score: number;
  outOf: number;
  status: Status;
  label: string;
}

export const defaultPowerNow: PowerNow = {
  kw: 12.4,
  label: 'kW right now',
};

export const defaultEfficiency: EfficiencyScore = {
  score: 78,
  outOf: 100,
  status: 'healthy',
  label: 'Efficient',
};

export async function fetchPowerNow(): Promise<PowerNow> {
  try {
    const d = await getJSON<unknown>('/api/ems/current');
    const raw = Array.isArray(d) ? d[0] : d;
    const kw =
      toNum(pick(raw, ['kw', 'power', 'load', 'current_kw', 'currentKw', 'value', 'power_kw', 'powerKw'])) ??
      defaultPowerNow.kw;
    return { kw, label: defaultPowerNow.label };
  } catch {
    return defaultPowerNow;
  }
}

function inferEfficiencyLabel(score: number): string {
  if (score >= 80) return 'Excellent';
  if (score >= 65) return 'Efficient';
  if (score >= 50) return 'Fair';
  return 'Needs work';
}

export async function fetchEfficiencyScore(): Promise<EfficiencyScore> {
  try {
    const d = await getJSON<unknown>('/api/ems/civil-score');
    const raw = Array.isArray(d) ? d[0] : d;
    const score =
      toNum(pick(raw, ['score', 'civil_score', 'civilScore', 'value', 'efficiency', 'rating'])) ??
      defaultEfficiency.score;
    const outOf = toNum(pick(raw, ['out_of', 'max', 'total', 'outOf'])) ?? defaultEfficiency.outOf;
    const status = normalizeStatus(pick(raw, ['status', 'state'])) ?? 'healthy';
    const label = pick<string>(raw, ['label', 'summary', 'message']) ?? inferEfficiencyLabel(score);
    return { score, outOf, status, label };
  } catch {
    return defaultEfficiency;
  }
}

export async function fetchBriefing(): Promise<Insight | null> {
  try {
    const d = await getJSON<unknown>('/api/briefing');
    const text =
      pick<string>(d, ['briefing', 'text', 'message', 'summary', 'narrative']) ??
      (typeof d === 'string' ? d : null);
    if (!text) return null;
    return {
      id: 'briefing',
      tone: 'info',
      icon: 'wind',
      title: 'Latest briefing',
      body: text,
    };
  } catch {
    return null;
  }
}

export interface WellStatData {
  clientInfo: typeof clientInfo;
  healthScore: HealthScore;
  occupancy: Occupancy;
  airQuality: AirQuality;
  energyCost: EnergyCost;
  energyScreen: EnergyScreenData;
  devices: Device[];
  deviceSummary: DeviceSummary;
  billing: Billing;
  insights: Insight[];
  powerNow: PowerNow;
  efficiencyScore: EfficiencyScore;
}

export const defaultData: WellStatData = {
  clientInfo,
  healthScore: defaultHealth,
  occupancy: defaultOccupancy,
  airQuality: defaultAir,
  energyCost: defaultEnergy,
  energyScreen: defaultEnergyScreen,
  devices: defaultDevices,
  deviceSummary: defaultDeviceSummary,
  billing: defaultBilling,
  insights: defaultInsights,
  powerNow: defaultPowerNow,
  efficiencyScore: defaultEfficiency,
};

export async function fetchAll(): Promise<WellStatData> {
  const [health, air, occ, energy, forecast, devs, billing, briefing, powerNow, efficiency] = await Promise.all([
    fetchHealth(),
    fetchAirQuality(),
    fetchOccupancy(),
    fetchEnergyCost(),
    fetchWeeklyForecast(),
    fetchDevices(),
    fetchBilling(),
    fetchBriefing(),
    fetchPowerNow(),
    fetchEfficiencyScore(),
  ]);

  const energyScreen: EnergyScreenData = {
    ...energy.energyScreen,
    weekly: forecast.weekly,
    weeklyInsight: forecast.weeklyInsight,
  };

  const baseInsights = briefing ? [briefing, ...defaultInsights] : defaultInsights;

  return {
    clientInfo,
    healthScore: health,
    occupancy: occ,
    airQuality: air,
    energyCost: energy.energyCost,
    energyScreen,
    devices: devs.devices,
    deviceSummary: devs.deviceSummary,
    billing,
    insights: baseInsights,
    powerNow,
    efficiencyScore: efficiency,
  };
}

// A fetch is considered "live" only if every critical endpoint answered without
// throwing. Each fetch above already swallows its own error and returns the
// fallback, so to know whether we're truly live we re-probe the cheapest
// endpoint separately.
export async function pingBackend(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/api/health`, {
      signal: AbortSignal.timeout(3000),
      headers: { Accept: 'application/json' },
    });
    return res.ok;
  } catch {
    return false;
  }
}
