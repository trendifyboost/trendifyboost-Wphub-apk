package com.familyguard.companion.data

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
    val lastSyncTimestamp: String = "Not synced yet",
    val blockedDomains: Set<String> = emptySet(),
    val safeSearchEnabled: Boolean = true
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
        val cleanedDomains = policy.blockedDomains
            .map { it.trim().lowercase(Locale.US) }
            .filter { it.isNotBlank() }
            .toSet()
        prefs.edit()
            .putInt("daily_limit_min", policy.dailyLimitMinutes)
            .putString("bedtime_start", policy.bedtimeStart)
            .putString("bedtime_end", policy.bedtimeEnd)
            .putBoolean("bedtime_active", policy.isBedtimeActive)
            .putBoolean("internet_paused", policy.isInternetPaused)
            .putInt("policy_version", policy.policyVersion)
            .putString("last_sync", now)
            .putStringSet("blocked_domains", cleanedDomains)
            .putBoolean("safe_search_enabled", policy.safeSearchEnabled)
            .apply()
    }

    fun loadPolicy(): EnforcedPolicy = EnforcedPolicy(
        dailyLimitMinutes = prefs.getInt("daily_limit_min", 120),
        bedtimeStart = prefs.getString("bedtime_start", "21:00") ?: "21:00",
        bedtimeEnd = prefs.getString("bedtime_end", "06:30") ?: "06:30",
        isBedtimeActive = prefs.getBoolean("bedtime_active", false),
        isInternetPaused = prefs.getBoolean("internet_paused", false),
        policyVersion = prefs.getInt("policy_version", 0),
        lastSyncTimestamp = prefs.getString("last_sync", "Waiting for sync") ?: "Waiting for sync",
        blockedDomains = prefs.getStringSet("blocked_domains", emptySet())?.toSet() ?: emptySet(),
        safeSearchEnabled = prefs.getBoolean("safe_search_enabled", true)
    )

    @Synchronized
    fun markCommandExecuted(commandId: String): Boolean {
        if (commandId.isBlank()) return false
        val raw = prefs.getString("executed_cmd_ids", "") ?: ""
        val ids = raw.split(",").filter { it.isNotBlank() }.toMutableList()
        if (ids.contains(commandId)) return false
        ids.add(0, commandId)
        val trimmed = ids.take(120).joinToString(",")
        prefs.edit().putString("executed_cmd_ids", trimmed).apply()
        return true
    }

    @Synchronized
    fun wasCommandExecuted(commandId: String): Boolean {
        if (commandId.isBlank()) return false
        val raw = prefs.getString("executed_cmd_ids", "") ?: ""
        return raw.split(",").contains(commandId)
    }
}
