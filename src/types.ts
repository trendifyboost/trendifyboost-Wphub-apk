import type {
  AppUsageItem,
  DevicePermissionStates,
  NetworkTelemetry,
  VisitedDomainItem,
} from '../shared/api';

export interface LocationData {
  lat: number;
  lng: number;
  address: string;
  updatedTime: string;
  accuracyMeters: number;
}

export interface ChildProfile {
  id: string;
  name: string;
  age: number;
  grade: string;
  avatar: string;
  deviceName: string;
  deviceModel: string;
  osVersion: string;
  batteryLevel: number;
  isCharging: boolean;
  isOnline: boolean;
  wsConnected?: boolean;
  heartbeatCount?: number;
  lastSeen: string;
  currentZoneId?: string;
  currentStatus: 'at_home' | 'at_school' | 'in_safe_zone' | 'on_the_move' | 'offline';
  location: LocationData;
  screenTimeTodayMinutes: number;
  dailyLimitMinutes: number;
  isInternetPaused: boolean;
  isBedtimeActive: boolean;
  pairingCode: string;
  pairingCodeExpiresAt?: string;
  pairingStatus?: 'local' | 'pending' | 'registered';
  pairingWarning?: string;
  permissionStates?: DevicePermissionStates;
  foregroundPackage?: string | null;
  foregroundAppName?: string | null;
  perAppUsage?: AppUsageItem[];
  visitedDomains?: VisitedDomainItem[];
  networkInfo?: NetworkTelemetry | null;
  emergencySos?: {
    active: boolean;
    timestamp: string;
    message: string;
    lat: number;
    lng: number;
  };
}

export interface AppLimit {
  id: string;
  name: string;
  packageName: string;
  category: 'education' | 'games' | 'social' | 'entertainment' | 'utility';
  iconName: string;
  dailyLimitMinutes: number;
  usedMinutesToday: number;
  status: 'allowed' | 'limited' | 'blocked' | 'always_allowed';
}

export interface WebFilterSettings {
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

export interface ScheduleSettings {
  weekdayLimitMinutes: number;
  weekendLimitMinutes: number;
  bedtimeEnabled: boolean;
  bedtimeStart: string; // e.g. "21:30"
  bedtimeEnd: string;   // e.g. "07:00"
  bedtimeDays: number[]; // 0=Sun, 1=Mon, ..., 6=Sat
  schoolHoursEnabled: boolean;
  schoolHoursStart: string; // "08:30"
  schoolHoursEnd: string;   // "15:00"
  schoolDays: number[];
}

export interface SafeZone {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  color: string;
  alertOnEntry: boolean;
  alertOnExit: boolean;
}

export interface ActivityAlert {
  id: string;
  childId: string;
  timestamp: string;
  type: 'block_site' | 'time_limit' | 'zone_event' | 'bedtime' | 'sos' | 'time_request' | 'system' | 'permission_audit';
  severity: 'info' | 'warning' | 'danger';
  title: string;
  details: string;
  meta?: {
    appName?: string;
    url?: string;
    requestedMinutes?: number;
    zoneName?: string;
    requestId?: string;
    permissionGroup?: string;
  };
  resolved?: boolean;
}

export interface TimeRequest {
  id: string;
  childId: string;
  appName?: string;
  requestedMinutes: number;
  reason: string;
  timestamp: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface ManifestPermissionGroup {
  id: string;
  categoryName: string;
  icon: string;
  permissions: string[];
  hardwareFeature?: string;
  status: 'granted' | 'on_demand' | 'pending' | 'denied' | 'unsupported';
  syncHealthPercent: number;
  lastSyncTime: string;
  description: string;
  isRuntime: boolean;
}

export interface PermissionAccessEvent {
  id: string;
  timestamp: string;
  subsystem: string;
  permission: string;
  triggerApp: string;
  actionTaken: 'Allowed by Policy' | 'Audited' | 'Blocked';
  details: string;
}

export interface RemotePushSyncEvent {
  id: string;
  childId: string;
  timestamp: string;
  status: 'Success' | 'Pending';
  policyCategory:
    | 'Bedtime'
    | 'Screen Time'
    | 'App Limits'
    | 'Web Filter'
    | 'Network'
    | 'Safe Zones'
    | 'Device Sync';
  policyChange: string;
  fcmMessageId: string;
  deliveryLatencyMs?: number;
  payloadSummary?: string;
}

