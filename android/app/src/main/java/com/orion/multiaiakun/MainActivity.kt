package com.orion.multiaiakun

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.text.InputType
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.ProfileStore
import androidx.webkit.WebSettingsCompat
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
    // syncId/serviceSyncId/updatedAt/deletedAt are the sync identity & clock.
    // loginHint/plan/note/favorite are NOT shown in the Android UI, but
    // are stored so a round-trip to web/Windows does not lose data
    // created on another platform. lastUrl stays local, it does not sync.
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
        private const val REQ_IMPORT_WG_CONFIG = 1004
        private const val MAX_SYNC_FILE_BYTES = 1024 * 1024 // 1 MB, SYNC.md §7
        val SERVICES: List<ServiceDef> = listOf(
            ServiceDef(
                "muse", "Muse", "https://muse.ai",
                listOf("muse.ai", "meta.com", "facebook.com", "fb.com", "instagram.com",
                    "accountscenter.meta.com", "fbcdn.net", "fbsbx.com", "meta.ai"),
                Color.rgb(91, 141, 239)
            )
        )
    }

    private lateinit var prefs: SharedPreferences
    private var accounts: MutableList<Account> = mutableListOf()
    private var customServices: MutableList<CustomService> = mutableListOf()
    private var dark: Boolean = false
    private var locale: String = "id"

    // palette (refilled per theme)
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

    // Global proxy (one for all accounts) — see Proxy.kt.
    private lateinit var proxyManager: ProxyManager
    private var pendingConfigInput: EditText? = null
    private var pendingNameInput: EditText? = null
    private var pendingWizardImport: ((String, String) -> Unit)? = null

    private fun serviceOf(id: String): ServiceDef {
        if (id.startsWith("custom-")) {
            val syncId = id.removePrefix("custom-")
            val custom = customServices.firstOrNull { it.syncId == syncId && it.deletedAt == null }
            if (custom != null) {
                val host = try { URI(custom.url).host } catch (e: Exception) { null } ?: custom.url
                return ServiceDef(custom.id, custom.name, custom.url, listOf(host), custom.color)
            }
            // Unknown custom service (e.g. deleted on another device):
            // fall back to the first service, like the old behavior for unknown ids.
            return SERVICES[0]
        }
        // Unknown built-in id (e.g. a service removed from the list):
        // fall back to the first service instead of throwing.
        return SERVICES.firstOrNull { it.id == id } ?: SERVICES[0]
    }

    /** True when the service of this id is still known (built-in or active custom). */
    private fun isKnownService(id: String): Boolean {
        if (SERVICES.any { it.id == id }) return true
        if (id.startsWith("custom-")) {
            val syncId = id.removePrefix("custom-")
            return customServices.any { it.syncId == syncId && it.deletedAt == null }
        }
        return false
    }

    /**
     * Accounts the UI may show: not deleted, and their service is still
     * known. Accounts of removed services stay stored (and keep syncing
     * as tombstones) but are never listed, counted, or opened.
     */
    private fun visibleAccounts(): List<Account> =
        accounts.filter { it.deletedAt == null && isKnownService(it.serviceId) }

    /** All services shown on the home screen: built-in + active custom ones. */
    private fun allServices(): List<ServiceDef> {
        val customs = customServices.filter { it.deletedAt == null }.map { custom ->
            val host = try { URI(custom.url).host } catch (e: Exception) { null } ?: custom.url
            ServiceDef(custom.id, custom.name, custom.url, listOf(host), custom.color)
        }
        return SERVICES + customs
    }

    private fun profileName(acc: Account): String = "ai-${acc.serviceId}-${acc.id}"

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

    // UI language: 'en' | 'id', default 'id' (the language the app shipped
    // with), stored in SharedPreferences next to the theme. Every
    // user-visible string goes through t() (AppStrings).
    private fun t(key: String, vararg pairs: Pair<String, String>): String =
        AppStrings.get(locale, key, *pairs)

    // ---------------- lifecycle ----------------

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // targetSdk 35 = edge-to-edge is mandatory: content is drawn under the status bar.
        // We handle the insets ourselves at the root (see setOnApplyWindowInsetsListener below),
        // so no content ends up hidden under the status/navigation bar.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        prefs = getSharedPreferences("multi_ai_akun", MODE_PRIVATE)
        dark = prefs.getBoolean("dark", false)
        locale = prefs.getString("locale", "id") ?: "id"
        if (locale != "en" && locale != "id") locale = "id"
        applyPalette()
        loadAccounts()
        loadCustomServices()
        // Apply the active proxy preset before any account page loads.
        // Engine start blocks, so it runs on a background thread; if it
        // fails, fall back to direct and say so (never fake a tunnel).
        proxyManager = ProxyManager(this)
        proxyManager.load(prefs)
        if (proxyManager.activePreset() != null) {
            Thread {
                try {
                    proxyManager.applyActive()
                    runOnUiThread { webStack.forEach { it.reload() } }
                } catch (e: Exception) {
                    proxyManager.setActive(null)
                    proxyManager.save(prefs)
                    runOnUiThread {
                        Toast.makeText(
                            this,
                            t("proxy.applyFailed", "error" to (e.message ?: "")),
                            Toast.LENGTH_LONG
                        ).show()
                        buildHome()
                    }
                }
            }.start()
        }
        multiProfile = try {
            WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)
        } catch (e: Exception) {
            false
        }

        root = FrameLayout(this)
        root.setBackgroundColor(cBg)
        // Pad the root by the status bar + navigation bar + cutout,
        // so the toolbar/buttons always start BELOW the status bar and stay clickable.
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
                .setTitle(t("webview.updateTitle"))
                .setMessage(t("webview.updateMessage"))
                .setPositiveButton(t("webview.openStore")) { _, _ ->
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.webview")))
                    } catch (e: ActivityNotFoundException) {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.webview")))
                    }
                }
                .setNegativeButton(t("webview.later"), null)
                .show()
        }

        // Restore the last opened account (e.g. after a theme change)
        val lastOpen = prefs.getString("open_account_id", null)
        if (lastOpen != null) {
            accounts.firstOrNull { it.id == lastOpen && isKnownService(it.serviceId) && it.deletedAt == null }?.let { openAccount(it, restore = true) }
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
                    Toast.makeText(this, t("sync.exported"), Toast.LENGTH_SHORT).show()
                } catch (e: Exception) {
                    Toast.makeText(this, t("sync.exportFailed"), Toast.LENGTH_SHORT).show()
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
        if (requestCode == REQ_IMPORT_WG_CONFIG) {
            val uri = data?.data
            if (resultCode == RESULT_OK && uri != null) {
                try {
                    val text = contentResolver.openInputStream(uri)?.bufferedReader()?.readText() ?: ""
                    val wizardCallback = pendingWizardImport
                    pendingWizardImport = null
                    if (wizardCallback != null) {
                        val fileName = uri.lastPathSegment?.substringAfterLast('/') ?: ""
                        wizardCallback(fileName, text)
                        return
                    }
                    pendingConfigInput?.setText(text)
                    val nameInput = pendingNameInput
                    if (nameInput != null && nameInput.text.toString().isBlank()) {
                        val fileName = uri.lastPathSegment?.substringAfterLast('/') ?: ""
                        nameInput.setText(fileName.removeSuffix(".conf").removeSuffix(".txt").take(60))
                    }
                } catch (e: Exception) {
                    Toast.makeText(this, t("proxy.readFailed"), Toast.LENGTH_SHORT).show()
                }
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
        // Kill the WireGuard engine / relay with the activity. Theme and
        // locale toggles recreate() the activity, so the engine restarts
        // in onCreate via applyActive() — a brief tunnel drop, same as
        // the WebView reload recreate already causes.
        if (::proxyManager.isInitialized) proxyManager.shutdown()
        destroyWebViews()
        super.onDestroy()
    }

    // ---------------- theme & small components ----------------

    private fun applyPalette() {
        // Control Deck v2 tokens (web/client/src/theme.css): ink #101014 on
        // paper #F4F1E8, signal yellow #FFD02E the only action color.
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
        // The area behind the status bar (edge-to-edge) follows the background color, not the default black.
        window.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(cBg))
        // Status bar icons contrast with the theme background.
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }
    }

    // Control Deck v2: hard offset shadow only (no blur/glow/gradient).
    // In native UI, the offset is an ink-colored layer behind the
    // panel (LayerDrawable), NOT elevation — so there is no blur.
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

    // Service card top rule (v2): 5dp brand-color strip, top corners
    // follow the panel radius. Brand appears only here + the identity box.
    private fun topRuleBg(color: Int, radiusDp: Int = 14): GradientDrawable = GradientDrawable().apply {
        setColor(color)
        val r = dp(radiusDp).toFloat()
        cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f)
    }

    // v2 typography: heavy display + mono for numbers/labels. Uses
    // system typefaces that are already available (sans-serif-black / monospace), no new fonts.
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
        // v2: hard offset button (radius 6, offset 2dp); when pressed the offset
        // disappears as if the button "sinks in" — no animation/elevation blur.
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

    private fun toggleLocale() {
        locale = if (locale == "id") "en" else "id"
        prefs.edit().putString("locale", locale).apply()
        // Same pattern as toggleTheme: recreate rebuilds the whole UI in the
        // new language immediately (and restores the open account).
        recreate()
    }

    // ---------------- account data ----------------

    private fun loadAccounts() {
        accounts.clear()
        val raw = prefs.getString("accounts_json", "[]") ?: "[]"
        var migrated = false
        try {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                // Sync v1 migration (§8): old records without syncId/updatedAt
                // get a new UUID + migration time, without changing id/lastUrl/profile.
                var syncId = if (o.has("syncId") && !o.isNull("syncId")) o.optString("syncId", "") else ""
                var updatedAt = if (o.has("updatedAt") && !o.isNull("updatedAt")) o.optString("updatedAt", "") else ""
                if (syncId.isBlank()) { syncId = newSyncId(); migrated = true }
                if (updatedAt.isBlank()) { updatedAt = nowIso(); migrated = true }
                val serviceId = o.getString("serviceId")
                var serviceSyncId: String? = if (o.has("serviceSyncId") && !o.isNull("serviceSyncId")) o.optString("serviceSyncId", "") else null
                if (serviceSyncId.isNullOrBlank()) {
                    // Derive from the local "custom-<syncId>" key when the field is missing.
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
            // corrupt data -> start empty
        }
        if (migrated) saveAccounts()
    }

    private fun saveAccounts() {
        val arr = JSONArray()
        for (a in accounts) {
            val o = JSONObject()
            o.put("id", a.id); o.put("serviceId", a.serviceId); o.put("name", a.name)
            if (a.lastUrl != null) o.put("lastUrl", a.lastUrl)
            // Sync fields (including tombstones: deleted accounts stay stored
            // with deletedAt so they are exported too, SYNC.md §6 rule 9).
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
            // corrupt data -> start empty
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
            Toast.makeText(this, t("sync.noStorageApp"), Toast.LENGTH_SHORT).show()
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
            Toast.makeText(this, t("sync.noPickerApp"), Toast.LENGTH_SHORT).show()
        }
    }

    private fun importSyncFile(uri: Uri) {
        val bytes: ByteArray = try {
            contentResolver.openInputStream(uri)?.use { it.readBytes() }
                ?: run { Toast.makeText(this, t("sync.readFailed"), Toast.LENGTH_SHORT).show(); return }
        } catch (e: Exception) {
            Toast.makeText(this, t("sync.readFailed"), Toast.LENGTH_SHORT).show()
            return
        }
        if (bytes.size > MAX_SYNC_FILE_BYTES) {
            Toast.makeText(this, t("sync.tooLarge"), Toast.LENGTH_LONG).show()
            return
        }
        val root: JSONObject = try {
            JSONObject(String(bytes, Charsets.UTF_8))
        } catch (e: Exception) {
            Toast.makeText(this, t("sync.invalidNotJson"), Toast.LENGTH_LONG).show()
            return
        }
        val errors = validateSyncPayload(root)
        if (errors.isNotEmpty()) {
            Toast.makeText(this, t("sync.invalidWithErrors", "errors" to errors.joinToString("; ") { code -> t("sync.err.$code") }), Toast.LENGTH_LONG).show()
            return
        }
        val summary = mergeSyncPayload(accounts, customServices, root)
        saveAccounts()
        saveCustomServices()
        // Delete the WebView profile of accounts that newly became tombstones in this merge.
        if (multiProfile) {
            for (id in summary.purgedAccountIds) {
                val acc = accounts.firstOrNull { it.id == id } ?: continue
                try {
                    ProfileStore.getInstance().deleteProfile(profileName(acc))
                } catch (e: Exception) { /* ignore */ }
            }
        }
        // The merge replaces list entries with new copies, so check the status of the
        // currently open account via the list (not via the old reference).
        val currentInList = currentAccount?.let { cur -> accounts.firstOrNull { it.id == cur.id } }
        if (currentInList?.deletedAt != null) showHome() else buildHome()
        AlertDialog.Builder(this)
            .setTitle(t("sync.importTitle"))
            .setMessage(
                t(
                    "sync.importSummary",
                    "added" to summary.added.toString(),
                    "updated" to summary.updated.toString(),
                    "deleted" to summary.deleted.toString(),
                    "conflicts" to summary.conflicts.toString(),
                    "skipped" to summary.skipped.toString(),
                    "servicesAdded" to summary.servicesAdded.toString(),
                    "servicesUpdated" to summary.servicesUpdated.toString(),
                    "servicesDeleted" to summary.servicesDeleted.toString()
                )
            )
            .setPositiveButton(t("sync.ok"), null)
            .show()
    }

    // ---------------- Control Deck v2: home screen pieces ----------------

    // Ledger Line (v2): 3 stat cells — total accounts, total services, favorites.
    // The first cell is filled with accent yellow; numbers use bold mono.
    private fun ledgerView(): View {
        val live = visibleAccounts()
        val stats = listOf(
            Triple(live.size.toString(), t("ledger.accounts"), true),
            Triple(allServices().size.toString(), t("ledger.services"), false),
            Triple(live.count { it.favorite }.toString(), t("ledger.favorites"), false)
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

    // Marquee Band (v2): service-name strip. On Android it is simplified to
    // a static strip that scrolls horizontally — no marquee animation.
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

    // The Breakout (v2): favorite accounts as an inverted dark band
    // ("Main switch"). Null when there are no favorite accounts yet.
    private fun favoritesBand(): View? {
        val favs = visibleAccounts().filter { it.favorite }
        if (favs.isEmpty()) return null
        val band = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = rectBg(cSurfaceInvert, 14, cSurfaceInvert, 0)
            setPadding(dp(14), dp(12), dp(14), dp(12))
        }
        band.addView(mono(t("fav.band"), 12f, cAccent, true).apply { letterSpacing = 0.12f })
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
            val openBtn = smallButton(t("account.open"), primary = true)
            openBtn.setOnClickListener { openAccount(acc) }
            row.addView(openBtn)
            band.addView(row)
        }
        return band
    }

    private fun showPickServiceDialog() {
        val svcs = allServices()
        AlertDialog.Builder(this)
            .setTitle(t("add.pickService"))
            .setItems(svcs.map { it.name }.toTypedArray()) { _, which -> showAddAccountDialog(svcs[which]) }
            .setNegativeButton(t("common.cancel"), null)
            .show()
    }

    // Bottom-sheet dialog (v2: phone dialogs appear as a bottom sheet).
    // No new dependency: a plain Dialog with gravity BOTTOM + 14dp top corners.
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
        val cancelBtn = smallButton(t("common.cancel"))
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

    // ---------------- home screen ----------------

    private fun buildHome() {
        homeContainer.removeAllViews()
        homeContainer.setBackgroundColor(cBg)

        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(8))
        }
        val titleBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        titleBox.addView(mono("CONTROL DECK", 11f, cMuted, true).apply { letterSpacing = 0.14f })
        titleBox.addView(label("Omni Gate", 28f, cText, true).apply { typeface = displayTypeface() })
        titleBox.addView(label(t("app.tagline"), 14f, cMuted))
        header.addView(titleBox, LinearLayout.LayoutParams(0, -2, 1f))
        val themeBtn = smallButton(t(if (dark) "theme.light" else "theme.dark"))
        themeBtn.setOnClickListener { toggleTheme() }
        header.addView(themeBtn)
        val langBtn = smallButton(t("lang.button"))
        langBtn.setOnClickListener { toggleLocale() }
        header.addView(langBtn)
        homeContainer.addView(header)

        // Sync row (below the header, near the Theme button).
        val syncRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(16), dp(4), dp(16), dp(4))
        }
        val exportBtn = smallButton(t("export.title"))
        exportBtn.setOnClickListener { exportSync() }
        syncRow.addView(exportBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(0, 0, dp(4), 0) })
        val importBtn = smallButton(t("import.title"))
        importBtn.setOnClickListener { importSync() }
        syncRow.addView(importBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(dp(4), 0, 0, 0) })
        homeContainer.addView(syncRow)

        // Proxy row: one proxy for all accounts; button shows the active
        // preset (accent when a proxy is on, plain when direct).
        val proxyRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(16), dp(4), dp(16), dp(4))
        }
        val activeProxy = proxyManager.activePreset()
        val proxyBtn = smallButton(
            t("proxy.button", "name" to (activeProxy?.name ?: t("proxy.directName"))),
            primary = activeProxy != null
        )
        proxyBtn.setOnClickListener { showProxyDialog() }
        proxyRow.addView(proxyBtn, LinearLayout.LayoutParams(-1, -2))
        homeContainer.addView(proxyRow)

        // Control Deck v2: stat ledger, service strip, favorites band,
        // prominent add-account button. (No filter chips: the app is
        // Muse-only, so there is nothing to filter.)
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
        val addMainBtn = smallButton(t("home.addAccount"), primary = true)
        // Muse-only: with a single service there is nothing to pick —
        // go straight to the add dialog. The picker survives only for
        // the case where custom services (via sync import) exist too.
        addMainBtn.setOnClickListener {
            val svcs = allServices()
            if (svcs.size == 1) showAddAccountDialog(svcs[0]) else showPickServiceDialog()
        }
        addWrap.addView(addMainBtn, LinearLayout.LayoutParams(-1, -2))
        homeContainer.addView(addWrap)

        if (!multiProfile) {
            val warn = label(t("home.webviewWarning"), 12f, cDanger)
            warn.setPadding(dp(16), dp(4), dp(16), dp(8))
            homeContainer.addView(warn)
        }

        val scroll = ScrollView(this)
        val list = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12), dp(4), dp(12), dp(16))
        }

        // v2: 1 full-width column on phones; one card per service.
        val visibleServices = allServices()
        for (svc in visibleServices) {
            val card = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                background = panelBg()
            }
            val cardParams = LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(6), 0, dp(6)) }
            // Brand-color top rule (v2): the card's only brand accent.
            val rule = View(this).apply { background = topRuleBg(svc.color) }
            card.addView(rule, LinearLayout.LayoutParams(-1, dp(5)).apply { setMargins(0, 0, dp(4), 0) })
            val body = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(14), dp(12), dp(14), dp(12))
            }
            card.addView(body)

            // Tombstones (deletedAt != null) are not shown.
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
            // Sticker Tag (v2): account count, yellow tag tilted -2 degrees.
            val countTag = TextView(this).apply {
                text = t("service.count", "n" to svcAccounts.size.toString()); textSize = 11f; setTextColor(cAccentText)
                typeface = Typeface.MONOSPACE; setTypeface(typeface, Typeface.BOLD)
                gravity = Gravity.CENTER
                background = rectBg(cAccent, 6, cAccentText, 2)
                rotation = -2f
                setPadding(dp(8), dp(4), dp(8), dp(4))
            }
            head.addView(countTag, LinearLayout.LayoutParams(-2, -2).apply { setMargins(0, 0, dp(8), 0) })
            val addBtn = smallButton(t("home.addAccountService"), primary = true)
            addBtn.setOnClickListener { showAddAccountDialog(svc) }
            head.addView(addBtn)
            body.addView(head)

            if (svcAccounts.isEmpty()) {
                val empty = label(t("home.emptyService"), 14f, cMuted)
                empty.setPadding(0, dp(10), 0, dp(2))
                body.addView(empty)
            } else {
                for ((rowIdx, acc) in svcAccounts.withIndex()) {
                    body.addView(accountRow(acc, svc, rowIdx + 1))
                }
            }
            list.addView(card, cardParams)
        }

        val disc = label(t("home.disclaimer"), 12f, cMuted)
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
        // Service-color left rail (Ledger Line) + yellow mono number badge (Numbered Steps)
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
        val subLabel = label(if (sub != null) t("account.lastOpened", "host" to sub) else t("account.neverOpened"), 12f, cMuted)
        subLabel.typeface = Typeface.MONOSPACE
        box.addView(subLabel)
        row.addView(box, LinearLayout.LayoutParams(0, -2, 1f))
        val openBtn = smallButton(t("account.open"), primary = true)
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
        val items = arrayOf(t("account.open"), t("account.rename"), t("account.delete"))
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
        // A single name column, prefilled with the next default label: "Account 1", "Account 2", ...
        val nextNum = accounts.count { it.serviceId == svc.id && it.deletedAt == null } + 1
        val input = EditText(this).apply {
            setText(t("add.defaultName", "n" to nextNum.toString()))
            setSelectAllOnFocus(true)
            hint = t("add.hint")
            setTextColor(cText)
            setHintTextColor(cMuted)
            background = rectBg(cPanel, 6, cLine, 1)
            setPadding(dp(12), dp(10), dp(12), dp(10))
        }
        showBottomSheet(t("add.title", "service" to svc.name), input, t("add.ok")) {
            val name = input.text.toString().trim().ifEmpty { t("add.defaultName", "n" to nextNum.toString()) }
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
                } catch (e: Exception) { /* profile is created when first opened */ }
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
        showBottomSheet(t("rename.title"), input, t("rename.ok")) {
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
            .setTitle(t("delete.title", "name" to acc.name))
            .setMessage(t("delete.message", "service" to svc.name))
            .setPositiveButton(t("delete.ok")) { _, _ ->
                if (currentAccount?.id == acc.id) {
                    showHome()
                }
                // Sync v1 soft-delete: becomes a tombstone (stays stored so
                // the deletion is exported), the WebView profile is still deleted.
                val now = nowIso()
                acc.deletedAt = now
                acc.updatedAt = now
                saveAccounts()
                if (multiProfile) {
                    try {
                        ProfileStore.getInstance().deleteProfile(profileName(acc))
                    } catch (e: Exception) { /* ignore */ }
                }
                buildHome()
                Toast.makeText(this, t("account.deleted"), Toast.LENGTH_SHORT).show()
            }
            .setNegativeButton(t("common.cancel"), null)
            .show()
    }

    // ---------------- global proxy (one for all accounts) ----------------

    private fun reloadWebViews() {
        webStack.forEach { try { it.reload() } catch (e: Exception) { /* gone */ } }
    }

    /**
     * Activate a preset (null = direct) on a background thread; engine
     * start blocks. On failure ProxyManager reverts to the previous
     * route and onDone receives the error message.
     */
    private fun activateProxy(id: String?, onDone: (String?) -> Unit) {
        Thread {
            var error: String? = null
            try {
                proxyManager.setActive(id)
            } catch (e: Exception) {
                error = e.message ?: e.toString()
            }
            proxyManager.save(prefs)
            runOnUiThread {
                reloadWebViews()
                buildHome()
                onDone(error)
            }
        }.start()
    }

    private fun showProxyDialog() {
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(8), dp(16), dp(8))
        }
        val scroll = ScrollView(this).apply { addView(container) }
        val dialog = AlertDialog.Builder(this)
            .setTitle(t("proxy.title"))
            .setView(scroll)
            .setNegativeButton(t("proxy.close"), null)
            .create()

        fun render(error: String?) {
            container.removeAllViews()
            container.addView(label(t("proxy.sub"), 13f, cMuted).apply {
                setPadding(0, 0, 0, dp(10))
            })
            if (error != null) {
                container.addView(label(error, 13f, cDanger).apply {
                    setPadding(0, 0, 0, dp(10))
                })
            }
            fun row(name: String, sub: String, active: Boolean, preset: ProxyPreset?) {
                val item = LinearLayout(this).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                    background = if (active) rectBg(cSurfaceAlt, 10, cAccent, 2)
                        else rectBg(cPanel, 10, cLine, 1)
                    setPadding(dp(12), dp(10), dp(12), dp(10))
                    isClickable = true
                    setOnClickListener {
                        activateProxy(preset?.id) { err -> render(err) }
                    }
                }
                val meta = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
                meta.addView(label(name, 15f, cText, true))
                meta.addView(mono(sub, 11f, cMuted))
                item.addView(meta, LinearLayout.LayoutParams(0, -2, 1f))
                if (preset != null) {
                    val editBtn = smallButton(t("proxy.edit"))
                    editBtn.setOnClickListener { showProxyFormDialog(preset) { render(null) } }
                    item.addView(editBtn)
                    val delBtn = smallButton(t("delete.ok"))
                    delBtn.setOnClickListener {
                        val wasActive = proxyManager.activeId == preset.id
                        proxyManager.presets.removeAll { it.id == preset.id }
                        if (wasActive) {
                            activateProxy(null) { err -> render(err) }
                        } else {
                            proxyManager.save(prefs)
                            render(null)
                        }
                    }
                    item.addView(delBtn.apply {
                        (layoutParams as? LinearLayout.LayoutParams)?.setMargins(dp(6), 0, 0, 0)
                    })
                }
                container.addView(item, LinearLayout.LayoutParams(-1, -2).apply {
                    setMargins(0, 0, 0, dp(8))
                })
            }
            row(t("proxy.direct"), t("proxy.directSub"), proxyManager.activeId == null, null)
            for (preset in proxyManager.presets) {
                row(preset.name, preset.subLabel(), preset.id == proxyManager.activeId, preset)
            }
            if (proxyManager.presets.isEmpty()) {
                container.addView(label(t("proxy.empty"), 13f, cMuted).apply {
                    setPadding(0, dp(2), 0, dp(10))
                })
            }
            val warpResult = label("", 13f, cMuted).apply { setPadding(0, 0, 0, dp(8)) }
            val warpBtn = smallButton(t("warp.connect"), primary = true)
            warpBtn.setOnClickListener {
                warpResult.text = t("warp.connecting")
                Thread {
                    val text = try {
                        val preset = proxyManager.warpConnect(prefs)
                        try {
                            t("warp.done", "ip" to proxyManager.testPreset(preset))
                        } catch (e: Exception) {
                            t("warp.doneNoIp", "error" to (e.message ?: ""))
                        }
                    } catch (e: Exception) {
                        t("warp.failed", "error" to (e.message ?: ""))
                    }
                    runOnUiThread {
                        warpResult.text = text
                        reloadWebViews()
                        buildHome()
                        render(null)
                        // render() rebuilt the container; re-show the result on top.
                        container.addView(label(text, 13f, cMuted).apply {
                            setPadding(0, 0, 0, dp(8))
                        }, 0)
                    }
                }.start()
            }
            container.addView(warpBtn, LinearLayout.LayoutParams(-1, -2).apply {
                setMargins(0, 0, 0, dp(8))
            })
            container.addView(warpResult)
            val wizardBtn = smallButton(t("wizard.open"))
            wizardBtn.setOnClickListener { showProxyWizardDialog { render(null) } }
            container.addView(wizardBtn, LinearLayout.LayoutParams(-1, -2).apply {
                setMargins(0, 0, 0, dp(8))
            })
            val addBtn = smallButton(t("proxy.add"))
            addBtn.setOnClickListener { showProxyFormDialog(null) { render(null) } }
            container.addView(addBtn, LinearLayout.LayoutParams(-1, -2))
        }
        render(null)
        dialog.show()
    }

    /**
     * One-time free-VPN setup wizard: Proton account -> download .conf ->
     * import here, which saves the preset, activates it, and verifies the
     * exit IP. After this, connecting is one tap on the preset.
     */
    private fun showProxyWizardDialog(onDone: () -> Unit) {
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(8), dp(16), dp(8))
        }
        val resultLabel = label("", 13f, cMuted).apply { setPadding(0, dp(10), 0, 0) }

        fun step(title: String, text: String, btnText: String, primary: Boolean, action: () -> Unit) {
            val box = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                background = rectBg(cPanel, 10, cLine, 1)
                setPadding(dp(12), dp(10), dp(12), dp(10))
            }
            box.addView(label(title, 14f, cText, true))
            box.addView(label(text, 13f, cMuted).apply { setPadding(0, dp(2), 0, dp(8)) })
            val btn = smallButton(btnText, primary = primary)
            btn.setOnClickListener { action() }
            box.addView(btn, LinearLayout.LayoutParams(-1, -2))
            container.addView(box, LinearLayout.LayoutParams(-1, -2).apply {
                setMargins(0, 0, 0, dp(8))
            })
        }
        fun openUrl(url: String) {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
            } catch (e: ActivityNotFoundException) {
                Toast.makeText(this, t("proxy.noFilePicker"), Toast.LENGTH_SHORT).show()
            }
        }

        container.addView(label(t("wizard.intro"), 13f, cMuted).apply {
            setPadding(0, 0, 0, dp(10))
        })
        step(t("wizard.step1Title"), t("wizard.step1Text"), t("wizard.step1Btn"), false) {
            openUrl("https://protonvpn.com/free-vpn")
        }
        step(t("wizard.step2Title"), t("wizard.step2Text"), t("wizard.inAppBtn"), true) {
            showProtonInAppDialog { text ->
                resultLabel.text = text
                onDone()
            }
        }
        val externalBtn = smallButton(t("wizard.step2Btn"))
        externalBtn.setOnClickListener { openUrl("https://account.protonvpn.com/downloads") }
        container.addView(externalBtn, LinearLayout.LayoutParams(-1, -2).apply {
            setMargins(0, 0, 0, dp(8))
        })
        step(t("wizard.step3Title"), t("wizard.step3Text"), t("wizard.step3Btn"), true) {
            pendingWizardImport = { fileName, configText ->
                val config = configText.trim()
                if (!wireguardConfigOk(config)) {
                    resultLabel.text = t("proxy.invalidConfig")
                } else {
                    resultLabel.text = t("wizard.connecting")
                    val preset = ProxyPreset(
                        id = System.currentTimeMillis().toString(36) +
                            (0..5).map { "abcdefghijklmnopqrstuvwxyz0123456789".random() }.joinToString(""),
                        name = fileName.removeSuffix(".conf").removeSuffix(".txt").take(60)
                            .ifBlank { "WireGuard" },
                        type = "wireguard", config = config,
                        endpoint = wireguardEndpoint(config)
                    )
                    proxyManager.presets.add(preset)
                    proxyManager.save(prefs)
                    Thread {
                        var text: String
                        try {
                            proxyManager.setActive(preset.id)
                            proxyManager.save(prefs)
                            text = try {
                                t("wizard.done", "ip" to proxyManager.testPreset(preset))
                            } catch (e: Exception) {
                                t("wizard.doneNoIp", "error" to (e.message ?: ""))
                            }
                        } catch (e: Exception) {
                            proxyManager.save(prefs)
                            text = t("proxy.wireguardFailed", "error" to (e.message ?: ""))
                        }
                        runOnUiThread {
                            resultLabel.text = text
                            reloadWebViews()
                            buildHome()
                            onDone()
                        }
                    }.start()
                }
            }
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "*/*"
            }
            try {
                startActivityForResult(intent, REQ_IMPORT_WG_CONFIG)
            } catch (e: ActivityNotFoundException) {
                pendingWizardImport = null
                Toast.makeText(this, t("proxy.noFilePicker"), Toast.LENGTH_SHORT).show()
            }
        }
        container.addView(resultLabel)

        val scroll = ScrollView(this).apply { addView(container) }
        AlertDialog.Builder(this)
            .setTitle(t("wizard.title"))
            .setView(scroll)
            .setNegativeButton(t("wizard.back"), null)
            .show()
    }

    /**
     * In-app Proton setup: Proton's pages in a WebView dialog; the .conf
     * download (blob or http) is captured, saved as a preset, activated,
     * and verified — no external browser, no file hunting.
     */
    private fun showProtonInAppDialog(onResult: (String) -> Unit) {
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12), dp(8), dp(12), dp(8))
        }
        container.addView(label(t("wizard.inAppWaiting"), 13f, cMuted).apply {
            setPadding(0, 0, 0, dp(8))
        })
        val webView = WebView(this)
        container.addView(webView, LinearLayout.LayoutParams(-1, dp(520)))

        var finished = false
        lateinit var dialog: AlertDialog
        fun handleConfig(fileName: String, configText: String) {
            if (finished) return
            val config = configText.trim()
            if (!wireguardConfigOk(config)) return // not a config; keep waiting
            finished = true
            val preset = ProxyPreset(
                id = System.currentTimeMillis().toString(36) +
                    (0..5).map { "abcdefghijklmnopqrstuvwxyz0123456789".random() }.joinToString(""),
                name = fileName.removeSuffix(".conf").removeSuffix(".txt").take(60)
                    .ifBlank { "Proton VPN" },
                type = "wireguard", config = config,
                endpoint = wireguardEndpoint(config)
            )
            proxyManager.presets.add(preset)
            proxyManager.save(prefs)
            Thread {
                val text = try {
                    proxyManager.setActive(preset.id)
                    proxyManager.save(prefs)
                    try {
                        t("wizard.done", "ip" to proxyManager.testPreset(preset))
                    } catch (e: Exception) {
                        t("wizard.doneNoIp", "error" to (e.message ?: ""))
                    }
                } catch (e: Exception) {
                    proxyManager.save(prefs)
                    t("proxy.wireguardFailed", "error" to (e.message ?: ""))
                }
                runOnUiThread {
                    reloadWebViews()
                    buildHome()
                    dialog.dismiss()
                    onResult(text)
                }
            }.start()
        }

        val bridge = object {
            @JavascriptInterface
            fun onConfigDownloaded(name: String, text: String) {
                runOnUiThread { handleConfig(name, text) }
            }
        }
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)
        webView.addJavascriptInterface(bridge, "OmniGateBridge")
        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                // Capture blob/data .conf downloads Proton generates in-page.
                view?.evaluateJavascript(
                    """
                    (function() {
                      if (window.__omniGateHook) return;
                      window.__omniGateHook = true;
                      document.addEventListener('click', function(e) {
                        var a = e.target.closest ? e.target.closest('a[download]') : null;
                        if (!a || !a.href) return;
                        if (a.href.indexOf('blob:') === 0 || a.href.indexOf('data:') === 0) {
                          e.preventDefault();
                          fetch(a.href).then(function(r) { return r.text(); })
                            .then(function(t) {
                              OmniGateBridge.onConfigDownloaded(a.download || 'proton.conf', t);
                            });
                        }
                      }, true);
                    })();
                    """.trimIndent(), null
                )
            }
        }
        webView.setDownloadListener { url, _, contentDisposition, _, _ ->
            val fileName = URLUtil.guessFileName(url, contentDisposition, null)
            Thread {
                try {
                    val conn = java.net.URL(url).openConnection() as java.net.HttpURLConnection
                    val cookies = CookieManager.getInstance().getCookie(url)
                    if (!cookies.isNullOrBlank()) conn.setRequestProperty("Cookie", cookies)
                    val text = conn.inputStream.bufferedReader().readText()
                    runOnUiThread { handleConfig(fileName, text) }
                } catch (e: Exception) { /* not capturable; user can import manually */ }
            }.start()
        }
        dialog = AlertDialog.Builder(this)
            .setTitle(t("wizard.title"))
            .setView(container)
            .setNegativeButton(t("wizard.back")) { _, _ ->
                if (!finished) onResult(t("wizard.inAppClosed"))
            }
            .setOnDismissListener {
                try { webView.destroy() } catch (e: Exception) { /* gone */ }
            }
            .create()
        dialog.show()
        webView.loadUrl("https://account.protonvpn.com/downloads")
    }

    private fun showProxyFormDialog(existing: ProxyPreset?, onSaved: () -> Unit) {
        val types = listOf("socks5", "http", "https", "wireguard")
        val typeLabels = listOf("SOCKS5", "HTTP", "HTTPS", "WireGuard")
        val form = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(8), dp(16), dp(8))
        }
        fun fieldLabel(text: String): TextView = label(text, 12f, cMuted, true).apply {
            setPadding(0, dp(8), 0, dp(2))
        }
        fun textField(value: String, hint: String = "", inputType: Int = InputType.TYPE_CLASS_TEXT): EditText =
            EditText(this).apply {
                setText(value)
                this.hint = hint
                this.inputType = inputType
                textSize = 14f
                setTextColor(cText)
                background = rectBg(cPanel, 8, cLine, 1)
                setPadding(dp(10), dp(10), dp(10), dp(10))
            }

        form.addView(fieldLabel(t("proxy.name")))
        val nameInput = textField(existing?.name ?: "", t("proxy.namePlaceholder"))
        form.addView(nameInput)
        form.addView(fieldLabel(t("proxy.type")))
        val typeSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, typeLabels)
            setSelection(types.indexOf(existing?.type ?: "socks5").coerceAtLeast(0))
            background = rectBg(cPanel, 8, cLine, 1)
        }
        form.addView(typeSpinner)

        val endpointFields = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        endpointFields.addView(fieldLabel(t("proxy.host")))
        val hostInput = textField(existing?.host ?: "", "proxy.example.com")
        endpointFields.addView(hostInput)
        endpointFields.addView(fieldLabel(t("proxy.port")))
        val portInput = textField(
            if (existing != null && existing.port > 0) existing.port.toString() else "",
            "", InputType.TYPE_CLASS_NUMBER
        )
        endpointFields.addView(portInput)
        endpointFields.addView(fieldLabel(t("proxy.username")))
        val userInput = textField(existing?.username ?: "")
        endpointFields.addView(userInput)
        endpointFields.addView(fieldLabel(t("proxy.password")))
        val passInput = textField(
            existing?.password ?: "", "",
            InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        )
        endpointFields.addView(passInput)
        form.addView(endpointFields)

        val wgFields = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        wgFields.addView(fieldLabel(t("proxy.config")))
        val configInput = textField(
            existing?.config ?: "", t("proxy.configPlaceholder"),
            InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
        ).apply {
            minLines = 6
            maxLines = 10
            gravity = Gravity.TOP
            typeface = Typeface.MONOSPACE
            textSize = 12f
        }
        wgFields.addView(configInput)
        val importBtn = smallButton(t("proxy.importConfig"))
        importBtn.setOnClickListener {
            pendingConfigInput = configInput
            pendingNameInput = nameInput
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "*/*"
            }
            try {
                startActivityForResult(intent, REQ_IMPORT_WG_CONFIG)
            } catch (e: ActivityNotFoundException) {
                Toast.makeText(this, t("proxy.noFilePicker"), Toast.LENGTH_SHORT).show()
            }
        }
        wgFields.addView(importBtn, LinearLayout.LayoutParams(-1, -2).apply {
            setMargins(0, dp(8), 0, 0)
        })
        form.addView(wgFields)

        fun syncFields() {
            val wg = types[typeSpinner.selectedItemPosition] == "wireguard"
            wgFields.visibility = if (wg) View.VISIBLE else View.GONE
            endpointFields.visibility = if (wg) View.GONE else View.VISIBLE
        }
        typeSpinner.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) = syncFields()
            override fun onNothingSelected(parent: AdapterView<*>?) = syncFields()
        }
        syncFields()

        val resultLabel = label("", 13f, cMuted).apply { setPadding(0, dp(10), 0, 0) }
        form.addView(resultLabel)

        fun formPreset(): Pair<ProxyPreset?, String?> {
            val type = types[typeSpinner.selectedItemPosition]
            val id = existing?.id ?: (System.currentTimeMillis().toString(36) +
                (0..5).map { "abcdefghijklmnopqrstuvwxyz0123456789".random() }.joinToString(""))
            if (type == "wireguard") {
                val config = configInput.text.toString().trim()
                if (!wireguardConfigOk(config)) return null to t("proxy.invalidConfig")
                return ProxyPreset(
                    id = id,
                    name = nameInput.text.toString().trim().take(60).ifBlank { "WireGuard" },
                    type = type, config = config, endpoint = wireguardEndpoint(config)
                ) to null
            }
            var host = hostInput.text.toString().trim()
            host = host.replace(Regex("^[a-z][a-z0-9+.-]*://", RegexOption.IGNORE_CASE), "")
                .substringBefore('/').trim()
            if (host.contains('@')) host = host.substringAfterLast('@')
            var port = portInput.text.toString().trim().toIntOrNull()
            val hostPort = Regex("^(.+):(\\d{1,5})$").find(host)
            if (hostPort != null && !hostPort.groupValues[1].contains(':') && port == null) {
                host = hostPort.groupValues[1]
                port = hostPort.groupValues[2].toIntOrNull()
            }
            if (host.isBlank()) return null to t("proxy.invalidHost")
            if (port == null || port !in 1..65535) return null to t("proxy.invalidPort")
            return ProxyPreset(
                id = id,
                name = nameInput.text.toString().trim().take(60).ifBlank { host },
                type = type, host = host, port = port,
                username = userInput.text.toString(),
                password = passInput.text.toString()
            ) to null
        }

        val scroll = ScrollView(this).apply { addView(form) }
        val dialog = AlertDialog.Builder(this)
            .setTitle(t(if (existing == null) "proxy.formAddTitle" else "proxy.formEditTitle"))
            .setView(scroll)
            .setNegativeButton(t("common.cancel"), null)
            .setNeutralButton(t("proxy.test"), null)
            .setPositiveButton(t("proxy.save"), null)
            .create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener {
                val (preset, error) = formPreset()
                if (preset == null) {
                    resultLabel.text = error ?: ""
                    return@setOnClickListener
                }
                resultLabel.text = t("proxy.testing")
                Thread {
                    val text = try {
                        t("proxy.testOk", "ip" to proxyManager.testPreset(preset))
                    } catch (e: Exception) {
                        if (preset.type == "wireguard")
                            t("proxy.wireguardFailed", "error" to (e.message ?: ""))
                        else
                            t("proxy.testFail", "error" to (e.message ?: ""))
                    }
                    runOnUiThread { resultLabel.text = text }
                }.start()
            }
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val (preset, error) = formPreset()
                if (preset == null) {
                    resultLabel.text = error ?: ""
                    return@setOnClickListener
                }
                val idx = proxyManager.presets.indexOfFirst { it.id == preset.id }
                if (idx >= 0) proxyManager.presets[idx] = preset else proxyManager.presets.add(preset)
                proxyManager.save(prefs)
                if (proxyManager.activeId == preset.id) {
                    // Editing the active preset: re-apply live; on failure
                    // fall back to direct instead of a dead route.
                    Thread {
                        var err: String? = null
                        try {
                            proxyManager.applyActive()
                        } catch (e: Exception) {
                            err = e.message ?: e.toString()
                            proxyManager.setActive(null)
                            proxyManager.save(prefs)
                        }
                        runOnUiThread {
                            reloadWebViews()
                            buildHome()
                            if (err != null) {
                                resultLabel.text = t("proxy.wireguardFailed", "error" to err)
                            } else {
                                dialog.dismiss()
                                onSaved()
                            }
                        }
                    }.start()
                } else {
                    dialog.dismiss()
                    onSaved()
                }
            }
        }
        dialog.show()
    }

    // ---------------- browsing screen ----------------

    private fun buildBrowserShell() {
        browserContainer.setBackgroundColor(cBg)

        // TWO-row toolbar: one row of 6 buttons proved too cramped on phone screens
        // to the point of clipping and being unclickable. Row 1 = account navigation, row 2 = page actions.
        val toolbar = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(8), dp(8), dp(8), dp(8))
            setBackgroundColor(cPanel)
        }
        val toolbarMain = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
        }
        val backBtn = smallButton(t("browser.back"))
        backBtn.setOnClickListener { showHome() }
        toolbarMain.addView(backBtn)
        // Sticker Tag: active service name, rectangular accent tag tilted -2 degrees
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
        val themeBtn = smallButton(t("theme.button"))
        themeBtn.setOnClickListener { toggleTheme() }
        toolbarMain.addView(themeBtn)
        val langBtn = smallButton(t("lang.button"))
        langBtn.setOnClickListener { toggleLocale() }
        toolbarMain.addView(langBtn)
        toolbar.addView(toolbarMain)

        val toolbarActions = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
        }
        val homeBtn = smallButton(t("browser.home"))
        homeBtn.setOnClickListener {
            currentAccount?.let { webStack.lastOrNull()?.loadUrl(serviceOf(it.serviceId).home) }
        }
        toolbarActions.addView(homeBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(0, dp(8), dp(4), 0) })
        val reloadBtn = smallButton(t("browser.reload"))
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
                // Square numbered chip for fast account switching (like Ctrl+1/Ctrl+2 on Windows)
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
            text = t("browser.addChip"); textSize = 12f; isAllCaps = false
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
        // Never open an account whose service is unknown (removed service):
        // its data stays stored, but it has no home page to open.
        if (!isKnownService(acc.serviceId) || acc.deletedAt != null) return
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
        // Always resume from this account's last page (saved in lastUrl every time a page finishes loading),
        // so switching accounts does not lose login progress / the page being viewed.
        // The login session itself persists via the per-account WebView profile.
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
            } catch (e: Exception) { /* fall back to the default profile */ }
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
        // Theme: make the page follow the app's theme, not the system night
        // mode. The native UI reads the `dark` preference, but a WebView
        // decides prefers-color-scheme from the system (or the site's own
        // stored choice) — so toggling the app theme left muse.ai stuck
        // dark even after recreate() built a fresh WebView. FORCE_DARK
        // reports the app's theme as prefers-color-scheme, and the
        // PREFER_WEB_THEME strategy lets a site with its own dark theme
        // use that instead of algorithmic color inversion.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.FORCE_DARK)) {
            WebSettingsCompat.setForceDark(wv.settings, if (dark) WebSettingsCompat.FORCE_DARK_ON else WebSettingsCompat.FORCE_DARK_OFF)
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.FORCE_DARK_STRATEGY)) {
            WebSettingsCompat.setForceDarkStrategy(wv.settings, WebSettingsCompat.DARK_STRATEGY_PREFER_WEB_THEME_OVER_USER_AGENT_DARKENING)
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
        } catch (e: Exception) { /* ignore */ }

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
        wv.setDownloadListener { url, _, contentDisposition, mimetype, _ ->
            // Download inside the app via DownloadManager: the system shows
            // a progress notification, the file lands in the public Download
            // folder, and nothing leaves the app. The old behaviour (plain
            // ACTION_VIEW on the URL) silently did nothing for muse.ai file
            // links — Android hands those to a browser/app that cannot
            // download them, with no notification and no file.
            val fileName = URLUtil.guessFileName(url, contentDisposition, mimetype)
            try {
                val req = DownloadManager.Request(Uri.parse(url)).apply {
                    setTitle(fileName)
                    setDescription(fileName)
                    setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                    setAllowedOverMetered(true)
                    setAllowedOverRoaming(true)
                }
                val dm = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
                dm.enqueue(req)
                Toast.makeText(this, t("download.started", "name" to fileName), Toast.LENGTH_SHORT).show()
            } catch (e: Exception) {
                // Fall back to the old behaviour: open in the external browser.
                Toast.makeText(this, t("download.failed"), Toast.LENGTH_SHORT).show()
                try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } catch (_: Exception) { }
            }
        }
        return wv
    }

    /** true = handled outside / blocked from the WebView, false = load in the WebView */
    private fun handleNavigation(url: Uri, svc: ServiceDef): Boolean {
        val scheme = url.scheme?.lowercase() ?: return true
        if (scheme == "http" || scheme == "https") {
            val host = url.host?.lowercase() ?: return true
            val allowed = svc.domains.any { d -> host == d || host.endsWith(".$d") }
            if (allowed) return false
            // Domains outside the allowlist (including tracker beacons like
            // doubleclick.net / snapchat.com that appear during login):
            // block silently, do NOT forward to the external browser.
            return true
        }
        // Other schemes (intent:, tel:, mailto:, market:, whatsapp:, etc.)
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
