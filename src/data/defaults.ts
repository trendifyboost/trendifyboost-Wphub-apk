import {
  ScheduleSettings,
  WebFilterSettings,
} from '../types';

export const createDefaultSchedule = (): ScheduleSettings => ({
  weekdayLimitMinutes: 120,
  weekendLimitMinutes: 180,
  bedtimeEnabled: true,
  bedtimeStart: '21:00',
  bedtimeEnd: '06:30',
  bedtimeDays: [0, 1, 2, 3, 4],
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
