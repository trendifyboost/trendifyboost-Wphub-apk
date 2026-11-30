import type {
  AppStatus,
  PolicyAppLimit,
  PolicySchedule,
  PolicyWebFilters,
} from '../../shared/api';
import { badRequest } from './errors';
import { asObject } from './validate';

const APP_STATUSES: readonly AppStatus[] = ['allowed', 'limited', 'blocked', 'always_allowed'];
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Math.round(value)));

export function parseAppLimits(value: unknown): PolicyAppLimit[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw badRequest('"appLimits" must be an array');
  if (value.length > 300) throw badRequest('"appLimits" cannot contain more than 300 entries');

  const seen = new Set<string>();
  const limits: PolicyAppLimit[] = [];
  for (const raw of value) {
    const item = asObject(raw);
    const packageName = typeof item.packageName === 'string' ? item.packageName.trim() : '';
    if (!packageName || packageName.length > 200 || seen.has(packageName)) continue;
    seen.add(packageName);

    const status =
      typeof item.status === 'string' && APP_STATUSES.includes(item.status as AppStatus)
        ? (item.status as AppStatus)
        : 'allowed';
    const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 80) : packageName;
    const dailyLimitMinutes =
      typeof item.dailyLimitMinutes === 'number' && Number.isFinite(item.dailyLimitMinutes)
        ? clamp(item.dailyLimitMinutes, 0, 1440)
        : 0;

    limits.push({ packageName, name, status, dailyLimitMinutes });
  }
  return limits;
}

export function parseSchedule(value: unknown): PolicySchedule | null {
  if (value === undefined || value === null) return null;
  const raw = asObject(value);

  const number = (key: keyof PolicySchedule, fallback: number, max: number): number =>
    typeof raw[key] === 'number' && Number.isFinite(raw[key] as number)
      ? clamp(raw[key] as number, 0, max)
      : fallback;
  const time = (key: keyof PolicySchedule, fallback: string): string =>
    typeof raw[key] === 'string' && TIME_PATTERN.test(raw[key] as string) ? (raw[key] as string) : fallback;
  const bool = (key: keyof PolicySchedule): boolean => raw[key] === true;
  const days = (key: keyof PolicySchedule, fallback: number[]): number[] => {
    const value = raw[key];
    if (!Array.isArray(value)) return fallback;
    return Array.from(new Set(value.filter((day): day is number => Number.isInteger(day) && day >= 0 && day <= 6)));
  };

  return {
    weekdayLimitMinutes: number('weekdayLimitMinutes', 180, 1440),
    weekendLimitMinutes: number('weekendLimitMinutes', 240, 1440),
    bedtimeEnabled: bool('bedtimeEnabled'),
    bedtimeStart: time('bedtimeStart', '21:30'),
    bedtimeEnd: time('bedtimeEnd', '07:00'),
    bedtimeDays: days('bedtimeDays', [0, 1, 2, 3, 4, 5, 6]),
    schoolHoursEnabled: bool('schoolHoursEnabled'),
    schoolHoursStart: time('schoolHoursStart', '08:30'),
    schoolHoursEnd: time('schoolHoursEnd', '15:00'),
    schoolDays: days('schoolDays', [1, 2, 3, 4, 5]),
  };
}

export function parseWebFilters(value: unknown): PolicyWebFilters | null {
  if (value === undefined || value === null) return null;
  const raw = asObject(value);

  const bool = (key: keyof PolicyWebFilters): boolean => raw[key] === true;
  const urls = (key: keyof PolicyWebFilters): string[] => {
    const value = raw[key];
    if (!Array.isArray(value)) return [];
    return value
      .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
      .map((entry) => entry.trim().slice(0, 2048))
      .slice(0, 500);
  };

  return {
    safeSearch: bool('safeSearch'),
    youtubeRestricted: bool('youtubeRestricted'),
    blockAdult: bool('blockAdult'),
    blockGambling: bool('blockGambling'),
    blockViolence: bool('blockViolence'),
    blockSocial: bool('blockSocial'),
    blockGaming: bool('blockGaming'),
    blockUnknown: bool('blockUnknown'),
    customBlockedUrls: urls('customBlockedUrls'),
    customAllowedUrls: urls('customAllowedUrls'),
  };
}
