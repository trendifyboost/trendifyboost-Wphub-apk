import type { PolicyDto } from '../../shared/api';
import type { StoredChild, StoredPolicy } from '../types';

export function createDefaultPolicy({
  childId,
  dailyAllowanceMinutes,
  timezone,
  now = Date.now,
}: {
  childId: string;
  dailyAllowanceMinutes: number;
  timezone: string;
  now?: () => number;
}): StoredPolicy {
  return {
    version: 1,
    updatedAt: new Date(now()).toISOString(),
    timezone,
    dailyAllowanceMinutes,
    internetPaused: false,
    bedtimeActive: false,
    schedule: null,
    appLimits: [],
    webFilters: null,
  };
}

export function toPolicyDto(child: StoredChild): PolicyDto {
  const { policy } = child;
  return {
    childId: child.childId,
    version: policy.version,
    updatedAt: policy.updatedAt,
    timezone: policy.timezone,
    dailyAllowanceMinutes: policy.dailyAllowanceMinutes,
    internetPaused: policy.internetPaused,
    bedtimeActive: policy.bedtimeActive,
    schedule: policy.schedule,
    appLimits: policy.appLimits,
    webFilters: policy.webFilters,
  };
}
