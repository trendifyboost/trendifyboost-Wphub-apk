import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  Ban,
  Battery,
  BatteryCharging,
  BellRing,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  FileSpreadsheet,
  Globe,
  HardDriveDownload,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  MessageSquare,
  Monitor,
  Network,
  Package,
  PauseCircle,
  PlayCircle,
  QrCode,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Square,
  Unlock,
  Wifi,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import type {
  DevicePermissionStatus,
  RemoteCommandAction,
  RemoteCommandDto,
  RemoteCommandPayload,
  RemoteCommandStatus,
  ScreenMirrorFrame,
} from '../../shared/api';
import type { AppLimit, ChildProfile, WebFilterSettings } from '../types';
import { buildRemoteCommandsCsv, downloadCsvFile } from '../lib/csvExport';

interface RemoteControlPanelProps {
  child: ChildProfile;
  isPaired: boolean;
  commands: RemoteCommandDto[];
  screenFrame: ScreenMirrorFrame | null;
  apps?: AppLimit[];
  webFilter?: WebFilterSettings;
  isLoading: boolean;
  serverOnline: boolean;
  onDispatchCommand: (
    childId: string,
    action: RemoteCommandAction,
    payload?: RemoteCommandPayload
  ) => Promise<void>;
  onCancelCommand: (childId: string, commandId: string) => Promise<void>;
  onRefreshCommands: (childId: string) => Promise<void>;
  onToggleBlockDomain?: (childId: string, domain: string, block: boolean) => void;
  onQuickAppLimit?: (childId: string, packageName: string, appName: string, status: AppLimit['status'], limitMinutes: number) => void;
  onExportFullActivityCsv?: () => void;
  onNavigatePermissions?: () => void;
  onOpenConnectLink?: () => void;
  onOpenBuildApk: () => void;
  onOpenPRD: () => void;
}

const ACTION_LABELS: Record<RemoteCommandAction, string> = {
  lock_screen: 'Lock Screen Now',
  unlock_screen: 'Unlock Screen',
  pause_internet: 'Pause Internet',
  resume_internet: 'Resume Internet',
  ring_alarm: 'Ring Device Alarm',
  ping_location: 'Refresh GPS Location',
  send_message: 'Parent Screen Notice',
  grant_bonus_time: 'Grant Bonus Time',
  force_sync: 'Force Policy Sync',
  request_screen_mirror: 'Request Screen Mirroring',
  stop_screen_mirror: 'Stop Screen Mirroring',
};

const STATUS_META: Record<
  RemoteCommandStatus,
  { label: string; colorClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  queued: { label: 'Queued', colorClass: 'text-amber-300', icon: Clock },
  delivered: { label: 'Delivered', colorClass: 'text-sky-300', icon: Loader2 },
  executed: { label: 'Executed', colorClass: 'text-emerald-400', icon: CheckCircle2 },
  failed: { label: 'Failed', colorClass: 'text-rose-400', icon: XCircle },
  cancelled: { label: 'Cancelled', colorClass: 'text-slate-400', icon: Ban },
};

const QUICK_MESSAGES = [
  'Dinner is ready — please put your phone down.',
  'Time to start homework.',
  'Please call Mom or Dad right now.',
];

function formatTime(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatPayloadSummary(cmd: RemoteCommandDto): string | null {
  if (cmd.payload.message) return `"${cmd.payload.message}"`;
  if (cmd.payload.durationSeconds) return `${cmd.payload.durationSeconds}s chime`;
  if (cmd.payload.bonusMinutes) return `+${cmd.payload.bonusMinutes}m allowance`;
  return null;
}

function formatLatency(cmd: RemoteCommandDto): string | null {
  if (!cmd.acknowledgedAt) return null;
  const ms = Date.parse(cmd.acknowledgedAt) - Date.parse(cmd.createdAt);
  if (!Number.isFinite(ms) || ms < 0) return null;
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatPackageDisplay(pkg: string | null | undefined, label?: string | null): string {
  if (label && label.trim()) return label.trim();
  if (!pkg) return 'No active foreground app reported';
  const parts = pkg.split('.');
  const last = parts[parts.length - 1] || pkg;
  return last.charAt(0).toUpperCase() + last.slice(1);
}

export const RemoteControlPanel: React.FC<RemoteControlPanelProps> = ({
  child,
  isPaired,
  commands,
  screenFrame,
  apps = [],
  webFilter,
  isLoading,
  serverOnline,
  onDispatchCommand,
  onCancelCommand,
  onRefreshCommands,
  onToggleBlockDomain,
  onQuickAppLimit,
  onExportFullActivityCsv,
  onNavigatePermissions,
  onOpenConnectLink,
  onOpenBuildApk,
  onOpenPRD,
}) => {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [alarmSeconds, setAlarmSeconds] = useState<10 | 20 | 30>(20);
  const [noticeText, setNoticeText] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [intelTab, setIntelTab] = useState<'apps' | 'websites' | 'network'>('apps');
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [isFullscreenMirror, setIsFullscreenMirror] = useState(false);

  const trigger = async (
    key: string,
    action: RemoteCommandAction,
    payload?: RemoteCommandPayload
  ) => {
    if (busyAction) return;
    setBusyAction(key);
    try {
      await onDispatchCommand(child.id, action, payload);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noticeText.trim();
    if (!trimmed || busyAction) return;
    setBusyAction('send_message');
    try {
      await onDispatchCommand(child.id, 'send_message', { message: trimmed });
      setNoticeText('');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancel = async (commandId: string) => {
    setCancellingId(commandId);
    try {
      await onCancelCommand(child.id, commandId);
    } finally {
      setCancellingId(null);
    }
  };

  const handleExportCommandsCsv = () => {
    const csv = buildRemoteCommandsCsv(child, filteredCommands);
    downloadCsvFile(csv.filename, csv.headers, csv.rows);
  };

  const filteredCommands = useMemo(() => {
    if (filter === 'active') {
      return commands.filter((c) => c.status === 'queued' || c.status === 'delivered');
    }
    if (filter === 'completed') {
      return commands.filter(
        (c) => c.status === 'executed' || c.status === 'failed' || c.status === 'cancelled'
      );
    }
    return commands;
  }, [commands, filter]);

  const activeCount = useMemo(
    () => commands.filter((c) => c.status === 'queued' || c.status === 'delivered').length,
    [commands]
  );

  const permSummary = useMemo(() => {
    const entries = Object.entries(child.permissionStates ?? {}) as Array<
      [string, DevicePermissionStatus | undefined]
    >;
    const reported = entries.filter(([, v]) => v !== undefined);
    const allowed = reported.filter(([, v]) => v === 'granted' || v === 'on_demand').length;
    const denied = reported.filter(([, v]) => v === 'denied').length;
    return {
      total: reported.length,
      allowed,
      denied,
    };
  }, [child.permissionStates]);

  const sortedAppUsage = useMemo(() => {
    const list = [...(child.perAppUsage ?? [])];
    list.sort((a, b) => b.minutes - a.minutes);
    return list;
  }, [child.perAppUsage]);

  const maxAppMinutes = useMemo(
    () => Math.max(1, ...sortedAppUsage.map((a) => a.minutes)),
    [sortedAppUsage]
  );

  const sortedDomains = useMemo(() => {
    const list = [...(child.visitedDomains ?? [])];
    list.sort((a, b) => b.visits - a.visits);
    return list;
  }, [child.visitedDomains]);

  const isMirrorActive = Boolean(screenFrame?.active && screenFrame.imageDataUrl);
  const net = child.networkInfo;

  const connectionText = !isPaired
    ? 'Not paired yet'
    : child.wsConnected
      ? '24/7 Live Socket Active'
      : child.isOnline
        ? 'Online & Ready'
        : 'Standby (commands queue until reconnect)';

  const activeAppLabel = formatPackageDisplay(child.foregroundPackage, child.foregroundAppName);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Device Remote Session Header */}
      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                Remote Android Control — {child.name}
              </h1>
              {child.wsConnected && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  <Radio className="w-3 h-3" />
                  <span>24/7 Always-On Channel</span>
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
              <span
                className={`inline-flex items-center gap-1.5 font-medium transition-colors duration-300 ${
                  child.isOnline ? 'text-emerald-400' : 'text-slate-300'
                }`}
              >
                <span className="relative flex h-2 w-2">
                  {child.isOnline && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 transition-colors duration-300 ${
                      child.isOnline ? 'bg-emerald-400' : 'bg-slate-500'
                    }`}
                  />
                </span>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={connectionText}
                    initial={{ opacity: 0, y: 2 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -2 }}
                    transition={{ duration: 0.2 }}
                  >
                    {connectionText}
                  </motion.span>
                </AnimatePresence>
              </span>
              <span aria-hidden="true">·</span>
              <span>{child.deviceModel}</span>
              <span aria-hidden="true">·</span>
              <span>{child.osVersion}</span>
              <span aria-hidden="true">·</span>
              <span
                className={`inline-flex items-center gap-1 font-mono tabular-nums transition-colors duration-300 ${
                  child.isCharging
                    ? 'text-emerald-400'
                    : child.batteryLevel > 0 && child.batteryLevel <= 20
                    ? 'text-rose-400'
                    : 'text-slate-300'
                }`}
              >
                <span
                  className={
                    child.isCharging || (child.batteryLevel > 0 && child.batteryLevel <= 20)
                      ? 'animate-pulse inline-flex'
                      : 'inline-flex'
                  }
                >
                  {child.isCharging ? (
                    <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Battery
                      className={`w-3.5 h-3.5 ${
                        child.batteryLevel > 0 && child.batteryLevel <= 20
                          ? 'text-rose-400'
                          : 'text-slate-400'
                      }`}
                    />
                  )}
                </span>
                <span>{child.batteryLevel > 0 ? `${child.batteryLevel}%` : '—'}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Last seen {child.lastSeen}</span>
              {child.foregroundPackage && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-teal-300 font-medium">
                    <Activity className="w-3.5 h-3.5 shrink-0" />
                    <span>Now: {activeAppLabel}</span>
                  </span>
                </>
              )}
              {net && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-slate-300 font-mono tabular-nums">
                    <Wifi className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="uppercase">{net.connectionType}</span>
                    {net.carrierOrSsid ? ` (${net.carrierOrSsid})` : net.effectiveType ? ` (${net.effectiveType})` : ''}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 flex-wrap w-full lg:w-auto">
            {onExportFullActivityCsv && (
              <button
                type="button"
                onClick={onExportFullActivityCsv}
                className="flex-1 lg:flex-initial min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Export Activity CSV</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenPRD}
              className="flex-1 lg:flex-initial min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
            >
              <Smartphone className="w-4 h-4 text-teal-400 shrink-0" />
              <span>API &amp; Pairing Guide</span>
            </button>
            <button
              type="button"
              onClick={onOpenBuildApk}
              className="flex-1 lg:flex-initial min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
            >
              <Package className="w-4 h-4 shrink-0" />
              <span>Build Android APK</span>
            </button>
          </div>
        </div>

        {!isPaired && (
          <div className="mt-4 pt-4 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-200">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                This device is not paired yet. Commands you send now are queued on the server and will execute automatically as soon as the child device opens the link or pairs with code{' '}
                <span className="font-mono font-bold text-white tabular-nums">
                  {child.pairingCode || 'pending'}
                </span>
                .
              </p>
            </div>
            {onOpenConnectLink && (
              <button
                type="button"
                onClick={onOpenConnectLink}
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Share Link &amp; QR</span>
              </button>
            )}
          </div>
        )}
        {permSummary.total > 0 && (
          <div className="mt-4 pt-3.5 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-300">
              <ShieldCheck
                className={`w-4 h-4 shrink-0 ${
                  permSummary.denied > 0 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              />
              <span>
                Device Permissions Readiness:{' '}
                <strong className="font-mono tabular-nums text-white">
                  {permSummary.allowed} / {permSummary.total}
                </strong>{' '}
                ready
                {permSummary.denied > 0 ? ` (${permSummary.denied} need permission)` : ''}
              </span>
            </div>
            {onNavigatePermissions && (
              <button
                type="button"
                onClick={onNavigatePermissions}
                className="self-start sm:self-auto text-xs font-semibold text-teal-400 hover:text-teal-300 whitespace-nowrap shrink-0 transition-colors"
              >
                Review Device Permissions →
              </button>
            )}
          </div>
        )}
      </section>

      {/* Live Screen Mirroring + Live Control Deck */}
      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Monitor className="w-4 h-4 text-teal-400 shrink-0" />
                <span>Live Screen Mirroring &amp; Remote Viewport</span>
              </h2>
              {isMirrorActive ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Streaming Live</span>
                </span>
              ) : (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-800 text-slate-400 border border-slate-700">
                  Standby
                </span>
              )}
              {child.foregroundPackage && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-300 border border-teal-500/30">
                  Active: {activeAppLabel}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Monitor what&apos;s on {child.name}&apos;s screen and execute instant remote commands while watching live frames.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {isMirrorActive ? (
              <>
                <a
                  href={screenFrame?.imageDataUrl}
                  download={`familyguard-screen-${child.name.toLowerCase()}-${Date.now()}.jpg`}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-teal-400" />
                  <span>Save Snapshot</span>
                </a>
                <button
                  type="button"
                  onClick={() => setIsFullscreenMirror(true)}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-teal-400" />
                  <span>Expand</span>
                </button>
                <button
                  type="button"
                  disabled={!serverOnline || busyAction !== null}
                  onClick={() => trigger('stop_screen_mirror', 'stop_screen_mirror')}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  {busyAction === 'stop_screen_mirror' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Square className="w-3.5 h-3.5" />
                  )}
                  <span>Stop Mirroring</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={!serverOnline || busyAction !== null}
                onClick={() => trigger('request_screen_mirror', 'request_screen_mirror')}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                {busyAction === 'request_screen_mirror' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Monitor className="w-4 h-4" />
                )}
                <span>Request Screen Mirroring</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Left: Live Mirrored Screen Frame */}
          <div className="lg:col-span-8">
            {isMirrorActive && screenFrame ? (
              <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden h-full flex flex-col">
                <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-800 text-[11px] text-slate-400">
                  <span>
                    Source:{' '}
                    <strong className="text-slate-200">
                      {screenFrame.source === 'android_media_projection'
                        ? 'Android MediaProjection'
                        : 'Browser Screen Share'}
                    </strong>
                  </span>
                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    <span>
                      {screenFrame.width} × {screenFrame.height}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Updated {formatTime(screenFrame.capturedAt)}</span>
                  </div>
                </div>
                <div className="flex-1 flex items-center justify-center p-3 min-h-[280px] max-h-[420px]">
                  <img
                    src={screenFrame.imageDataUrl}
                    alt={`Live screen view from ${child.name}'s device`}
                    className="max-h-[380px] w-auto rounded-lg border border-slate-800 object-contain"
                  />
                </div>
              </div>
            ) : (
              <div className="bg-slate-950/70 border border-dashed border-slate-800 rounded-xl py-10 px-4 text-center space-y-2 h-full flex flex-col items-center justify-center min-h-[240px]">
                <Monitor className="w-8 h-8 text-slate-600" />
                <p className="text-sm font-semibold text-slate-200">Screen mirroring is on standby</p>
                <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                  Click <strong className="text-slate-200">Request Screen Mirroring</strong> to trigger the live screen capture prompt on {child.name}&apos;s device over the 24/7 WebSocket channel. Live frames appear here in real time.
                </p>
              </div>
            )}
          </div>

          {/* Right: Mirror-Side Instant Remote Actions */}
          <div className="lg:col-span-4 bg-slate-950 border border-slate-800 rounded-xl p-3.5 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Live Mirror Controls
                </span>
                <span className="text-[11px] font-mono tabular-nums text-teal-400">
                  {child.wsConnected ? 'WS Ready' : 'Queued'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  disabled={!serverOnline || busyAction !== null}
                  onClick={() =>
                    trigger('lock_toggle_dock', child.isBedtimeActive ? 'unlock_screen' : 'lock_screen')
                  }
                  className={`min-h-[40px] px-3 py-2 rounded-lg border text-xs font-bold flex items-center justify-between gap-2 disabled:opacity-50 transition-colors ${
                    child.isBedtimeActive
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/20'
                      : 'bg-rose-500/15 border-rose-500/40 text-rose-200 hover:bg-rose-500/20'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    {child.isBedtimeActive ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    <span>{child.isBedtimeActive ? 'Unlock Screen' : 'Lock Screen Now'}</span>
                  </span>
                  {busyAction === 'lock_toggle_dock' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                </button>

                <button
                  type="button"
                  disabled={!serverOnline || busyAction !== null}
                  onClick={() =>
                    trigger('net_toggle_dock', child.isInternetPaused ? 'resume_internet' : 'pause_internet')
                  }
                  className={`min-h-[40px] px-3 py-2 rounded-lg border text-xs font-bold flex items-center justify-between gap-2 disabled:opacity-50 transition-colors ${
                    child.isInternetPaused
                      ? 'bg-teal-500/15 border-teal-500/40 text-teal-200 hover:bg-teal-500/20'
                      : 'bg-amber-500/15 border-amber-500/40 text-amber-200 hover:bg-amber-500/20'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    {child.isInternetPaused ? <PlayCircle className="w-3.5 h-3.5" /> : <PauseCircle className="w-3.5 h-3.5" />}
                    <span>{child.isInternetPaused ? 'Resume Internet' : 'Cut / Pause Internet'}</span>
                  </span>
                  {busyAction === 'net_toggle_dock' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                </button>

                <button
                  type="button"
                  disabled={!serverOnline || busyAction !== null}
                  onClick={() => trigger('ring_dock', 'ring_alarm', { durationSeconds: alarmSeconds })}
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-between gap-2 disabled:opacity-50 transition-colors"
                >
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    <BellRing className="w-3.5 h-3.5 text-amber-400" />
                    <span>Ring Alarm ({alarmSeconds}s)</span>
                  </span>
                  {busyAction === 'ring_dock' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                </button>

                <button
                  type="button"
                  disabled={!serverOnline || busyAction !== null}
                  onClick={() => trigger('gps_dock', 'ping_location')}
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-between gap-2 disabled:opacity-50 transition-colors"
                >
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    <MapPin className="w-3.5 h-3.5 text-teal-400" />
                    <span>Ping Live GPS</span>
                  </span>
                  {busyAction === 'gps_dock' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                </button>
              </div>
            </div>

            <div className="pt-2.5 border-t border-slate-800 space-y-1 text-[11px] text-slate-400 font-mono tabular-nums">
              <div className="flex items-center justify-between">
                <span>Active App</span>
                <span className="text-slate-200 truncate max-w-[160px] font-sans font-semibold">
                  {child.foregroundPackage ? activeAppLabel : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Screen Today</span>
                <span className="text-white font-semibold">
                  {child.screenTimeTodayMinutes}m / {child.dailyLimitMinutes}m
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Heartbeats</span>
                <span className="text-slate-200">{child.heartbeatCount ?? 0}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live App, Website & Network Intelligence Inspector */}
      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-teal-400 shrink-0" />
              <span>Live App, Website &amp; Network Intelligence</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Real-time breakdown of most used apps, visited domains from DNS/VPN inspection, and full network link diagnostics.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl text-xs shrink-0">
            {(
              [
                { id: 'apps', label: `Apps (${sortedAppUsage.length})` },
                { id: 'websites', label: `Websites (${sortedDomains.length})` },
                { id: 'network', label: 'Network' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setIntelTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
                  intelTab === tab.id
                    ? 'bg-slate-800 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab 1: Most Used Apps */}
        {intelTab === 'apps' && (
          <div className="space-y-3">
            {sortedAppUsage.length === 0 ? (
              <div className="bg-slate-950/60 border border-dashed border-slate-800 rounded-xl py-8 px-4 text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-200">No app usage telemetry reported yet</p>
                <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
                  Once the paired Android companion app has <strong className="text-slate-200">Usage Access</strong> enabled (or the child companion checks in), the top apps by foreground screen time appear here automatically.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 uppercase text-[10px] tracking-wider">
                      <th className="py-2.5 pr-3">Application</th>
                      <th className="py-2.5 px-3">Package</th>
                      <th className="py-2.5 px-3 text-right">Usage Today</th>
                      <th className="py-2.5 px-3">Policy</th>
                      <th className="py-2.5 pl-3 text-right">Quick Control</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {sortedAppUsage.map((item) => {
                      const label = formatPackageDisplay(item.packageName, item.appName);
                      const rule = apps.find((a) => a.packageName === item.packageName);
                      const isActiveNow = child.foregroundPackage === item.packageName;
                      const pct = Math.min(100, Math.round((item.minutes / maxAppMinutes) * 100));
                      return (
                        <tr key={item.packageName} className="hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 pr-3 font-semibold text-white">
                            <div className="flex items-center gap-2">
                              <span>{label}</span>
                              {isActiveNow && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                  Active Now
                                </span>
                              )}
                            </div>
                            <div className="w-full max-w-[180px] h-1.5 bg-slate-800 rounded-full mt-1.5 overflow-hidden">
                              <div
                                className="h-full bg-teal-500 rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-400">{item.packageName}</td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-white whitespace-nowrap">
                            {item.minutes}m
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                                rule?.status === 'blocked'
                                  ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                                  : rule?.status === 'limited'
                                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                    : 'bg-slate-800 text-slate-300 border border-slate-700'
                              }`}
                            >
                              {rule ? `${rule.status} (${rule.dailyLimitMinutes}m)` : 'Allowed'}
                            </span>
                          </td>
                          <td className="py-3 pl-3 text-right">
                            {onQuickAppLimit && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onQuickAppLimit(child.id, item.packageName, label, 'limited', 30)
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-medium whitespace-nowrap shrink-0"
                                >
                                  Limit 30m
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onQuickAppLimit(
                                      child.id,
                                      item.packageName,
                                      label,
                                      rule?.status === 'blocked' ? 'allowed' : 'blocked',
                                      rule?.status === 'blocked' ? 60 : 0
                                    )
                                  }
                                  className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap shrink-0 border ${
                                    rule?.status === 'blocked'
                                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                                      : 'bg-rose-500/15 text-rose-300 border-rose-500/30 hover:bg-rose-500/25'
                                  }`}
                                >
                                  {rule?.status === 'blocked' ? 'Unblock' : 'Block App'}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Visited Websites & DNS */}
        {intelTab === 'websites' && (
          <div className="space-y-3">
            {sortedDomains.length === 0 ? (
              <div className="bg-slate-950/60 border border-dashed border-slate-800 rounded-xl py-8 px-4 text-center space-y-1.5">
                <Globe className="w-7 h-7 text-slate-600 mx-auto" />
                <p className="text-sm font-semibold text-slate-200">No website DNS lookups recorded yet</p>
                <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
                  Enable the <strong className="text-slate-200">Web Firewall (VpnService)</strong> inside the Android companion app to inspect and log visited domains and blocked sites in real time.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 uppercase text-[10px] tracking-wider">
                      <th className="py-2.5 pr-3">Domain / Hostname</th>
                      <th className="py-2.5 px-3">Category</th>
                      <th className="py-2.5 px-3 text-right">Visits</th>
                      <th className="py-2.5 px-3">Last Activity</th>
                      <th className="py-2.5 px-3">Firewall</th>
                      <th className="py-2.5 pl-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {sortedDomains.map((item) => {
                      const isCustomBlocked = Boolean(
                        webFilter?.customBlockedUrls?.some(
                          (u) => u.toLowerCase() === item.domain.toLowerCase()
                        )
                      );
                      const blocked = item.blocked || isCustomBlocked;
                      return (
                        <tr key={item.domain} className="hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 pr-3 font-mono font-semibold text-white">
                            {item.domain}
                          </td>
                          <td className="py-3 px-3 text-slate-300">{item.category || 'Web Traffic'}</td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-white">
                            {item.visits}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-slate-400">
                            {formatTime(item.lastVisitedAt)}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                                blocked
                                  ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              {blocked ? 'Blocked' : 'Allowed'}
                            </span>
                          </td>
                          <td className="py-3 pl-3 text-right">
                            {onToggleBlockDomain && (
                              <button
                                type="button"
                                onClick={() => onToggleBlockDomain(child.id, item.domain, !isCustomBlocked)}
                                className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap shrink-0 border ${
                                  isCustomBlocked
                                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                                    : 'bg-rose-500/15 text-rose-300 border-rose-500/30 hover:bg-rose-500/25'
                                }`}
                              >
                                {isCustomBlocked ? 'Unblock Site' : 'Block Site'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Network Everything */}
        {intelTab === 'network' && (
          <div className="space-y-4">
            {!net ? (
              <div className="bg-slate-950/60 border border-dashed border-slate-800 rounded-xl py-8 px-4 text-center space-y-1.5">
                <Network className="w-7 h-7 text-slate-600 mx-auto" />
                <p className="text-sm font-semibold text-slate-200">Awaiting live network diagnostics</p>
                <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
                  Network transport, carrier/Wi-Fi SSID, DNS, IP, signal strength, and daily RX/TX traffic populate as soon as the paired device sends its next heartbeat.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-1">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center justify-between">
                    <span>Transport &amp; Link</span>
                    {net.transportActive === false ? (
                      <WifiOff className="w-3.5 h-3.5 text-rose-400" />
                    ) : (
                      <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                  </div>
                  <div className="text-base font-bold text-white uppercase font-mono">
                    {net.connectionType}
                    {net.effectiveType ? ` · ${net.effectiveType}` : ''}
                  </div>
                  <div className="text-xs text-slate-400 truncate">
                    {net.carrierOrSsid || 'Active interface'}
                  </div>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-1">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center justify-between">
                    <span>Speed &amp; Latency</span>
                    <Activity className="w-3.5 h-3.5 text-sky-400" />
                  </div>
                  <div className="text-base font-bold text-white font-mono tabular-nums">
                    {net.downlinkMbps !== null && net.downlinkMbps !== undefined
                      ? `${net.downlinkMbps} Mbps`
                      : '—'}
                  </div>
                  <div className="text-xs text-slate-400 font-mono tabular-nums">
                    RTT: {net.rttMs !== null && net.rttMs !== undefined ? `${net.rttMs} ms` : '—'}
                    {net.signalStrengthDbm !== null && net.signalStrengthDbm !== undefined
                      ? ` · Signal ${net.signalStrengthDbm} dBm`
                      : ''}
                  </div>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-1">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center justify-between">
                    <span>Data Traffic Today</span>
                    <HardDriveDownload className="w-3.5 h-3.5 text-teal-400" />
                  </div>
                  <div className="text-base font-bold text-white font-mono tabular-nums">
                    ↓ {formatBytes(net.rxBytesToday)}
                  </div>
                  <div className="text-xs text-slate-400 font-mono tabular-nums">
                    ↑ Upload {formatBytes(net.txBytesToday)}
                  </div>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-1">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center justify-between">
                    <span>IP &amp; VPN Firewall</span>
                    <ShieldAlert
                      className={`w-3.5 h-3.5 ${net.vpnActive ? 'text-emerald-400' : 'text-amber-400'}`}
                    />
                  </div>
                  <div className="text-sm font-bold text-white font-mono truncate">
                    {net.localIp || 'DHCP Assigned'}
                  </div>
                  <div className="text-xs text-slate-400 font-mono truncate">
                    DNS: {net.dnsServer || '1.1.1.3'} · {net.vpnActive ? 'Firewall ON' : 'Firewall Standby'}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Main 2-Column Split: Controls (7) + Live Queue (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left: Remote Command Console */}
        <section className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-5 sm:space-y-6">
          {/* Primary Access Controls */}
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-bold text-white">Device Access Controls</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Immediately lock the screen or pause network traffic via the companion app.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={!serverOnline || busyAction !== null}
                onClick={() =>
                  trigger(
                    'lock_toggle',
                    child.isBedtimeActive ? 'unlock_screen' : 'lock_screen'
                  )
                }
                className={`min-h-[48px] px-4 py-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                  child.isBedtimeActive
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/20'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-200 hover:bg-rose-500/20'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white whitespace-nowrap">
                    {child.isBedtimeActive ? 'Unlock Screen' : 'Lock Screen Now'}
                  </div>
                  <div className="text-xs text-slate-300 mt-0.5 truncate">
                    {child.isBedtimeActive
                      ? 'Release active remote lock'
                      : 'Show full-screen parent lock'}
                  </div>
                </div>
                {busyAction === 'lock_toggle' ? (
                  <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                ) : child.isBedtimeActive ? (
                  <Unlock className="w-5 h-5 text-emerald-400 shrink-0" />
                ) : (
                  <Lock className="w-5 h-5 text-rose-400 shrink-0" />
                )}
              </button>

              <button
                type="button"
                disabled={!serverOnline || busyAction !== null}
                onClick={() =>
                  trigger(
                    'net_toggle',
                    child.isInternetPaused ? 'resume_internet' : 'pause_internet'
                  )
                }
                className={`min-h-[48px] px-4 py-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                  child.isInternetPaused
                    ? 'bg-teal-500/15 border-teal-500/40 text-teal-200 hover:bg-teal-500/20'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-200 hover:bg-amber-500/20'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white whitespace-nowrap">
                    {child.isInternetPaused ? 'Resume Internet' : 'Pause Internet'}
                  </div>
                  <div className="text-xs text-slate-300 mt-0.5 truncate">
                    {child.isInternetPaused
                      ? 'Restore web & app traffic'
                      : 'Block traffic via local VPN'}
                  </div>
                </div>
                {busyAction === 'net_toggle' ? (
                  <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                ) : child.isInternetPaused ? (
                  <PlayCircle className="w-5 h-5 text-teal-400 shrink-0" />
                ) : (
                  <PauseCircle className="w-5 h-5 text-amber-400 shrink-0" />
                )}
              </button>
            </div>
          </div>

          {/* Utility Commands */}
          <div className="pt-6 border-t border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white">Live Device Actions</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Locate the phone, force an immediate sync, or award extra screen time.
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg text-xs">
                <span className="px-2 text-slate-400">Ring:</span>
                {([10, 20, 30] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setAlarmSeconds(sec)}
                    className={`px-2.5 py-1 rounded-md font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                      alarmSeconds === sec
                        ? 'bg-slate-800 text-white font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={!serverOnline || busyAction !== null}
                onClick={() =>
                  trigger('ring_alarm', 'ring_alarm', { durationSeconds: alarmSeconds })
                }
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-between gap-2 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              >
                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                  <BellRing className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Ring Device Alarm ({alarmSeconds}s)</span>
                </span>
                {busyAction === 'ring_alarm' && <Loader2 className="w-4 h-4 animate-spin text-teal-400 shrink-0" />}
              </button>

              <button
                type="button"
                disabled={!serverOnline || busyAction !== null}
                onClick={() => trigger('ping_location', 'ping_location')}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-between gap-2 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              >
                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                  <MapPin className="w-4 h-4 text-teal-400 shrink-0" />
                  <span>Ping Live GPS Location</span>
                </span>
                {busyAction === 'ping_location' && <Loader2 className="w-4 h-4 animate-spin text-teal-400 shrink-0" />}
              </button>

              <button
                type="button"
                disabled={!serverOnline || busyAction !== null}
                onClick={() => trigger('bonus_15', 'grant_bonus_time', { bonusMinutes: 15 })}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-between gap-2 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              >
                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                  <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Grant +15m Screen Time</span>
                </span>
                {busyAction === 'bonus_15' && <Loader2 className="w-4 h-4 animate-spin text-teal-400 shrink-0" />}
              </button>

              <button
                type="button"
                disabled={!serverOnline || busyAction !== null}
                onClick={() => trigger('force_sync', 'force_sync')}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-between gap-2 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              >
                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                  <RefreshCw className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>Force Immediate Sync</span>
                </span>
                {busyAction === 'force_sync' && <Loader2 className="w-4 h-4 animate-spin text-teal-400 shrink-0" />}
              </button>
            </div>
          </div>

          {/* Send Parent Screen Notice */}
          <form onSubmit={handleSendMessage} className="pt-6 border-t border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white">Send Parent Screen Notice</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Displays a visible parent alert notification on the child&apos;s Android screen.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                {noticeText.length}/200
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {QUICK_MESSAGES.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setNoticeText(preset)}
                  className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <MessageSquare className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  maxLength={200}
                  value={noticeText}
                  onChange={(e) => setNoticeText(e.target.value)}
                  placeholder={`Write a message for ${child.name}'s screen…`}
                  className="w-full min-h-[44px] bg-slate-950 border border-slate-700 rounded-xl pl-10 pr-3.5 py-2 text-base sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
                />
              </div>
              <button
                type="submit"
                disabled={!serverOnline || !noticeText.trim() || busyAction !== null}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
              >
                {busyAction === 'send_message' ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Send className="w-4 h-4 shrink-0" />
                )}
                <span>Send Notice</span>
              </button>
            </div>
          </form>
        </section>

        {/* Right: Live Command Queue & Execution Log */}
        <section className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white">Command Queue</h2>
              <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
                <span>{activeCount} pending</span>
                <span aria-hidden="true">·</span>
                <span>{commands.length} total</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleExportCommandsCsv}
                disabled={filteredCommands.length === 0}
                title="Export remote commands log as CSV"
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-teal-400" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => void onRefreshCommands(child.id)}
                disabled={isLoading}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl text-xs">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Pending' },
                { id: 'completed', label: 'Completed' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`flex-1 py-1.5 px-3 rounded-lg font-medium transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-slate-800 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Command List */}
          {isLoading && commands.length === 0 ? (
            <div className="space-y-3 py-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 rounded-xl bg-slate-800/50 animate-pulse" />
              ))}
            </div>
          ) : filteredCommands.length === 0 ? (
            <div className="py-10 text-center space-y-2 border-t border-slate-800">
              <p className="text-sm font-semibold text-slate-200">No remote commands yet</p>
              <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
                Dispatch an action from the console. When connected over the 24/7 WebSocket channel, commands run immediately on {child.name}&apos;s device.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800 max-h-[520px] overflow-y-auto -mx-2 px-2">
              {filteredCommands.map((cmd) => {
                const meta = STATUS_META[cmd.status];
                const StatusIcon = meta.icon;
                const payloadSummary = formatPayloadSummary(cmd);
                const latency = formatLatency(cmd);
                const canCancel = cmd.status === 'queued' || cmd.status === 'delivered';

                return (
                  <div key={cmd.id} className="py-3.5 first:pt-1 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {ACTION_LABELS[cmd.action]}
                        </div>
                        {payloadSummary && (
                          <div className="text-xs text-slate-300 mt-0.5 break-words">
                            {payloadSummary}
                          </div>
                        )}
                      </div>

                      <div className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${meta.colorClass}`}>
                        <StatusIcon className={`w-3.5 h-3.5 ${cmd.status === 'delivered' ? 'animate-spin' : ''}`} />
                        <span>{meta.label}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                      <div className="flex items-center gap-1.5 font-mono tabular-nums flex-wrap">
                        <span>{formatTime(cmd.createdAt)}</span>
                        {latency && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{latency}</span>
                          </>
                        )}
                        {cmd.resultMessage && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans text-slate-300">{cmd.resultMessage}</span>
                          </>
                        )}
                      </div>

                      {canCancel && (
                        <button
                          type="button"
                          disabled={cancellingId === cmd.id}
                          onClick={() => void handleCancel(cmd.id)}
                          className="text-xs text-rose-300 hover:text-rose-200 font-medium whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:underline"
                        >
                          {cancellingId === cmd.id ? 'Cancelling…' : 'Cancel'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Fullscreen Live Mirror Viewer Modal with Remote Control Toolbar */}
      {isFullscreenMirror && isMirrorActive && screenFrame && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setIsFullscreenMirror(false)}
        >
          <div
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-5xl w-full max-h-[92dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Monitor className="w-4 h-4 text-teal-400 shrink-0" />
                <span className="text-sm font-bold text-white truncate">
                  {child.name}&apos;s Live Screen
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {screenFrame.width} × {screenFrame.height}
                </span>
                {child.foregroundPackage && (
                  <span className="text-xs font-mono text-teal-300 truncate">
                    · {activeAppLabel}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    void trigger('fs_lock', child.isBedtimeActive ? 'unlock_screen' : 'lock_screen')
                  }
                  className="min-h-[36px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {child.isBedtimeActive ? <Unlock className="w-3.5 h-3.5 text-emerald-400" /> : <Lock className="w-3.5 h-3.5 text-rose-400" />}
                  <span>{child.isBedtimeActive ? 'Unlock' : 'Lock'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void trigger('fs_net', child.isInternetPaused ? 'resume_internet' : 'pause_internet')
                  }
                  className="min-h-[36px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {child.isInternetPaused ? <PlayCircle className="w-3.5 h-3.5 text-teal-400" /> : <PauseCircle className="w-3.5 h-3.5 text-amber-400" />}
                  <span>{child.isInternetPaused ? 'Resume Net' : 'Pause Net'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsFullscreenMirror(false);
                    void trigger('stop_screen_mirror', 'stop_screen_mirror');
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-rose-500 hover:bg-rose-400 text-slate-950 text-xs font-bold whitespace-nowrap"
                >
                  Stop Mirroring
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreenMirror(false)}
                  aria-label="Close fullscreen viewer"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 flex-1 overflow-auto flex items-center justify-center bg-slate-950">
              <img
                src={screenFrame.imageDataUrl}
                alt={`Fullscreen live screen from ${child.name}`}
                className="max-h-[78dvh] w-auto object-contain rounded-lg border border-slate-800"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
