import type { ServerChildView } from '../../shared/api';
import type { ChildProfile, LocationData } from '../types';

export function formatLastSeen(iso: string): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return 'Unknown';
  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Applies server telemetry onto local profiles. Never touches policy fields
 * (name, limits, pause/bedtime flags, SOS) — those are owned by the dashboard.
 * Returns the same array reference when nothing changed so React skips renders.
 */
export function mergeTelemetry(
  children: ChildProfile[],
  serverChildren: Record<string, ServerChildView>
): ChildProfile[] {
  let changed = false;

  const next = children.map((child) => {
    const remote = serverChildren[child.id];
    if (!remote) return child;

    const patch: Partial<ChildProfile> = {};

    if (child.isOnline !== remote.isOnline) patch.isOnline = remote.isOnline;
    if ((child.wsConnected ?? false) !== Boolean(remote.wsConnected)) {
      patch.wsConnected = Boolean(remote.wsConnected);
    }
    if ((child.heartbeatCount ?? 0) !== remote.heartbeatCount) {
      patch.heartbeatCount = remote.heartbeatCount;
    }
    if (!remote.isOnline && child.currentStatus !== 'offline') patch.currentStatus = 'offline';
    if (remote.isOnline && child.currentStatus === 'offline') patch.currentStatus = 'at_home';

    if (remote.lastSeenAt) {
      const label = formatLastSeen(remote.lastSeenAt);
      if (child.lastSeen !== label) patch.lastSeen = label;
    }
    if (remote.batteryLevel !== null && child.batteryLevel !== remote.batteryLevel) {
      patch.batteryLevel = remote.batteryLevel;
    }
    if (remote.isCharging !== null && child.isCharging !== remote.isCharging) {
      patch.isCharging = remote.isCharging;
    }
    if (
      remote.screenTimeMinutes !== null &&
      child.screenTimeTodayMinutes !== remote.screenTimeMinutes
    ) {
      patch.screenTimeTodayMinutes = remote.screenTimeMinutes;
    }
    if (remote.deviceModel && child.deviceModel !== remote.deviceModel) {
      patch.deviceModel = remote.deviceModel;
    }
    if (remote.osVersion && child.osVersion !== remote.osVersion) {
      patch.osVersion = remote.osVersion;
    }
    if (remote.foregroundPackage !== (child.foregroundPackage ?? null)) {
      patch.foregroundPackage = remote.foregroundPackage;
    }
    if ((remote.foregroundAppName ?? null) !== (child.foregroundAppName ?? null)) {
      patch.foregroundAppName = remote.foregroundAppName ?? null;
    }
    if (
      remote.perAppUsage &&
      JSON.stringify(remote.perAppUsage) !== JSON.stringify(child.perAppUsage ?? [])
    ) {
      patch.perAppUsage = remote.perAppUsage;
    }
    if (
      remote.visitedDomains &&
      JSON.stringify(remote.visitedDomains) !== JSON.stringify(child.visitedDomains ?? [])
    ) {
      patch.visitedDomains = remote.visitedDomains;
    }
    if (
      remote.networkInfo !== undefined &&
      JSON.stringify(remote.networkInfo ?? null) !== JSON.stringify(child.networkInfo ?? null)
    ) {
      patch.networkInfo = remote.networkInfo ?? null;
    }
    if (remote.location) {
      const location: LocationData = {
        lat: remote.location.lat,
        lng: remote.location.lng,
        accuracyMeters: remote.location.accuracyMeters,
        address: remote.location.address ?? child.location.address,
        updatedTime: formatLastSeen(remote.location.at),
      };
      if (JSON.stringify(location) !== JSON.stringify(child.location)) patch.location = location;
    }

    if (
      remote.permissionStates &&
      JSON.stringify(remote.permissionStates) !== JSON.stringify(child.permissionStates ?? null)
    ) {
      patch.permissionStates = remote.permissionStates;
    }

    if (remote.paired && (child.pairingCode || child.pairingCodeExpiresAt)) {
      patch.pairingCode = '';
      patch.pairingCodeExpiresAt = undefined;
      patch.pairingStatus = 'registered';
      patch.pairingWarning = undefined;
    }

    if (Object.keys(patch).length === 0) return child;
    changed = true;
    return { ...child, ...patch };
  });

  return changed ? next : children;
}
