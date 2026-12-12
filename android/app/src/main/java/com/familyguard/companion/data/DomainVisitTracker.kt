package com.familyguard.companion.data

import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.ConcurrentHashMap

data class DomainVisitEntry(
    val domain: String,
    val count: Int,
    val blocked: Boolean,
    val lastVisitedAt: String,
    val updatedEpochMs: Long
)

object DomainVisitTracker {
    private val visits = ConcurrentHashMap<String, DomainVisitEntry>()

    private fun isoNow(): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("UTC")
        return sdf.format(Date())
    }

    fun recordVisit(rawDomain: String, blocked: Boolean) {
        val domain = rawDomain.trim().trimEnd('.').lowercase(Locale.US)
        if (domain.isBlank() || !domain.contains('.')) return

        // Trim oldest entries if map grows unusually large
        if (visits.size > 250 && !visits.containsKey(domain)) {
            val oldest = visits.entries.minByOrNull { it.value.updatedEpochMs }?.key
            if (oldest != null) visits.remove(oldest)
        }

        val nowIso = isoNow()
        val nowMs = System.currentTimeMillis()
        visits.compute(domain) { _, prev ->
            if (prev == null) {
                DomainVisitEntry(domain, 1, blocked, nowIso, nowMs)
            } else {
                prev.copy(
                    count = (prev.count + 1).coerceAtMost(999_999),
                    blocked = blocked,
                    lastVisitedAt = nowIso,
                    updatedEpochMs = nowMs
                )
            }
        }
    }

    fun snapshotTopDomains(limit: Int = 25): JSONArray {
        val sorted = visits.values
            .sortedWith(compareByDescending<DomainVisitEntry> { it.count }.thenByDescending { it.updatedEpochMs })
            .take(limit)
        val arr = JSONArray()
        for (entry in sorted) {
            arr.put(
                JSONObject().apply {
                    put("domain", entry.domain)
                    put("visits", entry.count)
                    put("blocked", entry.blocked)
                    put("lastVisitedAt", entry.lastVisitedAt)
                }
            )
        }
        return arr
    }
}
