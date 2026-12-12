package com.familyguard.companion.sync

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.familyguard.companion.BuildConfig
import com.familyguard.companion.DeviceLockedActivity
import com.familyguard.companion.MainActivity
import com.familyguard.companion.data.PolicyRepository
import com.familyguard.companion.data.RemoteActionExecutor
import com.familyguard.companion.data.TelemetryCollector
import kotlinx.coroutines.*
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

class AlwaysOnCompanionService : Service() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .pingInterval(20, TimeUnit.SECONDS)
        .build()

    @Volatile
    private var webSocket: WebSocket? = null
    private val destroyed = AtomicBoolean(false)
    private var backoffMs = 2_000L

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        startPersistentForeground()
        startLoops()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startPersistentForeground()
        val repo = PolicyRepository(applicationContext)
        if (!repo.isPaired()) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (webSocket == null) {
            connectSocket()
        }
        return START_STICKY
    }

    private fun startPersistentForeground() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        if (nm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_ID,
                    "FamilyGuard 24/7 Protection",
                    NotificationManager.IMPORTANCE_LOW
                )
            )
        }
        val openPi = PendingIntent.getActivity(
            this,
            9001,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification: Notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_lock)
            .setContentTitle("FamilyGuard Active 24/7")
            .setContentText("Connected to parent dashboard · Live protection & sync")
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(openPi)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val hasLoc = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.ACCESS_FINE_LOCATION
            ) == PackageManager.PERMISSION_GRANTED || ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.ACCESS_COARSE_LOCATION
            ) == PackageManager.PERMISSION_GRANTED
            val types = if (hasLoc) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC or ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
            } else {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            }
            startForeground(NOTIF_ID, notification, types)
        } else {
            startForeground(NOTIF_ID, notification)
        }
    }

    private fun startLoops() {
        connectSocket()

        // 24/7 Telemetry Heartbeat & Keepalive Loop (every 18s)
        scope.launch {
            while (isActive && !destroyed.get()) {
                val repo = PolicyRepository(applicationContext)
                val token = repo.getDeviceToken()
                val baseUrl = repo.getBaseUrl(BuildConfig.DASHBOARD_BASE_URL)
                if (!token.isNullOrBlank()) {
                    runCatching {
                        syncPolicy(baseUrl, token, repo)
                        pollAndExecuteCommands(baseUrl, token, repo)
                        sendTelemetryHeartbeat(baseUrl, token, repo.loadPolicy().policyVersion)
                        webSocket?.send("{\"type\":\"ping\"}")
                    }
                }
                delay(18_000L)
            }
        }
    }

    @Synchronized
    private fun connectSocket() {
        if (destroyed.get()) return
        val repo = PolicyRepository(applicationContext)
        val token = repo.getDeviceToken() ?: return
        val baseUrl = repo.getBaseUrl(BuildConfig.DASHBOARD_BASE_URL)

        val wsUrl = buildWsUrl(baseUrl, token) ?: return
        webSocket?.cancel()

        val request = Request.Builder().url(wsUrl).build()
        webSocket = client.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                backoffMs = 2_000L
                isSocketConnected = true
                scope.launch {
                    runCatching {
                        syncPolicy(baseUrl, token, repo)
                        pollAndExecuteCommands(baseUrl, token, repo)
                        sendTelemetryHeartbeat(baseUrl, token, repo.loadPolicy().policyVersion)
                    }
                }
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                scope.launch {
                    handleWsMessage(text, baseUrl, token, repo)
                }
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                isSocketConnected = false
                if (this@AlwaysOnCompanionService.webSocket === webSocket) {
                    this@AlwaysOnCompanionService.webSocket = null
                }
                scheduleReconnect()
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                isSocketConnected = false
                if (this@AlwaysOnCompanionService.webSocket === webSocket) {
                    this@AlwaysOnCompanionService.webSocket = null
                }
                scheduleReconnect()
            }
        })
    }

    private fun scheduleReconnect() {
        if (destroyed.get()) return
        val delayMs = backoffMs
        backoffMs = (backoffMs * 2).coerceAtMost(30_000L)
        scope.launch {
            delay(delayMs)
            if (!destroyed.get() && webSocket == null) {
                connectSocket()
            }
        }
    }

    private fun buildWsUrl(baseUrl: String, token: String): String? {
        val parsed = runCatching { Uri.parse(baseUrl) }.getOrNull() ?: return null
        val wsScheme = if (parsed.scheme.equals("https", ignoreCase = true)) "wss" else "ws"
        val host = parsed.encodedAuthority ?: return null
        return "$wsScheme://$host/ws?deviceToken=${Uri.encode(token)}"
    }

    private fun handleWsMessage(
        raw: String,
        baseUrl: String,
        token: String,
        repo: PolicyRepository
    ) {
        val json = runCatching { JSONObject(raw) }.getOrNull() ?: return
        when (json.optString("type")) {
            "command.queued" -> {
                val cmd = json.optJSONObject("command") ?: return
                val id = cmd.optString("id")
                val action = cmd.optString("action")
                val payload = cmd.optJSONObject("payload") ?: JSONObject()
                if (id.isBlank() || action.isBlank()) return
                if (!repo.markCommandExecuted(id)) return

                val (status, message) = RemoteActionExecutor.execute(
                    applicationContext,
                    action,
                    payload,
                    repo
                )
                acknowledgeCommand(baseUrl, token, id, status, message)
                sendTelemetryHeartbeat(baseUrl, token, repo.loadPolicy().policyVersion)
            }

            "policy.updated" -> {
                syncPolicy(baseUrl, token, repo)
                sendTelemetryHeartbeat(baseUrl, token, repo.loadPolicy().policyVersion)
            }

            "device.unpaired" -> {
                repo.clearPairing()
                stopSelf()
            }
        }
    }

    private fun syncPolicy(baseUrl: String, token: String, repo: PolicyRepository) {
        val req = Request.Builder()
            .url("$baseUrl/api/device/policy")
            .header("Authorization", "Bearer $token")
            .get()
            .build()

        client.newCall(req).execute().use { res ->
            if (!res.isSuccessful) return
            val root = JSONObject(res.body?.string().orEmpty())
            val policyObj = root.optJSONObject("policy") ?: root
            val current = repo.loadPolicy()
            val version = root.optInt("policyVersion", policyObj.optInt("version", current.policyVersion))
            val scheduleObj = policyObj.optJSONObject("schedule")
            val filterObj = policyObj.optJSONObject("webFilters")

            val blockedSet = mutableSetOf<String>()
            val blockedArr = filterObj?.optJSONArray("customBlockedUrls")
            if (blockedArr != null) {
                for (i in 0 until blockedArr.length()) {
                    val domain = blockedArr.optString(i).trim().lowercase()
                    if (domain.isNotBlank()) blockedSet.add(domain)
                }
            }

            val updated = current.copy(
                dailyLimitMinutes = policyObj.optInt("dailyAllowanceMinutes", current.dailyLimitMinutes),
                isBedtimeActive = policyObj.optBoolean("bedtimeActive", current.isBedtimeActive),
                isInternetPaused = policyObj.optBoolean("internetPaused", current.isInternetPaused),
                bedtimeStart = scheduleObj?.optString("bedtimeStart", current.bedtimeStart)
                    ?: current.bedtimeStart,
                bedtimeEnd = scheduleObj?.optString("bedtimeEnd", current.bedtimeEnd)
                    ?: current.bedtimeEnd,
                policyVersion = version,
                blockedDomains = if (blockedArr != null) blockedSet else current.blockedDomains,
                safeSearchEnabled = filterObj?.optBoolean("safeSearch", current.safeSearchEnabled)
                    ?: current.safeSearchEnabled
            )
            repo.savePolicy(updated)

            if (updated.isBedtimeActive && !current.isBedtimeActive) {
                val lockIntent = Intent(applicationContext, DeviceLockedActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    putExtra("REASON", "BEDTIME_ACTIVE")
                }
                runCatching { startActivity(lockIntent) }
            }
        }
    }

    private fun pollAndExecuteCommands(baseUrl: String, token: String, repo: PolicyRepository) {
        val cmdReq = Request.Builder()
            .url("$baseUrl/api/device/commands")
            .header("Authorization", "Bearer $token")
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
                if (!repo.markCommandExecuted(id)) continue

                val (status, message) = RemoteActionExecutor.execute(
                    applicationContext,
                    action,
                    payload,
                    repo
                )
                acknowledgeCommand(baseUrl, token, id, status, message)
            }
        }
    }

    private fun acknowledgeCommand(
        baseUrl: String,
        token: String,
        commandId: String,
        status: String,
        resultMessage: String
    ) {
        val body = JSONObject().apply {
            put("status", status)
            put("resultMessage", resultMessage)
        }
        val req = Request.Builder()
            .url("$baseUrl/api/device/commands/$commandId/ack")
            .header("Authorization", "Bearer $token")
            .post(body.toString().toRequestBody("application/json".toMediaType()))
            .build()
        runCatching { client.newCall(req).execute().use { } }
    }

    private fun sendTelemetryHeartbeat(baseUrl: String, token: String, appliedVersion: Int) {
        val payload = TelemetryCollector.buildHeartbeatJson(applicationContext, appliedVersion)
        val req = Request.Builder()
            .url("$baseUrl/api/device/heartbeat")
            .header("Authorization", "Bearer $token")
            .post(payload.toString().toRequestBody("application/json".toMediaType()))
            .build()
        client.newCall(req).execute().use { }
    }

    override fun onDestroy() {
        destroyed.set(true)
        isSocketConnected = false
        webSocket?.cancel()
        webSocket = null
        scope.cancel()
        super.onDestroy()
    }

    companion object {
        private const val CHANNEL_ID = "familyguard_always_on"
        private const val NOTIF_ID = 4101

        @Volatile
        var isSocketConnected: Boolean = false
            private set

        fun startIfPaired(context: Context) {
            val repo = PolicyRepository(context)
            if (!repo.isPaired()) return
            val intent = Intent(context, AlwaysOnCompanionService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                runCatching { context.startForegroundService(intent) }
            } else {
                runCatching { context.startService(intent) }
            }
        }

        fun stop(context: Context) {
            runCatching { context.stopService(Intent(context, AlwaysOnCompanionService::class.java)) }
        }
    }
}
