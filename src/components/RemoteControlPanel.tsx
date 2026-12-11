import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BellRing,
  Clock,
  Lock,
  Unlock,
  MapPin,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Send,
  Smartphone,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertTriangle,
  Ban,
  Package,
  QrCode,
  Battery,
  BatteryCharging,
} from 'lucide-react';
import type {
  RemoteCommandAction,
  RemoteCommandDto,
  RemoteCommandPayload,
  RemoteCommandStatus,
} from '../../shared/api';
import type { ChildProfile } from '../types';

interface RemoteControlPanelProps {
  child: ChildProfile;
  isPaired: boolean;
  commands: RemoteCommandDto[];
  isLoading: boolean;
  serverOnline: boolean;
  onDispatchCommand: (
    childId: string,
    action: RemoteCommandAction,
    payload?: RemoteCommandPayload
  ) => Promise<void>;
  onCancelCommand: (childId: string, commandId: string) => Promise<void>;
  onRefreshCommands: (childId: string) => Promise<void>;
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

export const RemoteControlPanel: React.FC<RemoteControlPanelProps> = ({
  child,
  isPaired,
  commands,
  isLoading,
  serverOnline,
  onDispatchCommand,
  onCancelCommand,
  onRefreshCommands,
  onOpenConnectLink,
  onOpenBuildApk,
  onOpenPRD,
}) => {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [alarmSeconds, setAlarmSeconds] = useState<10 | 20 | 30>(20);
  const [noticeText, setNoticeText] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [cancellingId, setCancellingId] = useState<string | null>(null);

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

  const connectionText = !isPaired
    ? 'Not paired yet'
    : child.isOnline
      ? 'Online and ready'
      : 'Offline (commands queue until reconnect)';

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Device Remote Session Header */}
      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Remote Android Control — {child.name}
            </h1>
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
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={child.batteryLevel > 0 ? child.batteryLevel : 'none'}
                    initial={{ opacity: 0, y: 2 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -2 }}
                    transition={{ duration: 0.2 }}
                  >
                    {child.batteryLevel > 0 ? `${child.batteryLevel}%` : '—'}
                  </motion.span>
                </AnimatePresence>
              </span>
              <span aria-hidden="true">·</span>
              <span>Last seen {child.lastSeen}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 flex-wrap w-full lg:w-auto">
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
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">Command Queue</h2>
              <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
                <span>{activeCount} pending</span>
                <span aria-hidden="true">·</span>
                <span>{commands.length} total</span>
              </div>
            </div>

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
                Dispatch an action from the console on the left. Queued commands deliver over{' '}
                <code className="font-mono text-teal-300">/api/device/commands</code> as soon as the Android companion checks in.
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
    </div>
  );
};
