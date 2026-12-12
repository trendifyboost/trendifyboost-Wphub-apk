package com.familyguard.companion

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
import com.familyguard.companion.admin.FamilyGuardDeviceAdminReceiver
import com.familyguard.companion.data.ChildProfilePrefs
import com.familyguard.companion.data.PolicyRepository
import com.familyguard.companion.filter.WebFilterVpnService
import com.familyguard.companion.mirror.ScreenMirrorService
import com.familyguard.companion.sync.AlwaysOnCompanionService
import com.familyguard.companion.sync.PolicySyncWorker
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
    val guardianEmail: String? = null
)

class MainActivity : ComponentActivity() {
    private var deepLinkState by mutableStateOf(DeepLinkPayload())
    private var screenMirrorPromptTick by mutableIntStateOf(0)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        deepLinkState = parseDeepLink(intent)
        if (isScreenMirrorPrompt(intent)) {
            screenMirrorPromptTick += 1
        }
        PolicySyncWorker.schedulePeriodicSync(applicationContext)
        AlwaysOnCompanionService.startIfPaired(applicationContext)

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
                    FamilyGuardApp(
                        deepLink = deepLinkState,
                        screenMirrorPromptTick = screenMirrorPromptTick
                    )
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        deepLinkState = parseDeepLink(intent)
        if (isScreenMirrorPrompt(intent)) {
            screenMirrorPromptTick += 1
        }
    }

    private fun isScreenMirrorPrompt(intent: Intent?): Boolean {
        if (intent == null) return false
        return intent.action == ACTION_REQUEST_SCREEN_MIRROR ||
            intent.getBooleanExtra(EXTRA_PROMPT_SCREEN_MIRROR, false)
    }

    private fun parseDeepLink(intent: Intent?): DeepLinkPayload {
        val data = intent?.data ?: return DeepLinkPayload()
        val rawCode = data.getQueryParameter("connect")
            ?: data.getQueryParameter("code")
            ?: ""
        val cleanCode = rawCode.filter { it.isDigit() }.take(6).ifBlank { null }
        val guardian = data.getQueryParameter("guardian")?.trim()?.ifBlank { null }
        return DeepLinkPayload(pairingCode = cleanCode, guardianEmail = guardian)
    }

    companion object {
        const val ACTION_REQUEST_SCREEN_MIRROR = "com.familyguard.companion.action.REQUEST_SCREEN_MIRROR"
        const val EXTRA_PROMPT_SCREEN_MIRROR = "prompt_screen_mirror"
    }
}

@Composable
private fun FamilyGuardApp(
    deepLink: DeepLinkPayload,
    screenMirrorPromptTick: Int = 0
) {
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
                    .url("$base/api/device/pair/validate")
                    .header("Accept", "application/json")
                    .post(body.toRequestBody("application/json".toMediaType()))
                    .build()
                httpClient.newCall(req).execute().use { res ->
                    val raw = res.body?.string().orEmpty()
                    val finalUrl = res.request.url.toString()
                    if (isHtmlResponse(raw, finalUrl)) {
                        error("This URL requires a browser login (AI Studio preview proxy). Publish your FamilyGuard app first and enter the public published URL.")
                    }
                    if (!res.isSuccessful) {
                        val msg = runCatching {
                            JSONObject(raw).optJSONObject("error")?.optString("message")
                        }.getOrNull()
                        error(msg?.takeIf { it.isNotBlank() } ?: "Invalid or expired binding code (HTTP ${res.code}).")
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
        if (granted && repo.isPaired()) {
            ScreenMirrorService.start(context, result.resultCode, result.data!!)
        }
        permRefreshTick += 1
    }

    LaunchedEffect(screenMirrorPromptTick, isPaired) {
        if (screenMirrorPromptTick > 0 && isPaired && !ScreenMirrorService.isMirroring) {
            val mpm = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as? MediaProjectionManager
            if (mpm != null) {
                screenCaptureLauncher.launch(mpm.createScreenCaptureIntent())
            }
        }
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
                        put("osVersion", "Android ${Build.VERSION.RELEASE}")
                        put("appVersion", BuildConfig.VERSION_NAME)
                    }
                    val req = Request.Builder()
                        .url("$base/api/device/pair")
                        .header("Accept", "application/json")
                        .post(payload.toString().toRequestBody("application/json".toMediaType()))
                        .build()
                    httpClient.newCall(req).execute().use { res ->
                        val raw = res.body?.string().orEmpty()
                        val finalUrl = res.request.url.toString()
                        if (isHtmlResponse(raw, finalUrl)) {
                            error("Server returned an HTML login page instead of JSON. Publish your FamilyGuard app and use the public published URL (not an ais-dev or ais-pre preview link).")
                        }
                        if (!res.isSuccessful) {
                            val errMsg = runCatching {
                                JSONObject(raw).optJSONObject("error")?.optString("message")
                            }.getOrNull()
                            error(errMsg?.takeIf { it.isNotBlank() } ?: "Pairing failed (HTTP ${res.code})")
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
                AlwaysOnCompanionService.startIfPaired(context)
                currentStep = OnboardingStep.COMPLETED
            }.onFailure { err ->
                enrollError = err.message ?: "Unable to connect to FamilyGuard server."
            }
        }
    }

    if (isPaired) {
        ConnectedCompanionScreen(
            repo = repo,
            httpClient = httpClient,
            onRequestRuntimePermissions = { perms ->
                runtimePermLauncher.launch(perms)
            },
            onRequestScreenShare = {
                val mpm = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as? MediaProjectionManager
                if (mpm != null) {
                    screenCaptureLauncher.launch(mpm.createScreenCaptureIntent())
                }
            },
            onPrepareVpn = {
                val prepare = VpnService.prepare(context)
                if (prepare != null) vpnLauncher.launch(prepare)
                else context.startService(Intent(context, WebFilterVpnService::class.java))
            },
            onUnpairedReset = {
                ScreenMirrorService.stop(context)
                AlwaysOnCompanionService.stop(context)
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
                    text = "FamilyGuard Companion",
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
                                    text = "Matched child profile: $validatedChildName",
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
                                text = "Date of birth ($age years old)",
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
                    val camGranted = remember(permRefreshTick) {
                        ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
                    }
                    val micGranted = remember(permRefreshTick) {
                        ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
                    }
                    val locGranted = remember(permRefreshTick) {
                        ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                    }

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
                                text = "Grant Device Permissions",
                                fontSize = 20.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                            Text(
                                text = "To ensure FamilyGuard works properly, grant the categories below. Standard Android dialogs confirm each access.",
                                fontSize = 12.sp,
                                color = Slate400
                            )

                            PermissionToggleCard(
                                title = "Usage Limits & Remote Lock",
                                subtitle = "Usage Access (${if (usageGranted) "Allowed" else "Tap below"}) & Display Over Other Apps (${if (overlayGranted) "Allowed" else "Tap below"})",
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
                                                Uri.parse("package:${context.packageName}")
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
                                    Text("Accessibility", fontSize = 11.sp)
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
                                subtitle = "Camera: ${if (camGranted) "Allowed" else "Prompt"} · Mic: ${if (micGranted) "Allowed" else "Prompt"} (shows OS indicator)",
                                checked = allowCamera && allowMicrophone,
                                onCheckedChange = {
                                    allowCamera = it
                                    allowMicrophone = it
                                }
                            )

                            PermissionToggleCard(
                                title = "Location & Parent Notices",
                                subtitle = "GPS: ${if (locGranted) "Allowed" else "Prompt"} · High-priority parent alerts",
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
                                    Text("Prompt Selected Permissions", fontSize = 11.sp)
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
                                    Text("Web Firewall (VPN)", fontSize = 11.sp)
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
                    text = "The guardian ($displayGuardian) will be able to manage how this device is used, view safety telemetry, and send remote lock or alarm commands.",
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
                    Text(if (confirmCountdown > 0) "OK (${confirmCountdown}s)" else "OK")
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
            text = "$childName's device is bound to ${guardianEmail.ifBlank { "your FamilyGuard parent account" }}.",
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
    onRequestRuntimePermissions: (Array<String>) -> Unit,
    onRequestScreenShare: () -> Unit,
    onPrepareVpn: () -> Unit,
    onUnpairedReset: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val profile = remember { repo.loadProfile() }
    var policy by remember { mutableStateOf(repo.loadPolicy()) }
    var statusBanner by remember { mutableStateOf("Connected & protecting transparently") }
    var showFixSheet by remember { mutableStateOf(false) }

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
        val socketLive = AlwaysOnCompanionService.isSocketConnected
        val mirrorLive = ScreenMirrorService.isMirroring
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(Emerald500.copy(alpha = 0.16f))
                .padding(horizontal = 16.dp, vertical = 10.dp)
        ) {
            Text(
                text = buildString {
                    append(if (socketLive) "24/7 Live Channel Connected" else "FamilyGuard Active (Syncing)")
                    if (mirrorLive) append(" · Screen Mirroring ON")
                    append(" · Managed by ${profile.guardianEmail.ifBlank { "Parent" }}")
                },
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
                            text = "${profile.deviceLabel} · Battery $batteryPct%",
                            fontSize = 12.sp,
                            color = Slate400
                        )
                    }
                    Text(
                        text = if (socketLive) "24/7 Live" else "Bound",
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
                    Text("Daily Screen Limit: ${policy.dailyLimitMinutes} minutes", color = Slate300, fontSize = 13.sp)
                    Text("Bedtime Schedule: ${policy.bedtimeStart} – ${policy.bedtimeEnd}", color = Slate300, fontSize = 13.sp)
                    Text("Internet Paused: ${if (policy.isInternetPaused) "Yes" else "No"}", color = Slate300, fontSize = 13.sp)
                    Text("24/7 WebSocket Tunnel: ${if (socketLive) "Connected" else "Reconnecting..."}", color = Slate300, fontSize = 13.sp)
                    Text(
                        text = "Last Sync: ${policy.lastSyncTimestamp}",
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
                                    put("message", "${profile.childName.ifBlank { "Child" }} triggered Emergency SOS!")
                                    if (loc != null) {
                                        put("location", JSONObject().apply {
                                            put("lat", loc.latitude)
                                            put("lng", loc.longitude)
                                            put("accuracyMeters", loc.accuracy.toInt())
                                        })
                                    }
                                }
                                val req = Request.Builder()
                                    .url("$base/api/device/sos")
                                    .header("Authorization", "Bearer $token")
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

            OutlinedButton(
                onClick = {
                    if (ScreenMirrorService.isMirroring) {
                        ScreenMirrorService.stop(context)
                        statusBanner = "Live screen mirroring stopped"
                    } else {
                        onRequestScreenShare()
                    }
                },
                modifier = Modifier.fillMaxWidth().height(44.dp),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text(
                    if (ScreenMirrorService.isMirroring) "Stop Live Screen Mirroring"
                    else "Start Live Screen Mirroring (Parent View)",
                    fontSize = 12.sp
                )
            }

            OutlinedButton(
                onClick = onPrepareVpn,
                modifier = Modifier.fillMaxWidth().height(44.dp),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text("Enable Local Web Firewall (VpnService)", fontSize = 12.sp)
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
                    Text("Fix Permission Issues", fontSize = 17.sp, fontWeight = FontWeight.Bold, color = Color.White)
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
                        label = "Background Auto-Start",
                        granted = false,
                        buttonText = "Settings"
                    ) {
                        openAutoStartSettings(context) { context.startActivity(it) }
                    }
                    FixRow(
                        label = "GPS Location",
                        granted = hasPerm(Manifest.permission.ACCESS_FINE_LOCATION)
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
                        granted = hasPerm(Manifest.permission.CAMERA)
                    ) {
                        onRequestRuntimePermissions(arrayOf(Manifest.permission.CAMERA))
                    }
                    FixRow(
                        label = "Microphone",
                        granted = hasPerm(Manifest.permission.RECORD_AUDIO)
                    ) {
                        onRequestRuntimePermissions(arrayOf(Manifest.permission.RECORD_AUDIO))
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        FixRow(
                            label = "Notifications",
                            granted = hasPerm(Manifest.permission.POST_NOTIFICATIONS)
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
                        granted = Settings.canDrawOverlays(context)
                    ) {
                        context.startActivity(
                            Intent(
                                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                Uri.parse("package:${context.packageName}")
                            )
                        )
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

private fun isHtmlResponse(raw: String, finalUrl: String): Boolean {
    val trimmed = raw.trimStart()
    return trimmed.startsWith("<!doctype", ignoreCase = true) ||
        trimmed.startsWith("<html", ignoreCase = true) ||
        finalUrl.contains("__cookie_check", ignoreCase = true)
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
        Uri.parse("package:${context.packageName}")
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
            Uri.parse("package:${context.packageName}")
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
