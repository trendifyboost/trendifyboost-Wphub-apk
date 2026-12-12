/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from './firebase';
import {
  ensureParentAccountDocs,
  loadParentChildrenFromFirestore,
  saveChildToFirestore,
  loadSafeZonesFromFirestore,
  saveSafeZoneToFirestore,
  deleteSafeZoneFromFirestore,
} from './lib/firestoreSync';
import { useBackend } from './hooks/useBackend';
import { usePolicyPush } from './hooks/usePolicyPush';
import { attachServerPairingCode } from './lib/pairing';
import { mergeTelemetry } from './lib/telemetry';
import { api, ApiClientError, describeApiError } from './lib/apiClient';
import { buildDeviceActivityAndSyncCsv, downloadCsvFile } from './lib/csvExport';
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
import { AndroidApkBuilder, loadHostedApkUrl } from './components/AndroidApkBuilder';
import { ParentLoginScreen, type AuthenticatedParent } from './components/ParentLoginScreen';
import { ChildConnectLinkModal } from './components/ChildConnectLinkModal';
import { ChildCompanionPortal, loadStoredChildCompanion } from './components/ChildCompanionPortal';
import type { RemoteCommandAction, RemoteCommandPayload, ServerChildView } from '../shared/api';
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
  Menu,
  ChevronRight,
  ShieldCheck,
  LogOut,
} from 'lucide-react';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'warning' | 'info';
  undoLabel?: string;
  onUndo?: () => void;
  durationMs: number;
}

function serverChildToProfile(sv: ServerChildView): ChildProfile {
  return {
    id: sv.childId,
    name: sv.name,
    age: 10,
    grade: 'Connected Child',
    avatar: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(sv.name)}&backgroundColor=0f766e`,
    deviceName: sv.deviceName || 'Child Device',
    deviceModel: sv.deviceModel || 'Connected Device',
    osVersion: sv.osVersion || 'Android / Web',
    batteryLevel: sv.batteryLevel ?? 0,
    isCharging: sv.isCharging ?? false,
    isOnline: sv.isOnline,
    lastSeen: sv.isOnline ? 'Online now' : sv.paired ? 'Connected (Standby)' : 'Not paired yet',
    screenTimeTodayMinutes: sv.screenTimeMinutes ?? 0,
    dailyLimitMinutes: 180,
    isInternetPaused: false,
    isBedtimeActive: false,
    currentStatus: sv.isOnline ? 'in_safe_zone' : 'offline',
    location: sv.location
      ? {
          lat: sv.location.lat,
          lng: sv.location.lng,
          address: sv.location.address ?? `${sv.location.lat.toFixed(4)}, ${sv.location.lng.toFixed(4)}`,
          updatedTime: sv.location.at,
          accuracyMeters: sv.location.accuracyMeters,
        }
      : {
          lat: 0,
          lng: 0,
          address: 'Awaiting GPS telemetry',
          updatedTime: 'Not reported yet',
          accuracyMeters: 0,
        },
    pairingCode: sv.pairingCode ?? '',
    pairingCodeExpiresAt: sv.pairingCodeExpiresAt ?? undefined,
    pairingStatus: 'registered',
    permissionStates: sv.permissionStates ?? undefined,
  };
}

export default function App() {
  const publicUrl = typeof window !== 'undefined' ? window.location.origin : '';

  // Detect Child Device Enrollment / Companion Mode from URL query params
  const [childMode, setChildMode] = useState<{
    active: boolean;
    pairingCode: string;
    childId?: string;
    guardianEmail?: string;
  }>(() => {
    if (typeof window === 'undefined') return { active: false, pairingCode: '' };
    const params = new URLSearchParams(window.location.search);
    const connectCode = (params.get('connect') || '').replace(/\D/g, '').slice(0, 6);
    if (connectCode.length > 0) {
      return {
        active: true,
        pairingCode: connectCode,
        childId: params.get('child') || undefined,
        guardianEmail: params.get('guardian') || undefined,
      };
    }
    if (params.get('companion') === '1' && loadStoredChildCompanion()) {
      return { active: true, pairingCode: '' };
    }
    return { active: false, pairingCode: '' };
  });

  // Parent Account Auth (Firebase Gmail/Google Auth + Server Username/Password Auth)
  const [parentAccount, setParentAccount] = useState<AuthenticatedParent | null>(null);
  const [authReady, setAuthReady] = useState(false);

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
  const [isConnectLinkOpen, setIsConnectLinkOpen] = useState(false);
  const [isMoreDrawerOpen, setIsMoreDrawerOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [hostedApkUrl, setHostedApkUrl] = useState<string>(() => loadHostedApkUrl());
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const resetConfirmTimerRef = useRef<number | null>(null);
  const lastSosAtRef = useRef<string | null>(null);

  const backend = useBackend(parentAccount?.id);

  // Subscribe to Firebase Auth state for Gmail / Google Sign-In persistence
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setParentAccount({
          id: user.uid,
          displayName: user.displayName || user.email?.split('@')[0] || 'Parent',
          email: user.email || '',
          username: user.email || user.uid,
          provider: 'google',
          photoURL: user.photoURL,
        });
      } else {
        setParentAccount((prev) => (prev?.provider === 'password' ? prev : null));
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Hydrate parent's children & safe zones from Firestore (Google) or Server (Password)
  useEffect(() => {
    if (!parentAccount || childMode.active) return;
    let cancelled = false;

    const hydrateAccount = async () => {
      try {
        if (parentAccount.provider === 'google') {
          await ensureParentAccountDocs({
            uid: parentAccount.id,
            displayName: parentAccount.displayName,
            email: parentAccount.email || `${parentAccount.id}@familyguard.local`,
            authProvider: 'google',
          });

          const [cloudChildren, cloudZones] = await Promise.all([
            loadParentChildrenFromFirestore(parentAccount.id),
            loadSafeZonesFromFirestore(parentAccount.id),
          ]);

          if (cancelled) return;

          if (cloudChildren.length > 0) {
            setChildrenList((prev) => {
              const byId = new Map(prev.map((c) => [c.id, c]));
              for (const cc of cloudChildren) {
                if (!byId.has(cc.id)) byId.set(cc.id, cc);
              }
              return Array.from(byId.values());
            });
            setActiveChildId((prev) => prev || cloudChildren[0].id);
          }
          if (cloudZones.length > 0) {
            setSafeZones((prev) => {
              const byId = new Map(prev.map((z) => [z.id, z]));
              for (const cz of cloudZones) {
                if (!byId.has(cz.id)) byId.set(cz.id, cz);
              }
              return Array.from(byId.values());
            });
          }
        }

        // Also pull any children registered on server under this ownerId (enables cross-device access for both auth modes)
        const { children: serverOwned } = await api.listChildren(parentAccount.id);
        if (!cancelled && serverOwned.length > 0) {
          setChildrenList((prev) => {
            const byId = new Map(prev.map((c) => [c.id, c]));
            for (const sv of serverOwned) {
              if (!byId.has(sv.childId)) {
                byId.set(sv.childId, serverChildToProfile(sv));
              }
            }
            return Array.from(byId.values());
          });
          setActiveChildId((prev) => prev || serverOwned[0].childId);
        }
      } catch {
        // Non-fatal; local state + live backend sync remain active
      }
    };

    void hydrateAccount();
    return () => {
      cancelled = true;
    };
  }, [parentAccount, childMode.active]);

  const persistChildCloud = (child: ChildProfile, isPairedOverride?: boolean) => {
    if (!parentAccount || parentAccount.provider !== 'google') return;
    const isPaired = isPairedOverride ?? Boolean(backend.serverChildren[child.id]?.paired);
    void saveChildToFirestore(parentAccount.id, child, isPaired).catch(() => undefined);
  };

  const handleSignOut = async () => {
    setIsMoreDrawerOpen(false);
    if (parentAccount?.provider === 'google') {
      await signOut(auth).catch(() => undefined);
    } else if (parentAccount?.sessionToken) {
      await api.logoutParent(parentAccount.sessionToken).catch(() => undefined);
    }
    setParentAccount(null);
  };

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
      if (resetConfirmTimerRef.current !== null) {
        window.clearTimeout(resetConfirmTimerRef.current);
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

  // Wipe all data on user demand (two-tap inline confirmation, no browser popup)
  const handleResetAllData = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      if (resetConfirmTimerRef.current !== null) {
        window.clearTimeout(resetConfirmTimerRef.current);
      }
      resetConfirmTimerRef.current = window.setTimeout(() => {
        setConfirmReset(false);
        resetConfirmTimerRef.current = null;
      }, 4500);
      showToast('Tap Reset again within 4s to wipe all device profiles.', { tone: 'warning' });
      return;
    }
    setConfirmReset(false);
    setIsMoreDrawerOpen(false);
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

  // Live Emergency SOS alerts from connected child devices
  useEffect(() => {
    const sos = backend.latestSos;
    if (!sos || sos.triggeredAt === lastSosAtRef.current) return;
    lastSosAtRef.current = sos.triggeredAt;
    const target = childrenList.find((c) => c.id === sos.childId);
    const childLabel = target?.name || 'Child Device';
    const timeLabel = new Date(sos.triggeredAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    setChildrenList((prev) =>
      prev.map((c) =>
        c.id === sos.childId
          ? {
              ...c,
              emergencySos: {
                active: true,
                timestamp: timeLabel,
                message: sos.message,
                lat: sos.location?.lat ?? c.location.lat,
                lng: sos.location?.lng ?? c.location.lng,
              },
              location: sos.location
                ? {
                    ...c.location,
                    lat: sos.location.lat,
                    lng: sos.location.lng,
                    accuracyMeters: sos.location.accuracyMeters,
                    address:
                      sos.location.address ??
                      `${sos.location.lat.toFixed(4)}, ${sos.location.lng.toFixed(4)}`,
                    updatedTime: timeLabel,
                  }
                : c.location,
            }
          : c
      )
    );
    setAlerts((prev) => [
      {
        id: `sos-${Date.now()}`,
        childId: sos.childId,
        type: 'sos',
        title: `EMERGENCY SOS from ${childLabel}`,
        details: sos.message,
        timestamp: timeLabel,
        severity: 'danger',
      },
      ...prev,
    ]);
    playChime('sos');
    showToast(`EMERGENCY SOS triggered by ${childLabel}!`, { tone: 'warning', durationMs: 8000 });
  }, [backend.latestSos]);

  // Re-register local profiles the server has never seen (e.g. server state was reset)
  const syncedChildIds = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (backend.status !== 'online' || !parentAccount) return;
    for (const child of childrenList) {
      if (backend.serverChildren[child.id] || syncedChildIds.current.has(child.id)) continue;
      syncedChildIds.current.add(child.id);
      void attachServerPairingCode(child, parentAccount.id)
        .then((patch) => {
          setChildrenList((prev) => prev.map((c) => (c.id === child.id ? { ...c, ...patch } : c)));
        })
        .catch(() => {
          syncedChildIds.current.delete(child.id);
        });
    }
  }, [backend.status, backend.serverChildren, childrenList, parentAccount]);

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
    const updatedTarget = { ...target, isInternetPaused: nextState };
    setChildrenList((prev) =>
      prev.map((c) => (c.id === childId ? updatedTarget : c))
    );
    persistChildCloud(updatedTarget);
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

    const updatedTarget = { ...target, isBedtimeActive: nextLocked };
    setChildrenList((prev) =>
      prev.map((c) => (c.id === childId ? updatedTarget : c))
    );
    persistChildCloud(updatedTarget);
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

    const updatedTarget = { ...target, dailyLimitMinutes: newLimit };
    setChildrenList((prev) =>
      prev.map((c) => (c.id === childId ? updatedTarget : c))
    );
    persistChildCloud(updatedTarget);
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

  const handleToggleBlockDomain = (childId: string, rawDomain: string, block: boolean) => {
    const cleanDomain = rawDomain.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
    if (!cleanDomain) return;
    setWebFiltersState((prev) => {
      const current = prev[childId] || createDefaultWebFilter();
      const filtered = current.customBlockedUrls.filter((d) => d.toLowerCase() !== cleanDomain);
      const nextBlocked = block ? [cleanDomain, ...filtered] : filtered;
      return {
        ...prev,
        [childId]: { ...current, customBlockedUrls: nextBlocked },
      };
    });
    recordSyncEvent(
      childId,
      'Web Filter',
      block ? `Blocked domain ${cleanDomain} from Live Activity` : `Allowed domain ${cleanDomain}`,
      JSON.stringify({ type: 'POLICY_WEB_FILTER', domain: cleanDomain, blocked: block })
    );
    showToast(block ? `Blocked ${cleanDomain} on device firewall.` : `Unblocked ${cleanDomain}.`, {
      tone: block ? 'warning' : 'success',
    });
    playChime('success');
  };

  const handleQuickAppLimit = (
    childId: string,
    packageName: string,
    appName: string,
    status: AppLimit['status'],
    limitMinutes: number
  ) => {
    setAppsState((prev) => {
      const current = prev[childId] || [];
      const existingIdx = current.findIndex(
        (a) => a.packageName.toLowerCase() === packageName.toLowerCase()
      );
      const nextApps =
        existingIdx >= 0
          ? current.map((a, idx) =>
              idx === existingIdx ? { ...a, status, dailyLimitMinutes: limitMinutes } : a
            )
          : [
              {
                id: `app-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                name: appName || packageName,
                packageName,
                category: 'utility' as const,
                iconName: 'Smartphone',
                dailyLimitMinutes: limitMinutes,
                usedMinutesToday: 0,
                status,
              },
              ...current,
            ];
      return { ...prev, [childId]: nextApps };
    });
    recordSyncEvent(
      childId,
      'App Limits',
      status === 'blocked'
        ? `Blocked app ${appName}`
        : `Set ${limitMinutes}m daily limit for ${appName}`,
      JSON.stringify({ type: 'POLICY_APP_LIMIT', packageName, status, limitMinutes })
    );
    showToast(
      status === 'blocked'
        ? `${appName} blocked on child device.`
        : `${appName} limited to ${limitMinutes}m/day.`,
      { tone: status === 'blocked' ? 'warning' : 'success' }
    );
    playChime('success');
  };

  const handleExportFullActivityCsv = (child: ChildProfile) => {
    const childSync = syncHistory.filter((e) => e.childId === child.id);
    const childCommands = backend.serverCommands[child.id] ?? [];
    const { filename, headers, rows } = buildDeviceActivityAndSyncCsv({
      child,
      syncEvents: childSync,
      alerts,
      timeRequests,
      remoteCommands: childCommands,
    });
    downloadCsvFile(filename, headers, rows);
    showToast(`Exported full activity & sync CSV for ${child.name}.`);
  };

  const handleAddSafeZone = (newZone: SafeZone) => {
    setSafeZones((prev) => [newZone, ...prev]);
    if (parentAccount?.provider === 'google') {
      void saveSafeZoneToFirestore(parentAccount.id, newZone).catch(() => undefined);
    }
    showToast(`Safe zone "${newZone.name}" created!`);
  };

  const handleDeleteSafeZone = (zoneId: string) => {
    setSafeZones((prev) => prev.filter((z) => z.id !== zoneId));
    if (parentAccount?.provider === 'google') {
      void deleteSafeZoneFromFirestore(parentAccount.id, zoneId).catch(() => undefined);
    }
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
    syncedChildIds.current.add(newChild.id);
    setChildrenList((prev) => [...prev, newChild]);
    setAppsState((prev) => ({ ...prev, [newChild.id]: [] }));
    setWebFiltersState((prev) => ({ ...prev, [newChild.id]: createDefaultWebFilter() }));
    setSchedulesState((prev) => ({ ...prev, [newChild.id]: createDefaultSchedule() }));
    setActiveChildId(newChild.id);
    persistChildCloud(newChild, false);
    showToast(`Child profile for ${newChild.name} saved. Generating unique URL & QR code...`);

    void attachServerPairingCode(newChild, parentAccount?.id)
      .then((patch) => {
        const patched = { ...newChild, ...patch };
        setChildrenList((prev) => prev.map((c) => (c.id === newChild.id ? { ...c, ...patch } : c)));
        persistChildCloud(patched, false);
        void backend.refresh();
        showToast(`Unique URL & QR ready for ${newChild.name} (code ${patch.pairingCode})`);
        playChime('success');
        setIsConnectLinkOpen(true);
      })
      .catch((error) => {
        syncedChildIds.current.delete(newChild.id);
        setChildrenList((prev) =>
          prev.map((c) =>
            c.id === newChild.id
              ? { ...c, pairingStatus: 'local', pairingWarning: describeApiError(error) }
              : c
          )
        );
        showToast(`Saved locally. ${describeApiError(error)}`, { tone: 'warning' });
      });
  };

  const handleRegeneratePairingCode = async (childId: string): Promise<string> => {
    try {
      const info = await api.regeneratePairingCode(childId);
      setChildrenList((prev) =>
        prev.map((c) => {
          if (c.id !== childId) return c;
          const updated: ChildProfile = {
            ...c,
            pairingCode: info.pairingCode,
            pairingCodeExpiresAt: info.expiresAt,
            pairingStatus: 'registered',
            pairingWarning: undefined,
          };
          persistChildCloud(updated, false);
          return updated;
        })
      );
      void backend.refresh();
      const minutes = Math.max(1, Math.round(info.ttlSeconds / 60));
      showToast(`New link & code generated: ${info.pairingCode} (valid ${minutes} min)`);
      return info.pairingCode;
    } catch (error) {
      // Auto-recover if server state was reset (e.g. cold restart)
      if (error instanceof ApiClientError && error.code === 'unknown_child') {
        const target = childrenList.find((c) => c.id === childId);
        if (target) {
          const patch = await attachServerPairingCode(target, parentAccount?.id);
          syncedChildIds.current.add(childId);
          const updated = { ...target, ...patch };
          setChildrenList((prev) => prev.map((c) => (c.id === childId ? updated : c)));
          persistChildCloud(updated, false);
          void backend.refresh();
          showToast(`Re-registered on server. New pairing code: ${patch.pairingCode}`);
          return patch.pairingCode ?? '';
        }
      }
      const message = describeApiError(error);
      showToast(message, { tone: 'warning' });
      throw error;
    }
  };

  const handleUnpairDevice = async (childId: string): Promise<void> => {
    try {
      const info = await api.unpairChild(childId);
      setChildrenList((prev) =>
        prev.map((c) =>
          c.id === childId
            ? {
                ...c,
                isOnline: false,
                currentStatus: 'offline',
                lastSeen: 'Unpaired',
                pairingCode: info.pairingCode,
                pairingCodeExpiresAt: info.expiresAt,
                pairingStatus: 'registered',
                pairingWarning: undefined,
              }
            : c
        )
      );
      void backend.refresh();
      showToast(`Device unpaired. New pairing code: ${info.pairingCode}`, { tone: 'info' });
    } catch (error) {
      showToast(describeApiError(error), { tone: 'warning' });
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

  const fetchCommandsForChild = async (childId: string, options?: { silent?: boolean }) => {
    if (!childId) return;
    const silent = options?.silent ?? false;
    if (!silent) setIsLoadingCommands(true);
    try {
      const result = await api.listCommands(childId);
      backend.setChildCommands(childId, result.commands);
    } catch (error) {
      if (error instanceof ApiClientError && error.code === 'unknown_child') {
        backend.setChildCommands(childId, []);
      } else if (!silent) {
        showToast(describeApiError(error), { tone: 'warning' });
      }
    } finally {
      if (!silent) setIsLoadingCommands(false);
    }
  };

  useEffect(() => {
    if (!activeChild?.id) return;
    void fetchCommandsForChild(activeChild.id, { silent: activeTab !== 'remote' });
  }, [activeChild?.id, backend.status, activeTab]);

  // Keep Command Queue and Screen Mirroring frame synced while on Remote Control tab
  useEffect(() => {
    if (!activeChild?.id || activeTab !== 'remote') return;
    const childId = activeChild.id;
    void api
      .getScreenFrame(childId)
      .then((res) => {
        backend.setChildScreenFrame(childId, res.frame);
      })
      .catch(() => undefined);

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchCommandsForChild(childId, { silent: true });
      }
    }, 6000);
    return () => window.clearInterval(timer);
  }, [activeChild?.id, activeTab]);

  const ensureChildRegisteredOnServer = async (child: ChildProfile): Promise<void> => {
    try {
      await api.childStatus(child.id);
    } catch {
      await api.registerChild({
        childId: child.id,
        ownerId: parentAccount?.id,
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
        playChime('success');
        showToast(`GPS ping queued for ${target.name}'s device.`, { tone: 'info' });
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
      } else if (action === 'request_screen_mirror') {
        playChime('success');
        showToast(`Screen mirroring consent prompt sent to ${target.name}.`, { tone: 'info' });
      } else if (action === 'stop_screen_mirror') {
        backend.setChildScreenFrame(childId, null);
        showToast(`Screen mirroring stopped for ${target.name}.`, { tone: 'info' });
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

  // Route 1: Child Device Enrollment / Permanent Live Companion Mode (no parent login needed)
  if (childMode.active) {
    return (
      <ChildCompanionPortal
        initialPairingCode={childMode.pairingCode}
        initialChildId={childMode.childId}
        guardianEmail={childMode.guardianEmail}
        onExitToParentLogin={() => {
          setChildMode({ active: false, pairingCode: '' });
          window.history.replaceState({}, '', `${window.location.origin}/`);
        }}
      />
    );
  }

  // Route 2: Initializing Parent Auth Session
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center shadow-lg shadow-teal-500/20 animate-pulse">
            <ShieldCheck className="w-6 h-6 text-slate-950" />
          </div>
          <p className="text-sm font-semibold text-slate-300">Loading FamilyGuard Parent Portal...</p>
        </div>
      </div>
    );
  }

  // Route 3: Parent Account Login (Gmail / Google Sign-In + Username/Password)
  if (!parentAccount) {
    return (
      <ParentLoginScreen
        onAuthenticated={(parent) => setParentAccount(parent)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-teal-500 selection:text-slate-950">
      {/* Actionable Toast Notification with Undo Support */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className={`fixed top-16 inset-x-3 sm:inset-x-auto sm:top-20 sm:right-6 z-50 sm:max-w-md bg-slate-900/95 backdrop-blur-md text-white pl-3.5 pr-2.5 py-2.5 rounded-2xl shadow-2xl border flex items-center gap-3 text-xs font-medium ${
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
          <span className="leading-snug flex-1">{toast.message}</span>

          {toast.onUndo && (
            <button
              type="button"
              onClick={() => {
                const undoFn = toast.onUndo;
                dismissToast();
                undoFn?.();
              }}
              className="ml-1 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 font-semibold text-xs inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>{toast.undoLabel || 'Undo'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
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
        hasActiveSos={hasActiveSos}
        onDismissSos={handleDismissSos}
        parentAccount={parentAccount}
        onSignOut={() => void handleSignOut()}
      />

      {/* Main App Container */}
      <div className="flex-1 min-w-0 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-28 md:pb-12 space-y-5 sm:space-y-6 overflow-x-clip">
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
            {/* Desktop Navigation Tabs Bar (Mobile uses fixed bottom tab bar + More sheet) */}
            <div className="hidden md:flex items-center justify-between gap-2 p-1.5 bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto no-scrollbar shadow-sm">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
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
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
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

              {/* Reset Data Button (two-tap confirmation) */}
              <button
                onClick={handleResetAllData}
                title="Wipe All Data"
                className={`px-2.5 py-2 rounded-xl transition-colors flex items-center gap-1.5 text-xs shrink-0 ${
                  confirmReset
                    ? 'bg-rose-500 text-slate-950 font-bold'
                    : 'text-slate-500 hover:text-rose-400 hover:bg-slate-800'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{confirmReset ? 'Confirm Wipe?' : 'Reset'}</span>
              </button>
            </div>

            {/* Tab Content Render */}
            <main>
              <MotionConfig reducedMotion="user">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${activeTab}-${activeChild?.id ?? 'none'}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  >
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
                  isPaired={Boolean(backend.serverChildren[activeChild.id]?.paired)}
                  onRegeneratePairingCode={handleRegeneratePairingCode}
                  onUnpairDevice={handleUnpairDevice}
                  onOpenConnectLink={() => setIsConnectLinkOpen(true)}
                />
              )}

              {activeTab === 'remote' && activeChild && (
                <RemoteControlPanel
                  child={activeChild}
                  isPaired={Boolean(backend.serverChildren[activeChild.id]?.paired)}
                  commands={activeChildCommands}
                  screenFrame={backend.screenFrames[activeChild.id] ?? null}
                  apps={activeApps}
                  webFilter={activeWebFilter}
                  isLoading={isLoadingCommands}
                  serverOnline={backend.status !== 'offline'}
                  onDispatchCommand={handleDispatchRemoteCommand}
                  onCancelCommand={handleCancelRemoteCommand}
                  onRefreshCommands={async (id) => {
                    await Promise.all([backend.refresh(), fetchCommandsForChild(id)]);
                  }}
                  onToggleBlockDomain={handleToggleBlockDomain}
                  onQuickAppLimit={handleQuickAppLimit}
                  onExportFullActivityCsv={() => handleExportFullActivityCsv(activeChild)}
                  onNavigatePermissions={() => setActiveTab('diagnostics')}
                  onOpenConnectLink={() => setIsConnectLinkOpen(true)}
                  onOpenBuildApk={() => setActiveTab('apk')}
                  onOpenPRD={() => setIsPRDOpen(true)}
                />
              )}

              {activeTab === 'apk' && activeChild && (
                <AndroidApkBuilder
                  defaultPairingCode={activeChild.pairingCode || ''}
                  defaultChildName={activeChild.name}
                  hostedApkUrl={hostedApkUrl}
                  onHostedApkUrlChange={setHostedApkUrl}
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
                  onExportFullActivityCsv={() => handleExportFullActivityCsv(activeChild)}
                />
              )}

              {activeTab === 'diagnostics' && activeChild && (
                <CompanionDeviceAudit
                  child={activeChild}
                  syncHistory={syncHistory.filter((e) => e.childId === activeChild.id)}
                  alerts={alerts}
                  timeRequests={timeRequests}
                  remoteCommands={activeChildCommands}
                  onTriggerManualSync={handleTriggerManualSync}
                  onRetrySync={handleRetrySync}
                  onClearSyncHistory={handleClearSyncHistory}
                />
              )}
                  </motion.div>
                </AnimatePresence>
              </MotionConfig>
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

      {/* Mobile Fixed Bottom Tab Bar (Thumb-Zone Navigation) */}
      {childrenList.length > 0 && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 pb-safe"
        >
          <div className="grid grid-cols-5">
            {[
              { id: 'overview', label: 'Overview', icon: LayoutDashboard },
              {
                id: 'remote',
                label: 'Remote',
                icon: Radio,
                dot: pendingCommandsCount > 0,
              },
              { id: 'apk', label: 'APK', icon: Package },
              { id: 'location', label: 'Location', icon: MapPin },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id as typeof activeTab);
                    setIsMoreDrawerOpen(false);
                  }}
                  className={`min-h-[56px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors relative ${
                    isActive ? 'text-teal-400 font-semibold' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-5 h-5" />
                    {item.dot && (
                      <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-teal-400" />
                    )}
                  </div>
                  <span className="leading-none">{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setIsMoreDrawerOpen(true)}
              className={`min-h-[56px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors relative ${
                ['screentime', 'apps', 'webfilter', 'alerts', 'diagnostics'].includes(activeTab)
                  ? 'text-teal-400 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="relative">
                <Menu className="w-5 h-5" />
                {pendingRequestsCount > 0 && (
                  <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-amber-400" />
                )}
              </div>
              <span className="leading-none">More</span>
            </button>
          </div>
        </nav>
      )}

      {/* Mobile "More" Bottom Sheet Drawer */}
      {isMoreDrawerOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-end"
          onClick={() => setIsMoreDrawerOpen(false)}
        >
          <div
            className="w-full bg-slate-900 border-t border-slate-800 rounded-t-3xl p-4 pb-safe shadow-2xl space-y-2 max-h-[85dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1 pb-2 border-b border-slate-800">
              <span className="text-sm font-bold text-white">More Controls</span>
              <button
                type="button"
                onClick={() => setIsMoreDrawerOpen(false)}
                aria-label="Close menu"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              {[
                { id: 'screentime', label: 'Screen Time & Bedtime', icon: Clock },
                { id: 'apps', label: 'App Limits', icon: Gamepad2, badge: activeApps.length || undefined },
                { id: 'webfilter', label: 'Web Filtering', icon: Globe },
                {
                  id: 'alerts',
                  label: 'Alerts & Approvals',
                  icon: Bell,
                  badge: pendingRequestsCount > 0 ? `${pendingRequestsCount} Pending` : undefined,
                },
                { id: 'diagnostics', label: 'Permissions & Diagnostics', icon: Cpu },
              ].map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id as typeof activeTab);
                      setIsMoreDrawerOpen(false);
                    }}
                    className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-slate-800 text-white border border-teal-500/40'
                        : 'text-slate-200 hover:bg-slate-800/70 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${isActive ? 'text-teal-400' : 'text-slate-400'}`} />
                      <span>{item.label}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {item.badge !== undefined && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-700 text-teal-300">
                          {item.badge}
                        </span>
                      )}
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-800 space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsMoreDrawerOpen(false);
                  setIsPRDOpen(true);
                }}
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-sm font-medium text-slate-200 hover:bg-slate-800/70"
              >
                <div className="flex items-center gap-3">
                  <BookOpen className="w-4 h-4 text-emerald-400" />
                  <span>Connection Guide &amp; API Specs</span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500" />
              </button>

              <button
                type="button"
                onClick={handleResetAllData}
                className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-sm font-semibold transition-colors ${
                  confirmReset
                    ? 'bg-rose-500 text-slate-950'
                    : 'text-rose-400 hover:bg-rose-500/10'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>{confirmReset ? 'Tap Again to Wipe All Data' : 'Reset All Data'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-sm font-semibold text-slate-300 hover:text-white hover:bg-slate-800/70 transition-colors"
              >
                <LogOut className="w-4 h-4 text-slate-400" />
                <span>Sign Out ({parentAccount.displayName.split(' ')[0]})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Bottom-Right Guide Shortcut (Desktop Only) */}
      <div className="hidden md:flex fixed bottom-4 right-4 z-30 items-center gap-2">
        <button
          onClick={() => setIsPRDOpen(true)}
          className="min-h-[44px] bg-slate-900/90 backdrop-blur-md hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700 px-3.5 py-2 rounded-2xl text-xs font-semibold shadow-lg transition-all flex items-center gap-1.5 whitespace-nowrap"
        >
          <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Connection Guide &amp; API</span>
        </button>
      </div>

      {/* Standalone Android Companion Builder Modal (when opened from EmptyState) */}
      {isApkModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-5xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Package className="w-5 h-5 text-teal-400 shrink-0" />
                <h2 className="text-base font-bold text-white">Build Android Companion App</h2>
              </div>
              <button
                onClick={() => setIsApkModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-6 pb-safe overflow-y-auto">
              <AndroidApkBuilder
                defaultPairingCode={activeChild?.pairingCode || ''}
                defaultChildName={activeChild?.name || 'Child Device'}
                compact
                hostedApkUrl={hostedApkUrl}
                onHostedApkUrlChange={setHostedApkUrl}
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

      <ChildConnectLinkModal
        isOpen={isConnectLinkOpen}
        onClose={() => setIsConnectLinkOpen(false)}
        child={activeChild ?? null}
        isPaired={Boolean(activeChild && backend.serverChildren[activeChild.id]?.paired)}
        publicUrl={publicUrl}
        guardianEmail={parentAccount.email || parentAccount.username}
        hostedApkUrl={hostedApkUrl}
        onRegenerateCode={handleRegeneratePairingCode}
        onUnpairDevice={handleUnpairDevice}
        onCheckBindingStatus={async (childId) => {
          await backend.refresh();
          const status = await api.childStatus(childId);
          return Boolean(status.paired);
        }}
        onOpenBuildApk={() => {
          setIsConnectLinkOpen(false);
          setActiveTab('apk');
        }}
        onOpenChildEnrollmentPreview={(code) => {
          setChildMode({
            active: true,
            pairingCode: code,
            childId: activeChild?.id,
            guardianEmail: parentAccount.email || parentAccount.username,
          });
        }}
      />
    </div>
  );
}
