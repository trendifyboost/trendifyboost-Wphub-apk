import type { PolicyAppLimit, PolicySchedule, PolicyWebFilters, RemoteCommandDto } from '../shared/api';

export interface StoredPolicy {
  version: number;
  updatedAt: string;
  timezone: string;
  dailyAllowanceMinutes: number;
  internetPaused: boolean;
  bedtimeActive: boolean;
  schedule: PolicySchedule | null;
  appLimits: PolicyAppLimit[];
  webFilters: PolicyWebFilters | null;
}

export interface StoredLocation {
  lat: number;
  lng: number;
  accuracyMeters: number;
  address: string | null;
  at: string;
}

export interface StoredTelemetry {
  batteryLevel: number | null;
  isCharging: boolean | null;
  screenTimeMinutes: number | null;
  foregroundPackage: string | null;
  perAppUsage: { packageName: string; minutes: number }[];
  location: StoredLocation | null;
  heartbeatCount: number;
  policyAckedVersion: number | null;
  updatedAt: string | null;
}

export interface StoredPairing {
  code: string;
  expiresAt: string;
}

export interface StoredParentAccount {
  id: string;
  username: string;
  displayName: string;
  passwordHash: string;
  createdAt: string;
}

export interface StoredChild {
  childId: string;
  ownerId?: string | null;
  name: string;
  createdAt: string;
  deviceName: string | null;
  deviceModel: string | null;
  osVersion: string | null;
  timezone: string;
  dailyLimitMinutes: number;
  pairing: StoredPairing | null;
  tokenId: string | null;
  deviceUid: string | null;
  pairedAt: string | null;
  lastSeenAt: string | null;
  policy: StoredPolicy;
  telemetry: StoredTelemetry;
  commands?: RemoteCommandDto[];
}

export interface DbState {
  schemaVersion: 1;
  children: Record<string, StoredChild>;
  parents?: Record<string, StoredParentAccount>;
  revokedParentTokens?: string[];
}

export function emptyState(): DbState {
  return { schemaVersion: 1, children: {}, parents: {}, revokedParentTokens: [] };
}

export function emptyTelemetry(): StoredTelemetry {
  return {
    batteryLevel: null,
    isCharging: null,
    screenTimeMinutes: null,
    foregroundPackage: null,
    perAppUsage: [],
    location: null,
    heartbeatCount: 0,
    policyAckedVersion: null,
    updatedAt: null,
  };
}
