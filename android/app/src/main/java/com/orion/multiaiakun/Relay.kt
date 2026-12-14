package com.orion.multiaiakun

import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import kotlin.concurrent.thread

/**
 * Loopback HTTP proxy relay chaining to an authenticated SOCKS5 upstream.
 *
 * Android's WebView proxy override (like Chromium's) cannot do SOCKS5
 * username/password auth, and most VPN SOCKS5 endpoints require it. So
 * for those presets the app runs this relay on 127.0.0.1 and points the
 * WebView proxy at it; the relay speaks SOCKS5 WITH credentials to the
 * upstream. Same design as the Windows relay in main.js. Pure java.net
 * (no Android APIs) so it can be unit-tested on the JVM.
 */
class Socks5Relay(
    private val upstreamHost: String,
    private val upstreamPort: Int,
    private val username: String,
    private val password: String
) {
    @Volatile private var server: ServerSocket? = null
    @Volatile private var running = false

    /** Starts listening on a free loopback port; returns the port. */
    fun start(): Int {
        val srv = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
        server = srv
        running = true
        thread(isDaemon = true, name = "socks5-relay-accept") {
            while (running) {
                try {
                    val client = srv.accept()
                    thread(isDaemon = true, name = "socks5-relay-client") { handle(client) }
                } catch (e: IOException) {
                    if (running) Thread.sleep(50)
                }
            }
        }
        return srv.localPort
    }

    fun stop() {
        running = false
        try { server?.close() } catch (e: Exception) { /* already closed */ }
        server = null
    }

    private fun handle(client: Socket) {
        try {
            client.soTimeout = 30000
            val input = BufferedInputStream(client.getInputStream())
            val head = readHead(input) ?: run { client.close(); return }
            val firstLine = head.substringBefore("\r\n")
            val parts = firstLine.split(" ")
            if (parts.size < 2) { client.close(); return }
            val method = parts[0]
            val target = parts[1]
            val upstream: Socket
            if (method == "CONNECT") {
                val (host, port) = splitHostPort(target, 443)
                upstream = socks5Connect(host, port)
                client.getOutputStream().write(
                    "HTTP/1.1 200 Connection Established\r\n\r\n".toByteArray(Charsets.US_ASCII)
                )
                client.getOutputStream().flush()
            } else {
                // Absolute-URI form: GET http://host:port/path HTTP/1.1
                val uri = java.net.URI(target)
                val host = uri.host ?: run { client.close(); return }
                val port = if (uri.port > 0) uri.port else if (uri.scheme == "https") 443 else 80
                upstream = socks5Connect(host, port)
                val lines = head.split("\r\n").toMutableList()
                val path = (uri.rawPath?.ifEmpty { "/" } ?: "/") +
                    (if (uri.rawQuery != null) "?" + uri.rawQuery else "")
                lines[0] = "$method $path ${parts.getOrElse(2) { "HTTP/1.1" }}"
                val kept = lines.filterIndexed { i, l -> i == 0 || !l.lowercase().startsWith("proxy-") }
                upstream.getOutputStream().write((kept.joinToString("\r\n") + "\r\n\r\n").toByteArray(Charsets.ISO_8859_1))
                upstream.getOutputStream().flush()
            }
            client.soTimeout = 0
            upstream.soTimeout = 0
            pipeBoth(input, client.getOutputStream(), upstream)
        } catch (e: Exception) {
            try {
                client.getOutputStream().write("HTTP/1.1 502 Bad Gateway\r\n\r\n".toByteArray(Charsets.US_ASCII))
            } catch (ignored: Exception) { /* client already gone */ }
            try { client.close() } catch (ignored: Exception) { /* gone */ }
        }
    }

    /** SOCKS5 CONNECT to target via the authenticated upstream. */
    private fun socks5Connect(targetHost: String, targetPort: Int): Socket {
        val socket = Socket(upstreamHost, upstreamPort)
        socket.soTimeout = 15000
        val out = socket.getOutputStream()
        val inp = socket.getInputStream()
        // Greeting: offer no-auth + username/password.
        out.write(byteArrayOf(0x05, 0x02, 0x00, 0x02))
        out.flush()
        val greeting = readExactly(inp, 2)
        when (greeting[1].toInt() and 0xFF) {
            0x02 -> {
                val user = username.toByteArray(Charsets.UTF_8)
                val pass = password.toByteArray(Charsets.UTF_8)
                out.write(byteArrayOf(0x01, user.size.toByte()))
                out.write(user)
                out.write(byteArrayOf(pass.size.toByte()))
                out.write(pass)
                out.flush()
                val auth = readExactly(inp, 2)
                if (auth[1].toInt() != 0) {
                    socket.close()
                    throw IOException("proxy auth failed")
                }
            }
            0x00 -> { /* upstream accepted no-auth */ }
            else -> {
                socket.close()
                throw IOException("proxy rejected auth method")
            }
        }
        // CONNECT request; domain address type so DNS resolves upstream.
        val req = ByteArrayOutputStream()
        req.write(byteArrayOf(0x05, 0x01, 0x00))
        val ipv4 = parseIpv4(targetHost)
        if (ipv4 != null) {
            req.write(0x01)
            req.write(ipv4)
        } else {
            val hostBytes = targetHost.toByteArray(Charsets.UTF_8)
            req.write(0x03)
            req.write(hostBytes.size)
            req.write(hostBytes)
        }
        req.write((targetPort shr 8) and 0xFF)
        req.write(targetPort and 0xFF)
        out.write(req.toByteArray())
        out.flush()
        val head = readExactly(inp, 4)
        val rep = head[1].toInt() and 0xFF
        val atyp = head[3].toInt() and 0xFF
        val addrLen = when (atyp) {
            0x01 -> 4
            0x03 -> readExactly(inp, 1)[0].toInt() and 0xFF
            0x04 -> 16
            else -> throw IOException("bad proxy reply")
        }
        readExactly(inp, addrLen + 2)
        if (rep != 0) {
            socket.close()
            throw IOException("proxy connect refused ($rep)")
        }
        socket.soTimeout = 0
        return socket
    }

    private fun readHead(input: InputStream): String? {
        val buf = ByteArrayOutputStream()
        var matched = 0
        val end = byteArrayOf('\r'.code.toByte(), '\n'.code.toByte(), '\r'.code.toByte(), '\n'.code.toByte())
        while (buf.size() < 65536) {
            val b = input.read()
            if (b == -1) return null
            buf.write(b)
            matched = if (b.toByte() == end[matched]) matched + 1 else if (b == '\r'.code) 1 else 0
            if (matched == 4) {
                val bytes = buf.toByteArray()
                return String(bytes, 0, bytes.size - 4, Charsets.ISO_8859_1)
            }
        }
        return null
    }

    private fun readExactly(input: InputStream, n: Int): ByteArray {
        val buf = ByteArray(n)
        var off = 0
        while (off < n) {
            val r = input.read(buf, off, n - off)
            if (r == -1) throw IOException("proxy closed connection")
            off += r
        }
        return buf
    }

    private fun pipeBoth(clientIn: InputStream, clientOut: OutputStream, upstream: Socket) {
        val upIn = upstream.getInputStream()
        val upOut = upstream.getOutputStream()
        val t = thread(isDaemon = true, name = "socks5-relay-pipe") {
            try {
                val buf = ByteArray(16384)
                while (true) {
                    val r = upIn.read(buf)
                    if (r == -1) break
                    clientOut.write(buf, 0, r)
                    clientOut.flush()
                }
            } catch (e: Exception) { /* closed */ }
            try { upstream.close() } catch (e: Exception) { /* gone */ }
        }
        try {
            val buf = ByteArray(16384)
            while (true) {
                val r = clientIn.read(buf)
                if (r == -1) break
                upOut.write(buf, 0, r)
                upOut.flush()
            }
        } catch (e: Exception) { /* closed */ }
        try { upstream.close() } catch (e: Exception) { /* gone */ }
        t.join(2000)
    }

    companion object {
        fun splitHostPort(target: String, defaultPort: Int): Pair<String, Int> {
            if (target.startsWith("[")) {
                val end = target.indexOf(']')
                if (end > 0) {
                    val host = target.substring(1, end)
                    val port = if (end + 1 < target.length && target[end + 1] == ':')
                        target.substring(end + 2).toIntOrNull() ?: defaultPort else defaultPort
                    return host to port
                }
            }
            val idx = target.lastIndexOf(':')
            if (idx > 0) {
                val port = target.substring(idx + 1).toIntOrNull()
                if (port != null) return target.substring(0, idx) to port
            }
            return target to defaultPort
        }

        fun parseIpv4(host: String): ByteArray? {
            val parts = host.split(".")
            if (parts.size != 4) return null
            val out = ByteArray(4)
            for (i in 0..3) {
                val v = parts[i].toIntOrNull() ?: return null
                if (v < 0 || v > 255) return null
                out[i] = v.toByte()
            }
            return out
        }
    }
}
