import { Cpu, Wind, Thermometer, Users, Zap, AlertTriangle, CircleCheck } from 'lucide-react';
import { useWellStat } from '@/data/WellStatContext';
import { isKpiEnabled } from '@/config/kpiConfig';
import type { Device, DeviceType, Status } from '@/data/building';

const typeIcon: Record<DeviceType, typeof Wind> = {
  iaq: Wind,
  hvac: Thermometer,
  occupancy: Users,
  meter: Zap,
};

const typeLabel: Record<DeviceType, string> = {
  iaq: 'Air quality sensor',
  hvac: 'HVAC controller',
  occupancy: 'Occupancy sensor',
  meter: 'Smart meter',
};

const statusStyle: Record<Status, { dot: string; chip: string }> = {
  healthy: { dot: 'bg-healthy', chip: 'bg-healthy/15 text-healthy ring-healthy/30' },
  warning: { dot: 'bg-warning', chip: 'bg-warning/15 text-warning ring-warning/30' },
  fault: { dot: 'bg-fault', chip: 'bg-fault/15 text-fault ring-fault/30' },
};

const statusLabel: Record<Status, string> = {
  healthy: 'Healthy',
  warning: 'Warning',
  fault: 'Fault',
};

function DeviceCard({ device, index }: { device: Device; index: number }) {
  const Icon = typeIcon[device.type];
  const style = statusStyle[device.status];

  return (
    <div
      className="flex flex-col gap-4 rounded-2xl bg-navy-800/60 p-5 ring-1 ring-white/5 transition-transform duration-300 hover:-translate-y-0.5 animate-fade-in-up"
      style={{ animationDelay: `${index * 50}ms` }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 text-navy-100">
            <Icon className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-semibold text-white">{device.name}</p>
            <p className="text-xs text-navy-300">{typeLabel[device.type]}</p>
          </div>
        </div>
        <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${style.chip}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
          {statusLabel[device.status]}
        </span>
      </div>

      <div>
        <p className="text-sm text-navy-200">{device.location}</p>
        <p className="mt-1 text-base font-medium text-white">{device.reading}</p>
      </div>

      {device.note && isKpiEnabled('deviceFaultStatus') && device.status !== 'healthy' && (
        <div
          className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs ${
            device.status === 'fault' ? 'bg-fault/10 text-navy-100' : 'bg-warning/10 text-navy-100'
          }`}
        >
          {device.status === 'fault' ? (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fault" />
          ) : (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
          )}
          <span>{device.note}</span>
        </div>
      )}
    </div>
  );
}

export function DevicesScreen() {
  const { data } = useWellStat();
  const { devices, deviceSummary, clientInfo } = data;
  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <div className="animate-fade-in-up">
        <p className="text-sm font-medium text-teal">Devices</p>
        <h1 className="mt-1 text-3xl font-semibold text-white sm:text-4xl">
          Your devices are mostly running smoothly
        </h1>
        <p className="mt-2 text-navy-200">
          {clientInfo.building} · {clientInfo.floor}
        </p>
      </div>

      <div
        className="mt-6 flex flex-col items-start gap-3 rounded-2xl bg-gradient-to-r from-healthy/15 to-navy-800/40 p-5 ring-1 ring-healthy/20 sm:flex-row sm:items-center sm:justify-between animate-fade-in-up"
        style={{ animationDelay: '60ms' }}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-healthy/20 text-healthy">
            <CircleCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xl font-semibold text-white">{deviceSummary.label}</p>
            <p className="text-sm text-navy-200">Most things are working as they should</p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-navy-900/50 px-3 py-1.5 text-xs text-navy-200">
          <Cpu className="h-3.5 w-3.5 text-teal" />
          {deviceSummary.total} devices tracked
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {devices.map((device, i) => (
          <DeviceCard key={device.id} device={device} index={i} />
        ))}
      </div>
    </div>
  );
}
