package com.orion.multiaiakun

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.ProfileStore
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.net.URI
import java.util.UUID

data class ServiceDef(
    val id: String,
    val name: String,
    val home: String,
    val domains: List<String>,
    val color: Int
)

data class Account(
    val id: String,
    val serviceId: String,
    var name: String,
    var lastUrl: String? = null,
    // --- Omni-Gate Sync v1 (docs/SYNC.md) ---
    // syncId/serviceSyncId/updatedAt/deletedAt adalah identitas & jam sync.
    // loginHint/plan/note/favorite TIDAK ditampilkan di UI Android, tapi
    // disimpan supaya round-trip ke web/Windows tidak menghilangkan data
    // yang dibuat di platform lain. lastUrl tetap lokal, tidak ikut sync.
    val syncId: String = "",
    val serviceSyncId: String? = null,
    var updatedAt: String = "",
    var deletedAt: String? = null,
    val loginHint: String = "",
    val plan: String = "",
    val note: String = "",
    val favorite: Boolean = false
)

class MainActivity : Activity() {

    companion object {
        private const val REQ_FILE_CHOOSER = 1001
        private const val REQ_EXPORT_SYNC = 1002
        private const val REQ_IMPORT_SYNC = 1003
        private const val MAX_SYNC_FILE_BYTES = 1024 * 1024 // 1 MB, SYNC.md §7
        val SERVICES: List<ServiceDef> = listOf(
            ServiceDef(
                "muse", "Muse", "https://muse.ai",
                listOf("muse.ai", "meta.com", "facebook.com", "fb.com", "instagram.com",
                    "accountscenter.meta.com", "fbcdn.net", "fbsbx.com", "meta.ai"),
                Color.rgb(91, 141, 239)
            ),
            ServiceDef(
                "chatgpt", "ChatGPT", "https://chatgpt.com",
                listOf("chatgpt.com", "chat.openai.com", "openai.com", "auth.openai.com",
                    "accounts.google.com", "login.microsoftonline.com", "microsoftonline.com",
                    "appleid.apple.com"),
                Color.rgb(15, 164, 122)
            ),
            ServiceDef(
                "gemini", "Gemini", "https://gemini.google.com",
                listOf("gemini.google.com", "google.com", "accounts.google.com", "gstatic.com",
                    "googleapis.com", "googleusercontent.com"),
                Color.rgb(232, 113, 10)
            ),
            ServiceDef(
                "claude", "Claude", "https://claude.ai",
                listOf("claude.ai", "anthropic.com", "accounts.google.com", "appleid.apple.com"),
                Color.rgb(217, 119, 87)
            ),
            ServiceDef(
                "copilot", "Copilot", "https://copilot.microsoft.com",
                listOf("copilot.microsoft.com", "microsoft.com", "login.microsoftonline.com",
                    "microsoftonline.com", "live.com"),
                Color.rgb(47, 128, 237)
            ),
            ServiceDef(
                "perplexity", "Perplexity", "https://www.perplexity.ai",
                listOf("perplexity.ai", "accounts.google.com", "appleid.apple.com"),
                Color.rgb(32, 128, 141)
            ),
            ServiceDef(
                "deepseek", "DeepSeek", "https://chat.deepseek.com",
                listOf("deepseek.com", "accounts.google.com"),
                Color.rgb(77, 107, 254)
            ),
            ServiceDef(
                "grok", "Grok", "https://grok.com",
                listOf("grok.com", "x.com", "twitter.com", "accounts.google.com", "appleid.apple.com"),
                Color.rgb(136, 136, 136)
            )
        )
    }

    private lateinit var prefs: SharedPreferences
    private var accounts: MutableList<Account> = mutableListOf()
    private var customServices: MutableList<CustomService> = mutableListOf()
    private var dark: Boolean = false

    // palette (diisi ulang sesuai tema)
    private var cBg = 0
    private var cPanel = 0
    private var cText = 0
    private var cMuted = 0
    private var cLine = 0
    private var cAccent = 0
    private var cAccentText = 0
    private var cDanger = 0
    private var cShadow = 0
    private var cBorderStrong = 0
    private var cBgDeep = 0
    private var cSurfaceAlt = 0
    private var cSurfaceInvert = 0
    private var cTextInvert = 0
    private var cMutedInvert = 0
    private var cOk = 0
    private var filterServiceId: String? = null

    private lateinit var root: FrameLayout
    private lateinit var homeContainer: LinearLayout
    private lateinit var browserContainer: LinearLayout
    private lateinit var webContainer: FrameLayout
    private lateinit var browserTitle: TextView
    private lateinit var serviceSticker: TextView
    private lateinit var chipRow: LinearLayout
    private lateinit var progressBar: ProgressBar

    private val webStack = mutableListOf<WebView>()
    private var currentAccount: Account? = null
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var multiProfile: Boolean = false

    private fun serviceOf(id: String): ServiceDef {
        if (id.startsWith("custom-")) {
            val syncId = id.removePrefix("custom-")
            val custom = customServices.firstOrNull { it.syncId == syncId && it.deletedAt == null }
            if (custom != null) {
                val host = try { URI(custom.url).host } catch (e: Exception) { null } ?: custom.url
                return ServiceDef(custom.id, custom.name, custom.url, listOf(host), custom.color)
            }
            // Layanan custom tidak dikenal (mis. terhapus di device lain):
            // fallback ke layanan pertama seperti perilaku lama untuk id tak dikenal.
            return SERVICES[0]
        }
        return SERVICES.first { it.id == id }
    }

    /** Semua layanan yang tampil di beranda: bawaan + custom yang aktif. */
    private fun allServices(): List<ServiceDef> {
        val customs = customServices.filter { it.deletedAt == null }.map { custom ->
            val host = try { URI(custom.url).host } catch (e: Exception) { null } ?: custom.url
            ServiceDef(custom.id, custom.name, custom.url, listOf(host), custom.color)
        }
        return SERVICES + customs
    }

    private fun profileName(acc: Account): String = "ai-${acc.serviceId}-${acc.id}"

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

    // ---------------- lifecycle ----------------

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // targetSdk 35 = edge-to-edge wajib: konten digambar sampai ke bawah status bar.
        // Kita tangani sendiri insets-nya di root (lihat setOnApplyWindowInsetsListener di bawah),
        // supaya tidak ada konten yang tertutup status/navigation bar.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        prefs = getSharedPreferences("multi_ai_akun", MODE_PRIVATE)
        dark = prefs.getBoolean("dark", false)
        applyPalette()
        loadAccounts()
        loadCustomServices()
        multiProfile = try {
            WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)
        } catch (e: Exception) {
            false
        }

        root = FrameLayout(this)
        root.setBackgroundColor(cBg)
        // Beri padding sebesar status bar + navigation bar + cutout di root,
        // jadi toolbar/tombol selalu mulai DI BAWAH status bar dan bisa diklik.
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        homeContainer = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        browserContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
        }
        buildBrowserShell()
        root.addView(homeContainer, FrameLayout.LayoutParams(-1, -1))
        root.addView(browserContainer, FrameLayout.LayoutParams(-1, -1))
        setContentView(root)

        buildHome()

        if (!multiProfile) {
            AlertDialog.Builder(this)
                .setTitle("WebView perlu diperbarui")
                .setMessage(
                    "Aplikasi ini butuh Android System WebView versi terbaru agar login tiap akun terpisah. " +
                        "Perbarui lewat Play Store lalu buka ulang aplikasi. Tanpa itu, semua akun akan berbagi sesi login yang sama."
                )
                .setPositiveButton("Buka Play Store") { _, _ ->
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.webview")))
                    } catch (e: ActivityNotFoundException) {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.webview")))
                    }
                }
                .setNegativeButton("Nanti saja", null)
                .show()
        }

        // Pulihkan akun yang terakhir dibuka (mis. setelah ganti tema)
        val lastOpen = prefs.getString("open_account_id", null)
        if (lastOpen != null) {
            accounts.firstOrNull { it.id == lastOpen && it.deletedAt == null }?.let { openAccount(it, restore = true) }
        }
    }

    @Deprecated("Legacy back handling")
    override fun onBackPressed() {
        if (browserContainer.visibility == View.VISIBLE) {
            val wv = webStack.lastOrNull()
            if (wv != null && wv.canGoBack()) {
                wv.goBack()
                return
            }
            showHome()
            return
        }
        @Suppress("DEPRECATION")
        super.onBackPressed()
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_EXPORT_SYNC) {
            if (resultCode == RESULT_OK && data?.data != null) {
                try {
                    contentResolver.openOutputStream(data.data!!)?.use { out ->
                        out.write(buildSyncPayload(accounts, customServices).toString().toByteArray(Charsets.UTF_8))
                    }
                    Toast.makeText(this, "File sync berhasil diekspor", Toast.LENGTH_SHORT).show()
                } catch (e: Exception) {
                    Toast.makeText(this, "Gagal mengekspor file sync", Toast.LENGTH_SHORT).show()
                }
            }
            return
        }
        if (requestCode == REQ_IMPORT_SYNC) {
            if (resultCode == RESULT_OK && data?.data != null) {
                importSyncFile(data.data!!)
            }
            return
        }
        if (requestCode == REQ_FILE_CHOOSER) {
            val cb = fileChooserCallback
            fileChooserCallback = null
            if (cb == null) return
            if (resultCode != RESULT_OK || data == null) {
                cb.onReceiveValue(null)
                return
            }
            val results = mutableListOf<Uri>()
            data.clipData?.let { clip ->
                for (i in 0 until clip.itemCount) results.add(clip.getItemAt(i).uri)
            }
            if (results.isEmpty()) data.data?.let { results.add(it) }
            cb.onReceiveValue(if (results.isEmpty()) null else results.toTypedArray())
        }
    }

    override fun onDestroy() {
        destroyWebViews()
        super.onDestroy()
    }

    // ---------------- tema & komponen kecil ----------------

    private fun applyPalette() {
        // Token Control Deck v2 (web/client/src/theme.css): ink #101014 di atas
        // paper #F4F1E8, kuning sinyal #FFD02E satu-satunya warna aksi.
        cAccent = Color.rgb(255, 208, 46); cAccentText = Color.rgb(16, 16, 20)
        if (dark) {
            cBg = Color.rgb(14, 14, 17); cBgDeep = Color.rgb(8, 8, 10)
            cPanel = Color.rgb(23, 23, 28); cSurfaceAlt = Color.rgb(34, 34, 40)
            cSurfaceInvert = Color.rgb(244, 241, 232)
            cText = Color.rgb(244, 241, 232); cTextInvert = Color.rgb(16, 16, 20)
            cMuted = Color.rgb(163, 160, 147); cMutedInvert = Color.rgb(95, 92, 79)
            cLine = Color.rgb(44, 44, 51); cBorderStrong = Color.rgb(244, 241, 232)
            cShadow = Color.rgb(0, 0, 0)
            cDanger = Color.rgb(255, 157, 148); cOk = Color.rgb(129, 201, 149)
        } else {
            cBg = Color.rgb(244, 241, 232); cBgDeep = Color.rgb(234, 230, 214)
            cPanel = Color.rgb(255, 253, 246); cSurfaceAlt = Color.rgb(237, 233, 218)
            cSurfaceInvert = Color.rgb(16, 16, 20)
            cText = Color.rgb(16, 16, 20); cTextInvert = Color.rgb(244, 241, 232)
            cMuted = Color.rgb(95, 92, 79); cMutedInvert = Color.rgb(183, 178, 160)
            cLine = Color.rgb(217, 211, 189); cBorderStrong = Color.rgb(16, 16, 20)
            cShadow = Color.rgb(16, 16, 20)
            cDanger = Color.rgb(179, 38, 30); cOk = Color.rgb(19, 115, 51)
        }
        window.statusBarColor = cBg
        window.navigationBarColor = cBg
        // Area di belakang status bar (edge-to-edge) ikut warna latar, bukan hitam bawaan.
        window.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(cBg))
        // Ikon status bar kontras dengan latar tema.
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }
    }

    // Control Deck v2: hard offset shadow saja (tanpa blur/glow/gradasi).
    // Di native, offset diwujudkan sebagai lapis warna tinta di belakang
    // panel (LayerDrawable), BUKAN elevation — jadi tidak ada blur.
    private fun hardOffsetDrawable(fill: Int, radiusDp: Int, offsetDp: Int, strokeColor: Int = 0, strokeDp: Int = 0): android.graphics.drawable.LayerDrawable {
        val shadow = GradientDrawable().apply { setColor(cShadow); cornerRadius = dp(radiusDp).toFloat() }
        val face = GradientDrawable().apply {
            setColor(fill); cornerRadius = dp(radiusDp).toFloat()
            if (strokeDp > 0) setStroke(dp(strokeDp), strokeColor)
        }
        return android.graphics.drawable.LayerDrawable(arrayOf(shadow, face)).apply {
            setLayerInset(0, dp(offsetDp), dp(offsetDp), 0, 0)
            setLayerInset(1, 0, 0, dp(offsetDp), dp(offsetDp))
        }
    }

    private fun panelBg(radius: Int = 14): android.graphics.drawable.LayerDrawable =
        hardOffsetDrawable(cPanel, radius, 4, cBorderStrong, 2)

    // Aturan atas kartu layanan (v2): strip warna brand 5dp, sudut atas
    // mengikuti radius panel. Brand hanya muncul di sini + kotak identitas.
    private fun topRuleBg(color: Int, radiusDp: Int = 14): GradientDrawable = GradientDrawable().apply {
        setColor(color)
        val r = dp(radiusDp).toFloat()
        cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f)
    }

    // Tipografi v2: display tebal + mono untuk angka/label. Pakai typeface
    // sistem yang sudah tersedia (sans-serif-black / monospace), tanpa font baru.
    private fun displayTypeface(): Typeface =
        try { Typeface.create("sans-serif-black", Typeface.BOLD) } catch (e: Exception) { Typeface.DEFAULT_BOLD }

    private fun mono(text: String, size: Float, color: Int, bold: Boolean = false): TextView =
        TextView(this).apply {
            this.text = text; textSize = size; setTextColor(color)
            typeface = Typeface.MONOSPACE
            if (bold) setTypeface(typeface, Typeface.BOLD)
        }

    private fun label(text: String, size: Float, color: Int, bold: Boolean = false): TextView =
        TextView(this).apply {
            this.text = text; textSize = size; setTextColor(color)
            if (bold) setTypeface(typeface, Typeface.BOLD)
        }

    private fun rectBg(color: Int, radiusDp: Int, strokeColor: Int, strokeDp: Int): GradientDrawable =
        GradientDrawable().apply {
            setColor(color); cornerRadius = dp(radiusDp).toFloat()
            if (strokeDp > 0) setStroke(dp(strokeDp), strokeColor)
        }

    private fun smallButton(text: String, primary: Boolean = false): Button = Button(this).apply {
        this.text = text; textSize = 14f; isAllCaps = false
        setTextColor(if (primary) cAccentText else cText)
        if (primary) setTypeface(typeface, Typeface.BOLD)
        // v2: tombol hard offset (radius 6, offset 2dp); saat ditekan offset
        // hilang seolah tombol "masuk" — tanpa animasi/elevation blur.
        val normal = if (primary) hardOffsetDrawable(cAccent, 6, 2, cAccentText, 2)
            else hardOffsetDrawable(cPanel, 6, 2, cLine, 1)
        val pressed = if (primary) rectBg(cAccentText, 6, cAccentText, 2) else rectBg(cLine, 6, cLine, 1)
        background = android.graphics.drawable.StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_pressed), pressed)
            addState(intArrayOf(), normal)
        }
        if (primary) setTextColorList(primary)
        minWidth = 0; minHeight = 0
        minimumHeight = dp(44)
        setPadding(dp(12), dp(10), dp(12), dp(10))
    }

    private fun Button.setTextColorList(primary: Boolean) {
        setTextColor(
            android.content.res.ColorStateList(
                arrayOf(intArrayOf(android.R.attr.state_pressed), intArrayOf()),
                intArrayOf(if (primary) cAccent else cText, if (primary) cAccentText else cText)
            )
        )
    }

    private fun toggleTheme() {
        dark = !dark
        prefs.edit().putBoolean("dark", dark).apply()
        recreate()
    }

    // ---------------- data akun ----------------

    private fun loadAccounts() {
        accounts.clear()
        val raw = prefs.getString("accounts_json", "[]") ?: "[]"
        var migrated = false
        try {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                // Migrasi Sync v1 (§8): record lama tanpa syncId/updatedAt
                // diberi UUID baru + waktu migrasi, tanpa mengubah id/lastUrl/profil.
                var syncId = if (o.has("syncId") && !o.isNull("syncId")) o.optString("syncId", "") else ""
                var updatedAt = if (o.has("updatedAt") && !o.isNull("updatedAt")) o.optString("updatedAt", "") else ""
                if (syncId.isBlank()) { syncId = newSyncId(); migrated = true }
                if (updatedAt.isBlank()) { updatedAt = nowIso(); migrated = true }
                val serviceId = o.getString("serviceId")
                var serviceSyncId: String? = if (o.has("serviceSyncId") && !o.isNull("serviceSyncId")) o.optString("serviceSyncId", "") else null
                if (serviceSyncId.isNullOrBlank()) {
                    // Turunkan dari kunci lokal "custom-<syncId>" bila field belum ada.
                    serviceSyncId = if (serviceId.startsWith("custom-")) serviceId.removePrefix("custom-") else null
                }
                accounts.add(
                    Account(
                        o.getString("id"), serviceId, o.getString("name"),
                        if (o.has("lastUrl") && !o.isNull("lastUrl")) o.getString("lastUrl") else null,
                        syncId = syncId,
                        serviceSyncId = serviceSyncId,
                        updatedAt = updatedAt,
                        deletedAt = if (o.has("deletedAt") && !o.isNull("deletedAt")) o.getString("deletedAt") else null,
                        loginHint = o.optString("loginHint", ""),
                        plan = o.optString("plan", ""),
                        note = o.optString("note", ""),
                        favorite = o.optBoolean("favorite", false)
                    )
                )
            }
        } catch (e: Exception) {
            // data rusak -> mulai kosong
        }
        if (migrated) saveAccounts()
    }

    private fun saveAccounts() {
        val arr = JSONArray()
        for (a in accounts) {
            val o = JSONObject()
            o.put("id", a.id); o.put("serviceId", a.serviceId); o.put("name", a.name)
            if (a.lastUrl != null) o.put("lastUrl", a.lastUrl)
            // Field sync (termasuk tombstone: akun terhapus tetap tersimpan
            // dengan deletedAt agar ikut ter-export, SYNC.md §6 aturan 9).
            o.put("syncId", a.syncId)
            if (a.serviceSyncId != null) o.put("serviceSyncId", a.serviceSyncId) else o.put("serviceSyncId", JSONObject.NULL)
            o.put("updatedAt", a.updatedAt)
            if (a.deletedAt != null) o.put("deletedAt", a.deletedAt) else o.put("deletedAt", JSONObject.NULL)
            o.put("loginHint", a.loginHint)
            o.put("plan", a.plan)
            o.put("note", a.note)
            o.put("favorite", a.favorite)
            arr.put(o)
        }
        prefs.edit().putString("accounts_json", arr.toString()).apply()
    }

    private fun loadCustomServices() {
        customServices.clear()
        val raw = prefs.getString("custom_services_json", "[]") ?: "[]"
        var migrated = false
        try {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                var syncId = if (o.has("syncId") && !o.isNull("syncId")) o.optString("syncId", "") else ""
                var updatedAt = if (o.has("updatedAt") && !o.isNull("updatedAt")) o.optString("updatedAt", "") else ""
                if (syncId.isBlank()) { syncId = newSyncId(); migrated = true }
                if (updatedAt.isBlank()) { updatedAt = nowIso(); migrated = true }
                val color = when (val rawColor = o.opt("color")) {
                    is Number -> rawColor.toInt()
                    is String -> parseColorHex(rawColor) ?: android.graphics.Color.rgb(13, 148, 136)
                    else -> android.graphics.Color.rgb(13, 148, 136)
                }
                customServices.add(
                    CustomService(
                        id = if (o.has("id") && !o.isNull("id")) o.getString("id") else customServiceKey(syncId),
                        syncId = syncId,
                        name = o.getString("name"),
                        url = o.getString("url"),
                        color = color,
                        updatedAt = updatedAt,
                        deletedAt = if (o.has("deletedAt") && !o.isNull("deletedAt")) o.getString("deletedAt") else null
                    )
                )
            }
        } catch (e: Exception) {
            // data rusak -> mulai kosong
        }
        if (migrated) saveCustomServices()
    }

    private fun saveCustomServices() {
        val arr = JSONArray()
        for (s in customServices) {
            val o = JSONObject()
            o.put("id", s.id); o.put("syncId", s.syncId); o.put("name", s.name)
            o.put("url", s.url); o.put("color", s.color)
            o.put("updatedAt", s.updatedAt)
            if (s.deletedAt != null) o.put("deletedAt", s.deletedAt) else o.put("deletedAt", JSONObject.NULL)
            arr.put(o)
        }
        prefs.edit().putString("custom_services_json", arr.toString()).apply()
    }

    // ---------------- export / import sync (SAF) ----------------

    private fun exportSync() {
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "application/json"
            putExtra(Intent.EXTRA_TITLE, "omni-gate-sync.json")
        }
        try {
            startActivityForResult(intent, REQ_EXPORT_SYNC)
        } catch (e: ActivityNotFoundException) {
            Toast.makeText(this, "Tidak ada aplikasi penyimpanan file", Toast.LENGTH_SHORT).show()
        }
    }

    private fun importSync() {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "application/json"
        }
        try {
            startActivityForResult(intent, REQ_IMPORT_SYNC)
        } catch (e: ActivityNotFoundException) {
            Toast.makeText(this, "Tidak ada aplikasi pemilih file", Toast.LENGTH_SHORT).show()
        }
    }

    private fun importSyncFile(uri: Uri) {
        val bytes: ByteArray = try {
            contentResolver.openInputStream(uri)?.use { it.readBytes() }
                ?: run { Toast.makeText(this, "Gagal membaca file sync", Toast.LENGTH_SHORT).show(); return }
        } catch (e: Exception) {
            Toast.makeText(this, "Gagal membaca file sync", Toast.LENGTH_SHORT).show()
            return
        }
        if (bytes.size > MAX_SYNC_FILE_BYTES) {
            Toast.makeText(this, "File sync terlalu besar (maks 1 MB)", Toast.LENGTH_LONG).show()
            return
        }
        val root: JSONObject = try {
            JSONObject(String(bytes, Charsets.UTF_8))
        } catch (e: Exception) {
            Toast.makeText(this, "File sync tidak valid: bukan JSON", Toast.LENGTH_LONG).show()
            return
        }
        val errors = validateSyncPayload(root)
        if (errors.isNotEmpty()) {
            Toast.makeText(this, "File sync tidak valid: ${errors.joinToString("; ")}", Toast.LENGTH_LONG).show()
            return
        }
        val summary = mergeSyncPayload(accounts, customServices, root)
        saveAccounts()
        saveCustomServices()
        // Hapus profil WebView akun yang baru jadi tombstone dalam merge ini.
        if (multiProfile) {
            for (id in summary.purgedAccountIds) {
                val acc = accounts.firstOrNull { it.id == id } ?: continue
                try {
                    ProfileStore.getInstance().deleteProfile(profileName(acc))
                } catch (e: Exception) { /* abaikan */ }
            }
        }
        // Merge mengganti entri list dengan copy baru, jadi cek status akun
        // yang sedang dibuka lewat list (bukan lewat referensi lama).
        val currentInList = currentAccount?.let { cur -> accounts.firstOrNull { it.id == cur.id } }
        if (currentInList?.deletedAt != null) showHome() else buildHome()
        AlertDialog.Builder(this)
            .setTitle("Import sync selesai")
            .setMessage(
                "Ditambah: ${summary.added}\n" +
                    "Diperbarui: ${summary.updated}\n" +
                    "Dihapus: ${summary.deleted}\n" +
                    "Konflik: ${summary.conflicts}\n" +
                    "Dilewati: ${summary.skipped}\n" +
                    "Layanan ditambah: ${summary.servicesAdded}\n" +
                    "Layanan diperbarui: ${summary.servicesUpdated}\n" +
                    "Layanan dihapus: ${summary.servicesDeleted}"
            )
            .setPositiveButton("OK", null)
            .show()
    }

    // ---------------- Control Deck v2: potongan beranda ----------------

    // Ledger Line (v2): 3 sel statistik — total akun, total layanan, favorit.
    // Sel pertama berisi aksen kuning; angka memakai mono tebal.
    private fun ledgerView(): View {
        val live = accounts.filter { it.deletedAt == null }
        val stats = listOf(
            Triple(live.size.toString(), "AKUN", true),
            Triple(allServices().size.toString(), "LAYANAN", false),
            Triple(live.count { it.favorite }.toString(), "FAVORIT", false)
        )
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(16), dp(8), dp(16), dp(4))
        }
        for ((i, s) in stats.withIndex()) {
            val cell = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                background = if (s.third) rectBg(cAccent, 10, cAccentText, 2)
                    else rectBg(cPanel, 10, cBorderStrong, 2)
                setPadding(dp(12), dp(10), dp(12), dp(10))
            }
            val numColor = if (s.third) cAccentText else cText
            val labColor = if (s.third) cAccentText else cMuted
            cell.addView(mono(s.first, 22f, numColor, true))
            cell.addView(mono(s.second, 11f, labColor, true).apply { letterSpacing = 0.12f })
            val params = LinearLayout.LayoutParams(0, -2, 1f)
            if (i > 0) params.setMargins(dp(8), 0, 0, 0)
            row.addView(cell, params)
        }
        return row
    }

    // Marquee Band (v2): strip nama layanan. Di Android disederhanakan jadi
    // strip statis yang bisa di-scroll horizontal — tanpa animasi marquee.
    private fun marqueeView(): View {
        val names = allServices().joinToString("   ★   ") { it.name.uppercase() }
        val scroll = HorizontalScrollView(this).apply {
            isHorizontalScrollBarEnabled = false
            setBackgroundColor(cSurfaceInvert)
        }
        val text = TextView(this).apply {
            this.text = "$names   ★   $names"
            textSize = 12f; setTextColor(cTextInvert)
            typeface = Typeface.MONOSPACE; setTypeface(typeface, Typeface.BOLD)
            letterSpacing = 0.08f
            setPadding(dp(16), dp(8), dp(16), dp(8))
            maxLines = 1
        }
        scroll.addView(text)
        return scroll
    }

    // The Breakout (v2): akun favorit sebagai band gelap terbalik
    // ("Saklar utama"). Null bila belum ada akun favorit.
    private fun favoritesBand(): View? {
        val favs = accounts.filter { it.favorite && it.deletedAt == null }
        if (favs.isEmpty()) return null
        val band = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = rectBg(cSurfaceInvert, 14, cSurfaceInvert, 0)
            setPadding(dp(14), dp(12), dp(14), dp(12))
        }
        band.addView(mono("★  SAKLAR UTAMA", 12f, cAccent, true).apply { letterSpacing = 0.12f })
        for (acc in favs) {
            val svc = serviceOf(acc.serviceId)
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                setPadding(0, dp(8), 0, dp(8))
            }
            val dot = View(this).apply {
                background = GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE; cornerRadius = dp(2).toFloat(); setColor(svc.color)
                }
            }
            row.addView(dot, LinearLayout.LayoutParams(dp(14), dp(14)).apply { setMargins(0, 0, dp(10), 0) })
            val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            box.addView(label(acc.name, 14f, cTextInvert, true))
            box.addView(mono(svc.name.uppercase(), 11f, cMutedInvert, true).apply { letterSpacing = 0.1f })
            row.addView(box, LinearLayout.LayoutParams(0, -2, 1f))
            val openBtn = smallButton("Buka", primary = true)
            openBtn.setOnClickListener { openAccount(acc) }
            row.addView(openBtn)
            band.addView(row)
        }
        return band
    }

    // Chip filter (v2): scroll horizontal, satu chip per layanan + "Semua",
    // masing-masing dengan jumlah akun. Chip aktif berisi aksen kuning.
    private fun filterChipsView(): View {
        val scroll = HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false }
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(16), dp(8), dp(16), dp(4))
        }
        val live = accounts.filter { it.deletedAt == null }
        val chips = mutableListOf<Pair<String?, String>>()
        chips.add(null to "Semua (${live.size})")
        for (svc in allServices()) {
            val n = live.count { it.serviceId == svc.id }
            chips.add(svc.id to "${svc.name} ($n)")
        }
        for ((id, text) in chips) {
            val active = filterServiceId == id
            val chip = Button(this).apply {
                this.text = text; textSize = 12f; isAllCaps = false
                typeface = Typeface.MONOSPACE
                if (active) setTypeface(typeface, Typeface.BOLD)
                setTextColor(if (active) cAccentText else cText)
                background = if (active) hardOffsetDrawable(cAccent, 6, 2, cAccentText, 2)
                    else rectBg(cPanel, 6, cLine, 1)
                minWidth = 0; minHeight = 0
                minimumHeight = dp(40)
                setPadding(dp(12), dp(9), dp(12), dp(9))
                setOnClickListener { filterServiceId = id; buildHome() }
            }
            row.addView(chip, LinearLayout.LayoutParams(-2, -2).apply { setMargins(0, 0, dp(8), 0) })
        }
        scroll.addView(row)
        return scroll
    }

    private fun showPickServiceDialog() {
        val svcs = allServices()
        AlertDialog.Builder(this)
            .setTitle("Tambah akun — pilih layanan")
            .setItems(svcs.map { it.name }.toTypedArray()) { _, which -> showAddAccountDialog(svcs[which]) }
            .setNegativeButton("Batal", null)
            .show()
    }

    // Dialog bottom-sheet (v2: dialog HP tampil sebagai bottom-sheet).
    // Tanpa dependency baru: Dialog biasa dengan gravity BOTTOM + sudut atas 14dp.
    private fun showBottomSheet(title: String, content: View, positiveText: String, onPositive: () -> Unit) {
        val sheet = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = GradientDrawable().apply {
                setColor(cPanel)
                val r = dp(14).toFloat()
                cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f)
                setStroke(dp(2), cBorderStrong)
            }
            setPadding(dp(16), dp(10), dp(16), dp(16))
        }
        val handle = View(this).apply { background = rectBg(cLine, 6, cLine, 0) }
        sheet.addView(handle, LinearLayout.LayoutParams(dp(40), dp(4)).apply {
            gravity = Gravity.CENTER_HORIZONTAL; setMargins(0, 0, 0, dp(12))
        })
        sheet.addView(label(title, 18f, cText, true).apply { typeface = displayTypeface() })
        sheet.addView(content, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(12), 0, dp(12)) })
        val dialog = android.app.Dialog(this)
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        val cancelBtn = smallButton("Batal")
        cancelBtn.setOnClickListener { dialog.dismiss() }
        row.addView(cancelBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(0, 0, dp(4), 0) })
        val okBtn = smallButton(positiveText, primary = true)
        okBtn.setOnClickListener { dialog.dismiss(); onPositive() }
        row.addView(okBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(dp(4), 0, 0, 0) })
        sheet.addView(row)
        dialog.setContentView(sheet)
        dialog.window?.apply {
            setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            setGravity(Gravity.BOTTOM)
            setBackgroundDrawable(android.graphics.drawable.ColorDrawable(Color.TRANSPARENT))
        }
        dialog.show()
    }

    // ---------------- layar beranda ----------------

    private fun buildHome() {
        homeContainer.removeAllViews()
        homeContainer.setBackgroundColor(cBg)

        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(8))
        }
        val titleBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        titleBox.addView(mono("CONTROL DECK", 11f, cMuted, true).apply { letterSpacing = 0.14f })
        titleBox.addView(label("Multi AI Akun", 28f, cText, true).apply { typeface = displayTypeface() })
        titleBox.addView(label("Satu pintu untuk semua akun AI kamu", 14f, cMuted))
        header.addView(titleBox, LinearLayout.LayoutParams(0, -2, 1f))
        val themeBtn = smallButton(if (dark) "Tema terang" else "Tema gelap")
        themeBtn.setOnClickListener { toggleTheme() }
        header.addView(themeBtn)
        homeContainer.addView(header)

        // Baris sync (di bawah header, dekat tombol Tema).
        val syncRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(16), dp(4), dp(16), dp(4))
        }
        val exportBtn = smallButton("Export sync")
        exportBtn.setOnClickListener { exportSync() }
        syncRow.addView(exportBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(0, 0, dp(4), 0) })
        val importBtn = smallButton("Import sync")
        importBtn.setOnClickListener { importSync() }
        syncRow.addView(importBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(dp(4), 0, 0, 0) })
        homeContainer.addView(syncRow)

        // Control Deck v2: ledger statistik, strip layanan, band favorit,
        // tombol tambah akun menonjol, lalu chip filter.
        homeContainer.addView(ledgerView())
        homeContainer.addView(marqueeView())
        favoritesBand()?.let { band ->
            val wrap = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(16), dp(8), dp(16), dp(4))
            }
            wrap.addView(band)
            homeContainer.addView(wrap)
        }
        val addWrap = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(16), dp(8), dp(16), dp(4))
        }
        val addMainBtn = smallButton("+ Tambah Akun", primary = true)
        addMainBtn.setOnClickListener { showPickServiceDialog() }
        addWrap.addView(addMainBtn, LinearLayout.LayoutParams(-1, -2))
        homeContainer.addView(addWrap)
        homeContainer.addView(filterChipsView())

        if (!multiProfile) {
            val warn = label(
                "Perhatian: Android System WebView di HP ini belum mendukung profil terpisah. Perbarui WebView lewat Play Store agar login tiap akun tidak tercampur.",
                12f, cDanger
            )
            warn.setPadding(dp(16), dp(4), dp(16), dp(8))
            homeContainer.addView(warn)
        }

        val scroll = ScrollView(this)
        val list = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12), dp(4), dp(12), dp(16))
        }

        // v2: 1 kolom penuh lebar di HP; chip filter memilih layanan yang tampil.
        val visibleServices = allServices().filter { filterServiceId == null || it.id == filterServiceId }
        for (svc in visibleServices) {
            val card = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                background = panelBg()
            }
            val cardParams = LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(6), 0, dp(6)) }
            // Aturan atas warna brand (v2): satu-satunya aksen brand di kartu.
            val rule = View(this).apply { background = topRuleBg(svc.color) }
            card.addView(rule, LinearLayout.LayoutParams(-1, dp(5)).apply { setMargins(0, 0, dp(4), 0) })
            val body = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(14), dp(12), dp(14), dp(12))
            }
            card.addView(body)

            // Tombstone (deletedAt != null) tidak tampil.
            val svcAccounts = accounts.filter { it.serviceId == svc.id && it.deletedAt == null }
            val head = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            }
            val dot = View(this).apply {
                background = GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE; cornerRadius = dp(2).toFloat(); setColor(svc.color)
                }
            }
            head.addView(dot, LinearLayout.LayoutParams(dp(14), dp(14)).apply { setMargins(0, 0, dp(8), 0) })
            val nameBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            nameBox.addView(label(svc.name, 16f, cText, true))
            nameBox.addView(label(URI(svc.home).host ?: svc.home, 12f, cMuted))
            head.addView(nameBox, LinearLayout.LayoutParams(0, -2, 1f))
            // Sticker Tag (v2): jumlah akun, tag kuning miring -2 derajat.
            val countTag = TextView(this).apply {
                text = "${svcAccounts.size} AKUN"; textSize = 11f; setTextColor(cAccentText)
                typeface = Typeface.MONOSPACE; setTypeface(typeface, Typeface.BOLD)
                gravity = Gravity.CENTER
                background = rectBg(cAccent, 6, cAccentText, 2)
                rotation = -2f
                setPadding(dp(8), dp(4), dp(8), dp(4))
            }
            head.addView(countTag, LinearLayout.LayoutParams(-2, -2).apply { setMargins(0, 0, dp(8), 0) })
            val addBtn = smallButton("+ Tambah akun", primary = true)
            addBtn.setOnClickListener { showAddAccountDialog(svc) }
            head.addView(addBtn)
            body.addView(head)

            if (svcAccounts.isEmpty()) {
                val empty = label("Belum ada akun. Ketuk Tambah akun untuk membuat profil login baru.", 14f, cMuted)
                empty.setPadding(0, dp(10), 0, dp(2))
                body.addView(empty)
            } else {
                for ((rowIdx, acc) in svcAccounts.withIndex()) {
                    body.addView(accountRow(acc, svc, rowIdx + 1))
                }
            }
            list.addView(card, cardParams)
        }

        val disc = label(
            "Aplikasi tidak resmi. Tidak berafiliasi dengan Meta, OpenAI, Google, Anthropic, Microsoft, xAI, DeepSeek, atau Perplexity.",
            12f, cMuted
        )
        disc.setPadding(dp(4), dp(10), dp(4), 0)
        list.addView(disc)

        scroll.addView(list)
        homeContainer.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
    }

    private fun accountRow(acc: Account, svc: ServiceDef, number: Int): View {
        val wrap = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            setPadding(0, dp(10), 0, dp(10))
        }
        // Rel kiri warna layanan (Ledger Line) + lencana nomor kuning mono (Numbered Steps)
        val rail = View(this).apply { setBackgroundColor(svc.color) }
        row.addView(rail, LinearLayout.LayoutParams(dp(3), -1).apply { setMargins(0, 0, dp(10), 0) })
        val badge = TextView(this).apply {
            text = number.toString().padStart(2, '0')
            textSize = 14f; setTextColor(cAccentText)
            typeface = Typeface.MONOSPACE; setTypeface(typeface, Typeface.BOLD)
            gravity = Gravity.CENTER
            background = rectBg(cAccent, 4, cAccentText, 0)
        }
        row.addView(badge, LinearLayout.LayoutParams(dp(34), dp(34)).apply { setMargins(0, 0, dp(10), 0) })
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        box.addView(label(acc.name, 14f, cText, true))
        val sub = acc.lastUrl?.let { try { URI(it).host } catch (e: Exception) { null } }
        val subLabel = label(if (sub != null) "Terakhir dibuka: $sub" else "Belum pernah dibuka", 12f, cMuted)
        subLabel.typeface = Typeface.MONOSPACE
        box.addView(subLabel)
        row.addView(box, LinearLayout.LayoutParams(0, -2, 1f))
        val openBtn = smallButton("Buka", primary = true)
        openBtn.setOnClickListener { openAccount(acc) }
        row.addView(openBtn)
        row.setOnLongClickListener {
            showAccountMenu(acc, svc)
            true
        }
        wrap.addView(row)
        val divider = View(this).apply { setBackgroundColor(cLine) }
        wrap.addView(divider, LinearLayout.LayoutParams(-1, dp(1)))
        return wrap
    }

    private fun showAccountMenu(acc: Account, svc: ServiceDef) {
        val items = arrayOf("Buka", "Ganti nama", "Hapus akun")
        AlertDialog.Builder(this)
            .setTitle(acc.name)
            .setItems(items) { _, which ->
                when (which) {
                    0 -> openAccount(acc)
                    1 -> showRenameDialog(acc)
                    2 -> confirmDelete(acc, svc)
                }
            }
            .show()
    }

    private fun showAddAccountDialog(svc: ServiceDef) {
        // Satu kolom nama saja, terisi label default berikutnya: "Akun 1", "Akun 2", ...
        val nextNum = accounts.count { it.serviceId == svc.id && it.deletedAt == null } + 1
        val input = EditText(this).apply {
            setText("Akun $nextNum")
            setSelectAllOnFocus(true)
            hint = "Nama akun"
            setTextColor(cText)
            setHintTextColor(cMuted)
            background = rectBg(cPanel, 6, cLine, 1)
            setPadding(dp(12), dp(10), dp(12), dp(10))
        }
        showBottomSheet("Tambah akun ${svc.name}", input, "Tambah") {
            val name = input.text.toString().trim().ifEmpty { "Akun $nextNum" }
            val acc = Account(
                UUID.randomUUID().toString().take(12), svc.id, name, null,
                syncId = newSyncId(),
                serviceSyncId = if (svc.id.startsWith("custom-")) svc.id.removePrefix("custom-") else null,
                updatedAt = nowIso(),
                deletedAt = null
            )
            accounts.add(acc)
            saveAccounts()
            if (multiProfile) {
                try {
                    ProfileStore.getInstance().getOrCreateProfile(profileName(acc))
                } catch (e: Exception) { /* profil dibuat saat pertama dibuka */ }
            }
            openAccount(acc)
        }
    }

    private fun showRenameDialog(acc: Account) {
        val input = EditText(this).apply {
            setText(acc.name)
            setSelectAllOnFocus(true)
            setTextColor(cText)
            setHintTextColor(cMuted)
            background = rectBg(cPanel, 6, cLine, 1)
            setPadding(dp(12), dp(10), dp(12), dp(10))
        }
        showBottomSheet("Ganti nama akun", input, "Simpan") {
            val name = input.text.toString().trim()
            if (name.isNotEmpty()) {
                acc.name = name
                acc.updatedAt = nowIso()
                saveAccounts()
                buildHome()
                if (currentAccount?.id == acc.id) refreshBrowserHeader()
            }
        }
    }

    private fun confirmDelete(acc: Account, svc: ServiceDef) {
        AlertDialog.Builder(this)
            .setTitle("Hapus \"${acc.name}\"?")
            .setMessage("Login dan data akun ${svc.name} ini di aplikasi akan dihapus dari profilnya.")
            .setPositiveButton("Hapus") { _, _ ->
                if (currentAccount?.id == acc.id) {
                    showHome()
                }
                // Soft-delete Sync v1: jadi tombstone (tetap tersimpan agar
                // penghapusan ikut ter-export), profil WebView tetap dihapus.
                val now = nowIso()
                acc.deletedAt = now
                acc.updatedAt = now
                saveAccounts()
                if (multiProfile) {
                    try {
                        ProfileStore.getInstance().deleteProfile(profileName(acc))
                    } catch (e: Exception) { /* abaikan */ }
                }
                buildHome()
                Toast.makeText(this, "Akun dihapus", Toast.LENGTH_SHORT).show()
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    // ---------------- layar browsing ----------------

    private fun buildBrowserShell() {
        browserContainer.setBackgroundColor(cBg)

        // Toolbar DUA baris: satu baris berisi 6 tombol terbukti desak-desakan di layar HP
        // sampai kepotong dan tidak bisa diklik. Baris 1 = navigasi akun, baris 2 = aksi halaman.
        val toolbar = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(8), dp(8), dp(8), dp(8))
            setBackgroundColor(cPanel)
        }
        val toolbarMain = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
        }
        val backBtn = smallButton("‹ Daftar")
        backBtn.setOnClickListener { showHome() }
        toolbarMain.addView(backBtn)
        // Sticker Tag: nama layanan aktif, tag persegi aksen miring -2 derajat
        serviceSticker = TextView(this).apply {
            textSize = 12f; setTextColor(cAccentText)
            setTypeface(typeface, Typeface.BOLD)
            gravity = Gravity.CENTER
            background = rectBg(cAccent, 4, cAccentText, 2)
            rotation = -2f
            setPadding(dp(8), dp(4), dp(8), dp(4))
        }
        toolbarMain.addView(serviceSticker, LinearLayout.LayoutParams(-2, -2).apply { setMargins(dp(8), 0, 0, 0) })
        browserTitle = label("", 16f, cText, true).apply {
            setPadding(dp(10), 0, dp(6), 0)
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
        }
        toolbarMain.addView(browserTitle, LinearLayout.LayoutParams(0, -2, 1f))
        val themeBtn = smallButton("Tema")
        themeBtn.setOnClickListener { toggleTheme() }
        toolbarMain.addView(themeBtn)
        toolbar.addView(toolbarMain)

        val toolbarActions = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
        }
        val homeBtn = smallButton("Beranda")
        homeBtn.setOnClickListener {
            currentAccount?.let { webStack.lastOrNull()?.loadUrl(serviceOf(it.serviceId).home) }
        }
        toolbarActions.addView(homeBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(0, dp(8), dp(4), 0) })
        val reloadBtn = smallButton("Muat ulang")
        reloadBtn.setOnClickListener { webStack.lastOrNull()?.reload() }
        toolbarActions.addView(reloadBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(dp(4), dp(8), 0, 0) })
        toolbar.addView(toolbarActions)
        browserContainer.addView(toolbar)

        val chipScroll = HorizontalScrollView(this).apply {
            isHorizontalScrollBarEnabled = false
            setBackgroundColor(cPanel)
        }
        chipRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(8), dp(4), dp(8), dp(8))
        }
        chipScroll.addView(chipRow)
        browserContainer.addView(chipScroll)

        progressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100; progress = 0
        }
        browserContainer.addView(progressBar, LinearLayout.LayoutParams(-1, dp(3)))

        webContainer = FrameLayout(this)
        browserContainer.addView(webContainer, LinearLayout.LayoutParams(-1, 0, 1f))
    }

    private fun refreshBrowserHeader() {
        val acc = currentAccount ?: return
        val svc = serviceOf(acc.serviceId)
        browserTitle.text = acc.name
        serviceSticker.text = svc.name
        chipRow.removeAllViews()
        val siblings = accounts.filter { it.serviceId == acc.serviceId && it.deletedAt == null }
        for ((idx, sib) in siblings.withIndex()) {
            val active = sib.id == acc.id
            val chip = Button(this).apply {
                // Chip bernomor persegi untuk ganti akun cepat (setara Ctrl+1/Ctrl+2 di versi Windows)
                text = "${idx + 1}. ${sib.name}"; textSize = 12f; isAllCaps = false
                typeface = Typeface.MONOSPACE
                if (active) setTypeface(typeface, Typeface.BOLD)
                setTextColor(if (active) cAccentText else cText)
                background = GradientDrawable().apply {
                    setColor(if (active) cAccent else cPanel)
                    cornerRadius = dp(4).toFloat(); setStroke(dp(1), if (active) cAccentText else cLine)
                }
                minWidth = 0; minHeight = 0
                minimumHeight = dp(40)
                setPadding(dp(12), dp(9), dp(12), dp(9))
                setOnClickListener { if (!active) openAccount(sib) }
                setOnLongClickListener {
                    showAccountMenu(sib, svc)
                    true
                }
            }
            chipRow.addView(chip, LinearLayout.LayoutParams(-2, -2).apply { setMargins(0, 0, dp(6), 0) })
        }
        val addChip = Button(this).apply {
            text = "+ Tambah"; textSize = 12f; isAllCaps = false
            typeface = Typeface.MONOSPACE
            setTextColor(cText)
            background = GradientDrawable().apply {
                setColor(cPanel); cornerRadius = dp(4).toFloat(); setStroke(dp(2), cAccent)
            }
            minWidth = 0; minHeight = 0
            minimumHeight = dp(40)
            setPadding(dp(12), dp(9), dp(12), dp(9))
            setOnClickListener { showAddAccountDialog(svc) }
        }
        chipRow.addView(addChip)
    }

    private fun showHome() {
        prefs.edit().remove("open_account_id").apply()
        currentAccount = null
        destroyWebViews()
        browserContainer.visibility = View.GONE
        homeContainer.visibility = View.VISIBLE
        buildHome()
    }

    private fun openAccount(acc: Account, restore: Boolean = false) {
        currentAccount = acc
        prefs.edit().putString("open_account_id", acc.id).apply()
        homeContainer.visibility = View.GONE
        browserContainer.visibility = View.VISIBLE
        refreshBrowserHeader()
        destroyWebViews()
        val svc = serviceOf(acc.serviceId)
        val wv = createWebView(acc)
        webStack.add(wv)
        webContainer.addView(wv, FrameLayout.LayoutParams(-1, -1))
        // Selalu lanjutkan dari halaman terakhir akun ini (tersimpan di lastUrl setiap halaman selesai dimuat),
        // supaya berpindah akun tidak menghilangkan progres login/halaman yang sedang dibuka.
        // Sesi login sendiri persisten lewat profil WebView per akun.
        val startUrl = acc.lastUrl ?: svc.home
        wv.loadUrl(startUrl)
    }

    private fun destroyWebViews() {
        for (wv in webStack) {
            (wv.parent as? ViewGroup)?.removeView(wv)
            wv.stopLoading()
            wv.destroy()
        }
        webStack.clear()
        webContainer.removeAllViews()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createWebView(acc: Account): WebView {
        val svc = serviceOf(acc.serviceId)
        val wv = WebView(this)
        if (multiProfile) {
            try {
                val store = ProfileStore.getInstance()
                store.getOrCreateProfile(profileName(acc))
                WebViewCompat.setProfile(wv, profileName(acc))
            } catch (e: Exception) { /* fallback profil default */ }
        }
        with(wv.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            setSupportMultipleWindows(true)
            javaScriptCanOpenWindowsAutomatically = true
            loadWithOverviewMode = true
            useWideViewPort = true
            builtInZoomControls = false
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = true
            allowContentAccess = true
            cacheMode = android.webkit.WebSettings.LOAD_DEFAULT
        }
        val cm: CookieManager = if (multiProfile) {
            try {
                ProfileStore.getInstance().getOrCreateProfile(profileName(acc)).cookieManager
            } catch (e: Exception) {
                CookieManager.getInstance()
            }
        } else CookieManager.getInstance()
        try {
            cm.setAcceptCookie(true)
            cm.setAcceptThirdPartyCookies(wv, true)
        } catch (e: Exception) { /* abaikan */ }

        wv.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url ?: return false
                return handleNavigation(url, svc)
            }

            override fun onPageFinished(view: WebView, url: String?) {
                super.onPageFinished(view, url)
                if (url != null && currentAccount?.id == acc.id) {
                    acc.lastUrl = url
                    saveAccounts()
                }
            }
        }
        wv.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, newProgress: Int) {
                progressBar.progress = newProgress
                progressBar.visibility = if (newProgress >= 100) View.INVISIBLE else View.VISIBLE
            }

            override fun onShowFileChooser(
                webView: WebView,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams
            ): Boolean {
                fileChooserCallback?.onReceiveValue(null)
                fileChooserCallback = filePathCallback
                val intent = try {
                    fileChooserParams.createIntent()
                } catch (e: Exception) {
                    Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE); type = "*/*"
                    }
                }
                if (fileChooserParams.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                }
                return try {
                    startActivityForResult(intent, REQ_FILE_CHOOSER)
                    true
                } catch (e: ActivityNotFoundException) {
                    fileChooserCallback = null
                    false
                }
            }

            override fun onCreateWindow(
                view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: android.os.Message
            ): Boolean {
                val popup = createWebView(acc)
                webStack.add(popup)
                webContainer.addView(popup, FrameLayout.LayoutParams(-1, -1))
                val transport = resultMsg.obj as WebView.WebViewTransport
                transport.webView = popup
                resultMsg.sendToTarget()
                return true
            }

            override fun onCloseWindow(window: WebView) {
                if (webStack.size > 1 && webStack.contains(window)) {
                    webStack.remove(window)
                    webContainer.removeView(window)
                    window.destroy()
                }
            }
        }
        wv.setDownloadListener { url, _, _, _, _ ->
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
            } catch (e: Exception) { /* abaikan */ }
        }
        return wv
    }

    /** true = ditangani di luar / diblokir dari WebView, false = muat di WebView */
    private fun handleNavigation(url: Uri, svc: ServiceDef): Boolean {
        val scheme = url.scheme?.lowercase() ?: return true
        if (scheme == "http" || scheme == "https") {
            val host = url.host?.lowercase() ?: return true
            val allowed = svc.domains.any { d -> host == d || host.endsWith(".$d") }
            if (allowed) return false
            // Domain di luar allowlist (termasuk beacon tracker seperti
            // doubleclick.net / snapchat.com yang muncul saat login):
            // blokir diam-diam, JANGAN diteruskan ke browser eksternal.
            return true
        }
        // Skema lain (intent:, tel:, mailto:, market:, whatsapp:, dll)
        return try {
            val intent = if (scheme == "intent") {
                Intent.parseUri(url.toString(), Intent.URI_INTENT_SCHEME)
            } else {
                Intent(Intent.ACTION_VIEW, url)
            }
            startActivity(intent)
            true
        } catch (e: Exception) {
            true
        }
    }
}
