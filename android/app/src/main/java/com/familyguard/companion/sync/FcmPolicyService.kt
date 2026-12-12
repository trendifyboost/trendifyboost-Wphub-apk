package com.familyguard.companion.sync

import android.content.Intent
import android.util.Log
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.familyguard.companion.DeviceLockedActivity
import com.familyguard.companion.data.PolicyRepository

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

        AlwaysOnCompanionService.startIfPaired(applicationContext)
        PolicySyncWorker.triggerImmediateSync(applicationContext)
    }
}
