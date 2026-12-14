package com.orion.multiaiakun

import android.content.Context
import android.content.SharedPreferences
import androidx.webkit.ProxyConfig
import androidx.webkit.ProxyController
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors

/**
 * Global proxy (one for all accounts), Android edition of the Windows
 * feature in main.js. A preset is either a SOCKS5/HTTP/HTTPS endpoint
 * or a WireGuard config (full .conf text, e.g. Proton VPN Free) run by
 * the bundled wireproxy engine (libwireproxy.so in jniLibs, executed
 * from nativeLibraryDir; userspace WireGuard exposing a local SOCKS5,
 * no VpnService, no system-wide tunnel).
 *
 * The active preset is applied app-wide via ProxyController, so every
 * account WebView exits through the same route. Presets are LOCAL
 * ONLY: stored in SharedPreferences, never included in sync export,
 * so proxy passwords and WireGuard private keys cannot leak into a
 * shared sync file.
 */
data class ProxyPreset(
    val id: String,
    var name: String,
    var type: String, // socks5 | http | https | wireguard
    var host: String = "",
    var port: Int = 0,
    var username: String = "",
    var password: String = "",
    var config: String = "",
    var endpoint: String = ""
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id); put("name", name); put("type", type)
        put("host", host); put("port", port)
        put("username", username); put("password", password)
        put("config", config); put("endpoint", endpoint)
    }

    companion object {
        fun fromJson(o: JSONObject): ProxyPreset? {
            val type = o.optString("type", "socks5")
            val preset = ProxyPreset(
                id = o.optString("id").ifBlank { return null },
                name = o.optString("name").ifBlank { "Proxy" },
                type = type,
                host = o.optString("host"),
                port = o.optInt("port", 0),
                username = o.optString("username"),
                password = o.optString("password"),
                config = o.optString("config"),
                endpoint = o.optString("endpoint")
            )
            return if (preset.isValid()) preset else null
        }
    }

    fun isValid(): Boolean = when (type) {
        "wireguard" -> wireguardConfigOk(config)
        "socks5", "http", "https" -> host.isNotBlank() && port in 1..65535
        else -> false
    }

    fun subLabel(): String =
        if (type == "wireguard") "WireGuard · $endpoint" else "$type://$host:$port"
}

/** Light structural check; wireproxy itself is the strict validator. */
fun wireguardConfigOk(config: String): Boolean =
    Regex("""\[Interface]""", RegexOption.IGNORE_CASE).containsMatchIn(config) &&
        Regex("""PrivateKey\s*=""", RegexOption.IGNORE_CASE).containsMatchIn(config) &&
        Regex("""\[Peer]""", RegexOption.IGNORE_CASE).containsMatchIn(config) &&
        Regex("""PublicKey\s*=""", RegexOption.IGNORE_CASE).containsMatchIn(config) &&
        Regex("""Endpoint\s*=""", RegexOption.IGNORE_CASE).containsMatchIn(config)

fun wireguardEndpoint(config: String): String =
    Regex("""Endpoint\s*=\s*(\S+)""", RegexOption.IGNORE_CASE).find(config)?.groupValues?.get(1) ?: ""

/**
 * One running wireproxy child process. start() writes the config plus
 * a [Socks5] section to a private file and waits for the SOCKS5 port;
 * early exit throws with the engine's own stderr tail.
 */
class WireproxyEngine(private val binaryPath: String, private val filesDir: File) {
    private var process: Process? = null
    private var configFile: File? = null
    var port: Int = 0
        private set

    val isRunning: Boolean get() = process?.isAlive == true

    fun start(configText: String, tag: String): Int {
        stop()
        val bin = File(binaryPath)
        if (!bin.exists()) throw IllegalStateException("WireGuard engine binary missing: $binaryPath")
        val freePort = ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { it.localPort }
        val file = File(filesDir, "wireproxy-$tag.conf")
        file.writeText(configText.trim() + "\n\n[Socks5]\nBindAddress = 127.0.0.1:$freePort\n")
        try {
            file.setReadable(false, false); file.setReadable(true, true)
            file.setWritable(false, false); file.setWritable(true, true)
        } catch (e: Exception) { /* best effort; filesDir is already private */ }
        val proc = ProcessBuilder(bin.absolutePath, "-c", file.absolutePath)
            .redirectErrorStream(true)
            .start()
        process = proc
        configFile = file
        port = freePort
        val output = StringBuilder()
        Thread {
            try {
                proc.inputStream.bufferedReader().forEachLine { line ->
                    synchronized(output) {
                        output.append(line).append('\n')
                        if (output.length > 4000) output.delete(0, output.length - 4000)
                    }
                }
            } catch (e: Exception) { /* process ended */ }
        }.apply { isDaemon = true; start() }

        val deadline = System.currentTimeMillis() + 8000
        while (System.currentTimeMillis() < deadline) {
            if (!proc.isAlive) {
                val detail = synchronized(output) {
                    output.toString().trim().lines().lastOrNull { it.isNotBlank() }
                } ?: "exit code ${proc.exitValue()}"
                stop()
                throw IllegalStateException(detail)
            }
            try {
                Socket().use { it.connect(InetSocketAddress("127.0.0.1", freePort), 300) }
                return freePort
            } catch (e: Exception) {
                Thread.sleep(200)
            }
        }
        stop()
        throw IllegalStateException("WireGuard engine did not start in time")
    }

    fun stop() {
        try { process?.destroy() } catch (e: Exception) { /* already gone */ }
        process = null
        try { configFile?.delete() } catch (e: Exception) { /* already gone */ }
        configFile = null
        port = 0
    }
}

/**
 * Owns presets + the live route (engine / relay / direct). All apply
 * operations block (engine start waits for its port) — call them off
 * the UI thread. On failure the previous route is restored and the
 * exception propagates so the UI can show it; the app never claims a
 * tunnel that is not actually up.
 */
class ProxyManager(private val context: Context) {
    var presets: MutableList<ProxyPreset> = mutableListOf()
        private set
    var activeId: String? = null
        private set

    private var engine: WireproxyEngine? = null
    private var engineKey: String? = null
    private var relay: Socks5Relay? = null
    private var relayKey: String? = null
    private val executor = Executors.newSingleThreadExecutor()

    fun activePreset(): ProxyPreset? = presets.firstOrNull { it.id == activeId }

    fun load(prefs: SharedPreferences) {
        presets.clear()
        try {
            val arr = JSONArray(prefs.getString("proxy_presets_json", "[]") ?: "[]")
            for (i in 0 until arr.length()) {
                ProxyPreset.fromJson(arr.getJSONObject(i))?.let { presets.add(it) }
            }
        } catch (e: Exception) { /* corrupted store: start empty, never crash */ }
        val stored = prefs.getString("proxy_active_id", null)
        activeId = if (presets.any { it.id == stored }) stored else null
    }

    fun save(prefs: SharedPreferences) {
        val arr = JSONArray()
        presets.forEach { arr.put(it.toJson()) }
        prefs.edit()
            .putString("proxy_presets_json", arr.toString())
            .putString("proxy_active_id", activeId)
            .apply()
    }

    private fun engineBinaryPath(): String =
        File(context.applicationInfo.nativeLibraryDir, "libwireproxy.so").absolutePath

    private fun stopRoute() {
        engine?.stop(); engine = null; engineKey = null
        relay?.stop(); relay = null; relayKey = null
    }

    fun shutdown() {
        stopRoute()
        clearProxyOverride()
    }

    private fun setProxyOverride(rule: String) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE)) {
            throw IllegalStateException("WebView proxy override not supported; update Android System WebView")
        }
        val config = ProxyConfig.Builder().addProxyRule(rule).build()
        ProxyController.getInstance().setProxyOverride(config, executor) { }
    }

    private fun clearProxyOverride() {
        try {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE)) {
                ProxyController.getInstance().clearProxyOverride(executor) { }
            }
        } catch (e: Exception) { /* WebView too old; nothing was set */ }
    }

    /**
     * Apply the active preset (or direct when null). Throws on engine
     * failure after restoring the direct route.
     */
    fun applyActive() {
        val preset = activePreset()
        if (preset == null) {
            stopRoute()
            clearProxyOverride()
            return
        }
        try {
            when {
                preset.type == "wireguard" -> {
                    relay?.stop(); relay = null; relayKey = null
                    val key = preset.id + "|" + sha256(preset.config)
                    if (engine?.isRunning != true || engineKey != key) {
                        engine?.stop()
                        val eng = WireproxyEngine(engineBinaryPath(), context.filesDir)
                        eng.start(preset.config, "active")
                        engine = eng
                        engineKey = key
                    }
                    setProxyOverride("socks5://127.0.0.1:${engine!!.port}")
                }
                preset.type == "socks5" && preset.username.isNotBlank() -> {
                    engine?.stop(); engine = null; engineKey = null
                    val key = listOf(preset.id, preset.host, preset.port.toString(), preset.username, preset.password)
                        .joinToString("|")
                    if (relay == null || relayKey != key) {
                        relay?.stop()
                        val r = Socks5Relay(preset.host, preset.port, preset.username, preset.password)
                        val port = r.start()
                        relay = r
                        relayKey = key
                        setProxyOverride("http://127.0.0.1:$port")
                    }
                }
                else -> {
                    stopRoute()
                    setProxyOverride("${preset.type}://${preset.host}:${preset.port}")
                }
            }
        } catch (e: Exception) {
            stopRoute()
            clearProxyOverride()
            throw e
        }
    }

    /**
     * Activate a preset (null = direct). On failure reverts to the
     * previous preset and rethrows. Caller persists via save().
     */
    fun setActive(id: String?) {
        val previous = activeId
        activeId = if (presets.any { it.id == id }) id else null
        try {
            applyActive()
        } catch (e: Exception) {
            activeId = previous
            try { applyActive() } catch (ignored: Exception) {
                activeId = null
                stopRoute()
                clearProxyOverride()
            }
            throw e
        }
    }

    /**
     * Test a preset WITHOUT activating it: temporary engine/relay +
     * IP-echo request, returns the exit IP. Blocking; call off UI thread.
     */
    fun testPreset(preset: ProxyPreset): String {
        var tempEngine: WireproxyEngine? = null
        var tempRelay: Socks5Relay? = null
        try {
            val proxy: Proxy = when {
                preset.type == "wireguard" -> {
                    val eng = WireproxyEngine(engineBinaryPath(), context.filesDir)
                    val port = eng.start(preset.config, "test-${System.currentTimeMillis()}")
                    tempEngine = eng
                    Proxy(Proxy.Type.SOCKS, InetSocketAddress("127.0.0.1", port))
                }
                preset.type == "socks5" && preset.username.isNotBlank() -> {
                    val r = Socks5Relay(preset.host, preset.port, preset.username, preset.password)
                    val port = r.start()
                    tempRelay = r
                    Proxy(Proxy.Type.HTTP, InetSocketAddress("127.0.0.1", port))
                }
                preset.type == "socks5" ->
                    Proxy(Proxy.Type.SOCKS, InetSocketAddress(preset.host, preset.port))
                else ->
                    Proxy(Proxy.Type.HTTP, InetSocketAddress(preset.host, preset.port))
            }
            val conn = URL("https://api.ipify.org?format=json").openConnection(proxy) as HttpURLConnection
            conn.connectTimeout = 15000
            conn.readTimeout = 15000
            conn.useCaches = false
            val body = conn.inputStream.bufferedReader().readText()
            val ip = try { JSONObject(body).optString("ip") } catch (e: Exception) { "" }
            return ip.ifBlank { body.trim().take(64) }
        } finally {
            tempEngine?.stop()
            tempRelay?.stop()
        }
    }

    /**
     * Instant connect via Cloudflare WARP: anonymous device registration
     * (the same flow the open-source wgcf tool uses), no account, no
     * download. Generates a keypair locally, registers the public key,
     * saves the resulting WireGuard preset, and activates it. Exit
     * country is Cloudflare's nearest point of presence, not chosen.
     * Blocking; call off the UI thread. Returns the preset.
     */
    fun warpConnect(prefs: SharedPreferences): ProxyPreset {
        val privateKey = X25519.generatePrivateKey()
        val publicKey = X25519.publicKey(privateKey)
        val b64 = { bytes: ByteArray ->
            android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP)
        }
        val tos = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US)
            .apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }
            .format(java.util.Date())
        val body = JSONObject().apply {
            put("fcm_token", ""); put("install_id", ""); put("key", b64(publicKey))
            put("locale", "en_US"); put("model", android.os.Build.MODEL ?: "Android")
            put("tos", tos); put("serial_number", ""); put("os_version", "16.0.0")
            put("key_type", "curve25519"); put("tunnel_type", "wireguard")
        }.toString()
        val conn = URL("https://api.cloudflareclient.com/v0a5641/reg")
            .openConnection() as HttpURLConnection
        conn.requestMethod = "POST"
        conn.connectTimeout = 20000
        conn.readTimeout = 20000
        conn.doOutput = true
        conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8")
        conn.setRequestProperty("User-Agent", "1.1.1.1/6.38.9-5641 (Android 16.0.0)")
        conn.setRequestProperty("CF-Client-Version", "a-6.38.9-5641")
        conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
        val code = conn.responseCode
        val responseText = (if (code == 200) conn.inputStream else conn.errorStream)
            ?.bufferedReader()?.readText() ?: ""
        if (code != 200) throw IllegalStateException("Cloudflare registration failed (HTTP $code)")
        val reg = JSONObject(responseText)
        val config = reg.optJSONObject("config")
            ?: throw IllegalStateException("Cloudflare response had no tunnel config")
        val peer = config.optJSONArray("peers")?.optJSONObject(0)
            ?: throw IllegalStateException("Cloudflare response had no tunnel config")
        val addresses = config.optJSONObject("interface")?.optJSONObject("addresses")
            ?: throw IllegalStateException("Cloudflare response had no tunnel config")
        val v4 = addresses.optString("v4")
        val v6 = addresses.optString("v6")
        if (v4.isBlank()) throw IllegalStateException("Cloudflare response had no tunnel config")
        val endpoint = peer.optJSONObject("endpoint")?.optString("host")
            ?.ifBlank { "engage.cloudflareclient.com:2408" } ?: "engage.cloudflareclient.com:2408"
        val configText = buildString {
            append("[Interface]\n")
            append("PrivateKey = ").append(b64(privateKey)).append('\n')
            append("Address = ").append(v4).append("/32")
            if (v6.isNotBlank()) append(", ").append(v6).append("/128")
            append("\nDNS = 1.1.1.1, 1.0.0.1\nMTU = 1280\n\n[Peer]\n")
            append("PublicKey = ").append(peer.optString("public_key")).append('\n')
            append("AllowedIPs = 0.0.0.0/0, ::/0\n")
            append("Endpoint = ").append(endpoint).append('\n')
            append("PersistentKeepalive = 25\n")
        }
        // Replace any previous WARP preset instead of piling up registrations.
        val existing = presets.firstOrNull {
            it.type == "wireguard" && it.endpoint.contains("cloudflareclient.com")
        }
        val preset = ProxyPreset(
            id = existing?.id ?: (System.currentTimeMillis().toString(36) +
                (0..5).map { "abcdefghijklmnopqrstuvwxyz0123456789".random() }.joinToString("")),
            name = "Cloudflare WARP", type = "wireguard",
            config = configText, endpoint = endpoint
        )
        val idx = presets.indexOfFirst { it.id == preset.id }
        if (idx >= 0) presets[idx] = preset else presets.add(preset)
        save(prefs)
        setActive(preset.id)
        save(prefs)
        return preset
    }

    private fun sha256(text: String): String =
        MessageDigest.getInstance("SHA-256").digest(text.toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it) }
}
