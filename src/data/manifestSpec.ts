// Single source of truth for the Android companion manifest shown in the
// dashboard. The preview and the "Copy Manifest XML" button both read this,
// so the guide can never drift from the copyable text again.

export const COMPANION_MANIFEST_XML = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- Location: foreground telemetry + geofence checks (no covert tracking) -->
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />

    <!-- Camera & Microphone: QR pairing and disclosed check-ins (visible OS indicator) -->
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />

    <!-- Screen-time enforcement (user grants Usage Access + Display over other apps) -->
    <uses-permission android:name="android.permission.PACKAGE_USAGE_STATS"
        tools:ignore="ProtectedPermissions" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />

    <!-- Foreground sync service, battery reliability, media projection, and boot restore -->
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
    <uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />

    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.microphone" android:required="false" />
    <uses-feature android:name="android.hardware.location.gps" android:required="false" />

    <application
        android:allowBackup="false"
        android:dataExtractionRules="@xml/data_extraction_rules"
        android:fullBackupContent="@xml/backup_rules"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:networkSecurityConfig="@xml/network_security_config"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@style/Theme.FamilyGuardCompanion">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:label="@string/app_name"
            android:theme="@style/Theme.FamilyGuardCompanion">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <activity
            android:name=".ui.DeviceLockedActivity"
            android:excludeFromRecents="true"
            android:exported="false"
            android:showWhenLocked="true"
            android:turnScreenOn="true"
            android:theme="@style/Theme.FamilyGuardCompanion" />

        <!-- Device Administrator for transparent screen lock & accidental uninstall protection -->
        <receiver
            android:name=".admin.FamilyGuardDeviceAdminReceiver"
            android:description="@string/device_admin_description"
            android:exported="true"
            android:label="@string/app_name"
            android:permission="android.permission.BIND_DEVICE_ADMIN">
            <meta-data
                android:name="android.app.device_admin"
                android:resource="@xml/device_admin" />
            <intent-filter>
                <action android:name="android.app.action.DEVICE_ADMIN_ENABLED" />
            </intent-filter>
        </receiver>

        <!-- Persistent visible Foreground Service for policy sync & geofences -->
        <service
            android:name=".sync.CompanionSyncService"
            android:exported="false"
            android:foregroundServiceType="dataSync|location" />

        <!-- Local DNS/Domain Web Content Firewall (no external VPN proxy required) -->
        <service
            android:name=".filter.WebFilterVpnService"
            android:exported="false"
            android:permission="android.permission.BIND_VPN_SERVICE">
            <intent-filter>
                <action android:name="android.net.VpnService" />
            </intent-filter>
        </service>

        <!-- Disclosed Accessibility Service for bedtime & daily screen-limit enforcement -->
        <service
            android:name=".service.FamilyGuardAccessibilityService"
            android:exported="true"
            android:label="@string/app_name"
            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE">
            <intent-filter>
                <action android:name="android.accessibilityservice.AccessibilityService" />
            </intent-filter>
            <meta-data
                android:name="android.accessibilityservice"
                android:resource="@xml/accessibility_service_config" />
        </service>

        <!-- Transparent, consented MediaProjection screen mirroring service -->
        <service
            android:name=".service.ScreenMirrorService"
            android:exported="false"
            android:foregroundServiceType="mediaProjection" />

        <receiver
            android:name=".sync.BootReceiver"
            android:enabled="true"
            android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
            </intent-filter>
        </receiver>
    </application>
</manifest>`;

export interface AndroidGuideSection {
  number: number;
  title: string;
  intro: string;
  code: string;
  accent: 'emerald' | 'teal' | 'indigo';
}

export const ANDROID_SECTIONS: AndroidGuideSection[] = [
  {
    number: 1,
    title: 'App Usage Tracking (UsageStatsManager)',
    intro:
      'Query per-app foreground time since local midnight. The user must grant Usage Access (Settings > Special app access). Check it with AppOpsManager before trusting the numbers.',
    code: `val usageStatsManager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
val calendar = Calendar.getInstance().apply {
    set(Calendar.HOUR_OF_DAY, 0)
    set(Calendar.MINUTE, 0)
    set(Calendar.SECOND, 0)
}
val stats = usageStatsManager.queryUsageStats(
    UsageStatsManager.INTERVAL_DAILY,
    calendar.timeInMillis,
    System.currentTimeMillis()
)
val robloxUsageMs = stats.find { it.packageName == "com.roblox.client" }
    ?.totalTimeInForeground ?: 0L

val appOps = context.getSystemService(AppOpsManager::class.java)
val usageAccessGranted = appOps.unsafeCheckOpNoThrow(
    AppOpsManager.OPSTR_GET_USAGE_STATS,
    Process.myUid(),
    context.packageName
) == AppOpsManager.MODE_ALLOWED`,
    accent: 'emerald',
  },
  {
    number: 2,
    title: 'Overlay Lock Screen for Blocked Apps',
    intro:
      'When the evaluator returns Locked, launch a full-screen activity on top of the foreground app. It always exposes the emergency dialer (ACTION_DIAL) so calling is never blocked.',
    code: `val intent = Intent(context, DeviceLockedActivity::class.java).apply {
    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    putExtra("REASON", "BEDTIME_ACTIVE")
}
context.startActivity(intent)

// Inside DeviceLockedActivity — emergency calling stays reachable
binding.btnEmergencyDial.setOnClickListener {
    startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:911")))
}`,
    accent: 'teal',
  },
  {
    number: 3,
    title: 'Foreground Sync + Enforcement Loop',
    intro:
      'A sticky dataSync foreground service polls policy, evaluates usage, applies the lock and pushes a heartbeat every 60 s. All decision logic lives in a pure PolicyEvaluator so it is unit-testable without Android.',
    code: `// CompanionSyncService.kt — foregroundServiceType="dataSync"
class CompanionSyncService : LifecycleService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForeground(SYNC_NOTIFICATION_ID, buildNotification())
        scope.launch {
            while (isActive) {
                val policy = api.ensurePolicy(cache)            // GET /api/device/policy
                val decision = PolicyEvaluator.evaluate(        // pure, unit-tested
                    nowMillis = System.currentTimeMillis(),
                    policy = policy,
                    usage = usageReader.todayUsage(policy.appLimits),
                    foregroundPackage = usageReader.foregroundPackage()
                )
                lockController.apply(decision)                  // no-op when Allowed
                api.heartbeat(                                  // POST /api/device/heartbeat
                    policyVersionApplied = policy.version,
                    snapshot = usageReader.snapshot()
                )
                delay(60_000)
            }
        }
        return START_STICKY
    }
}

// PolicyEvaluator.kt — no Android imports, runs in plain JVM tests
sealed interface Decision {
    data object Allowed : Decision
    data class Locked(val reason: Reason) : Decision
    enum class Reason { BEDTIME, APP_LIMIT, DAILY_LIMIT, INTERNET_PAUSED, SCHEDULE }
}

object PolicyEvaluator {
    fun evaluate(
        nowMillis: Long,
        policy: Policy,
        usage: UsageSnapshot,
        foregroundPackage: String?
    ): Decision {
        return when {
            policy.bedtimeActive -> Decision.Locked(Decision.Reason.BEDTIME)
            policy.internetPaused -> Decision.Locked(Decision.Reason.INTERNET_PAUSED)
            usage.totalMinutes >= policy.dailyAllowanceMinutes -> Decision.Locked(Decision.Reason.DAILY_LIMIT)
            else -> Decision.Allowed
        }
    }
}

// State machine:
// UNPAIRED -> PAIRED_IDLE -> EVALUATING -> ALLOWED | LOCKED(reason)
// Transitions: policy update, foreground app change, midnight rollover, manual unlock`,
    accent: 'indigo',
  },
];
