package com.familyguard.companion.sync

import android.content.Context
import androidx.work.*
import com.familyguard.companion.BuildConfig
import com.familyguard.companion.data.PolicyRepository
import com.familyguard.companion.data.RemoteActionExecutor
import com.familyguard.companion.data.TelemetryCollector
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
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

        // Ensure 24/7 AlwaysOnCompanionService is running if paired
        AlwaysOnCompanionService.startIfPaired(applicationContext)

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
                    val filterObj = policyObj.optJSONObject("webFilters")

                    val blockedSet = mutableSetOf<String>()
                    val blockedArr = filterObj?.optJSONArray("customBlockedUrls")
                    if (blockedArr != null) {
                        for (i in 0 until blockedArr.length()) {
                            val domain = blockedArr.optString(i).trim().lowercase()
                            if (domain.isNotBlank()) blockedSet.add(domain)
                        }
                    }

                    repo.savePolicy(
                        current.copy(
                            dailyLimitMinutes = policyObj.optInt("dailyAllowanceMinutes", current.dailyLimitMinutes),
                            isBedtimeActive = policyObj.optBoolean("bedtimeActive", current.isBedtimeActive),
                            isInternetPaused = policyObj.optBoolean("internetPaused", current.isInternetPaused),
                            bedtimeStart = scheduleObj?.optString("bedtimeStart", current.bedtimeStart) ?: current.bedtimeStart,
                            bedtimeEnd = scheduleObj?.optString("bedtimeEnd", current.bedtimeEnd) ?: current.bedtimeEnd,
                            policyVersion = appliedVersion,
                            blockedDomains = if (blockedArr != null) blockedSet else current.blockedDomains,
                            safeSearchEnabled = filterObj?.optBoolean("safeSearch", current.safeSearchEnabled)
                                ?: current.safeSearchEnabled
                        )
                    )
                }
            }

            // 2. Pull and execute any queued remote control commands
            pollAndExecuteCommands(baseUrl, token, repo)

            // 3. Push full GPS, app usage, visited domains, network, and battery heartbeat
            sendHeartbeat(baseUrl, token, appliedVersion)
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    private fun sendHeartbeat(baseUrl: String, token: String, appliedVersion: Int) {
        val payload = TelemetryCollector.buildHeartbeatJson(applicationContext, appliedVersion)
        val hbReq = Request.Builder()
            .url("$baseUrl/api/device/heartbeat")
            .header("Authorization", "Bearer $token")
            .post(payload.toString().toRequestBody("application/json".toMediaType()))
            .build()

        client.newCall(hbReq).execute().use { }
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
