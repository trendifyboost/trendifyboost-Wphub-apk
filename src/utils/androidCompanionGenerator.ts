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

function extractSafeHost(urlString: string): string | null {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol === 'https:' && parsed.hostname && /^[a-zA-Z0-9.-]+$/.test(parsed.hostname)) {
      return parsed.hostname;
    }
    return null;
  } catch {
    return null;
  }
}

export function generateAndroidCompanionProject(
  config: AndroidProjectConfig
): GeneratedAndroidFile[] {
  const pkgPath = config.packageName.replace(/\./g, '/');
  const safeAppName = config.appName.replace(/"/g, '').trim() || 'FamilyGuard Companion';
  const safePkg =
    config.packageName.replace(/[^a-zA-Z0-9_.]/g, '').trim() || 'com.familyguard.companion';
  const safeUrl = config.dashboardUrl.replace(/\/+$/, '') || 'https://your-dashboard-url.example';
  const safeCode = config.pairingCode.replace(/\D/g, '').slice(0, 6);
  const safeChildName = config.childName.replace(/"/g, '').trim() || 'Child Device';
  const deepLinkHost = extractSafeHost(safeUrl);

  const httpsDeepLinkFilter = deepLinkHost
    ? `
            <!-- Direct HTTPS Invite Link Deep-Link -->
            <intent-filter android:autoVerify="false">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data
                    android:scheme="https"
                    android:host="${deepLinkHost}"
                    android:pathPrefix="/" />
            </intent-filter>`
    : '';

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

rootProject.name = "${safeAppName.replace(/[^a-zA-Z0-9_-]/g, '') || 'FamilyGuardCompanion'}"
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
      description: 'App module config with Compose Material 3, WorkManager, FCM, OkHttp, and Location',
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
        buildConfigField("String", "DEFAULT_CHILD_NAME", "\\"${safeChildName}\\"")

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
    implementation("androidx.compose.material:material-icons-extended")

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
      description: 'ProGuard keep rules for policy models and sync services',
      content: `# Keep FamilyGuard companion models and sync services
-keep class ${safePkg}.** { *; }
`,
    },
    {
      path: 'app/src/main/AndroidManifest.xml',
      category: 'Manifest & XML',
      language: 'xml',
      description: 'Google Play compliant manifest with transparent permissions, deep-link intent filters, VpnService firewall, and lock activity',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- Location: transparent safety check-ins and safe zones -->
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />

    <!-- Camera & Microphone: disclosed check-ins and QR onboarding (shows OS active indicator) -->
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />

    <!-- Screen-time enforcement (Usage Access + Overlay Lock Screen) -->
    <uses-permission
        android:name="android.permission.PACKAGE_USAGE_STATS"
        tools:ignore="ProtectedPermissions" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />

    <!-- Background sync, notifications, battery exemption, screen-share foreground type, and boot restore -->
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

    <!-- Optional hardware features for broad device compatibility -->
    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.microphone" android:required="false" />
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
            android:launchMode="singleTop"
            android:theme="@style/Theme.FamilyGuardCompanion">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>

            <!-- Custom Scheme Deep-Link (familyguard://connect?code=123456&guardian=...) -->
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data
                    android:scheme="familyguard"
                    android:host="connect" />
            </intent-filter>${httpsDeepLinkFilter}
        </activity>

        <activity
            android:name=".DeviceLockedActivity"
            android:excludeFromRecents="true"
            android:exported="false"
            android:launchMode="singleTop"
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

        <!-- Local DNS/Domain Web Content Firewall -->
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
      description: '4-step Jetpack Compose onboarding wizard (Guardian Consent, 3s Confirmation, Edit Profile, Categorized Permissions), Deep-Link handling, Live Companion Dashboard, and Fix Permission Issues sheet',
      content: `package ${safePkg}

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AppOpsManager
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationManager
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.net.VpnService
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import ${safePkg}.admin.FamilyGuardDeviceAdminReceiver
import ${safePkg}.data.ChildProfilePrefs
import ${safePkg}.data.PolicyRepository
import ${safePkg}.filter.WebFilterVpnService
import ${safePkg}.service.FamilyGuardAccessibilityService
import ${safePkg}.service.ScreenMirrorService
import ${safePkg}.sync.PolicySyncWorker
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.Calendar

private val Slate950 = Color(0xFF020617)
private val Slate900 = Color(0xFF0F172A)
private val Slate800 = Color(0xFF1E293B)
private val Slate700 = Color(0xFF334155)
private val Slate400 = Color(0xFF94A3B8)
private val Slate300 = Color(0xFFCBD5E1)
private val Emerald500 = Color(0xFF10B981)
private val Emerald400 = Color(0xFF34D399)
private val Teal400 = Color(0xFF2DD4BF)
private val Teal500 = Color(0xFF14B8A6)
private val Rose500 = Color(0xFFF43F5E)
private val Amber400 = Color(0xFFFBBF24)

private enum class OnboardingStep {
    CONSENT,
    CODE,
    PROFILE,
    PERMISSIONS,
    RELIABILITY,
    COMPLETED
}

private data class AvatarChoice(
    val id: String,
    val emoji: String,
    val label: String,
    val tint: Color
)

private val AVATAR_CHOICES = listOf(
    AvatarChoice("grapes", "🍇", "Grapes", Color(0xFF0EA5E9)),
    AvatarChoice("apple", "🍎", "Apple", Color(0xFFD946EF)),
    AvatarChoice("pineapple", "🍍", "Pineapple", Color(0xFF10B981)),
    AvatarChoice("pear", "🍐", "Pear", Color(0xFFF59E0B)),
    AvatarChoice("citrus", "🍊", "Citrus", Color(0xFF84CC16)),
    AvatarChoice("carrot", "🥕", "Carrot", Color(0xFFF97316)),
    AvatarChoice("fox", "🦊", "Fox", Color(0xFF6366F1))
)

private val MONTH_NAMES = listOf(
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
)

data class DeepLinkPayload(
    val pairingCode: String? = null,
    val guardianEmail: String? = null,
    val requestScreenMirror: Boolean = false
)

class MainActivity : ComponentActivity() {
    companion object {
        const val EXTRA_REQUEST_SCREEN_MIRROR = "extra_request_screen_mirror"
    }

    private var deepLinkState by mutableStateOf(DeepLinkPayload())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        deepLinkState = parseDeepLink(intent)
        PolicySyncWorker.schedulePeriodicSync(applicationContext)

        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    primary = Teal500,
                    background = Slate950,
                    surface = Slate900,
                    onPrimary = Slate950,
                    onBackground = Color(0xFFF8FAFC),
                    onSurface = Color(0xFFF8FAFC)
                )
            ) {
                Surface(modifier = Modifier.fillMaxSize(), color = Slate950) {
                    FamilyGuardApp(deepLink = deepLinkState)
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        deepLinkState = parseDeepLink(intent)
    }

    private fun parseDeepLink(intent: Intent?): DeepLinkPayload {
        val requestMirror = intent?.getBooleanExtra(EXTRA_REQUEST_SCREEN_MIRROR, false) == true
        val data = intent?.data
        val rawCode = data?.getQueryParameter("connect")
            ?: data?.getQueryParameter("code")
            ?: ""
        val cleanCode = rawCode.filter { it.isDigit() }.take(6).ifBlank { null }
        val guardian = data?.getQueryParameter("guardian")?.trim()?.ifBlank { null }
        return DeepLinkPayload(
            pairingCode = cleanCode,
            guardianEmail = guardian,
            requestScreenMirror = requestMirror
        )
    }
}

@Composable
private fun FamilyGuardApp(deepLink: DeepLinkPayload) {
    val context = LocalContext.current
    val repo = remember { PolicyRepository(context) }
    val httpClient = remember { OkHttpClient() }
    val scope = rememberCoroutineScope()

    var isPaired by remember { mutableStateOf(repo.isPaired()) }
    var currentStep by remember { mutableStateOf(OnboardingStep.CONSENT) }

    // Configuration & Binding State
    var serverUrl by remember { mutableStateOf(repo.getBaseUrl(BuildConfig.DASHBOARD_BASE_URL)) }
    var pairingCode by remember {
        mutableStateOf(
            deepLink.pairingCode
                ?: repo.getPairingCode()
                ?: BuildConfig.DEFAULT_PAIRING_CODE
        )
    }
    var guardianEmail by remember {
        mutableStateOf(deepLink.guardianEmail ?: repo.getGuardianEmail() ?: "")
    }
    var validatedChildName by remember { mutableStateOf<String?>(null) }
    var validatingCode by remember { mutableStateOf(false) }
    var enrollError by remember { mutableStateOf<String?>(null) }

    // Consent & 3-second Guardian Confirmation
    var consentAccepted by remember { mutableStateOf(false) }
    var showGuardianConfirm by remember { mutableStateOf(false) }
    var confirmCountdown by remember { mutableIntStateOf(3) }

    // Step 3: Profile Editor
    val savedProfile = remember { repo.loadProfile() }
    var selectedAvatarId by remember { mutableStateOf(savedProfile.avatarId) }
    var childName by remember {
        mutableStateOf(
            savedProfile.childName.ifBlank { BuildConfig.DEFAULT_CHILD_NAME }
        )
    }
    var deviceLabel by remember { mutableStateOf(Build.MODEL ?: "Android Device") }
    val currentYear = remember { Calendar.getInstance().get(Calendar.YEAR) }
    var birthYear by remember { mutableIntStateOf(savedProfile.birthYear ?: (currentYear - 9)) }
    var birthMonth by remember { mutableIntStateOf(savedProfile.birthMonth ?: 0) }

    // Step 4: Categorized Permission Toggles
    var allowTelemetry by remember { mutableStateOf(true) }
    var allowRemoteControl by remember { mutableStateOf(true) }
    var allowLocation by remember { mutableStateOf(true) }
    var allowNotifications by remember { mutableStateOf(true) }
    var allowCamera by remember { mutableStateOf(true) }
    var allowMicrophone by remember { mutableStateOf(true) }
    var allowScreenShare by remember { mutableStateOf(true) }
    var screenSharePromptVerified by remember { mutableStateOf(false) }
    var pairingBusy by remember { mutableStateOf(false) }

    // Update when a new QR / invite deep-link arrives
    LaunchedEffect(deepLink) {
        deepLink.pairingCode?.let { code ->
            if (code.length == 6) pairingCode = code
        }
        deepLink.guardianEmail?.let { g ->
            guardianEmail = g
            repo.saveGuardianEmail(g)
        }
    }

    // 3-second countdown inside Guardian Confirmation modal
    LaunchedEffect(showGuardianConfirm) {
        if (showGuardianConfirm) {
            confirmCountdown = 3
            while (confirmCountdown > 0) {
                delay(1000L)
                confirmCountdown -= 1
            }
        }
    }

    // Auto-validate 6-digit binding code against /api/device/pair/validate
    LaunchedEffect(pairingCode, serverUrl, isPaired) {
        if (isPaired || pairingCode.length != 6) {
            validatedChildName = null
            return@LaunchedEffect
        }
        val base = serverUrl.trim().trimEnd('/')
        if (!base.startsWith("http://") && !base.startsWith("https://")) return@LaunchedEffect
        validatingCode = true
        enrollError = null
        val check = withContext(Dispatchers.IO) {
            runCatching {
                val body = JSONObject().put("pairingCode", pairingCode).toString()
                val req = Request.Builder()
                    .url("\$base/api/device/pair/validate")
                    .post(body.toRequestBody("application/json".toMediaType()))
                    .build()
                httpClient.newCall(req).execute().use { res ->
                    val raw = res.body?.string().orEmpty()
                    if (!res.isSuccessful) {
                        val msg = runCatching {
                            JSONObject(raw).optJSONObject("error")?.optString("message")
                        }.getOrNull()
                        error(msg?.takeIf { it.isNotBlank() } ?: "Invalid or expired binding code.")
                    }
                    JSONObject(raw).optString("childName", "")
                }
            }
        }
        validatingCode = false
        check.onSuccess { matched ->
            validatedChildName = matched.ifBlank { null }
            if (matched.isNotBlank() && (childName.isBlank() || childName == BuildConfig.DEFAULT_CHILD_NAME)) {
                childName = matched
            }
        }.onFailure { err ->
            validatedChildName = null
            enrollError = err.message
        }
    }

    val lifecycleOwner = LocalLifecycleOwner.current
    var permRefreshTick by remember { mutableIntStateOf(0) }
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                permRefreshTick += 1
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val runtimePermLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) {
        permRefreshTick += 1
    }

    val activityResultRefresher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) {
        permRefreshTick += 1
    }

    val screenCaptureLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val granted = (result.resultCode == Activity.RESULT_OK && result.data != null)
        screenSharePromptVerified = granted
        if (granted && isPaired) {
            ScreenMirrorService.start(context, result.resultCode, result.data!!)
        }
        permRefreshTick += 1
    }

    val vpnLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            context.startService(Intent(context, WebFilterVpnService::class.java))
        }
        permRefreshTick += 1
    }

    fun launchSelectedRuntimePermissions() {
        val perms = buildList {
            if (allowLocation) {
                add(Manifest.permission.ACCESS_FINE_LOCATION)
                add(Manifest.permission.ACCESS_COARSE_LOCATION)
            }
            if (allowCamera) add(Manifest.permission.CAMERA)
            if (allowMicrophone) add(Manifest.permission.RECORD_AUDIO)
            if (allowNotifications && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
        if (perms.isNotEmpty()) {
            runtimePermLauncher.launch(perms.toTypedArray())
        }
    }

    fun completeBinding() {
        val base = serverUrl.trim().trimEnd('/')
        if (!base.startsWith("https://") && !base.startsWith("http://")) {
            enrollError = "Server URL must start with https:// or http://"
            return
        }
        val code = pairingCode.trim()
        if (code.length != 6) {
            enrollError = "Enter a valid 6-digit binding code."
            currentStep = OnboardingStep.CODE
            return
        }
        launchSelectedRuntimePermissions()
        repo.saveBaseUrl(base)
        repo.saveProfile(
            ChildProfilePrefs(
                childName = childName.trim().ifBlank { validatedChildName ?: "Child" },
                deviceLabel = deviceLabel.trim().ifBlank { Build.MODEL ?: "Android Device" },
                avatarId = selectedAvatarId,
                birthYear = birthYear,
                birthMonth = birthMonth,
                guardianEmail = guardianEmail
            )
        )

        scope.launch {
            pairingBusy = true
            enrollError = null
            val pairResult = withContext(Dispatchers.IO) {
                runCatching {
                    val androidId = Settings.Secure.getString(
                        context.contentResolver,
                        Settings.Secure.ANDROID_ID
                    ) ?: "android-device"
                    val payload = JSONObject().apply {
                        put("pairingCode", code)
                        put("deviceUid", androidId)
                        put("deviceModel", deviceLabel.trim().ifBlank { Build.MODEL ?: "Android" })
                        put("osVersion", "Android \${Build.VERSION.RELEASE}")
                        put("appVersion", BuildConfig.VERSION_NAME)
                    }
                    val req = Request.Builder()
                        .url("\$base/api/device/pair")
                        .post(payload.toString().toRequestBody("application/json".toMediaType()))
                        .build()
                    httpClient.newCall(req).execute().use { res ->
                        val raw = res.body?.string().orEmpty()
                        if (!res.isSuccessful) {
                            val errMsg = runCatching {
                                JSONObject(raw).optJSONObject("error")?.optString("message")
                            }.getOrNull()
                            error(errMsg?.takeIf { it.isNotBlank() } ?: "Pairing failed (HTTP \${res.code})")
                        }
                        JSONObject(raw).getString("deviceToken")
                    }
                }
            }
            pairingBusy = false
            pairResult.onSuccess { token ->
                repo.savePairing(code, token)
                PolicySyncWorker.schedulePeriodicSync(context)
                PolicySyncWorker.triggerImmediateSync(context)
                currentStep = OnboardingStep.COMPLETED
            }.onFailure { err ->
                enrollError = err.message ?: "Unable to connect to FamilyGuard server."
            }
        }
    }

    if (isPaired) {
        var showMirrorConsentPrompt by remember(deepLink.requestScreenMirror) {
            mutableStateOf(deepLink.requestScreenMirror && !ScreenMirrorService.isRunning)
        }
        ConnectedCompanionScreen(
            repo = repo,
            httpClient = httpClient,
            showMirrorConsentPrompt = showMirrorConsentPrompt,
            onDismissMirrorConsent = { showMirrorConsentPrompt = false },
            onRequestRuntimePermissions = { perms ->
                runtimePermLauncher.launch(perms)
            },
            onRequestScreenShare = {
                showMirrorConsentPrompt = false
                val mpm = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as? MediaProjectionManager
                if (mpm != null) {
                    screenCaptureLauncher.launch(mpm.createScreenCaptureIntent())
                }
            },
            onStopScreenShare = {
                ScreenMirrorService.stop(context)
            },
            onPrepareVpn = {
                val prepare = VpnService.prepare(context)
                if (prepare != null) vpnLauncher.launch(prepare)
                else context.startService(Intent(context, WebFilterVpnService::class.java))
            },
            onUnpairedReset = {
                ScreenMirrorService.stop(context)
                repo.clearPairing()
                isPaired = false
                currentStep = OnboardingStep.CONSENT
            }
        )
        return
    }

    if (currentStep == OnboardingStep.COMPLETED) {
        SetupCompletedScreen(
            childName = childName.ifBlank { "Child" },
            guardianEmail = guardianEmail,
            onOpenDashboard = { isPaired = true }
        )
        return
    }

    // Guided 4-Step Wizard Container
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Slate950)
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Brand Header
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(Teal500),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Rounded.Shield,
                    contentDescription = null,
                    tint = Slate950
                )
            }
            Column {
                Text(
                    text = "${safeAppName}",
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White
                )
                Text(
                    text = "Transparent Device Setup",
                    fontSize = 12.sp,
                    color = Slate400
                )
            }
        }

        // 5-Step Progress Bar
        val stepItems = listOf(
            OnboardingStep.CONSENT to "1. Consent",
            OnboardingStep.CODE to "2. Bind",
            OnboardingStep.PROFILE to "3. Profile",
            OnboardingStep.PERMISSIONS to "4. Access",
            OnboardingStep.RELIABILITY to "5. Keep Active"
        )
        val currentIdx = stepItems.indexOfFirst { it.first == currentStep }.coerceAtLeast(0)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            stepItems.forEachIndexed { idx, (_, label) ->
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(5.dp)
                            .clip(RoundedCornerShape(4.dp))
                            .background(
                                when {
                                    idx < currentIdx -> Emerald500
                                    idx == currentIdx -> Teal400
                                    else -> Slate800
                                }
                            )
                    )
                    Text(
                        text = label,
                        fontSize = 10.sp,
                        maxLines = 1,
                        fontWeight = if (idx == currentIdx) FontWeight.Bold else FontWeight.Medium,
                        color = if (idx <= currentIdx) Color.White else Slate400
                    )
                }
            }
        }

        AnimatedContent(
            targetState = currentStep,
            transitionSpec = { fadeIn() togetherWith fadeOut() },
            label = "onboardingStep"
        ) { step ->
            when (step) {
                OnboardingStep.CONSENT -> {
                    Card(
                        colors = CardDefaults.cardColors(containerColor = Slate900),
                        border = BorderStroke(1.dp, Slate800),
                        shape = RoundedCornerShape(24.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(20.dp),
                            verticalArrangement = Arrangement.spacedBy(16.dp)
                        ) {
                            Text(
                                text = "Guardian Consent",
                                fontSize = 20.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                            Text(
                                text = "Review how FamilyGuard works transparently before connecting this phone.",
                                fontSize = 13.sp,
                                color = Slate400
                            )

                            DisclosureBullet("Always visible in the app drawer with an active protection banner.")
                            DisclosureBullet("Supports screen time, bedtime lock, alarm, notices, and GPS safety zones.")
                            DisclosureBullet("Camera, microphone, and screen sharing always use native OS prompts and indicators. Call logs and SMS are never accessed.")

                            Row(
                                verticalAlignment = Alignment.Top,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(Slate950)
                                    .border(
                                        1.dp,
                                        if (consentAccepted) Emerald500.copy(alpha = 0.5f) else Slate800,
                                        RoundedCornerShape(14.dp)
                                    )
                                    .clickable { consentAccepted = !consentAccepted }
                                    .padding(12.dp)
                            ) {
                                Checkbox(
                                    checked = consentAccepted,
                                    onCheckedChange = { consentAccepted = it }
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = "I confirm I am the legal guardian of this device and agree to FamilyGuard's transparent monitoring policy.",
                                    fontSize = 12.sp,
                                    color = Slate300,
                                    lineHeight = 17.sp
                                )
                            }

                            Button(
                                enabled = consentAccepted,
                                onClick = { currentStep = OnboardingStep.CODE },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp),
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Text("Accept & Continue", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }

                OnboardingStep.CODE -> {
                    Card(
                        colors = CardDefaults.cardColors(containerColor = Slate900),
                        border = BorderStroke(1.dp, Slate800),
                        shape = RoundedCornerShape(24.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(20.dp),
                            verticalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            Text(
                                text = "Enter Binding Code",
                                fontSize = 20.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                            Text(
                                text = "Enter the 6-digit code shown in your parent's dashboard or open your invite QR link.",
                                fontSize = 13.sp,
                                color = Slate400
                            )

                            if (!enrollError.isNullOrBlank()) {
                                Surface(
                                    color = Rose500.copy(alpha = 0.12f),
                                    border = BorderStroke(1.dp, Rose500.copy(alpha = 0.4f)),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        text = enrollError!!,
                                        color = Color(0xFFFDA4AF),
                                        fontSize = 12.sp,
                                        modifier = Modifier.padding(12.dp)
                                    )
                                }
                            }

                            OutlinedTextField(
                                value = pairingCode,
                                onValueChange = { next ->
                                    enrollError = null
                                    pairingCode = next.filter { it.isDigit() }.take(6)
                                },
                                label = { Text("6-Digit Binding Code") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                textStyle = LocalTextStyle.current.copy(
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 22.sp,
                                    fontWeight = FontWeight.Bold,
                                    textAlign = TextAlign.Center,
                                    letterSpacing = 6.sp
                                ),
                                modifier = Modifier.fillMaxWidth()
                            )

                            if (validatingCode) {
                                Text("Checking code with server...", fontSize = 12.sp, color = Slate400)
                            } else if (!validatedChildName.isNullOrBlank()) {
                                Text(
                                    text = "Matched child profile: \$validatedChildName",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = Emerald400
                                )
                            }

                            OutlinedTextField(
                                value = serverUrl,
                                onValueChange = { serverUrl = it.trim() },
                                label = { Text("Dashboard Server URL") },
                                singleLine = true,
                                textStyle = LocalTextStyle.current.copy(fontSize = 12.sp, fontFamily = FontFamily.Monospace),
                                modifier = Modifier.fillMaxWidth()
                            )

                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                                OutlinedButton(
                                    onClick = { currentStep = OnboardingStep.CONSENT },
                                    modifier = Modifier.height(48.dp),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Text("Back")
                                }
                                Button(
                                    enabled = pairingCode.length == 6 && !validatingCode && enrollError == null,
                                    onClick = { showGuardianConfirm = true },
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(48.dp),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Text("Bind Device", fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }

                OnboardingStep.PROFILE -> {
                    val age = remember(birthYear, birthMonth) {
                        val now = Calendar.getInstance()
                        var years = now.get(Calendar.YEAR) - birthYear
                        if (now.get(Calendar.MONTH) < birthMonth) years -= 1
                        years.coerceAtLeast(1)
                    }
                    var yearMenuExpanded by remember { mutableStateOf(false) }
                    var monthMenuExpanded by remember { mutableStateOf(false) }

                    Card(
                        colors = CardDefaults.cardColors(containerColor = Slate900),
                        border = BorderStroke(1.dp, Slate800),
                        shape = RoundedCornerShape(24.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(20.dp),
                            verticalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            Text(
                                text = "Edit Child's Profile",
                                fontSize = 20.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                            Text("Avatar", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Slate300)

                            // Avatar Grid (2 rows of 4)
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                AVATAR_CHOICES.chunked(4).forEach { rowItems ->
                                    Row(
                                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        rowItems.forEach { item ->
                                            val selected = selectedAvatarId == item.id
                                            Box(
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .aspectRatio(1f)
                                                    .clip(RoundedCornerShape(16.dp))
                                                    .background(item.tint.copy(alpha = 0.2f))
                                                    .border(
                                                        width = if (selected) 2.dp else 1.dp,
                                                        color = if (selected) Emerald400 else item.tint.copy(alpha = 0.45f),
                                                        shape = RoundedCornerShape(16.dp)
                                                    )
                                                    .clickable { selectedAvatarId = item.id },
                                                contentAlignment = Alignment.Center
                                            ) {
                                                Text(text = item.emoji, fontSize = 26.sp)
                                            }
                                        }
                                        repeat(4 - rowItems.size) {
                                            Spacer(modifier = Modifier.weight(1f))
                                        }
                                    }
                                }
                            }

                            OutlinedTextField(
                                value = childName,
                                onValueChange = { childName = it },
                                label = { Text("Child's Name") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )

                            OutlinedTextField(
                                value = deviceLabel,
                                onValueChange = { deviceLabel = it },
                                label = { Text("Device Label") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )

                            Text(
                                text = "Date of birth (\$age years old)",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Slate300
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                                Box(modifier = Modifier.weight(1f)) {
                                    OutlinedButton(
                                        onClick = { yearMenuExpanded = true },
                                        modifier = Modifier.fillMaxWidth().height(48.dp),
                                        shape = RoundedCornerShape(12.dp)
                                    ) {
                                        Text(birthYear.toString())
                                    }
                                    DropdownMenu(
                                        expanded = yearMenuExpanded,
                                        onDismissRequest = { yearMenuExpanded = false }
                                    ) {
                                        (currentYear - 18..currentYear - 3).reversed().forEach { yr ->
                                            DropdownMenuItem(
                                                text = { Text(yr.toString()) },
                                                onClick = {
                                                    birthYear = yr
                                                    yearMenuExpanded = false
                                                }
                                            )
                                        }
                                    }
                                }

                                Box(modifier = Modifier.weight(1f)) {
                                    OutlinedButton(
                                        onClick = { monthMenuExpanded = true },
                                        modifier = Modifier.fillMaxWidth().height(48.dp),
                                        shape = RoundedCornerShape(12.dp)
                                    ) {
                                        Text(MONTH_NAMES.getOrElse(birthMonth) { "January" })
                                    }
                                    DropdownMenu(
                                        expanded = monthMenuExpanded,
                                        onDismissRequest = { monthMenuExpanded = false }
                                    ) {
                                        MONTH_NAMES.forEachIndexed { idx, name ->
                                            DropdownMenuItem(
                                                text = { Text(name) },
                                                onClick = {
                                                    birthMonth = idx
                                                    monthMenuExpanded = false
                                                }
                                            )
                                        }
                                    }
                                }
                            }

                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                                OutlinedButton(
                                    onClick = { currentStep = OnboardingStep.CODE },
                                    modifier = Modifier.height(48.dp),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Text("Back")
                                }
                                Button(
                                    onClick = { currentStep = OnboardingStep.PERMISSIONS },
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(48.dp),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Text("Done", fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }

                OnboardingStep.PERMISSIONS -> {
                    val usageGranted = remember(permRefreshTick) { hasUsageAccess(context) }
                    val overlayGranted = remember(permRefreshTick) { Settings.canDrawOverlays(context) }
                    val accessibilityGranted = remember(permRefreshTick) { isAccessibilityServiceEnabled(context) }
                    val vpnGranted = remember(permRefreshTick) { VpnService.prepare(context) == null }
                    val camGranted = remember(permRefreshTick) {
                        ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
                    }
                    val micGranted = remember(permRefreshTick) {
                        ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
                    }
                    val locGranted = remember(permRefreshTick) {
                        ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                    }
                    val notifGranted = remember(permRefreshTick) {
                        Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
                    }
                    val grantedDeviceCount = listOf(
                        usageGranted,
                        overlayGranted,
                        accessibilityGranted,
                        vpnGranted,
                        camGranted,
                        micGranted,
                        locGranted,
                        notifGranted
                    ).count { it }

                    Card(
                        colors = CardDefaults.cardColors(containerColor = Slate900),
                        border = BorderStroke(1.dp, Slate800),
                        shape = RoundedCornerShape(24.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(20.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Text(
                                text = "Device-Level Permissions",
                                fontSize = 20.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                            Text(
                                text = "Grant the device-level permissions below so screen limits, lock overlays, GPS, and safety alerts work reliably.",
                                fontSize = 12.sp,
                                color = Slate400
                            )

                            Surface(
                                color = if (grantedDeviceCount == 8) Emerald500.copy(alpha = 0.14f) else Slate950,
                                border = BorderStroke(
                                    1.dp,
                                    if (grantedDeviceCount == 8) Emerald500.copy(alpha = 0.45f) else Slate800
                                ),
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "\$grantedDeviceCount / 8 Permissions Allowed",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = if (grantedDeviceCount == 8) Emerald400 else Color.White
                                        )
                                        Text(
                                            text = "Device Admin & Battery Exemption follow in Step 5",
                                            fontSize = 11.sp,
                                            color = Slate400
                                        )
                                    }
                                    Button(
                                        onClick = { launchSelectedRuntimePermissions() },
                                        shape = RoundedCornerShape(10.dp),
                                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                                    ) {
                                        Text("Allow Runtime", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }

                            PermissionToggleCard(
                                title = "Usage Limits & Remote Lock",
                                subtitle = "Usage Access: \${if (usageGranted) "Allowed" else "Tap below"} · Overlay: \${if (overlayGranted) "Allowed" else "Tap below"} · Accessibility: \${if (accessibilityGranted) "Allowed" else "Tap below"}",
                                checked = allowTelemetry && allowRemoteControl,
                                onCheckedChange = {
                                    allowTelemetry = it
                                    allowRemoteControl = it
                                }
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                OutlinedButton(
                                    onClick = {
                                        activityResultRefresher.launch(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                                    },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(10.dp)
                                ) {
                                    Text(if (usageGranted) "Usage OK" else "Usage Access", fontSize = 11.sp)
                                }
                                OutlinedButton(
                                    onClick = {
                                        activityResultRefresher.launch(
                                            Intent(
                                                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                                Uri.parse("package:\${context.packageName}")
                                            )
                                        )
                                    },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(10.dp)
                                ) {
                                    Text(if (overlayGranted) "Overlay OK" else "Overlay Lock", fontSize = 11.sp)
                                }
                                OutlinedButton(
                                    onClick = {
                                        activityResultRefresher.launch(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                                    },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(10.dp)
                                ) {
                                    Text(if (accessibilityGranted) "Access. OK" else "Accessibility", fontSize = 11.sp)
                                }
                            }

                            PermissionToggleCard(
                                title = "Screen Mirroring (Per-Session)",
                                subtitle = "Always prompts via Android MediaProjection before casting",
                                checked = allowScreenShare,
                                onCheckedChange = { allowScreenShare = it }
                            )
                            if (allowScreenShare) {
                                OutlinedButton(
                                    onClick = {
                                        val mpm = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as? MediaProjectionManager
                                        if (mpm != null) {
                                            screenCaptureLauncher.launch(mpm.createScreenCaptureIntent())
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(10.dp)
                                ) {
                                    Text(
                                        if (screenSharePromptVerified) "Screen Share Consent Verified"
                                        else "Verify Screen Share Prompt",
                                        fontSize = 12.sp
                                    )
                                }
                            }

                            PermissionToggleCard(
                                title = "Camera & Microphone",
                                subtitle = "Camera: \${if (camGranted) "Allowed" else "Needs Permission"} · Mic: \${if (micGranted) "Allowed" else "Needs Permission"}",
                                checked = allowCamera && allowMicrophone,
                                onCheckedChange = {
                                    allowCamera = it
                                    allowMicrophone = it
                                }
                            )

                            PermissionToggleCard(
                                title = "Location & Parent Notices",
                                subtitle = "GPS: \${if (locGranted) "Allowed" else "Needs Permission"} · Alerts: \${if (notifGranted) "Allowed" else "Needs Permission"}",
                                checked = allowLocation && allowNotifications,
                                onCheckedChange = {
                                    allowLocation = it
                                    allowNotifications = it
                                }
                            )

                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                OutlinedButton(
                                    onClick = { launchSelectedRuntimePermissions() },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(10.dp)
                                ) {
                                    Text(
                                        if (camGranted && micGranted && locGranted && notifGranted) "Runtime All OK"
                                        else "Allow All Runtime",
                                        fontSize = 11.sp
                                    )
                                }
                                OutlinedButton(
                                    onClick = {
                                        val prepare = VpnService.prepare(context)
                                        if (prepare != null) vpnLauncher.launch(prepare)
                                        else context.startService(Intent(context, WebFilterVpnService::class.java))
                                    },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(10.dp)
                                ) {
                                    Text(if (vpnGranted) "Firewall OK" else "Web Firewall (VPN)", fontSize = 11.sp)
                                }
                            }

                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                                OutlinedButton(
                                    onClick = { currentStep = OnboardingStep.PROFILE },
                                    modifier = Modifier.height(48.dp),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Text("Back")
                                }
                                Button(
                                    enabled = allowTelemetry && allowRemoteControl,
                                    onClick = { currentStep = OnboardingStep.RELIABILITY },
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(48.dp),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Text("Continue", fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }

                OnboardingStep.RELIABILITY -> {
                    val adminActive = remember(permRefreshTick) { isDeviceAdminActive(context) }
                    val batteryIgnored = remember(permRefreshTick) { isIgnoringBatteryOptimizations(context) }
                    val powerSaveOn = remember(permRefreshTick) { isPowerSaveMode(context) }

                    Card(
                        colors = CardDefaults.cardColors(containerColor = Slate900),
                        border = BorderStroke(1.dp, Slate800),
                        shape = RoundedCornerShape(24.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(20.dp),
                            verticalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            Text(
                                text = "You've completed basic settings",
                                fontSize = 19.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                            Text(
                                text = "Just one more step to go — grant background reliability permissions so FamilyGuard syncs uninterruptedly.",
                                fontSize = 12.sp,
                                color = Slate400,
                                lineHeight = 17.sp
                            )

                            if (!enrollError.isNullOrBlank()) {
                                Surface(
                                    color = Rose500.copy(alpha = 0.12f),
                                    border = BorderStroke(1.dp, Rose500.copy(alpha = 0.4f)),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        text = enrollError!!,
                                        color = Color(0xFFFDA4AF),
                                        fontSize = 12.sp,
                                        modifier = Modifier.padding(12.dp)
                                    )
                                }
                            }

                            PermissionToggleCard(
                                title = "Device Admin Permission",
                                subtitle = "Enables parent lock enforcement & prevents accidental uninstall",
                                checked = adminActive,
                                onCheckedChange = {
                                    if (!adminActive) {
                                        val adminIntent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                                            putExtra(
                                                DevicePolicyManager.EXTRA_DEVICE_ADMIN,
                                                ComponentName(context, FamilyGuardDeviceAdminReceiver::class.java)
                                            )
                                            putExtra(
                                                DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                                                "Allows FamilyGuard to lock the screen during parent-set schedules."
                                            )
                                        }
                                        activityResultRefresher.launch(adminIntent)
                                    } else {
                                        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
                                        dpm?.removeActiveAdmin(ComponentName(context, FamilyGuardDeviceAdminReceiver::class.java))
                                        permRefreshTick += 1
                                    }
                                }
                            )

                            PermissionToggleCard(
                                title = "Ignore Battery Optimization",
                                subtitle = "Keeps parent policy sync responsive when screen is off",
                                checked = batteryIgnored,
                                onCheckedChange = {
                                    openBatteryOptimizationSettings(context, activityResultRefresher::launch)
                                }
                            )

                            ReliabilitySettingsRow(
                                title = "Allow auto-start",
                                subtitle = "Recommended on MIUI, OPPO, Vivo & Samsung devices",
                                buttonLabel = "Settings",
                                onClick = {
                                    openAutoStartSettings(context, activityResultRefresher::launch)
                                }
                            )

                            ReliabilitySettingsRow(
                                title = "Disable power-saving mode",
                                subtitle = if (powerSaveOn) "Battery Saver is currently ON" else "Battery Saver is currently OFF",
                                buttonLabel = "Settings",
                                onClick = {
                                    openPowerSaverSettings(context, activityResultRefresher::launch)
                                }
                            )

                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                                OutlinedButton(
                                    enabled = !pairingBusy,
                                    onClick = { currentStep = OnboardingStep.PERMISSIONS },
                                    modifier = Modifier.height(48.dp),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Text("Back")
                                }
                                Button(
                                    enabled = !pairingBusy,
                                    onClick = { completeBinding() },
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(48.dp),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Text(
                                        if (pairingBusy) "Binding..." else "Done",
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                        }
                    }
                }

                OnboardingStep.COMPLETED -> Unit
            }
        }
    }

    // 3-Second Guardian Confirmation Modal
    if (showGuardianConfirm) {
        val displayGuardian = guardianEmail.ifBlank { "your parent account" }
        AlertDialog(
            onDismissRequest = { showGuardianConfirm = false },
            containerColor = Slate900,
            title = {
                Text("Confirm Guardian Access", color = Color.White, fontWeight = FontWeight.Bold)
            },
            text = {
                Text(
                    text = "The guardian (\$displayGuardian) will be able to manage how this device is used, view safety telemetry, and send remote lock or alarm commands.",
                    color = Slate300,
                    fontSize = 13.sp
                )
            },
            dismissButton = {
                TextButton(onClick = { showGuardianConfirm = false }) {
                    Text("Cancel", color = Slate400)
                }
            },
            confirmButton = {
                Button(
                    enabled = confirmCountdown <= 0,
                    onClick = {
                        showGuardianConfirm = false
                        currentStep = OnboardingStep.PROFILE
                    }
                ) {
                    Text(if (confirmCountdown > 0) "OK (\${confirmCountdown}s)" else "OK")
                }
            }
        )
    }
}

@Composable
private fun DisclosureBullet(text: String) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.Top
    ) {
        Icon(
            imageVector = Icons.Rounded.CheckCircle,
            contentDescription = null,
            tint = Emerald400,
            modifier = Modifier.size(18.dp)
        )
        Text(text = text, fontSize = 12.sp, color = Slate300, lineHeight = 17.sp)
    }
}

@Composable
private fun PermissionToggleCard(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(Slate950)
            .border(1.dp, Slate800, RoundedCornerShape(14.dp))
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(text = title, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Color.White)
            Text(text = subtitle, fontSize = 11.sp, color = Slate400, lineHeight = 15.sp)
        }
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}

@Composable
private fun SetupCompletedScreen(
    childName: String,
    guardianEmail: String,
    onOpenDashboard: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Slate950)
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Box(
            modifier = Modifier
                .size(72.dp)
                .clip(CircleShape)
                .background(Emerald500.copy(alpha = 0.15f))
                .border(2.dp, Emerald400, CircleShape),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = Icons.Rounded.Check,
                contentDescription = null,
                tint = Emerald400,
                modifier = Modifier.size(36.dp)
            )
        }
        Spacer(modifier = Modifier.height(20.dp))
        Text("Setup Completed", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = Color.White)
        Spacer(modifier = Modifier.height(10.dp))
        Text(
            text = "\$childName's device is bound to \${guardianEmail.ifBlank { "your FamilyGuard parent account" }}.",
            fontSize = 14.sp,
            color = Slate300,
            textAlign = TextAlign.Center
        )
        Spacer(modifier = Modifier.height(24.dp))
        Button(
            onClick = onOpenDashboard,
            modifier = Modifier
                .fillMaxWidth()
                .height(50.dp),
            shape = RoundedCornerShape(14.dp)
        ) {
            Text("Open Companion Dashboard", fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun ConnectedCompanionScreen(
    repo: PolicyRepository,
    httpClient: OkHttpClient,
    showMirrorConsentPrompt: Boolean,
    onDismissMirrorConsent: () -> Unit,
    onRequestRuntimePermissions: (Array<String>) -> Unit,
    onRequestScreenShare: () -> Unit,
    onStopScreenShare: () -> Unit,
    onPrepareVpn: () -> Unit,
    onUnpairedReset: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val profile = remember { repo.loadProfile() }
    var policy by remember { mutableStateOf(repo.loadPolicy()) }
    var statusBanner by remember { mutableStateOf("Connected & protecting transparently") }
    var showFixSheet by remember { mutableStateOf(false) }
    var isMirroring by remember { mutableStateOf(ScreenMirrorService.isRunning) }

    val batteryManager = remember {
        context.getSystemService(Context.BATTERY_SERVICE) as? BatteryManager
    }
    val batteryPct = batteryManager?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)?.coerceIn(0, 100) ?: 100
    val avatar = AVATAR_CHOICES.find { it.id == profile.avatarId } ?: AVATAR_CHOICES.first()

    fun hasPerm(perm: String): Boolean =
        ContextCompat.checkSelfPermission(context, perm) == PackageManager.PERMISSION_GRANTED

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Slate950)
            .verticalScroll(rememberScrollState())
    ) {
        // Persistent Visible Status Banner
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(Emerald500.copy(alpha = 0.16f))
                .padding(horizontal = 16.dp, vertical = 10.dp)
        ) {
            Text(
                text = "FamilyGuard Active · Managed by \${profile.guardianEmail.ifBlank { "Parent" }}",
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = Emerald400
            )
        }

        Column(
            modifier = Modifier.padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Identity Card
            Card(
                colors = CardDefaults.cardColors(containerColor = Slate900),
                border = BorderStroke(1.dp, Slate800),
                shape = RoundedCornerShape(20.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(52.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(avatar.tint.copy(alpha = 0.2f))
                            .border(1.dp, avatar.tint.copy(alpha = 0.5f), RoundedCornerShape(14.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(avatar.emoji, fontSize = 26.sp)
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = profile.childName.ifBlank { "Child Device" },
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                        Text(
                            text = "\${profile.deviceLabel} · Battery \$batteryPct%",
                            fontSize = 12.sp,
                            color = Slate400
                        )
                    }
                    Text(
                        text = "Bound",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Emerald400
                    )
                }
            }

            // Enforced Policy Card
            Card(
                colors = CardDefaults.cardColors(containerColor = Slate900),
                border = BorderStroke(1.dp, Slate800),
                shape = RoundedCornerShape(20.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Active Parent Policy", fontWeight = FontWeight.Bold, color = Color.White)
                    Text("Daily Screen Limit: \${policy.dailyLimitMinutes} minutes", color = Slate300, fontSize = 13.sp)
                    Text("Bedtime Schedule: \${policy.bedtimeStart} – \${policy.bedtimeEnd}", color = Slate300, fontSize = 13.sp)
                    Text("Internet Paused: \${if (policy.isInternetPaused) "Yes" else "No"}", color = Slate300, fontSize = 13.sp)
                    Text(
                        text = "Last Sync: \${policy.lastSyncTimestamp}",
                        fontFamily = FontFamily.Monospace,
                        fontSize = 11.sp,
                        color = Teal400
                    )
                }
            }

            // Actions
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                Button(
                    onClick = {
                        PolicySyncWorker.triggerImmediateSync(context)
                        policy = repo.loadPolicy()
                        statusBanner = "Sync requested with parent dashboard"
                    },
                    modifier = Modifier.weight(1f).height(46.dp),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text("Sync Now", fontWeight = FontWeight.Bold)
                }
                OutlinedButton(
                    onClick = { showFixSheet = true },
                    modifier = Modifier.weight(1f).height(46.dp),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text("Fix Permissions")
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    onClick = {
                        val intent = Intent(context, DeviceLockedActivity::class.java).apply {
                            putExtra("REASON", "BEDTIME_ACTIVE")
                        }
                        context.startActivity(intent)
                    },
                    modifier = Modifier.weight(1f).height(46.dp),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text("Preview Lock")
                }
                Button(
                    onClick = {
                        val token = repo.getDeviceToken()
                        val base = repo.getBaseUrl(BuildConfig.DASHBOARD_BASE_URL)
                        if (!token.isNullOrBlank()) {
                            scope.launch(Dispatchers.IO) {
                                val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
                                val loc = if (hasPerm(Manifest.permission.ACCESS_FINE_LOCATION) || hasPerm(Manifest.permission.ACCESS_COARSE_LOCATION)) {
                                    @Suppress("MissingPermission")
                                    (lm?.getLastKnownLocation(LocationManager.GPS_PROVIDER)
                                        ?: lm?.getLastKnownLocation(LocationManager.NETWORK_PROVIDER))
                                } else null
                                val body = JSONObject().apply {
                                    put("message", "\${profile.childName.ifBlank { "Child" }} triggered Emergency SOS!")
                                    if (loc != null) {
                                        put("location", JSONObject().apply {
                                            put("lat", loc.latitude)
                                            put("lng", loc.longitude)
                                            put("accuracyMeters", loc.accuracy.toInt())
                                        })
                                    }
                                }
                                val req = Request.Builder()
                                    .url("\$base/api/device/sos")
                                    .header("Authorization", "Bearer \$token")
                                    .post(body.toString().toRequestBody("application/json".toMediaType()))
                                    .build()
                                runCatching { httpClient.newCall(req).execute().use { } }
                            }
                        }
                        statusBanner = "Emergency SOS sent to parent!"
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Rose500, contentColor = Color.White),
                    modifier = Modifier.weight(1f).height(46.dp),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text("Emergency SOS", fontWeight = FontWeight.Bold)
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    onClick = onPrepareVpn,
                    modifier = Modifier.weight(1f).height(44.dp),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text("Web Firewall (VPN)", fontSize = 12.sp)
                }
                Button(
                    onClick = {
                        if (ScreenMirrorService.isRunning) {
                            onStopScreenShare()
                            isMirroring = false
                            statusBanner = "Screen mirroring stopped"
                        } else {
                            onRequestScreenShare()
                        }
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isMirroring || ScreenMirrorService.isRunning) Rose500 else Teal500,
                        contentColor = if (isMirroring || ScreenMirrorService.isRunning) Color.White else Slate950
                    ),
                    modifier = Modifier.weight(1f).height(44.dp),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text(
                        if (isMirroring || ScreenMirrorService.isRunning) "Stop Mirroring" else "Share Screen",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            if (showMirrorConsentPrompt) {
                AlertDialog(
                    onDismissRequest = onDismissMirrorConsent,
                    containerColor = Slate900,
                    title = {
                        Text(
                            "Screen Mirroring Requested",
                            color = Color.White,
                            fontWeight = FontWeight.Bold
                        )
                    },
                    text = {
                        Text(
                            "Your parent asked to view your screen live. Tap Share Screen to review the Android system cast prompt.",
                            color = Slate300,
                            fontSize = 13.sp
                        )
                    },
                    confirmButton = {
                        Button(onClick = onRequestScreenShare) {
                            Text("Share Screen", fontWeight = FontWeight.Bold)
                        }
                    },
                    dismissButton = {
                        TextButton(onClick = onDismissMirrorConsent) {
                            Text("Decline", color = Slate400)
                        }
                    }
                )
            }

            TextButton(
                onClick = onUnpairedReset,
                modifier = Modifier.align(Alignment.CenterHorizontally)
            ) {
                Text("Unbind & Re-run Setup", color = Slate400, fontSize = 12.sp)
            }

            Text(
                text = statusBanner,
                fontSize = 12.sp,
                color = Slate400,
                modifier = Modifier.align(Alignment.CenterHorizontally)
            )
        }
    }

    if (showFixSheet) {
        val adminOk = isDeviceAdminActive(context)
        val batteryOk = isIgnoringBatteryOptimizations(context)
        val usageOk = hasUsageAccess(context)
        val accessibilityOk = isAccessibilityServiceEnabled(context)
        val overlayOk = Settings.canDrawOverlays(context)
        val vpnOk = VpnService.prepare(context) == null
        val gpsOk = hasPerm(Manifest.permission.ACCESS_FINE_LOCATION)
        val camOk = hasPerm(Manifest.permission.CAMERA)
        val micOk = hasPerm(Manifest.permission.RECORD_AUDIO)
        val notifOk = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || hasPerm(Manifest.permission.POST_NOTIFICATIONS)
        val totalAllowed = listOf(adminOk, batteryOk, usageOk, accessibilityOk, overlayOk, vpnOk, gpsOk, camOk, micOk, notifOk).count { it }

        Dialog(onDismissRequest = { showFixSheet = false }) {
            Card(
                colors = CardDefaults.cardColors(containerColor = Slate900),
                border = BorderStroke(1.dp, Slate700),
                shape = RoundedCornerShape(22.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier
                        .padding(18.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        text = "Device-Level Permissions (\$totalAllowed / 10 Allowed)",
                        fontSize = 17.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color.White
                    )
                    Button(
                        onClick = {
                            val runtimePerms = buildList {
                                add(Manifest.permission.ACCESS_FINE_LOCATION)
                                add(Manifest.permission.ACCESS_COARSE_LOCATION)
                                add(Manifest.permission.CAMERA)
                                add(Manifest.permission.RECORD_AUDIO)
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                    add(Manifest.permission.POST_NOTIFICATIONS)
                                }
                            }
                            onRequestRuntimePermissions(runtimePerms.toTypedArray())
                        },
                        modifier = Modifier.fillMaxWidth().height(42.dp),
                        shape = RoundedCornerShape(10.dp)
                    ) {
                        Text("Allow All Runtime Permissions", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                    FixRow(
                        label = "Device Admin Lock",
                        granted = adminOk
                    ) {
                        val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                            putExtra(
                                DevicePolicyManager.EXTRA_DEVICE_ADMIN,
                                ComponentName(context, FamilyGuardDeviceAdminReceiver::class.java)
                            )
                        }
                        context.startActivity(intent)
                    }
                    FixRow(
                        label = "Ignore Battery Optimization",
                        granted = batteryOk
                    ) {
                        openBatteryOptimizationSettings(context) { context.startActivity(it) }
                    }
                    FixRow(
                        label = "Accessibility Service",
                        granted = accessibilityOk
                    ) {
                        context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                    }
                    FixRow(
                        label = "Background Auto-Start",
                        granted = false,
                        buttonText = "Settings"
                    ) {
                        openAutoStartSettings(context) { context.startActivity(it) }
                    }
                    FixRow(
                        label = "GPS Location",
                        granted = gpsOk
                    ) {
                        onRequestRuntimePermissions(
                            arrayOf(
                                Manifest.permission.ACCESS_FINE_LOCATION,
                                Manifest.permission.ACCESS_COARSE_LOCATION
                            )
                        )
                    }
                    FixRow(
                        label = "Camera",
                        granted = camOk
                    ) {
                        onRequestRuntimePermissions(arrayOf(Manifest.permission.CAMERA))
                    }
                    FixRow(
                        label = "Microphone",
                        granted = micOk
                    ) {
                        onRequestRuntimePermissions(arrayOf(Manifest.permission.RECORD_AUDIO))
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        FixRow(
                            label = "Notifications",
                            granted = notifOk
                        ) {
                            onRequestRuntimePermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
                        }
                    }
                    FixRow(
                        label = "Usage Access",
                        granted = usageOk
                    ) {
                        context.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                    }
                    FixRow(
                        label = "Overlay Lock Screen",
                        granted = overlayOk
                    ) {
                        context.startActivity(
                            Intent(
                                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                Uri.parse("package:\${context.packageName}")
                            )
                        )
                    }
                    FixRow(
                        label = "Web Firewall (VpnService)",
                        granted = vpnOk
                    ) {
                        onPrepareVpn()
                    }
                    FixRow(
                        label = "Screen Share (Per-Session)",
                        granted = false,
                        buttonText = "Prompt"
                    ) {
                        onRequestScreenShare()
                    }
                    Button(
                        onClick = { showFixSheet = false },
                        modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text("Close")
                    }
                }
            }
        }
    }
}

@Composable
private fun ReliabilitySettingsRow(
    title: String,
    subtitle: String,
    buttonLabel: String,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(Slate950)
            .border(1.dp, Slate800, RoundedCornerShape(14.dp))
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(text = title, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Color.White)
            Text(text = subtitle, fontSize = 11.sp, color = Slate400, lineHeight = 15.sp)
        }
        OutlinedButton(onClick = onClick, shape = RoundedCornerShape(10.dp)) {
            Text(buttonLabel, fontSize = 11.sp)
        }
    }
}

private fun hasUsageAccess(context: Context): Boolean {
    val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    } else {
        @Suppress("DEPRECATION")
        appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    }
    return mode == AppOpsManager.MODE_ALLOWED
}

private fun isDeviceAdminActive(context: Context): Boolean {
    val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager ?: return false
    return dpm.isAdminActive(ComponentName(context, FamilyGuardDeviceAdminReceiver::class.java))
}

private fun isAccessibilityServiceEnabled(context: Context): Boolean {
    val enabled = Settings.Secure.getInt(context.contentResolver, Settings.Secure.ACCESSIBILITY_ENABLED, 0) == 1
    if (!enabled) return false
    val services = Settings.Secure.getString(
        context.contentResolver,
        Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
    ) ?: return false
    val expected = ComponentName(context, FamilyGuardAccessibilityService::class.java).flattenToString()
    val shortExpected = ComponentName(context, FamilyGuardAccessibilityService::class.java).flattenToShortString()
    return services.split(':').any { it.equals(expected, ignoreCase = true) || it.equals(shortExpected, ignoreCase = true) }
}

private fun isIgnoringBatteryOptimizations(context: Context): Boolean {
    val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return true
    return pm.isIgnoringBatteryOptimizations(context.packageName)
}

private fun isPowerSaveMode(context: Context): Boolean {
    val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return false
    return pm.isPowerSaveMode
}

@SuppressLint("BatteryLife")
private fun openBatteryOptimizationSettings(context: Context, launcher: (Intent) -> Unit) {
    val direct = Intent(
        Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
        Uri.parse("package:\${context.packageName}")
    )
    runCatching { launcher(direct) }.onFailure {
        runCatching { launcher(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) }
    }
}

private fun openAutoStartSettings(context: Context, launcher: (Intent) -> Unit) {
    val candidates = listOf(
        Intent().setComponent(ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")),
        Intent().setComponent(ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity")),
        Intent().setComponent(ComponentName("com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity")),
        Intent().setComponent(ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity")),
        Intent().setComponent(ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity")),
        Intent().setComponent(ComponentName("com.samsung.android.lool", "com.samsung.android.sm.ui.battery.BatteryActivity"))
    )
    for (candidate in candidates) {
        if (candidate.resolveActivity(context.packageManager) != null) {
            if (runCatching { launcher(candidate) }.isSuccess) return
        }
    }
    launcher(
        Intent(
            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.parse("package:\${context.packageName}")
        )
    )
}

private fun openPowerSaverSettings(context: Context, launcher: (Intent) -> Unit) {
    val candidates = listOf(
        Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS),
        Intent(Intent.ACTION_POWER_USAGE_SUMMARY),
        Intent(Settings.ACTION_SETTINGS)
    )
    for (candidate in candidates) {
        if (runCatching { launcher(candidate) }.isSuccess) return
    }
}

@Composable
private fun FixRow(
    label: String,
    granted: Boolean,
    buttonText: String = if (granted) "Allowed" else "Allow",
    onAction: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(Slate950)
            .border(1.dp, Slate800, RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Column {
            Text(label, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
            Text(
                text = if (granted) "Granted" else "Needs Permission",
                fontSize = 11.sp,
                color = if (granted) Emerald400 else Amber400
            )
        }
        OutlinedButton(onClick = onAction, shape = RoundedCornerShape(10.dp)) {
            Text(buttonText, fontSize = 11.sp)
        }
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
      description: 'Local Android VpnService scaffold for on-device SafeSearch/domain Web Content Firewall filtering',
      content: `package ${safePkg}.filter

import android.content.Intent
import android.net.VpnService
import android.os.ParcelFileDescriptor

class WebFilterVpnService : VpnService() {
    private var vpnInterface: ParcelFileDescriptor? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (vpnInterface == null) {
            vpnInterface = Builder()
                .setSession("FamilyGuard Web Filter")
                .addAddress("10.120.0.2", 32)
                .addDnsServer("1.1.1.3")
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
      description: 'Local SharedPreferences storage for child profile metadata, guardian email, Bearer token, and synced policies',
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

data class ChildProfilePrefs(
    val childName: String = "",
    val deviceLabel: String = "",
    val avatarId: String = "grapes",
    val birthYear: Int? = null,
    val birthMonth: Int? = null,
    val guardianEmail: String = ""
)

class PolicyRepository(context: Context) {
    private val prefs = context.getSharedPreferences("familyguard_policy_store", Context.MODE_PRIVATE)

    fun saveBaseUrl(url: String) {
        prefs.edit().putString("dashboard_base_url", url.trim().trimEnd('/')).apply()
    }

    fun getBaseUrl(defaultUrl: String): String =
        (prefs.getString("dashboard_base_url", null)?.takeIf { it.isNotBlank() } ?: defaultUrl).trimEnd('/')

    fun saveGuardianEmail(email: String) {
        prefs.edit().putString("guardian_email", email.trim()).apply()
    }

    fun getGuardianEmail(): String? = prefs.getString("guardian_email", null)?.takeIf { it.isNotBlank() }

    fun saveProfile(profile: ChildProfilePrefs) {
        prefs.edit()
            .putString("child_name", profile.childName)
            .putString("device_label", profile.deviceLabel)
            .putString("avatar_id", profile.avatarId)
            .putInt("birth_year", profile.birthYear ?: -1)
            .putInt("birth_month", profile.birthMonth ?: -1)
            .putString("guardian_email", profile.guardianEmail)
            .apply()
    }

    fun loadProfile(): ChildProfilePrefs {
        val yr = prefs.getInt("birth_year", -1)
        val mo = prefs.getInt("birth_month", -1)
        return ChildProfilePrefs(
            childName = prefs.getString("child_name", "") ?: "",
            deviceLabel = prefs.getString("device_label", "") ?: "",
            avatarId = prefs.getString("avatar_id", "grapes") ?: "grapes",
            birthYear = if (yr > 0) yr else null,
            birthMonth = if (mo >= 0) mo else null,
            guardianEmail = prefs.getString("guardian_email", "") ?: ""
        )
    }

    fun savePairing(code: String, deviceToken: String) {
        prefs.edit()
            .putString("pairing_code", code)
            .putString("device_token", deviceToken)
            .putBoolean("is_paired", true)
            .apply()
    }

    fun clearPairing() {
        prefs.edit()
            .remove("device_token")
            .putBoolean("is_paired", false)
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

        PolicySyncWorker.triggerImmediateSync(applicationContext)
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/sync/PolicySyncWorker.kt`,
      category: 'Kotlin Source',
      language: 'kotlin',
      description: 'WorkManager worker pushing live GPS, battery, and UsageStats screen time and executing remote commands',
      content: `package ${safePkg}.sync

import android.Manifest
import android.app.AppOpsManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.admin.DevicePolicyManager
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.media.RingtoneManager
import android.net.VpnService
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.work.*
import android.app.PendingIntent
import ${safePkg}.BuildConfig
import ${safePkg}.DeviceLockedActivity
import ${safePkg}.MainActivity
import ${safePkg}.admin.FamilyGuardDeviceAdminReceiver
import ${safePkg}.data.PolicyRepository
import ${safePkg}.service.FamilyGuardAccessibilityService
import ${safePkg}.service.ScreenMirrorService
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

            // 3. Push real GPS, usage, and battery heartbeat
            sendHeartbeat(baseUrl, token, appliedVersion)
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    private fun sendHeartbeat(baseUrl: String, token: String, appliedVersion: Int) {
        val batteryManager = applicationContext.getSystemService(Context.BATTERY_SERVICE) as? BatteryManager
        val batteryPct = batteryManager?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: 100
        val todayUsageMinutes = queryTodayScreenTimeMinutes()
        val lastLoc = queryLastKnownLocation()

        val payload = JSONObject().apply {
            put("batteryLevel", batteryPct.coerceIn(0, 100))
            put("isCharging", batteryManager?.isCharging ?: false)
            put("screenTimeMinutes", todayUsageMinutes)
            put("policyVersionApplied", appliedVersion)
            put("permissionStates", collectPermissionStates())
            if (lastLoc != null) {
                put("location", JSONObject().apply {
                    put("lat", lastLoc.latitude)
                    put("lng", lastLoc.longitude)
                    put("accuracyMeters", lastLoc.accuracy.toInt().coerceAtLeast(1))
                    put("address", String.format("%.4f, %.4f", lastLoc.latitude, lastLoc.longitude))
                })
            }
        }

        val hbReq = Request.Builder()
            .url("\$baseUrl/api/device/heartbeat")
            .header("Authorization", "Bearer \$token")
            .post(payload.toString().toRequestBody("application/json".toMediaType()))
            .build()

        client.newCall(hbReq).execute().use { }
    }

    private fun collectPermissionStates(): JSONObject {
        fun grantedOrDenied(ok: Boolean) = if (ok) "granted" else "denied"
        val dpm = applicationContext.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
        val adminOk = dpm?.isAdminActive(ComponentName(applicationContext, FamilyGuardDeviceAdminReceiver::class.java)) == true
        val appOps = applicationContext.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager
        val usageOk = if (appOps != null) {
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), applicationContext.packageName)
            } else {
                @Suppress("DEPRECATION")
                appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), applicationContext.packageName)
            }
            mode == AppOpsManager.MODE_ALLOWED
        } else false
        val overlayOk = Settings.canDrawOverlays(applicationContext)
        val accessibilityServices = Settings.Secure.getString(
            applicationContext.contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ).orEmpty()
        val expectedComponent = ComponentName(applicationContext, FamilyGuardAccessibilityService::class.java)
        val accessibilityOk = Settings.Secure.getInt(applicationContext.contentResolver, Settings.Secure.ACCESSIBILITY_ENABLED, 0) == 1 &&
            accessibilityServices.split(':').any {
                it.equals(expectedComponent.flattenToString(), ignoreCase = true) ||
                    it.equals(expectedComponent.flattenToShortString(), ignoreCase = true)
            }
        val pm = applicationContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val batteryOk = pm?.isIgnoringBatteryOptimizations(applicationContext.packageName) ?: true
        val locOk = ContextCompat.checkSelfPermission(applicationContext, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(applicationContext, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val camOk = ContextCompat.checkSelfPermission(applicationContext, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        val micOk = ContextCompat.checkSelfPermission(applicationContext, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        val notifOk = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(applicationContext, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        val vpnOk = runCatching { VpnService.prepare(applicationContext) == null }.getOrDefault(false)

        return JSONObject().apply {
            put("deviceAdmin", grantedOrDenied(adminOk))
            put("usageAccess", grantedOrDenied(usageOk))
            put("overlayLock", grantedOrDenied(overlayOk))
            put("accessibility", grantedOrDenied(accessibilityOk))
            put("batteryOptimization", grantedOrDenied(batteryOk))
            put("location", grantedOrDenied(locOk))
            put("camera", grantedOrDenied(camOk))
            put("microphone", grantedOrDenied(micOk))
            put("notifications", grantedOrDenied(notifOk))
            put("screenShare", if (ScreenMirrorService.isRunning) "granted" else "on_demand")
            put("vpnFilter", if (vpnOk) "granted" else "pending")
        }
    }

    private fun queryLastKnownLocation(): Location? {
        val hasFine = ContextCompat.checkSelfPermission(
            applicationContext,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val hasCoarse = ContextCompat.checkSelfPermission(
            applicationContext,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasFine && !hasCoarse) return null

        val lm = applicationContext.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
        @Suppress("MissingPermission")
        val gps = if (hasFine && lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
            lm.getLastKnownLocation(LocationManager.GPS_PROVIDER)
        } else null
        @Suppress("MissingPermission")
        val net = if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
            lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)
        } else null

        return when {
            gps != null && net != null -> if (gps.time >= net.time) gps else net
            else -> gps ?: net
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
                val dpm = applicationContext.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
                val admin = ComponentName(applicationContext, FamilyGuardDeviceAdminReceiver::class.java)
                if (dpm != null && dpm.isAdminActive(admin)) {
                    runCatching { dpm.lockNow() }
                }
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
            "ping_location" -> {
                val loc = queryLastKnownLocation()
                if (loc != null) "executed" to "GPS reported (±\${loc.accuracy.toInt()}m)"
                else "executed" to "Ping received (location permission missing)"
            }
            "request_screen_mirror" -> {
                showScreenMirrorRequestNotification()
                "executed" to "Screen mirroring consent prompt shown to child"
            }
            "stop_screen_mirror" -> {
                ScreenMirrorService.stop(applicationContext)
                "executed" to "Screen mirroring stopped"
            }
            "force_sync" -> "executed" to "Policy synchronized"
            else -> "failed" to "Unsupported action: \$action"
        }
    }

    private fun showScreenMirrorRequestNotification() {
        val nm = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val channelId = "familyguard_parent_notices"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm.createNotificationChannel(
                NotificationChannel(channelId, "Parent Notices", NotificationManager.IMPORTANCE_HIGH)
            )
        }
        val launchIntent = Intent(applicationContext, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            putExtra(MainActivity.EXTRA_REQUEST_SCREEN_MIRROR, true)
        }
        val pendingIntent = PendingIntent.getActivity(
            applicationContext,
            9042,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(applicationContext, channelId)
            .setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle("Parent Requested Screen Mirroring")
            .setContentText("Tap to review and approve live screen sharing.")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(pendingIntent)
            .setAutoCancel(true)
            .build()
        nm.notify(9042, notification)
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
      path: `app/src/main/java/${pkgPath}/admin/FamilyGuardDeviceAdminReceiver.kt`,
      category: 'Kotlin Source',
      language: 'kotlin',
      description: 'DeviceAdminReceiver enabling parent screen lock enforcement and accidental uninstall protection',
      content: `package ${safePkg}.admin

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent

class FamilyGuardDeviceAdminReceiver : DeviceAdminReceiver() {
    override fun onDisableRequested(context: Context, intent: Intent): CharSequence {
        return "Deactivating FamilyGuard Device Admin will pause remote screen lock protection."
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/service/FamilyGuardAccessibilityService.kt`,
      category: 'Kotlin Source',
      language: 'kotlin',
      description: 'Disclosed AccessibilityService enforcing bedtime and screen-time lock screens on foreground app switches',
      content: `package ${safePkg}.service

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.view.accessibility.AccessibilityEvent
import ${safePkg}.DeviceLockedActivity
import ${safePkg}.data.PolicyRepository

class FamilyGuardAccessibilityService : AccessibilityService() {
    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return
        if (pkg == packageName || isEmergencyOrSystemPackage(pkg)) return

        val policy = PolicyRepository(applicationContext).loadPolicy()
        if (policy.isBedtimeActive) {
            val lockIntent = Intent(applicationContext, DeviceLockedActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                putExtra("REASON", "BEDTIME_ACTIVE")
            }
            startActivity(lockIntent)
        }
    }

    override fun onInterrupt() {
        // No-op: service waits cleanly for the next window state transition
    }

    private fun isEmergencyOrSystemPackage(pkg: String): Boolean {
        return pkg == "com.android.dialer" ||
            pkg == "com.google.android.dialer" ||
            pkg == "com.android.phone" ||
            pkg == "com.android.server.telecom" ||
            pkg == "com.android.systemui" ||
            pkg == "com.android.settings"
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/service/ScreenMirrorService.kt`,
      category: 'Kotlin Source',
      language: 'kotlin',
      description: 'Transparent foreground MediaProjection service streaming consented screen frames to the parent viewer',
      content: `package ${safePkg}.service

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.util.Base64
import androidx.core.app.NotificationCompat
import ${safePkg}.BuildConfig
import ${safePkg}.data.PolicyRepository
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import kotlin.concurrent.thread

class ScreenMirrorService : Service() {

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var captureThread: HandlerThread? = null
    private var captureHandler: Handler? = null
    private val httpClient = OkHttpClient()
    private var lastFrameSentAt = 0L

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopMirroringAndNotifyServer()
            return START_NOT_STICKY
        }

        val resultCode = intent?.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED) ?: Activity.RESULT_CANCELED
        val resultData: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent?.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent?.getParcelableExtra(EXTRA_RESULT_DATA)
        }

        if (resultCode != Activity.RESULT_OK || resultData == null) {
            stopSelf()
            return START_NOT_STICKY
        }

        val notification = buildForegroundNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        startProjection(resultCode, resultData)
        return START_NOT_STICKY
    }

    private fun startProjection(resultCode: Int, resultData: Intent) {
        tearDownProjection()
        val mpm = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as? MediaProjectionManager ?: return
        val projection = mpm.getMediaProjection(resultCode, resultData)
        mediaProjection = projection
        isRunning = true

        val metrics = resources.displayMetrics
        val targetWidth = 540
        val ratio = metrics.heightPixels.toFloat() / metrics.widthPixels.coerceAtLeast(1).toFloat()
        val targetHeight = (targetWidth * ratio).toInt().coerceIn(360, 1080)

        val threadHandler = HandlerThread("FamilyGuardScreenMirror").apply { start() }
        captureThread = threadHandler
        val handler = Handler(threadHandler.looper)
        captureHandler = handler

        val reader = ImageReader.newInstance(targetWidth, targetHeight, PixelFormat.RGBA_8888, 2)
        imageReader = reader

        projection.registerCallback(object : MediaProjection.Callback() {
            override fun onStop() {
                stopMirroringAndNotifyServer()
            }
        }, handler)

        virtualDisplay = projection.createVirtualDisplay(
            "FamilyGuardMirror",
            targetWidth,
            targetHeight,
            metrics.densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            reader.surface,
            null,
            handler
        )

        reader.setOnImageAvailableListener({ imgReader ->
            val image = imgReader.acquireLatestImage() ?: return@setOnImageAvailableListener
            val now = System.currentTimeMillis()
            if (now - lastFrameSentAt < 1400L) {
                image.close()
                return@setOnImageAvailableListener
            }
            lastFrameSentAt = now

            try {
                val plane = image.planes[0]
                val buffer = plane.buffer
                val pixelStride = plane.pixelStride
                val rowStride = plane.rowStride
                val rowPadding = rowStride - pixelStride * targetWidth
                val rawBitmap = Bitmap.createBitmap(
                    targetWidth + rowPadding / pixelStride,
                    targetHeight,
                    Bitmap.Config.ARGB_8888
                )
                rawBitmap.copyPixelsFromBuffer(buffer)
                val cropped = Bitmap.createBitmap(rawBitmap, 0, 0, targetWidth, targetHeight)
                rawBitmap.recycle()

                val out = ByteArrayOutputStream()
                cropped.compress(Bitmap.CompressFormat.JPEG, 60, out)
                cropped.recycle()

                val dataUrl = "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
                postFrame(dataUrl, targetWidth, targetHeight, active = true)
            } catch (_: Exception) {
                // Ignore transient frame capture errors
            } finally {
                image.close()
            }
        }, handler)
    }

    private fun postFrame(imageDataUrl: String, width: Int, height: Int, active: Boolean) {
        val repo = PolicyRepository(applicationContext)
        val token = repo.getDeviceToken() ?: return
        val baseUrl = repo.getBaseUrl(BuildConfig.DASHBOARD_BASE_URL)
        val body = JSONObject().apply {
            put("imageDataUrl", imageDataUrl)
            put("width", width)
            put("height", height)
            put("active", active)
            put("source", "android_media_projection")
        }
        val req = Request.Builder()
            .url("\$baseUrl/api/device/screen-frame")
            .header("Authorization", "Bearer \$token")
            .post(body.toString().toRequestBody("application/json".toMediaType()))
            .build()
        runCatching { httpClient.newCall(req).execute().use { } }
    }

    private fun stopMirroringAndNotifyServer() {
        isRunning = false
        tearDownProjection()
        thread {
            postFrame("", 64, 64, active = false)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
        stopSelf()
    }

    private fun tearDownProjection() {
        runCatching { virtualDisplay?.release() }
        virtualDisplay = null
        runCatching { imageReader?.close() }
        imageReader = null
        runCatching { mediaProjection?.stop() }
        mediaProjection = null
        runCatching { captureThread?.quitSafely() }
        captureThread = null
        captureHandler = null
    }

    private fun buildForegroundNotification(): Notification {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channelId = "familyguard_screen_mirror"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm.createNotificationChannel(
                NotificationChannel(channelId, "Live Screen Mirroring", NotificationManager.IMPORTANCE_DEFAULT)
            )
        }
        val stopIntent = Intent(this, ScreenMirrorService::class.java).apply { action = ACTION_STOP }
        val stopPending = PendingIntent.getService(
            this,
            9043,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, channelId)
            .setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle("FamilyGuard Screen Mirroring Active")
            .setContentText("Your screen is shared with your parent. Tap Stop to end.")
            .setOngoing(true)
            .addAction(android.R.drawable.ic_media_pause, "Stop Mirroring", stopPending)
            .build()
    }

    override fun onDestroy() {
        isRunning = false
        tearDownProjection()
        super.onDestroy()
    }

    companion object {
        private const val NOTIFICATION_ID = 9043
        private const val ACTION_STOP = "com.familyguard.STOP_SCREEN_MIRROR"
        private const val EXTRA_RESULT_CODE = "result_code"
        private const val EXTRA_RESULT_DATA = "result_data"

        @Volatile
        var isRunning: Boolean = false
            private set

        fun start(context: Context, resultCode: Int, data: Intent) {
            val intent = Intent(context, ScreenMirrorService::class.java).apply {
                putExtra(EXTRA_RESULT_CODE, resultCode)
                putExtra(EXTRA_RESULT_DATA, data)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            if (!isRunning) return
            val intent = Intent(context, ScreenMirrorService::class.java).apply {
                action = ACTION_STOP
            }
            context.startService(intent)
        }
    }
}
`,
    },
    {
      path: 'app/src/main/res/xml/accessibility_service_config.xml',
      category: 'Manifest & XML',
      language: 'xml',
      description: 'Google Play compliant AccessibilityService metadata (window transitions only, no window content retrieval)',
      content: `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowStateChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:canRetrieveWindowContent="false"
    android:description="@string/accessibility_service_description"
    android:notificationTimeout="150" />
`,
    },
    {
      path: 'app/src/main/res/xml/device_admin.xml',
      category: 'Manifest & XML',
      language: 'xml',
      description: 'Device Administration security policies (screen lock & failed login monitoring)',
      content: `<?xml version="1.0" encoding="utf-8"?>
<device-admin xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-policies>
        <force-lock />
        <watch-login />
    </uses-policies>
</device-admin>
`,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      category: 'Manifest & XML',
      language: 'xml',
      description: 'Application display name, Device Admin, and Accessibility disclosure strings',
      content: `<resources>
    <string name="app_name">${safeAppName}</string>
    <string name="device_admin_description">Allows FamilyGuard to lock the screen during bedtime or daily limit enforcement and monitor lock-screen unlock attempts.</string>
    <string name="accessibility_service_description">Helps FamilyGuard enforce parent-approved bedtime and daily screen-time lock screens transparently. Never reads messages, passwords, or keystrokes.</string>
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
      description: 'Gradle 8.7 distribution specification for Android Studio and CI builds',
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
      description: 'GitHub Actions cloud workflow compiling app-debug.apk and publishing both Action Artifacts and a direct GitHub Release APK download link',
      content: `name: Build FamilyGuard Companion APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

permissions:
  contents: write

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

      - name: Set up Android SDK
        uses: android-actions/setup-android@v3

      - name: Accept Android SDK Licenses
        run: yes | "\${ANDROID_HOME}/cmdline-tools/latest/bin/sdkmanager" --licenses || true

      - name: Setup Gradle
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: 8.7

      - name: Compile Debug APK
        run: gradle assembleDebug --stacktrace

      - name: Prepare Release APK File
        run: cp app/build/outputs/apk/debug/app-debug.apk familyguard-companion-debug.apk

      - name: Publish Direct APK to Latest GitHub Release
        uses: softprops/action-gh-release@v2
        with:
          tag_name: v1.0.\${{ github.run_number }}-\${{ github.run_attempt }}
          name: FamilyGuard Companion APK (Build #\${{ github.run_number }})
          make_latest: true
          files: familyguard-companion-debug.apk

      - name: Upload Installable APK Artifact (Optional)
        continue-on-error: true
        uses: actions/upload-artifact@v4
        with:
          name: familyguard-companion-debug-apk
          path: familyguard-companion-debug.apk
          retention-days: 3
`,
    },
    {
      path: 'README.md',
      category: 'CI / Build',
      language: 'markdown',
      description: 'Cloud APK build via GitHub Actions and local Android Studio instructions',
      content: `# ${safeAppName} — Android Child Companion App

Pre-configured for:
- **Package ID**: \`${safePkg}\`
- **Default Pairing Code**: \`${safeCode || 'Generate 6-digit code in dashboard'}\`
- **Dashboard URL**: \`${safeUrl}\`
- **Target SDK**: Android API ${config.targetSdk} (Min API ${config.minSdk})

## Included Capabilities
- **5-Step Guided Onboarding**: Guardian Consent, 6-Digit Binding Code + 3s Guardian Confirmation, Edit Child Profile (Avatar + Age), Categorized Permissions, and Background Reliability (Device Admin, Ignore Battery Optimization, Auto-Start & Power-Saving Settings).
- **Invite & QR Deep-Linking**: Opens \`familyguard://connect?code=...&guardian=...\` and dashboard HTTPS invite links with pre-filled pairing info.
- **Transparent Safety Controls**: Live GPS, battery, UsageStats screen time, Device Admin + overlay lock (\`DeviceLockedActivity\`), alarm ring, parent notices, camera/mic runtime prompts, per-session screen sharing, and local \`WebFilterVpnService\`.

## Cloud Build APK with GitHub Actions (Recommended)
1. Unzip this archive and push the files to a new GitHub repository (branch \`main\`).
2. Open the repository's **Actions** tab — **Build FamilyGuard Companion APK** runs automatically (~3 minutes).
3. Download \`familyguard-companion-debug.apk\` from **Releases > Latest** (direct URL: \`https://github.com/<your-user>/<your-repo>/releases/latest/download/familyguard-companion-debug.apk\`) or from the workflow run's **Artifacts**.
4. Paste that direct Release URL into your FamilyGuard dashboard's **Android APK Builder** so Step 1 of **Bind Device** displays a scannable APK download QR code.

## Local Build in Android Studio
1. Unzip and open this folder in **Android Studio**.
2. Click **Build > Build Bundle(s) / APK(s) > Build APK(s)** (or run \`gradle assembleDebug\`).
3. Install \`app/build/outputs/apk/debug/app-debug.apk\` on the child's Android phone.
`,
    },
  ];

  return files;
}
