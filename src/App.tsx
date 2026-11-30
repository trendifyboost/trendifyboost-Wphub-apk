/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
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
  INITIAL_CHILDREN,
  INITIAL_APPS,
  INITIAL_WEB_FILTERS,
  INITIAL_SCHEDULES,
  INITIAL_SAFE_ZONES,
  INITIAL_ALERTS,
  INITIAL_TIME_REQUESTS,
  INITIAL_SYNC_HISTORY,
  createDefaultSchedule,
  createDefaultWebFilter,
} from './data/mockData';
import { Navbar } from './components/Navbar';
import { DashboardOverview } from './components/DashboardOverview';
import { ScreenTimeManager } from './components/ScreenTimeManager';
import { AppLimiter } from './components/AppLimiter';
import { WebFilter } from './components/WebFilter';
import { LocationSafeZones } from './components/LocationSafeZones';
import { AlertsAndApprovals } from './components/AlertsAndApprovals';
import { ChildDeviceSimulator } from './components/ChildDeviceSimulator';
import { ConnectionGuideModal } from './components/ConnectionGuideModal';
import { AddChildModal } from './components/AddChildModal';
import { EmptyState } from './components/EmptyState';
import { CompanionDeviceAudit } from './components/CompanionDeviceAudit';
import {
  LayoutDashboard,
  Clock,
  Gamepad2,
  Globe,
  MapPin,
  Bell,
  Smartphone,
  BookOpen,
  RotateCcw,
  ShieldCheck,
  Cpu,
  Package,
} from 'lucide-react';

export default function App() {
  // Ensure legacy mock data is cleared from localStorage
  if (typeof window !== 'undefined' && localStorage.getItem('familyguard_cleaned_v2') !== 'true') {
    localStorage.removeItem('familyguard_children');
    localStorage.removeItem('familyguard_apps');
    localStorage.removeItem('familyguard_webfilters');
    localStorage.removeItem('familyguard_schedules');
    localStorage.removeItem('familyguard_safezones');
    localStorage.removeItem('familyguard_alerts');
    localStorage.removeItem('familyguard_requests');
    localStorage.removeItem('familyguard_sync_history');
    localStorage.setItem('familyguard_cleaned_v2', 'true');
  }

  // Persistence state
  const [childrenList, setChildrenList] = useState<ChildProfile[]>(() => {
    const saved = localStorage.getItem('familyguard_children');
    return saved ? JSON.parse(saved) : INITIAL_CHILDREN;
  });

  const [activeChildId, setActiveChildId] = useState<string>(() => {
    return childrenList[0]?.id || '';
  });

  const [appsState, setAppsState] = useState<Record<string, AppLimit[]>>(() => {
    const saved = localStorage.getItem('familyguard_apps');
    return saved ? JSON.parse(saved) : INITIAL_APPS;
  });

  const [webFiltersState, setWebFiltersState] = useState<Record<string, WebFilterSettings>>(() => {
    const saved = localStorage.getItem('familyguard_webfilters');
    return saved ? JSON.parse(saved) : INITIAL_WEB_FILTERS;
  });

  const [schedulesState, setSchedulesState] = useState<Record<string, ScheduleSettings>>(() => {
    const saved = localStorage.getItem('familyguard_schedules');
    return saved ? JSON.parse(saved) : INITIAL_SCHEDULES;
  });

  const [safeZones, setSafeZones] = useState<SafeZone[]>(() => {
    const saved = localStorage.getItem('familyguard_safezones');
    return saved ? JSON.parse(saved) : INITIAL_SAFE_ZONES;
  });

  const [alerts, setAlerts] = useState<ActivityAlert[]>(() => {
    const saved = localStorage.getItem('familyguard_alerts');
    return saved ? JSON.parse(saved) : INITIAL_ALERTS;
  });

  const [timeRequests, setTimeRequests] = useState<TimeRequest[]>(() => {
    const saved = localStorage.getItem('familyguard_requests');
    return saved ? JSON.parse(saved) : INITIAL_TIME_REQUESTS;
  });

  const [syncHistory, setSyncHistory] = useState<RemotePushSyncEvent[]>(() => {
    const saved = localStorage.getItem('familyguard_sync_history');
    return saved ? JSON.parse(saved) : INITIAL_SYNC_HISTORY;
  });

  // Navigation & Modals
  const [activeTab, setActiveTab] = useState<'overview' | 'screentime' | 'apps' | 'webfilter' | 'location' | 'alerts' | 'diagnostics'>('overview');
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);
  const [isPRDOpen, setIsPRDOpen] = useState(false);
  const [prdInitialTab, setPrdInitialTab] = useState<'prd' | 'api' | 'android' | 'tester' | 'apk'>('prd');
  const [isAddChildOpen, setIsAddChildOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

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

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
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
      localStorage.setItem('familyguard_cleaned_v2', 'true');
      setChildrenList([]);
      setActiveChildId('');
      setAppsState({});
      setWebFiltersState({});
      setSchedulesState({});
      setSafeZones([]);
      setAlerts([]);
      setTimeRequests([]);
      setSyncHistory([]);
      showToast('All local data wiped. System is clean.');
    }
  };

  // Current active Child
  const activeChild = childrenList.find((c) => c.id === activeChildId) || childrenList[0];
  const activeApps = activeChild ? appsState[activeChild.id] || [] : [];
  const activeWebFilter = activeChild ? webFiltersState[activeChild.id] || createDefaultWebFilter() : createDefaultWebFilter();
  const activeSchedule = activeChild ? schedulesState[activeChild.id] || createDefaultSchedule() : createDefaultSchedule();

  // Record and dispatch FCM Remote Push Sync event
  const dispatchFcmPolicySync = (
    childId: string,
    policyCategory: RemotePushSyncEvent['policyCategory'],
    policyChange: string,
    payloadSummary?: string,
    options?: { forceDeliver?: boolean; keepPending?: boolean }
  ) => {
    const targetChild = childrenList.find((c) => c.id === childId);
    const timestamp = new Date().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const eventId = `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const fcmMessageId = `fcm-${Math.random().toString(36).slice(2, 10)}`;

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

    const canDeliverNow =
      options?.forceDeliver ||
      (!options?.keepPending &&
        (targetChild ? targetChild.isOnline && !targetChild.isInternetPaused : true));

    if (canDeliverNow) {
      const latency = 110 + Math.floor(Math.random() * 240);
      setTimeout(() => {
        setSyncHistory((prev) =>
          prev.map((evt) =>
            evt.id === eventId
              ? { ...evt, status: 'Success', deliveryLatencyMs: latency }
              : evt
          )
        );
      }, 900);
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
      nextState ? `Internet PAUSED on ${target.name}'s device` : `Internet RESUMED for ${target.name}`
    );
    playChime('success');

    dispatchFcmPolicySync(
      childId,
      'Network',
      nextState ? 'Internet access paused immediately' : 'Internet access resumed',
      JSON.stringify({ type: 'POLICY_NETWORK', internet_paused: nextState, priority: 'high' }),
      { forceDeliver: target.isOnline }
    );

    // If internet was just resumed, flush any queued Pending FCM sync events for this device
    if (!nextState && target.isOnline) {
      setTimeout(() => {
        setSyncHistory((prev) =>
          prev.map((evt) =>
            evt.childId === childId && evt.status === 'Pending'
              ? { ...evt, status: 'Success', deliveryLatencyMs: 185 }
              : evt
          )
        );
      }, 1100);
    }
  };

  const handleToggleBedtime = (childId: string) => {
    const target = childrenList.find((c) => c.id === childId);
    if (!target) return;
    const nextState = !target.isBedtimeActive;

    setChildrenList((prev) =>
      prev.map((c) => (c.id === childId ? { ...c, isBedtimeActive: nextState } : c))
    );

    showToast(
      nextState ? `Bedtime locked on ${target.name}'s device` : `Bedtime unlocked for ${target.name}`
    );
    playChime('success');

    dispatchFcmPolicySync(
      childId,
      'Bedtime',
      nextState ? 'Bedtime lockout activated immediately' : 'Bedtime lockout deactivated',
      JSON.stringify({ type: 'POLICY_BEDTIME', bedtime_active: nextState })
    );
  };

  const handleAddBonusMinutes = (childId: string, minutes: number) => {
    const target = childrenList.find((c) => c.id === childId);
    if (!target) return;
    const newLimit = target.dailyLimitMinutes + minutes;

    setChildrenList((prev) =>
      prev.map((c) => (c.id === childId ? { ...c, dailyLimitMinutes: newLimit } : c))
    );

    showToast(`Granted +${minutes}m bonus screen time to ${target.name}!`);
    playChime('success');

    dispatchFcmPolicySync(
      childId,
      'Screen Time',
      `Granted +${minutes}m bonus time (new daily limit: ${newLimit}m)`,
      JSON.stringify({ type: 'POLICY_SCREEN_TIME', bonus_minutes: minutes, daily_limit: newLimit })
    );
  };

  const handleUpdateSchedule = (childId: string, updated: ScheduleSettings) => {
    setSchedulesState((prev) => ({ ...prev, [childId]: updated }));
    setChildrenList((prev) =>
      prev.map((c) => (c.id === childId ? { ...c, dailyLimitMinutes: updated.weekdayLimitMinutes } : c))
    );
    showToast('Schedule policies updated and pushed to device!');
    playChime('success');

    const bedtimeSummary = updated.bedtimeEnabled
      ? `Bedtime ${updated.bedtimeStart}–${updated.bedtimeEnd}`
      : 'Bedtime disabled';
    dispatchFcmPolicySync(
      childId,
      'Bedtime',
      `Schedule updated: ${bedtimeSummary}, Weekday limit ${updated.weekdayLimitMinutes}m`,
      JSON.stringify({
        type: 'POLICY_SCHEDULE',
        bedtime_enabled: updated.bedtimeEnabled,
        bedtime_start: updated.bedtimeStart,
        bedtime_end: updated.bedtimeEnd,
        weekday_limit_min: updated.weekdayLimitMinutes,
      })
    );
  };

  const handleUpdateAppLimit = (childId: string, appId: string, status: AppLimit['status'], limitMinutes: number) => {
    const targetApp = (appsState[childId] || []).find((a) => a.id === appId);
    setAppsState((prev) => {
      const current = prev[childId] || [];
      const updated = current.map((a) => (a.id === appId ? { ...a, status, dailyLimitMinutes: limitMinutes } : a));
      return { ...prev, [childId]: updated };
    });
    showToast('App policy updated.');

    const appLabel = targetApp ? targetApp.name : appId;
    const statusLabel =
      status === 'limited'
        ? `limited to ${limitMinutes}m/day`
        : status.replace('_', ' ');
    dispatchFcmPolicySync(
      childId,
      'App Limits',
      `App rule updated: ${appLabel} set to ${statusLabel}`,
      JSON.stringify({
        type: 'POLICY_APP_LIMIT',
        package: targetApp?.packageName || appId,
        status,
        daily_limit_min: limitMinutes,
      })
    );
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

    dispatchFcmPolicySync(
      childId,
      'App Limits',
      `Added app rule: ${newApp.name} (${newApp.status.replace('_', ' ')})`,
      JSON.stringify({
        type: 'POLICY_APP_ADD',
        package: newApp.packageName,
        status: newApp.status,
        daily_limit_min: newApp.dailyLimitMinutes,
      })
    );
  };

  const handleUpdateWebFilter = (childId: string, updated: WebFilterSettings) => {
    setWebFiltersState((prev) => ({ ...prev, [childId]: updated }));
    showToast('Web filter firewall rules updated and synced.');
    playChime('success');

    const activeFilters = [
      updated.safeSearch && 'SafeSearch',
      updated.youtubeRestricted && 'YouTube Restricted',
      updated.blockAdult && 'Adult',
      updated.blockGambling && 'Gambling',
      updated.blockViolence && 'Violence',
      updated.blockSocial && 'Social',
      updated.blockGaming && 'Gaming',
    ].filter(Boolean).length;

    dispatchFcmPolicySync(
      childId,
      'Web Filter',
      `Firewall rules synced (${activeFilters} protections, ${updated.customBlockedUrls.length} blocked domains)`,
      JSON.stringify({
        type: 'POLICY_WEB_FILTER',
        safe_search: updated.safeSearch,
        custom_blocked_count: updated.customBlockedUrls.length,
        custom_allowed_count: updated.customAllowedUrls.length,
      })
    );
  };

  const handleAddSafeZone = (newZone: SafeZone) => {
    setSafeZones((prev) => [newZone, ...prev]);
    showToast(`Safe zone "${newZone.name}" created!`);

    if (activeChild) {
      dispatchFcmPolicySync(
        activeChild.id,
        'Safe Zones',
        `Geofence added: "${newZone.name}" (${newZone.radiusMeters}m radius)`,
        JSON.stringify({
          type: 'POLICY_GEOFENCE_ADD',
          zone: newZone.name,
          lat: newZone.lat,
          lng: newZone.lng,
          radius_m: newZone.radiusMeters,
        })
      );
    }
  };

  const handleDeleteSafeZone = (zoneId: string) => {
    const removedZone = safeZones.find((z) => z.id === zoneId);
    setSafeZones((prev) => prev.filter((z) => z.id !== zoneId));
    showToast('Safe zone removed.');

    if (activeChild) {
      dispatchFcmPolicySync(
        activeChild.id,
        'Safe Zones',
        `Geofence removed: "${removedZone?.name || zoneId}"`,
        JSON.stringify({ type: 'POLICY_GEOFENCE_REMOVE', zone_id: zoneId })
      );
    }
  };

  const handleRefreshLocation = (childId: string) => {
    setChildrenList((prev) =>
      prev.map((c) => {
        if (c.id === childId) {
          return {
            ...c,
            location: {
              ...c.location,
              updatedTime: 'Just now',
              accuracyMeters: 6,
            },
          };
        }
        return c;
      })
    );
    showToast(`GPS location refreshed for ${activeChild?.name}!`);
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

  const handleRequestBonusTimeFromChild = (childId: string, appName: string, minutes: number, reason: string) => {
    const newReq: TimeRequest = {
      id: `req-${Date.now()}`,
      childId,
      appName,
      requestedMinutes: minutes,
      reason,
      timestamp: 'Just now',
      status: 'pending',
    };
    setTimeRequests((prev) => [newReq, ...prev]);
    showToast(`Incoming screen time request from ${activeChild?.name}!`);
    playChime('success');
  };

  const handleTriggerSos = (childId: string) => {
    setChildrenList((prev) =>
      prev.map((c) => {
        if (c.id === childId) {
          return {
            ...c,
            emergencySos: {
              active: true,
              timestamp: 'Just now',
              message: 'Emergency SOS Alert triggered by child',
              lat: c.location.lat,
              lng: c.location.lng,
            },
          };
        }
        return c;
      })
    );

    const sosAlert: ActivityAlert = {
      id: `alert-${Date.now()}`,
      childId,
      timestamp: 'Just now',
      type: 'sos',
      severity: 'danger',
      title: 'EMERGENCY SOS ALERT',
      details: `${activeChild?.name || 'Child'} triggered an emergency distress alert on ${activeChild?.deviceName || 'device'}!`,
    };
    setAlerts((prev) => [sosAlert, ...prev]);
    playChime('sos');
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
    showToast(`Child profile for ${newChild.name} created! Pairing PIN: ${newChild.pairingCode}`);

    dispatchFcmPolicySync(
      newChild.id,
      'Device Sync',
      `Device paired (${newChild.pairingCode}) & initial policy bundle pushed`,
      JSON.stringify({
        type: 'POLICY_BOOTSTRAP',
        pairing_code: newChild.pairingCode,
        device_model: newChild.deviceModel,
      }),
      { forceDeliver: true }
    );
  };

  const handleTriggerManualSync = (childId: string) => {
    const target = childrenList.find((c) => c.id === childId);
    if (!target) return;
    const sched = schedulesState[childId] || createDefaultSchedule();
    const appCount = (appsState[childId] || []).length;

    dispatchFcmPolicySync(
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
    showToast(`FCM silent policy push dispatched to ${target.deviceName}.`);
  };

  const handleRetrySync = (eventId: string) => {
    const targetEvt = syncHistory.find((e) => e.id === eventId);
    if (!targetEvt) return;
    const latency = 125 + Math.floor(Math.random() * 190);

    showToast(`Retrying FCM push ${targetEvt.fcmMessageId}...`);
    setTimeout(() => {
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
      showToast('FCM retry acknowledged by device!');
      playChime('success');
    }, 850);
  };

  const handleClearSyncHistory = (childId: string) => {
    setSyncHistory((prev) => prev.filter((e) => e.childId !== childId));
    showToast('Cleared FCM sync history for this device.');
  };

  const pendingRequestsCount = activeChild
    ? timeRequests.filter((r) => r.childId === activeChild.id && r.status === 'pending').length
    : 0;
  const hasActiveSos = Boolean(activeChild?.emergencySos?.active);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-teal-500 selection:text-slate-950">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 bg-slate-900 border border-emerald-500/50 text-white px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-2 text-xs font-semibold animate-in fade-in slide-in-from-top-3">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Global Navbar */}
      <Navbar
        childrenList={childrenList}
        activeChildId={activeChildId}
        onSelectChild={setActiveChildId}
        onOpenAddChild={() => setIsAddChildOpen(true)}
        onOpenSimulator={() => {
          if (childrenList.length === 0) {
            setIsAddChildOpen(true);
            showToast('Please pair or add a child profile first.');
          } else {
            setIsSimulatorOpen(true);
          }
        }}
        onOpenPRD={() => {
          setPrdInitialTab('prd');
          setIsPRDOpen(true);
        }}
        activeAlertCount={alerts.length}
        hasActiveSos={hasActiveSos}
        onDismissSos={handleDismissSos}
      />

      {/* Main App Container */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {childrenList.length === 0 ? (
          <EmptyState
            onOpenAddChild={() => setIsAddChildOpen(true)}
            onOpenPRD={() => {
              setPrdInitialTab('prd');
              setIsPRDOpen(true);
            }}
            onOpenApkBuilder={() => {
              setPrdInitialTab('apk');
              setIsPRDOpen(true);
            }}
          />
        ) : (
          <>
            {/* Navigation Tabs Bar */}
            <div className="flex items-center justify-between gap-2 p-1.5 bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto shadow-sm">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {[
                  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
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
                    badge: '10 Subsystems',
                    badgeColor: 'bg-teal-500/20 text-teal-300 border border-teal-500/30',
                  },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap ${
                        isActive
                          ? 'bg-slate-800 text-white shadow-sm ring-1 ring-slate-700 font-semibold'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${isActive ? 'text-teal-400' : 'text-slate-400'}`} />
                      <span>{tab.label}</span>
                      {tab.badge && (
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
                title="Wipe Local Data"
                className="p-2 text-slate-500 hover:text-rose-400 hover:bg-slate-850 rounded-xl transition-colors flex items-center gap-1 text-xs"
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
                  onOpenSimulator={() => setIsSimulatorOpen(true)}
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

      {/* Floating Bottom Action for Quick Testing */}
      <div className="fixed bottom-4 right-4 z-30 flex items-center gap-2 flex-wrap justify-end">
        <button
          onClick={() => {
            setPrdInitialTab('apk');
            setIsPRDOpen(true);
          }}
          className="bg-slate-900/90 backdrop-blur-md hover:bg-slate-800 text-emerald-300 hover:text-emerald-200 border border-emerald-500/30 px-3.5 py-2 rounded-2xl text-xs font-semibold shadow-lg transition-all flex items-center gap-1.5"
        >
          <Package className="w-4 h-4 text-emerald-400" />
          <span>Build Android APK</span>
        </button>

        <button
          onClick={() => {
            setPrdInitialTab('prd');
            setIsPRDOpen(true);
          }}
          className="bg-slate-900/90 backdrop-blur-md hover:bg-slate-850 text-slate-300 hover:text-white border border-slate-700 px-3.5 py-2 rounded-2xl text-xs font-semibold shadow-lg transition-all flex items-center gap-1.5"
        >
          <BookOpen className="w-4 h-4 text-emerald-400" />
          <span>PRD & Connection Guide</span>
        </button>

        <button
          onClick={() => {
            if (childrenList.length === 0) {
              setIsAddChildOpen(true);
              showToast('Please pair or add a child profile first.');
            } else {
              setIsSimulatorOpen(true);
            }
          }}
          className="bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-slate-950 font-bold px-4 py-2 rounded-2xl text-xs shadow-xl shadow-teal-500/20 transition-all flex items-center gap-2 hover:scale-105 active:scale-95"
        >
          <Smartphone className="w-4 h-4" />
          <span>Launch Child Phone Simulator</span>
        </button>
      </div>

      {/* Modals */}
      <ChildDeviceSimulator
        isOpen={isSimulatorOpen}
        onClose={() => setIsSimulatorOpen(false)}
        child={activeChild}
        apps={activeApps}
        webFilter={activeWebFilter}
        schedule={activeSchedule}
        onRequestBonusTime={handleRequestBonusTimeFromChild}
        onTriggerSos={handleTriggerSos}
      />

      <ConnectionGuideModal
        isOpen={isPRDOpen}
        onClose={() => setIsPRDOpen(false)}
        pairingCode={activeChild?.pairingCode || 'FG-PAIR'}
        childName={activeChild?.name || 'New Device'}
        initialTab={prdInitialTab}
      />

      <AddChildModal
        isOpen={isAddChildOpen}
        onClose={() => setIsAddChildOpen(false)}
        onAddChild={handleAddChild}
      />
    </div>
  );
}
