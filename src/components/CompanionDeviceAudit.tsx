import React, { useMemo, useState } from 'react';
import {
  ActivityAlert,
  ChildProfile,
  ManifestPermissionGroup,
  PermissionAccessEvent,
  RemotePushSyncEvent,
  TimeRequest,
} from '../types';
import type { RemoteCommandDto } from '../../shared/api';
import { SyncHistory } from './SyncHistory';
import { COMPANION_MANIFEST_XML } from '../data/manifestSpec';
import { api, describeApiError } from '../lib/apiClient';
import {
  buildDeviceActivityAndSyncCsv,
  downloadCsvFile,
  safeFilenamePart,
} from '../lib/csvExport';
import {
  ShieldAlert,
  MapPin,
  Camera,
  Wifi,
  Bell,
  CheckCircle2,
  Clock,
  Download,
  Code2,
  Copy,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  BatteryCharging,
  BatteryFull,
  BatteryMedium,
  BatteryLow,
  BatteryWarning,
  AlertTriangle,
  Mic,
  Monitor,
  Lock,
} from 'lucide-react';

interface CompanionDeviceAuditProps {
  child: ChildProfile;
  syncHistory: RemotePushSyncEvent[];
  alerts?: ActivityAlert[];
  timeRequests?: TimeRequest[];
  remoteCommands?: RemoteCommandDto[];
  onTriggerManualSync: (childId: string) => void;
  onRetrySync: (eventId: string) => void;
  onClearSyncHistory: (childId: string) => void;
}

interface ProbeFeedback {
  ok: boolean;
  message: string;
}

export const CompanionDeviceAudit: React.FC<CompanionDeviceAuditProps> = ({
  child,
  syncHistory,
  alerts = [],
  timeRequests = [],
  remoteCommands = [],
  onTriggerManualSync,
  onRetrySync,
  onClearSyncHistory,
}) => {
  const [copiedManifest, setCopiedManifest] = useState(false);
  const [showFullXml, setShowFullXml] = useState(false);
  const [isProbing, setIsProbing] = useState(false);
  const [probeFeedback, setProbeFeedback] = useState<ProbeFeedback | null>(null);
  const [lastProbeTime, setLastProbeTime] = useState<string | null>(null);
  const [lowBatteryThreshold, setLowBatteryThreshold] = useState<number>(20);
  const [auditLogs, setAuditLogs] = useState<PermissionAccessEvent[]>([]);

  // Play-Store-compliant subsystems derived live from COMPANION_MANIFEST_XML and live device permissionStates
  const permissionGroups = useMemo<ManifestPermissionGroup[]>(() => {
    const syncLabel = lastProbeTime ?? child.lastSeen ?? 'Awaiting device sync';
    const locationSyncLabel = child.location.updatedTime || syncLabel;
    const states = child.permissionStates;

    const resolveState = (
      reported: ManifestPermissionGroup['status'] | undefined,
      fallback: ManifestPermissionGroup['status']
    ): { status: ManifestPermissionGroup['status']; health: number } => {
      const status = reported ?? fallback;
      const health =
        status === 'granted' ? 100 : status === 'on_demand' ? 85 : status === 'pending' ? 0 : 0;
      return { status, health };
    };

    const onlineFallback: ManifestPermissionGroup['status'] = child.isOnline ? 'granted' : 'pending';
    const loc = resolveState(states?.location, onlineFallback);
    const usage = resolveState(states?.usageAccess, onlineFallback);
    const overlay = resolveState(states?.overlayLock, onlineFallback);
    const accessibility = resolveState(states?.accessibility, onlineFallback);
    const vpn = resolveState(states?.vpnFilter, onlineFallback);
    const notif = resolveState(states?.notifications, onlineFallback);
    const admin = resolveState(states?.deviceAdmin, onlineFallback);
    const batteryOpt = resolveState(states?.batteryOptimization, onlineFallback);
    const cam = resolveState(states?.camera, child.isOnline ? 'granted' : 'pending');
    const mic = resolveState(states?.microphone, 'pending');
    const screen = resolveState(states?.screenShare, 'on_demand');

    const reliabilityStatus: ManifestPermissionGroup['status'] =
      admin.status === 'granted' && batteryOpt.status === 'granted'
        ? 'granted'
        : admin.status === 'denied' || batteryOpt.status === 'denied'
          ? 'denied'
          : onlineFallback;
    const reliabilityHealth = Math.round((admin.health + batteryOpt.health) / 2);

    return [
      {
        id: 'location',
        categoryName: 'GPS & Safe Zone Geofencing',
        icon: 'MapPin',
        permissions: [
          'android.permission.ACCESS_FINE_LOCATION',
          'android.permission.ACCESS_COARSE_LOCATION',
          'android.permission.ACCESS_BACKGROUND_LOCATION',
        ],
        hardwareFeature: 'android.hardware.location.gps',
        status: loc.status,
        syncHealthPercent: loc.health,
        lastSyncTime: locationSyncLabel,
        description:
          'Transparent foreground & geofence boundary telemetry for Safe Zones with ongoing user notification.',
        isRuntime: true,
      },
      {
        id: 'usage',
        categoryName: 'App Usage & Screen Time Enforcement',
        icon: 'Clock',
        permissions: ['android.permission.PACKAGE_USAGE_STATS'],
        status: usage.status,
        syncHealthPercent: usage.health,
        lastSyncTime: syncLabel,
        description:
          'Reads per-app foreground duration via UsageStatsManager to enforce daily screen quotas.',
        isRuntime: true,
      },
      {
        id: 'overlay',
        categoryName: 'Bedtime & Limit Lock Overlay',
        icon: 'ShieldAlert',
        permissions: ['android.permission.SYSTEM_ALERT_WINDOW'],
        status: overlay.status,
        syncHealthPercent: overlay.health,
        lastSyncTime: syncLabel,
        description:
          'Displays DeviceLockedActivity when bedtime or app quotas trigger while keeping emergency dialing available.',
        isRuntime: true,
      },
      {
        id: 'accessibility',
        categoryName: 'Accessibility App Guardrail Service',
        icon: 'ShieldAlert',
        permissions: ['android.permission.BIND_ACCESSIBILITY_SERVICE'],
        status: accessibility.status,
        syncHealthPercent: accessibility.health,
        lastSyncTime: syncLabel,
        description:
          'Disclosed AccessibilityService monitoring window transitions to enforce bedtime locks (canRetrieveWindowContent=false).',
        isRuntime: true,
      },
      {
        id: 'webfilter',
        categoryName: 'Local Web Content Firewall (VpnService)',
        icon: 'Wifi',
        permissions: ['android.permission.BIND_VPN_SERVICE'],
        status: vpn.status,
        syncHealthPercent: vpn.health,
        lastSyncTime: syncLabel,
        description:
          'Enforces SafeSearch, category filters, and custom blocked domains on-device via local Android VpnService.',
        isRuntime: true,
      },
      {
        id: 'network',
        categoryName: 'Foreground Policy Sync & Boot Recovery',
        icon: 'Wifi',
        permissions: [
          'android.permission.INTERNET',
          'android.permission.ACCESS_NETWORK_STATE',
          'android.permission.FOREGROUND_SERVICE',
          'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
          'android.permission.FOREGROUND_SERVICE_LOCATION',
          'android.permission.RECEIVE_BOOT_COMPLETED',
        ],
        status: child.isInternetPaused ? 'denied' : onlineFallback,
        syncHealthPercent: child.isInternetPaused ? 0 : child.isOnline ? 100 : 0,
        lastSyncTime: syncLabel,
        description:
          'Maintains visible foreground sync loop and restores protection cleanly after device restarts.',
        isRuntime: false,
      },
      {
        id: 'notifications',
        categoryName: 'Persistent Disclosure & Alerts',
        icon: 'Bell',
        permissions: ['android.permission.POST_NOTIFICATIONS'],
        status: notif.status,
        syncHealthPercent: notif.health,
        lastSyncTime: syncLabel,
        description:
          'Displays the mandatory Google Play transparent monitoring notification, bedtime warnings, and parent alerts.',
        isRuntime: true,
      },
      {
        id: 'device_admin_reliability',
        categoryName: 'Device Admin & Background Reliability',
        icon: 'Lock',
        permissions: [
          'android.permission.BIND_DEVICE_ADMIN',
          'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
          'android.permission.WAKE_LOCK',
        ],
        status: reliabilityStatus,
        syncHealthPercent: reliabilityHealth,
        lastSyncTime: syncLabel,
        description:
          'Activates Device Administrator screen-lock enforcement, battery optimization exemption, OEM auto-start readiness, and power-saving check.',
        isRuntime: true,
      },
      {
        id: 'pairing_contacts',
        categoryName: 'Camera & QR Pairing Check-In',
        icon: 'Camera',
        permissions: ['android.permission.CAMERA'],
        hardwareFeature: 'android.hardware.camera',
        status: cam.status,
        syncHealthPercent: cam.health,
        lastSyncTime: syncLabel,
        description:
          'Disclosed camera access for QR pairing handshake and consented safety check-ins (visible OS camera indicator always active).',
        isRuntime: true,
      },
      {
        id: 'microphone',
        categoryName: 'Microphone (Disclosed Voice Check-In)',
        icon: 'Mic',
        permissions: ['android.permission.RECORD_AUDIO'],
        hardwareFeature: 'android.hardware.microphone',
        status: mic.status,
        syncHealthPercent: mic.health,
        lastSyncTime: mic.status === 'granted' ? syncLabel : 'Requires per-session consent',
        description:
          'Optional runtime microphone permission for disclosed parent-child safety check-ins. Android displays the system microphone indicator whenever active.',
        isRuntime: true,
      },
      {
        id: 'screen_capture',
        categoryName: 'Live Screen Mirroring (MediaProjection)',
        icon: 'Monitor',
        permissions: ['android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION'],
        status: screen.status,
        syncHealthPercent: screen.health,
        lastSyncTime: screen.status === 'granted' ? syncLabel : 'Per-session OS prompt required',
        description:
          'User-approved live screen mirroring via Android MediaProjectionManager / browser getDisplayMedia. Requires explicit system confirmation and visible casting badge each session.',
        isRuntime: true,
      },
      {
        id: 'remote_control',
        categoryName: 'Remote Control Policy Commands',
        icon: 'Lock',
        permissions: [
          'android.permission.SYSTEM_ALERT_WINDOW',
          'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
        ],
        status: overlay.status,
        syncHealthPercent: overlay.health,
        lastSyncTime: syncLabel,
        description:
          'Executes disclosed parent commands: lock/unlock screen, pause/resume internet, loud device alarm, on-screen notices, screen mirroring prompt, and GPS ping.',
        isRuntime: true,
      },
    ];
  }, [
    child.isOnline,
    child.isInternetPaused,
    child.lastSeen,
    child.location.updatedTime,
    child.permissionStates,
    lastProbeTime,
  ]);

  const rawManifestXml = COMPANION_MANIFEST_XML;

  const copyManifest = () => {
    navigator.clipboard.writeText(rawManifestXml);
    setCopiedManifest(true);
    setTimeout(() => setCopiedManifest(false), 2000);
  };

  // Real server round-trip probe via GET /api/children/:childId/status
  const handleRunDiagnosticProbe = async () => {
    setIsProbing(true);
    setProbeFeedback(null);
    const startedAt = performance.now();
    const now = new Date().toLocaleTimeString();

    try {
      const status = await api.childStatus(child.id);
      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
      setLastProbeTime(`Probed ${now}`);

      const batteryText =
        status.batteryLevel !== null ? `${status.batteryLevel}%` : 'No telemetry yet';
      const summary = status.paired
        ? status.isOnline
          ? `Live probe (${latencyMs}ms): ${status.deviceModel || child.deviceName} online · ${status.heartbeatCount} heartbeats · Policy v${status.policyAckedVersion ?? 0}/v${status.policyVersion} · Battery ${batteryText}.`
          : `Probe (${latencyMs}ms): Device paired but currently offline (${status.heartbeatCount} heartbeats recorded, last seen ${status.lastSeenAt ? new Date(status.lastSeenAt).toLocaleTimeString() : 'never'}).`
        : `Probe (${latencyMs}ms): Profile registered on server, awaiting Android companion pairing.`;

      setProbeFeedback({ ok: status.paired && status.isOnline, message: summary });

      const newEvent: PermissionAccessEvent = {
        id: `evt-${Date.now()}`,
        timestamp: `Today, ${now}`,
        subsystem: 'Live Telemetry Probe',
        permission: 'GET /api/children/:id/status',
        triggerApp: 'Parent Dashboard',
        actionTaken: status.isOnline ? 'Allowed by Policy' : 'Audited',
        details: summary,
      };
      setAuditLogs((prev) => [newEvent, ...prev]);
    } catch (error) {
      const message = describeApiError(error);
      setProbeFeedback({ ok: false, message: `Probe failed: ${message}` });

      const failedEvent: PermissionAccessEvent = {
        id: `evt-${Date.now()}`,
        timestamp: `Today, ${now}`,
        subsystem: 'Live Telemetry Probe',
        permission: 'GET /api/children/:id/status',
        triggerApp: 'Parent Dashboard',
        actionTaken: 'Blocked',
        details: `Server probe failed: ${message}`,
      };
      setAuditLogs((prev) => [failedEvent, ...prev]);
    } finally {
      setIsProbing(false);
    }
  };

  // Combined RFC 4180 CSV export (Device Snapshot + Sync History + Remote Commands + Alerts + Diagnostic Probes)
  const exportCombinedActivityCsv = () => {
    const { filename, headers, rows } = buildDeviceActivityAndSyncCsv({
      child,
      syncEvents: syncHistory,
      alerts,
      timeRequests,
      remoteCommands,
      diagnosticLogs: auditLogs,
    });
    downloadCsvFile(filename, headers, rows);
  };

  // Diagnostic probe log CSV export
  const exportProbeCsv = () => {
    const headers = [
      'Event ID',
      'Timestamp',
      'Subsystem',
      'Permission',
      'Triggering Application',
      'Action Taken',
      'Details',
    ];
    const rows = auditLogs.map((log) => [
      log.id,
      log.timestamp,
      log.subsystem,
      log.permission,
      log.triggerApp,
      log.actionTaken,
      log.details,
    ]);
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadCsvFile(
      `familyguard-${safeFilenamePart(child.name)}-diagnostic-probes-${dateStamp}.csv`,
      headers,
      rows
    );
  };

  const getSubsystemIcon = (iconName: string) => {
    switch (iconName) {
      case 'MapPin':
        return <MapPin className="w-5 h-5 text-emerald-400" />;
      case 'Wifi':
        return <Wifi className="w-5 h-5 text-teal-400" />;
      case 'Bell':
        return <Bell className="w-5 h-5 text-rose-400" />;
      case 'Camera':
        return <Camera className="w-5 h-5 text-purple-400" />;
      case 'Mic':
        return <Mic className="w-5 h-5 text-amber-400" />;
      case 'Monitor':
        return <Monitor className="w-5 h-5 text-sky-400" />;
      case 'Lock':
        return <Lock className="w-5 h-5 text-emerald-400" />;
      case 'Clock':
        return <Clock className="w-5 h-5 text-indigo-400" />;
      default:
        return <ShieldAlert className="w-5 h-5 text-teal-400" />;
    }
  };

  const overallHealth = Math.round(
    permissionGroups.reduce((acc, g) => acc + g.syncHealthPercent, 0) / permissionGroups.length
  );
  const allowedSubsystemsCount = permissionGroups.filter(
    (g) => g.status === 'granted' || g.status === 'on_demand'
  ).length;

  // Device Battery Metric & Low-Battery Alert State (only flag low battery when telemetry has reported > 0% or online)
  const hasBatteryTelemetry = child.isOnline || child.batteryLevel > 0 || child.isCharging;
  const clampedBattery = Math.max(0, Math.min(100, Math.round(child.batteryLevel)));
  const isCriticalBattery = hasBatteryTelemetry && !child.isCharging && clampedBattery <= 10;
  const isLowBattery = hasBatteryTelemetry && !child.isCharging && clampedBattery <= lowBatteryThreshold;

  const getBatteryMeta = () => {
    if (!hasBatteryTelemetry) {
      return {
        label: 'Awaiting Telemetry',
        icon: <BatteryMedium className="w-5 h-5 text-slate-400" />,
        textClass: 'text-slate-400',
        fillClass: 'fill-slate-600',
        badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
        cardBorderClass: 'border-slate-800',
      };
    }
    if (child.isCharging) {
      return {
        label: 'Charging',
        icon: <BatteryCharging className="w-5 h-5 text-emerald-400" />,
        textClass: 'text-emerald-400',
        fillClass: 'fill-emerald-400',
        badgeClass: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
        cardBorderClass: 'border-slate-800',
      };
    }
    if (isCriticalBattery) {
      return {
        label: 'Critical Battery',
        icon: <BatteryWarning className="w-5 h-5 text-rose-400 animate-pulse" />,
        textClass: 'text-rose-400',
        fillClass: 'fill-rose-500',
        badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
        cardBorderClass: 'border-rose-500/40',
      };
    }
    if (isLowBattery) {
      return {
        label: 'Low Battery Alert',
        icon: <BatteryLow className="w-5 h-5 text-amber-400 animate-pulse" />,
        textClass: 'text-amber-400',
        fillClass: 'fill-amber-400',
        badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
        cardBorderClass: 'border-amber-500/40',
      };
    }
    if (clampedBattery <= 50) {
      return {
        label: 'Normal Power',
        icon: <BatteryMedium className="w-5 h-5 text-teal-400" />,
        textClass: 'text-teal-400',
        fillClass: 'fill-teal-400',
        badgeClass: 'bg-teal-500/10 text-teal-300 border-teal-500/25',
        cardBorderClass: 'border-slate-800',
      };
    }
    return {
      label: 'Healthy Battery',
      icon: <BatteryFull className="w-5 h-5 text-emerald-400" />,
      textClass: 'text-emerald-400',
      fillClass: 'fill-emerald-400',
      badgeClass: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
      cardBorderClass: 'border-slate-800',
    };
  };

  const batteryMeta = getBatteryMeta();

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-bold text-white">
              Companion Device Permissions &amp; Sync Readiness
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold font-mono tabular-nums bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              {allowedSubsystemsCount} / {permissionGroups.length} Device-Level Allowed
            </span>
            {isLowBattery && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1.5 ${
                  isCriticalBattery
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                    isCriticalBattery ? 'bg-rose-400' : 'bg-amber-400'
                  }`}
                />
                <span>
                  {isCriticalBattery ? 'Critical' : 'Low'} Battery: {clampedBattery}%
                </span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            Live audit of Android manifest permissions configured for{' '}
            <strong className="text-slate-200">{child.name}</strong>&apos;s device ({child.deviceModel}).
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto">
          <button
            onClick={handleRunDiagnosticProbe}
            disabled={isProbing}
            className="min-h-[44px] px-4 py-2 bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-sm transition-all"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isProbing ? 'animate-spin' : ''}`} />
            <span>{isProbing ? 'Probing Server...' : 'Run Live Diagnostics Probe'}</span>
          </button>

          <button
            type="button"
            onClick={exportCombinedActivityCsv}
            className="min-h-[44px] px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs rounded-xl border border-slate-700 flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-teal-400 shrink-0" />
            <span>Export Activity &amp; Sync CSV</span>
          </button>
        </div>
      </div>

      {/* Low-Battery Visual Alert Banner */}
      {isLowBattery && (
        <div
          role="alert"
          className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isCriticalBattery
              ? 'bg-rose-500/10 border-rose-500/35 text-rose-200'
              : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 border ${
                isCriticalBattery
                  ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                  : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
              }`}
            >
              <AlertTriangle className="w-4 h-4 animate-pulse" />
            </div>
            <div className="space-y-0.5">
              <p className="text-xs sm:text-sm font-bold text-white">
                {isCriticalBattery
                  ? `Critical Battery Alert on ${child.deviceName} (${clampedBattery}%)`
                  : `Low Battery Alert on ${child.deviceName} (${clampedBattery}%)`}
              </p>
              <p className="text-xs opacity-90">
                Battery dropped at or below the {lowBatteryThreshold}% alert threshold. Android
                Battery Saver / Doze mode may delay GPS geofence updates and background syncs
                until the device is plugged in.
              </p>
            </div>
          </div>
          <span className="font-mono text-xs font-bold px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800 whitespace-nowrap self-start sm:self-center">
            Threshold ≤ {lowBatteryThreshold}%
          </span>
        </div>
      )}

      {probeFeedback && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
            probeFeedback.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}
        >
          {probeFeedback.ok ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
          )}
          <span>{probeFeedback.message}</span>
        </div>
      )}

      {/* Telemetry Overview Grid: Sync Readiness + Device Battery Level */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Sync Readiness Progress Bar */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between text-xs gap-2">
            <div className="flex items-center gap-2 font-bold text-white flex-wrap">
              <span>Overall Telemetry Sync Readiness</span>
              <span className="text-slate-400 font-normal">({overallHealth}% functional)</span>
            </div>
            <span className="font-mono tabular-nums font-bold text-teal-400 shrink-0">
              {overallHealth}%
            </span>
          </div>
          <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-gradient-to-r from-teal-500 via-emerald-400 to-indigo-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${overallHealth}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 flex-wrap gap-2">
            <span>Target Platform: Android 13+ (API 33/34)</span>
            <span>Security Model: Non-root Sandboxed Companion</span>
          </div>
        </div>

        {/* Device Battery Telemetry Card */}
        <div
          className={`lg:col-span-5 bg-slate-900 border ${batteryMeta.cardBorderClass} rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-3`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700/80 flex items-center justify-center flex-shrink-0">
                {batteryMeta.icon}
              </div>
              <div>
                <h3 className="text-xs font-bold text-white">Device Battery Level</h3>
                <span
                  className={`inline-flex items-center gap-1 mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${batteryMeta.badgeClass}`}
                >
                  {isLowBattery && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                        isCriticalBattery ? 'bg-rose-400' : 'bg-amber-400'
                      }`}
                    />
                  )}
                  <span>{batteryMeta.label}</span>
                </span>
              </div>
            </div>

            <div className="text-right">
              <span className={`font-mono tabular-nums text-lg font-extrabold ${batteryMeta.textClass}`}>
                {hasBatteryTelemetry ? `${clampedBattery}%` : '—'}
              </span>
              <div className="text-[10px] text-slate-400">
                {!hasBatteryTelemetry
                  ? 'Not paired'
                  : child.isCharging
                    ? 'AC / USB Power'
                    : 'On Battery'}
              </div>
            </div>
          </div>

          {/* Battery Level Bar with Low-Battery Threshold Marker */}
          <div className="space-y-1">
            <svg
              viewBox="0 0 100 10"
              className="w-full h-2.5 rounded-full overflow-visible"
              role="progressbar"
              aria-valuenow={hasBatteryTelemetry ? clampedBattery : 0}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Child device battery level ${hasBatteryTelemetry ? `${clampedBattery}%` : 'unknown'}`}
            >
              <rect x="0" y="1" width="100" height="8" rx="4" className="fill-slate-800" />
              {hasBatteryTelemetry && (
                <rect
                  x="0"
                  y="1"
                  width={Math.max(4, clampedBattery)}
                  height="8"
                  rx="4"
                  className={batteryMeta.fillClass}
                />
              )}
              <rect
                x={lowBatteryThreshold}
                y="0"
                width="1.2"
                height="10"
                rx="0.6"
                className="fill-amber-300"
              >
                <title>{`Low-battery alert threshold: ${lowBatteryThreshold}%`}</title>
              </rect>
            </svg>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5 gap-2 flex-wrap">
            <span>Last telemetry: {child.lastSeen}</span>
            <div className="flex items-center gap-1">
              <span className="text-slate-500">Alert ≤</span>
              {[15, 20, 30].map((threshold) => (
                <button
                  key={threshold}
                  onClick={() => setLowBatteryThreshold(threshold)}
                  className={`min-h-[32px] px-2 py-1 rounded font-mono text-[10px] transition-colors ${
                    lowBatteryThreshold === threshold
                      ? 'bg-slate-700 text-amber-300 font-bold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {threshold}%
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Remote Policy Push Sync History */}
      <SyncHistory
        child={child}
        events={syncHistory}
        onTriggerManualSync={onTriggerManualSync}
        onRetrySync={onRetrySync}
        onClearHistory={onClearSyncHistory}
      />

      {/* Subsystem Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {permissionGroups.map((group) => (
          <div
            key={group.id}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 hover:border-slate-700 transition-colors"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700/80 flex items-center justify-center flex-shrink-0">
                  {getSubsystemIcon(group.icon)}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white leading-snug">{group.categoryName}</h3>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        group.status === 'granted'
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                          : group.status === 'on_demand'
                            ? 'bg-teal-500/10 text-teal-300 border border-teal-500/20'
                            : group.status === 'pending'
                              ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                              : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                      }`}
                    >
                      {group.status === 'granted'
                        ? 'Allowed'
                        : group.status === 'on_demand'
                          ? 'Per-Session'
                          : group.status === 'pending'
                            ? 'Awaiting Device Sync'
                            : group.status === 'unsupported'
                              ? 'Not Supported'
                              : 'Needs Permission'}
                    </span>
                    <span className="text-[11px] text-slate-400 truncate">Sync: {group.lastSyncTime}</span>
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className="font-mono tabular-nums text-xs font-bold text-teal-400">
                  {group.syncHealthPercent}%
                </span>
                <div className="w-14 sm:w-16 bg-slate-800 h-1.5 rounded-full overflow-hidden mt-1">
                  <div
                    className="bg-teal-400 h-full rounded-full"
                    style={{ width: `${group.syncHealthPercent}%` }}
                  />
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">{group.description}</p>

            {/* Permission Strings List */}
            <div className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-800/80 space-y-1">
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                Declared Permissions in Manifest:
              </span>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {group.permissions.map((p) => (
                  <code
                    key={p}
                    className="text-[10px] font-mono bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded border border-slate-700 break-all"
                  >
                    {p.replace('android.permission.', '')}
                  </code>
                ))}
              </div>
              {group.hardwareFeature && (
                <div className="pt-1 text-[10px] text-slate-400 flex items-center gap-1 font-mono">
                  <span className="text-teal-400">Feature:</span>{' '}
                  {group.hardwareFeature.replace('android.hardware.', '')} (optional)
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Manifest XML Viewer */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 min-w-0 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Code2 className="w-5 h-5 text-teal-400 shrink-0" />
            <h3 className="text-sm font-bold text-white truncate">Active AndroidManifest.xml Specification</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={copyManifest}
              className="min-h-[40px] text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-xl border border-slate-700 flex items-center gap-1.5 transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedManifest ? 'Copied XML!' : 'Copy XML'}</span>
            </button>
            <button
              onClick={() => setShowFullXml(!showFullXml)}
              className="min-h-[40px] px-2.5 text-xs text-teal-400 hover:text-teal-300 flex items-center gap-1"
            >
              <span>{showFullXml ? 'Collapse' : 'Expand'}</span>
              {showFullXml ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-400">
          This manifest defines the complete permission footprint for the FamilyGuard companion Android client.
        </p>

        {showFullXml ? (
          <pre className="w-full max-w-full bg-slate-950 p-3.5 sm:p-4 rounded-xl text-[11px] font-mono text-emerald-300 overflow-x-auto border border-slate-800 max-h-96">
            {rawManifestXml}
          </pre>
        ) : (
          <button
            type="button"
            onClick={() => setShowFullXml(true)}
            className="w-full min-w-0 overflow-hidden text-left bg-slate-950 p-3 rounded-xl text-[11px] font-mono text-slate-400 border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          >
            <span className="truncate block min-w-0 w-full sm:w-auto">
              &lt;manifest ... {permissionGroups.length} Play-Safe Subsystems, VpnService &amp; ForegroundService &gt;
            </span>
            <span className="text-teal-400 text-xs shrink-0">Tap to inspect full XML</span>
          </button>
        )}
      </div>

      {/* Permission Access Chronological Audit Log */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 min-w-0 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold text-white">Chronological Diagnostic Probe Log</h3>
            <p className="text-xs text-slate-400">
              Verified record of live backend telemetry probes for this child profile.
            </p>
          </div>
          {auditLogs.length > 0 && (
            <button
              type="button"
              onClick={exportProbeCsv}
              className="min-h-[40px] self-start sm:self-auto text-xs text-teal-400 hover:text-teal-300 font-semibold flex items-center gap-1 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Download Probe CSV</span>
            </button>
          )}
        </div>

        {auditLogs.length === 0 ? (
          <div className="bg-slate-950/70 border border-dashed border-slate-800 rounded-xl p-6 text-center space-y-2">
            <p className="text-xs font-semibold text-slate-200">No diagnostic probes recorded yet</p>
            <p className="text-xs text-slate-400">
              Tap <strong>Run Live Diagnostics Probe</strong> above to verify real server telemetry and log an entry.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards (< md) */}
            <div className="md:hidden space-y-3">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-slate-400">{log.timestamp}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        log.actionTaken === 'Allowed by Policy'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                          : log.actionTaken === 'Blocked'
                            ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                            : 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                      }`}
                    >
                      {log.actionTaken}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-white">{log.subsystem}</div>
                  <code className="block font-mono text-[11px] text-teal-300 break-all">
                    {log.permission}
                  </code>
                  <p className="text-[11px] text-slate-400 leading-relaxed break-words">
                    {log.details}
                  </p>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[600px]">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 font-semibold">
                    <th className="pb-2.5 pr-3 font-medium">Timestamp</th>
                    <th className="pb-2.5 pr-3 font-medium">Subsystem</th>
                    <th className="pb-2.5 pr-3 font-medium">Endpoint</th>
                    <th className="pb-2.5 pr-3 font-medium">Status</th>
                    <th className="pb-2.5 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {log.timestamp}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-white whitespace-nowrap">
                        {log.subsystem}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-teal-300 whitespace-nowrap">
                        {log.permission}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            log.actionTaken === 'Allowed by Policy'
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                              : log.actionTaken === 'Blocked'
                                ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                : 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                          }`}
                        >
                          {log.actionTaken}
                        </span>
                      </td>
                      <td className="py-2.5 text-slate-400 text-[11px]">{log.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
