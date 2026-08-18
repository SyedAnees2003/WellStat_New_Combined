import type {
  HealthResponse,
  Alert,
  Device,
  Ticket,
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
  LiveCameraResponse,
  BillingSummary,
  Building,
  Notification,
  EmsCost,
  EmsWeekForecastDay,
  FootfallSummary,
} from '@/types';

export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5001';
export const REFRESH_MS = 30_000;
export const VIDEO_STREAM_URL = '/api/video/stream';
export const VIDEO_STREAM_PLAIN_URL = '/api/video/stream-plain';

class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

async function getJSON<T>(path: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { signal });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError('API unreachable');
  }
  if (!res.ok) throw new ApiError(`API ${res.status}`);
  return res.json() as Promise<T>;
}

export const api = {
  health: (s?: AbortSignal) => getJSON<HealthResponse>('/api/health', s),
  alerts: (s?: AbortSignal) => getJSON<Alert[]>('/api/alerts', s),
  devices: (s?: AbortSignal) => getJSON<Device[]>('/api/devices', s),
  tickets: (s?: AbortSignal) => getJSON<Ticket[]>('/api/tickets', s),
  footfall: (s?: AbortSignal) => getJSON<FootfallReading[]>('/api/footfall', s),
  emsCurrent: (s?: AbortSignal) => getJSON<EmsCurrent>('/api/ems/current', s),
  emsForecast: (s?: AbortSignal) => getJSON<EmsForecast>('/api/ems/forecast', s),
  briefing: (s?: AbortSignal) => getJSON<Briefing>('/api/briefing', s),
  correlations: (s?: AbortSignal) => getJSON<Correlation[]>('/api/correlations', s),
  iaqLatest: (s?: AbortSignal) => getJSON<IaqReading[]>('/api/iaq/latest', s),
  billingAlerts: (s?: AbortSignal) => getJSON<BillingAlert[]>('/api/billing/alerts', s),
  civilScore: (s?: AbortSignal) => getJSON<CivilScore>('/api/ems/civil-score', s),
  emsFloors: (s?: AbortSignal) => getJSON<FloorLoad[]>('/api/ems/floors', s),
  footfallAlerts: (s?: AbortSignal) => getJSON<OccupancyWasteAlert[]>('/api/footfall/alerts', s),
  footfallLive: (s?: AbortSignal) => getJSON<FootfallLive>('/api/footfall/live', s),
  liveCamera: (s?: AbortSignal) => getJSON<LiveCameraResponse>('/api/footfall/live-camera', s),
  billingSummary: (s?: AbortSignal) => getJSON<BillingSummary[]>('/api/billing/summary', s),
  buildings: (s?: AbortSignal) => getJSON<Building[]>('/api/buildings', s),
  notifications: (s?: AbortSignal) => getJSON<Notification[]>('/api/notifications', s),
  emsCost: (s?: AbortSignal) => getJSON<EmsCost>('/api/ems/cost', s),
  emsForecastWeek: (s?: AbortSignal) => getJSON<EmsWeekForecastDay[]>('/api/ems/forecast/week', s),
  footfallSummary: (s?: AbortSignal) => getJSON<FootfallSummary>('/api/footfall/summary', s),
  sendTestNotification: () =>
    fetch(`${API_BASE}/api/notifications/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_type: 'OCCUPANCY_WASTE',
        floor: 2,
        details: { occupancy: 8, load_pct: 68 },
      }),
    }).then((r) => { if (!r.ok) throw new ApiError(`test notification failed (${r.status})`); return r.json(); }),
};

export { ApiError };
