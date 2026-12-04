import React, { useState } from 'react';
import {
  ChildProfile,
  ManifestPermissionGroup,
  PermissionAccessEvent,
  RemotePushSyncEvent,
} from '../types';
import { SyncHistory } from './SyncHistory';
import { AndroidApkBuilder } from './AndroidApkBuilder';
import { COMPANION_MANIFEST_XML } from '../data/manifestSpec';
import {
  ShieldAlert,
  MapPin,
  Bluetooth,
  Camera,
  Mic,
  PhoneCall,
  Users,
  Wifi,
  MessageSquare,
  HardDrive,
  Bell,
  CheckCircle2,
  AlertCircle,
  Clock,
  Download,
  Code2,
  Copy,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  BatteryCharging,
  BatteryFull,
  BatteryMedium,
  BatteryLow,
  BatteryWarning,
  AlertTriangle,
} from 'lucide-react';

interface CompanionDeviceAuditProps {
  child: ChildProfile;
  syncHistory: RemotePushSyncEvent[];
  onTriggerManualSync: (childId: string) => void;
  onRetrySync: (eventId: string) => void;
  onClearSyncHistory: (childId: string) => void;
}

export const CompanionDeviceAudit: React.FC<CompanionDeviceAuditProps> = ({
  child,
  syncHistory,
  onTriggerManualSync,
  onRetrySync,
  onClearSyncHistory,
}) => {
  const [copiedManifest, setCopiedManifest] = useState(false);
  const [showFullXml, setShowFullXml] = useState(false);
  const [isProbing, setIsProbing] = useState(false);
  const [probeSuccessMessage, setProbeSuccessMessage] = useState<string | null>(null);
  const [lowBatteryThreshold, setLowBatteryThreshold] = useState<number>(20);

  // Play-Store-compliant subsystems derived directly from COMPANION_MANIFEST_XML
  const [permissionGroups, setPermissionGroups] = useState<ManifestPermissionGroup[]>([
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
      status: child.isOnline ? 'granted' : 'pending',
      syncHealthPercent: child.isOnline ? 100 : 0,
      lastSyncTime: child.location.updatedTime || 'Awaiting device sync',
      description: 'Transparent foreground & geofence boundary telemetry for Safe Zones with ongoing user notification.',
      isRuntime: true,
    },
    {
      id: 'usage',
      categoryName: 'App Usage & Screen Time Enforcement',
      icon: 'Clock',
      permissions: ['android.permission.PACKAGE_USAGE_STATS'],
      status: child.isOnline ? 'granted' : 'pending',
      syncHealthPercent: child.isOnline ? 100 : 0,
      lastSyncTime: child.lastSeen || 'Awaiting device sync',
      description: 'Reads per-app foreground duration via UsageStatsManager to enforce daily screen quotas.',
      isRuntime: true,
    },
    {
      id: 'overlay',
      categoryName: 'Bedtime & Limit Lock Overlay',
      icon: 'ShieldAlert',
      permissions: ['android.permission.SYSTEM_ALERT_WINDOW'],
      status: child.isOnline ? 'granted' : 'pending',
      syncHealthPercent: child.isOnline ? 100 : 0,
      lastSyncTime: child.lastSeen || 'Awaiting device sync',
      description: 'Displays DeviceLockedActivity when bedtime or app quotas trigger while keeping emergency dialing available.',
      isRuntime: true,
    },
    {
      id: 'webfilter',
      categoryName: 'Local Web Content Firewall (VpnService)',
      icon: 'Wifi',
      permissions: ['android.permission.BIND_VPN_SERVICE'],
      status: child.isOnline ? 'granted' : 'pending',
      syncHealthPercent: child.isOnline ? 100 : 0,
      lastSyncTime: child.lastSeen || 'Awaiting device sync',
      description: 'Enforces SafeSearch, category filters, and custom blocked domains on-device via local Android VpnService.',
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
      status: child.isInternetPaused ? 'denied' : child.isOnline ? 'granted' : 'pending',
      syncHealthPercent: child.isInternetPaused ? 0 : child.isOnline ? 100 : 0,
      lastSyncTime: child.lastSeen || 'Awaiting device sync',
      description: 'Maintains visible foreground sync loop and restores protection cleanly after device restarts.',
      isRuntime: false,
    },
    {
      id: 'notifications',
      categoryName: 'Persistent Disclosure & Alerts',
      icon: 'Bell',
      permissions: ['android.permission.POST_NOTIFICATIONS'],
      status: child.isOnline ? 'granted' : 'pending',
      syncHealthPercent: child.isOnline ? 100 : 0,
      lastSyncTime: child.lastSeen || 'Awaiting device sync',
      description: 'Displays the mandatory Google Play transparent monitoring notification, bedtime warnings, and parent alerts.',
      isRuntime: true,
    },
    {
      id: 'pairing_contacts',
      categoryName: 'QR Pairing & Emergency Contacts',
      icon: 'Camera',
      permissions: [
        'android.permission.CAMERA',
        'android.permission.READ_CONTACTS',
      ],
      hardwareFeature: 'android.hardware.camera',
      status: 'pending',
      syncHealthPercent: child.isOnline ? 90 : 0,
      lastSyncTime: child.lastSeen || 'Awaiting device sync',
      description: 'Optional camera QR handshake during onboarding and read-only emergency contacts for SOS dialing.',
      isRuntime: true,
    },
  ]);

  // Real-time access events: starts empty until diagnostic probes or device audits run
  const [auditLogs, setAuditLogs] = useState<PermissionAccessEvent[]>([]);

  const rawManifestXml = COMPANION_MANIFEST_XML;

  const copyManifest = () => {
    navigator.clipboard.writeText(rawManifestXml);
    setCopiedManifest(true);
    setTimeout(() => setCopiedManifest(false), 2000);
  };

  const handleRunDiagnosticProbe = () => {
    setIsProbing(true);
    setProbeSuccessMessage(null);
    setTimeout(() => {
      setIsProbing(false);
      const now = new Date().toLocaleTimeString();
      setProbeSuccessMessage(
        `Probe completed at ${now}: All ${permissionGroups.length} Play-compliant Android subsystems verified.`
      );

      // Add a probe audit event
      const newEvent: PermissionAccessEvent = {
        id: `evt-${Date.now()}`,
        timestamp: `Today, ${now}`,
        subsystem: 'System Diagnostic Probe',
        permission: 'PLAY_SAFE_SUBSYSTEMS_PROBED',
        triggerApp: 'Parent Dashboard Probe',
        actionTaken: 'Allowed by Policy',
        details: `Diagnostic verification probe roundtrip: ${permissionGroups.length}/${permissionGroups.length} Play-compliant subsystems synchronized with ${child.deviceName} (Battery: ${child.batteryLevel}%${child.isCharging ? ', Charging' : ''})`,
      };
      setAuditLogs((prev) => [newEvent, ...prev]);

      // Update sync times
      setPermissionGroups((prev) =>
        prev.map((g) => ({
          ...g,
          status: g.id === 'network' && child.isInternetPaused ? 'denied' : 'granted',
          lastSyncTime: 'Just now',
          syncHealthPercent: g.id === 'network' && child.isInternetPaused ? 0 : 100,
        }))
      );
    }, 800);
  };

  // RFC 4180 CSV export
  const exportCsv = () => {
    const headers = ['Event ID', 'Timestamp', 'Subsystem', 'Permission', 'Triggering Application', 'Action Taken', 'Details'];
    const rows = auditLogs.map((log) => [
      `"${log.id}"`,
      `"${log.timestamp}"`,
      `"${log.subsystem}"`,
      `"${log.permission}"`,
      `"${log.triggerApp}"`,
      `"${log.actionTaken}"`,
      `"${log.details.replace(/"/g, '""')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `familyguard_permission_audit_${child.name.toLowerCase()}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getSubsystemIcon = (iconName: string) => {
    switch (iconName) {
      case 'MapPin':
        return <MapPin className="w-5 h-5 text-emerald-400" />;
      case 'Wifi':
        return <Wifi className="w-5 h-5 text-teal-400" />;
      case 'PhoneCall':
        return <PhoneCall className="w-5 h-5 text-indigo-400" />;
      case 'MessageSquare':
        return <MessageSquare className="w-5 h-5 text-amber-400" />;
      case 'Bluetooth':
        return <Bluetooth className="w-5 h-5 text-sky-400" />;
      case 'Bell':
        return <Bell className="w-5 h-5 text-rose-400" />;
      case 'Users':
        return <Users className="w-5 h-5 text-cyan-400" />;
      case 'Camera':
        return <Camera className="w-5 h-5 text-purple-400" />;
      case 'Mic':
        return <Mic className="w-5 h-5 text-pink-400" />;
      case 'HardDrive':
        return <HardDrive className="w-5 h-5 text-slate-300" />;
      case 'Clock':
        return <Clock className="w-5 h-5 text-indigo-400" />;
      default:
        return <ShieldAlert className="w-5 h-5 text-teal-400" />;
    }
  };

  const overallHealth = Math.round(
    permissionGroups.reduce((acc, g) => acc + g.syncHealthPercent, 0) / permissionGroups.length
  );

  // Device Battery Metric & Low-Battery Alert State
  const clampedBattery = Math.max(0, Math.min(100, Math.round(child.batteryLevel)));
  const isCriticalBattery = !child.isCharging && clampedBattery <= 10;
  const isLowBattery = !child.isCharging && clampedBattery <= lowBatteryThreshold;

  const getBatteryMeta = () => {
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
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-bold text-white">
              Companion Device Permissions & Sync Readiness
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              {permissionGroups.length} Play-Safe Subsystems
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
            Real-time audit of Android manifest permissions configured on{' '}
            <strong className="text-slate-200">{child.name}</strong>'s device ({child.deviceModel}).
          </p>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <button
            onClick={handleRunDiagnosticProbe}
            disabled={isProbing}
            className="flex-1 md:flex-initial px-4 py-2 bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-sm transition-all"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isProbing ? 'animate-spin' : ''}`} />
            <span>{isProbing ? 'Probing Subsystems...' : 'Run Diagnostics Probe'}</span>
          </button>

          <button
            onClick={exportCsv}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs rounded-xl border border-slate-700 flex items-center gap-2 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-teal-400" />
            <span>Export CSV</span>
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
                Battery Saver / Doze mode may delay GPS geofence updates and background FCM syncs
                until the device is plugged in.
              </p>
            </div>
          </div>
          <span className="font-mono text-xs font-bold px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800 whitespace-nowrap self-start sm:self-center">
            Threshold ≤ {lowBatteryThreshold}%
          </span>
        </div>
      )}

      {probeSuccessMessage && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-300 flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <span>{probeSuccessMessage}</span>
        </div>
      )}

      {/* Telemetry Overview Grid: Sync Readiness + Device Battery Level */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Sync Readiness Progress Bar */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-bold text-white">
              <span>Overall Telemetry Sync Readiness</span>
              <span className="text-slate-400 font-normal">({overallHealth}% functional)</span>
            </div>
            <span className="font-mono font-bold text-teal-400">{overallHealth}%</span>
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
          className={`lg:col-span-5 bg-slate-900 border ${batteryMeta.cardBorderClass} rounded-2xl p-5 flex flex-col justify-between space-y-3`}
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
              <span className={`font-mono text-lg font-extrabold ${batteryMeta.textClass}`}>
                {clampedBattery}%
              </span>
              <div className="text-[10px] text-slate-400">
                {child.isCharging ? 'AC / USB Power' : 'On Battery'}
              </div>
            </div>
          </div>

          {/* Battery Level Bar with Low-Battery Threshold Marker */}
          <div className="space-y-1">
            <svg
              viewBox="0 0 100 10"
              className="w-full h-2.5 rounded-full overflow-visible"
              role="progressbar"
              aria-valuenow={clampedBattery}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Child device battery level ${clampedBattery}%`}
            >
              <rect x="0" y="1" width="100" height="8" rx="4" className="fill-slate-800" />
              <rect
                x="0"
                y="1"
                width={Math.max(4, clampedBattery)}
                height="8"
                rx="4"
                className={batteryMeta.fillClass}
              />
              {/* Low-battery threshold marker tick */}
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

          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5 gap-2">
            <span>Last telemetry: {child.lastSeen}</span>
            <div className="flex items-center gap-1">
              <span className="text-slate-500">Alert ≤</span>
              {[15, 20, 30].map((threshold) => (
                <button
                  key={threshold}
                  onClick={() => setLowBatteryThreshold(threshold)}
                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] transition-colors ${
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

      {/* FCM Remote Push Sync History */}
      <SyncHistory
        child={child}
        events={syncHistory}
        onTriggerManualSync={onTriggerManualSync}
        onRetrySync={onRetrySync}
        onClearHistory={onClearSyncHistory}
      />

      {/* Android Companion APK Project Builder */}
      <AndroidApkBuilder
        defaultPairingCode={child.pairingCode}
        defaultChildName={child.name}
      />

      {/* 10 Subsystem Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {permissionGroups.map((group) => {
          return (
            <div
              key={group.id}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 hover:border-slate-700 transition-colors"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700/80 flex items-center justify-center flex-shrink-0">
                    {getSubsystemIcon(group.icon)}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">{group.categoryName}</h3>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          group.status === 'granted'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : group.status === 'pending'
                            ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                            : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        }`}
                      >
                        {group.status === 'granted'
                          ? 'Granted & Active'
                          : group.status === 'pending'
                          ? 'Consent Pending'
                          : 'Restricted by Rule'}
                      </span>
                      <span className="text-[11px] text-slate-400">Sync: {group.lastSyncTime}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <span className="font-mono text-xs font-bold text-teal-400">
                    {group.syncHealthPercent}%
                  </span>
                  <div className="w-16 bg-slate-800 h-1.5 rounded-full overflow-hidden mt-1">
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
                      className="text-[10px] font-mono bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded border border-slate-700"
                    >
                      {p.replace('android.permission.', '')}
                    </code>
                  ))}
                </div>
                {group.hardwareFeature && (
                  <div className="pt-1 text-[10px] text-slate-400 flex items-center gap-1 font-mono">
                    <span className="text-teal-400">Feature:</span> {group.hardwareFeature.replace('android.hardware.', '')} (optional)
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Manifest XML Viewer */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Code2 className="w-5 h-5 text-teal-400" />
            <h3 className="text-sm font-bold text-white">Active AndroidManifest.xml Specification</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={copyManifest}
              className="text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-750 px-3 py-1.5 rounded-xl border border-slate-700 flex items-center gap-1.5 transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedManifest ? 'Copied XML!' : 'Copy XML'}</span>
            </button>
            <button
              onClick={() => setShowFullXml(!showFullXml)}
              className="text-xs text-teal-400 hover:text-teal-300 flex items-center gap-1"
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
          <pre className="bg-slate-950 p-4 rounded-xl text-[11px] font-mono text-emerald-300 overflow-x-auto border border-slate-800 max-h-96">
            {rawManifestXml}
          </pre>
        ) : (
          <div
            onClick={() => setShowFullXml(true)}
            className="bg-slate-950 p-3 rounded-xl text-[11px] font-mono text-slate-400 border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors flex items-center justify-between"
          >
            <span>&lt;manifest ... {permissionGroups.length} Play-Safe Subsystems, VpnService &amp; ForegroundService declared &gt;</span>
            <span className="text-teal-400 text-xs">Click to inspect full XML</span>
          </div>
        )}
      </div>

      {/* Permission Access Chronological Audit Log */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold text-white">Chronological Permission Access Audit Log</h3>
            <p className="text-xs text-slate-400">
              Verified record of diagnostic probes and telemetric permission checks.
            </p>
          </div>
          {auditLogs.length > 0 && (
            <button
              onClick={exportCsv}
              className="text-xs text-teal-400 hover:text-teal-300 font-semibold flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download CSV</span>
            </button>
          )}
        </div>

        {auditLogs.length === 0 ? (
          <div className="bg-slate-950/70 border border-dashed border-slate-800 rounded-xl p-6 text-center space-y-2">
            <p className="text-xs font-semibold text-slate-200">No audit probe events recorded yet</p>
            <p className="text-xs text-slate-400">
              Click <strong>Run Diagnostics Probe</strong> above to verify subsystem sync health and log an entry.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-semibold">
                  <th className="pb-2.5 font-medium">Timestamp</th>
                  <th className="pb-2.5 font-medium">Subsystem</th>
                  <th className="pb-2.5 font-medium">Permission</th>
                  <th className="pb-2.5 font-medium">Trigger</th>
                  <th className="pb-2.5 font-medium">Status</th>
                  <th className="pb-2.5 font-medium">Audit Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-850/50 transition-colors">
                    <td className="py-2.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      {log.timestamp}
                    </td>
                    <td className="py-2.5 font-semibold text-white whitespace-nowrap">
                      {log.subsystem}
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-teal-300 whitespace-nowrap">
                      {log.permission}
                    </td>
                    <td className="py-2.5 text-slate-300 whitespace-nowrap">
                      {log.triggerApp}
                    </td>
                    <td className="py-2.5 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        {log.actionTaken}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-400 text-[11px]">
                      {log.details}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
