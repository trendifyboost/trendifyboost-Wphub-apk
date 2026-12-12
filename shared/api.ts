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

export type DevicePermissionStatus =
  | 'granted'
  | 'denied'
  | 'on_demand'
  | 'unsupported'
  | 'pending';

export interface DevicePermissionStates {
  deviceAdmin?: DevicePermissionStatus;
  usageAccess?: DevicePermissionStatus;
  overlayLock?: DevicePermissionStatus;
  accessibility?: DevicePermissionStatus;
  batteryOptimization?: DevicePermissionStatus;
  location?: DevicePermissionStatus;
  camera?: DevicePermissionStatus;
  microphone?: DevicePermissionStatus;
  notifications?: DevicePermissionStatus;
  screenShare?: DevicePermissionStatus;
  vpnFilter?: DevicePermissionStatus;
}

export interface AppUsageItem {
  packageName: string;
  appName?: string;
  minutes: number;
  lastUsedAt?: string;
}

export interface VisitedDomainItem {
  domain: string;
  visits: number;
  blocked: boolean;
  lastVisitedAt: string;
  category?: string;
}

export interface NetworkTelemetry {
  connectionType: 'wifi' | 'cellular' | 'ethernet' | 'vpn' | 'offline' | 'unknown';
  carrierOrSsid?: string | null;
  effectiveType?: string | null;
  signalStrengthDbm?: number | null;
  downlinkMbps?: number | null;
  rttMs?: number | null;
  vpnActive?: boolean;
  dnsServer?: string | null;
  localIp?: string | null;
  rxBytesToday?: number | null;
  txBytesToday?: number | null;
  transportActive?: boolean;
}

export interface HeartbeatRequest {
  batteryLevel: number;
  isCharging: boolean;
  screenTimeMinutes: number;
  perAppUsage?: AppUsageItem[];
  visitedDomains?: VisitedDomainItem[];
  foregroundPackage?: string;
  foregroundAppName?: string;
  networkInfo?: NetworkTelemetry;
  location?: HeartbeatLocation;
  policyVersionApplied?: number;
  permissionStates?: DevicePermissionStates;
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
  | 'force_sync'
  | 'request_screen_mirror'
  | 'stop_screen_mirror';

export interface ScreenMirrorFrame {
  imageDataUrl: string;
  width: number;
  height: number;
  capturedAt: string;
  source: 'display' | 'android_media_projection';
  active: boolean;
}

export interface ScreenFrameRequest {
  imageDataUrl: string;
  width: number;
  height: number;
  active: boolean;
  source?: 'display' | 'android_media_projection';
}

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
  wsConnected?: boolean;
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
  foregroundAppName?: string | null;
  perAppUsage?: AppUsageItem[];
  visitedDomains?: VisitedDomainItem[];
  networkInfo?: NetworkTelemetry | null;
  location: ServerLocation | null;
  policyVersion: number;
  policyAckedVersion: number | null;
  heartbeatCount: number;
  permissionStates?: DevicePermissionStates | null;
}

export interface ChildStatusResponse {
  childId: string;
  paired: boolean;
  isOnline: boolean;
  wsConnected?: boolean;
  lastSeenAt: string | null;
  batteryLevel: number | null;
  screenTimeMinutes: number | null;
  foregroundPackage: string | null;
  foregroundAppName?: string | null;
  perAppUsage?: AppUsageItem[];
  visitedDomains?: VisitedDomainItem[];
  networkInfo?: NetworkTelemetry | null;
  policyVersion: number;
  policyAckedVersion: number | null;
  heartbeatCount: number;
  deviceModel: string | null;
  permissionStates?: DevicePermissionStates | null;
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
      foregroundAppName?: string | null;
      perAppUsage?: AppUsageItem[];
      visitedDomains?: VisitedDomainItem[];
      networkInfo?: NetworkTelemetry | null;
      wsConnected?: boolean;
      location: ServerLocation | null;
      permissionStates?: DevicePermissionStates | null;
    }
  | {
      type: 'device.channel';
      childId: string;
      wsConnected: boolean;
      at: string;
    }
  | {
      type: 'device.screen_frame';
      childId: string;
      frame: ScreenMirrorFrame;
    }
  | {
      type: 'device.screen_stopped';
      childId: string;
      stoppedAt: string;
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
