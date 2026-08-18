export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type RiskLevel = 'safe' | 'elevated' | 'high' | 'critical';

export interface HealthResponse {
  composite: number;
  status: string;
  components: {
    iaq?: number;
    ems?: number;
    occupancy?: number;
    device?: number;
    open_items?: number;
  };
}

export interface Alert {
  type: string;
  severity: Severity;
  floor?: number;
  room?: string;
  message: string;
  action: string;
  timestamp: string;
  suppressed?: boolean;
}

export interface Device {
  device_id: string;
  floor: number;
  room: string;
  status: string;
  color: 'green' | 'amber' | 'red' | 'grey';
  label: string;
  tooltip: string;
}

export interface Ticket {
  ticket_id: string;
  device_id?: string;
  floor?: number;
  room?: string;
  issue: string;
  priority?: string;
  status: string;
  created_at?: string;
}

export interface FootfallReading {
  timestamp: string;
  person_count: number;
  zone: string;
}

export interface EmsCurrent {
  current_load_kw: number;
  sanctioned_limit_kw: number;
  pct_of_limit: number;
}

export interface EmsForecast {
  predicted_peak_kw: number;
  predicted_peak_time: string;
  risk_level: RiskLevel;
  recommended_action: string;
}

export interface EmsCost {
  today_cost_inr: number;
  yesterday_cost_inr: number;
  mtd_cost_inr: number;
  per_floor_cost_today: Record<string, number>;
  most_expensive_floor: number;
  most_expensive_floor_cost: number;
  peak_hour_cost: number;
  offpeak_hour_cost: number;
  projected_month_cost: number;
}

export interface EmsWeekForecastDay {
  date: string;
  day_label: string;
  predicted_peak_kw: number;
  predicted_peak_time: string;
  risk_level: 'HIGH' | 'MODERATE' | 'LOW';
  is_weekend: boolean;
  is_holiday: boolean;
  event_note: string;
}

export interface FootfallSummary {
  current: number;
  peak: number;
  average: number;
}

export interface Briefing {
  briefing: string;
  generated_at: string;
}

export interface Correlation {
  domains: string;
  description: string;
  confidence?: number;
  severity?: Severity;
  timestamp?: string;
}

export interface IaqReading {
  device_id: string;
  floor?: number;
  room?: string;
  status: string;
  co2?: number;
  temp?: number;
  humidity?: number;
  pm25?: number;
  voc?: number;
  timestamp?: string;
}

export interface BillingAlert {
  tenant: string;
  bill_type: string;
  current_amount: number;
  previous_amount: number;
  pct_increase: number;
  severity: 'CRITICAL' | 'WARNING' | 'INFO' | string;
  probable_cause: string;
  action: string;
}

export interface CivilScore {
  score: number;
  rating: string;
  breaches_this_month: number;
}

export interface FloorLoad {
  floor: number;
  load_kw: number;
}

export interface OccupancyWasteAlert {
  type: string;
  floor: number;
  estimated_waste_inr: number;
  action: string;
}

export interface FootfallLiveSample {
  timestamp: string;
  person_count: number;
  frame: number;
  zone: string;
}

export interface FootfallLive {
  source: string;
  count: number;
  peak: number;
  average: number;
  zone: string;
  data: FootfallLiveSample[];
}

export interface LiveCameraInfo {
  count: number;
  timestamp: string;
  zone: string;
}

export interface LiveCameraResponse {
  source: string;
  status: string;
  total: number;
  cameras: Record<string, LiveCameraInfo>;
}

export interface BillingSummary {
  tenant: string;
  month: string;
  total_amount: number;
}

export interface Building {
  building_id: string;
  name: string;
  client: string;
  city: string;
  floors: number;
  total_devices: number;
  healthy_devices: number;
  status: string;
  health_score: number;
  health_status: string;
  agents_running: number;
  active_alerts: number;
  critical_alerts: number;
  last_updated: string;
  load_pct: number;
  occupancy: number;
}

export interface Notification {
  timestamp: string;
  event_type: string;
  floor: number | null;
  message: string;
  channel: string;
  success: boolean;
}
