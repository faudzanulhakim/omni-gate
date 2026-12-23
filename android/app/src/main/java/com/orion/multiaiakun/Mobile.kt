package com.orion.multiaiakun

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * Mobile-only logic for Omni Gate Android: Creative Studio multi-agent
 * planning, proxy pools + public proxy finder, and the Windows-compatible
 * encrypted backup envelope.
 *
 * Deliberately free of Android framework AND org.json: JSON handling is a
 * small self-contained parser/serializer below, so this file compiles and
 * runs on a plain JVM (the scrypt implementation is verified that way).
 * Muse only; no other service is referenced anywhere here.
 */

// ---------------- Creative Studio: agents ----------------

data class CreativeAgent(
    var role: String,
    var task: String,
    var criteria: String = "",
    var accountId: String = "",
    var dependsOn: MutableList<Int> = mutableListOf(),
    var status: String = "waiting",
    var result: String = "",
    var error: String = "",
    var synthesis: Boolean = false
)

/** Prompt for the orchestrator account/brain: reply must be ONLY a JSON
 *  array of agents, the last one the synthesis agent. */
fun orchestratorPrompt(goal: String, indonesian: Boolean): String {
    return if (indonesian) {
        "Kamu adalah orkestrator (otak) tim multi-agent. Pecah tujuan berikut menjadi 3-5 agent " +
            "berperan jelas (misalnya Peneliti, Kritikus, Perencana, Penulis), lalu tambahkan satu " +
            "agent terakhir berperan Sintesis yang menggabungkan semua hasil menjadi output final. " +
            "Agent yang independen beri dependsOn kosong agar jalan paralel; agent yang butuh hasil " +
            "agent lain cantumkan indeks agent itu (mulai dari 0) di dependsOn. Agent Sintesis " +
            "bergantung pada semua agent sebelumnya.\n\nTujuan: " + goal +
            "\n\nBalas HANYA JSON array valid dengan bentuk persis ini, tanpa teks lain:\n" +
            "[{\"role\":\"Peneliti\",\"task\":\"...\",\"criteria\":\"...\",\"dependsOn\":[]}," +
            "{\"role\":\"Penulis\",\"task\":\"...\",\"criteria\":\"...\",\"dependsOn\":[0]}," +
            "{\"role\":\"Sintesis\",\"task\":\"...\",\"criteria\":\"...\",\"dependsOn\":[0,1],\"synthesis\":true}]"
    } else {
        "You are the orchestrator (brain) of a multi-agent team. Split the goal below into 3-5 agents " +
            "with clear roles (for example Researcher, Critic, Planner, Writer), then add one final " +
            "Synthesis agent that merges all results into the final output. Independent agents get an " +
            "empty dependsOn so they run in parallel; an agent that needs another result lists that " +
            "agent index (starting at 0) in dependsOn. The Synthesis agent depends on every agent " +
            "before it.\n\nGoal: " + goal +
            "\n\nReply with ONLY a valid JSON array in exactly this shape, no other text:\n" +
            "[{\"role\":\"Researcher\",\"task\":\"...\",\"criteria\":\"...\",\"dependsOn\":[]}," +
            "{\"role\":\"Writer\",\"task\":\"...\",\"criteria\":\"...\",\"dependsOn\":[0]}," +
            "{\"role\":\"Synthesis\",\"task\":\"...\",\"criteria\":\"...\",\"dependsOn\":[0,1],\"synthesis\":true}]"
    }
}

/** Built-in role template used when the orchestrator reply is not
 *  structured: Researcher + Critic in parallel, then Writer, then
 *  Synthesis. Mirrors the Windows fallback plan. */
fun fallbackAgentPlan(goal: String, indonesian: Boolean): List<CreativeAgent> {
    val g = goal.trim()
    return if (indonesian) {
        listOf(
            CreativeAgent(
                role = "Peneliti",
                task = "Riset hal-hal terpenting untuk mencapai tujuan berikut: $g. " +
                    "Kumpulkan fakta, opsi, dan contoh nyata dalam maksimal 8 poin padat.",
                criteria = "Fakta akurat, istilah dijelaskan singkat, ada contoh nyata."
            ),
            CreativeAgent(
                role = "Kritikus",
                task = "Kritisi pendekatan umum untuk tujuan berikut: $g. " +
                    "Cari risiko, kelemahan, dan hal yang sering terlewat, maksimal 8 poin.",
                criteria = "Risiko konkret dengan tanda awal dan mitigasi."
            ),
            CreativeAgent(
                role = "Penulis",
                task = "Berdasarkan hasil Peneliti dan Kritikus, susun draf hasil akhir untuk " +
                    "tujuan berikut: $g. Buat terstruktur dan langsung bisa dipakai.",
                criteria = "Langkah harian jelas, hasil tiap hari terlihat, bahasa pemula.",
                dependsOn = mutableListOf(0, 1)
            ),
            CreativeAgent(
                role = "Sintesis",
                task = "Gabungkan semua hasil agent menjadi satu dokumen final yang rapi dan " +
                    "langsung bisa dipakai untuk mencapai tujuan. Hilangkan duplikasi, selesaikan " +
                    "pertentangan antar agent, dan jangan menyebut proses internal agent.",
                criteria = "Satu dokumen utuh: pembuka singkat, isi terstruktur dengan heading, " +
                    "penutup berisi langkah pertama.",
                dependsOn = mutableListOf(2),
                synthesis = true
            )
        )
    } else {
        listOf(
            CreativeAgent(
                role = "Researcher",
                task = "Research the most important things for reaching this goal: $g. " +
                    "Collect facts, options, and real examples in at most 8 dense points.",
                criteria = "Accurate facts, terms explained briefly, real examples included."
            ),
            CreativeAgent(
                role = "Critic",
                task = "Critique the common approach to this goal: $g. " +
                    "Find risks, weaknesses, and often-missed points, at most 8 points.",
                criteria = "Concrete risks with early signs and mitigations."
            ),
            CreativeAgent(
                role = "Writer",
                task = "Based on the Researcher and Critic results, draft the final result for " +
                    "this goal: $g. Make it structured and ready to use.",
                criteria = "Clear daily steps, visible result each day, beginner language.",
                dependsOn = mutableListOf(0, 1)
            ),
            CreativeAgent(
                role = "Synthesis",
                task = "Merge all agent results into one clean final document that can be used " +
                    "right away to reach the goal. Remove duplication, resolve disagreements " +
                    "between agents, and do not mention the internal agent process.",
                criteria = "One complete document: short opening, structured body with headings, " +
                    "closing with the first step.",
                dependsOn = mutableListOf(2),
                synthesis = true
            )
        )
    }
}

/** Prompt for one agent run. [predecessorResults] is (role, result) pairs
 *  from the agents this one depends on, in dependency order. */
fun agentPrompt(
    goal: String,
    agent: CreativeAgent,
    predecessorResults: List<Pair<String, String>>,
    indonesian: Boolean
): String {
    val sb = StringBuilder()
    if (indonesian) {
        if (agent.synthesis) {
            sb.append("Kamu adalah agent Sintesis dalam tim multi-agent. Gabungkan hasil agent-agent ")
            sb.append("sebelumnya menjadi satu output final untuk tujuan berikut.\n\n")
        } else {
            sb.append("Kamu adalah agent berperan ").append(agent.role)
            sb.append(" dalam tim multi-agent yang bekerja untuk satu tujuan.\n\n")
        }
        sb.append("Tujuan: ").append(goal.trim()).append("\n\n")
        sb.append("Tugasmu: ").append(agent.task.trim()).append("\n")
        if (agent.criteria.isNotBlank()) {
            sb.append("Kriteria hasil yang bagus: ").append(agent.criteria.trim()).append("\n")
        }
        if (predecessorResults.isNotEmpty()) {
            sb.append("\nHasil agent sebelumnya:\n")
            for ((role, result) in predecessorResults) {
                sb.append("\n--- ").append(role).append(" ---\n").append(result.trim()).append("\n")
            }
        }
        sb.append("\nBalas hanya dengan hasil tugasmu, tanpa pembuka dan tanpa menyebut proses internal agent.")
    } else {
        if (agent.synthesis) {
            sb.append("You are the Synthesis agent in a multi-agent team. Merge the previous ")
            sb.append("agents' results into one final output for the goal below.\n\n")
        } else {
            sb.append("You are the ").append(agent.role)
            sb.append(" agent in a multi-agent team working toward one goal.\n\n")
        }
        sb.append("Goal: ").append(goal.trim()).append("\n\n")
        sb.append("Your task: ").append(agent.task.trim()).append("\n")
        if (agent.criteria.isNotBlank()) {
            sb.append("Criteria for a good result: ").append(agent.criteria.trim()).append("\n")
        }
        if (predecessorResults.isNotEmpty()) {
            sb.append("\nPrevious agent results:\n")
            for ((role, result) in predecessorResults) {
                sb.append("\n--- ").append(role).append(" ---\n").append(result.trim()).append("\n")
            }
        }
        sb.append("\nReply only with the result of your task, no preamble and no mention of the internal agent process.")
    }
    return sb.toString()
}

/**
 * Defensive orchestrator-plan parser, mirroring the Windows behaviour:
 * fenced JSON, JSON embedded in prose, a bare array, an {"agents":[...]}
 * object (optionally with a "synthesis" object, appended as the final
 * synthesis agent), dependsOn as indices, numeric strings, or role names.
 * Self-dependencies, out-of-range indices, and dependency cycles are
 * dropped. Returns null when the reply carries no usable plan.
 */
fun parseOrchestratorPlan(text: String): List<CreativeAgent>? {
    if (text.isBlank()) return null
    val capped = if (text.length > 200000) text.substring(0, 200000) else text
    val candidates = mutableListOf<String>()
    val fenced = Regex("```(?:json)?\\s*([\\s\\S]*?)```", RegexOption.IGNORE_CASE)
    for (m in fenced.findAll(capped)) candidates.add(m.groupValues[1])
    candidates.add(capped)
    for (cand in candidates) {
        for (start in cand.indices) {
            val ch = cand[start]
            if (ch != '{' && ch != '[') continue
            val slice = extractBalanced(cand, start) ?: continue
            val parsed = MiniJson.parseOrNull(slice) ?: continue
            val plan = normalizePlan(parsed)
            if (plan != null) return plan
        }
    }
    return null
}

/** Balanced {...} / [...] slice starting at [start], string-aware. */
private fun extractBalanced(text: String, start: Int): String? {
    var depth = 0
    var inStr = false
    var esc = false
    for (i in start until text.length) {
        val ch = text[i]
        if (inStr) {
            if (esc) esc = false
            else if (ch == '\\') esc = true
            else if (ch == '"') inStr = false
            continue
        }
        when (ch) {
            '"' -> inStr = true
            '{', '[' -> depth++
            '}', ']' -> {
                depth--
                if (depth == 0) return text.substring(start, i + 1)
                if (depth < 0) return null
            }
        }
    }
    return null
}

private fun normalizePlan(parsed: Any?): List<CreativeAgent>? {
    var synthesisRaw: Map<*, *>? = null
    val rawAgents: List<*> = when {
        parsed is List<*> -> parsed
        parsed is Map<*, *> -> {
            val agents = parsed["agents"] as? List<*> ?: parsed["plan"] as? List<*>
            synthesisRaw = parsed["synthesis"] as? Map<*, *>
            when {
                agents != null -> agents
                // A single agent object.
                parsed["role"] is String && parsed["task"] is String -> listOf(parsed)
                else -> return null
            }
        }
        else -> return null
    }
    if (rawAgents.isEmpty()) return null

    val agents = mutableListOf<CreativeAgent>()
    val rawDeps = mutableListOf<List<Any?>>()
    for (raw in rawAgents.take(8)) {
        val obj = raw as? Map<*, *> ?: continue
        val role = ((obj["role"] as? String) ?: (obj["name"] as? String) ?: "")
            .trim().take(80)
        val task = ((obj["task"] as? String) ?: (obj["prompt"] as? String)
            ?: (obj["description"] as? String) ?: "").trim()
        if (role.isEmpty() || task.isEmpty()) continue
        val criteria = ((obj["criteria"] as? String) ?: (obj["criterion"] as? String) ?: "")
            .trim().take(500)
        val depsRaw = obj["dependsOn"] ?: obj["dependencies"]
        rawDeps.add(
            when (depsRaw) {
                is List<*> -> depsRaw
                null -> emptyList()
                else -> listOf(depsRaw)
            }
        )
        agents.add(
            CreativeAgent(
                role = role,
                task = task.take(4000),
                criteria = criteria,
                synthesis = obj["synthesis"] == true || isSynthesisRole(role)
            )
        )
    }
    if (agents.isEmpty()) return null

    // Resolve dependsOn: indices, numeric strings, or role names.
    val roleIndex = HashMap<String, Int>()
    agents.forEachIndexed { i, a -> roleIndex.putIfAbsent(a.role.lowercase(), i) }
    agents.forEachIndexed { i, agent ->
        val deps = LinkedHashSet<Int>()
        for (dep in rawDeps[i]) {
            var idx: Int? = when (dep) {
                is Double -> if (dep == Math.floor(dep) && dep >= -1e9 && dep <= 1e9) dep.toInt() else null
                is String -> {
                    val t = dep.trim()
                    when {
                        roleIndex.containsKey(t.lowercase()) -> roleIndex[t.lowercase()]
                        t.matches(Regex("\\d+")) -> t.toIntOrNull()
                        else -> null
                    }
                }
                else -> null
            }
            // A 1-based index past the end (== length) is read as 1-based.
            if (idx != null && idx == agents.size && idx > 0) idx -= 1
            if (idx != null && idx >= 0 && idx < agents.size && idx != i) deps.add(idx)
        }
        agent.dependsOn = deps.toMutableList()
    }

    // A {"synthesis": {...}} object becomes the final synthesis agent,
    // depending on every agent before it.
    if (synthesisRaw != null && agents.none { it.synthesis }) {
        val synthTask = ((synthesisRaw["task"] as? String) ?: "").trim().take(4000)
        val synthRole = ((synthesisRaw["role"] as? String)
            ?: (synthesisRaw["name"] as? String) ?: "Sintesis").trim().take(80)
        agents.add(
            CreativeAgent(
                role = if (synthRole.isEmpty()) "Sintesis" else synthRole,
                task = synthTask.ifEmpty {
                    "Gabungkan semua hasil agent menjadi satu dokumen final yang rapi dan " +
                        "langsung bisa dipakai untuk mencapai tujuan. Hilangkan duplikasi, " +
                        "selesaikan pertentangan antar agent, dan jangan menyebut proses internal agent."
                },
                criteria = ((synthesisRaw["criteria"] as? String) ?: "").trim().take(500),
                dependsOn = agents.indices.toMutableList(),
                synthesis = true
            )
        )
    }

    dropDependencyCycles(agents)
    return agents
}

private fun isSynthesisRole(role: String): Boolean =
    role.trim().lowercase() in setOf("sintesis", "synthesis", "penyintesis", "synthesizer")

/** Keep the plan runnable: agents stuck in a dependency cycle lose the
 *  edges that point at other unplaced agents (Windows behaviour). */
private fun dropDependencyCycles(agents: List<CreativeAgent>) {
    val placed = HashSet<Int>()
    var progress = true
    while (progress && placed.size < agents.size) {
        progress = false
        agents.forEachIndexed { i, agent ->
            if (i !in placed && agent.dependsOn.all { it in placed }) {
                placed.add(i)
                progress = true
            }
        }
    }
    if (placed.size < agents.size) {
        agents.forEachIndexed { i, agent ->
            if (i !in placed) {
                agent.dependsOn = agent.dependsOn.filter { it in placed }.toMutableList()
            }
        }
    }
}

// ---------------- Proxy pools ----------------

/** A named pool of proxy presets; [nodeId] is the active preset id
 *  (null = no node picked yet). JSON shape is this app's own storage
 *  format: {"id":...,"name":...,"presetIds":[...],"nodeId":...|null}. */
data class ProxyPool(
    val id: String,
    var name: String,
    var presetIds: MutableList<String> = mutableListOf(),
    var nodeId: String? = null
) {
    fun toJson(): String {
        val sb = StringBuilder()
        sb.append("{\"id\":").append(jsonQuote(id))
        sb.append(",\"name\":").append(jsonQuote(name))
        sb.append(",\"presetIds\":[")
        presetIds.forEachIndexed { i, presetId ->
            if (i > 0) sb.append(',')
            sb.append(jsonQuote(presetId))
        }
        sb.append("],\"nodeId\":")
        sb.append(if (nodeId == null) "null" else jsonQuote(nodeId!!))
        sb.append('}')
        return sb.toString()
    }

    companion object {
        /** Throws IllegalArgumentException on malformed JSON or a
         *  missing/blank id. Unknown fields are ignored. */
        fun fromJson(json: String): ProxyPool {
            val parsed = MiniJson.parseOrNull(json) as? Map<*, *>
                ?: throw IllegalArgumentException("bad pool json")
            val id = (parsed["id"] as? String)?.takeIf { it.isNotBlank() }
                ?: throw IllegalArgumentException("bad pool id")
            val name = (parsed["name"] as? String) ?: ""
            val presetIds = (parsed["presetIds"] as? List<*>)
                ?.filterIsInstance<String>()?.toMutableList() ?: mutableListOf()
            val nodeId = (parsed["nodeId"] as? String)?.takeIf { it.isNotBlank() }
            return ProxyPool(id = id, name = name, presetIds = presetIds, nodeId = nodeId)
        }
    }
}

// ---------------- Public proxies ----------------

/**
 * Public SOCKS5 helpers, mirroring windows/src/pubproxy.js: built-in seed
 * endpoints handed over by the user, plus the ProxyScrape free-list API.
 * Public proxies are third-party endpoints: they die quickly and the
 * operator can see connection metadata. Nothing here ever activates one
 * by itself; the user picks/tests explicitly in the UI.
 */
object PubProxy {
    /** Built-in seeds as (country, host, port). Never auto-active. */
    val SEEDS: List<Triple<String, String, Int>> = listOf(
        Triple("US", "68.71.247.130", 4145),
        Triple("US", "212.58.131.208", 1080),
        Triple("US", "34.229.190.39", 47993),
        Triple("JP", "43.133.21.24", 3001),
        Triple("SG", "212.58.132.5", 1080)
    )

    /** Country codes offered in the finder (API `country` values). */
    val COUNTRIES: List<String> = listOf(
        "US", "JP", "SG", "DE", "NL", "GB", "FR", "CA", "AU", "KR", "HK", "ID"
    )

    /**
     * Blocking fetch of SOCKS5 candidates for [country] (case-insensitive,
     * must be in [COUNTRIES]) from the ProxyScrape free-list API.
     * Returns deduplicated (host, port) pairs in list order. Strict
     * validation: dotted IPv4 + port 1-65535 only, hostnames refused.
     * Call off the main thread. Throws IllegalArgumentException for an
     * unknown country and IOException on network/HTTP failure.
     */
    fun fetchCandidates(country: String): List<Pair<String, Int>> {
        val cc = country.trim().uppercase()
        require(cc in COUNTRIES) { "unknown country: $country" }
        val url = URL(
            "https://api.proxyscrape.com/v4/free-proxy-list/get" +
                "?request=display_proxies&proxy_format=protocolipport" +
                "&format=text&country=" + cc.lowercase() + "&protocol=socks5"
        )
        val conn = url.openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = 10000
            conn.readTimeout = 15000
            conn.setRequestProperty("User-Agent", "OmniGate/1.2.0")
            conn.setRequestProperty("Accept", "text/plain")
            val code = conn.responseCode
            if (code != HttpURLConnection.HTTP_OK) {
                throw IOException("proxy list HTTP $code")
            }
            val bytes = conn.inputStream.use { input ->
                val buf = ByteArray(2 * 1024 * 1024)
                var total = 0
                while (total < buf.size) {
                    val read = input.read(buf, total, buf.size - total)
                    if (read < 0) break
                    total += read
                }
                buf.copyOf(total)
            }
            return parseProxyList(String(bytes, Charsets.UTF_8))
        } finally {
            conn.disconnect()
        }
    }

    /** Parse the API text list: one `socks5://ip:port` per line. Invalid
     *  lines are skipped, duplicates removed, order preserved. */
    internal fun parseProxyList(text: String): List<Pair<String, Int>> {
        val seen = HashSet<String>()
        val out = mutableListOf<Pair<String, Int>>()
        for (line in text.split(Regex("\\r?\\n"))) {
            val candidate = parseCandidate(line) ?: continue
            if (seen.add(candidate.first + ":" + candidate.second)) out.add(candidate)
        }
        return out
    }

    private val CANDIDATE_RE =
        Regex("^(?:socks5://)?(\\d{1,3}(?:\\.\\d{1,3}){3}):(\\d{1,5})$", RegexOption.IGNORE_CASE)

    private fun parseCandidate(raw: String): Pair<String, Int>? {
        val match = CANDIDATE_RE.matchEntire(raw.trim()) ?: return null
        val host = match.groupValues[1]
        val port = match.groupValues[2].toIntOrNull() ?: return null
        if (!isValidIpv4(host) || port < 1 || port > 65535) return null
        return host to port
    }

    /** Canonical dotted IPv4 only (no leading zeros), like Windows. */
    private fun isValidIpv4(host: String): Boolean {
        val parts = host.split('.')
        if (parts.size != 4) return false
        return parts.all { part ->
            part.isNotEmpty() && part.all { it.isDigit() } &&
                (part.toIntOrNull()?.let { it <= 255 && it.toString() == part } == true)
        }
    }
}

// ---------------- Encrypted backup (.omnigate, Windows-compatible) ----------------

/**
 * Envelope format shared with Windows (windows/src/main.js):
 * {"format":"omni-gate-backup-encrypted","version":1,"kdf":"scrypt",
 *  "salt":b64(16),"iv":b64(12),"tag":b64(16),"data":b64}
 * Key = scrypt(password, salt, 32) with Node defaults N=16384, r=8, p=1;
 * cipher AES-256-GCM. A backup written here opens on Windows and back.
 */
fun encryptBackup(password: String, payloadJson: String): String {
    require(password.isNotEmpty()) { "need-password" }
    val random = SecureRandom()
    val salt = ByteArray(16).also { random.nextBytes(it) }
    val iv = ByteArray(12).also { random.nextBytes(it) }
    val key = scrypt(password.toByteArray(Charsets.UTF_8), salt, 16384, 8, 1, 32)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, iv))
    val sealed = cipher.doFinal(payloadJson.toByteArray(Charsets.UTF_8))
    // Java appends the 16-byte GCM tag; Windows stores it separately.
    val data = sealed.copyOfRange(0, sealed.size - 16)
    val tag = sealed.copyOfRange(sealed.size - 16, sealed.size)
    val b64 = Base64.getEncoder()
    return "{\n" +
        "  \"format\": \"omni-gate-backup-encrypted\",\n" +
        "  \"version\": 1,\n" +
        "  \"kdf\": \"scrypt\",\n" +
        "  \"salt\": \"" + b64.encodeToString(salt) + "\",\n" +
        "  \"iv\": \"" + b64.encodeToString(iv) + "\",\n" +
        "  \"tag\": \"" + b64.encodeToString(tag) + "\",\n" +
        "  \"data\": \"" + b64.encodeToString(data) + "\"\n" +
        "}"
}

/** Inverse of [encryptBackup]. Throws on a malformed envelope, an
 *  unsupported format/version/kdf, bad base64, or a wrong password
 *  (AEADBadTagException from the GCM tag check). */
fun decryptBackup(password: String, envelopeJson: String): String {
    require(password.isNotEmpty()) { "need-password" }
    val envelope = MiniJson.parseOrNull(envelopeJson) as? Map<*, *>
        ?: throw IllegalArgumentException("invalid-backup")
    if (envelope["format"] != "omni-gate-backup-encrypted") {
        throw IllegalArgumentException("invalid-backup")
    }
    val version = envelope["version"]
    if (version != null && version != 1.0) {
        throw IllegalArgumentException("invalid-backup")
    }
    val kdf = envelope["kdf"]
    if (kdf != null && kdf != "scrypt") {
        throw IllegalArgumentException("invalid-backup")
    }
    fun field(name: String): ByteArray {
        val value = envelope[name] as? String
            ?: throw IllegalArgumentException("invalid-backup")
        return try {
            Base64.getDecoder().decode(value)
        } catch (e: IllegalArgumentException) {
            throw IllegalArgumentException("invalid-backup")
        }
    }
    val salt = field("salt")
    val iv = field("iv")
    val tag = field("tag")
    val data = field("data")
    if (salt.isEmpty() || iv.isEmpty() || tag.size != 16) {
        throw IllegalArgumentException("invalid-backup")
    }
    val key = scrypt(password.toByteArray(Charsets.UTF_8), salt, 16384, 8, 1, 32)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, iv))
    val plain = cipher.doFinal(data + tag)
    return String(plain, Charsets.UTF_8)
}

// ---------------- scrypt (pure Kotlin, RFC 7914) ----------------

/**
 * scrypt KDF: PBKDF2-HMAC-SHA256 (c=1) + ROMix with the Salsa20/8 core.
 * No dependency beyond javax.crypto.Mac for HMAC-SHA256. Verified
 * against the RFC 7914 test vectors on a plain JVM.
 */
internal fun scrypt(
    password: ByteArray,
    salt: ByteArray,
    n: Int,
    r: Int,
    p: Int,
    dkLen: Int
): ByteArray {
    require(n > 1 && (n and (n - 1)) == 0) { "scrypt N must be a power of two > 1" }
    require(r > 0 && p > 0 && dkLen > 0) { "bad scrypt parameters" }
    val blockSize = 128 * r
    val b = pbkdf2HmacSha256(password, salt, p * blockSize)
    val chunk = ByteArray(blockSize)
    for (i in 0 until p) {
        System.arraycopy(b, i * blockSize, chunk, 0, blockSize)
        val mixed = roMix(chunk, n, r)
        System.arraycopy(mixed, 0, b, i * blockSize, blockSize)
    }
    return pbkdf2HmacSha256(password, b, dkLen)
}

/** PBKDF2 with iteration count 1 (the only count scrypt uses). */
private fun pbkdf2HmacSha256(password: ByteArray, salt: ByteArray, dkLen: Int): ByteArray {
    val mac = Mac.getInstance("HmacSHA256")
    // HMAC with an empty key is well-defined; SecretKeySpec rejects empty
    // keys, so substitute a single zero byte (HMAC pads keys with zeros
    // to the block size either way, giving the identical result).
    mac.init(SecretKeySpec(if (password.isEmpty()) ByteArray(1) else password, "HmacSHA256"))
    val out = ByteArray(dkLen)
    var offset = 0
    var blockIndex = 1
    while (offset < dkLen) {
        mac.reset()
        mac.update(salt)
        mac.update(
            byteArrayOf(
                (blockIndex ushr 24).toByte(),
                (blockIndex ushr 16).toByte(),
                (blockIndex ushr 8).toByte(),
                blockIndex.toByte()
            )
        )
        val u = mac.doFinal()
        val take = minOf(u.size, dkLen - offset)
        System.arraycopy(u, 0, out, offset, take)
        offset += take
        blockIndex++
    }
    return out
}

private fun roMix(block: ByteArray, n: Int, r: Int): ByteArray {
    var x = block.copyOf()
    val v = Array(n) { ByteArray(block.size) }
    for (i in 0 until n) {
        v[i] = x.copyOf()
        x = blockMix(x, r)
    }
    for (i in 0 until n) {
        val j = (integerify(x, r) % n.toLong()).toInt()
        val vj = v[j]
        for (k in x.indices) x[k] = (x[k].toInt() xor vj[k].toInt()).toByte()
        x = blockMix(x, r)
    }
    return x
}

/** Integerify: first 64 bits (little-endian) of the last 64-byte block. */
private fun integerify(block: ByteArray, r: Int): Long {
    val offset = (2 * r - 1) * 64
    var value = 0L
    for (i in 7 downTo 0) {
        value = (value shl 8) or (block[offset + i].toLong() and 0xFF)
    }
    // scrypt takes this modulo N (a power of two), so the sign bit of
    // the unsigned value never matters; mask it off for a clean %.
    return value and Long.MAX_VALUE
}

private fun blockMix(block: ByteArray, r: Int): ByteArray {
    val y = Array(2 * r) { ByteArray(64) }
    var x = block.copyOfRange((2 * r - 1) * 64, 2 * r * 64)
    for (i in 0 until 2 * r) {
        for (k in 0 until 64) {
            x[k] = (x[k].toInt() xor block[i * 64 + k].toInt()).toByte()
        }
        x = salsa208Core(x)
        y[i] = x.copyOf()
    }
    val out = ByteArray(block.size)
    var pos = 0
    for (i in 0 until r) {
        System.arraycopy(y[2 * i], 0, out, pos, 64)
        pos += 64
    }
    for (i in 0 until r) {
        System.arraycopy(y[2 * i + 1], 0, out, pos, 64)
        pos += 64
    }
    return out
}

/** Salsa20/8 core: 4 double rounds over 16 little-endian words, with
 *  the original input added back at the end (RFC 7914 section 8). */
private fun salsa208Core(input: ByteArray): ByteArray {
    val x = IntArray(16)
    val orig = IntArray(16)
    for (i in 0 until 16) {
        val o = i * 4
        val word = (input[o].toInt() and 0xFF) or
            ((input[o + 1].toInt() and 0xFF) shl 8) or
            ((input[o + 2].toInt() and 0xFF) shl 16) or
            ((input[o + 3].toInt() and 0xFF) shl 24)
        x[i] = word
        orig[i] = word
    }
    repeat(4) {
        // Column round.
        quarterRound(x, 0, 4, 8, 12)
        quarterRound(x, 5, 9, 13, 1)
        quarterRound(x, 10, 14, 2, 6)
        quarterRound(x, 15, 3, 7, 11)
        // Row round.
        quarterRound(x, 0, 1, 2, 3)
        quarterRound(x, 5, 6, 7, 4)
        quarterRound(x, 10, 11, 8, 9)
        quarterRound(x, 15, 12, 13, 14)
    }
    val out = ByteArray(64)
    for (i in 0 until 16) {
        val word = x[i] + orig[i]
        val o = i * 4
        out[o] = word.toByte()
        out[o + 1] = (word ushr 8).toByte()
        out[o + 2] = (word ushr 16).toByte()
        out[o + 3] = (word ushr 24).toByte()
    }
    return out
}

private fun quarterRound(x: IntArray, a: Int, b: Int, c: Int, d: Int) {
    x[b] = x[b] xor Integer.rotateLeft(x[a] + x[d], 7)
    x[c] = x[c] xor Integer.rotateLeft(x[b] + x[a], 9)
    x[d] = x[d] xor Integer.rotateLeft(x[c] + x[b], 13)
    x[a] = x[a] xor Integer.rotateLeft(x[d] + x[c], 18)
}

// ---------------- Minimal JSON (no org.json) ----------------

/** JSON string literal for [value], with the standard escapes. */
internal fun jsonQuote(value: String): String {
    val sb = StringBuilder(value.length + 2)
    sb.append('"')
    for (ch in value) {
        when (ch) {
            '"' -> sb.append("\\\"")
            '\\' -> sb.append("\\\\")
            '\n' -> sb.append("\\n")
            '\r' -> sb.append("\\r")
            '\t' -> sb.append("\\t")
            '\b' -> sb.append("\\b")
            '\u000C' -> sb.append("\\f")
            else -> {
                if (ch < ' ') {
                    sb.append("\\u")
                    sb.append(ch.code.toString(16).padStart(4, '0'))
                } else {
                    sb.append(ch)
                }
            }
        }
    }
    sb.append('"')
    return sb.toString()
}


// ---------------- Self-update check (GitHub Releases) ----------------

/** Result of one update check. [error] non-empty means the check itself
 *  failed (network/HTTP/bad data) and nothing is claimed. */
data class UpdateInfo(
    val current: String,
    val latest: String = "",
    val updateAvailable: Boolean = false,
    val notes: String = "",
    val htmlUrl: String = "",
    val apkUrl: String = "",
    val error: String = ""
)

object UpdateCheck {
    const val RELEASE_API =
        "https://api.github.com/repos/faudzanulhakim/omni-gate/releases/latest"
    const val CURRENT_VERSION = "1.2.0"

    fun parseVersion(v: String): List<Int>? {
        val m = Regex("^v?(\\d+)\\.(\\d+)\\.(\\d+)").find(v.trim()) ?: return null
        return listOf(m.groupValues[1].toInt(), m.groupValues[2].toInt(), m.groupValues[3].toInt())
    }
    fun isNewer(latest: String, current: String): Boolean {
        val a = parseVersion(latest) ?: return false
        val b = parseVersion(current) ?: return false
        for (i in 0..2) if (a[i] != b[i]) return a[i] > b[i]
        return false
    }
    /** Parse a releases/latest JSON body. Pure, JVM-testable. */
    fun parseRelease(json: String, current: String = CURRENT_VERSION): UpdateInfo {
        val root = MiniJson.parseOrNull(json) as? Map<*, *>
            ?: return UpdateInfo(current, error = "bad-release-data")
        val latest = (root["tag_name"] as? String)?.removePrefix("v") ?: ""
        if (parseVersion(latest) == null) return UpdateInfo(current, error = "bad-release-data")
        var apkUrl = ""
        val assets = root["assets"] as? List<*>
        if (assets != null) {
            for (a in assets) {
                val asset = a as? Map<*, *> ?: continue
                if (asset["name"] == "omni-gate.apk") {
                    val url = asset["browser_download_url"] as? String ?: ""
                    if (url.startsWith("https://github.com/") ||
                        url.contains(".githubusercontent.com/")) apkUrl = url
                }
            }
        }
        return UpdateInfo(
            current = current,
            latest = latest,
            updateAvailable = isNewer(latest, current),
            notes = (root["body"] as? String)?.take(2000) ?: "",
            htmlUrl = (root["html_url"] as? String) ?: "",
            apkUrl = apkUrl
        )
    }
    /** Blocking check; call off the main thread. Never throws. */
    fun check(current: String = CURRENT_VERSION): UpdateInfo {
        return try {
            val conn = URL(RELEASE_API).openConnection() as HttpURLConnection
            try {
                conn.connectTimeout = 10000
                conn.readTimeout = 15000
                conn.setRequestProperty("User-Agent", "OmniGate-Updater")
                conn.setRequestProperty("Accept", "application/vnd.github+json")
                val code = conn.responseCode
                if (code != HttpURLConnection.HTTP_OK) {
                    return UpdateInfo(current, error = "HTTP $code")
                }
                val text = conn.inputStream.use { it.readBytes().toString(Charsets.UTF_8) }
                parseRelease(text, current)
            } finally {
                conn.disconnect()
            }
        } catch (e: Exception) {
            UpdateInfo(current, error = e.message ?: "network")
        }
    }
}

/**
 * Small strict JSON parser producing Map<String, Any?> / List<Any?> /
 * String / Double / Boolean / null. Enough for orchestrator replies,
 * proxy pools, and the backup envelope; not a general JSON library.
 */
private class MiniJson(private val text: String) {
    private var pos = 0

    companion object {
        fun parseOrNull(text: String): Any? {
            return try {
                val parser = MiniJson(text)
                parser.skipWs()
                val value = parser.parseValue(0)
                parser.skipWs()
                if (parser.pos != text.length) null else value
            } catch (e: Exception) {
                null
            }
        }
    }

    private fun fail(): Nothing = throw IllegalArgumentException("bad json at $pos")

    private fun skipWs() {
        while (pos < text.length && text[pos] in " \t\n\r") pos++
    }

    private fun parseValue(depth: Int): Any? {
        if (depth > 100 || pos >= text.length) fail()
        return when (text[pos]) {
            '{' -> parseObject(depth)
            '[' -> parseArray(depth)
            '"' -> parseString()
            't' -> parseLiteral("true", true)
            'f' -> parseLiteral("false", false)
            'n' -> parseLiteral("null", null)
            else -> parseNumber()
        }
    }

    private fun parseLiteral(word: String, value: Any?): Any? {
        if (!text.startsWith(word, pos)) fail()
        pos += word.length
        return value
    }

    private fun parseObject(depth: Int): Map<String, Any?> {
        val map = LinkedHashMap<String, Any?>()
        pos++ // '{'
        skipWs()
        if (pos < text.length && text[pos] == '}') {
            pos++
            return map
        }
        while (true) {
            skipWs()
            if (pos >= text.length || text[pos] != '"') fail()
            val key = parseString()
            skipWs()
            if (pos >= text.length || text[pos] != ':') fail()
            pos++
            skipWs()
            map[key] = parseValue(depth + 1)
            skipWs()
            if (pos >= text.length) fail()
            when (text[pos]) {
                ',' -> pos++
                '}' -> {
                    pos++
                    return map
                }
                else -> fail()
            }
        }
    }

    private fun parseArray(depth: Int): List<Any?> {
        val list = mutableListOf<Any?>()
        pos++ // '['
        skipWs()
        if (pos < text.length && text[pos] == ']') {
            pos++
            return list
        }
        while (true) {
            skipWs()
            list.add(parseValue(depth + 1))
            skipWs()
            if (pos >= text.length) fail()
            when (text[pos]) {
                ',' -> pos++
                ']' -> {
                    pos++
                    return list
                }
                else -> fail()
            }
        }
    }

    private fun parseString(): String {
        val sb = StringBuilder()
        pos++ // opening quote
        while (pos < text.length) {
            val ch = text[pos++]
            when (ch) {
                '"' -> return sb.toString()
                '\\' -> {
                    if (pos >= text.length) fail()
                    when (val esc = text[pos++]) {
                        '"' -> sb.append('"')
                        '\\' -> sb.append('\\')
                        '/' -> sb.append('/')
                        'b' -> sb.append('\b')
                        'f' -> sb.append('\u000C')
                        'n' -> sb.append('\n')
                        'r' -> sb.append('\r')
                        't' -> sb.append('\t')
                        'u' -> {
                            if (pos + 4 > text.length) fail()
                            val hex = text.substring(pos, pos + 4)
                            val code = hex.toIntOrNull(16) ?: fail()
                            pos += 4
                            sb.append(code.toChar())
                        }
                        else -> fail()
                    }
                }
                else -> {
                    if (ch < ' ') fail()
                    sb.append(ch)
                }
            }
        }
        fail()
    }

    private fun parseNumber(): Double {
        val start = pos
        if (pos < text.length && text[pos] == '-') pos++
        var digits = 0
        while (pos < text.length && text[pos].isDigit()) {
            pos++
            digits++
        }
        if (digits == 0) fail()
        if (pos < text.length && text[pos] == '.') {
            pos++
            var frac = 0
            while (pos < text.length && text[pos].isDigit()) {
                pos++
                frac++
            }
            if (frac == 0) fail()
        }
        if (pos < text.length && (text[pos] == 'e' || text[pos] == 'E')) {
            pos++
            if (pos < text.length && (text[pos] == '+' || text[pos] == '-')) pos++
            var exp = 0
            while (pos < text.length && text[pos].isDigit()) {
                pos++
                exp++
            }
            if (exp == 0) fail()
        }
        return text.substring(start, pos).toDoubleOrNull() ?: fail()
    }
}
