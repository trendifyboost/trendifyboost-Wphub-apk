package com.familyguard.companion.sync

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
