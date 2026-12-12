package com.familyguard.companion.filter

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
