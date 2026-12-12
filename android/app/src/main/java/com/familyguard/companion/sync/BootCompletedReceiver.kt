package com.familyguard.companion.sync

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class BootCompletedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED ||
            intent.action == Intent.ACTION_MY_PACKAGE_REPLACED
        ) {
            PolicySyncWorker.schedulePeriodicSync(context)
            PolicySyncWorker.triggerImmediateSync(context)
            AlwaysOnCompanionService.startIfPaired(context)
        }
    }
}
