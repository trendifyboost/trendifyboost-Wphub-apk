import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  MapPin,
  Bell,
  Activity,
  Lock,
  WifiOff,
  Battery,
  BatteryCharging,
  CheckCircle2,
  AlertTriangle,
  Smartphone,
  Phone,
  Volume2,
  VolumeX,
  MessageSquare,
  ArrowLeft,
  ArrowRight,
  Radio,
  Clock,
  RefreshCw,
  Mic,
  Camera,
  Monitor,
  Video,
  X,
  Wrench,
  UserCheck,
  ImagePlus,
  Check,
} from 'lucide-react';
import { api, ApiClientError, describeApiError } from '../lib/apiClient';
import type { DevicePermissionStates, PolicyDto, RemoteCommandDto } from '../../shared/api';

export const CHILD_COMPANION_STORAGE_KEY = 'familyguard_child_companion_v1';

export type PermissionStateValue = 'granted' | 'denied' | 'on_demand' | 'unsupported';

export interface StoredChildCompanion {
  deviceToken: string;
  deviceUid: string;
  childId: string;
  childName: string;
  deviceName: string;
  guardianEmail?: string;
  avatarId?: string;
  avatarDataUrl?: string;
  birthYear?: number;
  birthMonth?: number;
  pairedAt: string;
  permissions: {
    location: PermissionStateValue;
    notifications: PermissionStateValue;
    microphone?: PermissionStateValue;
    camera?: PermissionStateValue;
    screenshot?: PermissionStateValue;
    screenRecord?: PermissionStateValue;
    remoteControl: true;
    telemetry: true;
  };
}

export function loadStoredChildCompanion(): StoredChildCompanion | null {
  try {
    const raw = localStorage.getItem(CHILD_COMPANION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredChildCompanion>;
    if (parsed.deviceToken && parsed.childId && parsed.deviceUid) {
      return parsed as StoredChildCompanion;
    }
    return null;
  } catch {
    return null;
  }
}

interface ChildCompanionPortalProps {
  initialPairingCode: string;
  initialChildId?: string;
  guardianEmail?: string;
  onExitToParentLogin: () => void;
}

interface BatterySnapshot {
  level: number;
  charging: boolean;
}

interface GeoSnapshot {
  lat: number;
  lng: number;
  accuracyMeters: number;
  updatedAt: string;
}

type WizardStep = 'consent' | 'code' | 'profile' | 'permissions' | 'reliability';

interface AvatarPreset {
  id: string;
  emoji: string;
  label: string;
  bgClass: string;
}

const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'grapes', emoji: '🍇', label: 'Grapes', bgClass: 'bg-sky-500/20 border-sky-400/40' },
  { id: 'apple', emoji: '🍎', label: 'Apple', bgClass: 'bg-fuchsia-500/20 border-fuchsia-400/40' },
  { id: 'pineapple', emoji: '🍍', label: 'Pineapple', bgClass: 'bg-emerald-500/20 border-emerald-400/40' },
  { id: 'pear', emoji: '🍐', label: 'Pear', bgClass: 'bg-amber-500/20 border-amber-400/40' },
  { id: 'tangerine', emoji: '🍊', label: 'Citrus', bgClass: 'bg-lime-500/20 border-lime-400/40' },
  { id: 'carrot', emoji: '🥕', label: 'Carrot', bgClass: 'bg-orange-500/20 border-orange-400/40' },
  { id: 'fox', emoji: '🦊', label: 'Fox', bgClass: 'bg-indigo-500/20 border-indigo-400/40' },
];

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const CURRENT_YEAR = new Date().getFullYear();
const BIRTH_YEARS = Array.from({ length: 18 }, (_, i) => CURRENT_YEAR - 3 - i);

function calculateAge(year: number, monthIndex: number): number {
  const now = new Date();
  let age = now.getFullYear() - year;
  if (now.getMonth() < monthIndex) age -= 1;
  return Math.max(1, age);
}

function getOrCreateDeviceUid(): string {
  const key = 'familyguard_device_uid_v1';
  const existing = localStorage.getItem(key);
  if (existing && existing.length >= 8) return existing;
  const generated = `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  localStorage.setItem(key, generated);
  return generated;
}

function detectDeviceName(): string {
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Android Phone (Web Companion)';
  if (/iPhone/i.test(ua)) return 'iPhone (Web Companion)';
  if (/iPad/i.test(ua)) return 'iPad (Web Companion)';
  return 'Child Device (Web Companion)';
}

function formatSpacedCode(code: string): string {
  const d = code.replace(/\D/g, '').slice(0, 6);
  if (d.length > 3) return `${d.slice(0, 3)} ${d.slice(3)}`;
  return d;
}

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({ checked, onChange, disabled, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-teal-500/50 ${
      checked
        ? 'bg-emerald-500 border-emerald-400'
        : 'bg-slate-800 border-slate-700'
    } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
  >
    <span
      className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-6' : 'translate-x-1'
      }`}
    />
  </button>
);

export const ChildCompanionPortal: React.FC<ChildCompanionPortalProps> = ({
  initialPairingCode,
  guardianEmail,
  onExitToParentLogin,
}) => {
  const [stored, setStored] = useState<StoredChildCompanion | null>(() => loadStoredChildCompanion());
  const [justCompletedSetup, setJustCompletedSetup] = useState(false);
  const [isFixModalOpen, setIsFixModalOpen] = useState(false);

  // Guided 4-step wizard state
  const [wizardStep, setWizardStep] = useState<WizardStep>('consent');
  const [consentChecked, setConsentChecked] = useState(false);

  // Step 2: Binding code & 3-second guardian confirmation modal
  const [pairingCode, setPairingCode] = useState(initialPairingCode.replace(/\D/g, '').slice(0, 6));
  const [validating, setValidating] = useState(false);
  const [validatedChildName, setValidatedChildName] = useState<string | null>(null);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [confirmCountdown, setConfirmCountdown] = useState(3);

  // Step 3: Edit Child's Profile
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>(AVATAR_PRESETS[0].id);
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string>('');
  const [profileName, setProfileName] = useState<string>('');
  const [deviceLabel, setDeviceLabel] = useState(() => detectDeviceName());
  const [birthYear, setBirthYear] = useState<number>(CURRENT_YEAR - 9);
  const [birthMonth, setBirthMonth] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Step 4: Categorized Permissions
  const [allowLocation, setAllowLocation] = useState(true);
  const [allowNotifications, setAllowNotifications] = useState(true);
  const [allowMicrophone, setAllowMicrophone] = useState(true);
  const [allowCamera, setAllowCamera] = useState(true);
  const [allowScreenshot, setAllowScreenshot] = useState(true);
  const [allowScreenRecord, setAllowScreenRecord] = useState(true);
  const [allowTelemetry, setAllowTelemetry] = useState(true);
  const [allowPermanentAccess, setAllowPermanentAccess] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [permBusy, setPermBusy] = useState<string | null>(null);

  // Live companion state
  const [policy, setPolicy] = useState<PolicyDto | null>(null);
  const [battery, setBattery] = useState<BatterySnapshot>({ level: 100, charging: false });
  const [geo, setGeo] = useState<GeoSnapshot | null>(null);
  const [geoStatus, setGeoStatus] = useState<'idle' | 'granted' | 'denied'>('idle');
  const [screenMinutes, setScreenMinutes] = useState(0);
  const [lastSyncTime, setLastSyncTime] = useState<string>('Connecting...');
  const [syncOnline, setSyncOnline] = useState(true);
  const [revokedReason, setRevokedReason] = useState<string | null>(null);
  const [sosSentAt, setSosSentAt] = useState<string | null>(null);
  const [sosBusy, setSosBusy] = useState(false);
  const [parentNotice, setParentNotice] = useState<{ title: string; body: string } | null>(null);
  const [alarmActive, setAlarmActive] = useState(false);
  const [recentActions, setRecentActions] = useState<string[]>([]);
  const [isMirroring, setIsMirroring] = useState(false);
  const [mirrorBusy, setMirrorBusy] = useState(false);
  const [mirrorConsentRequest, setMirrorConsentRequest] = useState<{ commandId?: string } | null>(null);
  const [mirrorError, setMirrorError] = useState<string | null>(null);

  const alarmTimerRef = useRef<number | null>(null);
  const alarmAudioRef = useRef<AudioContext | null>(null);
  const geoRef = useRef<GeoSnapshot | null>(null);
  const batteryRef = useRef<BatterySnapshot>({ level: 100, charging: false });
  const screenMinutesRef = useRef(0);
  const storedRef = useRef<StoredChildCompanion | null>(stored);
  const geoStatusRef = useRef<'idle' | 'granted' | 'denied'>(geoStatus);
  const isMirroringRef = useRef(false);
  const mirrorStreamRef = useRef<MediaStream | null>(null);
  const mirrorTimerRef = useRef<number | null>(null);
  const mirrorVideoRef = useRef<HTMLVideoElement | null>(null);
  const mirrorCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    geoRef.current = geo;
  }, [geo]);

  useEffect(() => {
    batteryRef.current = battery;
  }, [battery]);

  useEffect(() => {
    screenMinutesRef.current = screenMinutes;
  }, [screenMinutes]);

  useEffect(() => {
    storedRef.current = stored;
  }, [stored]);

  useEffect(() => {
    geoStatusRef.current = geoStatus;
  }, [geoStatus]);

  useEffect(() => {
    isMirroringRef.current = isMirroring;
  }, [isMirroring]);

  // 3-second deliberate countdown inside Guardian Confirmation modal
  useEffect(() => {
    if (!confirmModalOpen) return;
    setConfirmCountdown(3);
    const interval = window.setInterval(() => {
      setConfirmCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [confirmModalOpen]);

  // Validate 6-digit pairing code automatically when entered or loaded from URL
  useEffect(() => {
    if (stored || pairingCode.length !== 6) {
      setValidatedChildName(null);
      return;
    }
    let cancelled = false;
    setValidating(true);
    setEnrollError(null);
    api
      .validatePairingCode({ pairingCode })
      .then((res) => {
        if (!cancelled) {
          setValidatedChildName(res.childName);
          setProfileName((prev) => prev.trim() || res.childName);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setValidatedChildName(null);
          setEnrollError(describeApiError(err));
        }
      })
      .finally(() => {
        if (!cancelled) setValidating(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pairingCode, stored]);

  const stopAlarm = () => {
    setAlarmActive(false);
    if (alarmTimerRef.current !== null) {
      window.clearTimeout(alarmTimerRef.current);
      alarmTimerRef.current = null;
    }
    if (alarmAudioRef.current) {
      void alarmAudioRef.current.close().catch(() => undefined);
      alarmAudioRef.current = null;
    }
  };

  const triggerAlarm = (durationSec: number) => {
    stopAlarm();
    setAlarmActive(true);
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      alarmAudioRef.current = ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + Math.min(durationSec, 30));
    } catch {
      // Browser audio restriction until interaction
    }
    alarmTimerRef.current = window.setTimeout(() => {
      stopAlarm();
    }, Math.min(durationSec, 30) * 1000);
  };

  const requestGeoFix = (): Promise<GeoSnapshot | null> => {
    if (!('geolocation' in navigator)) return Promise.resolve(null);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const snap: GeoSnapshot = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracyMeters: Math.round(pos.coords.accuracy || 15),
            updatedAt: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
          };
          setGeo(snap);
          setGeoStatus('granted');
          resolve(snap);
        },
        () => {
          setGeoStatus('denied');
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
      );
    });
  };

  const requestMediaPermission = async (kind: 'audio' | 'video'): Promise<PermissionStateValue> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return 'unsupported';
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        kind === 'audio' ? { audio: true } : { video: true }
      );
      // Immediately release tracks after verifying permission — never capture silently in background
      stream.getTracks().forEach((track) => track.stop());
      return 'granted';
    } catch {
      return 'denied';
    }
  };

  const updateStoredPermission = (
    key: keyof StoredChildCompanion['permissions'],
    value: PermissionStateValue
  ) => {
    setStored((prev) => {
      if (!prev) return prev;
      const updated: StoredChildCompanion = {
        ...prev,
        permissions: {
          ...prev.permissions,
          [key]: value,
        },
      };
      localStorage.setItem(CHILD_COMPANION_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  const handleRecheckPermission = async (
    kind: 'microphone' | 'camera' | 'screenshot' | 'screenRecord' | 'location' | 'notifications'
  ) => {
    setPermBusy(kind);
    try {
      if (kind === 'microphone') {
        const res = await requestMediaPermission('audio');
        updateStoredPermission('microphone', res);
      } else if (kind === 'camera') {
        const res = await requestMediaPermission('video');
        updateStoredPermission('camera', res);
      } else if (kind === 'location') {
        const fix = await requestGeoFix();
        updateStoredPermission('location', fix ? 'granted' : 'denied');
      } else if (kind === 'notifications') {
        if (!('Notification' in window)) {
          updateStoredPermission('notifications', 'unsupported');
        } else {
          const perm = await Notification.requestPermission();
          updateStoredPermission('notifications', perm === 'granted' ? 'granted' : 'denied');
        }
      } else if (kind === 'screenshot' || kind === 'screenRecord') {
        if (!navigator.mediaDevices?.getDisplayMedia) {
          updateStoredPermission(kind, 'unsupported');
        } else {
          try {
            const stream = await navigator.mediaDevices.getDisplayMedia({
              video: true,
              audio: kind === 'screenRecord',
            });
            stream.getTracks().forEach((track) => track.stop());
            updateStoredPermission(kind, 'granted');
          } catch {
            updateStoredPermission(kind, 'denied');
          }
        }
      }
    } finally {
      setPermBusy(null);
    }
  };

  const handleAllowAllRuntimePermissions = async () => {
    setPermBusy('all');
    try {
      const fix = await requestGeoFix();
      updateStoredPermission('location', fix ? 'granted' : 'denied');

      if (!('Notification' in window)) {
        updateStoredPermission('notifications', 'unsupported');
      } else {
        try {
          const perm = await Notification.requestPermission();
          updateStoredPermission('notifications', perm === 'granted' ? 'granted' : 'denied');
        } catch {
          updateStoredPermission('notifications', 'denied');
        }
      }

      const camRes = await requestMediaPermission('video');
      updateStoredPermission('camera', camRes);

      const micRes = await requestMediaPermission('audio');
      updateStoredPermission('microphone', micRes);
    } finally {
      setPermBusy(null);
    }
  };

  const stopScreenMirroring = async (notifyServer = true) => {
    if (mirrorTimerRef.current !== null) {
      window.clearInterval(mirrorTimerRef.current);
      mirrorTimerRef.current = null;
    }
    if (mirrorStreamRef.current) {
      mirrorStreamRef.current.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
      mirrorStreamRef.current = null;
    }
    if (mirrorVideoRef.current) {
      mirrorVideoRef.current.srcObject = null;
    }
    isMirroringRef.current = false;
    setIsMirroring(false);

    if (notifyServer && storedRef.current?.deviceToken) {
      await api
        .sendScreenFrame(storedRef.current.deviceToken, {
          imageDataUrl: '',
          width: 64,
          height: 64,
          active: false,
          source: 'display',
        })
        .catch(() => undefined);
    }
  };

  const startScreenMirroring = async () => {
    if (!storedRef.current?.deviceToken || mirrorBusy) return;
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMirrorError('Screen mirroring is not supported in this browser.');
      return;
    }
    setMirrorBusy(true);
    setMirrorError(null);
    try {
      await stopScreenMirroring(false);
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 2, max: 5 } },
        audio: false,
      });
      const videoTrack = stream.getVideoTracks()[0];
      if (!videoTrack) {
        stream.getTracks().forEach((t) => t.stop());
        throw new Error('No screen video track selected.');
      }

      mirrorStreamRef.current = stream;
      updateStoredPermission('screenRecord', 'granted');
      updateStoredPermission('screenshot', 'granted');
      setMirrorConsentRequest(null);

      const video = mirrorVideoRef.current ?? document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      mirrorVideoRef.current = video;
      await video.play();

      const canvas = mirrorCanvasRef.current ?? document.createElement('canvas');
      mirrorCanvasRef.current = canvas;

      isMirroringRef.current = true;
      setIsMirroring(true);

      const captureAndSend = async () => {
        const token = storedRef.current?.deviceToken;
        if (!token || !isMirroringRef.current) return;
        const vw = video.videoWidth || 640;
        const vh = video.videoHeight || 360;
        if (vw < 16 || vh < 16) return;

        const targetW = Math.min(640, vw);
        const targetH = Math.max(64, Math.round((vh / vw) * targetW));
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, targetW, targetH);
        const imageDataUrl = canvas.toDataURL('image/jpeg', 0.62);

        try {
          await api.sendScreenFrame(token, {
            imageDataUrl,
            width: targetW,
            height: targetH,
            active: true,
            source: 'display',
          });
        } catch {
          // Transient frame drop is harmless; next tick retries
        }
      };

      videoTrack.onended = () => {
        void stopScreenMirroring(true);
      };

      await captureAndSend();
      mirrorTimerRef.current = window.setInterval(() => {
        void captureAndSend();
      }, 1200);
    } catch {
      setMirrorError('Screen sharing was cancelled or blocked by your browser.');
      await stopScreenMirroring(false);
    } finally {
      setMirrorBusy(false);
    }
  };

  const handleCustomPhotoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomAvatarUrl(reader.result);
        setSelectedAvatarId('custom');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCompleteSetupAndConnect = async () => {
    setEnrollError(null);
    if (pairingCode.length !== 6) {
      setEnrollError('Enter the 6-digit binding code from your parent.');
      setWizardStep('code');
      return;
    }
    if (!allowPermanentAccess || !allowTelemetry) {
      setEnrollError('Usage Limits & Remote Control must stay enabled to bind this device.');
      return;
    }

    setEnrolling(true);
    try {
      // 1. Live GPS Location
      let locationPerm: PermissionStateValue = 'unsupported';
      if (allowLocation && 'geolocation' in navigator) {
        const fix = await requestGeoFix();
        locationPerm = fix ? 'granted' : 'denied';
      } else if (!allowLocation) {
        locationPerm = 'denied';
      }

      // 2. Notifications
      let notifPerm: PermissionStateValue = 'unsupported';
      if (allowNotifications && 'Notification' in window) {
        try {
          const perm = await Notification.requestPermission();
          notifPerm = perm === 'granted' ? 'granted' : 'denied';
        } catch {
          notifPerm = 'denied';
        }
      } else if (!allowNotifications) {
        notifPerm = 'denied';
      }

      // 3. Microphone (immediately stop track after verifying permission)
      const micPerm: PermissionStateValue = allowMicrophone
        ? await requestMediaPermission('audio')
        : 'denied';

      // 4. Camera (immediately stop track after verifying permission)
      const camPerm: PermissionStateValue = allowCamera
        ? await requestMediaPermission('video')
        : 'denied';

      // 5. Screen Capture / Screen Record always require per-session OS prompt
      const supportsDisplay =
        typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function';
      const screenshotPerm: PermissionStateValue = !allowScreenshot
        ? 'denied'
        : supportsDisplay
        ? 'on_demand'
        : 'unsupported';
      const screenRecordPerm: PermissionStateValue = !allowScreenRecord
        ? 'denied'
        : supportsDisplay
        ? 'on_demand'
        : 'unsupported';

      // 6. Bind permanently with the FamilyGuard server
      const deviceUid = getOrCreateDeviceUid();
      const finalDeviceModel = deviceLabel.trim() || detectDeviceName();
      const res = await api.pairDevice({
        pairingCode,
        deviceUid,
        deviceModel: finalDeviceModel,
        osVersion: navigator.userAgent.slice(0, 60),
        appVersion: 'web-companion-1.1',
      });

      if (!res.deviceToken) {
        throw new Error('Server did not return a permanent device token. Please try again.');
      }

      const companion: StoredChildCompanion = {
        deviceToken: res.deviceToken,
        deviceUid,
        childId: res.childId,
        childName: profileName.trim() || res.childName,
        deviceName: finalDeviceModel,
        guardianEmail: guardianEmail || undefined,
        avatarId: selectedAvatarId,
        avatarDataUrl: selectedAvatarId === 'custom' ? customAvatarUrl : undefined,
        birthYear,
        birthMonth,
        pairedAt: new Date().toISOString(),
        permissions: {
          location: locationPerm,
          notifications: notifPerm,
          microphone: micPerm,
          camera: camPerm,
          screenshot: screenshotPerm,
          screenRecord: screenRecordPerm,
          remoteControl: true,
          telemetry: true,
        },
      };

      localStorage.setItem(CHILD_COMPANION_STORAGE_KEY, JSON.stringify(companion));
      setPolicy(res.policy ?? null);
      setStored(companion);
      setJustCompletedSetup(true);

      const nextUrl = `${window.location.origin}/?companion=1`;
      window.history.replaceState({}, '', nextUrl);
    } catch (err) {
      setEnrollError(describeApiError(err));
    } finally {
      setEnrolling(false);
    }
  };

  // Live Companion Background Telemetry, GPS Watcher & Remote Command Execution Loop
  useEffect(() => {
    if (!stored) return;
    let cancelled = false;
    const token = stored.deviceToken;

    const pushLog = (line: string) => {
      const ts = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setRecentActions((prev) => [`${ts} — ${line}`, ...prev].slice(0, 8));
    };

    const handleTokenRevoked = (err: unknown) => {
      if (
        err instanceof ApiClientError &&
        (err.status === 401 || err.status === 403 || err.code === 'token_revoked')
      ) {
        localStorage.removeItem(CHILD_COMPANION_STORAGE_KEY);
        setStored(null);
        setJustCompletedSetup(false);
        setWizardStep('consent');
        setRevokedReason(describeApiError(err));
        return true;
      }
      return false;
    };

    const navWithBattery = navigator as Navigator & {
      getBattery?: () => Promise<{
        level: number;
        charging: boolean;
        addEventListener?: (type: string, fn: () => void) => void;
      }>;
    };
    if (typeof navWithBattery.getBattery === 'function') {
      void navWithBattery
        .getBattery()
        .then((bat) => {
          if (cancelled) return;
          const syncBat = () =>
            setBattery({
              level: Math.round((bat.level ?? 1) * 100),
              charging: Boolean(bat.charging),
            });
          syncBat();
          bat.addEventListener?.('levelchange', syncBat);
          bat.addEventListener?.('chargingchange', syncBat);
        })
        .catch(() => undefined);
    }

    let watchId: number | null = null;
    if ('geolocation' in navigator) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (cancelled) return;
          setGeoStatus('granted');
          setGeo({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracyMeters: Math.round(pos.coords.accuracy || 15),
            updatedAt: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
          });
        },
        () => {
          if (!cancelled) setGeoStatus('denied');
        },
        { enableHighAccuracy: true, maximumAge: 15000, timeout: 10000 }
      );
    }

    const screenTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setScreenMinutes((m) => m + 1);
      }
    }, 60_000);

    const fetchPolicy = async () => {
      try {
        const res = await api.devicePolicy(token);
        if (!cancelled) setPolicy(res.policy);
      } catch (err) {
        if (!cancelled && !handleTokenRevoked(err)) {
          setSyncOnline(false);
        }
      }
    };

    const buildNetworkInfo = () => {
      const conn = (navigator as Navigator & {
        connection?: {
          type?: string;
          effectiveType?: string;
          downlink?: number;
          rtt?: number;
        };
      }).connection;
      const online = typeof navigator.onLine === 'boolean' ? navigator.onLine : true;
      const rawType = (conn?.type ?? '').toLowerCase();
      const connectionType:
        | 'wifi'
        | 'cellular'
        | 'ethernet'
        | 'vpn'
        | 'offline'
        | 'unknown' = !online
        ? 'offline'
        : rawType === 'wifi'
          ? 'wifi'
          : rawType === 'cellular'
            ? 'cellular'
            : rawType === 'ethernet'
              ? 'ethernet'
              : conn?.effectiveType
                ? 'cellular'
                : 'unknown';

      return {
        connectionType,
        effectiveType: conn?.effectiveType ?? null,
        downlinkMbps: typeof conn?.downlink === 'number' ? conn.downlink : null,
        rttMs: typeof conn?.rtt === 'number' ? conn.rtt : null,
        vpnActive: policy?.internetPaused ?? false,
        transportActive: online,
      };
    };

    const sessionHost = window.location.hostname || 'familyguard.app';
    let sessionVisits = 1;

    const buildPermissionStates = (): DevicePermissionStates => {
      const current = storedRef.current;
      const locStatus = geoStatusRef.current === 'granted' ? 'granted' : (current?.permissions.location ?? 'pending');
      return {
        location: locStatus,
        notifications: current?.permissions.notifications ?? 'pending',
        camera: current?.permissions.camera ?? 'on_demand',
        microphone: current?.permissions.microphone ?? 'on_demand',
        screenShare: isMirroringRef.current ? 'granted' : (current?.permissions.screenRecord ?? 'on_demand'),
        overlayLock: 'granted',
      };
    };

    const sendHeartbeat = async () => {
      const currentGeo = geoRef.current;
      const currentBat = batteryRef.current;
      const activeMins = Math.max(1, screenMinutesRef.current);
      const nowIso = new Date().toISOString();
      sessionVisits += 1;
      try {
        const res = await api.deviceHeartbeat(token, {
          batteryLevel: currentBat.level,
          isCharging: currentBat.charging,
          screenTimeMinutes: screenMinutesRef.current,
          foregroundPackage: 'com.familyguard.webcompanion',
          foregroundAppName: document.visibilityState === 'visible' ? 'FamilyGuard Web Companion' : 'Background Companion',
          perAppUsage: [
            {
              packageName: 'com.familyguard.webcompanion',
              appName: 'FamilyGuard Web Companion',
              minutes: activeMins,
              lastUsedAt: nowIso,
            },
          ],
          visitedDomains: [
            {
              domain: sessionHost,
              visits: sessionVisits,
              blocked: false,
              lastVisitedAt: nowIso,
              category: 'Companion Portal',
            },
          ],
          networkInfo: buildNetworkInfo(),
          permissionStates: buildPermissionStates(),
          location: currentGeo
            ? {
                lat: currentGeo.lat,
                lng: currentGeo.lng,
                accuracyMeters: currentGeo.accuracyMeters,
                address: `${currentGeo.lat.toFixed(4)}, ${currentGeo.lng.toFixed(4)}`,
              }
            : undefined,
        });
        if (!cancelled) {
          setSyncOnline(true);
          setLastSyncTime(
            new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          );
          if (res.policyVersion !== policy?.version) {
            void fetchPolicy();
          }
        }
      } catch (err) {
        if (!cancelled && !handleTokenRevoked(err)) {
          setSyncOnline(false);
        }
      }
    };

    const executedCmdIds = new Set<string>();

    const executeCommand = async (cmd: RemoteCommandDto) => {
      if (executedCmdIds.has(cmd.id)) return;
      executedCmdIds.add(cmd.id);
      let detail = `Executed ${cmd.action}`;
      if (cmd.action === 'lock_screen') {
        setPolicy((p) => (p ? { ...p, bedtimeActive: true } : p));
        detail = 'Screen locked by parent';
      } else if (cmd.action === 'unlock_screen') {
        setPolicy((p) => (p ? { ...p, bedtimeActive: false } : p));
        detail = 'Screen unlocked by parent';
      } else if (cmd.action === 'pause_internet') {
        setPolicy((p) => (p ? { ...p, internetPaused: true } : p));
        detail = 'Internet paused by parent';
      } else if (cmd.action === 'resume_internet') {
        setPolicy((p) => (p ? { ...p, internetPaused: false } : p));
        detail = 'Internet resumed by parent';
      } else if (cmd.action === 'ring_alarm') {
        const secs = cmd.payload?.durationSeconds ?? 15;
        triggerAlarm(secs);
        detail = `Ringing parent alarm (${secs}s)`;
      } else if (cmd.action === 'send_message') {
        const title = 'Message from Parent';
        const body = cmd.payload?.message || 'Please check in with your parent.';
        setParentNotice({ title, body });
        if ('Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification(title, { body });
          } catch {
            // Ignore notification errors in restricted contexts
          }
        }
        detail = `Notice displayed: "${body.slice(0, 40)}"`;
      } else if (cmd.action === 'ping_location') {
        const fresh = await requestGeoFix();
        await sendHeartbeat();
        detail = fresh
          ? `GPS fix reported (±${fresh.accuracyMeters}m)`
          : 'GPS ping received (location permission not granted)';
      } else if (cmd.action === 'grant_bonus_time' || cmd.action === 'force_sync') {
        await fetchPolicy();
        detail =
          cmd.action === 'grant_bonus_time'
            ? `Granted +${cmd.payload?.bonusMinutes ?? 15}m bonus time`
            : 'Synced latest parent policy';
      } else if (cmd.action === 'request_screen_mirror') {
        setMirrorError(null);
        setMirrorConsentRequest({ commandId: cmd.id });
        detail = 'Screen mirroring consent prompt shown';
      } else if (cmd.action === 'stop_screen_mirror') {
        setMirrorConsentRequest(null);
        await stopScreenMirroring(true);
        detail = 'Screen mirroring stopped by parent';
      }

      pushLog(detail);
      try {
        await api.deviceAckCommand(token, cmd.id, { status: 'executed', resultMessage: detail });
      } catch (err) {
        handleTokenRevoked(err);
      }
    };

    const pollCommands = async () => {
      try {
        const res = await api.deviceCommands(token);
        if (cancelled) return;
        setSyncOnline(true);
        for (const cmd of res.commands) {
          if (cmd.status === 'queued' || cmd.status === 'delivered') {
            await executeCommand(cmd);
          }
        }
      } catch (err) {
        if (!cancelled && !handleTokenRevoked(err)) {
          setSyncOnline(false);
        }
      }
    };

    // 24/7 Persistent WebSocket Tunnel for instant remote commands & policy updates
    let deviceWs: WebSocket | null = null;
    let wsRetryTimer: number | null = null;
    let wsPingTimer: number | null = null;
    let wsRetrySec = 1;

    const connectDeviceWs = () => {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws?deviceToken=${encodeURIComponent(token)}`);
      deviceWs = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        wsRetrySec = 1;
        setSyncOnline(true);
        wsPingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 18_000);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data as string) as {
            type?: string;
            command?: RemoteCommandDto;
          };
          if (msg.type === 'command.queued' && msg.command) {
            void executeCommand(msg.command);
          } else if (msg.type === 'policy.updated') {
            void fetchPolicy();
          } else if (msg.type === 'device.unpaired') {
            localStorage.removeItem(CHILD_COMPANION_STORAGE_KEY);
            setStored(null);
            setJustCompletedSetup(false);
            setWizardStep('consent');
            setRevokedReason('Device was unpaired from the parent dashboard.');
          }
        } catch {
          // ignore malformed WS frames
        }
      };

      ws.onclose = () => {
        if (wsPingTimer !== null) {
          window.clearInterval(wsPingTimer);
          wsPingTimer = null;
        }
        if (cancelled) return;
        const waitMs = Math.min(wsRetrySec, 15) * 1000;
        wsRetrySec = Math.min(wsRetrySec * 2, 15);
        wsRetryTimer = window.setTimeout(connectDeviceWs, waitMs);
      };

      ws.onerror = () => {
        if (ws.readyState === WebSocket.OPEN) ws.close();
      };
    };

    void fetchPolicy();
    void sendHeartbeat();
    void pollCommands();
    connectDeviceWs();

    const hbInterval = window.setInterval(() => void sendHeartbeat(), 10_000);
    const cmdInterval = window.setInterval(() => void pollCommands(), 15_000);

    return () => {
      cancelled = true;
      window.clearInterval(hbInterval);
      window.clearInterval(cmdInterval);
      window.clearInterval(screenTimer);
      if (wsRetryTimer !== null) window.clearTimeout(wsRetryTimer);
      if (wsPingTimer !== null) window.clearInterval(wsPingTimer);
      if (deviceWs) {
        deviceWs.onclose = null;
        deviceWs.onerror = null;
        deviceWs.close();
      }
      if (watchId !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchId);
      }
      stopAlarm();
      void stopScreenMirroring(false);
    };
  }, [stored]);

  const handleSendSos = async () => {
    if (!stored || sosBusy) return;
    setSosBusy(true);
    try {
      const currentGeo = geoRef.current ?? (await requestGeoFix());
      await api.deviceSos(stored.deviceToken, {
        message: `${stored.childName} triggered an Emergency SOS from ${stored.deviceName}!`,
        location: currentGeo
          ? {
              lat: currentGeo.lat,
              lng: currentGeo.lng,
              accuracyMeters: currentGeo.accuracyMeters,
              address: `${currentGeo.lat.toFixed(4)}, ${currentGeo.lng.toFixed(4)}`,
            }
          : undefined,
      });
      setSosSentAt(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    } catch {
      // Surface via status
    } finally {
      setSosBusy(false);
    }
  };

  // ==================== VIEW 1: GUIDED 4-STEP ONBOARDING WIZARD ====================
  if (!stored) {
    const steps: { id: WizardStep; num: number; label: string }[] = [
      { id: 'consent', num: 1, label: 'Consent' },
      { id: 'code', num: 2, label: 'Bind' },
      { id: 'profile', num: 3, label: 'Profile' },
      { id: 'permissions', num: 4, label: 'Access' },
      { id: 'reliability', num: 5, label: 'Keep Active' },
    ];
    const activeIdx = steps.findIndex((s) => s.id === wizardStep);
    const displayGuardian = guardianEmail || 'your parent account';
    const computedAge = calculateAge(birthYear, birthMonth);

    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-4 sm:p-6">
        <div className="max-w-lg w-full mx-auto my-auto space-y-5">
          {/* Header */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center shadow-lg shadow-teal-500/20 shrink-0">
                <ShieldCheck className="w-5 h-5 text-slate-950" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base font-bold text-white truncate">FamilyGuard Kids</h1>
                <p className="text-xs text-slate-400 truncate">Transparent Device Setup</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onExitToParentLogin}
              className="min-h-[40px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1.5 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Parent Login</span>
            </button>
          </div>

          {/* Stepper Bar */}
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {steps.map((step, idx) => {
              const isDone = idx < activeIdx;
              const isCurrent = idx === activeIdx;
              return (
                <div key={step.id} className="space-y-1.5">
                  <div
                    className={`h-1.5 rounded-full transition-colors ${
                      isDone
                        ? 'bg-emerald-500'
                        : isCurrent
                        ? 'bg-gradient-to-r from-teal-400 to-emerald-400'
                        : 'bg-slate-800'
                    }`}
                  />
                  <div className="flex items-center gap-1 text-[11px] font-semibold">
                    <span
                      className={
                        isDone
                          ? 'text-emerald-400'
                          : isCurrent
                          ? 'text-white'
                          : 'text-slate-500'
                      }
                    >
                      {step.num}. {step.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {revokedReason && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{revokedReason}</span>
            </div>
          )}

          {/* STEP 1: GUARDIAN CONSENT */}
          {wizardStep === 'consent' && (
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5">
              <div className="text-center space-y-3 pt-1">
                <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto">
                  <UserCheck className="w-8 h-8 text-emerald-400" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-xl font-bold text-white">Guardian Consent</h2>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Please review how FamilyGuard works before connecting this child device.
                  </p>
                </div>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5 text-xs text-slate-300 leading-relaxed">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">Always visible &amp; disclosed:</strong> A clear
                    active status banner remains visible while FamilyGuard is connected.
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">Parent safety tools:</strong> Enables screen time
                    tracking, bedtime lock, internet pause, lost-device alarm, parent notices, and
                    live GPS check-ins.
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">OS-level media transparency:</strong> Camera,
                    microphone, and screen sharing always show native OS indicators and prompts.
                    Call logs and SMS are never collected.
                  </span>
                </div>
              </div>

              <label
                htmlFor="guardian-consent-check"
                className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-colors ${
                  consentChecked
                    ? 'bg-emerald-500/10 border-emerald-500/40'
                    : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                }`}
              >
                <input
                  id="guardian-consent-check"
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-emerald-500 shrink-0"
                />
                <span className="text-xs text-slate-200 leading-snug">
                  I confirm I am the legal guardian of this device (or setting it up with guardian
                  permission) and agree to FamilyGuard&apos;s transparent monitoring policy.
                </span>
              </label>

              <button
                type="button"
                disabled={!consentChecked}
                onClick={() => setWizardStep('code')}
                className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 disabled:opacity-40 text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all"
              >
                <span>Accept &amp; Continue</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* STEP 2: ENTER BINDING CODE */}
          {wizardStep === 'code' && (
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-teal-500/15 text-teal-400 border border-teal-500/30">
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Step 2 · Device Binding</span>
                </div>
                <h2 className="text-xl font-bold text-white pt-1">Enter Binding Code</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Enter the 6-digit code shown on the parent dashboard (auto-filled when you scan
                  the QR code or open the unique link).
                </p>
              </div>

              {enrollError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{enrollError}</span>
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-300">
                  6-Digit Binding Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={7}
                  value={formatSpacedCode(pairingCode)}
                  onChange={(e) => {
                    setEnrollError(null);
                    setPairingCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                  }}
                  placeholder="000 000"
                  className="w-full min-h-[58px] bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-2xl sm:text-3xl font-mono font-extrabold tracking-[0.28em] text-center text-emerald-400 focus:outline-none focus:border-teal-500"
                />
                {validating && (
                  <p className="text-xs text-slate-400 text-center">Verifying binding code...</p>
                )}
                {!validating && validatedChildName && (
                  <div className="flex items-center justify-center gap-1.5 text-xs text-emerald-400 font-semibold pt-1">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Matched profile: {validatedChildName}</span>
                  </div>
                )}
              </div>

              {guardianEmail && (
                <div className="bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-400">Guardian</span>
                  <span className="text-teal-300 font-mono truncate">{guardianEmail}</span>
                </div>
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setWizardStep('consent')}
                  className="min-h-[48px] px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm border border-slate-700 transition-colors"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={pairingCode.length !== 6 || validating || Boolean(enrollError)}
                  onClick={() => setConfirmModalOpen(true)}
                  className="flex-1 min-h-[48px] px-4 py-3 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 disabled:opacity-40 text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all"
                >
                  <span>Bind Device</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: EDIT CHILD'S PROFILE */}
          {wizardStep === 'profile' && (
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5">
              <div className="text-center space-y-1">
                <h2 className="text-xl font-bold text-white">Edit Child&apos;s Profile</h2>
                <p className="text-xs text-slate-400">
                  Choose an avatar and confirm the device name &amp; age.
                </p>
              </div>

              {/* Avatar Picker Grid (7 presets + custom photo upload) */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-300">Avatar</label>
                <div className="grid grid-cols-4 gap-3">
                  {AVATAR_PRESETS.map((preset) => {
                    const isSelected = selectedAvatarId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setSelectedAvatarId(preset.id)}
                        aria-label={`Select ${preset.label} avatar`}
                        className={`aspect-square min-h-[60px] rounded-2xl border-2 flex items-center justify-center text-3xl transition-all ${
                          preset.bgClass
                        } ${
                          isSelected
                            ? 'ring-2 ring-emerald-400 border-emerald-400 scale-[1.03]'
                            : 'opacity-85 hover:opacity-100'
                        }`}
                      >
                        <span role="img" aria-hidden="true">
                          {preset.emoji}
                        </span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Upload custom avatar photo"
                    className={`aspect-square min-h-[60px] rounded-2xl border-2 flex items-center justify-center overflow-hidden transition-all bg-slate-800/80 ${
                      selectedAvatarId === 'custom' && customAvatarUrl
                        ? 'ring-2 ring-emerald-400 border-emerald-400'
                        : 'border-slate-700 hover:border-teal-500/50 text-teal-400'
                    }`}
                  >
                    {selectedAvatarId === 'custom' && customAvatarUrl ? (
                      <img
                        src={customAvatarUrl}
                        alt="Selected child avatar"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImagePlus className="w-6 h-6" />
                    )}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleCustomPhotoPick}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Child's Name */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Child&apos;s Name
                </label>
                <div className="relative">
                  <input
                    type="text"
                    maxLength={40}
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder={validatedChildName || 'e.g. Alex'}
                    className="w-full min-h-[46px] bg-slate-950 border border-slate-700 rounded-xl pl-3.5 pr-10 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-teal-500"
                  />
                  {profileName && (
                    <button
                      type="button"
                      onClick={() => setProfileName('')}
                      aria-label="Clear child name"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Device Name */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  This Device Label
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={deviceLabel}
                  onChange={(e) => setDeviceLabel(e.target.value)}
                  placeholder="e.g. Redmi Note 13"
                  className="w-full min-h-[46px] bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              {/* Date of Birth */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Date of birth{' '}
                  <span className="text-teal-400 font-normal">({computedAge} years old)</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={birthYear}
                    onChange={(e) => setBirthYear(Number(e.target.value))}
                    aria-label="Birth year"
                    className="min-h-[46px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-teal-500"
                  >
                    {BIRTH_YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                  <select
                    value={birthMonth}
                    onChange={(e) => setBirthMonth(Number(e.target.value))}
                    aria-label="Birth month"
                    className="min-h-[46px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-teal-500"
                  >
                    {MONTHS.map((m, idx) => (
                      <option key={m} value={idx}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setWizardStep('code')}
                  className="min-h-[48px] px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm border border-slate-700 transition-colors"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setWizardStep('permissions')}
                  className="flex-1 min-h-[48px] px-4 py-3 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all"
                >
                  <span>Done</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: CATEGORIZED PERMISSIONS WALKTHROUGH */}
          {wizardStep === 'permissions' && (
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5">
              <div className="space-y-1.5">
                <h2 className="text-xl font-bold text-white">Grant Device Permissions</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  To ensure FamilyGuard works properly, review and enable the categories below.
                  Your browser or Android OS will show standard permission prompts.
                </p>
              </div>

              {enrollError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{enrollError}</span>
                </div>
              )}

              <div className="space-y-3">
                {/* Category 1: Usage Limits & Remote Control */}
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                      <Lock className="w-4 h-4 text-rose-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white">Usage Limits &amp; Remote Control</div>
                      <p className="text-[11px] text-slate-400">
                        Screen time, bedtime lock, pause internet, alarms &amp; parent notices
                      </p>
                    </div>
                  </div>
                  <div className="pl-12 space-y-2.5 pt-1 border-t border-slate-800/80">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-200">Live Activity &amp; Battery Telemetry</span>
                      <ToggleSwitch
                        checked={allowTelemetry}
                        onChange={setAllowTelemetry}
                        label="Live Activity and Battery Telemetry"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-200">Remote Policy &amp; Lock Access</span>
                      <ToggleSwitch
                        checked={allowPermanentAccess}
                        onChange={setAllowPermanentAccess}
                        label="Remote Policy and Lock Access"
                      />
                    </div>
                  </div>
                </div>

                {/* Category 2: Screen Mirroring / Capture */}
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center shrink-0">
                      <Monitor className="w-4 h-4 text-indigo-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white">Screen Sharing &amp; Capture</div>
                      <p className="text-[11px] text-slate-400">
                        Per-session OS prompt required (never recorded silently)
                      </p>
                    </div>
                  </div>
                  <div className="pl-12 space-y-2.5 pt-1 border-t border-slate-800/80">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-200">Screenshot (On-Demand)</span>
                      <ToggleSwitch
                        checked={allowScreenshot}
                        onChange={setAllowScreenshot}
                        label="Screenshot On-Demand"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-200">Screen Record (MediaProjection)</span>
                      <ToggleSwitch
                        checked={allowScreenRecord}
                        onChange={setAllowScreenRecord}
                        label="Screen Record"
                      />
                    </div>
                  </div>
                </div>

                {/* Category 3: Media Safety Check-Ins */}
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center shrink-0">
                      <Camera className="w-4 h-4 text-teal-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white">Camera &amp; Microphone</div>
                      <p className="text-[11px] text-slate-400">
                        Disclosed safety check-ins with active OS indicator
                      </p>
                    </div>
                  </div>
                  <div className="pl-12 space-y-2.5 pt-1 border-t border-slate-800/80">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-200">Camera Permission</span>
                      <ToggleSwitch
                        checked={allowCamera}
                        onChange={setAllowCamera}
                        label="Camera Permission"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-200">Microphone Permission</span>
                      <ToggleSwitch
                        checked={allowMicrophone}
                        onChange={setAllowMicrophone}
                        label="Microphone Permission"
                      />
                    </div>
                  </div>
                </div>

                {/* Category 4: Location & Notifications */}
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4 text-emerald-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white">Location &amp; Notices</div>
                      <p className="text-[11px] text-slate-400">
                        Live GPS safe zones, bedtime alerts &amp; parent messages
                      </p>
                    </div>
                  </div>
                  <div className="pl-12 space-y-2.5 pt-1 border-t border-slate-800/80">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-200">Live GPS Location</span>
                      <ToggleSwitch
                        checked={allowLocation}
                        onChange={setAllowLocation}
                        label="Live GPS Location"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-200">Parent Notices &amp; Alerts</span>
                      <ToggleSwitch
                        checked={allowNotifications}
                        onChange={setAllowNotifications}
                        label="Parent Notices and Alerts"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setWizardStep('profile')}
                  className="min-h-[48px] px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm border border-slate-700 transition-colors"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={!allowPermanentAccess || !allowTelemetry}
                  onClick={() => {
                    setEnrollError(null);
                    setWizardStep('reliability');
                  }}
                  className="flex-1 min-h-[48px] px-4 py-3 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 5: BACKGROUND RELIABILITY & ANDROID SETTINGS */}
          {wizardStep === 'reliability' && (
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5">
              <div className="space-y-1.5">
                <h2 className="text-xl font-bold text-white">You&apos;ve completed basic settings</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Just one more step to go — enable these Android reliability settings in the
                  Companion APK so protection stays active without OS interruption.
                </p>
              </div>

              {enrollError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{enrollError}</span>
                </div>
              )}

              <div className="space-y-2.5">
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">Device Admin Permission</div>
                    <p className="text-[11px] text-slate-400">
                      Enables parent screen-lock enforcement &amp; prevents accidental uninstall (APK).
                    </p>
                  </div>
                  <span className="font-mono text-[10px] font-bold text-emerald-400 shrink-0">
                    Included in APK
                  </span>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">Ignore Battery Optimization</div>
                    <p className="text-[11px] text-slate-400">
                      Exempts FamilyGuard from Android Doze so alerts &amp; locks deliver fast.
                    </p>
                  </div>
                  <span className="font-mono text-[10px] font-bold text-teal-400 shrink-0">
                    APK Prompt
                  </span>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">Allow Auto-Start</div>
                    <p className="text-[11px] text-slate-400">
                      Keep enabled in MIUI / OPPO / Vivo / Samsung Settings after reboot.
                    </p>
                  </div>
                  <span className="font-mono text-[10px] font-bold text-slate-300 shrink-0">
                    Settings
                  </span>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">Disable Power-Saving Mode</div>
                    <p className="text-[11px] text-slate-400">
                      Prevents battery saver from throttling background GPS &amp; policy heartbeats.
                    </p>
                  </div>
                  <span className="font-mono text-[10px] font-bold text-slate-300 shrink-0">
                    Settings
                  </span>
                </div>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={enrolling}
                  onClick={() => setWizardStep('permissions')}
                  className="min-h-[48px] px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 font-semibold text-sm border border-slate-700 transition-colors"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={enrolling}
                  onClick={() => void handleCompleteSetupAndConnect()}
                  className="flex-1 min-h-[48px] px-4 py-3 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  <span>{enrolling ? 'Requesting & Binding...' : 'Done & Connect'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Guardian Confirmation Modal with 3-second countdown */}
        {confirmModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setConfirmModalOpen(false)}
          >
            <div
              className="bg-slate-900 border border-slate-700 rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-5 text-center"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto">
                <ShieldCheck className="w-6 h-6 text-emerald-400" />
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-bold text-white">Confirm Guardian Access</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  The guardian (
                  <span className="text-emerald-400 font-semibold break-all">{displayGuardian}</span>
                  ) will be able to manage how this device is used, view live safety telemetry, and
                  send remote lock or alarm commands.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmModalOpen(false)}
                  className="min-h-[46px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm border border-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={confirmCountdown > 0}
                  onClick={() => {
                    setConfirmModalOpen(false);
                    setWizardStep('profile');
                  }}
                  className="min-h-[46px] rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 disabled:opacity-45 text-slate-950 font-extrabold text-sm tabular-nums transition-all"
                >
                  {confirmCountdown > 0 ? `OK (${confirmCountdown}s)` : 'OK'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== VIEW 1.5: SETUP COMPLETED SCREEN ====================
  if (justCompletedSetup) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl text-center space-y-6">
          <div className="w-20 h-20 rounded-full bg-emerald-500/15 border-2 border-emerald-500/50 flex items-center justify-center mx-auto">
            <Check className="w-10 h-10 text-emerald-400" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-extrabold text-white">Setup Completed</h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              <span className="font-semibold text-white">{stored.childName}&apos;s device</span> is
              now bound to{' '}
              <span className="text-emerald-400 font-medium">
                {stored.guardianEmail || 'your parent dashboard'}
              </span>
              . Your parent can click <strong>Check Binding Status</strong> to confirm immediately.
            </p>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 text-left text-[11px] text-slate-400 space-y-1.5">
            <div className="font-semibold text-slate-200 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-teal-400" />
              <span>Keep syncing reliably</span>
            </div>
            <p className="leading-relaxed">
              Keep this tab open for browser telemetry. For 24/7 background sync on Android after
              closing the browser, install the compiled visible{' '}
              <span className="text-slate-200">FamilyGuard Companion APK</span> from the parent
              dashboard&apos;s APK Builder.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setJustCompletedSetup(false)}
            className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/20 transition-all"
          >
            Open App Dashboard
          </button>
        </div>
      </div>
    );
  }

  // ==================== VIEW 2: CONNECTED PERMANENT LIVE COMPANION ====================
  const isLocked = Boolean(policy?.bedtimeActive);
  const isInternetPaused = Boolean(policy?.internetPaused);
  const dailyLimit = policy?.dailyAllowanceMinutes ?? 180;
  const matchedPreset = AVATAR_PRESETS.find((p) => p.id === stored.avatarId);
  const storedAge =
    typeof stored.birthYear === 'number'
      ? calculateAge(stored.birthYear, stored.birthMonth ?? 0)
      : null;

  const permissionItems = [
    {
      key: 'microphone' as const,
      label: 'Microphone',
      icon: Mic,
      status: stored.permissions.microphone ?? 'on_demand',
      actionable: true,
      hint: 'Used only for disclosed voice check-ins with an active OS indicator.',
    },
    {
      key: 'camera' as const,
      label: 'Camera',
      icon: Camera,
      status: stored.permissions.camera ?? 'on_demand',
      actionable: true,
      hint: 'Used for QR onboarding and disclosed video check-ins.',
    },
    {
      key: 'screenshot' as const,
      label: 'Screenshot',
      icon: Monitor,
      status: stored.permissions.screenshot ?? 'on_demand',
      actionable: true,
      hint: 'Always asks for a per-session system prompt before capturing.',
    },
    {
      key: 'screenRecord' as const,
      label: 'Screen Record',
      icon: Video,
      status: stored.permissions.screenRecord ?? 'on_demand',
      actionable: true,
      hint: 'Uses MediaProjection / getDisplayMedia with a visible badge.',
    },
    {
      key: 'notifications' as const,
      label: 'Notifications',
      icon: Bell,
      status: stored.permissions.notifications,
      actionable: true,
      hint: 'Delivers parent messages, bedtime reminders, and alarms.',
    },
    {
      key: 'location' as const,
      label: 'GPS Location',
      icon: MapPin,
      status: geoStatus === 'granted' ? 'granted' : stored.permissions.location,
      actionable: true,
      hint: 'Shares live location coordinates for family safe zones.',
    },
    {
      key: 'remoteControl' as const,
      label: 'Remote Control',
      icon: Lock,
      status: 'granted' as PermissionStateValue,
      actionable: false,
      hint: 'Active over the bound FamilyGuard connection.',
    },
  ];

  const issueCount = permissionItems.filter((p) => p.status === 'denied').length;
  const allowedCount = permissionItems.filter(
    (p) => p.status === 'granted' || p.status === 'on_demand'
  ).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Persistent Transparent Protection Banner */}
      <div className="bg-emerald-600/20 border-b border-emerald-500/30 px-4 py-2.5">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                syncOnline ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
            />
            <span className="font-semibold text-emerald-200 truncate">
              FamilyGuard Active — Managed by {stored.guardianEmail || 'Parent'}
            </span>
          </div>
          <span className="font-mono text-[11px] text-emerald-300 shrink-0">{lastSyncTime}</span>
        </div>
      </div>

      {/* Internet Paused Notice */}
      {isInternetPaused && (
        <div className="bg-amber-500 text-slate-950 px-4 py-3">
          <div className="max-w-2xl mx-auto flex items-center gap-2.5 text-xs sm:text-sm font-bold">
            <WifiOff className="w-5 h-5 shrink-0" />
            <span>Internet access is currently paused by your parent.</span>
          </div>
        </div>
      )}

      {/* Main Companion Dashboard */}
      <div className="flex-1 max-w-2xl w-full mx-auto px-4 py-5 space-y-5">
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {stored.avatarDataUrl ? (
                <img
                  src={stored.avatarDataUrl}
                  alt={stored.childName}
                  className="w-12 h-12 rounded-2xl object-cover border border-emerald-500/40 shrink-0"
                />
              ) : matchedPreset ? (
                <div
                  className={`w-12 h-12 rounded-2xl border flex items-center justify-center text-2xl shrink-0 ${matchedPreset.bgClass}`}
                >
                  <span role="img" aria-hidden="true">
                    {matchedPreset.emoji}
                  </span>
                </div>
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-6 h-6 text-slate-950" />
                </div>
              )}
              <div className="min-w-0">
                <h1 className="text-lg font-bold text-white truncate">
                  {stored.childName}
                  {storedAge !== null ? (
                    <span className="text-xs font-medium text-slate-400 ml-1.5">
                      ({storedAge} yrs)
                    </span>
                  ) : null}
                </h1>
                <p className="text-xs text-slate-400 truncate">{stored.deviceName}</p>
              </div>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
              Bound
            </span>
          </div>

          {/* Live Telemetry Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                {battery.charging ? (
                  <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Battery className="w-3.5 h-3.5 text-teal-400" />
                )}
                <span>Battery</span>
              </div>
              <div className="text-xl font-extrabold text-white font-mono tabular-nums">
                {battery.level}%
              </div>
              <div className="text-[11px] text-slate-400">
                {battery.charging ? 'Charging' : 'On Battery'}
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Clock className="w-3.5 h-3.5 text-teal-400" />
                <span>Screen Allowance</span>
              </div>
              <div className="text-xl font-extrabold text-white font-mono tabular-nums">
                {screenMinutes}m / {dailyLimit}m
              </div>
              <div className="text-[11px] text-slate-400">Live usage synced</div>
            </div>

            <div className="col-span-2 bg-slate-950 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <MapPin className="w-3.5 h-3.5 text-rose-400" />
                  <span>Live GPS Telemetry</span>
                </div>
                <div className="text-xs font-mono text-white truncate">
                  {geo
                    ? `${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)} (±${geo.accuracyMeters}m)`
                    : geoStatus === 'denied'
                    ? 'Location permission denied in browser'
                    : 'Acquiring GPS signal...'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void requestGeoFix()}
                className="min-h-[40px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-teal-300 border border-slate-700 inline-flex items-center gap-1.5 shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Update GPS</span>
              </button>
            </div>
          </div>

          {/* Live Screen Mirroring + Emergency SOS */}
          <div className="pt-1 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => (isMirroring ? void stopScreenMirroring(true) : void startScreenMirroring())}
                disabled={mirrorBusy}
                className={`min-h-[48px] px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-colors border ${
                  isMirroring
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-400'
                    : 'bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 border-teal-500/35'
                }`}
              >
                <Monitor className="w-4 h-4 shrink-0" />
                <span>
                  {mirrorBusy
                    ? 'Starting Share...'
                    : isMirroring
                    ? 'Stop Screen Mirroring'
                    : 'Share Screen Live'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleSendSos}
                disabled={sosBusy}
                className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-extrabold text-sm shadow-lg shadow-rose-600/25 flex items-center justify-center gap-2 transition-colors"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{sosBusy ? 'Sending SOS...' : 'Send Emergency SOS'}</span>
              </button>
            </div>
            {isMirroring && (
              <p className="text-center text-xs text-emerald-300 font-medium">
                Live screen mirroring is active. Tap &quot;Stop Screen Mirroring&quot; anytime to end.
              </p>
            )}
            {mirrorError && (
              <p className="text-center text-xs text-amber-300 font-medium">{mirrorError}</p>
            )}
            {sosSentAt && (
              <p className="text-center text-xs text-rose-300 font-medium">
                Emergency SOS sent to parent at {sosSentAt}.
              </p>
            )}
          </div>
        </div>

        {/* Transparent Active Permissions Status Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Active Device Permissions</span>
              </span>
              <span className="text-[11px] font-mono tabular-nums font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                {allowedCount} / {permissionItems.length} Allowed
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={permBusy !== null}
                onClick={() => void handleAllowAllRuntimePermissions()}
                className="min-h-[34px] px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{permBusy === 'all' ? 'Requesting...' : 'Allow All Permissions'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsFixModalOpen(true)}
                className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                  issueCount > 0
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/35 hover:bg-amber-500/25'
                    : 'bg-slate-800 text-teal-300 border-slate-700 hover:bg-slate-700'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>
                  {issueCount > 0
                    ? `Fix Issues (${issueCount})`
                    : 'Manage Permissions'}
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {permissionItems.map((item) => {
              const Icon = item.icon;
              const badgeClass =
                item.status === 'granted'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : item.status === 'on_demand'
                  ? 'bg-teal-500/15 text-teal-300 border-teal-500/30'
                  : item.status === 'denied'
                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                  : 'bg-slate-800 text-slate-400 border-slate-700';
              const badgeLabel =
                item.status === 'granted'
                  ? 'Allowed'
                  : item.status === 'on_demand'
                  ? 'Per-Session'
                  : item.status === 'denied'
                  ? 'Denied'
                  : 'Browser N/A';

              return (
                <div
                  key={item.key}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 text-teal-400 shrink-0" />
                    <span className="text-xs font-semibold text-white truncate">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeClass}`}
                    >
                      {badgeLabel}
                    </span>
                    {item.actionable && item.key !== 'remoteControl' && item.status !== 'granted' && (
                      <button
                        type="button"
                        disabled={permBusy === item.key}
                        onClick={() => void handleRecheckPermission(item.key)}
                        className="min-h-[28px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-teal-300 border border-slate-700 transition-colors"
                      >
                        {permBusy === item.key ? '...' : 'Allow'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 leading-snug">
            Microphone, Camera, Screenshot, and Screen Record are never activated silently—your
            device OS always shows a visible recording indicator and asks for permission before
            screen capture.
          </p>
        </div>

        {/* Live Remote Command Activity Log */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-teal-400" />
              <span>Live Parent Sync Log</span>
            </span>
            <span className="text-[11px] text-slate-500">Listening for remote actions</span>
          </div>
          {recentActions.length === 0 ? (
            <p className="text-xs text-slate-500">
              Connected and listening. Any lock, alarm, notice, or GPS ping from your parent will
              appear here instantly.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {recentActions.map((line, i) => (
                <li
                  key={`${i}-${line}`}
                  className="text-xs text-slate-300 bg-slate-950 border border-slate-800/80 rounded-xl px-3 py-2 font-mono"
                >
                  {line}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="text-center pt-2">
          <button
            type="button"
            onClick={onExitToParentLogin}
            className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent hover:border-slate-800 transition-colors"
          >
            Switch to Parent Login
          </button>
        </div>
      </div>

      {/* Fix Permission Issues Helper Modal */}
      {isFixModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setIsFixModalOpen(false)}
        >
          <div
            className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Wrench className="w-4 h-4 text-teal-400" />
                <h2 className="text-sm font-bold text-white">Fix Permission Issues</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsFixModalOpen(false)}
                aria-label="Close"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 pb-safe overflow-y-auto space-y-3">
              <div className="flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-2xl p-3">
                <div className="text-xs text-slate-300">
                  <strong className="text-white">{allowedCount} / {permissionItems.length}</strong> device permissions ready
                </div>
                <button
                  type="button"
                  disabled={permBusy !== null}
                  onClick={() => void handleAllowAllRuntimePermissions()}
                  className="min-h-[36px] px-3 rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 font-bold text-xs shrink-0"
                >
                  {permBusy === 'all' ? 'Requesting...' : 'Allow All Runtime'}
                </button>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Re-request any blocked permission below. If your browser permanently blocked it, tap
                the lock icon in the address bar and set the permission to <strong>Allow</strong>.
              </p>
              {permissionItems
                .filter((p) => p.actionable)
                .map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.key}
                      className="bg-slate-950 border border-slate-800 rounded-2xl p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 text-xs font-bold text-white">
                          <Icon className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                          <span>{item.label}</span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-snug">{item.hint}</p>
                      </div>
                      {item.key !== 'remoteControl' && (
                        <button
                          type="button"
                          disabled={permBusy === item.key}
                          onClick={() => void handleRecheckPermission(item.key)}
                          className="min-h-[38px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-teal-300 border border-slate-700 shrink-0"
                        >
                          {permBusy === item.key
                            ? 'Checking...'
                            : item.status === 'granted'
                            ? 'Re-check'
                            : 'Enable'}
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Screen Mirroring Consent Modal (triggered by parent remote request) */}
      {mirrorConsentRequest && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-teal-500/40 rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center mx-auto text-teal-400">
              <Monitor className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-white">Screen Mirroring Requested</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                {stored.guardianEmail || 'Your parent'} asked to view your live screen. You can
                review your browser&apos;s share prompt and stop mirroring anytime.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setMirrorConsentRequest(null)}
                className="min-h-[46px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm border border-slate-700"
              >
                Decline
              </button>
              <button
                type="button"
                disabled={mirrorBusy}
                onClick={() => void startScreenMirroring()}
                className="min-h-[46px] rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 font-bold text-sm"
              >
                {mirrorBusy ? 'Opening...' : 'Start Mirroring'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Parent Message Notice Modal */}
      {parentNotice && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-teal-500/40 rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center mx-auto text-teal-400">
              <MessageSquare className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-white">{parentNotice.title}</h2>
              <p className="text-sm text-slate-300 leading-relaxed">{parentNotice.body}</p>
            </div>
            <button
              type="button"
              onClick={() => setParentNotice(null)}
              className="w-full min-h-[46px] rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm"
            >
              Got It
            </button>
          </div>
        </div>
      )}

      {/* Parent Ring Alarm Overlay */}
      {alarmActive && (
        <div className="fixed inset-0 z-50 bg-rose-950/95 backdrop-blur-md flex items-center justify-center p-4 animate-pulse">
          <div className="bg-slate-900 border-2 border-rose-500 rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-5 text-center">
            <div className="w-16 h-16 rounded-full bg-rose-500/20 border border-rose-500 flex items-center justify-center mx-auto text-rose-400">
              <Volume2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-extrabold text-white">Parent Device Alarm</h2>
              <p className="text-xs text-rose-200">
                Your parent triggered a remote loud ring to locate this device.
              </p>
            </div>
            <button
              type="button"
              onClick={stopAlarm}
              className="w-full min-h-[48px] rounded-xl bg-white hover:bg-slate-100 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-2"
            >
              <VolumeX className="w-4 h-4" />
              <span>Silence Alarm</span>
            </button>
          </div>
        </div>
      )}

      {/* Full-Screen Bedtime / Remote Device Lock Overlay (Emergency Dial Always Available) */}
      {isLocked && (
        <div className="fixed inset-0 z-40 bg-slate-950/95 backdrop-blur-lg flex items-center justify-center p-5">
          <div className="max-w-sm w-full bg-slate-900 border border-indigo-500/40 rounded-3xl p-6 text-center space-y-5 shadow-2xl">
            <div className="w-16 h-16 rounded-2xl bg-indigo-500/15 border border-indigo-500/40 flex items-center justify-center mx-auto text-indigo-400">
              <Lock className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-extrabold text-white">Device Locked by Parent</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Screen access is paused by FamilyGuard. This screen will unlock automatically when
                your parent lifts the lock.
              </p>
            </div>
            <div className="space-y-2.5 pt-2">
              <a
                href="tel:911"
                className="w-full min-h-[48px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm inline-flex items-center justify-center gap-2"
              >
                <Phone className="w-4 h-4" />
                <span>Emergency Call</span>
              </a>
              <button
                type="button"
                onClick={handleSendSos}
                disabled={sosBusy}
                className="w-full min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-rose-300 border border-slate-700 font-semibold text-xs inline-flex items-center justify-center gap-2"
              >
                <AlertTriangle className="w-4 h-4" />
                <span>Send SOS Alert to Parent</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
