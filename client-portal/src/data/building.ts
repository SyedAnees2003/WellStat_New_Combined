export type Status = 'healthy' | 'warning' | 'fault';

export interface ClientInfo {
  client: string;
  building: string;
  floor: string;
}

export interface HealthScore {
  score: number;
  outOf: number;
  status: Status;
  label: string;
}

export interface Occupancy {
  count: number;
  label: string;
}

export interface AirQuality {
  rating: string;
  co2: number;
  status: Status;
}

export interface EnergyCost {
  today: string;
  monthToDate: string;
}

export interface Billing {
  thisMonth: number;
  lastMonth: number;
  thisMonthLabel: string;
  lastMonthLabel: string;
  anomaly: boolean;
  anomalyNote: string;
}

export interface Insight {
  id: string;
  tone: 'positive' | 'info';
  icon: 'leaf' | 'wind';
  title: string;
  body: string;
}

export const clientInfo: ClientInfo = {
  client: 'GWC Data.AI',
  building: 'World Trade Centre Chennai',
  floor: 'Floor 7',
};

export const healthScore: HealthScore = {
  score: 74,
  outOf: 100,
  status: 'healthy',
  label: 'Looking good',
};

export const occupancy: Occupancy = {
  count: 12,
  label: 'people right now',
};

export const airQuality: AirQuality = {
  rating: 'Good',
  co2: 612,
  status: 'healthy',
};

export const energyCost: EnergyCost = {
  today: '₹1.2L',
  monthToDate: '₹18.4L',
};

export const billing: Billing = {
  thisMonth: 290000,
  lastMonth: 86200,
  thisMonthLabel: 'This month',
  lastMonthLabel: 'Last month',
  anomaly: true,
  anomalyNote: 'Much higher than last month — worth a look',
};

export type DeviceType = 'iaq' | 'hvac' | 'occupancy' | 'meter';

export interface Device {
  id: string;
  name: string;
  type: DeviceType;
  location: string;
  status: Status;
  reading: string;
  note?: string;
}

export const devices: Device[] = [
  { id: 'iaq-f1r1', name: 'IAQ-F1R1', type: 'iaq', location: 'Floor 3 · Room 1', status: 'healthy', reading: 'CO2: 640 ppm' },
  { id: 'iaq-f1r2', name: 'IAQ-F1R2', type: 'iaq', location: 'Floor 3 · Room 2', status: 'healthy', reading: 'CO2: 598 ppm' },
  { id: 'iaq-f1r3', name: 'IAQ-F1R3', type: 'iaq', location: 'Floor 3 · Room 3', status: 'healthy', reading: 'CO2: 612 ppm' },
  { id: 'iaq-f1r4', name: 'IAQ-F1R4', type: 'iaq', location: 'Floor 3 · Room 4', status: 'warning', reading: 'CO2: 980 ppm', note: 'CO2 creeping up — keep an eye on ventilation' },
  { id: 'iaq-f1r5', name: 'IAQ-F1R5', type: 'iaq', location: 'Floor 3 · Room 5', status: 'healthy', reading: 'CO2: 604 ppm' },
  { id: 'iaq-f2r1', name: 'IAQ-F2R1', type: 'iaq', location: 'Floor 4 · Room 1', status: 'healthy', reading: 'CO2: 570 ppm' },
  { id: 'hvac-01', name: 'HVAC-CTRL-01', type: 'hvac', location: 'Floor 3 · Core', status: 'healthy', reading: 'Supply: 22.4°C' },
  { id: 'occ-01', name: 'OCC-01', type: 'occupancy', location: 'Floor 3 · Open area', status: 'healthy', reading: '12 people' },
  { id: 'meter-01', name: 'SMART-MTR-01', type: 'meter', location: 'Floor 3 · Panel A', status: 'healthy', reading: 'Load: 12.4 kW' },
  { id: 'iaq-f2r2', name: 'IAQ-F2R2', type: 'iaq', location: 'Floor 4 · Room 2', status: 'fault', reading: 'No data', note: 'Device offline — maintenance ticket raised' },
];

export interface DeviceSummary {
  total: number;
  healthy: number;
  label: string;
}

export const deviceSummary: DeviceSummary = {
  total: 20,
  healthy: 18,
  label: '18 of 20 devices healthy',
};

export interface EnergyTrend {
  pct: number;
  direction: 'up' | 'down';
}

export interface EnergyScreenData {
  todayCost: string;
  todayCostSub: string;
  perFloor: { floor: string; cost: number; costLabel: string }[];
  weekly: { day: string; cost: number; flag?: string }[];
  weeklyInsight: string;
  trend?: EnergyTrend;
}

export const energyScreen: EnergyScreenData = {
  todayCost: '₹1.2L',
  todayCostSub: 'so far today across your floors',
  perFloor: [
    { floor: 'Floor 3', cost: 42000, costLabel: '₹42K' },
    { floor: 'Floor 4', cost: 31000, costLabel: '₹31K' },
    { floor: 'Floor 5', cost: 28000, costLabel: '₹28K' },
    { floor: 'Floor 6', cost: 19000, costLabel: '₹19K' },
    { floor: 'Floor 7', cost: 12000, costLabel: '₹12K' },
  ],
  weekly: [
    { day: 'Mon', cost: 124000, flag: 'Higher than usual — Monday' },
    { day: 'Tue', cost: 88000 },
    { day: 'Wed', cost: 92000 },
    { day: 'Thu', cost: 76000 },
    { day: 'Fri', cost: 64000 },
    { day: 'Sat', cost: 18000 },
    { day: 'Sun', cost: 12000 },
  ],
  weeklyInsight: 'Your building used ₹12,400 less than last week',
};

export const insights: Insight[] = [
  {
    id: 'power-down',
    tone: 'positive',
    icon: 'leaf',
    title: 'Your floor used 15% less power than usual this week',
    body: 'Nice work — that adds up to real savings across the week. Keep it up and you may see a lower bill next cycle.',
  },
  {
    id: 'air-good',
    tone: 'info',
    icon: 'wind',
    title: 'Air quality has been consistently good this month',
    body: 'CO2 levels have stayed well within a comfortable range every day this month, so the air in your space has been fresh and easy to breathe.',
  },
];
