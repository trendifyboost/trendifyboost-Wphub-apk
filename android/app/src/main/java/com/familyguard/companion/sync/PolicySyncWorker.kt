package com.familyguard.companion.sync

import android.Manifest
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
import android.os.BatteryManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.work.*
import com.familyguard.companion.BuildConfig
import com.familyguard.companion.DeviceLockedActivity
import com.familyguard.companion.admin.FamilyGuardDeviceAdminReceiver
import com.familyguard.companion.data.PolicyRepository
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
                .url("$baseUrl/api/device/policy")
                .header("Authorization", "Bearer $token")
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
            .url("$baseUrl/api/device/heartbeat")
            .header("Authorization", "Bearer $token")
            .post(payload.toString().toRequestBody("application/json".toMediaType()))
            .build()

        client.newCall(hbReq).execute().use { }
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
                "executed" to "Alarm triggered (${sec}s)"
            }
            "send_message" -> {
                val msg = payload.optString("message", "Message from Parent")
                showParentNotice(msg)
                "executed" to "Parent notice displayed"
            }
            "grant_bonus_time" -> {
                val bonus = payload.optInt("bonusMinutes", 15)
                repo.savePolicy(current.copy(dailyLimitMinutes = current.dailyLimitMinutes + bonus))
                "executed" to "Added +${bonus}m to daily limit"
            }
            "ping_location" -> {
                val loc = queryLastKnownLocation()
                if (loc != null) "executed" to "GPS reported (±${loc.accuracy.toInt()}m)"
                else "executed" to "Ping received (location permission missing)"
            }
            "force_sync" -> "executed" to "Policy synchronized"
            else -> "failed" to "Unsupported action: $action"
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
            .url("$baseUrl/api/device/commands/$commandId/ack")
            .header("Authorization", "Bearer $token")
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
