import React, { useState, useMemo } from 'react';
import { ChildProfile, RemotePushSyncEvent } from '../types';
import {
  Radio,
  CheckCircle2,
  Clock,
  RefreshCw,
  Send,
  Trash2,
  Moon,
  Timer,
  Gamepad2,
  Globe,
  Wifi,
  MapPin,
  Smartphone,
  ChevronDown,
  ChevronUp,
  Activity,
  Download,
} from 'lucide-react';
import { buildSyncHistoryCsv, downloadCsvFile } from '../lib/csvExport';

interface SyncHistoryProps {
  child: ChildProfile;
  events: RemotePushSyncEvent[];
  onTriggerManualSync: (childId: string) => void;
  onRetrySync: (eventId: string) => void;
  onClearHistory: (childId: string) => void;
}

const getLatencyTier = (ms: number) => {
  if (ms < 200) {
    return {
      label: 'Fast',
      textClass: 'text-emerald-300',
      fillClass: 'fill-emerald-400',
      strokeClass: 'stroke-emerald-400',
      badgeClass: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20',
    };
  }
  if (ms <= 300) {
    return {
      label: 'Good',
      textClass: 'text-teal-300',
      fillClass: 'fill-teal-400',
      strokeClass: 'stroke-teal-400',
      badgeClass: 'bg-teal-500/10 text-teal-300 border-teal-500/20',
    };
  }
  return {
    label: 'Elevated',
    textClass: 'text-amber-300',
    fillClass: 'fill-amber-400',
    strokeClass: 'stroke-amber-400',
    badgeClass: 'bg-amber-500/10 text-amber-300 border-amber-500/20',
  };
};

export const SyncHistory: React.FC<SyncHistoryProps> = ({
  child,
  events,
  onTriggerManualSync,
  onRetrySync,
  onClearHistory,
}) => {
  const [statusFilter, setStatusFilter] = useState<'All' | 'Success' | 'Pending'>('All');
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);

  const successCount = events.filter((e) => e.status === 'Success').length;
  const pendingCount = events.filter((e) => e.status === 'Pending').length;

  const filteredEvents =
    statusFilter === 'All' ? events : events.filter((e) => e.status === statusFilter);

  const handleExportSyncCsv = () => {
    const { filename, headers, rows } = buildSyncHistoryCsv(child, filteredEvents);
    downloadCsvFile(filename, headers, rows);
  };

  // Latency statistics & sparkline geometry from recent successful syncs (oldest -> newest)
  const latencyStats = useMemo(() => {
    const successfulWithLatency = events
      .filter(
        (e): e is RemotePushSyncEvent & { deliveryLatencyMs: number } =>
          e.status === 'Success' && typeof e.deliveryLatencyMs === 'number'
      )
      .slice(0, 16)
      .reverse();

    if (successfulWithLatency.length === 0) {
      return null;
    }

    const values = successfulWithLatency.map((e) => e.deliveryLatencyMs);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const avg = Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
    const scaleMax = Math.max(400, max);

    const width = 180;
    const height = 34;
    const padX = 5;
    const padY = 5;
    const usableW = width - padX * 2;
    const usableH = height - padY * 2;
    const span = Math.max(max - min, 1);

    const points = successfulWithLatency.map((evt, idx) => {
      const x =
        successfulWithLatency.length === 1
          ? width / 2
          : padX + (idx / (successfulWithLatency.length - 1)) * usableW;
      const normalized = max === min ? 0.5 : (evt.deliveryLatencyMs - min) / span;
      const y = height - padY - normalized * usableH;
      return {
        id: evt.id,
        x: Number(x.toFixed(1)),
        y: Number(y.toFixed(1)),
        ms: evt.deliveryLatencyMs,
        label: evt.policyCategory,
      };
    });

    const polylinePoints =
      points.length === 1
        ? `${padX},${points[0].y} ${width - padX},${points[0].y}`
        : points.map((p) => `${p.x},${p.y}`).join(' ');

    const areaPoints =
      points.length === 1
        ? `${padX},${height - padY} ${padX},${points[0].y} ${width - padX},${points[0].y} ${width - padX},${height - padY}`
        : `${points[0].x},${height - padY} ${polylinePoints} ${points[points.length - 1].x},${height - padY}`;

    return {
      min,
      max,
      avg,
      scaleMax,
      width,
      height,
      points,
      polylinePoints,
      areaPoints,
      count: successfulWithLatency.length,
    };
  }, [events]);

  const getCategoryMeta = (category: RemotePushSyncEvent['policyCategory']) => {
    switch (category) {
      case 'Bedtime':
        return {
          icon: <Moon className="w-3.5 h-3.5 text-indigo-400" />,
          badgeClass: 'bg-indigo-500/10 text-indigo-300 border-indigo-500/20',
        };
      case 'Screen Time':
        return {
          icon: <Timer className="w-3.5 h-3.5 text-teal-400" />,
          badgeClass: 'bg-teal-500/10 text-teal-300 border-teal-500/20',
        };
      case 'App Limits':
        return {
          icon: <Gamepad2 className="w-3.5 h-3.5 text-purple-400" />,
          badgeClass: 'bg-purple-500/10 text-purple-300 border-purple-500/20',
        };
      case 'Web Filter':
        return {
          icon: <Globe className="w-3.5 h-3.5 text-sky-400" />,
          badgeClass: 'bg-sky-500/10 text-sky-300 border-sky-500/20',
        };
      case 'Network':
        return {
          icon: <Wifi className="w-3.5 h-3.5 text-rose-400" />,
          badgeClass: 'bg-rose-500/10 text-rose-300 border-rose-500/20',
        };
      case 'Safe Zones':
        return {
          icon: <MapPin className="w-3.5 h-3.5 text-emerald-400" />,
          badgeClass: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20',
        };
      default:
        return {
          icon: <Smartphone className="w-3.5 h-3.5 text-slate-300" />,
          badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
        };
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 min-w-0 overflow-hidden">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-8 h-8 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center flex-shrink-0">
              <Radio className="w-4 h-4 text-teal-400" />
            </div>
            <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
              Sync History — Remote Push Sync
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
              {events.length} {events.length === 1 ? 'Event' : 'Events'}
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Policy updates dispatched to{' '}
            <strong className="text-slate-200">{child.deviceName}</strong> ({child.deviceModel}).
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full lg:w-auto">
          <div className="grid grid-cols-3 sm:inline-flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-[11px] font-semibold">
            {(['All', 'Success', 'Pending'] as const).map((tab) => {
              const count =
                tab === 'All' ? events.length : tab === 'Success' ? successCount : pendingCount;
              const isActive = statusFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
                    isActive
                      ? 'bg-slate-800 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>{tab}</span>
                  <span
                    className={`text-[10px] font-mono tabular-nums ${
                      tab === 'Pending' && count > 0
                        ? 'text-amber-400'
                        : tab === 'Success' && count > 0
                        ? 'text-emerald-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onTriggerManualSync(child.id)}
              className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-[38px] px-3.5 py-2 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors shadow-sm whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span>Push Policy Sync</span>
            </button>

            <button
              type="button"
              onClick={handleExportSyncCsv}
              disabled={filteredEvents.length === 0}
              title={
                filteredEvents.length === 0
                  ? 'No sync events to export'
                  : `Export ${filteredEvents.length} sync event(s) as CSV`
              }
              className="min-h-[44px] sm:min-h-[38px] px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 font-semibold text-xs rounded-xl border border-slate-700 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span>Export CSV</span>
            </button>

            {events.length > 0 && (
              <button
                type="button"
                onClick={() => onClearHistory(child.id)}
                title="Clear Sync History"
                aria-label="Clear Sync History"
                className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center text-slate-400 hover:text-rose-400 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 rounded-xl transition-colors shrink-0"
              >
                <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Delivery Latency Sparkline Strip */}
      {latencyStats && (
        <div className="bg-slate-950/75 border border-slate-800/90 rounded-xl p-3.5 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center flex-shrink-0">
              <Activity className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-white">Sync Delivery Latency</span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                    getLatencyTier(latencyStats.avg).badgeClass
                  }`}
                >
                  Avg {latencyStats.avg}ms · {getLatencyTier(latencyStats.avg).label}
                </span>
              </div>
              <div className="flex items-center gap-x-2.5 gap-y-1 flex-wrap text-[11px] font-mono tabular-nums text-slate-400">
                <span>
                  Min <strong className="text-emerald-300">{latencyStats.min}ms</strong>
                </span>
                <span className="text-slate-700">|</span>
                <span>
                  Max <strong className="text-teal-300">{latencyStats.max}ms</strong>
                </span>
                <span className="text-slate-700">|</span>
                <span>Last {latencyStats.count} ACK{latencyStats.count === 1 ? '' : 's'}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center w-full sm:w-auto">
            <svg
              viewBox={`0 0 ${latencyStats.width} ${latencyStats.height}`}
              className="w-full sm:w-44 h-9 overflow-visible"
              role="img"
              aria-label={`Sync delivery latency sparkline, average ${latencyStats.avg} milliseconds`}
            >
              <defs>
                <linearGradient id="fcmLatencySparkFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#14b8a6" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <polygon points={latencyStats.areaPoints} fill="url(#fcmLatencySparkFill)" />
              <polyline
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={latencyStats.polylinePoints}
              />
              {latencyStats.points.map((pt, idx) => {
                const isLatest = idx === latencyStats.points.length - 1;
                const tier = getLatencyTier(pt.ms);
                return (
                  <circle
                    key={pt.id}
                    cx={pt.x}
                    cy={pt.y}
                    r={isLatest ? 3.2 : 2.1}
                    className={`${tier.fillClass} stroke-slate-950`}
                    strokeWidth="1"
                  >
                    <title>{`${pt.label}: ${pt.ms}ms`}</title>
                  </circle>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      {/* Offline / Paused Notice */}
      {(!child.isOnline || child.isInternetPaused) && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200 flex items-start gap-2.5">
          <Clock className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
          <span className="leading-relaxed">
            {child.isInternetPaused
              ? `Internet is currently paused on ${child.name}'s device. New non-network policy updates queue until resumed.`
              : `${child.name}'s device is currently offline. Policy updates queue on the server until connectivity is restored.`}
          </span>
        </div>
      )}

      {/* Event List */}
      {filteredEvents.length === 0 ? (
        <div className="bg-slate-950/70 border border-dashed border-slate-800 rounded-xl p-6 sm:p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto">
            <Radio className="w-5 h-5 text-slate-500" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-200">
              {events.length === 0
                ? 'No Remote Push Sync events recorded yet'
                : `No ${statusFilter.toLowerCase()} sync events`}
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              {events.length === 0
                ? 'Update bedtime, screen time, app limits, web filters, or tap "Push Policy Sync" to dispatch a policy snapshot to the Android companion app.'
                : 'Change the status filter above to inspect other sync deliveries.'}
            </p>
          </div>
          {events.length === 0 && (
            <button
              type="button"
              onClick={() => onTriggerManualSync(child.id)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-teal-300 border border-slate-700 rounded-xl text-xs font-semibold transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Push Policy Snapshot</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile Stacked Event Cards (< md) */}
          <div className="md:hidden space-y-3">
            {filteredEvents.map((evt) => {
              const catMeta = getCategoryMeta(evt.policyCategory);
              const isExpanded = expandedEventId === evt.id;
              const latencyMs = evt.deliveryLatencyMs;
              const latencyTier =
                typeof latencyMs === 'number' ? getLatencyTier(latencyMs) : null;

              return (
                <div
                  key={evt.id}
                  className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2.5"
                >
                  {/* Top Row: Timestamp + Status */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {evt.timestamp}
                    </span>
                    {evt.status === 'Success' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        <CheckCircle2 className="w-3 h-3" />
                        Success
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-300 border border-amber-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                        Pending
                      </span>
                    )}
                  </div>

                  {/* Category + Policy Change */}
                  <div className="space-y-1.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${catMeta.badgeClass}`}
                    >
                      {catMeta.icon}
                      <span>{evt.policyCategory}</span>
                    </span>
                    <p className="text-xs font-medium text-slate-100 leading-snug break-words">
                      {evt.policyChange}
                    </p>
                  </div>

                  {/* Meta & Action Row */}
                  <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-400">
                      {evt.status === 'Success' && typeof latencyMs === 'number' && latencyTier ? (
                        <span className={`font-semibold ${latencyTier.textClass}`}>
                          {latencyMs}ms · {latencyTier.label}
                        </span>
                      ) : (
                        <span className="text-slate-500">Awaiting ACK</span>
                      )}
                      <span className="text-slate-700">·</span>
                      <span className="text-teal-300/90">{evt.fcmMessageId}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {evt.status === 'Pending' && (
                        <button
                          type="button"
                          onClick={() => onRetrySync(evt.id)}
                          className="min-h-[36px] px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      )}
                      {evt.payloadSummary && (
                        <button
                          type="button"
                          onClick={() => setExpandedEventId(isExpanded ? null : evt.id)}
                          className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] inline-flex items-center gap-1"
                        >
                          <span>Payload</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && evt.payloadSummary && (
                    <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono space-y-1">
                      <span className="text-slate-500 uppercase tracking-wider text-[10px] block">
                        Sync Payload
                      </span>
                      <code className="text-emerald-300 break-all block">
                        {evt.payloadSummary}
                      </code>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="pb-2.5 pr-4 font-medium">Timestamp</th>
                  <th className="pb-2.5 pr-4 font-medium">Status</th>
                  <th className="pb-2.5 pr-4 font-medium">Delivery Latency</th>
                  <th className="pb-2.5 pr-4 font-medium">Policy Change Pushed</th>
                  <th className="pb-2.5 pr-4 font-medium">Message ID</th>
                  <th className="pb-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredEvents.map((evt) => {
                  const catMeta = getCategoryMeta(evt.policyCategory);
                  const isExpanded = expandedEventId === evt.id;
                  const scaleCeiling = latencyStats?.scaleMax ?? 400;
                  const latencyMs = evt.deliveryLatencyMs;
                  const latencyTier =
                    typeof latencyMs === 'number' ? getLatencyTier(latencyMs) : null;
                  const latencyBarPct =
                    typeof latencyMs === 'number'
                      ? Math.max(10, Math.min(100, Math.round((latencyMs / scaleCeiling) * 100)))
                      : 0;

                  return (
                    <React.Fragment key={evt.id}>
                      <tr className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 pr-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                          {evt.timestamp}
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          {evt.status === 'Success' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                              <CheckCircle2 className="w-3 h-3" />
                              Success
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-300 border border-amber-500/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                              Pending
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          {evt.status === 'Success' &&
                          typeof latencyMs === 'number' &&
                          latencyTier ? (
                            <div
                              className="flex flex-col gap-1 w-28"
                              title={`Delivered in ${latencyMs}ms (${latencyTier.label})`}
                            >
                              <div className="flex items-center justify-between text-[10px] font-mono">
                                <span className={`font-semibold ${latencyTier.textClass}`}>
                                  {latencyMs}ms
                                </span>
                                <span className="text-slate-500">{latencyTier.label}</span>
                              </div>
                              <svg
                                viewBox="0 0 100 6"
                                className="w-full h-1.5 rounded-full overflow-hidden"
                                role="progressbar"
                                aria-valuenow={latencyMs}
                                aria-valuemin={0}
                                aria-valuemax={scaleCeiling}
                                aria-label={`Delivery latency ${latencyMs} milliseconds`}
                              >
                                <rect x="0" y="0" width="100" height="6" rx="3" className="fill-slate-800" />
                                <rect
                                  x="0"
                                  y="0"
                                  width={latencyBarPct}
                                  height="6"
                                  rx="3"
                                  className={latencyTier.fillClass}
                                />
                              </svg>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-1 w-28">
                              <span className="text-[10px] font-mono text-slate-500">
                                Awaiting ACK
                              </span>
                              <svg
                                viewBox="0 0 100 6"
                                className="w-full h-1.5 rounded-full overflow-hidden"
                              >
                                <rect x="0" y="0" width="100" height="6" rx="3" className="fill-slate-800" />
                                <rect
                                  x="0"
                                  y="0"
                                  width="32"
                                  height="6"
                                  rx="3"
                                  className="fill-amber-400/50 animate-pulse"
                                />
                              </svg>
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${catMeta.badgeClass}`}
                            >
                              {catMeta.icon}
                              <span>{evt.policyCategory}</span>
                            </span>
                            <span className="text-slate-100 font-medium">{evt.policyChange}</span>
                          </div>
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px] text-teal-300/90 whitespace-nowrap">
                          {evt.fcmMessageId}
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {evt.status === 'Pending' && (
                              <button
                                onClick={() => onRetrySync(evt.id)}
                                className="px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>Retry</span>
                              </button>
                            )}
                            {evt.payloadSummary && (
                              <button
                                onClick={() => setExpandedEventId(isExpanded ? null : evt.id)}
                                className="px-2 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-300 border border-slate-700/80 text-[11px] inline-flex items-center gap-1 transition-colors"
                              >
                                <span>Payload</span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3 h-3" />
                                ) : (
                                  <ChevronDown className="w-3 h-3" />
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {isExpanded && evt.payloadSummary && (
                        <tr className="bg-slate-950/70">
                          <td colSpan={6} className="px-4 py-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] font-mono">
                              <div className="space-y-1">
                                <span className="text-slate-500 uppercase tracking-wider text-[10px] block">
                                  Sync Payload
                                </span>
                                <code className="text-emerald-300 break-all">
                                  {evt.payloadSummary}
                                </code>
                              </div>
                              <span className="text-slate-500 whitespace-nowrap">
                                Target: {child.pairingCode || 'Paired'} ({child.osVersion})
                              </span>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

