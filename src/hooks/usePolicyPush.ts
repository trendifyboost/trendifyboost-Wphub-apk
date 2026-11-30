import { useEffect, useRef, useState } from 'react';
import type { PolicyAppLimit, PolicySchedule, PolicyWebFilters, PushPolicyRequest } from '../../shared/api';
import type { AppLimit, ChildProfile, ScheduleSettings, WebFilterSettings } from '../types';
import { api, describeApiError } from '../lib/apiClient';

interface PolicyPushInput {
  children: ChildProfile[];
  apps: Record<string, AppLimit[]>;
  schedules: Record<string, ScheduleSettings>;
  filters: Record<string, WebFilterSettings>;
  enabled?: boolean;
}

const toPolicySchedule = (schedule: ScheduleSettings): PolicySchedule => ({ ...schedule });
const toPolicyFilters = (filters: WebFilterSettings): PolicyWebFilters => ({
  ...filters,
  customBlockedUrls: [...filters.customBlockedUrls],
  customAllowedUrls: [...filters.customAllowedUrls],
});
const toPolicyAppLimit = (app: AppLimit): PolicyAppLimit => ({
  packageName: app.packageName,
  name: app.name,
  status: app.status,
  dailyLimitMinutes: app.dailyLimitMinutes,
});

export function usePolicyPush({
  children,
  apps,
  schedules,
  filters,
  enabled = true,
}: PolicyPushInput): { pendingChildIds: string[]; lastError: string | null } {
  const fingerprints = useRef<Record<string, string>>({});
  const timers = useRef<Record<string, number>>({});
  const latestPayloads = useRef<Record<string, PushPolicyRequest>>({});
  const [pendingChildIds, setPendingChildIds] = useState<string[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;

    for (const child of children) {
      const payload: PushPolicyRequest = {
        dailyLimitMinutes: child.dailyLimitMinutes,
        isInternetPaused: child.isInternetPaused,
        isBedtimeActive: child.isBedtimeActive,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        schedule: schedules[child.id] ? toPolicySchedule(schedules[child.id]) : null,
        appLimits: (apps[child.id] ?? []).map(toPolicyAppLimit),
        webFilters: filters[child.id] ? toPolicyFilters(filters[child.id]) : null,
      };

      const fingerprint = JSON.stringify(payload);
      latestPayloads.current[child.id] = payload;
      if (fingerprints.current[child.id] === fingerprint) continue;
      fingerprints.current[child.id] = fingerprint;

      if (timers.current[child.id]) window.clearTimeout(timers.current[child.id]);
      setPendingChildIds((prev) => (prev.includes(child.id) ? prev : [...prev, child.id]));

      const childId = child.id;
      timers.current[childId] = window.setTimeout(async () => {
        delete timers.current[childId];
        try {
          await api.pushPolicy(childId, payload);
          setLastError(null);
        } catch (error) {
          fingerprints.current[childId] = '';
          setLastError(describeApiError(error));
        } finally {
          setPendingChildIds((prev) => prev.filter((id) => id !== childId));
        }
      }, 400);
    }
  }, [children, apps, schedules, filters, enabled]);

  useEffect(() => {
    const flush = (): void => {
      for (const [childId, payload] of Object.entries(latestPayloads.current)) {
        void fetch(`/api/children/${encodeURIComponent(childId)}/policy`, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
          keepalive: true,
        }).catch(() => undefined);
      }
    };
    window.addEventListener('pagehide', flush);

    const pendingTimers = timers.current;
    return () => {
      window.removeEventListener('pagehide', flush);
      for (const timer of Object.values(pendingTimers)) window.clearTimeout(timer);
    };
  }, []);

  return { pendingChildIds, lastError };
}
