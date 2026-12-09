import React, { useState } from 'react';
import { ChildProfile, SafeZone } from '../types';
import {
  MapPin,
  Plus,
  Trash2,
  Navigation,
  RefreshCw,
  Compass,
  Radio,
} from 'lucide-react';

interface LocationSafeZonesProps {
  child: ChildProfile;
  safeZones: SafeZone[];
  onAddSafeZone: (newZone: SafeZone) => void;
  onDeleteSafeZone: (zoneId: string) => void;
  onRefreshLocation: (childId: string) => void;
}

export const LocationSafeZones: React.FC<LocationSafeZonesProps> = ({
  child,
  safeZones,
  onAddSafeZone,
  onDeleteSafeZone,
  onRefreshLocation,
}) => {
  const [isAddingZone, setIsAddingZone] = useState(false);
  const [zoneName, setZoneName] = useState('');
  const [zoneAddress, setZoneAddress] = useState('');
  const [zoneRadius, setZoneRadius] = useState(200);
  const [zoneColor, setZoneColor] = useState('#10B981');
  const [alertEntry, setAlertEntry] = useState(true);
  const [alertExit, setAlertExit] = useState(true);
  const [isLocating, setIsLocating] = useState(false);

  const handleRefresh = () => {
    setIsLocating(true);
    onRefreshLocation(child.id);
    setTimeout(() => setIsLocating(false), 1200);
  };

  const hasGpsFix = child.location.accuracyMeters > 0;

  const handleCreateZone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneName.trim()) return;

    const newZone: SafeZone = {
      id: `zone-${Date.now()}`,
      name: zoneName.trim(),
      address: zoneAddress.trim() || zoneName.trim(),
      lat: child.location.lat,
      lng: child.location.lng,
      radiusMeters: zoneRadius,
      color: zoneColor,
      alertOnEntry: alertEntry,
      alertOnExit: alertExit,
    };

    onAddSafeZone(newZone);
    setZoneName('');
    setZoneAddress('');
    setIsAddingZone(false);
  };

  const currentZone = safeZones.find((z) => z.id === child.currentZoneId);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-4 sm:p-5 rounded-2xl">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <MapPin className="w-5 h-5 text-rose-400 shrink-0" />
            <span>Live Location &amp; Safe Zones</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time GPS tracking, safe geofence boundaries, and arrival/departure notifications for{' '}
            <strong>{child.name}</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={handleRefresh}
            disabled={isLocating}
            className="flex-1 sm:flex-initial min-h-[44px] flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-750 text-slate-200 hover:text-white border border-slate-700 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isLocating ? 'animate-spin text-teal-400' : ''}`} />
            <span>{isLocating ? 'Pinging GPS...' : 'Locate Now'}</span>
          </button>

          <button
            onClick={() => setIsAddingZone(true)}
            className="flex-1 sm:flex-initial min-h-[44px] flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition-all shadow-sm shadow-rose-600/20"
          >
            <Plus className="w-4 h-4 shrink-0" /> Add Safe Zone
          </button>
        </div>
      </div>

      {/* Interactive Map Visualizer */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 overflow-hidden">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Live Location Status</span>
            <span
              className={`flex items-center gap-1 text-xs font-mono px-2 py-0.5 rounded border ${
                hasGpsFix
                  ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
                  : 'text-slate-400 bg-slate-800/60 border-slate-700'
              }`}
            >
              <Radio className="w-3 h-3 shrink-0" />{' '}
              {hasGpsFix ? `GPS Fix (±${child.location.accuracyMeters}m)` : 'Awaiting GPS telemetry'}
            </span>
          </div>
          <span className="text-xs text-slate-400">
            Last updated: <span className="text-slate-200 font-medium">{child.location.updatedTime}</span>
          </span>
        </div>

        {/* Vector Stylized Map Canvas */}
        <div className="h-72 sm:h-96 bg-slate-950 rounded-xl border border-slate-800 relative overflow-hidden flex items-center justify-center select-none">
          {/* Map Grid Pattern */}
          <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:24px_24px]" />
          <div className="absolute inset-0 opacity-10 bg-[linear-gradient(to_right,#808080_1px,transparent_1px),linear-gradient(to_bottom,#808080_1px,transparent_1px)] bg-[size:4rem_4rem]" />

          {/* Road / River Lines vector styling */}
          <svg className="absolute inset-0 w-full h-full opacity-30 pointer-events-none">
            <path d="M 0 120 Q 200 80 400 240 T 800 300" fill="none" stroke="#0ea5e9" strokeWidth="4" />
            <path d="M 100 0 Q 300 200 600 200 T 900 450" fill="none" stroke="#475569" strokeWidth="6" />
            <path d="M 350 0 L 350 500" fill="none" stroke="#334155" strokeWidth="3" strokeDasharray="6,6" />
            <path d="M 0 260 L 900 260" fill="none" stroke="#334155" strokeWidth="3" strokeDasharray="6,6" />
          </svg>

          {/* Geofence Circles */}
          {safeZones.map((zone, idx) => {
            // Position safely within visual grid
            const offsetX = (idx - 1) * 160;
            const offsetY = (idx % 2 === 0 ? -40 : 40);

            return (
              <div
                key={zone.id}
                style={{
                  transform: `translate(${offsetX}px, ${offsetY}px)`,
                  borderColor: zone.color,
                  backgroundColor: `${zone.color}15`,
                }}
                className="absolute w-32 h-32 sm:w-52 sm:h-52 rounded-full border-2 border-dashed flex flex-col items-center justify-center p-2 sm:p-3 text-center transition-all pointer-events-auto shadow-lg"
              >
                <div
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white shadow-sm"
                  style={{ backgroundColor: zone.color }}
                >
                  {zone.name}
                </div>
                <span className="text-[10px] text-slate-300 font-mono mt-0.5">
                  Radius: {zone.radiusMeters}m
                </span>
              </div>
            );
          })}

          {/* Child Real-time Marker Beacon */}
          <div className="absolute z-20 flex flex-col items-center pointer-events-none">
            <div className="w-16 h-16 rounded-full border-2 border-rose-500/50 flex items-center justify-center animate-ping absolute" />
            <div className="relative">
              <img
                src={child.avatar}
                alt={child.name}
                className="w-12 h-12 rounded-full object-cover border-2 border-rose-500 shadow-xl shadow-rose-500/40"
              />
              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-rose-500 border-2 border-slate-950 flex items-center justify-center">
                <Navigation className="w-2.5 h-2.5 text-white" />
              </span>
            </div>
            <div className="mt-2 bg-slate-900/90 backdrop-blur-md px-3 py-1 rounded-xl border border-slate-700 shadow-xl text-center">
              <span className="text-xs font-bold text-white block">{child.name}</span>
              <span className="text-[10px] text-emerald-400 font-medium">
                {currentZone ? `Inside ${currentZone.name}` : hasGpsFix ? 'Outside Safe Zones' : 'Waiting for GPS'}
              </span>
            </div>
          </div>

          {/* Map Overlay HUD */}
          <div className="absolute bottom-3 inset-x-3 sm:inset-x-auto sm:left-3 sm:max-w-md bg-slate-900/90 backdrop-blur-md px-3 py-2 rounded-xl border border-slate-700 text-xs text-slate-300 space-y-0.5">
            <div className="flex items-center gap-1.5 font-bold text-white min-w-0">
              <Compass className="w-4 h-4 text-teal-400 shrink-0" />
              <span className="truncate">{child.location.address}</span>
            </div>
            <div className="text-[10px] font-mono text-slate-400 tabular-nums">
              {hasGpsFix
                ? `Coordinates: ${Math.abs(child.location.lat).toFixed(4)}° ${child.location.lat >= 0 ? 'N' : 'S'}, ${Math.abs(child.location.lng).toFixed(4)}° ${child.location.lng >= 0 ? 'E' : 'W'}`
                : 'Coordinates will appear after the Android companion sends a GPS heartbeat'}
            </div>
          </div>
        </div>
      </div>

      {/* Safe Zones List & Management */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {safeZones.map((zone) => (
          <div
            key={zone.id}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-3.5 h-3.5 rounded-full shrink-0"
                    style={{ backgroundColor: zone.color }}
                  />
                  <h3 className="text-sm font-bold text-white truncate">{zone.name}</h3>
                </div>
                <button
                  onClick={() => onDeleteSafeZone(zone.id)}
                  className="min-w-[40px] min-h-[40px] -mt-1.5 -mr-1.5 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors shrink-0"
                  title="Delete safe zone"
                  aria-label={`Delete ${zone.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-400 mt-1">{zone.address}</p>
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-800 text-xs">
              <div className="flex items-center justify-between text-slate-300">
                <span>Boundary Radius:</span>
                <span className="font-semibold text-white">{zone.radiusMeters} meters</span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>Push on Arrival:</span>
                <span className={zone.alertOnEntry ? 'text-emerald-400' : 'text-slate-500'}>
                  {zone.alertOnEntry ? 'Enabled' : 'Off'}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>Push on Departure:</span>
                <span className={zone.alertOnExit ? 'text-emerald-400' : 'text-slate-500'}>
                  {zone.alertOnExit ? 'Enabled' : 'Off'}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add Safe Zone Modal */}
      {isAddingZone && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-6 pb-safe shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-base sm:text-lg font-bold text-white">Create New Geofence Safe Zone</h2>
              <button
                onClick={() => setIsAddingZone(false)}
                aria-label="Close modal"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateZone} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Zone Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Grandma's House, Soccer Club, Tuition"
                  value={zoneName}
                  onChange={(e) => setZoneName(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Street Address</label>
                <input
                  type="text"
                  placeholder="Enter street address or landmark"
                  value={zoneAddress}
                  onChange={(e) => setZoneAddress(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Boundary Radius: {zoneRadius} meters
                </label>
                <input
                  type="range"
                  min="50"
                  max="1000"
                  step="25"
                  value={zoneRadius}
                  onChange={(e) => setZoneRadius(Number(e.target.value))}
                  className="w-full accent-rose-500 bg-slate-700 h-2 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-400 mt-1">
                  <span>50m (Building)</span>
                  <span>200m (Standard)</span>
                  <span>1000m (Neighborhood)</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <label className="min-h-[44px] px-3 rounded-xl bg-slate-800/60 border border-slate-700/60 flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alertEntry}
                    onChange={(e) => setAlertEntry(e.target.checked)}
                    className="w-4 h-4 rounded text-rose-500 bg-slate-800 border-slate-700"
                  />
                  <span>Alert on Arrival</span>
                </label>

                <label className="min-h-[44px] px-3 rounded-xl bg-slate-800/60 border border-slate-700/60 flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alertExit}
                    onChange={(e) => setAlertExit(e.target.checked)}
                    className="w-4 h-4 rounded text-rose-500 bg-slate-800 border-slate-700"
                  />
                  <span>Alert on Departure</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddingZone(false)}
                  className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white"
                >
                  Save Geofence
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
