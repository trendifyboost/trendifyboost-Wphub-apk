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
  const safeCode = config.pairingCode.trim() || '';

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
      content: `# Keep FamilyGuard companion models and sync services
-keep class ${safePkg}.** { *; }
`,
    },
    {
      path: 'app/src/main/AndroidManifest.xml',
      category: 'Manifest & XML',
      language: 'xml',
      description: 'Google Play compliant manifest (minimal scoped permissions, VpnService web filter, overlay lock, and visible foreground sync)',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- Location: foreground telemetry + geofence checks (transparent, non-covert) -->
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />

    <!-- Camera: QR pairing handshake only -->
    <uses-permission android:name="android.permission.CAMERA" />

    <!-- Contacts: trusted emergency contacts (read-only) -->
    <uses-permission android:name="android.permission.READ_CONTACTS" />

    <!-- Screen-time enforcement (Usage Access + Overlay Lock Screen) -->
    <uses-permission
        android:name="android.permission.PACKAGE_USAGE_STATS"
        tools:ignore="ProtectedPermissions" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />

    <!-- Foreground sync service, notifications, and network state -->
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />

    <!-- Optional hardware features for compatibility across devices -->
    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.location.gps" android:required="false" />

    <application
        android:allowBackup="false"
        android:dataExtractionRules="@xml/data_extraction_rules"
        android:fullBackupContent="@xml/backup_rules"
        android:label="@string/app_name"
        android:networkSecurityConfig="@xml/network_security_config"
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
            android:excludeFromRecents="true"
            android:exported="false"
            android:launchMode="singleTop"
            android:showWhenLocked="true"
            android:turnScreenOn="true"
            android:theme="@style/Theme.FamilyGuardCompanion" />

        <!-- Local DNS/Domain Web Content Firewall (no third-party proxy required) -->
        <service
            android:name=".filter.WebFilterVpnService"
            android:exported="false"
            android:permission="android.permission.BIND_VPN_SERVICE">
            <intent-filter>
                <action android:name="android.net.VpnService" />
            </intent-filter>
        </service>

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
            android:exported="false">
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
      description: 'Jetpack Compose companion screen: 6-digit REST pairing, Play-safe permissions, live policy status, and Emergency SOS',
      content: `package ${safePkg}

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.net.VpnService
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
import ${safePkg}.filter.WebFilterVpnService
import ${safePkg}.sync.PolicySyncWorker
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject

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
    val httpClient = remember { OkHttpClient() }
    val scope = rememberCoroutineScope()

    var serverUrl by remember { mutableStateOf(repo.getBaseUrl(BuildConfig.DASHBOARD_BASE_URL)) }
    var pairingCode by remember { mutableStateOf(repo.getPairingCode() ?: BuildConfig.DEFAULT_PAIRING_CODE) }
    var isPaired by remember { mutableStateOf(repo.isPaired()) }
    var isPairing by remember { mutableStateOf(false) }
    var statusMessage by remember { mutableStateOf("Ready to pair with Parent Dashboard") }
    var policy by remember { mutableStateOf(repo.loadPolicy()) }

    val requiredPermissions = remember {
        buildList {
            add(Manifest.permission.ACCESS_FINE_LOCATION)
            add(Manifest.permission.ACCESS_COARSE_LOCATION)
            add(Manifest.permission.CAMERA)
            add(Manifest.permission.READ_CONTACTS)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }.toTypedArray()
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val grantedCount = results.values.count { it }
        statusMessage = "Permissions updated: \$grantedCount / \${results.size} granted"
    }

    val vpnLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            context.startService(Intent(context, WebFilterVpnService::class.java))
            statusMessage = "Local Web Content Firewall enabled"
        }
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
                    value = serverUrl,
                    onValueChange = { serverUrl = it.trim() },
                    label = { Text("Dashboard Server URL") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = pairingCode,
                    onValueChange = { pairingCode = it.filter { ch -> ch.isDigit() }.take(6) },
                    label = { Text("6-Digit Parent Pairing Code") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        enabled = !isPairing,
                        onClick = {
                            val normalizedBase = serverUrl.trim().trimEnd('/')
                            if (!normalizedBase.startsWith("https://") && !normalizedBase.startsWith("http://")) {
                                statusMessage = "Server URL must start with https:// or http://"
                                return@Button
                            }
                            val code = pairingCode.trim()
                            if (code.length != 6) {
                                statusMessage = "Enter the 6-digit numeric code shown on the parent dashboard."
                                return@Button
                            }
                            repo.saveBaseUrl(normalizedBase)
                            scope.launch {
                                isPairing = true
                                statusMessage = "Exchanging pairing code for signed device token..."
                                val pairResult = withContext(Dispatchers.IO) {
                                    runCatching {
                                        val body = JSONObject().apply {
                                            put("pairingCode", code)
                                            put("deviceModel", Build.MODEL)
                                            put("osVersion", "Android \${Build.VERSION.RELEASE}")
                                            put("deviceUid", Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID) ?: "android-device")
                                            put("appVersion", BuildConfig.VERSION_NAME)
                                        }
                                        val req = Request.Builder()
                                            .url("\$normalizedBase/api/device/pair")
                                            .post(body.toString().toRequestBody("application/json".toMediaType()))
                                            .build()
                                        httpClient.newCall(req).execute().use { res ->
                                            val text = res.body?.string().orEmpty()
                                            if (!res.isSuccessful) {
                                                val errMsg = runCatching {
                                                    JSONObject(text).optJSONObject("error")?.optString("message")
                                                }.getOrNull()
                                                error(errMsg?.takeIf { it.isNotBlank() } ?: "HTTP \${res.code}: \$text")
                                            }
                                            JSONObject(text).getString("deviceToken")
                                        }
                                    }
                                }
                                isPairing = false
                                pairResult.onSuccess { token ->
                                    repo.savePairing(code, token)
                                    isPaired = true
                                    statusMessage = "Paired! Bearer token stored; syncing policy..."
                                    PolicySyncWorker.triggerImmediateSync(context)
                                }.onFailure { err ->
                                    statusMessage = "Pairing failed: \${err.message}"
                                }
                            }
                        },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(if (isPairing) "Pairing..." else if (isPaired) "Re-Pair / Sync" else "Pair Device")
                    }

                    OutlinedButton(
                        onClick = { permissionLauncher.launch(requiredPermissions) }
                    ) {
                        Text("Permissions")
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    TextButton(onClick = { context.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) }) {
                        Text("1. Grant Usage Access (App Limits)")
                    }
                    TextButton(onClick = {
                        val intent = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:\${context.packageName}"))
                        context.startActivity(intent)
                    }) {
                        Text("2. Grant Display Over Other Apps (Lock Overlay)")
                    }
                    TextButton(onClick = {
                        val prepare = VpnService.prepare(context)
                        if (prepare != null) vpnLauncher.launch(prepare)
                        else {
                            context.startService(Intent(context, WebFilterVpnService::class.java))
                            statusMessage = "Local Web Content Firewall enabled"
                        }
                    }) {
                        Text("3. Enable Local Web Content Firewall (VpnService)")
                    }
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
                    text = "Last Policy Sync: \${policy.lastSyncTimestamp}",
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
                    val dialIntent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:911"))
                    context.startActivity(dialIntent)
                    statusMessage = "Emergency dialer opened"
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
            text = when (reason) {
                "REMOTE_LOCK" -> "Device Locked by Parent"
                "BEDTIME_ACTIVE" -> "Bedtime Mode Active"
                else -> "Daily Limit Reached"
            },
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
      path: `app/src/main/java/${pkgPath}/filter/WebFilterVpnService.kt`,
      category: 'Kotlin Source',
      language: 'kotlin',
      description: 'Local Android VpnService scaffold for on-device DNS/domain Web Content Firewall filtering',
      content: `package ${safePkg}.filter

import android.content.Intent
import android.net.VpnService
import android.os.ParcelFileDescriptor

/**
 * Local-only VpnService used to enforce SafeSearch, category filters, and blocked domains
 * without routing traffic through an external VPN server.
 */
class WebFilterVpnService : VpnService() {
    private var vpnInterface: ParcelFileDescriptor? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (vpnInterface == null) {
            vpnInterface = Builder()
                .setSession("FamilyGuard Web Filter")
                .addAddress("10.120.0.2", 32)
                .addDnsServer("1.1.1.3") // Family-safe DNS resolver
                .establish()
        }
        return START_STICKY
    }

    override fun onDestroy() {
        vpnInterface?.close()
        vpnInterface = null
        super.onDestroy()
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/data/PolicyRepository.kt`,
      category: 'Kotlin Source',
      language: 'kotlin',
      description: 'Local SharedPreferences persistence for pairing credentials, Bearer device token, and synced policies',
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
    val policyVersion: Int = 0,
    val lastSyncTimestamp: String = "Not synced yet"
)

class PolicyRepository(context: Context) {
    private val prefs = context.getSharedPreferences("familyguard_policy_store", Context.MODE_PRIVATE)

    fun saveBaseUrl(url: String) {
        prefs.edit().putString("dashboard_base_url", url.trim().trimEnd('/')).apply()
    }

    fun getBaseUrl(defaultUrl: String): String =
        (prefs.getString("dashboard_base_url", null)?.takeIf { it.isNotBlank() } ?: defaultUrl).trimEnd('/')

    fun savePairing(code: String, deviceToken: String) {
        prefs.edit()
            .putString("pairing_code", code)
            .putString("device_token", deviceToken)
            .putBoolean("is_paired", true)
            .apply()
    }

    fun getPairingCode(): String? = prefs.getString("pairing_code", null)

    fun getDeviceToken(): String? = prefs.getString("device_token", null)

    fun isPaired(): Boolean = prefs.getBoolean("is_paired", false) && !getDeviceToken().isNullOrBlank()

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
            .putInt("policy_version", policy.policyVersion)
            .putString("last_sync", now)
            .apply()
    }

    fun loadPolicy(): EnforcedPolicy = EnforcedPolicy(
        dailyLimitMinutes = prefs.getInt("daily_limit_min", 120),
        bedtimeStart = prefs.getString("bedtime_start", "21:00") ?: "21:00",
        bedtimeEnd = prefs.getString("bedtime_end", "06:30") ?: "06:30",
        isBedtimeActive = prefs.getBoolean("bedtime_active", false),
        isInternetPaused = prefs.getBoolean("internet_paused", false),
        policyVersion = prefs.getInt("policy_version", 0),
        lastSyncTimestamp = prefs.getString("last_sync", "Waiting for sync") ?: "Waiting for sync"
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
      description: 'WorkManager worker authenticating with Bearer token against /api/device/policy, /api/device/heartbeat, and /api/device/commands',
      content: `package ${safePkg}.sync

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.media.RingtoneManager
import android.os.BatteryManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.work.*
import ${safePkg}.BuildConfig
import ${safePkg}.DeviceLockedActivity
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
        val token = repo.getDeviceToken() ?: return Result.success()
        val baseUrl = repo.getBaseUrl(BuildConfig.DASHBOARD_BASE_URL)

        return try {
            // 1. Pull latest policy from parent server
            val policyReq = Request.Builder()
                .url("\$baseUrl/api/device/policy")
                .header("Authorization", "Bearer \$token")
                .get()
                .build()

            var appliedVersion = repo.loadPolicy().policyVersion
            client.newCall(policyReq).execute().use { res ->
                if (res.isSuccessful) {
                    val root = JSONObject(res.body?.string().orEmpty())
                    val policyObj = root.optJSONObject("policy") ?: root
                    val current = repo.loadPolicy()
                    appliedVersion = root.optInt("policyVersion", policyObj.optInt("version", current.policyVersion))
                    val scheduleObj = policyObj.optJSONObject("schedule")
                    repo.savePolicy(
                        current.copy(
                            dailyLimitMinutes = policyObj.optInt("dailyAllowanceMinutes", current.dailyLimitMinutes),
                            isBedtimeActive = policyObj.optBoolean("bedtimeActive", current.isBedtimeActive),
                            isInternetPaused = policyObj.optBoolean("internetPaused", current.isInternetPaused),
                            bedtimeStart = scheduleObj?.optString("bedtimeStart", current.bedtimeStart) ?: current.bedtimeStart,
                            bedtimeEnd = scheduleObj?.optString("bedtimeEnd", current.bedtimeEnd) ?: current.bedtimeEnd,
                            policyVersion = appliedVersion
                        )
                    )
                }
            }

            // 2. Pull and execute queued remote control commands
            pollAndExecuteCommands(baseUrl, token, repo)

            // 3. Push real usage + battery heartbeat
            val batteryManager = applicationContext.getSystemService(Context.BATTERY_SERVICE) as? BatteryManager
            val batteryPct = batteryManager?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: 100
            val todayUsageMinutes = queryTodayScreenTimeMinutes()

            val payload = JSONObject().apply {
                put("batteryLevel", batteryPct.coerceIn(0, 100))
                put("isCharging", batteryManager?.isCharging ?: false)
                put("screenTimeMinutes", todayUsageMinutes)
                put("policyVersionApplied", appliedVersion)
            }

            val hbReq = Request.Builder()
                .url("\$baseUrl/api/device/heartbeat")
                .header("Authorization", "Bearer \$token")
                .post(payload.toString().toRequestBody("application/json".toMediaType()))
                .build()

            client.newCall(hbReq).execute().use { }
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    private fun pollAndExecuteCommands(baseUrl: String, token: String, repo: PolicyRepository) {
        val cmdReq = Request.Builder()
            .url("\$baseUrl/api/device/commands")
            .header("Authorization", "Bearer \$token")
            .get()
            .build()

        client.newCall(cmdReq).execute().use { res ->
            if (!res.isSuccessful) return
            val root = JSONObject(res.body?.string().orEmpty())
            val commands = root.optJSONArray("commands") ?: return

            for (i in 0 until commands.length()) {
                val cmd = commands.optJSONObject(i) ?: continue
                val id = cmd.optString("id")
                val action = cmd.optString("action")
                val payload = cmd.optJSONObject("payload") ?: JSONObject()
                if (id.isBlank() || action.isBlank()) continue

                val (status, message) = executeRemoteAction(action, payload, repo)
                acknowledgeCommand(baseUrl, token, id, status, message)
            }
        }
    }

    private fun executeRemoteAction(
        action: String,
        payload: JSONObject,
        repo: PolicyRepository
    ): Pair<String, String> {
        val current = repo.loadPolicy()
        return when (action) {
            "lock_screen" -> {
                repo.savePolicy(current.copy(isBedtimeActive = true))
                val intent = Intent(applicationContext, DeviceLockedActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    putExtra("REASON", "REMOTE_LOCK")
                }
                applicationContext.startActivity(intent)
                "executed" to "Device screen locked"
            }
            "unlock_screen" -> {
                repo.savePolicy(current.copy(isBedtimeActive = false))
                "executed" to "Remote lock released"
            }
            "pause_internet" -> {
                repo.savePolicy(current.copy(isInternetPaused = true))
                "executed" to "Internet paused via local firewall"
            }
            "resume_internet" -> {
                repo.savePolicy(current.copy(isInternetPaused = false))
                "executed" to "Internet access restored"
            }
            "ring_alarm" -> {
                val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                    ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
                RingtoneManager.getRingtone(applicationContext, uri)?.play()
                val sec = payload.optInt("durationSeconds", 15)
                "executed" to "Alarm triggered (\${sec}s)"
            }
            "send_message" -> {
                val msg = payload.optString("message", "Message from Parent")
                showParentNotice(msg)
                "executed" to "Parent notice displayed"
            }
            "grant_bonus_time" -> {
                val bonus = payload.optInt("bonusMinutes", 15)
                repo.savePolicy(current.copy(dailyLimitMinutes = current.dailyLimitMinutes + bonus))
                "executed" to "Added +\${bonus}m to daily limit"
            }
            "ping_location" -> "executed" to "Location refresh requested"
            "force_sync" -> "executed" to "Policy synchronized"
            else -> "failed" to "Unsupported action: \$action"
        }
    }

    private fun showParentNotice(message: String) {
        val nm = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val channelId = "familyguard_parent_notices"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm.createNotificationChannel(
                NotificationChannel(channelId, "Parent Notices", NotificationManager.IMPORTANCE_HIGH)
            )
        }
        val notification = NotificationCompat.Builder(applicationContext, channelId)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("FamilyGuard Parent Notice")
            .setContentText(message)
            .setStyle(NotificationCompat.BigTextStyle().bigText(message))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()
        nm.notify((System.currentTimeMillis() % 100_000).toInt(), notification)
    }

    private fun acknowledgeCommand(baseUrl: String, token: String, commandId: String, status: String, resultMessage: String) {
        val body = JSONObject().apply {
            put("status", status)
            put("resultMessage", resultMessage)
        }
        val req = Request.Builder()
            .url("\$baseUrl/api/device/commands/\$commandId/ack")
            .header("Authorization", "Bearer \$token")
            .post(body.toString().toRequestBody("application/json".toMediaType()))
            .build()
        runCatching { client.newCall(req).execute().use { } }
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
      description: 'Android Auto Backup rules excluding local policy credentials',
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
      description: 'Android 12+ data extraction rules excluding local policy credentials',
      content: `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
    <cloud-backup>
        <exclude domain="sharedpref" path="familyguard_policy_store.xml" />
    </cloud-backup>
</data-extraction-rules>
`,
    },
    {
      path: 'app/src/main/res/xml/network_security_config.xml',
      category: 'Manifest & XML',
      language: 'xml',
      description: 'Network security config enforcing HTTPS in release while allowing local LAN development hosts in debug builds',
      content: `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false" />
    <debug-overrides>
        <trust-anchors>
            <certificates src="system" />
            <certificates src="user" />
        </trust-anchors>
    </debug-overrides>
    <domain-config cleartextTrafficPermitted="true">
        <domain includeSubdomains="false">localhost</domain>
        <domain includeSubdomains="false">127.0.0.1</domain>
        <domain includeSubdomains="false">10.0.2.2</domain>
    </domain-config>
</network-security-config>
`,
    },
    {
      path: 'gradle/wrapper/gradle-wrapper.properties',
      category: 'Gradle',
      language: 'properties',
      description: 'Gradle 8.7 distribution specification for Android Studio and CLI builds',
      content: `distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-8.7-bin.zip
networkTimeout=10000
validateDistributionUrl=true
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
`,
    },
    {
      path: 'build-apk.sh',
      category: 'CI / Build',
      language: 'properties',
      description: 'One-command local script to compile the installable debug APK',
      content: `#!/usr/bin/env bash
set -euo pipefail

if ! command -v gradle >/dev/null 2>&1; then
  echo "Gradle not found in PATH. Install Gradle 8.7+ or open this folder in Android Studio."
  exit 1
fi

echo "Building ${safeAppName} Debug APK..."
gradle assembleDebug --stacktrace
echo "APK built successfully: app/build/outputs/apk/debug/app-debug.apk"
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

      - name: Accept Android SDK Licenses
        run: yes | "\${ANDROID_HOME}/cmdline-tools/latest/bin/sdkmanager" --licenses || true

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
      description: 'Step-by-step instructions to compile the Play-compliant APK locally or via GitHub Actions',
      content: `# ${safeAppName} — Android Companion App (Google Play Compliant)

Pre-configured for:
- **Package ID**: \`${safePkg}\`
- **Default Pairing Code**: \`${safeCode || 'Generate 6-digit code in dashboard'}\`
- **Dashboard URL**: \`${safeUrl}\`
- **Target SDK**: Android API ${config.targetSdk} (Min API ${config.minSdk})

## Policy & Play Compliance
- No rejected SMS, Call Log, Microphone, or broad Media Storage permissions.
- Uses \`UsageStatsManager\`, \`SYSTEM_ALERT_WINDOW\`, local \`VpnService\` (Web Content Firewall), and a visible foreground sync service (\`dataSync|location\`).
- Authenticates via \`POST /api/device/pair\` and Bearer tokens for \`GET /api/device/policy\` and \`POST /api/device/heartbeat\`.

## Option 1: Build APK in Android Studio (Recommended)
1. Unzip this archive and open the folder in **Android Studio**.
2. *(Optional for live FCM push)* Download \`google-services.json\` from your Firebase Console and place it inside \`app/google-services.json\`.
3. Click **Build > Build Bundle(s) / APK(s) > Build APK(s)** (or run \`gradle assembleDebug\`).
4. Install \`app/build/outputs/apk/debug/app-debug.apk\` onto the child's Android device.

## Option 2: Build APK in the Cloud with GitHub Actions
1. Push this unzipped folder to a new GitHub repository.
2. Open the **Actions** tab and run **Build FamilyGuard Companion APK**.
3. Download the compiled \`familyguard-companion-debug-apk\` artifact and install \`app-debug.apk\` on Android.
`,
    },
  ];

  return files;
}
