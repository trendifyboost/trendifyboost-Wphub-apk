// DTOs shared by the Express pairing server and the React dashboard.
// This file must stay dependency-free (no node:* imports) so it can be
// type-imported by the browser bundle.

export type AppStatus = 'allowed' | 'limited' | 'blocked' | 'always_allowed';

export interface PolicyAppLimit {
  packageName: string;
  name: string;
  status: AppStatus;
  dailyLimitMinutes: number;
}

export interface PolicySchedule {
  weekdayLimitMinutes: number;
  weekendLimitMinutes: number;
  bedtimeEnabled: boolean;
  bedtimeStart: string;
  bedtimeEnd: string;
  bedtimeDays: number[];
  schoolHoursEnabled: boolean;
  schoolHoursStart: string;
  schoolHoursEnd: string;
  schoolDays: number[];
}

export interface PolicyWebFilters {
  safeSearch: boolean;
  youtubeRestricted: boolean;
  blockAdult: boolean;
  blockGambling: boolean;
  blockViolence: boolean;
  blockSocial: boolean;
  blockGaming: boolean;
  blockUnknown: boolean;
  customBlockedUrls: string[];
  customAllowedUrls: string[];
}

export interface PolicyDto {
  childId: string;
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

export interface RegisterChildRequest {
  childId: string;
  name: string;
  ownerId?: string;
  deviceName?: string;
  deviceModel?: string;
  osVersion?: string;
  dailyLimitMinutes?: number;
  timezone?: string;
}

export interface ParentAccountDto {
  id: string;
  username: string;
  displayName: string;
  email?: string;
  provider: 'google' | 'password';
  createdAt: string;
}

export interface RegisterParentRequest {
  username: string;
  password: string;
  displayName?: string;
}

export interface LoginParentRequest {
  username: string;
  password: string;
}

export interface ParentAuthResponse {
  token: string;
  expiresAt: string;
  parent: ParentAccountDto;
}

export interface PairingInfo {
  childId: string;
  pairingCode: string;
  expiresAt: string;
  ttlSeconds: number;
}

export interface RegisterChildResponse extends PairingInfo {
  paired: boolean;
}

export interface PushPolicyRequest {
  dailyLimitMinutes: number;
  isInternetPaused: boolean;
  isBedtimeActive: boolean;
  timezone?: string;
  schedule: PolicySchedule | null;
  appLimits: PolicyAppLimit[];
  webFilters: PolicyWebFilters | null;
}

export interface PushPolicyResponse {
  childId: string;
  policyVersion: number;
  updatedAt: string;
}

export interface PairRequest {
  pairingCode: string;
  deviceUid: string;
  deviceModel?: string;
  osVersion?: string;
  appVersion?: string;
  dryRun?: boolean;
}

export interface PairResponse {
  status: 'paired' | 'valid';
  childId: string;
  childName: string;
  deviceName: string;
  consumed: boolean;
  syncIntervalSeconds: number;
  deviceToken?: string;
  tokenExpiresAt?: string;
  policy?: PolicyDto;
}

export interface HeartbeatLocation {
  lat: number;
  lng: number;
  accuracyMeters: number;
  address?: string;
}

export interface ServerLocation {
  lat: number;
  lng: number;
  accuracyMeters: number;
  address: string | null;
  at: string;
}

export interface HeartbeatRequest {
  batteryLevel: number;
  isCharging: boolean;
  screenTimeMinutes: number;
  perAppUsage?: { packageName: string; minutes: number }[];
  foregroundPackage?: string;
  location?: HeartbeatLocation;
  policyVersionApplied?: number;
}

export interface HeartbeatResponse {
  ok: true;
  serverTime: string;
  policyVersion: number;
  policyStale: boolean;
  pendingCommandCount: number;
}

export type RemoteCommandAction =
  | 'lock_screen'
  | 'unlock_screen'
  | 'pause_internet'
  | 'resume_internet'
  | 'ring_alarm'
  | 'ping_location'
  | 'send_message'
  | 'grant_bonus_time'
  | 'force_sync';

export type RemoteCommandStatus =
  | 'queued'
  | 'delivered'
  | 'executed'
  | 'failed'
  | 'cancelled';

export interface RemoteCommandPayload {
  message?: string;
  durationSeconds?: number;
  bonusMinutes?: number;
}

export interface RemoteCommandDto {
  id: string;
  childId: string;
  action: RemoteCommandAction;
  payload: RemoteCommandPayload;
  status: RemoteCommandStatus;
  createdAt: string;
  deliveredAt: string | null;
  acknowledgedAt: string | null;
  resultMessage: string | null;
}

export interface DispatchCommandRequest {
  action: RemoteCommandAction;
  payload?: RemoteCommandPayload;
}

export interface AckCommandRequest {
  status: 'executed' | 'failed';
  resultMessage?: string;
}

export interface ServerChildView {
  childId: string;
  ownerId?: string | null;
  name: string;
  paired: boolean;
  isOnline: boolean;
  lastSeenAt: string | null;
  pairedAt: string | null;
  pairingCode?: string | null;
  pairingCodeExpiresAt?: string | null;
  deviceName: string | null;
  deviceModel: string | null;
  osVersion: string | null;
  batteryLevel: number | null;
  isCharging: boolean | null;
  screenTimeMinutes: number | null;
  foregroundPackage: string | null;
  location: ServerLocation | null;
  policyVersion: number;
  policyAckedVersion: number | null;
  heartbeatCount: number;
}

export interface ChildStatusResponse {
  childId: string;
  paired: boolean;
  isOnline: boolean;
  lastSeenAt: string | null;
  batteryLevel: number | null;
  screenTimeMinutes: number | null;
  foregroundPackage: string | null;
  policyVersion: number;
  policyAckedVersion: number | null;
  heartbeatCount: number;
  deviceModel: string | null;
}

export interface HealthResponse {
  ok: true;
  uptimeSeconds: number;
  devicesOnline: number;
  version: string;
}

export type ApiErrorCode =
  | 'invalid_payload'
  | 'invalid_token'
  | 'invalid_credentials'
  | 'username_taken'
  | 'token_expired'
  | 'token_revoked'
  | 'unknown_child'
  | 'unknown_code'
  | 'already_paired'
  | 'code_expired'
  | 'rate_limited'
  | 'origin_forbidden'
  | 'not_found'
  | 'storage_error'
  | 'internal_error';

export interface ApiErrorBody {
  error: { code: ApiErrorCode; message: string };
}

export type WsEvent =
  | { type: 'snapshot'; serverTime: string; children: ServerChildView[] }
  | {
      type: 'device.paired';
      childId: string;
      deviceName: string;
      deviceModel: string | null;
      osVersion: string | null;
      pairedAt: string;
    }
  | {
      type: 'device.heartbeat';
      childId: string;
      receivedAt: string;
      batteryLevel: number;
      isCharging: boolean;
      screenTimeMinutes: number;
      foregroundPackage: string | null;
      location: ServerLocation | null;
    }
  | {
      type: 'device.sos';
      childId: string;
      triggeredAt: string;
      message: string;
      location: ServerLocation | null;
    }
  | { type: 'device.offline'; childId: string; lastSeenAt: string | null }
  | { type: 'device.unpaired'; childId: string }
  | { type: 'policy.updated'; childId: string; policyVersion: number; updatedAt: string }
  | { type: 'command.queued'; childId: string; command: RemoteCommandDto }
  | { type: 'command.updated'; childId: string; command: RemoteCommandDto }
  | { type: 'pong' }
  | { type: 'error'; code: string; message: string };
