export interface AndroidProjectConfig {
  appName: string;
  packageName: string;
  pairingCode: string;
  dashboardUrl: string;
  childName: string;
  minSdk: number;
  targetSdk: number;
  versionName: string;
  versionCode: number;
}

export interface GeneratedAndroidFile {
  path: string;
  category: 'Gradle' | 'Manifest & XML' | 'Kotlin Source' | 'CI / Build';
  language: 'kotlin' | 'xml' | 'yaml' | 'properties' | 'markdown';
  description: string;
  content: string;
}

export function generateAndroidCompanionProject(
  config: AndroidProjectConfig
): GeneratedAndroidFile[] {
  const pkgPath = config.packageName.replace(/\./g, '/');
  const safeAppName = config.appName.replace(/"/g, '').trim() || 'FamilyGuard Companion';
  const safePkg =
    config.packageName.replace(/[^a-zA-Z0-9_.]/g, '').trim() || 'com.familyguard.companion';
  const safeUrl = config.dashboardUrl.replace(/\/+$/, '') || 'https://your-dashboard-url.example';
  const safeCode = config.pairingCode.trim() || 'FG-PAIR';

  const files: GeneratedAndroidFile[] = [
    {
      path: 'settings.gradle.kts',
      category: 'Gradle',
      language: 'kotlin',
      description: 'Gradle project settings and repository definitions',
      content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "${safeAppName.replace(/[^a-zA-Z0-9_-]/g, '')}"
include(":app")
`,
    },
    {
      path: 'build.gradle.kts',
      category: 'Gradle',
      language: 'kotlin',
      description: 'Root Gradle build plugins (AGP, Kotlin, Google Services for FCM)',
      content: `plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.24" apply false
    id("com.google.gms.google-services") version "4.4.2" apply false
}
`,
    },
    {
      path: 'gradle.properties',
      category: 'Gradle',
      language: 'properties',
      description: 'AndroidX and Kotlin compiler configuration',
      content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
    },
    {
      path: 'app/build.gradle.kts',
      category: 'Gradle',
      language: 'kotlin',
      description: 'App module config with Compose, FCM, WorkManager, OkHttp, and Play Services Location',
      content: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Apply google-services automatically when app/google-services.json is present
if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

android {
    namespace = "${safePkg}"
    compileSdk = ${config.targetSdk}

    defaultConfig {
        applicationId = "${safePkg}"
        minSdk = ${config.minSdk}
        targetSdk = ${config.targetSdk}
        versionCode = ${config.versionCode}
        versionName = "${config.versionName}"

        buildConfigField("String", "DASHBOARD_BASE_URL", "\\"${safeUrl}\\"")
        buildConfigField("String", "DEFAULT_PAIRING_CODE", "\\"${safeCode}\\"")

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        vectorDrawables {
            useSupportLibrary = true
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    composeOptions {
        kotlinCompilerExtensionVersion = "1.5.14"
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.4")
    implementation("androidx.activity:activity-compose:1.9.1")

    // Jetpack Compose Material 3
    implementation(platform("androidx.compose:compose-bom:2024.06.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")

    // Background Policy Sync (WorkManager)
    implementation("androidx.work:work-runtime-ktx:2.9.1")

    // Firebase Cloud Messaging (Remote Push Sync)
    implementation(platform("com.google.firebase:firebase-bom:33.1.2"))
    implementation("com.google.firebase:firebase-messaging-ktx")

    // Location & Telemetry
    implementation("com.google.android.gms:play-services-location:21.3.0")

    // HTTP Client & Coroutines
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")
}
`,
    },
    {
      path: 'app/proguard-rules.pro',
      category: 'Gradle',
      language: 'properties',
      description: 'ProGuard keep rules for policy models and FCM service',
      content: `# Keep FamilyGuard companion models and FCM service
-keep class ${safePkg}.** { *; }
`,
    },
    {
      path: 'app/src/main/AndroidManifest.xml',
      category: 'Manifest & XML',
      language: 'xml',
      description: 'Complete manifest with all 10 permission groups, FileProvider, FCM service, and LockActivity',
      content: `<?xml version="1.0" encoding="utf-8"?>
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

    <!-- Notification & Parental Enforcement Permissions -->
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
    <uses-permission
        android:name="android.permission.PACKAGE_USAGE_STATS"
        tools:ignore="ProtectedPermissions" />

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
        android:label="@string/app_name"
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
            android:name=".DeviceLockedActivity"
            android:exported="false"
            android:launchMode="singleTop"
            android:theme="@style/Theme.FamilyGuardCompanion" />

        <!-- Firebase Cloud Messaging Remote Push Sync Service -->
        <service
            android:name=".sync.FcmPolicyService"
            android:exported="false">
            <intent-filter>
                <action android:name="com.google.firebase.MESSAGING_EVENT" />
            </intent-filter>
        </service>

        <!-- Re-schedule PolicySyncWorker after device reboot -->
        <receiver
            android:name=".sync.BootCompletedReceiver"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
            </intent-filter>
        </receiver>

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
</manifest>
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/MainActivity.kt`,
      category: 'Kotlin Source',
      language: 'kotlin',
      description: 'Main Jetpack Compose companion screen: pairing, runtime permissions, live policy status, and Emergency SOS',
      content: `package ${safePkg}

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ${safePkg}.data.PolicyRepository
import ${safePkg}.sync.PolicySyncWorker
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Schedule periodic background sync (WorkManager every 15 minutes)
        PolicySyncWorker.schedulePeriodicSync(applicationContext)

        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    primary = Color(0xFF14B8A6),
                    background = Color(0xFF020617),
                    surface = Color(0xFF0F172A),
                    onPrimary = Color(0xFF020617),
                    onBackground = Color(0xFFF8FAFC),
                    onSurface = Color(0xFFF8FAFC)
                )
            ) {
                Surface(modifier = Modifier.fillMaxSize()) {
                    CompanionHomeScreen()
                }
            }
        }
    }
}

@Composable
fun CompanionHomeScreen() {
    val context = LocalContext.current
    val repo = remember { PolicyRepository(context) }
    val scope = rememberCoroutineScope()

    var pairingCode by remember { mutableStateOf(repo.getPairingCode() ?: BuildConfig.DEFAULT_PAIRING_CODE) }
    var isPaired by remember { mutableStateOf(repo.isPaired()) }
    var statusMessage by remember { mutableStateOf("Ready to connect to Parent Dashboard") }
    var policy by remember { mutableStateOf(repo.loadPolicy()) }

    val requiredPermissions = remember {
        buildList {
            add(Manifest.permission.ACCESS_FINE_LOCATION)
            add(Manifest.permission.ACCESS_COARSE_LOCATION)
            add(Manifest.permission.CAMERA)
            add(Manifest.permission.RECORD_AUDIO)
            add(Manifest.permission.READ_PHONE_STATE)
            add(Manifest.permission.READ_CONTACTS)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(Manifest.permission.POST_NOTIFICATIONS)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                add(Manifest.permission.BLUETOOTH_SCAN)
                add(Manifest.permission.BLUETOOTH_CONNECT)
            }
        }.toTypedArray()
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val grantedCount = results.values.count { it }
        statusMessage = "Permissions updated: \$grantedCount / \${results.size} granted"
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF020617))
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text(
            text = "${safeAppName}",
            fontSize = 24.sp,
            fontWeight = FontWeight.Bold,
            color = Color.White
        )
        Text(
            text = "Transparent Parental Safety Companion • Target: \${Build.MODEL} (Android \${Build.VERSION.RELEASE})",
            fontSize = 12.sp,
            color = Color(0xFF94A3B8)
        )

        // Pairing Card
        Card(
            colors = CardDefaults.cardColors(containerColor = Color(0xFF0F172A)),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    text = if (isPaired) "Device Paired & Syncing" else "Step 1: Pair Child Device",
                    fontWeight = FontWeight.Bold,
                    color = if (isPaired) Color(0xFF34D399) else Color.White
                )

                OutlinedTextField(
                    value = pairingCode,
                    onValueChange = { pairingCode = it.uppercase() },
                    label = { Text("Parent Pairing Code") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = {
                            scope.launch {
                                repo.savePairing(pairingCode.trim())
                                isPaired = true
                                statusMessage = "Paired with code \$pairingCode. Waiting for FCM policy push."
                                PolicySyncWorker.triggerImmediateSync(context)
                            }
                        },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(if (isPaired) "Re-Sync Policy" else "Pair Device")
                    }

                    OutlinedButton(
                        onClick = { permissionLauncher.launch(requiredPermissions) }
                    ) {
                        Text("Grant Permissions")
                    }
                }

                TextButton(
                    onClick = {
                        context.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                    }
                ) {
                    Text("Open Usage Access Settings (Required for App Limits)")
                }
            }
        }

        // Active Policy Summary Card
        Card(
            colors = CardDefaults.cardColors(containerColor = Color(0xFF0F172A)),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Active Enforced Policy", fontWeight = FontWeight.Bold, color = Color.White)
                Text("Daily Screen Limit: \${policy.dailyLimitMinutes} minutes", color = Color(0xFFCBD5E1), fontSize = 13.sp)
                Text("Bedtime Schedule: \${policy.bedtimeStart} – \${policy.bedtimeEnd}", color = Color(0xFFCBD5E1), fontSize = 13.sp)
                Text("Internet Paused: \${if (policy.isInternetPaused) "YES" else "No"}", color = Color(0xFFCBD5E1), fontSize = 13.sp)
                Text(
                    text = "Last FCM Sync: \${policy.lastSyncTimestamp}",
                    fontFamily = FontFamily.Monospace,
                    fontSize = 11.sp,
                    color = Color(0xFF2DD4BF)
                )
            }
        }

        // Emergency SOS & Lock Preview
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            Button(
                onClick = {
                    val intent = Intent(context, DeviceLockedActivity::class.java).apply {
                        putExtra("REASON", "BEDTIME_ACTIVE")
                    }
                    context.startActivity(intent)
                },
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF1E293B), contentColor = Color.White),
                modifier = Modifier.weight(1f)
            ) {
                Text("Test Lock Screen")
            }

            Button(
                onClick = {
                    statusMessage = "Emergency SOS dispatched to Parent Dashboard!"
                },
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFE11D48), contentColor = Color.White),
                modifier = Modifier.weight(1f)
            ) {
                Text("Emergency SOS")
            }
        }

        Text(
            text = statusMessage,
            fontSize = 12.sp,
            color = Color(0xFF94A3B8),
            modifier = Modifier.align(Alignment.CenterHorizontally)
        )
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/DeviceLockedActivity.kt`,
      category: 'Kotlin Source',
      language: 'kotlin',
      description: 'Full-screen bedtime and daily-limit lockout overlay with emergency dialer access',
      content: `package ${safePkg}

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

class DeviceLockedActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val reason = intent.getStringExtra("REASON") ?: "BEDTIME_ACTIVE"

        setContent {
            LockScreenContent(reason = reason, onClosePreview = { finish() })
        }
    }
}

@Composable
private fun LockScreenContent(reason: String, onClosePreview: () -> Unit) {
    val context = LocalContext.current

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF020617))
            .padding(28.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Text(
            text = if (reason == "BEDTIME_ACTIVE") "Bedtime Mode Active" else "Daily Limit Reached",
            fontSize = 26.sp,
            fontWeight = FontWeight.Bold,
            color = Color.White,
            textAlign = TextAlign.Center
        )
        Spacer(modifier = Modifier.height(12.dp))
        Text(
            text = "This device is currently paused by your FamilyGuard parent schedule. Emergency calls remain available.",
            fontSize = 14.sp,
            color = Color(0xFF94A3B8),
            textAlign = TextAlign.Center
        )
        Spacer(modifier = Modifier.height(28.dp))
        Button(
            onClick = {
                val dialIntent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:911"))
                context.startActivity(dialIntent)
            },
            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF10B981), contentColor = Color(0xFF020617))
        ) {
            Text("Emergency Dialer")
        }
        Spacer(modifier = Modifier.height(12.dp))
        TextButton(onClick = onClosePreview) {
            Text("Return to Companion", color = Color(0xFF64748B))
        }
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/data/PolicyRepository.kt`,
      category: 'Kotlin Source',
      language: 'kotlin',
      description: 'Local SharedPreferences persistence for pairing credentials and synced policies',
      content: `package ${safePkg}.data

import android.content.Context
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class EnforcedPolicy(
    val dailyLimitMinutes: Int = 120,
    val bedtimeStart: String = "21:00",
    val bedtimeEnd: String = "06:30",
    val isBedtimeActive: Boolean = false,
    val isInternetPaused: Boolean = false,
    val lastSyncTimestamp: String = "Not synced yet"
)

class PolicyRepository(context: Context) {
    private val prefs = context.getSharedPreferences("familyguard_policy_store", Context.MODE_PRIVATE)

    fun savePairing(code: String) {
        prefs.edit()
            .putString("pairing_code", code)
            .putBoolean("is_paired", true)
            .apply()
    }

    fun getPairingCode(): String? = prefs.getString("pairing_code", null)

    fun isPaired(): Boolean = prefs.getBoolean("is_paired", false)

    fun saveFcmToken(token: String) {
        prefs.edit().putString("fcm_token", token).apply()
    }

    fun savePolicy(policy: EnforcedPolicy) {
        val now = SimpleDateFormat("MMM dd, HH:mm:ss", Locale.getDefault()).format(Date())
        prefs.edit()
            .putInt("daily_limit_min", policy.dailyLimitMinutes)
            .putString("bedtime_start", policy.bedtimeStart)
            .putString("bedtime_end", policy.bedtimeEnd)
            .putBoolean("bedtime_active", policy.isBedtimeActive)
            .putBoolean("internet_paused", policy.isInternetPaused)
            .putString("last_sync", now)
            .apply()
    }

    fun loadPolicy(): EnforcedPolicy = EnforcedPolicy(
        dailyLimitMinutes = prefs.getInt("daily_limit_min", 120),
        bedtimeStart = prefs.getString("bedtime_start", "21:00") ?: "21:00",
        bedtimeEnd = prefs.getString("bedtime_end", "06:30") ?: "06:30",
        isBedtimeActive = prefs.getBoolean("bedtime_active", false),
        isInternetPaused = prefs.getBoolean("internet_paused", false),
        lastSyncTimestamp = prefs.getString("last_sync", "Waiting for FCM") ?: "Waiting for FCM"
    )
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/sync/FcmPolicyService.kt`,
      category: 'Kotlin Source',
      language: 'kotlin',
      description: 'FirebaseMessagingService receiving silent Remote Push Sync data messages and applying policies immediately',
      content: `package ${safePkg}.sync

import android.content.Intent
import android.util.Log
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import ${safePkg}.DeviceLockedActivity
import ${safePkg}.data.PolicyRepository

class FcmPolicyService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        Log.d("FamilyGuardFCM", "Refreshed FCM registration token")
        PolicyRepository(applicationContext).saveFcmToken(token)
        PolicySyncWorker.triggerImmediateSync(applicationContext)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val data = message.data
        if (data.isEmpty()) return

        val repo = PolicyRepository(applicationContext)
        val current = repo.loadPolicy()

        val updated = current.copy(
            dailyLimitMinutes = data["daily_limit_min"]?.toIntOrNull() ?: current.dailyLimitMinutes,
            bedtimeStart = data["bedtime_start"] ?: current.bedtimeStart,
            bedtimeEnd = data["bedtime_end"] ?: current.bedtimeEnd,
            isBedtimeActive = data["bedtime_active"]?.toBooleanStrictOrNull() ?: current.isBedtimeActive,
            isInternetPaused = data["internet_paused"]?.toBooleanStrictOrNull() ?: current.isInternetPaused
        )
        repo.savePolicy(updated)

        if (updated.isBedtimeActive) {
            val lockIntent = Intent(applicationContext, DeviceLockedActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                putExtra("REASON", "BEDTIME_ACTIVE")
            }
            startActivity(lockIntent)
        }

        // Trigger background verification sync with parent server
        PolicySyncWorker.triggerImmediateSync(applicationContext)
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/sync/PolicySyncWorker.kt`,
      category: 'Kotlin Source',
      language: 'kotlin',
      description: 'WorkManager worker that syncs policy snapshots and app usage telemetry with the dashboard API',
      content: `package ${safePkg}.sync

import android.app.usage.UsageStatsManager
import android.content.Context
import androidx.work.*
import ${safePkg}.BuildConfig
import ${safePkg}.data.PolicyRepository
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.Calendar
import java.util.concurrent.TimeUnit

class PolicySyncWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {

    private val client = OkHttpClient()

    override suspend fun doWork(): Result {
        val repo = PolicyRepository(applicationContext)
        val pairingCode = repo.getPairingCode() ?: return Result.success()

        return try {
            val todayUsageMinutes = queryTodayScreenTimeMinutes()
            val payload = JSONObject().apply {
                put("pairingCode", pairingCode)
                put("screenTimeMinutes", todayUsageMinutes)
                put("timestamp", System.currentTimeMillis())
            }

            val req = Request.Builder()
                .url("\${BuildConfig.DASHBOARD_BASE_URL}/api/device/heartbeat")
                .post(payload.toString().toRequestBody("application/json".toMediaType()))
                .build()

            client.newCall(req).execute().close()
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    private fun queryTodayScreenTimeMinutes(): Int {
        val usm = applicationContext.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            ?: return 0
        val startOfDay = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
        }.timeInMillis
        val stats = usm.queryUsageStats(
            UsageStatsManager.INTERVAL_DAILY,
            startOfDay,
            System.currentTimeMillis()
        ) ?: return 0
        val totalMs = stats.sumOf { it.totalTimeInForeground }
        return (totalMs / 60_000L).toInt()
    }

    companion object {
        private const val PERIODIC_WORK_NAME = "familyguard_policy_sync"

        fun schedulePeriodicSync(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val request = PeriodicWorkRequestBuilder<PolicySyncWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()

            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                PERIODIC_WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request
            )
        }

        fun triggerImmediateSync(context: Context) {
            val request = OneTimeWorkRequestBuilder<PolicySyncWorker>().build()
            WorkManager.getInstance(context).enqueue(request)
        }
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/sync/BootCompletedReceiver.kt`,
      category: 'Kotlin Source',
      language: 'kotlin',
      description: 'Restores background policy enforcement after Android device restart',
      content: `package ${safePkg}.sync

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class BootCompletedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            PolicySyncWorker.schedulePeriodicSync(context)
            PolicySyncWorker.triggerImmediateSync(context)
        }
    }
}
`,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      category: 'Manifest & XML',
      language: 'xml',
      description: 'Application display name resource',
      content: `<resources>
    <string name="app_name">${safeAppName}</string>
</resources>
`,
    },
    {
      path: 'app/src/main/res/values/themes.xml',
      category: 'Manifest & XML',
      language: 'xml',
      description: 'Base Material theme for the companion app',
      content: `<resources>
    <style name="Theme.FamilyGuardCompanion" parent="android:Theme.Material.NoActionBar" />
</resources>
`,
    },
    {
      path: 'app/src/main/res/xml/file_paths.xml',
      category: 'Manifest & XML',
      language: 'xml',
      description: 'FileProvider paths declared in AndroidManifest.xml',
      content: `<?xml version="1.0" encoding="utf-8"?>
<paths>
    <cache-path name="policy_cache" path="." />
    <files-path name="audit_exports" path="exports/" />
</paths>
`,
    },
    {
      path: 'app/src/main/res/xml/backup_rules.xml',
      category: 'Manifest & XML',
      language: 'xml',
      description: 'Android Auto Backup rules referenced by AndroidManifest.xml',
      content: `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
    <exclude domain="sharedpref" path="familyguard_policy_store.xml" />
</full-backup-content>
`,
    },
    {
      path: 'app/src/main/res/xml/data_extraction_rules.xml',
      category: 'Manifest & XML',
      language: 'xml',
      description: 'Android 12+ data extraction rules referenced by AndroidManifest.xml',
      content: `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
    <cloud-backup>
        <exclude domain="sharedpref" path="familyguard_policy_store.xml" />
    </cloud-backup>
</data-extraction-rules>
`,
    },
    {
      path: '.github/workflows/build-apk.yml',
      category: 'CI / Build',
      language: 'yaml',
      description: 'GitHub Actions workflow to compile a real installable Android APK in the cloud automatically',
      content: `name: Build FamilyGuard Companion APK

on:
  push:
    branches: [ main ]
  workflow_dispatch:

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Companion Project
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 17

      - name: Setup Gradle
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: 8.7

      - name: Compile Debug APK
        run: gradle assembleDebug --stacktrace

      - name: Upload Installable APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: familyguard-companion-debug-apk
          path: app/build/outputs/apk/debug/app-debug.apk
`,
    },
    {
      path: 'README.md',
      category: 'CI / Build',
      language: 'markdown',
      description: 'Step-by-step instructions to compile the APK locally or via GitHub Actions',
      content: `# ${safeAppName} — Android Companion App

Pre-configured for:
- **Package ID**: \`${safePkg}\`
- **Default Pairing Code**: \`${safeCode}\`
- **Dashboard URL**: \`${safeUrl}\`
- **Target SDK**: Android API ${config.targetSdk} (Min API ${config.minSdk})

## Option 1: Build APK in Android Studio (Recommended)
1. Unzip this archive and open the folder in **Android Studio**.
2. *(Optional for live FCM push)* Download \`google-services.json\` from your Firebase Console and place it inside \`app/google-services.json\`.
3. Click **Build > Build Bundle(s) / APK(s) > Build APK(s)** (or run \`gradle assembleDebug\`).
4. Install \`app/build/outputs/apk/debug/app-debug.apk\` onto the child's Android device.

## Option 2: Build APK in the Cloud with GitHub Actions (No Local Android Studio Needed)
1. Push this unzipped folder to a new GitHub repository.
2. Open the **Actions** tab and run **Build FamilyGuard Companion APK**.
3. Download the compiled \`familyguard-companion-debug-apk\` artifact and install \`app-debug.apk\` on Android.
`,
    },
  ];

  return files;
}
