package com.familyguard.companion.admin

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent

class FamilyGuardDeviceAdminReceiver : DeviceAdminReceiver() {
    override fun onDisableRequested(context: Context, intent: Intent): CharSequence {
        return "Deactivating FamilyGuard Device Admin will pause remote screen lock protection."
    }
}
