import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChildProfile, AppLimit, ActivityAlert, TimeRequest, SafeZone } from '../types';
import {
  PauseCircle,
  PlayCircle,
  Clock,
  Battery,
  BatteryCharging,
  Wifi,
  MapPin,
  Shield,
  CheckCircle2,
  XCircle,
  Smartphone,
  AlertCircle,
  Copy,
  ChevronRight,
  Moon,
  Sparkles,
  RefreshCw,
  QrCode,
} from 'lucide-react';
import { AppIcon } from './AppIcon';

interface DashboardOverviewProps {
  child: ChildProfile;
  apps: AppLimit[];
  alerts: ActivityAlert[];
  requests: TimeRequest[];
  safeZones: SafeZone[];
  onTogglePauseInternet: (childId: string) => void;
  onToggleBedtime: (childId: string) => void;
  onAddBonusMinutes: (childId: string, minutes: number) => void;
  onApproveRequest: (requestId: string, minutes: number) => void;
  onRejectRequest: (requestId: string) => void;
  onNavigateTab: (tab: 'remote' | 'apk' | 'screentime' | 'apps' | 'webfilter' | 'location' | 'alerts') => void;
  isPaired?: boolean;
  onRegeneratePairingCode?: (childId: string) => Promise<string> | void;
  onUnpairDevice?: (childId: string) => Promise<void> | void;
  onOpenConnectLink?: () => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  child,
  apps,
  alerts,
  requests,
  safeZones,
  onTogglePauseInternet,
  onToggleBedtime,
  onAddBonusMinutes,
  onApproveRequest,
  onRejectRequest,
  onNavigateTab,
  isPaired = false,
  onRegeneratePairingCode,
  onUnpairDevice,
  onOpenConnectLink,
}) => {
  const [copiedCode, setCopiedCode] = React.useState(false);
  const [regenerating, setRegenerating] = React.useState(false);
  const [unpairing, setUnpairing] = React.useState(false);
  const [nowTick, setNowTick] = React.useState(() => Date.now());

  React.useEffect(() => {
    if (!child.pairingCodeExpiresAt) return;
    const interval = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [child.pairingCodeExpiresAt]);

  const expiry = child.pairingCodeExpiresAt ? Date.parse(child.pairingCodeExpiresAt) : NaN;
  const remainingSeconds = Number.isFinite(expiry) ? Math.max(0, Math.floor((expiry - nowTick) / 1000)) : null;
  const codeExpired = remainingSeconds !== null && remainingSeconds <= 0;

  const handleCopyPairingCode = () => {
    if (!child.pairingCode) return;
    navigator.clipboard.writeText(child.pairingCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleRegenerate = async () => {
    if (!onRegeneratePairingCode) return;
    setRegenerating(true);
    try {
      await onRegeneratePairingCode(child.id);
    } catch {
      // App surfaces the error toast
    } finally {
      setRegenerating(false);
    }
  };

  const handleUnpair = async () => {
    if (!onUnpairDevice) return;
    setUnpairing(true);
    try {
      await onUnpairDevice(child.id);
    } catch {
      // App surfaces the error toast
    } finally {
      setUnpairing(false);
    }
  };

  const usedHours = Math.floor(child.screenTimeTodayMinutes / 60);
  const usedMinutes = child.screenTimeTodayMinutes % 60;
  const limitHours = Math.floor(child.dailyLimitMinutes / 60);
  const limitMinutes = child.dailyLimitMinutes % 60;
  const progressPercent =
    child.dailyLimitMinutes > 0
      ? Math.min(100, Math.round((child.screenTimeTodayMinutes / child.dailyLimitMinutes) * 100))
      : 100;

  // Category distribution
  const educationMinutes = apps.filter((a) => a.category === 'education').reduce((sum, a) => sum + a.usedMinutesToday, 0);
  const entertainmentMinutes = apps.filter((a) => a.category === 'entertainment').reduce((sum, a) => sum + a.usedMinutesToday, 0);
  const gamesMinutes = apps.filter((a) => a.category === 'games').reduce((sum, a) => sum + a.usedMinutesToday, 0);
  const socialMinutes = apps.filter((a) => a.category === 'social').reduce((sum, a) => sum + a.usedMinutesToday, 0);

  const pendingRequests = requests.filter((r) => r.childId === child.id && r.status === 'pending');
  const currentSafeZone = safeZones.find((z) => z.id === child.currentZoneId);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Child Hero Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-sm relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6 relative z-10">
          {/* Child Identity & Status */}
          <div className="flex items-start sm:items-center gap-4">
            <div className="relative">
              <img
                src={child.avatar}
                alt={child.name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-slate-700 shadow-md"
              />
              <motion.span
                layout
                transition={{ duration: 0.25, ease: 'easeOut' }}
                className={`absolute -bottom-1 -right-1 px-2 py-0.5 text-[10px] font-bold rounded-full border border-slate-900 inline-flex items-center gap-1.5 transition-colors duration-300 ${
                  child.isOnline
                    ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/40'
                    : 'bg-slate-600 text-slate-200'
                }`}
              >
                <span className="relative flex h-1.5 w-1.5">
                  {child.isOnline && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-slate-950/60 opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex rounded-full h-1.5 w-1.5 transition-colors duration-300 ${
                      child.isOnline ? 'bg-slate-950' : 'bg-slate-300'
                    }`}
                  />
                </span>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={child.isOnline ? 'online' : 'offline'}
                    initial={{ opacity: 0, y: 2 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -2 }}
                    transition={{ duration: 0.18 }}
                  >
                    {child.isOnline ? 'ONLINE' : 'OFFLINE'}
                  </motion.span>
                </AnimatePresence>
              </motion.span>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">{child.name}</h1>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                  {child.age} yrs • {child.grade}
                </span>
                {child.isInternetPaused && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                    <PauseCircle className="w-3.5 h-3.5" /> Internet Paused
                  </span>
                )}
                {child.isBedtimeActive && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center gap-1">
                    <Moon className="w-3.5 h-3.5" /> Bedtime Active
                  </span>
                )}
              </div>

              {/* Device Telemetry Pills */}
              <div className="flex items-center gap-3 text-xs text-slate-400 flex-wrap pt-0.5">
                <span className="flex items-center gap-1">
                  <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                  <span className="text-slate-200">{child.deviceModel}</span>
                </span>
                <motion.span
                  layout
                  transition={{ duration: 0.25 }}
                  className={`flex items-center gap-1.5 font-mono tabular-nums transition-colors duration-300 ${
                    child.isCharging
                      ? 'text-emerald-400'
                      : child.batteryLevel > 0 && child.batteryLevel <= 20
                      ? 'text-rose-400'
                      : 'text-slate-300'
                  }`}
                >
                  <span
                    className={`inline-flex items-center ${
                      child.isCharging || (child.batteryLevel > 0 && child.batteryLevel <= 20)
                        ? 'animate-pulse'
                        : ''
                    }`}
                  >
                    {child.isCharging ? (
                      <BatteryCharging className="w-3.5 h-3.5 text-emerald-400 transition-colors duration-300" />
                    ) : (
                      <Battery
                        className={`w-3.5 h-3.5 transition-colors duration-300 ${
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
                </motion.span>
                <span className="flex items-center gap-1.5 transition-colors duration-300">
                  <span className="relative flex items-center justify-center">
                    <Wifi
                      className={`w-3.5 h-3.5 transition-colors duration-300 ${
                        child.isOnline ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    />
                    {child.isOnline && (
                      <span className="absolute -top-0.5 -right-0.5 flex h-1.5 w-1.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400" />
                      </span>
                    )}
                  </span>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={child.isOnline ? 'connected' : 'offline'}
                      initial={{ opacity: 0, y: 2 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -2 }}
                      transition={{ duration: 0.2 }}
                      className={child.isOnline ? 'text-emerald-300 font-medium' : 'text-slate-400'}
                    >
                      {child.isOnline ? 'Connected' : 'Offline'}
                    </motion.span>
                  </AnimatePresence>
                </span>
                <span className="flex items-center gap-1 text-slate-400">
                  <MapPin className="w-3.5 h-3.5 text-rose-400" />
                  <span className="truncate max-w-[180px]">{child.location.address}</span>
                </span>
              </div>

              {/* Pairing Code / Paired Status info */}
              <div className="pt-2 flex items-center gap-2 flex-wrap">
                {isPaired ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Permanently Connected</span>
                    </span>
                    {onOpenConnectLink && (
                      <button
                        type="button"
                        onClick={onOpenConnectLink}
                        className="min-h-[32px] text-xs flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 border border-teal-500/30 font-semibold transition-colors"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Connection Details</span>
                      </button>
                    )}
                    {onUnpairDevice && (
                      <button
                        onClick={handleUnpair}
                        disabled={unpairing}
                        className={`min-h-[32px] text-xs flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors ${
                          unpairing ? 'opacity-60 cursor-wait' : ''
                        }`}
                        title="Revoke current device token and issue a fresh 6-digit pairing code"
                      >
                        <RefreshCw className={`w-3 h-3 ${unpairing ? 'animate-spin' : ''}`} />
                        <span>{unpairing ? 'Unpairing…' : 'Unpair & Re-pair'}</span>
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <span className="text-xs text-slate-400">Pairing Code:</span>
                    {child.pairingCode ? (
                      <span
                        className={`font-mono text-xs font-bold px-2 py-0.5 rounded border tracking-wider tabular-nums ${
                          codeExpired
                            ? 'bg-slate-800 text-slate-500 border-slate-700 line-through'
                            : 'bg-slate-800 text-emerald-400 border-slate-700'
                        }`}
                      >
                        {child.pairingCode}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-500 italic">
                        {child.pairingStatus === 'pending' ? 'requesting…' : 'none'}
                      </span>
                    )}

                    {remainingSeconds !== null && !codeExpired && (
                      <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                        expires in {Math.floor(remainingSeconds / 60)}m {String(remainingSeconds % 60).padStart(2, '0')}s
                      </span>
                    )}
                    {codeExpired && (
                      <span className="text-[11px] text-rose-400 font-semibold">Expired</span>
                    )}
                    {child.pairingStatus === 'local' && (
                      <span className="text-[11px] text-amber-400 font-semibold" title={child.pairingWarning}>
                        local only
                      </span>
                    )}

                    {child.pairingCode && !codeExpired && (
                      <button
                        onClick={handleCopyPairingCode}
                        className="text-xs text-slate-400 hover:text-white flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-slate-800 transition-colors"
                        title="Copy Pairing Code for Child App"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedCode ? 'Copied!' : 'Copy'}</span>
                      </button>
                    )}

                    {onRegeneratePairingCode && (
                      <button
                        onClick={handleRegenerate}
                        disabled={regenerating}
                        className={`text-xs flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors ${
                          codeExpired || !child.pairingCode
                            ? 'text-amber-400 hover:text-amber-300 hover:bg-slate-800 font-semibold'
                            : 'text-slate-400 hover:text-white hover:bg-slate-800'
                        } ${regenerating ? 'opacity-60 cursor-wait' : ''}`}
                        title="Regenerate pairing code (invalidates the previous one)"
                      >
                        <RefreshCw className={`w-3 h-3 ${regenerating ? 'animate-spin' : ''}`} />
                        <span>
                          {regenerating
                            ? 'Regenerating…'
                            : codeExpired || !child.pairingCode
                            ? 'Generate Code'
                            : 'Regenerate'}
                        </span>
                      </button>
                    )}
                    {onOpenConnectLink && (
                      <button
                        type="button"
                        onClick={onOpenConnectLink}
                        className="min-h-[32px] text-xs font-bold flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 shadow-sm shadow-emerald-500/20 transition-all"
                        title="Generate Unique URL and QR Code to send to child device"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Share Link &amp; QR</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Quick Action Command Panel */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 bg-slate-800/60 p-2.5 sm:p-3 rounded-xl border border-slate-700/50">
            {/* Pause / Resume Internet */}
            <button
              id="btn-pause-internet"
              onClick={() => onTogglePauseInternet(child.id)}
              className={`min-h-[44px] flex items-center justify-center gap-2 px-3 sm:px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all shadow-sm ${
                child.isInternetPaused
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-amber-500/20'
                  : 'bg-slate-700 hover:bg-slate-600 text-white hover:border-slate-500'
              }`}
            >
              {child.isInternetPaused ? (
                <>
                  <PlayCircle className="w-4 h-4 shrink-0" />
                  <span className="truncate">Resume Net</span>
                </>
              ) : (
                <>
                  <PauseCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="truncate">Pause Net</span>
                </>
              )}
            </button>

            {/* Bedtime Lock Toggle */}
            <button
              id="btn-toggle-bedtime"
              onClick={() => onToggleBedtime(child.id)}
              className={`min-h-[44px] flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 rounded-xl font-medium text-xs sm:text-sm border transition-all ${
                child.isBedtimeActive
                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                  : 'bg-slate-800 text-slate-300 hover:text-white border-slate-700 hover:bg-slate-700'
              }`}
            >
              <Moon className="w-4 h-4 text-indigo-400 shrink-0" />
              <span className="truncate">{child.isBedtimeActive ? 'Unlock' : 'Bedtime'}</span>
            </button>

            {/* Grant +15m / +30m */}
            <button
              id="btn-bonus-15"
              onClick={() => onAddBonusMinutes(child.id, 15)}
              className="min-h-[44px] flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors"
              title="Add 15 minutes of extra screen time today"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>+15m</span>
            </button>

            <button
              id="btn-bonus-30"
              onClick={() => onAddBonusMinutes(child.id, 30)}
              className="min-h-[44px] flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors"
              title="Add 30 minutes of extra screen time today"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>+30m</span>
            </button>

            <button
              onClick={() => onNavigateTab('remote')}
              className="col-span-2 sm:col-span-1 min-h-[44px] flex items-center justify-center gap-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
              title="Open Remote Android Control"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>Remote Control</span>
            </button>
          </div>
        </div>
      </div>

      {/* Pending Time Requests Notice Banner (if any) */}
      {pendingRequests.length > 0 && (
        <div className="bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-transparent border border-amber-500/30 rounded-2xl p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 mt-0.5">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                  Screen Time Request Pending
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-500 text-slate-950">
                    {pendingRequests.length}
                  </span>
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  <strong>{child.name}</strong> asked for <strong>+{pendingRequests[0].requestedMinutes} mins</strong> for{' '}
                  {pendingRequests[0].appName || 'apps'} ({pendingRequests[0].reason})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={() => onApproveRequest(pendingRequests[0].id, pendingRequests[0].requestedMinutes)}
                className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-xs px-3.5 py-2 rounded-xl transition-all"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Approve +{pendingRequests[0].requestedMinutes}m</span>
              </button>
              <button
                onClick={() => onRejectRequest(pendingRequests[0].id)}
                className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs px-3 py-2 rounded-xl border border-slate-700 transition-all"
              >
                <XCircle className="w-4 h-4" />
                <span>Decline</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
        {/* Card 1: Screen Time Today */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Screen Time Today</span>
              <button
                onClick={() => onNavigateTab('screentime')}
                className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-0.5"
              >
                Configure <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-white">
                {usedHours}h {usedMinutes}m
              </span>
              <span className="text-sm text-slate-400">
                / {limitHours}h {limitMinutes}m limit
              </span>
            </div>

            {/* Visual Progress Bar */}
            <div className="mt-3">
              <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    progressPercent >= 100
                      ? 'bg-rose-500'
                      : progressPercent >= 80
                      ? 'bg-amber-400'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-400 mt-1.5">
                <span>{progressPercent}% of allowance used</span>
                <span>
                  {child.screenTimeTodayMinutes >= child.dailyLimitMinutes
                    ? 'Limit reached'
                    : `${Math.max(0, child.dailyLimitMinutes - child.screenTimeTodayMinutes)}m left`}
                </span>
              </div>
            </div>
          </div>

          {/* Mini Category Distribution */}
          <div className="mt-5 pt-4 border-t border-slate-800/80 space-y-2">
            <span className="text-[11px] font-semibold text-slate-400 uppercase">Usage by Category</span>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-slate-800/50 p-2 rounded-lg flex items-center justify-between border border-slate-700/40">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  Education
                </span>
                <span className="font-semibold text-white">{educationMinutes}m</span>
              </div>
              <div className="bg-slate-800/50 p-2 rounded-lg flex items-center justify-between border border-slate-700/40">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-purple-400" />
                  Games
                </span>
                <span className="font-semibold text-white">{gamesMinutes}m</span>
              </div>
              <div className="bg-slate-800/50 p-2 rounded-lg flex items-center justify-between border border-slate-700/40">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  Streaming
                </span>
                <span className="font-semibold text-white">{entertainmentMinutes}m</span>
              </div>
              <div className="bg-slate-800/50 p-2 rounded-lg flex items-center justify-between border border-slate-700/40">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-400" />
                  Social
                </span>
                <span className="font-semibold text-white">{socialMinutes}m</span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: App & Web Safeguards */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Protection Status</span>
              <button
                onClick={() => onNavigateTab('webfilter')}
                className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-0.5"
              >
                Filters <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="mt-3 flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <Shield className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xl font-bold text-white">Shield Active</span>
                <p className="text-xs text-slate-400">SafeSearch & Category Firewall On</p>
              </div>
            </div>

            <div className="mt-4 space-y-2 text-xs">
              <div className="flex items-center justify-between p-2 rounded-lg bg-slate-800/50 border border-slate-700/40">
                <span className="text-slate-300">Adult Content & Gambling</span>
                <span className="text-emerald-400 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Blocked
                </span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-slate-800/50 border border-slate-700/40">
                <span className="text-slate-300">YouTube Restricted Mode</span>
                <span className="text-emerald-400 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Enforced
                </span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-slate-800/50 border border-slate-700/40">
                <span className="text-slate-300">App Limits Enforced</span>
                <span className="text-slate-200 font-semibold">{apps.length} Managed Apps</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800">
            <button
              onClick={() => onNavigateTab('apps')}
              className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-200 hover:text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors border border-slate-700"
            >
              <span>Manage {apps.length} App Rules</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Card 3: Live Location & Safe Zone */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Live Safe Zone</span>
              <button
                onClick={() => onNavigateTab('location')}
                className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-0.5"
              >
                Map View <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="mt-3 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-500/10 border border-teal-500/30 flex items-center justify-center text-teal-400 flex-shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <span className="text-base font-bold text-white">
                  {currentSafeZone
                    ? currentSafeZone.name
                    : child.location.accuracyMeters > 0
                      ? 'Out of Geofence'
                      : 'Awaiting GPS'}
                </span>
                <p className="text-xs text-slate-400 mt-0.5">{child.location.address}</p>
                <span className="inline-block mt-1 text-[11px] font-medium text-emerald-400 font-mono tabular-nums">
                  {child.location.accuracyMeters > 0
                    ? `Updated ${child.location.updatedTime} (±${child.location.accuracyMeters}m)`
                    : child.location.updatedTime}
                </span>
              </div>
            </div>

            {/* Stylized visual map pin radar */}
            <div className="mt-4 h-24 bg-slate-800/80 rounded-xl border border-slate-700/60 relative overflow-hidden flex items-center justify-center">
              <div className="absolute inset-0 opacity-20 bg-[radial-gradient(#10b981_1px,transparent_1px)] [background-size:12px_12px]" />
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500 flex items-center justify-center z-10 shadow-lg shadow-emerald-500/30">
                <MapPin className="w-5 h-5 text-emerald-400" />
              </div>
              <span className="absolute bottom-1.5 text-[10px] text-slate-300 font-mono tabular-nums bg-slate-900/80 px-2 py-0.5 rounded border border-slate-700">
                {child.location.accuracyMeters > 0
                  ? `${Math.abs(child.location.lat).toFixed(4)}° ${child.location.lat >= 0 ? 'N' : 'S'}, ${Math.abs(child.location.lng).toFixed(4)}° ${child.location.lng >= 0 ? 'E' : 'W'}`
                  : 'Waiting for GPS telemetry'}
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800">
            <button
              onClick={() => onNavigateTab('location')}
              className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-200 hover:text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors border border-slate-700"
            >
              <span>View Geofences & Location History</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Top Managed Apps & Recent Activity Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Managed Apps List */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-white">Daily App Usage</h2>
              <p className="text-xs text-slate-400">Apps with limits active for {child.name}</p>
            </div>
            <button
              onClick={() => onNavigateTab('apps')}
              className="text-xs text-emerald-400 hover:text-emerald-300 font-medium"
            >
              See all ({apps.length})
            </button>
          </div>

          <div className="space-y-3">
            {apps.slice(0, 4).map((app) => {
              const isOver = app.status === 'blocked' || (app.dailyLimitMinutes > 0 && app.usedMinutesToday >= app.dailyLimitMinutes);

              return (
                <div
                  key={app.id}
                  className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/50 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-slate-700 flex items-center justify-center text-slate-200">
                      <AppIcon name={app.iconName} className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-sm font-semibold text-white">{app.name}</span>
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <span className="capitalize">{app.category}</span>
                        <span>•</span>
                        <span>
                          {app.status === 'blocked'
                            ? 'Blocked completely'
                            : app.status === 'always_allowed'
                            ? 'Always allowed'
                            : `${app.usedMinutesToday}m / ${app.dailyLimitMinutes}m limit`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                        app.status === 'blocked'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : app.status === 'always_allowed'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : isOver
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {app.status === 'blocked'
                        ? 'Blocked'
                        : app.status === 'always_allowed'
                        ? 'Allowed'
                        : isOver
                        ? 'Limit Reached'
                        : `${app.dailyLimitMinutes - app.usedMinutesToday}m left`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Alerts Feed */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-white">Recent Safety Events</h2>
              <p className="text-xs text-slate-400">Real-time alerts and trigger history</p>
            </div>
            <button
              onClick={() => onNavigateTab('alerts')}
              className="text-xs text-emerald-400 hover:text-emerald-300 font-medium"
            >
              View history
            </button>
          </div>

          <div className="space-y-3">
            {alerts.slice(0, 4).map((alert) => (
              <div
                key={alert.id}
                className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/50 flex items-start gap-3"
              >
                <div
                  className={`p-2 rounded-xl mt-0.5 flex-shrink-0 ${
                    alert.severity === 'danger'
                      ? 'bg-rose-500/20 text-rose-400'
                      : alert.severity === 'warning'
                      ? 'bg-amber-500/20 text-amber-400'
                      : 'bg-emerald-500/20 text-emerald-400'
                  }`}
                >
                  <AlertCircle className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">{alert.title}</span>
                    <span className="text-[10px] text-slate-400">{alert.timestamp}</span>
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">{alert.details}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
