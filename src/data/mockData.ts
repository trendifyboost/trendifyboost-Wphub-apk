import {
  ChildProfile,
  AppLimit,
  WebFilterSettings,
  ScheduleSettings,
  SafeZone,
  ActivityAlert,
  TimeRequest,
  RemotePushSyncEvent,
} from '../types';

// Empty initial datasets - No hardcoded mock data
export const INITIAL_CHILDREN: ChildProfile[] = [];

export const INITIAL_APPS: Record<string, AppLimit[]> = {};

export const INITIAL_WEB_FILTERS: Record<string, WebFilterSettings> = {};

export const INITIAL_SCHEDULES: Record<string, ScheduleSettings> = {};

export const INITIAL_SAFE_ZONES: SafeZone[] = [];

export const INITIAL_ALERTS: ActivityAlert[] = [];

export const INITIAL_TIME_REQUESTS: TimeRequest[] = [];

export const INITIAL_SYNC_HISTORY: RemotePushSyncEvent[] = [];

export const createDefaultSchedule = (): ScheduleSettings => ({
  weekdayLimitMinutes: 120, // 2h default
  weekendLimitMinutes: 180, // 3h default
  bedtimeEnabled: true,
  bedtimeStart: '21:00',
  bedtimeEnd: '06:30',
  bedtimeDays: [0, 1, 2, 3, 4], // Sun-Thu
  schoolHoursEnabled: false,
  schoolHoursStart: '08:30',
  schoolHoursEnd: '15:00',
  schoolDays: [0, 1, 2, 3, 4],
});

export const createDefaultWebFilter = (): WebFilterSettings => ({
  safeSearch: true,
  youtubeRestricted: true,
  blockAdult: true,
  blockGambling: true,
  blockViolence: true,
  blockSocial: false,
  blockGaming: false,
  blockUnknown: true,
  customBlockedUrls: [],
  customAllowedUrls: [],
});
