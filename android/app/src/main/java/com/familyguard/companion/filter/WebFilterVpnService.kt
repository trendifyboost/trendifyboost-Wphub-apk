package com.familyguard.companion.filter

import android.content.Intent
import android.net.VpnService
import android.os.ParcelFileDescriptor
import com.familyguard.companion.data.DomainVisitTracker
import com.familyguard.companion.data.PolicyRepository
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean

class WebFilterVpnService : VpnService() {
    private var vpnInterface: ParcelFileDescriptor? = null
    private val running = AtomicBoolean(false)
    private var dnsThread: Thread? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (vpnInterface == null) {
            vpnInterface = Builder()
                .setSession("FamilyGuard Web Filter")
                .addAddress("10.120.0.2", 32)
                .addRoute("10.120.0.53", 32)
                .addDnsServer("10.120.0.53")
                .also { builder ->
                    runCatching { builder.addDisallowedApplication(packageName) }
                }
                .establish()
        }

        if (vpnInterface != null && running.compareAndSet(false, true)) {
            isRunning = true
            dnsThread = Thread(::runDnsLoop, "fg-dns-filter").apply {
                isDaemon = true
                start()
            }
        }
        return START_STICKY
    }

    private fun runDnsLoop() {
        val pfd = vpnInterface ?: return
        val input = FileInputStream(pfd.fileDescriptor)
        val output = FileOutputStream(pfd.fileDescriptor)
        val repo = PolicyRepository(applicationContext)
        val packetBuf = ByteArray(32767)
        val upstreamDns = runCatching { InetAddress.getByName("1.1.1.3") }.getOrNull() ?: return

        while (running.get()) {
            val len = runCatching { input.read(packetBuf) }.getOrElse { -1 }
            if (len <= 0) {
                if (len < 0) break
                continue
            }
            if (len < 28) continue

            val version = (packetBuf[0].toInt() ushr 4) and 0x0F
            val ihl = (packetBuf[0].toInt() and 0x0F) * 4
            val protocol = packetBuf[9].toInt() and 0xFF
            if (version != 4 || protocol != 17 || ihl < 20 || len < ihl + 8) continue

            val udpOffset = ihl
            val dstPort = ((packetBuf[udpOffset + 2].toInt() and 0xFF) shl 8) or
                (packetBuf[udpOffset + 3].toInt() and 0xFF)
            if (dstPort != 53) continue

            val dnsOffset = udpOffset + 8
            val dnsLen = len - dnsOffset
            if (dnsLen < 12) continue

            val domain = parseDnsQuestionName(packetBuf, dnsOffset, len)
            val policy = repo.loadPolicy()
            val shouldBlock = policy.isInternetPaused || (domain != null && isDomainBlocked(domain, policy.blockedDomains))

            if (domain != null) {
                DomainVisitTracker.recordVisit(domain, shouldBlock)
            }

            val dnsResponse = if (shouldBlock) {
                buildNxDomainResponse(packetBuf, dnsOffset, dnsLen)
            } else {
                forwardDnsUpstream(packetBuf, dnsOffset, dnsLen, upstreamDns)
            } ?: continue

            val ipReply = wrapUdpIpv4Reply(
                requestPacket = packetBuf,
                ihl = ihl,
                udpOffset = udpOffset,
                dnsPayload = dnsResponse
            )
            synchronized(output) {
                runCatching { output.write(ipReply) }
            }
        }
    }

    private fun parseDnsQuestionName(buf: ByteArray, dnsOffset: Int, totalLen: Int): String? {
        var idx = dnsOffset + 12
        val sb = StringBuilder()
        while (idx < totalLen) {
            val labelLen = buf[idx].toInt() and 0xFF
            idx++
            if (labelLen == 0) break
            if ((labelLen and 0xC0) != 0 || idx + labelLen > totalLen) return null
            if (sb.isNotEmpty()) sb.append('.')
            sb.append(String(buf, idx, labelLen, Charsets.US_ASCII))
            idx += labelLen
        }
        val name = sb.toString().lowercase(Locale.US)
        return name.ifBlank { null }
    }

    private fun isDomainBlocked(domain: String, blockedSet: Set<String>): Boolean {
        for (rule in blockedSet) {
            val clean = rule.trim().lowercase(Locale.US)
            if (clean.isEmpty()) continue
            if (domain == clean || domain.endsWith(".$clean")) return true
        }
        return false
    }

    private fun buildNxDomainResponse(reqBuf: ByteArray, dnsOffset: Int, dnsLen: Int): ByteArray {
        val resp = reqBuf.copyOfRange(dnsOffset, dnsOffset + dnsLen)
        if (resp.size >= 4) {
            // QR=1, keep RD bit; RA=1, RCODE=3 (NXDOMAIN)
            resp[2] = ((resp[2].toInt() and 0x01) or 0x81).toByte()
            resp[3] = 0x83.toByte()
            // Zero ANCOUNT, NSCOUNT, ARCOUNT
            for (i in 6 until minOf(12, resp.size)) {
                resp[i] = 0
            }
        }
        return resp
    }

    private fun forwardDnsUpstream(
        reqBuf: ByteArray,
        dnsOffset: Int,
        dnsLen: Int,
        upstream: InetAddress
    ): ByteArray? {
        return runCatching {
            DatagramSocket().use { socket ->
                protect(socket)
                socket.soTimeout = 2500
                val query = reqBuf.copyOfRange(dnsOffset, dnsOffset + dnsLen)
                socket.send(DatagramPacket(query, query.size, upstream, 53))
                val respBuf = ByteArray(4096)
                val replyPacket = DatagramPacket(respBuf, respBuf.size)
                socket.receive(replyPacket)
                respBuf.copyOfRange(0, replyPacket.length)
            }
        }.getOrNull()
    }

    private fun wrapUdpIpv4Reply(
        requestPacket: ByteArray,
        ihl: Int,
        udpOffset: Int,
        dnsPayload: ByteArray
    ): ByteArray {
        val udpLen = 8 + dnsPayload.size
        val totalLen = 20 + udpLen
        val reply = ByteArray(totalLen)

        // IPv4 Header (20 bytes)
        reply[0] = 0x45.toByte()
        reply[1] = 0x00
        reply[2] = ((totalLen ushr 8) and 0xFF).toByte()
        reply[3] = (totalLen and 0xFF).toByte()
        reply[4] = 0x00
        reply[5] = 0x01
        reply[6] = 0x40
        reply[7] = 0x00
        reply[8] = 64 // TTL
        reply[9] = 17 // UDP
        // Swap src (12..15) and dst (16..19) IPs
        System.arraycopy(requestPacket, 16, reply, 12, 4)
        System.arraycopy(requestPacket, 12, reply, 16, 4)

        val ipChecksum = ipv4Checksum(reply, 0, 20)
        reply[10] = ((ipChecksum ushr 8) and 0xFF).toByte()
        reply[11] = (ipChecksum and 0xFF).toByte()

        // Swap UDP ports
        reply[20] = requestPacket[udpOffset + 2]
        reply[21] = requestPacket[udpOffset + 3]
        reply[22] = requestPacket[udpOffset]
        reply[23] = requestPacket[udpOffset + 1]
        reply[24] = ((udpLen ushr 8) and 0xFF).toByte()
        reply[25] = (udpLen and 0xFF).toByte()
        // UDP checksum optional for IPv4 (0)
        reply[26] = 0
        reply[27] = 0

        System.arraycopy(dnsPayload, 0, reply, 28, dnsPayload.size)
        return reply
    }

    private fun ipv4Checksum(buf: ByteArray, offset: Int, len: Int): Int {
        var sum = 0
        var i = offset
        while (i < offset + len) {
            if (i == offset + 10) {
                i += 2
                continue
            }
            val word = ((buf[i].toInt() and 0xFF) shl 8) or (buf[i + 1].toInt() and 0xFF)
            sum += word
            i += 2
        }
        while ((sum ushr 16) != 0) {
            sum = (sum and 0xFFFF) + (sum ushr 16)
        }
        return sum.inv() and 0xFFFF
    }

    override fun onDestroy() {
        running.set(false)
        isRunning = false
        runCatching { vpnInterface?.close() }
        vpnInterface = null
        dnsThread?.interrupt()
        dnsThread = null
        super.onDestroy()
    }

    companion object {
        @Volatile
        var isRunning: Boolean = false
            private set
    }
}
