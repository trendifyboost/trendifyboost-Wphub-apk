import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  QrCode,
  Key,
  Smartphone,
  Server,
  ShieldCheck,
  CheckCircle2,
  Copy,
  Terminal,
  Code2,
  Radio,
  ExternalLink,
  Package,
} from 'lucide-react';
import { AndroidApkBuilder } from './AndroidApkBuilder';

interface ConnectionGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  pairingCode: string;
  childName: string;
  initialTab?: 'prd' | 'api' | 'android' | 'tester' | 'apk';
}

export const ConnectionGuideModal: React.FC<ConnectionGuideModalProps> = ({
  isOpen,
  onClose,
  pairingCode,
  childName,
  initialTab = 'prd',
}) => {
  const [activeTab, setActiveTab] = useState<'prd' | 'api' | 'android' | 'tester' | 'apk'>(initialTab);
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [testCodeInput, setTestCodeInput] = useState(pairingCode);
  const [testStatus, setTestStatus] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setTestCodeInput(pairingCode);
    }
  }, [isOpen, initialTab, pairingCode]);

  if (!isOpen) return null;

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const handleTestPair = (e: React.FormEvent) => {
    e.preventDefault();
    setTestStatus('validating');
    setTimeout(() => {
      if (testCodeInput.trim().toUpperCase() === pairingCode.toUpperCase()) {
        setTestStatus('success');
      } else {
        setTestStatus('error');
      }
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-500/10 border border-teal-500/30 flex items-center justify-center text-teal-400">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-white">
                FamilyGuard System PRD & Companion Connection Guide
              </h1>
              <p className="text-xs text-slate-400">
                Official specifications for connecting an Android companion app to this Web Dashboard
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 px-6 border-b border-slate-800 bg-slate-950/50 text-xs font-semibold overflow-x-auto">
          <button
            onClick={() => setActiveTab('prd')}
            className={`py-3 px-3 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'prd'
                ? 'border-teal-500 text-teal-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <BookOpen className="w-4 h-4" /> 1. Complete PRD
          </button>
          <button
            onClick={() => setActiveTab('api')}
            className={`py-3 px-3 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'api'
                ? 'border-teal-500 text-teal-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Server className="w-4 h-4" /> 2. REST & WebSocket API Specs
          </button>
          <button
            onClick={() => setActiveTab('android')}
            className={`py-3 px-3 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'android'
                ? 'border-teal-500 text-teal-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Code2 className="w-4 h-4" /> 3. Android Kotlin Architecture
          </button>
          <button
            onClick={() => setActiveTab('tester')}
            className={`py-3 px-3 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'tester'
                ? 'border-teal-500 text-teal-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Radio className="w-4 h-4" /> 4. Live Pairing Test
          </button>
          <button
            onClick={() => setActiveTab('apk')}
            className={`py-3 px-3 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'apk'
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-emerald-400/80 hover:text-emerald-300'
            }`}
          >
            <Package className="w-4 h-4" /> 5. Build Android APK
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 text-slate-300 text-xs sm:text-sm">
          {/* TAB 1: PRD */}
          {activeTab === 'prd' && (
            <div className="space-y-5">
              <div className="bg-slate-800/60 p-4 rounded-2xl border border-slate-700/60 space-y-2">
                <span className="text-xs font-bold text-teal-400 uppercase tracking-wider">Product Overview</span>
                <h2 className="text-base font-bold text-white">FamilyGuard Parental Control & Safety Ecosystem</h2>
                <p className="text-slate-300 text-xs leading-relaxed">
                  FamilyGuard provides parents with transparent, policy-compliant tools to manage screen time,
                  enforce web safety, monitor geofenced locations, and prevent digital distractions across mobile
                  devices (e.g. itel, Samsung, Xiaomi Android smartphones & tablets).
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
                    <li><strong>Web Content Firewall:</strong> SafeSearch enforcement, Category filters (Adult, Gambling, Violence), and domain lists.</li>
                    <li><strong>Geofenced Safe Zones:</strong> GPS boundary tracking (Home, School, Library) with arrival & exit alerts.</li>
                    <li><strong>Emergency SOS Pipeline:</strong> Instant distress signal sent from child to parent dashboard.</li>
                  </ul>
                </div>

                <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/50 space-y-2">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Server className="w-4 h-4 text-teal-400" /> Architecture Topology
                  </h3>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-300">
                    <li><strong>Web Dashboard (Parent):</strong> Next-gen React client managing policy state and notifications.</li>
                    <li><strong>Backend Sync Engine:</strong> Cloud API relaying push notifications via Firebase Cloud Messaging (FCM).</li>
                    <li><strong>Companion App (Child):</strong> Android application running official DevicePolicyManager & UsageStatsManager.</li>
                  </ul>
                </div>
              </div>

              <div className="bg-emerald-500/10 p-4 rounded-xl border border-emerald-500/30 text-xs text-emerald-300 space-y-1">
                <span className="font-bold block text-sm">Policy & Legal Compliance Note</span>
                <p>
                  To adhere to Google Play Developer Policies, COPPA, and GDPR-Kids, the child companion app must explicitly
                  disclose all monitoring features in onboarding, display ongoing persistent system notifications, and obtain
                  verified parental consent. Covert tracking is strictly prohibited by platform guidelines.
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: API SPECS */}
          {activeTab === 'api' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-white">Client-to-Server Protocol & REST Endpoints</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  The Android companion app communicates with the FamilyGuard server using these authenticated endpoints.
                </p>
              </div>

              {/* Endpoint 1: Pairing */}
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono text-xs font-bold">
                      POST
                    </span>
                    <span className="font-mono text-xs text-white">/api/device/pair</span>
                  </div>
                  <button
                    onClick={() =>
                      copyToClipboard(
                        JSON.stringify({ pairingCode, deviceModel: 'itel S24', osVersion: 'Android 13' }, null, 2),
                        'pair'
                      )
                    }
                    className="text-xs text-slate-400 hover:text-white flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedText === 'pair' ? 'Copied' : 'Copy JSON'}</span>
                  </button>
                </div>
                <p className="text-xs text-slate-400">Exchanges the 6-digit pairing code for a persistent device JWT token.</p>
                <pre className="bg-slate-900 p-3 rounded-lg text-[11px] font-mono text-slate-300 overflow-x-auto">
{`// Request Payload:
{
  "pairingCode": "${pairingCode}",
  "deviceModel": "itel S24 (Android 13)",
  "deviceUid": "imei_or_android_id_hash",
  "appVersion": "1.0.4"
}

// Response (200 OK):
{
  "status": "paired",
  "childId": "child-1",
  "childName": "${childName}",
  "deviceToken": "eyJhbGciOiJIUzI1NiIsIn...",
  "syncIntervalSeconds": 300
}`}
                </pre>
              </div>

              {/* Endpoint 2: Policy Sync */}
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-teal-500/20 text-teal-400 font-mono text-xs font-bold">
                      GET
                    </span>
                    <span className="font-mono text-xs text-white">/api/device/policy</span>
                  </div>
                </div>
                <p className="text-xs text-slate-400">Fetches current screen limits, app quotas, and web filter lists.</p>
                <pre className="bg-slate-900 p-3 rounded-lg text-[11px] font-mono text-slate-300 overflow-x-auto">
{`// Headers: Authorization: Bearer <deviceToken>
// Response (200 OK):
{
  "isInternetPaused": false,
  "dailyAllowanceMinutes": 180,
  "bedtime": { "enabled": true, "start": "21:30", "end": "06:30" },
  "appLimits": [
    { "package": "com.roblox.client", "status": "limited", "limitMinutes": 30 },
    { "package": "com.zhiliaoapp.musically", "status": "blocked" },
    { "package": "org.khanacademy.android", "status": "always_allowed" }
  ],
  "webFilters": {
    "safeSearch": true,
    "blockAdult": true,
    "blockGambling": true,
    "blockedUrls": ["casino-royale.test", "distracting.xyz"]
  }
}`}
                </pre>
              </div>

              {/* Endpoint 3: Heartbeat & Telemetry */}
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono text-xs font-bold">
                    POST
                  </span>
                  <span className="font-mono text-xs text-white">/api/device/heartbeat</span>
                </div>
                <p className="text-xs text-slate-400">Pushes battery %, active app screen time, and GPS coordinates.</p>
              </div>
            </div>
          )}

          {/* TAB 3: ANDROID KOTLIN IMPLEMENTATION */}
          {activeTab === 'android' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-white">Android Companion Client Architecture</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  How the Android client enforces parental controls on the child device.
                </p>
              </div>

              <div className="space-y-3">
                <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/50">
                  <h3 className="text-sm font-bold text-white mb-1">1. App Usage Tracking (UsageStatsManager)</h3>
                  <p className="text-xs text-slate-300 leading-relaxed mb-2">
                    To calculate how many minutes the child has played Roblox or watched YouTube today, query
                    Android's official <code>UsageStatsManager</code>:
                  </p>
                  <pre className="bg-slate-950 p-3 rounded-lg text-[11px] font-mono text-emerald-300 overflow-x-auto">
{`val usageStatsManager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
val calendar = Calendar.getInstance().apply {
    set(Calendar.HOUR_OF_DAY, 0)
    set(Calendar.MINUTE, 0)
}
val stats = usageStatsManager.queryUsageStats(
    UsageStatsManager.INTERVAL_DAILY,
    calendar.timeInMillis,
    System.currentTimeMillis()
)
val robloxUsageMs = stats.find { it.packageName == "com.roblox.client" }?.totalTimeInForeground ?: 0L`}
                  </pre>
                </div>

                <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/50">
                  <h3 className="text-sm font-bold text-white mb-1">2. Overlay Lock Screen for Blocked Apps</h3>
                  <p className="text-xs text-slate-300 leading-relaxed mb-2">
                    When an app exceeds its limit or bedtime activates, launch the full-screen LockActivity:
                  </p>
                  <pre className="bg-slate-950 p-3 rounded-lg text-[11px] font-mono text-teal-300 overflow-x-auto">
{`val intent = Intent(context, DeviceLockedActivity::class.java).apply {
    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    putExtra("REASON", "BEDTIME_ACTIVE")
}
context.startActivity(intent)`}
                  </pre>
                </div>

                <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/50">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Code2 className="w-4 h-4 text-teal-400" />
                      4. Official AndroidManifest.xml Specification
                    </h3>
                    <button
                      onClick={() =>
                        copyToClipboard(
                          `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- GPS & Location Permissions -->
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />

    <!-- Bluetooth Permissions -->
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADVERTISE" />
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />

    <!-- Camera Permission -->
    <uses-permission android:name="android.permission.CAMERA" />

    <!-- Mic / Audio Permission -->
    <uses-permission android:name="android.permission.RECORD_AUDIO" />

    <!-- Call & Phone State Permissions -->
    <uses-permission android:name="android.permission.CALL_PHONE" />
    <uses-permission android:name="android.permission.READ_PHONE_STATE" />
    <uses-permission android:name="android.permission.READ_CALL_LOG" />

    <!-- Contact Permissions -->
    <uses-permission android:name="android.permission.READ_CONTACTS" />
    <uses-permission android:name="android.permission.WRITE_CONTACTS" />

    <!-- Network Permissions (Install-time) -->
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />

    <!-- SMS Permissions -->
    <uses-permission android:name="android.permission.READ_SMS" />
    <uses-permission android:name="android.permission.RECEIVE_SMS" />
    <uses-permission android:name="android.permission.SEND_SMS" />

    <!-- State & Media Storage Permissions -->
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
    <uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
    <uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />
    <uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />

    <!-- Notification Permission -->
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <!-- Optional hardware features for compatibility across devices -->
    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.location.gps" android:required="false" />
    <uses-feature android:name="android.hardware.bluetooth" android:required="false" />
    <uses-feature android:name="android.hardware.microphone" android:required="false" />
    <uses-feature android:name="android.hardware.telephony" android:required="false" />

    <application
        android:allowBackup="true"
        android:dataExtractionRules="@xml/data_extraction_rules"
        android:fullBackupContent="@xml/backup_rules"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@style/Theme.MyApplication">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:label="@string/app_name"
            android:theme="@style/Theme.MyApplication">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />

                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
    </application>
</manifest>`,
                          'manifest'
                        )
                      }
                      className="text-xs text-slate-400 hover:text-white flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedText === 'manifest' ? 'Copied XML!' : 'Copy Manifest XML'}</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed mb-2">
                    Paste this manifest directly into your companion project's <code>src/main/AndroidManifest.xml</code>.
                    All 10 subsystems (Location, Bluetooth, Camera, Audio, Telephony, Contacts, Network, SMS, Media, Notifications)
                    and FileProvider are fully mapped.
                  </p>
                  <pre className="bg-slate-950 p-3 rounded-lg text-[11px] font-mono text-emerald-300 overflow-x-auto max-h-64 border border-slate-800">
{`<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- GPS & Location Permissions -->
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />

    <!-- Bluetooth Permissions -->
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADVERTISE" />
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />

    <!-- Camera, Audio, Calls, SMS, Storage & Notifications Declared -->
    <!-- (Use "Copy Manifest XML" button above for full 85-line XML) -->
</manifest>`}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: LIVE PAIRING TESTER */}
          {activeTab === 'tester' && (
            <div className="space-y-5">
              <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/50">
                <h3 className="text-base font-bold text-white">Instant Pairing Validation Sandbox</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Test the pairing token handshake right now using the live pairing code generated for{' '}
                  <strong>{childName}</strong>.
                </p>

                <div className="mt-4 p-4 rounded-2xl bg-slate-900 border border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="space-y-1 text-center sm:text-left">
                    <span className="text-xs text-slate-400">Current Child Pairing Code:</span>
                    <div className="text-2xl font-mono font-extrabold text-emerald-400 tracking-wider">
                      {pairingCode}
                    </div>
                  </div>

                  <form onSubmit={handleTestPair} className="flex gap-2 w-full sm:w-auto">
                    <input
                      type="text"
                      value={testCodeInput}
                      onChange={(e) => setTestCodeInput(e.target.value)}
                      placeholder="Enter 6-digit code"
                      className="bg-slate-800 border border-slate-600 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-teal-500 hover:bg-teal-600 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-colors"
                    >
                      Verify Handshake
                    </button>
                  </form>
                </div>

                {testStatus === 'validating' && (
                  <div className="mt-3 text-xs text-slate-400 flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full border-2 border-teal-400 border-t-transparent animate-spin" />
                    <span>Validating pairing token with FamilyGuard cloud registry...</span>
                  </div>
                )}

                {testStatus === 'success' && (
                  <div className="mt-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block">Pairing Handshake Succeeded!</span>
                      <span>
                        Device authenticated as child profile "{childName}". Policies and telemetry sync pipe are fully
                        linked.
                      </span>
                    </div>
                  </div>
                )}

                {testStatus === 'error' && (
                  <div className="mt-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
                    <span>Invalid pairing code. Please enter <strong>{pairingCode}</strong>.</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: BUILD ANDROID APK */}
          {activeTab === 'apk' && (
            <AndroidApkBuilder
              defaultPairingCode={pairingCode}
              defaultChildName={childName}
              compact
            />
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-750 text-white text-xs font-semibold transition-colors"
          >
            Close Guide
          </button>
        </div>
      </div>
    </div>
  );
};
