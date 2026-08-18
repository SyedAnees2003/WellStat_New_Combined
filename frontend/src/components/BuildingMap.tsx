import { useMemo, useState, useRef, useEffect } from 'react';
import { Building2, X, RotateCcw, Loader2, AlertCircle } from 'lucide-react';
import type { Device, Alert } from '@/types';
import { api, ApiError } from '@/api';

const STATUS_COLOR: Record<string, string> = {
  HEALTHY: '#1D9E75',
  FAULT: '#E24B4A',
  OFFLINE: '#EF9F27',
};

function colorToStatus(color: string): string {
  switch (color) {
    case 'green':
      return 'HEALTHY';
    case 'amber':
      return 'OFFLINE';
    case 'red':
      return 'FAULT';
    default:
      return 'OFFLINE';
  }
}

function classifyFloor(devices: Device[]): 'healthy' | 'fault' | 'offline' {
  const hasFault = devices.some(
    (d) => d.color === 'red' || d.status?.toUpperCase() === 'FAULT',
  );
  if (hasFault) return 'fault';
  const hasOffline = devices.some(
    (d) => d.color === 'amber' || d.status?.toUpperCase() === 'OFFLINE',
  );
  if (hasOffline) return 'offline';
  return 'healthy';
}

interface FloorSummary {
  floor: number;
  level: 'healthy' | 'fault' | 'offline';
  devices: Device[];
}

function roomNumber(room: string | number): number {
  if (typeof room === 'number') return room;
  const n = parseInt(room, 10);
  return isNaN(n) ? 1 : n;
}

// Room X positions as percentage of floor width (2D view)
const ROOM_X_PCT: Record<number, number> = { 1: 20, 2: 40, 3: 60, 4: 80 };

// Room X positions as percentage for isometric view
const ROOM_X_ISO: Record<number, number> = { 1: 12, 2: 32, 3: 55, 4: 78 };

// ─── Device Dot (shared) ─────────────────────────────────────

interface DeviceDotProps {
  device: Device;
  leftPct: number;
  dotColor: string;
  isFault: boolean;
  onClick: (d: Device) => void;
  size?: number;
}

function DeviceDot({ device, leftPct, dotColor, isFault, onClick, size = 14 }: DeviceDotProps) {
  const [hovered, setHovered] = useState(false);
  const status = (device.status || colorToStatus(device.color)).toUpperCase();

  const glowColor = isFault
    ? '#E24B4A'
    : dotColor === '#EF9F27'
      ? '#EF9F27'
      : '#1D9E75';
  const glowRgba = isFault
    ? 'rgba(226,75,74,0.5)'
    : dotColor === '#EF9F27'
      ? 'rgba(239,159,39,0.5)'
      : 'rgba(29,158,117,0.5)';

  return (
    <div
      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${leftPct}%` }}
    >
      <button
        onClick={(e) => {
          e.stopPropagation();
          onClick(device);
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={`block rounded-full transition-transform duration-150 hover:scale-150 ${
          isFault ? 'fault-dot' : ''
        }`}
        style={{
          width: size,
          height: size,
          background: dotColor,
          boxShadow: isFault
            ? `0 0 8px ${glowColor}, 0 0 16px ${glowRgba}`
            : `0 0 8px ${glowColor}, 0 0 16px ${glowRgba}`,
          cursor: 'pointer',
          border: 'none',
        }}
      />

      {hovered && (
        <div
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-navy-600 bg-navy-900 px-2.5 py-1.5 shadow-xl"
          style={{ fontSize: 11 }}
        >
          <div className="font-semibold text-teal">{device.device_id}</div>
          <div className="text-slate-400">
            {status} · Floor {device.floor} · Room {device.room}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 3D Isometric View (pure CSS) ───────────────────────────

interface IsoViewProps {
  floors: FloorSummary[];
  focusFloor: number | null;
  onDeviceClick: (d: Device) => void;
}

function IsoView({ floors, focusFloor, onDeviceClick }: IsoViewProps) {
  // F5 at top (idx 0), F1 at bottom (idx N-1)
  const sortedFloors = [...floors].sort((a, b) => b.floor - a.floor);

  return (
    <div
      className="relative overflow-hidden rounded-lg"
      style={{
        height: 420,
        width: '100%',
        background: 'linear-gradient(180deg, #0a1628 0%, #0d1b2a 100%)',
        perspective: '1200px',
        perspectiveOrigin: '50% 30%',
      }}
    >
      {/* Building floors — 3D stacked slabs */}
      <div
        className="absolute"
        style={{
          left: 0,
          top: 0,
          width: '100%',
          height: '100%',
          transformStyle: 'preserve-3d',
        }}
      >
        {sortedFloors.map((floor, idx) => {
          const isFault = floor.level === 'fault';
          const isOffline = floor.level === 'offline';
          const isHighlighted = focusFloor === floor.floor;

          const bg = isFault
            ? 'rgba(45, 12, 12, 0.95)'
            : isOffline
              ? 'rgba(40, 30, 5, 0.95)'
              : 'rgba(17, 34, 54, 0.95)';

          const borderColor = isFault
            ? '#E24B4A'
            : isOffline
              ? '#EF9F27'
              : '#28B5C8';

          const shadow = isFault
            ? '0 4px 20px rgba(226, 75, 74, 0.4)'
            : isHighlighted
              ? '0 4px 20px rgba(40, 181, 200, 0.3)'
              : '0 4px 20px rgba(40, 181, 200, 0.15)';

          // idx 0 = F5 (top), higher idx = lower floor
          const translateYVal = idx * -70;
          const translateZVal = idx * 60;

          return (
            <div
              key={floor.floor}
              className="absolute transition-all duration-500"
              style={{
                width: 340,
                height: 50,
                left: '50%',
                top: 280,
                transformOrigin: 'center center',
                transform: `translateX(-50%) rotateX(55deg) rotateZ(-25deg) translateY(${translateYVal}px) translateZ(${translateZVal}px) scale(${isHighlighted ? 1.05 : 1})`,
                background: bg,
                border: `1.5px solid ${borderColor}`,
                borderRadius: 4,
                boxShadow: shadow,
                backgroundImage:
                  'linear-gradient(rgba(40,181,200,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(40,181,200,0.05) 1px, transparent 1px)',
                backgroundSize: '30px 30px',
                opacity: focusFloor !== null && !isHighlighted ? 0.4 : 1,
              }}
            >
              {/* Floor label */}
              <div
                className="absolute"
                style={{
                  left: -45,
                  top: 14,
                  color: '#28B5C8',
                  fontSize: 13,
                  fontWeight: 'bold',
                }}
              >
                F{floor.floor}
              </div>

              {/* Status badge */}
              <div
                className="absolute"
                style={{
                  right: 8,
                  top: 12,
                  fontSize: 10,
                  fontWeight: 'bold',
                }}
              >
                <span
                  style={{
                    background: isFault
                      ? 'rgba(226,75,74,0.2)'
                      : isOffline
                        ? 'rgba(239,159,39,0.2)'
                        : 'rgba(29,158,117,0.2)',
                    color: isFault
                      ? '#E24B4A'
                      : isOffline
                        ? '#EF9F27'
                        : '#1D9E75',
                    padding: '2px 6px',
                    borderRadius: 3,
                  }}
                >
                  {isFault ? 'FAULT' : isOffline ? 'WARN' : 'OK'}
                </span>
              </div>

              {/* Device dots */}
              {floor.devices.map((d) => {
                const status = (d.status || '').toUpperCase();
                const isDevFault = status === 'FAULT' || d.color === 'red';
                const isDevOffline = status === 'OFFLINE' || d.color === 'amber';
                const dotColor = isDevFault
                  ? '#E24B4A'
                  : isDevOffline
                    ? '#EF9F27'
                    : '#1D9E75';
                const roomNum = roomNumber(d.room);
                const leftPct = ROOM_X_ISO[roomNum] ?? 50;

                return (
                  <DeviceDot
                    key={d.device_id}
                    device={d}
                    leftPct={leftPct}
                    dotColor={dotColor}
                    isFault={isDevFault}
                    onClick={onDeviceClick}
                    size={16}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── 2D Flat View ───────────────────────────────────────────

interface FloorMap2DProps {
  floors: FloorSummary[];
  focusFloor: number | null;
  onDeviceClick: (d: Device) => void;
  floorRefs: React.MutableRefObject<Record<number, HTMLDivElement | null>>;
}

function FloorMap2D({ floors, focusFloor, onDeviceClick, floorRefs }: FloorMap2DProps) {
  const sortedFloors = [...floors].sort((a, b) => b.floor - a.floor);

  return (
    <div
      className="overflow-y-auto rounded-lg border border-navy-700/50 bg-navy-950/60 p-2 scrollbar-thin"
      style={{ height: 380, borderRadius: 8 }}
    >
      <div className="flex flex-col gap-2 p-1">
        {sortedFloors.map((floor) => {
          const isFault = floor.level === 'fault';
          const isOffline = floor.level === 'offline';
          const isHighlighted = focusFloor === floor.floor;

          const barBg = isFault
            ? 'rgba(226,75,74,0.08)'
            : isOffline
              ? 'rgba(239,159,39,0.08)'
              : 'transparent';

          return (
            <div
              key={floor.floor}
              ref={(el) => {
                floorRefs.current[floor.floor] = el;
              }}
              className={`relative flex items-center rounded-lg border transition-all duration-300 ${
                isHighlighted
                  ? 'border-teal ring-1 ring-teal/40'
                  : isFault
                    ? 'border-red-500/30'
                    : isOffline
                      ? 'border-amber-500/30'
                      : 'border-teal/30'
              }`}
              style={{ height: 55, background: barBg }}
            >
              {/* Floor label */}
              <div className="flex w-10 shrink-0 items-center justify-center">
                <span className="text-xs font-bold text-teal">F{floor.floor}</span>
              </div>

              {/* Device dots */}
              <div className="relative h-full flex-1">
                {floor.devices.map((d) => {
                  const status = (d.status || '').toUpperCase();
                  const isDevFault = status === 'FAULT' || d.color === 'red';
                  const isDevOffline = status === 'OFFLINE' || d.color === 'amber';
                  const dotColor = isDevFault
                    ? '#E24B4A'
                    : isDevOffline
                      ? '#EF9F27'
                      : '#1D9E75';
                  const roomNum = roomNumber(d.room);
                  const leftPct = ROOM_X_PCT[roomNum] ?? 50;

                  return (
                    <DeviceDot
                      key={d.device_id}
                      device={d}
                      leftPct={leftPct}
                      dotColor={dotColor}
                      isFault={isDevFault}
                      onClick={onDeviceClick}
                    />
                  );
                })}
              </div>

              {/* Status badge */}
              <div className="flex w-14 shrink-0 items-center justify-center pr-2">
                <span
                  className="rounded px-1.5 py-0.5 text-[9px] font-bold"
                  style={{
                    background: isFault
                      ? 'rgba(226,75,74,0.15)'
                      : isOffline
                        ? 'rgba(239,159,39,0.15)'
                        : 'rgba(29,158,117,0.15)',
                    color: isFault ? '#E24B4A' : isOffline ? '#EF9F27' : '#1D9E75',
                  }}
                >
                  {isFault ? 'FAULT' : isOffline ? 'WARN' : 'OK'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Device Detail Drawer ───────────────────────────────────

function DeviceDrawer({ device, onClose }: { device: Device; onClose: () => void }) {
  const status = (device.status || '').toUpperCase();
  const colorHex =
    status === 'FAULT' || device.color === 'red'
      ? '#E24B4A'
      : status === 'OFFLINE' || device.color === 'amber'
        ? '#EF9F27'
        : '#1D9E75';

  const statusLabel =
    status === 'FAULT' || device.color === 'red'
      ? 'Fault'
      : status === 'OFFLINE' || device.color === 'amber'
        ? 'Offline'
        : 'Healthy';

  const badgeCls =
    status === 'FAULT' || device.color === 'red'
      ? 'bg-red-500/15 text-red-300 border-red-500/30'
      : status === 'OFFLINE' || device.color === 'amber'
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40" onClick={onClose} />
      <div className="fixed right-0 top-0 z-50 flex h-full w-80 max-w-[85vw] flex-col border-l border-navy-700 bg-navy-900 p-4 shadow-2xl fade-in">
        <div className="mb-3 flex items-center gap-2">
          <span
            className="h-3 w-3 rounded-full"
            style={{
              background: colorHex,
              boxShadow: status === 'FAULT' ? `0 0 8px 2px ${colorHex}` : undefined,
            }}
          />
          <h3 className="text-sm font-semibold text-slate-100">
            {device.label || device.device_id}
          </h3>
          <button
            onClick={onClose}
            className="ml-auto rounded-lg p-1 text-slate-400 transition-colors hover:bg-navy-800 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-slate-500">
              Device ID
            </span>
            <p className="font-mono text-xs text-slate-300">{device.device_id}</p>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-slate-500">
              Status
            </span>
            <div className="mt-0.5">
              <span
                className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${badgeCls}`}
              >
                {statusLabel}
              </span>
            </div>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-slate-500">
              Location
            </span>
            <p className="text-xs text-slate-300">
              Floor {device.floor} · Room {device.room}
            </p>
          </div>
          {device.tooltip && (
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-500">
                Notes
              </span>
              <p className="text-xs text-slate-400">{device.tooltip}</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ─── Main Component ─────────────────────────────────────────

interface BuildingMapProps {
  devices: Device[];
  alerts: Alert[];
}

export function BuildingMap({ devices, alerts }: BuildingMapProps) {
  const [localDevices, setLocalDevices] = useState<Device[]>(devices);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);
  const [focusFloor, setFocusFloor] = useState<number | null>(null);
  const [mapView, setMapView] = useState<'2d' | '3d'>('3d');
  const floor2dRefs = useRef<Record<number, HTMLDivElement | null>>({});

  // Auto-refresh from API every 30s
  useEffect(() => {
    let mounted = true;
    const poll = async () => {
      try {
        const data = await api.devices();
        if (!mounted) return;
        setLocalDevices(data);
        setError(false);
        setLoading(false);
        setLastUpdated(new Date());
      } catch (e) {
        if (!mounted) return;
        if (e instanceof ApiError || e instanceof Error) {
          if (localDevices.length === 0) {
            setError(true);
            setLoading(false);
          }
        }
      }
    };

    if (devices.length > 0 && localDevices.length === 0) {
      setLocalDevices(devices);
      setLoading(false);
      setLastUpdated(new Date());
    }

    poll();
    const interval = setInterval(poll, 30_000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const floors = useMemo<FloorSummary[]>(() => {
    const byFloor = new Map<number, Device[]>();
    for (const d of localDevices) {
      const arr = byFloor.get(d.floor) ?? [];
      arr.push(d);
      byFloor.set(d.floor, arr);
    }
    return Array.from(byFloor.keys())
      .sort((a, b) => a - b)
      .map((floor) => {
        const devs = byFloor.get(floor) ?? [];
        return { floor, level: classifyFloor(devs), devices: devs };
      });
  }, [localDevices]);

  const floorCount = floors.length;
  const deviceCount = localDevices.length;

  const handleResetView = () => {
    setFocusFloor(null);
  };

  const handleFloorFocus = (floor: number | null) => {
    setFocusFloor(floor);
    if (mapView === '2d' && floor !== null) {
      const el = floor2dRefs.current[floor];
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div className="flex h-full min-h-[480px] flex-col rounded-2xl border border-navy-700/60 bg-navy-900/60 p-4 backdrop-blur">
      {/* Header + Controls Toolbar */}
      <div className="mb-3 flex items-center gap-2">
        <Building2 className="h-5 w-5 text-teal" />
        <h2 className="text-sm font-semibold tracking-wide text-slate-200">
          Building Map
        </h2>
        <span className="ml-2 text-[11px] text-slate-500">
          {floorCount} floors · {deviceCount} devices
        </span>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {/* 2D / 3D View Toggle */}
          <div className="flex overflow-hidden rounded-md border border-teal/50">
            <button
              onClick={() => setMapView('2d')}
              className={`px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                mapView === '2d'
                  ? 'bg-teal text-white'
                  : 'bg-transparent text-slate-500 hover:text-slate-300'
              }`}
              style={{ borderRadius: '6px 0 0 6px' }}
            >
              2D
            </button>
            <button
              onClick={() => setMapView('3d')}
              className={`px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                mapView === '3d'
                  ? 'bg-teal text-white'
                  : 'bg-transparent text-slate-500 hover:text-slate-300'
              }`}
              style={{ borderRadius: '0 6px 6px 0' }}
            >
              3D
            </button>
          </div>

          {/* Floor selector + Reset */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-navy-700/50 bg-navy-800/30 p-1.5">
            <button
              onClick={handleResetView}
              className="flex items-center gap-1 rounded-md border border-navy-700 bg-navy-800/50 px-2 py-1 text-[10px] font-medium text-slate-300 transition-colors hover:bg-navy-700/50 hover:text-teal-300"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
            <button
              onClick={() => handleFloorFocus(null)}
              className={`rounded-md px-2 py-1 text-[10px] font-medium transition-colors ${
                focusFloor === null
                  ? 'bg-teal/15 text-teal-300 border border-teal/40'
                  : 'text-slate-400 border border-navy-700 hover:text-slate-200'
              }`}
            >
              All
            </button>
            {floors.map((f) => (
              <button
                key={f.floor}
                onClick={() => handleFloorFocus(f.floor)}
                className={`rounded-md px-2 py-1 text-[10px] font-medium transition-colors ${
                  focusFloor === f.floor
                    ? 'bg-teal/15 text-teal-300 border border-teal/40'
                    : 'text-slate-400 border border-navy-700 hover:text-slate-200'
                }`}
              >
                F{f.floor}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Last updated */}
      {lastUpdated && (
        <div className="mb-2 text-[10px] text-slate-500">
          Last updated: {lastUpdated.toLocaleTimeString('en-US', { hour12: false })}
        </div>
      )}

      {/* View Area */}
      {loading ? (
        <div
          className="flex items-center justify-center rounded-lg bg-navy-950/60"
          style={{ height: mapView === '3d' ? 420 : 380 }}
        >
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-teal" />
            <p className="text-xs text-slate-400">Loading building map...</p>
          </div>
        </div>
      ) : error ? (
        <div
          className="flex items-center justify-center rounded-lg bg-navy-950/60"
          style={{ height: mapView === '3d' ? 420 : 380 }}
        >
          <div className="flex flex-col items-center gap-3">
            <AlertCircle className="h-8 w-8 text-red-400" />
            <p className="text-xs text-slate-400">Map unavailable — check API</p>
          </div>
        </div>
      ) : mapView === '3d' ? (
        <IsoView
          floors={floors}
          focusFloor={focusFloor}
          onDeviceClick={setSelectedDevice}
        />
      ) : (
        <FloorMap2D
          floors={floors}
          focusFloor={focusFloor}
          onDeviceClick={setSelectedDevice}
          floorRefs={floor2dRefs}
        />
      )}

      {/* Legend */}
      <div className="mt-3 flex items-center gap-4 border-t border-navy-700/40 pt-2">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: '#1D9E75' }} />
          <span className="text-[10px] text-slate-400">Healthy</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: '#EF9F27' }} />
          <span className="text-[10px] text-slate-400">Warning</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: '#E24B4A', boxShadow: '0 0 6px 1px rgba(226,75,74,0.6)' }}
          />
          <span className="text-[10px] text-slate-400">Fault</span>
        </div>
        <span className="ml-auto text-[10px] text-slate-600">
          {mapView === '3d'
            ? 'Click a pin for details'
            : 'Click a dot for details'}
        </span>
      </div>

      {/* Device Detail Drawer */}
      {selectedDevice && (
        <DeviceDrawer device={selectedDevice} onClose={() => setSelectedDevice(null)} />
      )}
    </div>
  );
}
