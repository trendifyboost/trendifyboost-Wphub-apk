/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { useBackend } from './hooks/useBackend';
import { usePolicyPush } from './hooks/usePolicyPush';
import { attachServerPairingCode } from './lib/pairing';
import { mergeTelemetry } from './lib/telemetry';
import { api, describeApiError } from './lib/apiClient';
import {
  ChildProfile,
  AppLimit,
  WebFilterSettings,
  ScheduleSettings,
  SafeZone,
  ActivityAlert,
  TimeRequest,
  RemotePushSyncEvent,
} from './types';
import {
  createDefaultSchedule,
  createDefaultWebFilter,
} from './data/defaults';
import { Navbar } from './components/Navbar';
import { DashboardOverview } from './components/DashboardOverview';
import { ScreenTimeManager } from './components/ScreenTimeManager';
import { AppLimiter } from './components/AppLimiter';
import { WebFilter } from './components/WebFilter';
import { LocationSafeZones } from './components/LocationSafeZones';
import { AlertsAndApprovals } from './components/AlertsAndApprovals';
import { ConnectionGuideModal } from './components/ConnectionGuideModal';
import { AddChildModal } from './components/AddChildModal';
import { EmptyState } from './components/EmptyState';
import { CompanionDeviceAudit } from './components/CompanionDeviceAudit';
import { QuickActionsMenu } from './components/QuickActionsMenu';
import { RemoteControlPanel } from './components/RemoteControlPanel';
import { AndroidApkBuilder } from './components/AndroidApkBuilder';
import type { RemoteCommandAction, RemoteCommandPayload } from '../shared/api';
import {
  LayoutDashboard,
  Clock,
  Gamepad2,
  Globe,
  MapPin,
  Bell,
  BookOpen,
  RotateCcw,
  Cpu,
  WifiOff,
  CheckCircle2,
  Lock,
  Undo2,
  X,
  Radio,
  Package,
} from 'lucide-react';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'warning' | 'info';
  undoLabel?: string;
  onUndo?: () => void;
  durationMs: number;
}

export default function App() {
  // Clear any legacy demo data from localStorage
  if (typeof window !== 'undefined' && localStorage.getItem('familyguard_cleaned_v3') !== 'true') {
    localStorage.removeItem('familyguard_children');
    localStorage.removeItem('familyguard_apps');
    localStorage.removeItem('familyguard_webfilters');
    localStorage.removeItem('familyguard_schedules');
    localStorage.removeItem('familyguard_safezones');
    localStorage.removeItem('familyguard_alerts');
    localStorage.removeItem('familyguard_requests');
    localStorage.removeItem('familyguard_sync_history');
    localStorage.setItem('familyguard_cleaned_v3', 'true');
  }

  // Persistence state (starts completely empty — no demo records)
  const [childrenList, setChildrenList] = useState<ChildProfile[]>(() => {
    const saved = localStorage.getItem('familyguard_children');
    return saved ? JSON.parse(saved) : [];
  });

  const [activeChildId, setActiveChildId] = useState<string>(() => {
    return childrenList[0]?.id || '';
  });

  const [appsState, setAppsState] = useState<Record<string, AppLimit[]>>(() => {
    const saved = localStorage.getItem('familyguard_apps');
    return saved ? JSON.parse(saved) : {};
  });

  const [webFiltersState, setWebFiltersState] = useState<Record<string, WebFilterSettings>>(() => {
    const saved = localStorage.getItem('familyguard_webfilters');
    return saved ? JSON.parse(saved) : {};
  });

  const [schedulesState, setSchedulesState] = useState<Record<string, ScheduleSettings>>(() => {
    const saved = localStorage.getItem('familyguard_schedules');
    return saved ? JSON.parse(saved) : {};
  });

  const [safeZones, setSafeZones] = useState<SafeZone[]>(() => {
    const saved = localStorage.getItem('familyguard_safezones');
    return saved ? JSON.parse(saved) : [];
  });

  const [alerts, setAlerts] = useState<ActivityAlert[]>(() => {
    const saved = localStorage.getItem('familyguard_alerts');
    return saved ? JSON.parse(saved) : [];
  });

  const [timeRequests, setTimeRequests] = useState<TimeRequest[]>(() => {
    const saved = localStorage.getItem('familyguard_requests');
    return saved ? JSON.parse(saved) : [];
  });

  const [syncHistory, setSyncHistory] = useState<RemotePushSyncEvent[]>(() => {
    const saved = localStorage.getItem('familyguard_sync_history');
    return saved ? JSON.parse(saved) : [];
  });

  // Navigation & Modals
  const [activeTab, setActiveTab] = useState<
    'overview' | 'remote' | 'apk' | 'screentime' | 'apps' | 'webfilter' | 'location' | 'alerts' | 'diagnostics'
  >('overview');
  const [isLoadingCommands, setIsLoadingCommands] = useState(false);
  const [isApkModalOpen, setIsApkModalOpen] = useState(false);
  const [isPRDOpen, setIsPRDOpen] = useState(false);
  const [isAddChildOpen, setIsAddChildOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const backend = useBackend();

  // Save to LocalStorage
  useEffect(() => {
    localStorage.setItem('familyguard_children', JSON.stringify(childrenList));
  }, [childrenList]);

  useEffect(() => {
    localStorage.setItem('familyguard_apps', JSON.stringify(appsState));
  }, [appsState]);

  useEffect(() => {
    localStorage.setItem('familyguard_webfilters', JSON.stringify(webFiltersState));
  }, [webFiltersState]);

  useEffect(() => {
    localStorage.setItem('familyguard_schedules', JSON.stringify(schedulesState));
  }, [schedulesState]);

  useEffect(() => {
    localStorage.setItem('familyguard_safezones', JSON.stringify(safeZones));
  }, [safeZones]);

  useEffect(() => {
    localStorage.setItem('familyguard_alerts', JSON.stringify(alerts));
  }, [alerts]);

  useEffect(() => {
    localStorage.setItem('familyguard_requests', JSON.stringify(timeRequests));
  }, [timeRequests]);

  useEffect(() => {
    localStorage.setItem('familyguard_sync_history', JSON.stringify(syncHistory));
  }, [syncHistory]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const dismissToast = () => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  };

  const showToast = (
    msg: string,
    options?: {
      tone?: ToastState['tone'];
      undoLabel?: string;
      onUndo?: () => void;
      durationMs?: number;
    }
  ) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const durationMs = options?.durationMs ?? (options?.onUndo ? 6000 : 3500);
    setToast({
      id: Date.now(),
      message: msg,
      tone: options?.tone ?? 'success',
      undoLabel: options?.undoLabel,
      onUndo: options?.onUndo,
      durationMs,
    });
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast(null);
    }, durationMs);
  };

  // Sound chime for events
  const playChime = (type: 'sos' | 'success') => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'sos') {
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.4);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.4);
        osc.start();
        osc.stop(ctx.currentTime + 0.4);
      } else {
        osc.frequency.setValueAtTime(523.25, ctx.currentTime);
        osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.3);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
      }
    } catch {
      // Audio context might be restricted before user interaction
    }
  };

  // Wipe all data on user demand
  const handleResetAllData = () => {
    if (window.confirm('Are you sure you want to clear all devices and reset data?')) {
      localStorage.clear();
      localStorage.setItem('familyguard_cleaned_v3', 'true');
      setChildrenList([]);
      setActiveChildId('');
      setAppsState({});
      setWebFiltersState({});
      setSchedulesState({});
      setSafeZones([]);
      setAlerts([]);
      setTimeRequests([]);
      setSyncHistory([]);
      void api.resetDashboard().catch(() => undefined);
      showToast('All data wiped. System is clean.', { tone: 'info' });
    }
  };

  // Current active Child
  const activeChild = childrenList.find((c) => c.id === activeChildId) || childrenList[0];
  const activeApps = activeChild ? appsState[activeChild.id] || [] : [];
  const activeWebFilter = activeChild ? webFiltersState[activeChild.id] || createDefaultWebFilter() : createDefaultWebFilter();
  const activeSchedule = activeChild ? schedulesState[activeChild.id] || createDefaultSchedule() : createDefaultSchedule();

  usePolicyPush({
    children: childrenList,
    apps: appsState,
    schedules: schedulesState,
    filters: webFiltersState,
    enabled: backend.status === 'online',
  });

  // Server telemetry -> local profiles (policy fields are never overwritten)
  useEffect(() => {
    setChildrenList((prev) => mergeTelemetry(prev, backend.serverChildren));
  }, [backend.serverChildren]);

  // Re-register local profiles the server has never seen (e.g. server state was reset)
  const syncedChildIds = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (backend.status !== 'online') return;
    for (const child of childrenList) {
      if (backend.serverChildren[child.id] || syncedChildIds.current.has(child.id)) continue;
      syncedChildIds.current.add(child.id);
      void attachServerPairingCode(child)
        .then((patch) => {
          setChildrenList((prev) => prev.map((c) => (c.id === child.id ? { ...c, ...patch } : c)));
        })
        .catch(() => {
          syncedChildIds.current.delete(child.id);
        });
    }
  }, [backend.status, backend.serverChildren, childrenList]);

  // Record real policy sync event with measured server round-trip latency
  const recordSyncEvent = (
    childId: string,
    policyCategory: RemotePushSyncEvent['policyCategory'],
    policyChange: string,
    payloadSummary?: string
  ) => {
    const timestamp = new Date().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const eventId = `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const fcmMessageId = `srv-${Date.now().toString(36)}`;

    const newEvent: RemotePushSyncEvent = {
      id: eventId,
      childId,
      timestamp,
      status: 'Pending',
      policyCategory,
      policyChange,
      fcmMessageId,
      payloadSummary,
    };

    setSyncHistory((prev) => [newEvent, ...prev].slice(0, 100));

    if (backend.status === 'online') {
      const startedAt = performance.now();
      void api
        .childStatus(childId)
        .then(() => {
          const latency = Math.max(1, Math.round(performance.now() - startedAt));
          setSyncHistory((prev) =>
            prev.map((evt) =>
              evt.id === eventId ? { ...evt, status: 'Success', deliveryLatencyMs: latency } : evt
            )
          );
        })
        .catch(() => {
          // Remains Pending until the profile registers with the server
        });
    }
  };

  // Handlers
  const handleTogglePauseInternet = (childId: string) => {
    const target = childrenList.find((c) => c.id === childId);
    if (!target) return;
    const nextState = !target.isInternetPaused;
    setChildrenList((prev) =>
      prev.map((c) => (c.id === childId ? { ...c, isInternetPaused: nextState } : c))
    );
    showToast(
      nextState ? `Internet paused on ${target.name}'s device` : `Internet resumed for ${target.name}`,
      { tone: nextState ? 'warning' : 'success' }
    );
    playChime('success');
    recordSyncEvent(
      childId,
      'Network',
      nextState ? 'Internet access paused immediately' : 'Internet access resumed',
      JSON.stringify({ type: 'POLICY_NETWORK', internet_paused: nextState })
    );
  };

  const handleToggleBedtime = (childId: string) => {
    const target = childrenList.find((c) => c.id === childId);
    if (!target) return;
    const previousLocked = target.isBedtimeActive;
    const nextLocked = !previousLocked;

    setChildrenList((prev) =>
      prev.map((c) => (c.id === childId ? { ...c, isBedtimeActive: nextLocked } : c))
    );
    playChime('success');
    recordSyncEvent(
      childId,
      'Bedtime',
      nextLocked ? 'Device locked immediately via Quick Action' : 'Device unlocked immediately',
      JSON.stringify({ type: 'POLICY_BEDTIME', bedtime_active: nextLocked })
    );

    showToast(
      nextLocked ? `${target.name}'s device locked` : `${target.name}'s device unlocked`,
      {
        tone: nextLocked ? 'warning' : 'success',
        undoLabel: 'Undo',
        durationMs: 6000,
        onUndo: () => {
          setChildrenList((prev) =>
            prev.map((c) => (c.id === childId ? { ...c, isBedtimeActive: previousLocked } : c))
          );
          recordSyncEvent(
            childId,
            'Bedtime',
            previousLocked ? 'Undo: restored immediate device lock' : 'Undo: lifted immediate device lock',
            JSON.stringify({ type: 'POLICY_BEDTIME', bedtime_active: previousLocked })
          );
          showToast(
            previousLocked
              ? `Lock restored on ${target.name}'s device`
              : `Lock reverted on ${target.name}'s device`,
            { tone: 'info' }
          );
        },
      }
    );
  };

  const handleAddBonusMinutes = (childId: string, minutes: number) => {
    const target = childrenList.find((c) => c.id === childId);
    if (!target) return;
    const previousLimit = target.dailyLimitMinutes;
    const newLimit = previousLimit + minutes;

    setChildrenList((prev) =>
      prev.map((c) => (c.id === childId ? { ...c, dailyLimitMinutes: newLimit } : c))
    );
    playChime('success');
    recordSyncEvent(
      childId,
      'Screen Time',
      `Granted +${minutes}m bonus screen time (limit now ${newLimit}m)`,
      JSON.stringify({ type: 'POLICY_SCREEN_TIME', bonus_minutes: minutes, daily_limit: newLimit })
    );

    showToast(`Added +${minutes}m bonus time for ${target.name} (${newLimit}m limit)`, {
      tone: 'success',
      undoLabel: 'Undo',
      durationMs: 6000,
      onUndo: () => {
        setChildrenList((prev) =>
          prev.map((c) =>
            c.id === childId ? { ...c, dailyLimitMinutes: Math.max(0, previousLimit) } : c
          )
        );
        recordSyncEvent(
          childId,
          'Screen Time',
          `Undo: restored daily screen limit to ${previousLimit}m`,
          JSON.stringify({ type: 'POLICY_SCREEN_TIME', daily_limit: previousLimit })
        );
        showToast(`Removed +${minutes}m bonus for ${target.name}`, { tone: 'info' });
      },
    });
  };

  const handleUpdateSchedule = (childId: string, updated: ScheduleSettings) => {
    setSchedulesState((prev) => ({ ...prev, [childId]: updated }));
    setChildrenList((prev) =>
      prev.map((c) => (c.id === childId ? { ...c, dailyLimitMinutes: updated.weekdayLimitMinutes } : c))
    );
    showToast('Schedule policies updated and pushed to device!');
    playChime('success');
  };

  const handleUpdateAppLimit = (childId: string, appId: string, status: AppLimit['status'], limitMinutes: number) => {
    setAppsState((prev) => {
      const current = prev[childId] || [];
      const updated = current.map((a) => (a.id === appId ? { ...a, status, dailyLimitMinutes: limitMinutes } : a));
      return { ...prev, [childId]: updated };
    });
    showToast('App policy updated.');
  };

  const handleAddApp = (childId: string, newApp: Omit<AppLimit, 'id' | 'usedMinutesToday'>) => {
    const fullApp: AppLimit = {
      ...newApp,
      id: `app-${Date.now()}`,
      usedMinutesToday: 0,
    };
    setAppsState((prev) => ({
      ...prev,
      [childId]: [fullApp, ...(prev[childId] || [])],
    }));
    showToast(`Added policy for ${newApp.name}.`);
  };

  const handleUpdateWebFilter = (childId: string, updated: WebFilterSettings) => {
    setWebFiltersState((prev) => ({ ...prev, [childId]: updated }));
    showToast('Web filter firewall rules updated and synced.');
    playChime('success');
  };

  const handleAddSafeZone = (newZone: SafeZone) => {
    setSafeZones((prev) => [newZone, ...prev]);
    showToast(`Safe zone "${newZone.name}" created!`);
  };

  const handleDeleteSafeZone = (zoneId: string) => {
    setSafeZones((prev) => prev.filter((z) => z.id !== zoneId));
    showToast('Safe zone removed.');
  };

  const handleRefreshLocation = (childId: string) => {
    const target = childrenList.find((c) => c.id === childId);
    if (!target) return;
    if (backend.status === 'online') {
      void api
        .sendCommand(childId, { action: 'ping_location' })
        .then(({ command }) => {
          backend.upsertCommand(command);
          playChime('success');
          showToast(`GPS ping queued for ${target.name}'s Android device.`, { tone: 'info' });
        })
        .catch((error) => {
          showToast(describeApiError(error), { tone: 'warning' });
        });
    } else {
      showToast('Server offline — cannot queue GPS ping.', { tone: 'warning' });
    }
  };

  const handleApproveRequest = (requestId: string, minutes: number) => {
    const req = timeRequests.find((r) => r.id === requestId);
    if (req) {
      handleAddBonusMinutes(req.childId, minutes);
      setTimeRequests((prev) => prev.map((r) => (r.id === requestId ? { ...r, status: 'approved' } : r)));
    }
  };

  const handleRejectRequest = (requestId: string) => {
    setTimeRequests((prev) => prev.map((r) => (r.id === requestId ? { ...r, status: 'rejected' } : r)));
    showToast('Request declined.');
  };

  const handleDismissAlert = (alertId: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== alertId));
  };

  const handleClearAllAlerts = () => {
    if (activeChild) {
      setAlerts((prev) => prev.filter((a) => a.childId !== activeChild.id));
      showToast('Cleared safety events for this child.');
    }
  };

  const handleDismissSos = () => {
    if (activeChild) {
      setChildrenList((prev) =>
        prev.map((c) => {
          if (c.id === activeChild.id) {
            return { ...c, emergencySos: undefined };
          }
          return c;
        })
      );
      showToast('Emergency SOS dismissed.');
    }
  };

  const handleAddChild = (newChild: ChildProfile) => {
    setChildrenList((prev) => [...prev, newChild]);
    setAppsState((prev) => ({ ...prev, [newChild.id]: [] }));
    setWebFiltersState((prev) => ({ ...prev, [newChild.id]: createDefaultWebFilter() }));
    setSchedulesState((prev) => ({ ...prev, [newChild.id]: createDefaultSchedule() }));
    setActiveChildId(newChild.id);
    showToast(`Child profile for ${newChild.name} saved. Requesting pairing code...`);

    void attachServerPairingCode(newChild)
      .then((patch) => {
        syncedChildIds.current.add(newChild.id);
        setChildrenList((prev) => prev.map((c) => (c.id === newChild.id ? { ...c, ...patch } : c)));
        const minutes = patch.pairingCodeExpiresAt
          ? Math.max(1, Math.round((Date.parse(patch.pairingCodeExpiresAt) - Date.now()) / 60000))
          : 60;
        showToast(`Pairing code for ${newChild.name}: ${patch.pairingCode} (valid ${minutes} min)`);
        playChime('success');
      })
      .catch((error) => {
        setChildrenList((prev) =>
          prev.map((c) =>
            c.id === newChild.id
              ? { ...c, pairingStatus: 'local', pairingWarning: describeApiError(error) }
              : c
          )
        );
        showToast(`Saved locally. ${describeApiError(error)}`);
      });
  };

  const handleRegeneratePairingCode = async (childId: string): Promise<string> => {
    try {
      const info = await api.regeneratePairingCode(childId);
      setChildrenList((prev) =>
        prev.map((c) =>
          c.id === childId
            ? {
                ...c,
                pairingCode: info.pairingCode,
                pairingCodeExpiresAt: info.expiresAt,
                pairingStatus: 'registered',
                pairingWarning: undefined,
              }
            : c
        )
      );
      const minutes = Math.max(1, Math.round(info.ttlSeconds / 60));
      showToast(`New pairing code: ${info.pairingCode} (valid ${minutes} min)`);
      return info.pairingCode;
    } catch (error) {
      const message = describeApiError(error);
      showToast(message);
      throw error;
    }
  };

  const handleTriggerManualSync = (childId: string) => {
    const target = childrenList.find((c) => c.id === childId);
    if (!target) return;
    const sched = schedulesState[childId] || createDefaultSchedule();
    const appCount = (appsState[childId] || []).length;
    recordSyncEvent(
      childId,
      'Device Sync',
      `Full policy snapshot pushed (Bedtime ${sched.bedtimeStart}–${sched.bedtimeEnd}, ${appCount} app rules)`,
      JSON.stringify({
        type: 'POLICY_FULL_SYNC',
        daily_limit_min: target.dailyLimitMinutes,
        bedtime_enabled: sched.bedtimeEnabled,
        app_rules: appCount,
      })
    );
    showToast(`Policy sync dispatched to ${target.deviceName}.`);
  };

  const handleRetrySync = (eventId: string) => {
    const existing = syncHistory.find((e) => e.id === eventId);
    if (!existing) return;
    const startedAt = performance.now();
    void api
      .sendCommand(existing.childId, { action: 'force_sync' })
      .then(({ command }) => {
        backend.upsertCommand(command);
        const latency = Math.max(1, Math.round(performance.now() - startedAt));
        setSyncHistory((prev) =>
          prev.map((evt) =>
            evt.id === eventId
              ? {
                  ...evt,
                  status: 'Success',
                  deliveryLatencyMs: latency,
                  timestamp: new Date().toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  }),
                }
              : evt
          )
        );
        showToast('Force-sync command queued on server.');
      })
      .catch((error) => {
        showToast(describeApiError(error), { tone: 'warning' });
      });
  };

  const handleClearSyncHistory = (childId: string) => {
    setSyncHistory((prev) => prev.filter((e) => e.childId !== childId));
    showToast('Cleared sync history for this device.', { tone: 'info' });
  };

  const fetchCommandsForChild = async (childId: string) => {
    if (!childId || backend.status === 'offline') return;
    setIsLoadingCommands(true);
    try {
      const result = await api.listCommands(childId);
      backend.setChildCommands(childId, result.commands);
    } catch {
      // Child may not be registered on the backend yet
    } finally {
      setIsLoadingCommands(false);
    }
  };

  useEffect(() => {
    if (!activeChild?.id || backend.status !== 'online') return;
    void fetchCommandsForChild(activeChild.id);
  }, [activeChild?.id, backend.status]);

  const ensureChildRegisteredOnServer = async (child: ChildProfile): Promise<void> => {
    try {
      await api.childStatus(child.id);
    } catch {
      await api.registerChild({
        childId: child.id,
        name: child.name,
        deviceName: child.deviceName,
        deviceModel: child.deviceModel,
        osVersion: child.osVersion,
        dailyLimitMinutes: child.dailyLimitMinutes,
      });
    }
  };

  const handleDispatchRemoteCommand = async (
    childId: string,
    action: RemoteCommandAction,
    payload?: RemoteCommandPayload
  ) => {
    const target = childrenList.find((c) => c.id === childId);
    if (!target) return;

    try {
      await ensureChildRegisteredOnServer(target);
      const { command } = await api.sendCommand(childId, { action, payload });
      backend.upsertCommand(command);

      // Keep local dashboard state in sync for state-changing commands
      if (action === 'lock_screen' && !target.isBedtimeActive) {
        handleToggleBedtime(childId);
      } else if (action === 'unlock_screen' && target.isBedtimeActive) {
        handleToggleBedtime(childId);
      } else if (action === 'pause_internet' && !target.isInternetPaused) {
        handleTogglePauseInternet(childId);
      } else if (action === 'resume_internet' && target.isInternetPaused) {
        handleTogglePauseInternet(childId);
      } else if (action === 'grant_bonus_time') {
        handleAddBonusMinutes(childId, payload?.bonusMinutes ?? 15);
      } else if (action === 'ping_location') {
        handleRefreshLocation(childId);
      } else if (action === 'force_sync') {
        handleTriggerManualSync(childId);
      } else if (action === 'ring_alarm') {
        playChime('sos');
        showToast(`Alarm command queued for ${target.name} (${payload?.durationSeconds ?? 15}s).`, {
          tone: 'info',
        });
      } else if (action === 'send_message') {
        playChime('success');
        showToast(`Screen notice queued for ${target.name}.`, { tone: 'success' });
      }
    } catch (error) {
      showToast(describeApiError(error), { tone: 'warning' });
    }
  };

  const handleCancelRemoteCommand = async (childId: string, commandId: string) => {
    try {
      const { command } = await api.cancelCommand(childId, commandId);
      backend.upsertCommand(command);
      showToast('Remote command cancelled.', { tone: 'info' });
    } catch (error) {
      showToast(describeApiError(error), { tone: 'warning' });
    }
  };

  const activeChildCommands = activeChild ? backend.serverCommands[activeChild.id] ?? [] : [];
  const pendingCommandsCount = activeChildCommands.filter(
    (c) => c.status === 'queued' || c.status === 'delivered'
  ).length;

  const pendingRequestsCount = activeChild
    ? timeRequests.filter((r) => r.childId === activeChild.id && r.status === 'pending').length
    : 0;
  const hasActiveSos = Boolean(activeChild?.emergencySos?.active);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-teal-500 selection:text-slate-950">
      {/* Actionable Toast Notification with Undo Support */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className={`fixed top-20 right-4 sm:right-6 z-50 max-w-md bg-slate-900/95 backdrop-blur-md text-white pl-3.5 pr-2.5 py-2.5 rounded-2xl shadow-2xl border flex items-center gap-3 text-xs font-medium ${
            toast.tone === 'warning'
              ? 'border-amber-500/50'
              : toast.tone === 'info'
              ? 'border-teal-500/40'
              : 'border-emerald-500/50'
          }`}
        >
          {toast.tone === 'warning' ? (
            <Lock className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <CheckCircle2
              className={`w-4 h-4 shrink-0 ${
                toast.tone === 'info' ? 'text-teal-400' : 'text-emerald-400'
              }`}
            />
          )}
          <span className="leading-snug">{toast.message}</span>

          {toast.onUndo && (
            <button
              type="button"
              onClick={() => {
                const undoFn = toast.onUndo;
                dismissToast();
                undoFn?.();
              }}
              className="ml-1 px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 font-semibold text-xs inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>{toast.undoLabel || 'Undo'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Global Navbar */}
      <Navbar
        childrenList={childrenList}
        activeChildId={activeChildId}
        onSelectChild={setActiveChildId}
        onOpenAddChild={() => setIsAddChildOpen(true)}
        onOpenBuildApk={() => {
          if (childrenList.length === 0) {
            setIsApkModalOpen(true);
          } else {
            setActiveTab('apk');
          }
        }}
        onOpenPRD={() => setIsPRDOpen(true)}
        activeAlertCount={alerts.length}
        hasActiveSos={hasActiveSos}
        onDismissSos={handleDismissSos}
      />

      {/* Main App Container */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {backend.status === 'offline' && (
          <div className="flex items-start gap-2.5 bg-amber-500/10 border border-amber-500/30 rounded-2xl px-4 py-3 text-xs text-amber-200">
            <WifiOff className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-400" />
            <div>
              <span className="font-bold">Pairing server offline.</span> New pairing codes, remote commands, and device
              telemetry are paused. Start it with{' '}
              <code className="font-mono bg-slate-900/60 px-1 rounded">npm run dev</code>.
            </div>
          </div>
        )}
        {childrenList.length === 0 ? (
          <EmptyState
            onOpenAddChild={() => setIsAddChildOpen(true)}
            onOpenBuildApk={() => setIsApkModalOpen(true)}
            onOpenPRD={() => setIsPRDOpen(true)}
          />
        ) : (
          <>
            {/* Navigation Tabs Bar */}
            <div className="flex items-center justify-between gap-2 p-1.5 bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto shadow-sm">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {[
                  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
                  {
                    id: 'remote',
                    label: 'Remote Control',
                    icon: Radio,
                    badge: pendingCommandsCount > 0 ? `${pendingCommandsCount} Queued` : undefined,
                    badgeColor: 'bg-teal-500/20 text-teal-300 border border-teal-500/30',
                  },
                  { id: 'apk', label: 'Build Android App', icon: Package },
                  { id: 'screentime', label: 'Screen Time & Bedtime', icon: Clock },
                  { id: 'apps', label: 'App Limits', icon: Gamepad2, badge: activeApps.length },
                  { id: 'webfilter', label: 'Web Filtering', icon: Globe },
                  { id: 'location', label: 'Live Location & Zones', icon: MapPin },
                  {
                    id: 'alerts',
                    label: 'Alerts & Approvals',
                    icon: Bell,
                    badge: pendingRequestsCount > 0 ? `${pendingRequestsCount} Pending` : undefined,
                    badgeColor: 'bg-amber-500 text-slate-950',
                  },
                  {
                    id: 'diagnostics',
                    label: 'Permissions & Diagnostics',
                    icon: Cpu,
                    badge: 'Manifest Audit',
                    badgeColor: 'bg-teal-500/20 text-teal-300 border border-teal-500/30',
                  },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as typeof activeTab)}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap ${
                        isActive
                          ? 'bg-slate-800 text-white shadow-sm ring-1 ring-slate-700 font-semibold'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${isActive ? 'text-teal-400' : 'text-slate-400'}`} />
                      <span>{tab.label}</span>
                      {tab.badge !== undefined && tab.badge !== 0 && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            tab.badgeColor || 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          {tab.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Reset Data Button */}
              <button
                onClick={handleResetAllData}
                title="Wipe All Data"
                className="p-2 text-slate-500 hover:text-rose-400 hover:bg-slate-850 rounded-xl transition-colors flex items-center gap-1 text-xs shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Reset</span>
              </button>
            </div>

            {/* Tab Content Render */}
            <main>
              {activeTab === 'overview' && activeChild && (
                <DashboardOverview
                  child={activeChild}
                  apps={activeApps}
                  alerts={alerts}
                  requests={timeRequests}
                  safeZones={safeZones}
                  onTogglePauseInternet={handleTogglePauseInternet}
                  onToggleBedtime={handleToggleBedtime}
                  onAddBonusMinutes={handleAddBonusMinutes}
                  onApproveRequest={handleApproveRequest}
                  onRejectRequest={handleRejectRequest}
                  onNavigateTab={(tab) => setActiveTab(tab)}
                  onRegeneratePairingCode={handleRegeneratePairingCode}
                />
              )}

              {activeTab === 'remote' && activeChild && (
                <RemoteControlPanel
                  child={activeChild}
                  isPaired={Boolean(backend.serverChildren[activeChild.id]?.paired)}
                  commands={activeChildCommands}
                  isLoading={isLoadingCommands}
                  serverOnline={backend.status !== 'offline'}
                  onDispatchCommand={handleDispatchRemoteCommand}
                  onCancelCommand={handleCancelRemoteCommand}
                  onRefreshCommands={fetchCommandsForChild}
                  onOpenBuildApk={() => setActiveTab('apk')}
                  onOpenPRD={() => setIsPRDOpen(true)}
                />
              )}

              {activeTab === 'apk' && activeChild && (
                <AndroidApkBuilder
                  defaultPairingCode={activeChild.pairingCode || ''}
                  defaultChildName={activeChild.name}
                />
              )}

              {activeTab === 'screentime' && activeChild && (
                <ScreenTimeManager
                  child={activeChild}
                  schedule={activeSchedule}
                  onUpdateSchedule={handleUpdateSchedule}
                  onTogglePauseInternet={handleTogglePauseInternet}
                  onAddBonusMinutes={handleAddBonusMinutes}
                />
              )}

              {activeTab === 'apps' && activeChild && (
                <AppLimiter
                  child={activeChild}
                  apps={activeApps}
                  onUpdateAppLimit={handleUpdateAppLimit}
                  onAddApp={handleAddApp}
                />
              )}

              {activeTab === 'webfilter' && activeChild && (
                <WebFilter
                  child={activeChild}
                  filter={activeWebFilter}
                  onUpdateWebFilter={handleUpdateWebFilter}
                />
              )}

              {activeTab === 'location' && activeChild && (
                <LocationSafeZones
                  child={activeChild}
                  safeZones={safeZones}
                  onAddSafeZone={handleAddSafeZone}
                  onDeleteSafeZone={handleDeleteSafeZone}
                  onRefreshLocation={handleRefreshLocation}
                />
              )}

              {activeTab === 'alerts' && activeChild && (
                <AlertsAndApprovals
                  child={activeChild}
                  alerts={alerts}
                  requests={timeRequests}
                  onApproveRequest={handleApproveRequest}
                  onRejectRequest={handleRejectRequest}
                  onDismissAlert={handleDismissAlert}
                  onClearAllAlerts={handleClearAllAlerts}
                />
              )}

              {activeTab === 'diagnostics' && activeChild && (
                <CompanionDeviceAudit
                  child={activeChild}
                  syncHistory={syncHistory.filter((e) => e.childId === activeChild.id)}
                  onTriggerManualSync={handleTriggerManualSync}
                  onRetrySync={handleRetrySync}
                  onClearSyncHistory={handleClearSyncHistory}
                />
              )}
            </main>
          </>
        )}
      </div>

      {/* Bottom-Left Floating Quick Actions Menu */}
      {activeChild && (
        <QuickActionsMenu
          child={activeChild}
          onLockToggle={handleToggleBedtime}
          onRefreshLocation={handleRefreshLocation}
          onGrantBonus15m={(childId) => handleAddBonusMinutes(childId, 15)}
        />
      )}

      {/* Floating Bottom-Right Guide Shortcut */}
      <div className="fixed bottom-4 right-4 z-30 flex items-center gap-2">
        <button
          onClick={() => setIsPRDOpen(true)}
          className="min-h-[44px] bg-slate-900/90 backdrop-blur-md hover:bg-slate-850 text-slate-300 hover:text-white border border-slate-700 px-3.5 py-2 rounded-2xl text-xs font-semibold shadow-lg transition-all flex items-center gap-1.5 whitespace-nowrap"
        >
          <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="hidden md:inline">Connection Guide &amp; API</span>
        </button>
      </div>

      {/* Standalone Android Companion Builder Modal (when opened from EmptyState) */}
      {isApkModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Package className="w-5 h-5 text-teal-400" />
                <h2 className="text-base font-bold text-white">Build Android Companion App</h2>
              </div>
              <button
                onClick={() => setIsApkModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
              <AndroidApkBuilder
                defaultPairingCode={activeChild?.pairingCode || ''}
                defaultChildName={activeChild?.name || 'Child Device'}
                compact
              />
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <ConnectionGuideModal
        isOpen={isPRDOpen}
        onClose={() => setIsPRDOpen(false)}
        pairingCode={activeChild?.pairingCode || ''}
        childId={activeChild?.id || ''}
        childName={activeChild?.name || 'New Device'}
        expiresAt={activeChild?.pairingCodeExpiresAt}
      />

      <AddChildModal
        isOpen={isAddChildOpen}
        onClose={() => setIsAddChildOpen(false)}
        onAddChild={handleAddChild}
      />
    </div>
  );
}
