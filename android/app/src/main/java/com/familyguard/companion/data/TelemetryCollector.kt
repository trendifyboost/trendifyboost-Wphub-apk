package com.familyguard.companion.data

import android.Manifest
import android.app.ActivityManager
import android.app.AppOpsManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.admin.DevicePolicyManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.media.RingtoneManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.TrafficStats
import android.net.wifi.WifiManager
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import android.telephony.TelephonyManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.familyguard.companion.DeviceLockedActivity
import com.familyguard.companion.MainActivity
import com.familyguard.companion.admin.FamilyGuardDeviceAdminReceiver
import com.familyguard.companion.filter.WebFilterVpnService
import com.familyguard.companion.mirror.ScreenMirrorService
import org.json.JSONArray
import org.json.JSONObject
import java.net.Inet4Address
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

object TelemetryCollector {

    private fun toIso(epochMs: Long): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("UTC")
        return sdf.format(Date(epochMs))
    }

    fun hasUsageAccess(context: Context): Boolean {
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            appOps.unsafeCheckOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.packageName
            )
        } else {
            @Suppress("DEPRECATION")
            appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.packageName
            )
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    fun isDeviceAdminActive(context: Context): Boolean {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager ?: return false
        return dpm.isAdminActive(ComponentName(context, FamilyGuardDeviceAdminReceiver::class.java))
    }

    fun isIgnoringBatteryOptimizations(context: Context): Boolean {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return true
        return pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    fun queryLastKnownLocation(context: Context): Location? {
        val hasFine = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val hasCoarse = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasFine && !hasCoarse) return null

        val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
        @Suppress("MissingPermission")
        val gps = if (hasFine && lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
            runCatching { lm.getLastKnownLocation(LocationManager.GPS_PROVIDER) }.getOrNull()
        } else null
        @Suppress("MissingPermission")
        val net = if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
            runCatching { lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER) }.getOrNull()
        } else null

        return when {
            gps != null && net != null -> if (gps.time >= net.time) gps else net
            else -> gps ?: net
        }
    }

    private fun resolveAppName(pm: PackageManager, packageName: String): String {
        return runCatching {
            val info = pm.getApplicationInfo(packageName, 0)
            pm.getApplicationLabel(info).toString().ifBlank { packageName }
        }.getOrDefault(packageName)
    }

    private fun collectUsageAndForeground(context: Context): Triple<Int, JSONArray, Pair<String?, String?>> {
        val perAppArr = JSONArray()
        if (!hasUsageAccess(context)) {
            return Triple(0, perAppArr, context.packageName to "FamilyGuard Companion")
        }

        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            ?: return Triple(0, perAppArr, null to null)
        val pm = context.packageManager

        val now = System.currentTimeMillis()
        val startOfDay = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis

        val stats = runCatching {
            usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, startOfDay, now)
        }.getOrNull().orEmpty()

        var totalMs = 0L
        val aggregated = LinkedHashMap<String, Pair<Long, Long>>() // pkg -> (totalMs, lastTimeUsed)
        for (item in stats) {
            if (item.totalTimeInForeground <= 0L) continue
            totalMs += item.totalTimeInForeground
            val prev = aggregated[item.packageName]
            val combinedMs = (prev?.first ?: 0L) + item.totalTimeInForeground
            val maxLastUsed = maxOf(prev?.second ?: 0L, item.lastTimeUsed)
            aggregated[item.packageName] = combinedMs to maxLastUsed
        }

        val topApps = aggregated.entries
            .sortedByDescending { it.value.first }
            .take(25)

        for ((pkg, pair) in topApps) {
            val minutes = (pair.first / 60_000L).toInt().coerceAtLeast(1)
            val appName = resolveAppName(pm, pkg)
            perAppArr.put(
                JSONObject().apply {
                    put("packageName", pkg)
                    put("appName", appName)
                    put("minutes", minutes)
                    if (pair.second > 0L) {
                        put("lastUsedAt", toIso(pair.second))
                    }
                }
            )
        }

        // Determine active foreground package from recent UsageEvents (15 min lookback)
        var fgPkg: String? = null
        var fgTime = 0L
        runCatching {
            val events = usm.queryEvents(now - 15 * 60_000L, now)
            val event = UsageEvents.Event()
            while (events.hasNextEvent()) {
                events.getNextEvent(event)
                val isForegroundEvent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    event.eventType == UsageEvents.Event.ACTIVITY_RESUMED
                } else {
                    @Suppress("DEPRECATION")
                    event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND
                }
                if (isForegroundEvent && event.timeStamp >= fgTime && !event.packageName.isNullOrBlank()) {
                    fgTime = event.timeStamp
                    fgPkg = event.packageName
                }
            }
        }
        if (fgPkg == null) {
            fgPkg = aggregated.entries.maxByOrNull { it.value.second }?.key
        }
        val fgName = fgPkg?.let { resolveAppName(pm, it) }

        return Triple((totalMs / 60_000L).toInt(), perAppArr, fgPkg to fgName)
    }

    @Suppress("DEPRECATION")
    private fun collectNetworkTelemetry(context: Context): JSONObject {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        val activeNetwork = cm?.activeNetwork
        val caps = if (activeNetwork != null) cm.getNetworkCapabilities(activeNetwork) else null
        val linkProps = if (activeNetwork != null) cm.getLinkProperties(activeNetwork) else null

        val vpnActive = (caps?.hasTransport(NetworkCapabilities.TRANSPORT_VPN) == true) ||
            WebFilterVpnService.isRunning

        val connectionType = when {
            caps == null -> "offline"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
            vpnActive -> "vpn"
            else -> "unknown"
        }

        var carrierOrSsid: String? = null
        var signalDbm: Int? = null
        var effectiveType: String? = null

        if (connectionType == "wifi") {
            val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            val wifiInfo = runCatching { wm?.connectionInfo }.getOrNull()
            if (wifiInfo != null) {
                val ssid = wifiInfo.ssid?.trim('"')
                if (!ssid.isNullOrBlank() && ssid != "<unknown ssid>") {
                    carrierOrSsid = ssid
                }
                if (wifiInfo.rssi in -127..-1) {
                    signalDbm = wifiInfo.rssi
                }
                effectiveType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && wifiInfo.wifiStandard >= 6) {
                    "Wi-Fi 6"
                } else {
                    "Wi-Fi"
                }
            }
        } else if (connectionType == "cellular") {
            val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
            carrierOrSsid = runCatching { tm?.networkOperatorName?.takeIf { it.isNotBlank() } }.getOrNull()
            effectiveType = "Cellular"
        }

        val downlinkMbps = caps?.linkDownstreamBandwidthKbps?.let { kbps ->
            if (kbps > 0) Math.round((kbps / 1000.0) * 10.0) / 10.0 else null
        }

        val localIp = linkProps?.linkAddresses
            ?.firstOrNull { it.address is Inet4Address && !it.address.isLoopbackAddress }
            ?.address?.hostAddress

        val dnsServer = linkProps?.dnsServers
            ?.firstOrNull { it is Inet4Address }
            ?.hostAddress

        val rxBytes = TrafficStats.getTotalRxBytes().let { if (it >= 0) it else null }
        val txBytes = TrafficStats.getTotalTxBytes().let { if (it >= 0) it else null }

        return JSONObject().apply {
            put("connectionType", connectionType)
            if (effectiveType != null) put("effectiveType", effectiveType)
            if (carrierOrSsid != null) put("carrierOrSsid", carrierOrSsid)
            if (downlinkMbps != null) put("downlinkMbps", downlinkMbps)
            if (signalDbm != null) put("signalStrengthDbm", signalDbm)
            if (localIp != null) put("localIp", localIp)
            if (dnsServer != null) put("dnsServer", dnsServer)
            put("vpnActive", vpnActive)
            if (rxBytes != null) put("rxBytesToday", rxBytes)
            if (txBytes != null) put("txBytesToday", txBytes)
            put("transportActive", caps != null)
        }
    }

    private fun collectPermissionStates(context: Context): JSONObject {
        val locGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val notifGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
        val camGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.CAMERA
        ) == PackageManager.PERMISSION_GRANTED
        val micGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED

        return JSONObject().apply {
            put("location", if (locGranted) "granted" else "denied")
            put("usageAccess", if (hasUsageAccess(context)) "granted" else "denied")
            put("overlayLock", if (Settings.canDrawOverlays(context)) "granted" else "denied")
            put("accessibility", "pending")
            put("vpnFilter", if (WebFilterVpnService.isRunning) "granted" else "pending")
            put("notifications", if (notifGranted) "granted" else "denied")
            put("deviceAdmin", if (isDeviceAdminActive(context)) "granted" else "denied")
            put("batteryOptimization", if (isIgnoringBatteryOptimizations(context)) "granted" else "denied")
            put("camera", if (camGranted) "granted" else "denied")
            put("microphone", if (micGranted) "granted" else "denied")
            put("screenShare", if (ScreenMirrorService.isMirroring) "granted" else "on_demand")
        }
    }

    fun buildHeartbeatJson(context: Context, appliedVersion: Int): JSONObject {
        val batteryManager = context.getSystemService(Context.BATTERY_SERVICE) as? BatteryManager
        val batteryPct = batteryManager?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: 100
        val lastLoc = queryLastKnownLocation(context)
        val (screenTimeMin, perAppArr, fgPair) = collectUsageAndForeground(context)
        val visitedArr = DomainVisitTracker.snapshotTopDomains()
        val networkObj = collectNetworkTelemetry(context)
        val permStates = collectPermissionStates(context)

        return JSONObject().apply {
            put("batteryLevel", batteryPct.coerceIn(0, 100))
            put("isCharging", batteryManager?.isCharging ?: false)
            put("screenTimeMinutes", screenTimeMin)
            put("policyVersionApplied", appliedVersion)
            if (!fgPair.first.isNullOrBlank()) put("foregroundPackage", fgPair.first)
            if (!fgPair.second.isNullOrBlank()) put("foregroundAppName", fgPair.second)
            if (perAppArr.length() > 0) put("perAppUsage", perAppArr)
            if (visitedArr.length() > 0) put("visitedDomains", visitedArr)
            put("networkInfo", networkObj)
            put("permissionStates", permStates)
            if (lastLoc != null) {
                put("location", JSONObject().apply {
                    put("lat", lastLoc.latitude)
                    put("lng", lastLoc.longitude)
                    put("accuracyMeters", lastLoc.accuracy.toInt().coerceAtLeast(1))
                    put("address", String.format(Locale.US, "%.4f, %.4f", lastLoc.latitude, lastLoc.longitude))
                })
            }
        }
    }

    fun isServiceRunning(context: Context, serviceClass: Class<*>): Boolean {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return false
        @Suppress("DEPRECATION")
        return am.getRunningServices(Int.MAX_VALUE).any { it.service.className == serviceClass.name }
    }
}

object RemoteActionExecutor {

    fun execute(
        context: Context,
        action: String,
        payload: JSONObject,
        repo: PolicyRepository
    ): Pair<String, String> {
        val current = repo.loadPolicy()
        return when (action) {
            "lock_screen" -> {
                repo.savePolicy(current.copy(isBedtimeActive = true))
                val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
                val admin = ComponentName(context, FamilyGuardDeviceAdminReceiver::class.java)
                if (dpm != null && dpm.isAdminActive(admin)) {
                    runCatching { dpm.lockNow() }
                }
                val intent = Intent(context, DeviceLockedActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    putExtra("REASON", "REMOTE_LOCK")
                }
                runCatching { context.startActivity(intent) }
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
                runCatching { RingtoneManager.getRingtone(context, uri)?.play() }
                val sec = payload.optInt("durationSeconds", 15)
                "executed" to "Alarm triggered (${sec}s)"
            }

            "send_message" -> {
                val msg = payload.optString("message", "Message from Parent")
                showParentNotice(context, "FamilyGuard Parent Notice", msg, false)
                "executed" to "Parent notice displayed"
            }

            "grant_bonus_time" -> {
                val bonus = payload.optInt("bonusMinutes", 15)
                repo.savePolicy(current.copy(dailyLimitMinutes = current.dailyLimitMinutes + bonus))
                "executed" to "Added +${bonus}m to daily limit"
            }

            "ping_location" -> {
                val loc = TelemetryCollector.queryLastKnownLocation(context)
                if (loc != null) "executed" to "GPS reported (±${loc.accuracy.toInt()}m)"
                else "executed" to "Ping received (location permission missing)"
            }

            "request_screen_mirror" -> {
                val intent = Intent(context, MainActivity::class.java).apply {
                    this.action = MainActivity.ACTION_REQUEST_SCREEN_MIRROR
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    putExtra(MainActivity.EXTRA_PROMPT_SCREEN_MIRROR, true)
                }
                val launched = runCatching { context.startActivity(intent) }.isSuccess
                showParentNotice(
                    context,
                    "Screen Mirroring Requested",
                    "Tap to approve live screen sharing with your parent dashboard.",
                    true,
                    intent
                )
                if (launched) {
                    "executed" to "Screen mirroring consent prompt opened on child device"
                } else {
                    "delivered" to "Screen mirroring notification posted — awaiting child approval"
                }
            }

            "stop_screen_mirror" -> {
                ScreenMirrorService.stop(context)
                "executed" to "Screen mirroring stopped"
            }

            "force_sync" -> "executed" to "Policy synchronized"

            else -> "failed" to "Unsupported action: $action"
        }
    }

    fun showParentNotice(
        context: Context,
        title: String,
        message: String,
        urgentAction: Boolean,
        tapIntent: Intent? = null
    ) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val channelId = "familyguard_parent_notices"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm.createNotificationChannel(
                NotificationChannel(channelId, "Parent Notices", NotificationManager.IMPORTANCE_HIGH)
            )
        }
        val builder = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title)
            .setContentText(message)
            .setStyle(NotificationCompat.BigTextStyle().bigText(message))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)

        if (tapIntent != null) {
            val pi = PendingIntent.getActivity(
                context,
                9102,
                tapIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            builder.setContentIntent(pi)
            if (urgentAction) {
                builder.setFullScreenIntent(pi, true)
            }
        }
        nm.notify((System.currentTimeMillis() % 100_000).toInt(), builder.build())
    }
}
