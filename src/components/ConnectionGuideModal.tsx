import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Server,
  ShieldCheck,
  CheckCircle2,
  Copy,
  Code2,
  Radio,
  AlertCircle,
  Smartphone,
  KeyRound,
  Wifi,
} from 'lucide-react';
import { api, ApiClientError, describeApiError } from '../lib/apiClient';
import { ANDROID_SECTIONS, COMPANION_MANIFEST_XML } from '../data/manifestSpec';

interface ConnectionGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  pairingCode: string;
  childId: string;
  childName: string;
  expiresAt?: string;
}

type GuideTab = 'prd' | 'api' | 'android' | 'tester';
type TestState = { status: 'idle' | 'validating' | 'success' | 'error'; message?: string };

const METHOD_STYLES: Record<string, string> = {
  GET: 'bg-teal-500/20 text-teal-400',
  POST: 'bg-emerald-500/20 text-emerald-400',
  PUT: 'bg-indigo-500/20 text-indigo-300',
};

export const ConnectionGuideModal: React.FC<ConnectionGuideModalProps> = ({
  isOpen,
  onClose,
  pairingCode,
  childId,
  childName,
  expiresAt,
}) => {
  const [activeTab, setActiveTab] = useState<GuideTab>('prd');
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [testCodeInput, setTestCodeInput] = useState(pairingCode);
  const [testState, setTestState] = useState<TestState>({ status: 'idle' });
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    setTestCodeInput(pairingCode);
    setTestState({ status: 'idle' });
  }, [pairingCode]);

  useEffect(() => {
    if (!expiresAt) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  if (!isOpen) return null;

  const remainingSeconds = expiresAt
    ? Math.max(0, Math.floor((Date.parse(expiresAt) - nowTick) / 1000))
    : null;
  const codeExpired = remainingSeconds !== null && remainingSeconds <= 0;

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const handleTestPair = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = testCodeInput.trim();
    if (!/^\d{6}$/.test(code)) {
      setTestState({
        status: 'error',
        message: 'Enter the 6-digit code from the dashboard. This test validates without pairing a device.',
      });
      return;
    }

    setTestState({ status: 'validating' });
    try {
      const result = await api.validatePairingCode({ pairingCode: code });
      setTestState({
        status: 'success',
        message: `Code accepted for "${result.childName}". Dry run only — no device token was issued and the code was not consumed.`,
      });
    } catch (error) {
      const errorCode = error instanceof ApiClientError ? error.code : 'network_error';
      setTestState({ status: 'error', message: `${errorCode}: ${describeApiError(error)}` });
    }
  };

  const endpoint = (method: keyof typeof METHOD_STYLES, path: string, auth: boolean) => (
    <div className="flex items-center gap-2 flex-wrap">
      <span className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${METHOD_STYLES[method]}`}>{method}</span>
      <span className="font-mono text-xs text-white break-all">{path}</span>
      {auth && (
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/30">
          Bearer
        </span>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-4xl w-full min-w-0 max-h-[92dvh] sm:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 py-4 sm:p-6 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-900/90 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-teal-500/10 border border-teal-500/30 flex items-center justify-center text-teal-400 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-bold text-white truncate">
                System PRD &amp; Connection Guide
              </h1>
              <p className="text-xs text-slate-400 truncate">
                REST, WebSocket, and Android companion specs
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close guide"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-1 px-3 sm:px-6 py-1.5 sm:py-0 border-b border-slate-800 bg-slate-950/50 text-xs font-semibold shrink-0">
          <button
            onClick={() => setActiveTab('prd')}
            className={`min-h-[44px] py-2 px-2.5 sm:px-3 rounded-lg sm:rounded-none sm:border-b-2 transition-colors flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap ${
              activeTab === 'prd'
                ? 'bg-teal-500/15 sm:bg-transparent border border-teal-500/30 sm:border-0 sm:border-b-2 sm:border-teal-500 text-teal-400'
                : 'border border-transparent sm:border-0 sm:border-b-2 sm:border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>1. PRD</span>
          </button>
          <button
            onClick={() => setActiveTab('api')}
            className={`min-h-[44px] py-2 px-2.5 sm:px-3 rounded-lg sm:rounded-none sm:border-b-2 transition-colors flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap ${
              activeTab === 'api'
                ? 'bg-teal-500/15 sm:bg-transparent border border-teal-500/30 sm:border-0 sm:border-b-2 sm:border-teal-500 text-teal-400'
                : 'border border-transparent sm:border-0 sm:border-b-2 sm:border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Server className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">2. API</span>
            <span className="hidden sm:inline">2. REST &amp; WS API</span>
          </button>
          <button
            onClick={() => setActiveTab('android')}
            className={`min-h-[44px] py-2 px-2.5 sm:px-3 rounded-lg sm:rounded-none sm:border-b-2 transition-colors flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap ${
              activeTab === 'android'
                ? 'bg-teal-500/15 sm:bg-transparent border border-teal-500/30 sm:border-0 sm:border-b-2 sm:border-teal-500 text-teal-400'
                : 'border border-transparent sm:border-0 sm:border-b-2 sm:border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Code2 className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">3. Android</span>
            <span className="hidden sm:inline">3. Android Architecture</span>
          </button>
          <button
            onClick={() => setActiveTab('tester')}
            className={`min-h-[44px] py-2 px-2.5 sm:px-3 rounded-lg sm:rounded-none sm:border-b-2 transition-colors flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap ${
              activeTab === 'tester'
                ? 'bg-teal-500/15 sm:bg-transparent border border-teal-500/30 sm:border-0 sm:border-b-2 sm:border-teal-500 text-teal-400'
                : 'border border-transparent sm:border-0 sm:border-b-2 sm:border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Radio className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">4. Test</span>
            <span className="hidden sm:inline">4. Live Pairing Test</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 min-w-0 p-4 sm:p-6 overflow-y-auto overflow-x-hidden space-y-6 text-slate-300 text-xs sm:text-sm">
          {/* TAB 1: PRD */}
          {activeTab === 'prd' && (
            <div className="space-y-5">
              <div className="bg-slate-800/60 p-4 rounded-2xl border border-slate-700/60 space-y-2">
                <span className="text-xs font-bold text-teal-400 uppercase tracking-wider">Product Overview</span>
                <h2 className="text-base font-bold text-white">FamilyGuard Parental Control & Safety Ecosystem</h2>
                <p className="text-slate-300 text-xs leading-relaxed">
                  FamilyGuard provides parents with transparent, policy-compliant tools to manage screen time,
                  enforce web safety, monitor geofenced locations, and prevent digital distractions across Android
                  phones and tablets. The companion runs only while visibly disclosed, with a persistent status
                  notification and parental consent at setup.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/50 space-y-2">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" /> Core Functional Modules
                  </h3>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-300">
                    <li><strong>Daily Screen Time Allotment:</strong> Weekday vs weekend limits with automated locking.</li>
                    <li><strong>App Limiter & Blocking:</strong> Per-app daily quotas (e.g., 30m Roblox) or total blacklists (TikTok).</li>
                    <li><strong>Web Content Firewall:</strong> SafeSearch enforcement, category filters (Adult, Gambling, Violence), and domain lists.</li>
                    <li><strong>Geofenced Safe Zones:</strong> GPS boundary tracking (Home, School, Library) with arrival & exit alerts.</li>
                    <li><strong>Emergency SOS Pipeline:</strong> Instant distress signal sent from child to parent dashboard.</li>
                  </ul>
                </div>

                <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/50 space-y-2">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Server className="w-4 h-4 text-teal-400" /> Architecture Topology
                  </h3>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-300">
                    <li><strong>Web Dashboard (Parent):</strong> React client that owns policy edits and reads live telemetry over a server-push WebSocket.</li>
                    <li><strong>Sync Engine (this repo):</strong> Express REST + WebSocket server handling pairing codes, signed device tokens, policy versions and heartbeat presence. FCM is not required for the local flow.</li>
                    <li><strong>Companion App (Child):</strong> Android app using <code>UsageStatsManager</code> for usage, an overlay lock screen for enforcement, and a foreground sync service. DevicePolicyManager is used only on fully managed (device-owner) builds.</li>
                  </ul>
                </div>
              </div>

              <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/50 space-y-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-amber-400" /> Permissions the companion actually requests
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Deliberately trimmed to what a Play-policy-compliant parental-control app can declare. SMS, call
                  log, <code>CALL_PHONE</code> and <code>WRITE_CONTACTS</code> are <strong>not</strong> requested —
                  those are restricted to default dialer/messaging handlers. Emergency dialing uses{' '}
                  <code>ACTION_DIAL</code>, which needs no telephony permission.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[
                    'ACCESS_FINE_LOCATION',
                    'ACCESS_COARSE_LOCATION',
                    'CAMERA (QR pairing)',
                    'READ_CONTACTS',
                    'PACKAGE_USAGE_STATS *',
                    'SYSTEM_ALERT_WINDOW *',
                    'POST_NOTIFICATIONS',
                    'INTERNET / ACCESS_NETWORK_STATE',
                    'FOREGROUND_SERVICE(_DATA_SYNC)',
                    'RECEIVE_BOOT_COMPLETED',
                  ].map((permission) => (
                    <span
                      key={permission}
                      className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-300 break-all"
                    >
                      {permission}
                    </span>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">
                  * Granted by the parent through system Settings (Usage Access / Display over other apps), not a runtime dialog.
                </p>
              </div>

              <div className="bg-emerald-500/10 p-4 rounded-xl border border-emerald-500/30 text-xs text-emerald-300 space-y-1">
                <span className="font-bold block text-sm">Policy & Legal Compliance Note</span>
                <p>
                  To adhere to Google Play Developer Policies, COPPA and GDPR-K, the companion must disclose every
                  monitoring feature during onboarding, keep a persistent notification while syncing, and obtain
                  verified parental consent. Covert tracking, SMS/call-log harvesting and Accessibility-based
                  blocking are explicitly out of scope for v1. Enforcement is best-effort: the overlay can be
                  defeated by rebooting or revoking permissions, and the app must always leave the emergency
                  dialer reachable.
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: API SPECS */}
          {activeTab === 'api' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-white">Client-to-Server Protocol</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  All bodies are JSON. Errors use <code className="font-mono">{'{ "error": { "code", "message" } }'}</code>.
                  The dashboard talks REST for mutations; the server pushes state over <code>/ws</code> (read-only).
                </p>
              </div>

              {/* Dashboard endpoints */}
              <div className="space-y-3">
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                  {endpoint('POST', '/api/children', false)}
                  <p className="text-xs text-slate-400">
                    Registers (or re-registers an unpaired) child and issues a single-use 6-digit code. Idempotent
                    while unpaired; returns <code>409 already_paired</code> if a device token exists.
                  </p>
                  <pre className="bg-slate-900 p-3 rounded-lg text-[11px] font-mono text-slate-300 max-w-full overflow-x-auto">
{`// Request
{
  "childId": "${childId || 'child-1730000000000'}",
  "name": "${childName}",
  "deviceName": "Kid's Phone",
  "deviceModel": "Android Device",
  "dailyLimitMinutes": 150,
  "timezone": "UTC"
}

// 201 Created
{
  "childId": "${childId || 'child-1730000000000'}",
  "pairingCode": "482913",
  "expiresAt": "2026-12-01T18:45:00.000Z",
  "ttlSeconds": 3600,
  "paired": false
}`}
                  </pre>
                </div>

                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                  {endpoint('GET', '/api/children/:childId/pairing-code', false)}
                  {endpoint('POST', '/api/children/:childId/pairing-code', false)}
                  <p className="text-xs text-slate-400">
                    Read the current code + expiry, or regenerate it (previous code is invalidated immediately).
                    The dashboard shows a live countdown and copies this code for the child device.
                  </p>
                </div>

                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                  {endpoint('PUT', '/api/children/:childId/policy', false)}
                  <p className="text-xs text-slate-400">
                    Pushes the full policy snapshot; the server bumps <code>policyVersion</code> monotonically and
                    broadcasts <code>policy.updated</code> on the WebSocket.
                  </p>
                  <pre className="bg-slate-900 p-3 rounded-lg text-[11px] font-mono text-slate-300 max-w-full overflow-x-auto">
{`{
  "dailyLimitMinutes": 150,
  "isInternetPaused": false,
  "isBedtimeActive": false,
  "timezone": "UTC",
  "schedule": { "weekdayLimitMinutes": 150, "weekendLimitMinutes": 240,
                "bedtimeEnabled": true, "bedtimeStart": "21:30",
                "bedtimeEnd": "07:00", "bedtimeDays": [0,1,2,3,4,5,6],
                "schoolHoursEnabled": true, "schoolHoursStart": "08:30",
                "schoolHoursEnd": "15:00", "schoolDays": [1,2,3,4,5] },
  "appLimits": [
    { "packageName": "com.roblox.client", "name": "Roblox",
      "status": "limited", "dailyLimitMinutes": 30 }
  ],
  "webFilters": { "safeSearch": true, "blockAdult": true,
                  "blockGambling": true, "customBlockedUrls": [], "customAllowedUrls": [] }
}`}
                  </pre>
                </div>

                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                  {endpoint('GET', '/api/children/:childId/status', false)}
                  <p className="text-xs text-slate-400">
                    Admin view: <code>paired</code>, <code>isOnline</code>, <code>lastSeenAt</code>, battery,
                    screen-time, <code>policyVersion</code>, <code>policyAckedVersion</code>, heartbeat count.
                  </p>
                </div>
              </div>

              {/* Device endpoints */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-white">Device (companion app) endpoints</h3>

                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                  {endpoint('POST', '/api/device/pair', false)}
                  <p className="text-xs text-slate-400">
                    Exchanges the 6-digit code for an HMAC-signed, expiring device token. The code is single-use;
                    ten wrong attempts lock it. <code>dryRun: true</code> validates without consuming the code or
                    issuing a token — that is what the Live Pairing Test below uses.
                  </p>
                  <pre className="bg-slate-900 p-3 rounded-lg text-[11px] font-mono text-slate-300 max-w-full overflow-x-auto">
{`// Request
{
  "pairingCode": "${pairingCode || '482913'}",
  "deviceUid": "android_id_sha256",
  "deviceModel": "Android Device",
  "osVersion": "Android 13",
  "appVersion": "1.0.0",
  "dryRun": false
}

// 200 OK (paired)
{
  "status": "paired",
  "childId": "${childId || 'child-1730000000000'}",
  "childName": "${childName}",
  "deviceName": "Kid's Phone",
  "consumed": true,
  "syncIntervalSeconds": 60,
  "deviceToken": "<b64url-payload>.<b64url-hmac>",
  "tokenExpiresAt": "2026-12-02T16:45:00.000Z",
  "policy": { "version": 3, "dailyAllowanceMinutes": 150, "internetPaused": false, "appLimits": [] }
}

// dryRun: true -> { "status": "valid", "consumed": false, ...no token, policy unchanged }`}
                  </pre>
                </div>

                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                  {endpoint('GET', '/api/device/policy', true)}
                  <p className="text-xs text-slate-400">
                    Returns <code>{'{ policyVersion, updatedAt, policy }'}</code> for the calling device. Poll when
                    stale; the heartbeat response also flags staleness.
                  </p>
                </div>

                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                  {endpoint('POST', '/api/device/heartbeat', true)}
                  <p className="text-xs text-slate-400">
                    Presence + telemetry. Any heartbeat flips the dashboard ONLINE; silence for 120 s triggers a
                    server-side OFFLINE event.
                  </p>
                  <pre className="bg-slate-900 p-3 rounded-lg text-[11px] font-mono text-slate-300 max-w-full overflow-x-auto">
{`// Request
{
  "batteryLevel": 82,
  "isCharging": false,
  "screenTimeMinutes": 96,
  "perAppUsage": [ { "packageName": "com.roblox.client", "minutes": 24 } ],
  "foregroundPackage": "com.roblox.client",
  "location": { "lat": 37.7749, "lng": -122.4194, "accuracyMeters": 12 },
  "policyVersionApplied": 3
}

// Response
{ "ok": true, "serverTime": "...", "policyVersion": 3, "policyStale": false }`}
                  </pre>
                </div>

                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                  {endpoint('POST', '/api/device/unpair', true)}
                  <p className="text-xs text-slate-400">
                    Revokes the token server-side (the token id is recorded), so a copied token stops working
                    immediately.
                  </p>
                </div>
              </div>

              {/* WebSocket */}
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                <div className="flex items-center gap-2">
                  <Wifi className="w-4 h-4 text-teal-400" />
                  <h3 className="text-sm font-bold text-white">WebSocket <code className="font-mono text-xs">/ws</code></h3>
                </div>
                <p className="text-xs text-slate-400">
                  Server → dashboard only. The client may send <code>{'{ "type": "ping" }'}</code> and receives{' '}
                  <code>pong</code>. A snapshot is sent on connect; the dashboard also reconnects on tab visibility.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'snapshot',
                    'device.paired',
                    'device.heartbeat',
                    'device.offline',
                    'device.unpaired',
                    'policy.updated',
                    'pong',
                    'error',
                  ].map((event) => (
                    <span
                      key={event}
                      className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-teal-300"
                    >
                      {event}
                    </span>
                  ))}
                </div>
              </div>

              {/* Error codes */}
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                <h3 className="text-sm font-bold text-white">Error codes</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] font-mono text-slate-400">
                  <span>400 invalid_payload</span>
                  <span>401 invalid_token / token_expired</span>
                  <span>403 token_revoked</span>
                  <span>404 unknown_child / unknown_code</span>
                  <span>409 already_paired / code_consumed</span>
                  <span>410 code_expired</span>
                  <span>429 rate_limited / code_locked</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: ANDROID ARCHITECTURE */}
          {activeTab === 'android' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-white">Android Companion Client Architecture</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  How the Android client tracks usage, syncs policy and enforces limits on the child device.
                </p>
              </div>

              <div className="space-y-3">
                {ANDROID_SECTIONS.map((section) => (
                  <div key={section.number} className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/50 min-w-0">
                    <h3 className="text-sm font-bold text-white mb-1">
                      {section.number}. {section.title}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed mb-2 whitespace-pre-line">{section.intro}</p>
                    <pre
                      className={`bg-slate-950 p-3 rounded-lg text-[11px] font-mono max-w-full overflow-x-auto ${
                        section.accent === 'teal'
                          ? 'text-teal-300'
                          : section.accent === 'indigo'
                          ? 'text-indigo-300'
                          : 'text-emerald-300'
                      }`}
                    >
                      {section.code}
                    </pre>
                  </div>
                ))}

                <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/50 min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-2 gap-2">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Code2 className="w-4 h-4 text-teal-400 shrink-0" />
                      <span>4. AndroidManifest.xml (compliant permission set)</span>
                    </h3>
                    <button
                      onClick={() => copyToClipboard(COMPANION_MANIFEST_XML, 'manifest')}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-300 hover:text-white flex items-center justify-center gap-1.5 shrink-0 self-start sm:self-auto transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedText === 'manifest' ? 'Copied XML!' : 'Copy Manifest XML'}</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed mb-2">
                    Paste this into <code>src/main/AndroidManifest.xml</code>. It declares only the trimmed,
                    Play-compliant set: location, camera (QR pairing), read-only contacts, usage access + overlay
                    for enforcement, notifications, network, and the <code>dataSync</code> foreground service.
                    SMS, call log and telephony permissions are intentionally absent.
                  </p>
                  <pre className="bg-slate-950 p-3 rounded-lg text-[11px] font-mono text-emerald-300 max-w-full overflow-auto max-h-80 border border-slate-800">
                    {COMPANION_MANIFEST_XML}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: LIVE PAIRING TESTER */}
          {activeTab === 'tester' && (
            <div className="space-y-5">
              <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/50">
                <h3 className="text-base font-bold text-white">Live Pairing Validation Sandbox</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Validates against the running FamilyGuard server using a dry run — the code is checked but{' '}
                  <strong>not consumed</strong> and no device token is issued. Use it to prove the backend is
                  reachable before installing the companion.
                </p>

                <div className="mt-4 p-4 rounded-2xl bg-slate-900 border border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="space-y-1 text-center sm:text-left">
                    <span className="text-xs text-slate-400">Current Pairing Code for {childName}:</span>
                    {pairingCode ? (
                      <div className="text-2xl font-mono font-extrabold text-emerald-400 tracking-wider">
                        {pairingCode}
                      </div>
                    ) : (
                      <div className="text-sm font-semibold text-slate-500 italic">No active code</div>
                    )}
                    {remainingSeconds !== null && (
                      <div className={`text-[11px] font-mono ${codeExpired ? 'text-rose-400' : 'text-slate-400'}`}>
                        {codeExpired
                          ? 'Expired — regenerate from the Overview tab'
                          : `Expires in ${Math.floor(remainingSeconds / 60)}m ${String(remainingSeconds % 60).padStart(2, '0')}s`}
                      </div>
                    )}
                  </div>

                  <form onSubmit={handleTestPair} className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={testCodeInput}
                      onChange={(e) => setTestCodeInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="6-digit code"
                      className="bg-slate-800 border border-slate-600 rounded-xl px-3 py-2.5 text-base sm:text-xs text-white font-mono tracking-widest text-center sm:text-left w-full sm:w-36 min-h-[44px]"
                    />
                    <button
                      type="submit"
                      disabled={testState.status === 'validating'}
                      className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-colors whitespace-nowrap"
                    >
                      {testState.status === 'validating' ? 'Validating…' : 'Verify Handshake'}
                    </button>
                  </form>
                </div>

                {testState.status === 'validating' && (
                  <div className="mt-3 text-xs text-slate-400 flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full border-2 border-teal-400 border-t-transparent animate-spin" />
                    <span>Calling POST /api/device/pair with dryRun…</span>
                  </div>
                )}

                {testState.status === 'success' && (
                  <div className="mt-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block">Pairing handshake verified</span>
                      <span>{testState.message}</span>
                    </div>
                  </div>
                )}

                {testState.status === 'error' && (
                  <div className="mt-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{testState.message}</span>
                  </div>
                )}

                <div className="mt-4 flex items-start gap-2 text-[11px] text-slate-500">
                  <Smartphone className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                  <span>
                    Repeat failures return <code>rate_limited</code> after 20 attempts per minute, and{' '}
                    <code>unknown_code</code> once the code is consumed or regenerated. Restart the backend with{' '}
                    <code>npm run dev</code> if you see <code>network_error</code>.
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 pb-safe border-t border-slate-800 bg-slate-950 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-750 text-white text-xs font-semibold transition-colors"
          >
            Close Guide
          </button>
        </div>
      </div>
    </div>
  );
};
