import type { ChildStatusResponse, ServerChildView } from '../../shared/api';
import type { StoredChild } from '../types';

export function toServerChildView(child: StoredChild, isOnline: boolean): ServerChildView {
  return {
    childId: child.childId,
    ownerId: child.ownerId ?? null,
    name: child.name,
    paired: Boolean(child.tokenId),
    isOnline,
    lastSeenAt: child.lastSeenAt,
    pairedAt: child.pairedAt,
    pairingCode: child.pairing?.code ?? null,
    pairingCodeExpiresAt: child.pairing?.expiresAt ?? null,
    deviceName: child.deviceName,
    deviceModel: child.deviceModel,
    osVersion: child.osVersion,
    batteryLevel: child.telemetry.batteryLevel,
    isCharging: child.telemetry.isCharging,
    screenTimeMinutes: child.telemetry.screenTimeMinutes,
    foregroundPackage: child.telemetry.foregroundPackage,
    location: child.telemetry.location,
    policyVersion: child.policy.version,
    policyAckedVersion: child.telemetry.policyAckedVersion,
    heartbeatCount: child.telemetry.heartbeatCount,
  };
}

export function toChildStatus(child: StoredChild, isOnline: boolean): ChildStatusResponse {
  return {
    childId: child.childId,
    paired: Boolean(child.tokenId),
    isOnline,
    lastSeenAt: child.lastSeenAt,
    batteryLevel: child.telemetry.batteryLevel,
    screenTimeMinutes: child.telemetry.screenTimeMinutes,
    foregroundPackage: child.telemetry.foregroundPackage,
    policyVersion: child.policy.version,
    policyAckedVersion: child.telemetry.policyAckedVersion,
    heartbeatCount: child.telemetry.heartbeatCount,
    deviceModel: child.deviceModel,
  };
}
