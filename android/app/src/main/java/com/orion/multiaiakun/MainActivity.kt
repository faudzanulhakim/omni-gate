package com.orion.multiaiakun

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Outline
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
import android.widget.ImageView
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
    var favorite: Boolean = false
)

class MainActivity : Activity() {

    companion object {
        private const val REQ_FILE_CHOOSER = 1001
        private const val REQ_EXPORT_SYNC = 1002
        private const val REQ_IMPORT_SYNC = 1003
        private const val REQ_IMPORT_WG_CONFIG = 1004
        private const val REQ_AVATAR = 1005
        private const val REQ_EXPORT_BACKUP = 1006
        private const val REQ_IMPORT_BACKUP = 1007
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
    private var cAccentSoft = 0
    private var cAccentBorder = 0
    private var cInset = 0
    private var cAuroraA = 0
    private var cAuroraB = 0
    private var cAuroraC = 0
    private var cSheen = 0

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
    private var currentTab: String = "accounts"
    private var accountSearch: String = ""
    private var accountSort: String = "favorite"
    private var notes: MutableList<Note> = mutableListOf()
    private var pools: MutableList<ProxyPool> = mutableListOf()
    private var pendingAvatarAccount: Account? = null
    private var pendingBackupPassword: String = ""
    private val pubStatus = mutableMapOf<String, String>()
    private var pubResults: List<Pair<String, Int>> = emptyList()
    private var pubCountry: String = "US"
    private var pubBusy: String = ""
    private var splitA: String = ""
    private var splitB: String = ""
    private val splitWebViews = mutableListOf<WebView>()
    private var creativeGoal: String = ""
    private var creativeOrchestratorId: String = ""
    private var creativeAgents: MutableList<CreativeAgent> = mutableListOf()
    private var creativeFinal: String = ""
    private var creativeFallback: Boolean = false
    private var creativeRunning: Boolean = false
    private var creativeCancelled: Boolean = false
    private val creativeWebViews = mutableMapOf<String, WebView>()
    private val creativeBusyAccounts = mutableSetOf<String>()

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

    // Layout tokens (tidy pass): one edge, one gap, one card padding,
    // one control height across every screen so edges line up.
    private val edgeDp = 14
    private val gapDp = 10
    private val cardPadDp = 16
    private val controlDp = 48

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
        dark = prefs.getBoolean("dark", true)
        locale = prefs.getString("locale", "id") ?: "id"
        if (locale != "en" && locale != "id") locale = "id"
        applyPalette()
        loadAccounts()
        loadCustomServices()
        loadNotes()
        loadPools()
        // Apply the active proxy preset before any account page loads.
        // Engine start blocks, so it runs on a background thread; if it
        // fails, fall back to direct and say so (never fake a tunnel).
        proxyManager = ProxyManager(this)
        proxyManager.load(prefs)
        ensurePublicSeeds()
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
        root.background = auroraBg()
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

    override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
        super.onConfigurationChanged(newConfig)
        if (browserContainer.visibility != View.VISIBLE) buildHome()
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
        if (currentTab != "accounts") {
            currentTab = "accounts"
            buildHome()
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
                        out.write(buildSyncPayload(accounts, customServices, notes).toString().toByteArray(Charsets.UTF_8))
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
        if (requestCode == REQ_AVATAR) {
            val acc = pendingAvatarAccount
            pendingAvatarAccount = null
            if (resultCode == RESULT_OK && data?.data != null && acc != null) saveAvatarFromUri(acc, data.data!!)
            return
        }
        if (requestCode == REQ_EXPORT_BACKUP) {
            if (resultCode == RESULT_OK && data?.data != null) {
                try {
                    val payload = buildBackupPayload()
                    val envelope = encryptBackup(pendingBackupPassword, payload)
                    contentResolver.openOutputStream(data.data!!)?.use { it.write(envelope.toByteArray(Charsets.UTF_8)) }
                    Toast.makeText(this, t("backup.done"), Toast.LENGTH_SHORT).show()
                } catch (e: Exception) {
                    Toast.makeText(this, t("backup.failed"), Toast.LENGTH_LONG).show()
                }
            }
            pendingBackupPassword = ""
            return
        }
        if (requestCode == REQ_IMPORT_BACKUP) {
            if (resultCode == RESULT_OK && data?.data != null) {
                try {
                    val text = contentResolver.openInputStream(data.data!!)?.bufferedReader()?.readText() ?: ""
                    val plain = decryptBackup(pendingBackupPassword, text)
                    importBackupPayload(JSONObject(plain))
                    Toast.makeText(this, t("backup.done"), Toast.LENGTH_SHORT).show()
                    buildHome()
                } catch (e: Exception) {
                    Toast.makeText(this, t("backup.wrongPassword"), Toast.LENGTH_LONG).show()
                }
            }
            pendingBackupPassword = ""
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
        creativeCancelled = true
        destroySplitWebViews()
        destroyCreativeWebViews()
        if (::proxyManager.isInitialized) proxyManager.shutdown()
        destroyWebViews()
        super.onDestroy()
    }

    // ---------------- theme & small components ----------------

    private fun applyPalette() {
        // Liquid glass (same family as Windows): violet accent, milk glass
        // light / smoked glass dark, readable muted in both themes.
        if (dark) {
            // Windows liquid glass: smoked violet panels on near-black plum.
            cAccent = Color.rgb(124, 58, 237); cAccentText = Color.rgb(255, 255, 255)
            cAccentSoft = Color.argb(120, 124, 58, 237); cAccentBorder = Color.argb(190, 167, 139, 250)
            cBg = Color.rgb(19, 16, 27); cBgDeep = Color.rgb(10, 8, 16)
            cPanel = Color.argb(178, 38, 32, 56); cSurfaceAlt = Color.argb(196, 52, 44, 72)
            cInset = Color.argb(170, 16, 13, 26)
            cAuroraA = Color.argb(120, 124, 58, 237); cAuroraB = Color.argb(84, 192, 38, 211)
            cAuroraC = Color.argb(64, 37, 99, 235); cSheen = 74
            cSurfaceInvert = Color.rgb(244, 246, 252)
            cText = Color.rgb(255, 255, 255); cTextInvert = Color.rgb(16, 18, 24)
            cMuted = Color.rgb(214, 219, 230); cMutedInvert = Color.rgb(80, 86, 100)
            cLine = Color.argb(105, 255, 255, 255); cBorderStrong = Color.argb(140, 255, 255, 255)
            cShadow = Color.argb(110, 0, 0, 0)
            cDanger = Color.rgb(255, 157, 148); cOk = Color.rgb(110, 231, 160)
        } else {
            cAccent = Color.rgb(124, 58, 237); cAccentText = Color.rgb(255, 255, 255)
            cAccentSoft = Color.argb(46, 124, 58, 237); cAccentBorder = Color.argb(150, 124, 58, 237)
            cBg = Color.rgb(238, 240, 247); cBgDeep = Color.rgb(222, 226, 242)
            cPanel = Color.argb(205, 255, 255, 255); cSurfaceAlt = Color.argb(214, 242, 243, 252)
            cInset = Color.argb(190, 230, 232, 246)
            cAuroraA = Color.argb(88, 167, 139, 250); cAuroraB = Color.argb(64, 240, 171, 252)
            cAuroraC = Color.argb(58, 147, 197, 253); cSheen = 120
            cSurfaceInvert = Color.rgb(16, 18, 24)
            cText = Color.rgb(16, 18, 22); cTextInvert = Color.rgb(244, 246, 252)
            cMuted = Color.rgb(62, 68, 78); cMutedInvert = Color.rgb(190, 196, 210)
            cLine = Color.argb(52, 16, 18, 24); cBorderStrong = Color.argb(190, 255, 255, 255)
            cShadow = Color.argb(64, 76, 29, 149)
            cDanger = Color.rgb(179, 38, 30); cOk = Color.rgb(19, 115, 51)
        }
        window.statusBarColor = cBg
        window.navigationBarColor = cBg
        window.setBackgroundDrawable(auroraBg())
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

    // ---- Liquid glass material (mirrors Windows) ----
    // Android Views have no true backdrop blur, so the glass feel is
    // layered: soft shadow, translucent gradient fill, a specular sheen
    // fading from the top edge, and a thin bright glass border. The
    // aurora behind shows through the translucent panels.
    private fun shiftColor(color: Int, delta: Int): Int {
        fun ch(v: Int) = (v + delta).coerceIn(0, 255)
        return Color.argb(Color.alpha(color), ch(Color.red(color)), ch(Color.green(color)), ch(Color.blue(color)))
    }

    private fun glassBg(radiusDp: Int, base: Int, border: Int, strokeDp: Int = 1): android.graphics.drawable.LayerDrawable {
        val r = dp(radiusDp).toFloat()
        val shadow = GradientDrawable().apply {
            setColor(cShadow); cornerRadius = r
        }
        val face = GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(shiftColor(base, if (dark) 16 else 6), base, shiftColor(base, if (dark) -10 else -8))
        ).apply {
            cornerRadius = r
            if (strokeDp > 0) setStroke(dp(strokeDp), border)
        }
        val sheen = GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(Color.argb(cSheen, 255, 255, 255), Color.argb(cSheen / 4, 255, 255, 255), Color.TRANSPARENT)
        ).apply { cornerRadius = r }
        return android.graphics.drawable.LayerDrawable(arrayOf(shadow, face, sheen)).apply {
            setLayerInset(0, dp(3), dp(6), dp(3), 0)
            setLayerInset(1, 0, 0, 0, dp(3))
            setLayerInset(2, dp(1), dp(1), dp(1), dp(3))
        }
    }

    private fun auroraBg(): android.graphics.drawable.Drawable {
        val base = cBg; val deep = cBgDeep
        val a = cAuroraA; val b = cAuroraB; val c = cAuroraC
        return object : android.graphics.drawable.Drawable() {
            private val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
            override fun draw(canvas: android.graphics.Canvas) {
                val w = bounds.width().toFloat(); val h = bounds.height().toFloat()
                if (w <= 0f || h <= 0f) return
                paint.shader = android.graphics.LinearGradient(
                    0f, 0f, w * 0.3f, h, intArrayOf(deep, base, deep), null,
                    android.graphics.Shader.TileMode.CLAMP
                )
                canvas.drawRect(bounds, paint)
                fun blob(cx: Float, cy: Float, radius: Float, color: Int) {
                    paint.shader = android.graphics.RadialGradient(
                        cx, cy, radius,
                        intArrayOf(color, Color.TRANSPARENT), floatArrayOf(0f, 1f),
                        android.graphics.Shader.TileMode.CLAMP
                    )
                    canvas.drawCircle(cx, cy, radius, paint)
                }
                blob(w * 0.08f, h * 0.02f, w * 0.85f, a)
                blob(w * 1.02f, h * 0.30f, w * 0.75f, b)
                blob(w * 0.12f, h * 1.02f, w * 0.80f, c)
                paint.shader = null
            }
            override fun setAlpha(alpha: Int) { paint.alpha = alpha }
            override fun setColorFilter(cf: android.graphics.ColorFilter?) { paint.colorFilter = cf }
            @Deprecated("Deprecated in Java")
            override fun getOpacity(): Int = android.graphics.PixelFormat.OPAQUE
        }
    }

    private fun panelBg(radius: Int = 24): android.graphics.drawable.Drawable =
        glassBg(radius, cPanel, cBorderStrong, 1)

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
        try { Typeface.create("sans-serif-medium", Typeface.BOLD) } catch (e: Exception) { Typeface.DEFAULT_BOLD }

    private fun mono(text: String, size: Float, color: Int, bold: Boolean = false): TextView =
        TextView(this).apply {
            this.text = text; textSize = size; setTextColor(color)
            typeface = Typeface.MONOSPACE
            includeFontPadding = false
            setLineSpacing(dp(2).toFloat(), 1f)
            if (bold) setTypeface(typeface, Typeface.BOLD)
        }

    private fun label(text: String, size: Float, color: Int, bold: Boolean = false): TextView =
        TextView(this).apply {
            this.text = text; textSize = size; setTextColor(color)
            includeFontPadding = false
            setLineSpacing(dp(2).toFloat(), 1f)
            if (bold) setTypeface(typeface, Typeface.BOLD)
        }

    /** One input style everywhere: glass inset, 16dp radius, 48dp touch. */
    private fun styleInput(et: EditText, radius: Int = 16): EditText = et.apply {
        textSize = 14f
        setTextColor(cText); setHintTextColor(cMuted)
        background = rectBg(cInset, radius, cLine, 1)
        setPadding(dp(14), dp(12), dp(14), dp(12))
        minimumHeight = dp(controlDp)
        includeFontPadding = false
        setLineSpacing(dp(2).toFloat(), 1f)
    }

    /** One spinner style everywhere, same height/radius as inputs. */
    private fun styleSpinner(sp: Spinner): Spinner = sp.apply {
        background = rectBg(cInset, 16, cLine, 1)
        setPadding(dp(14), dp(6), dp(10), dp(6))
        minimumHeight = dp(controlDp)
    }

    private fun rectBg(color: Int, radiusDp: Int, strokeColor: Int, strokeDp: Int): android.graphics.drawable.Drawable =
        if (radiusDp >= 8 && color != Color.TRANSPARENT) glassBg(radiusDp, color, strokeColor, strokeDp)
        else GradientDrawable().apply {
            setColor(color); cornerRadius = dp(radiusDp).toFloat()
            if (strokeDp > 0) setStroke(dp(strokeDp), strokeColor)
        }

    private fun smallButton(text: String, primary: Boolean = false): Button = Button(this).apply {
        this.text = text; textSize = 14f; isAllCaps = false
        setTextColor(if (primary) cAccentText else cText)
        if (primary) setTypeface(typeface, Typeface.BOLD)
        val normal = if (primary) glassBg(24, Color.argb(232, 124, 58, 237), Color.argb(200, 196, 181, 253), 1)
            else rectBg(cSurfaceAlt, 24, cLine, 1)
        val pressed = if (primary) glassBg(24, Color.argb(245, 147, 51, 234), Color.argb(255, 221, 214, 254), 2)
            else glassBg(24, shiftColor(cSurfaceAlt, if (dark) 22 else -10), cAccentBorder, 1)
        background = android.graphics.drawable.StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_pressed), pressed)
            addState(intArrayOf(), normal)
        }
        minWidth = 0; minHeight = 0
        minimumHeight = dp(controlDp)
        gravity = Gravity.CENTER
        maxLines = 2
        ellipsize = android.text.TextUtils.TruncateAt.END
        includeFontPadding = false
        setPadding(dp(16), dp(12), dp(16), dp(12))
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
        val summary = mergeSyncPayload(accounts, customServices, notes, root)
        saveAccounts()
        saveCustomServices()
        saveNotes()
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
                setPadding(dp(14), dp(12), dp(14), dp(12))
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
            setPadding(dp(cardPadDp), dp(12), dp(cardPadDp), dp(12))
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
            background = glassBg(28, cPanel, cBorderStrong, 1)
            setPadding(dp(cardPadDp), dp(12), dp(cardPadDp), dp(cardPadDp))
        }
        val handle = View(this).apply { background = rectBg(cLine, 6, cLine, 0) }
        sheet.addView(handle, LinearLayout.LayoutParams(dp(40), dp(4)).apply {
            gravity = Gravity.CENTER_HORIZONTAL; setMargins(0, 0, 0, dp(14))
        })
        sheet.addView(label(title, 18f, cText, true).apply { typeface = displayTypeface() })
        sheet.addView(content, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(14), 0, dp(14)) })
        val dialog = android.app.Dialog(this)
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        val cancelBtn = smallButton(t("common.cancel"))
        cancelBtn.setOnClickListener { dialog.dismiss() }
        row.addView(cancelBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(0, 0, dp(5), 0) })
        val okBtn = smallButton(positiveText, primary = true)
        okBtn.setOnClickListener { dialog.dismiss(); onPositive() }
        row.addView(okBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(dp(5), 0, 0, 0) })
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

    // ---------------- mobile shell: Windows top bar + tab pills ----------------

    private fun iconCircle(text: String, active: Boolean = false): Button = Button(this).apply {
        this.text = text; textSize = 16f; isAllCaps = false
        setTextColor(cText)
        background = rectBg(if (active) cAccentSoft else cSurfaceAlt, 22, if (active) cAccentBorder else cLine, 1)
        minWidth = 0; minHeight = 0; minimumWidth = dp(controlDp); minimumHeight = dp(controlDp)
        setPadding(0, 0, 0, 0)
    }

    private fun buildHome() {
        if (currentTab != "split") destroySplitWebViews()
        homeContainer.removeAllViews()
        homeContainer.setBackgroundColor(Color.TRANSPARENT)

        // Windows top bar: logo + Omni Gate v1.2.0 ... theme / settings.
        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            background = panelBg(24)
            setPadding(dp(14), dp(12), dp(14), dp(12))
        }
        val logo = ImageView(this).apply {
            setImageResource(R.drawable.logo)
            scaleType = ImageView.ScaleType.CENTER_CROP
            outlineProvider = object : android.view.ViewOutlineProvider() {
                override fun getOutline(view: View, outline: Outline) {
                    outline.setRoundRect(0, 0, view.width, view.height, dp(12).toFloat())
                }
            }
            clipToOutline = true
        }
        topBar.addView(logo, LinearLayout.LayoutParams(dp(40), dp(40)))
        val titleRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
        }
        titleRow.addView(label("Omni Gate", 17f, cText, true))
        titleRow.addView(label("v1.2.0", 11f, cMuted).apply { setPadding(dp(6), 0, 0, 0) })
        topBar.addView(titleRow, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(dp(10), 0, 0, 0) })
        val themeBtn = iconCircle(if (dark) "\u263E" else "\u2600")
        themeBtn.setOnClickListener { toggleTheme() }
        topBar.addView(themeBtn, LinearLayout.LayoutParams(dp(controlDp), dp(controlDp)))
        val gearBtn = iconCircle("\u2699", currentTab == "settings")
        gearBtn.setOnClickListener { currentTab = "settings"; buildHome() }
        topBar.addView(gearBtn, LinearLayout.LayoutParams(dp(controlDp), dp(controlDp)).apply { setMargins(dp(8), 0, 0, 0) })
        homeContainer.addView(topBar, LinearLayout.LayoutParams(-1, -2).apply {
            setMargins(dp(edgeDp), dp(12), dp(edgeDp), 0)
        })

        // Windows tab pills, same order and names, horizontally scrollable.
        val tabScroll = HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false }
        val tabRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(edgeDp), dp(gapDp), dp(edgeDp), dp(8))
        }
        val tabs = listOf(
            "accounts" to ("\u25C9 " + t("nav.accounts")),
            "proxy" to ("\u25CE " + t("nav.proxy")),
            "notes" to ("\u25A4 " + t("nav.notes")),
            "split" to ("\u25E7 " + t("nav.split")),
            "creative" to ("\u2726 " + t("nav.creative"))
        )
        for ((id, text) in tabs) {
            val active = currentTab == id
            val btn = Button(this).apply {
                this.text = text; textSize = 13f; isAllCaps = false
                setTextColor(if (active) cText else cMuted)
                if (active) setTypeface(typeface, Typeface.BOLD)
                background = rectBg(
                    if (active) cAccentSoft else cPanel, 24,
                    if (active) cAccentBorder else cLine, 1
                )
                minWidth = 0; minHeight = 0; minimumHeight = dp(controlDp)
                gravity = Gravity.CENTER
                includeFontPadding = false
                setPadding(dp(18), dp(12), dp(18), dp(12))
                setOnClickListener { if (currentTab != id) { currentTab = id; buildHome() } }
            }
            tabRow.addView(btn, LinearLayout.LayoutParams(-2, -2).apply { setMargins(0, 0, dp(8), 0) })
        }
        tabScroll.addView(tabRow)
        homeContainer.addView(tabScroll)

        val content = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        when (currentTab) {
            "proxy" -> buildProxyTab(content)
            "notes" -> buildNotesTab(content)
            "split" -> buildSplitTab(content)
            "creative" -> buildCreativeTab(content)
            "settings" -> buildSettingsTab(content)
            else -> buildAccountsTab(content)
        }
        homeContainer.addView(content, LinearLayout.LayoutParams(-1, 0, 1f))
    }

    private fun scrollWrap(inner: LinearLayout): ScrollView = ScrollView(this).apply {
        isVerticalScrollBarEnabled = false
        clipToPadding = false
        addView(inner.apply { setPadding(dp(edgeDp), dp(4), dp(edgeDp), dp(20)) })
    }

    private fun card(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        background = panelBg()
        setPadding(dp(cardPadDp), dp(cardPadDp), dp(cardPadDp), dp(cardPadDp))
    }

    private fun cardParams(): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, 0, 0, dp(gapDp)) }

    private fun buildAccountsTab(content: LinearLayout) {
        // Windows account column, full width on mobile, inside one glass panel.
        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = panelBg(24)
            setPadding(dp(cardPadDp), dp(cardPadDp), dp(cardPadDp), dp(cardPadDp))
        }
        val svc = SERVICES[0]
        val all = visibleAccounts()
        val sorted = when (accountSort) {
            "name" -> all.sortedBy { it.name.lowercase() }
            "recent" -> all.sortedByDescending { it.lastUrl != null }
            else -> all.sortedWith(compareByDescending<Account> { it.favorite }.thenBy { it.name.lowercase() })
        }
        val accs = if (accountSearch.isBlank()) sorted
            else sorted.filter { it.name.contains(accountSearch, ignoreCase = true) }

        val search = EditText(this).apply {
            setText(accountSearch); hint = t("home.searchAccounts")
            styleInput(this, 24)
            minimumHeight = dp(52)
            isSingleLine = true
            setOnEditorActionListener { _, _, _ ->
                accountSearch = text.toString().trim(); buildHome(); true
            }
            setOnFocusChangeListener { _, hasFocus ->
                if (!hasFocus && text.toString().trim() != accountSearch) {
                    accountSearch = text.toString().trim(); buildHome()
                }
            }
        }
        panel.addView(search, LinearLayout.LayoutParams(-1, -2))

        fun gridBtn(text: String, onClick: () -> Unit): Button = smallButton(text).apply {
            textSize = 13f
            setOnClickListener { onClick() }
        }
        val grid1 = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        grid1.addView(gridBtn("\u26A1 " + t("home.quickSwitch")) {
            val next = sorted.firstOrNull { it.id != prefs.getString("last_account_id", "") }
                ?: sorted.firstOrNull()
            if (next != null) openAccount(next)
            else Toast.makeText(this, t("home.emptyService"), Toast.LENGTH_SHORT).show()
        }, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(0, dp(10), dp(5), 0) })
        grid1.addView(gridBtn("\u21C5 " + t("home.sort")) {
            accountSort = when (accountSort) {
                "favorite" -> "name"; "name" -> "recent"; else -> "favorite"
            }
            Toast.makeText(this, t("home.sortMode." + accountSort), Toast.LENGTH_SHORT).show()
            buildHome()
        }, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(dp(5), dp(10), 0, 0) })
        panel.addView(grid1)
        val grid2 = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        grid2.addView(gridBtn("\u21BB " + t("home.refresh")) { buildHome() },
            LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(0, dp(gapDp), dp(5), 0) })
        grid2.addView(gridBtn("\u25A6 " + t("home.overview")) {
            val ready = all.count { it.lastUrl != null }
            val favs = all.count { it.favorite }
            val proxyName = proxyManager.activePreset()?.name ?: t("proxy.directName")
            AlertDialog.Builder(this)
                .setTitle(t("home.overview"))
                .setMessage(t("home.overviewBody",
                    "n" to all.size.toString(), "ready" to ready.toString(),
                    "fav" to favs.toString(), "proxy" to proxyName))
                .setPositiveButton(t("sync.ok"), null)
                .show()
        }, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(dp(5), dp(gapDp), 0, 0) })
        panel.addView(grid2)

        val addBtn = smallButton("+ " + t("home.addAccountService"), primary = true)
        addBtn.setOnClickListener {
            val svcs = allServices()
            if (svcs.size == 1) showAddAccountDialog(svcs[0]) else showPickServiceDialog()
        }
        panel.addView(addBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(10), 0, 0) })

        val activePreset = proxyManager.activePreset()
        val proxyPill = label(
            "\u25CF  " + if (activePreset != null)
                t("home.proxyOn", "name" to activePreset.name)
            else t("proxy.directName"),
            13f, if (activePreset != null) Color.rgb(196, 181, 253) else cMuted
        ).apply {
            background = rectBg(if (activePreset != null) cAccentSoft else cSurfaceAlt, 24,
                if (activePreset != null) cAccentBorder else cLine, 1)
            gravity = Gravity.CENTER_VERTICAL
            minimumHeight = dp(controlDp)
            setPadding(dp(16), dp(12), dp(16), dp(12))
            isClickable = true
            setOnClickListener { currentTab = "proxy"; buildHome() }
        }
        panel.addView(proxyPill, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(gapDp), 0, 0) })

        if (!multiProfile) {
            panel.addView(label(t("home.webviewWarning"), 12f, cDanger).apply {
                setPadding(dp(4), dp(10), dp(4), 0)
            })
        }

        // Group header like Windows: chevron, blue M badge, Muse - Meta, count.
        val groupRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(2), dp(18), dp(2), dp(8))
        }
        groupRow.addView(label("\u2304", 14f, cMuted))
        val badge = label("M", 12f, Color.WHITE, true).apply {
            gravity = Gravity.CENTER
            background = rectBg(Color.rgb(59, 130, 246), 6, Color.TRANSPARENT, 0)
        }
        groupRow.addView(badge, LinearLayout.LayoutParams(dp(22), dp(22)).apply {
            setMargins(dp(8), 0, dp(8), 0)
        })
        groupRow.addView(label("Muse \u00B7 Meta", 14f, cText, true),
            LinearLayout.LayoutParams(0, -2, 1f))
        groupRow.addView(label(all.size.toString(), 13f, cMuted))
        panel.addView(groupRow)

        if (accs.isEmpty()) {
            panel.addView(label(t("home.emptyService"), 14f, cMuted).apply {
                setPadding(dp(4), dp(8), dp(4), dp(8))
            })
        }
        for (acc in accs) panel.addView(accountRow(acc, svc),
            LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, 0, 0, dp(4)) })
        panel.addView(label(t("home.disclaimer"), 11f, cMuted).apply {
            setPadding(dp(2), dp(12), dp(2), 0)
        })

        val outer = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        outer.addView(panel)
        content.addView(scrollWrap(outer), LinearLayout.LayoutParams(-1, -1))
    }

    private fun avatarView(acc: Account, sizeDp: Int): ImageView {
        val iv = ImageView(this)
        val file = java.io.File(filesDir, "avatar-${acc.id}.png")
        val bmp = if (file.exists()) BitmapFactory.decodeFile(file.absolutePath) else null
        if (bmp != null) iv.setImageBitmap(bmp) else iv.setImageResource(R.drawable.mascot)
        iv.scaleType = ImageView.ScaleType.CENTER_CROP
        iv.outlineProvider = object : android.view.ViewOutlineProvider() {
            override fun getOutline(view: View, outline: Outline) {
                outline.setRoundRect(0, 0, view.width, view.height, dp(14).toFloat())
            }
        }
        iv.clipToOutline = true
        iv.layoutParams = LinearLayout.LayoutParams(dp(sizeDp), dp(sizeDp))
        return iv
    }

    private fun accountRow(acc: Account, svc: ServiceDef): View {
        val active = acc.id == prefs.getString("last_account_id", "")
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            background = if (active) rectBg(cAccentSoft, 18, cAccentBorder, 1)
                else rectBg(Color.TRANSPARENT, 18, Color.TRANSPARENT, 0)
            minimumHeight = dp(72)
            setPadding(dp(12), dp(12), dp(12), dp(12))
            isClickable = true
            setOnClickListener { openAccount(acc) }
            setOnLongClickListener { showAccountMenu(acc, svc); true }
        }
        // Avatar tile with status dot on its corner, like Windows.
        val tileBox = FrameLayout(this)
        tileBox.addView(avatarView(acc, 48))
        val dot = View(this).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(if (acc.lastUrl != null) cOk else cMuted)
                setStroke(dp(2), cPanel)
            }
        }
        tileBox.addView(dot, FrameLayout.LayoutParams(dp(14), dp(14)).apply {
            gravity = Gravity.TOP or Gravity.END
        })
        row.addView(tileBox, LinearLayout.LayoutParams(dp(48), dp(48)))
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        box.addView(label((if (acc.favorite) "\u2605 " else "") + acc.name, 15f, cText, true).apply {
            maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END
        })
        val status = if (acc.lastUrl != null) t("account.statusReady") else t("account.statusNotOpen")
        val proxyName = proxyManager.activePreset()?.name
        val sub = if (proxyName != null) t("proxy.button", "name" to proxyName) + " \u00B7 " + status
            else t("home.directSub") + " \u00B7 " + status
        box.addView(label(sub, 12f, cMuted).apply { setPadding(0, dp(3), 0, 0); maxLines = 2 })
        row.addView(box, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(dp(12), 0, dp(4), 0) })
        return row
    }

    private fun showAccountMenu(acc: Account, svc: ServiceDef) {
        val items = arrayOf(
            t("account.open"),
            if (acc.favorite) t("account.unfavorite") else t("account.favorite"),
            t("account.changeAvatar"), t("account.removeAvatar"),
            t("account.rename"), t("account.delete")
        )
        AlertDialog.Builder(this)
            .setTitle(acc.name)
            .setItems(items) { _, which ->
                when (which) {
                    0 -> openAccount(acc)
                    1 -> {
                        acc.favorite = !acc.favorite
                        acc.updatedAt = nowIso()
                        saveAccounts(); buildHome()
                    }
                    2 -> {
                        pendingAvatarAccount = acc
                        val intent = Intent(Intent.ACTION_PICK).apply { type = "image/*" }
                        try { startActivityForResult(intent, REQ_AVATAR) }
                        catch (e: ActivityNotFoundException) {
                            Toast.makeText(this, t("proxy.noFilePicker"), Toast.LENGTH_SHORT).show()
                        }
                    }
                    3 -> {
                        java.io.File(filesDir, "avatar-${acc.id}.png").delete()
                        Toast.makeText(this, t("account.avatarRemoved"), Toast.LENGTH_SHORT).show()
                        buildHome()
                    }
                    4 -> showRenameDialog(acc)
                    5 -> confirmDelete(acc, svc)
                }
            }
            .show()
    }

    private fun saveAvatarFromUri(acc: Account, uri: Uri) {
        try {
            val bmp = contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) }
                ?: throw IllegalStateException("decode")
            val side = minOf(bmp.width, bmp.height)
            val cropped = Bitmap.createBitmap(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side)
            val scaled = Bitmap.createScaledBitmap(cropped, 256, 256, true)
            java.io.File(filesDir, "avatar-${acc.id}.png").outputStream().use {
                scaled.compress(Bitmap.CompressFormat.PNG, 100, it)
            }
            Toast.makeText(this, t("account.avatarSaved"), Toast.LENGTH_SHORT).show()
        } catch (e: Exception) {
            Toast.makeText(this, t("account.avatarInvalid"), Toast.LENGTH_LONG).show()
        }
        buildHome()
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
            styleInput(this)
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
            styleInput(this)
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
                java.io.File(filesDir, "avatar-${acc.id}.png").delete()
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
            setPadding(dp(cardPadDp), dp(12), dp(cardPadDp), dp(12))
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
                    background = if (active) rectBg(cSurfaceAlt, 18, cAccent, 2)
                        else rectBg(cPanel, 18, cLine, 1)
                    minimumHeight = dp(64)
                    setPadding(dp(14), dp(12), dp(14), dp(12))
                    isClickable = true
                    setOnClickListener {
                        activateProxy(preset?.id) { err -> render(err) }
                    }
                }
                val meta = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
                meta.addView(label(name, 15f, cText, true).apply {
                    maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END
                })
                meta.addView(mono(sub, 11f, cMuted).apply { setPadding(0, dp(3), 0, 0); maxLines = 2 })
                item.addView(meta, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(0, 0, dp(gapDp), 0) })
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
                        (layoutParams as? LinearLayout.LayoutParams)?.setMargins(dp(8), 0, 0, 0)
                    })
                }
                container.addView(item, LinearLayout.LayoutParams(-1, -2).apply {
                    setMargins(0, 0, 0, dp(gapDp))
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
            val warpResult = label("", 13f, cMuted).apply { setPadding(0, 0, 0, dp(gapDp)) }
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
                            setPadding(0, 0, 0, dp(gapDp))
                        }, 0)
                    }
                }.start()
            }
            container.addView(warpBtn, LinearLayout.LayoutParams(-1, -2).apply {
                setMargins(0, 0, 0, dp(gapDp))
            })
            container.addView(warpResult)
            val wizardBtn = smallButton(t("wizard.open"))
            wizardBtn.setOnClickListener { showProxyWizardDialog { render(null) } }
            container.addView(wizardBtn, LinearLayout.LayoutParams(-1, -2).apply {
                setMargins(0, 0, 0, dp(gapDp))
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
            setPadding(dp(cardPadDp), dp(12), dp(cardPadDp), dp(12))
        }
        val resultLabel = label("", 13f, cMuted).apply { setPadding(0, dp(10), 0, 0) }

        fun step(title: String, text: String, btnText: String, primary: Boolean, action: () -> Unit) {
            val box = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                background = rectBg(cPanel, 18, cLine, 1)
                setPadding(dp(cardPadDp), dp(cardPadDp), dp(cardPadDp), dp(cardPadDp))
            }
            box.addView(label(title, 14f, cText, true))
            box.addView(label(text, 13f, cMuted).apply { setPadding(0, dp(6), 0, dp(12)) })
            val btn = smallButton(btnText, primary = primary)
            btn.setOnClickListener { action() }
            box.addView(btn, LinearLayout.LayoutParams(-1, -2))
            container.addView(box, LinearLayout.LayoutParams(-1, -2).apply {
                setMargins(0, 0, 0, dp(gapDp))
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
            setMargins(0, 0, 0, dp(gapDp))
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
            setPadding(0, 0, 0, dp(gapDp))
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
            setPadding(dp(cardPadDp), dp(12), dp(cardPadDp), dp(12))
        }
        fun fieldLabel(text: String): TextView = label(text, 12f, cMuted, true).apply {
            setPadding(0, dp(12), 0, dp(6))
        }
        fun textField(value: String, hint: String = "", inputType: Int = InputType.TYPE_CLASS_TEXT): EditText =
            EditText(this).apply {
                setText(value)
                this.hint = hint
                this.inputType = inputType
                textSize = 14f
                styleInput(this)
            }

        form.addView(fieldLabel(t("proxy.name")))
        val nameInput = textField(existing?.name ?: "", t("proxy.namePlaceholder"))
        form.addView(nameInput)
        form.addView(fieldLabel(t("proxy.type")))
        val typeSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, typeLabels)
            setSelection(types.indexOf(existing?.type ?: "socks5").coerceAtLeast(0))
            styleSpinner(this)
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
            setMargins(0, dp(gapDp), 0, 0)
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
        browserContainer.setBackgroundColor(Color.TRANSPARENT)

        // Windows account toolbar: Navigation/List pills, dot + name,
        // proxy pill, then back/forward/reload/home/zoom circles.
        val toolbar = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = panelBg(24)
            setPadding(dp(12), dp(12), dp(12), dp(12))
        }
        val row1 = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
        }
        val listBtn = Button(this).apply {
            text = "\u25A4 " + t("browser.back").removePrefix("\u2039 ").trim()
            textSize = 12f; isAllCaps = false; setTextColor(cText)
            setTypeface(typeface, Typeface.BOLD)
            background = rectBg(cAccentSoft, 24, cAccentBorder, 1)
            minWidth = 0; minHeight = 0; minimumHeight = dp(controlDp)
            gravity = Gravity.CENTER; includeFontPadding = false
            setPadding(dp(16), dp(12), dp(16), dp(12))
            setOnClickListener { showHome() }
        }
        row1.addView(listBtn)
        browserTitle = label("", 14f, cText, true).apply {
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
        }
        row1.addView(label("\u25CF", 9f, Color.rgb(167, 139, 250)).apply {
            setPadding(dp(12), 0, dp(8), 0)
        })
        row1.addView(browserTitle, LinearLayout.LayoutParams(0, -2, 1f))
        serviceSticker = TextView(this).apply {
            textSize = 11f; setTextColor(Color.rgb(196, 181, 253))
            gravity = Gravity.CENTER
            background = rectBg(cAccentSoft, 24, cAccentBorder, 1)
            minimumHeight = dp(40)
            setPadding(dp(14), dp(10), dp(14), dp(10))
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
        }
        row1.addView(serviceSticker)
        toolbar.addView(row1)

        val row2 = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            setPadding(0, dp(gapDp), 0, 0)
        }
        fun navCircle(text: String, onClick: () -> Unit): Button = iconCircle(text).apply {
            textSize = 15f
            setOnClickListener { onClick() }
        }
        row2.addView(navCircle("\u2190") {
            val wv = webStack.lastOrNull()
            if (wv != null && wv.canGoBack()) wv.goBack() else showHome()
        })
        row2.addView(navCircle("\u2192") { webStack.lastOrNull()?.goForward() },
            LinearLayout.LayoutParams(dp(controlDp), dp(controlDp)).apply { setMargins(dp(8), 0, 0, 0) })
        row2.addView(navCircle("\u21BB") { webStack.lastOrNull()?.reload() },
            LinearLayout.LayoutParams(dp(controlDp), dp(controlDp)).apply { setMargins(dp(8), 0, 0, 0) })
        row2.addView(navCircle("\u2302") {
            currentAccount?.let { webStack.lastOrNull()?.loadUrl(serviceOf(it.serviceId).home) }
        }, LinearLayout.LayoutParams(dp(controlDp), dp(controlDp)).apply { setMargins(dp(8), 0, 0, 0) })
        row2.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
        val zoomLabel = label("100%", 12f, cMuted).apply { gravity = Gravity.CENTER; minimumWidth = dp(52) }
        var zoomPct = 100
        row2.addView(navCircle("\u2212") {
            zoomPct = maxOf(50, zoomPct - 10)
            webStack.lastOrNull()?.settings?.textZoom = zoomPct
            zoomLabel.text = "$zoomPct%"
        })
        row2.addView(zoomLabel)
        row2.addView(navCircle("+") {
            zoomPct = minOf(200, zoomPct + 10)
            webStack.lastOrNull()?.settings?.textZoom = zoomPct
            zoomLabel.text = "$zoomPct%"
        })
        toolbar.addView(row2)
        browserContainer.addView(toolbar, LinearLayout.LayoutParams(-1, -2).apply {
            setMargins(dp(edgeDp), dp(12), dp(edgeDp), 0)
        })

        val chipScroll = HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false }
        chipRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(edgeDp), dp(gapDp), dp(edgeDp), dp(gapDp))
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
        val proxyName = proxyManager.activePreset()?.name
        serviceSticker.text = if (proxyName != null)
            t("home.proxyOn", "name" to proxyName) else t("proxy.directName")
        chipRow.removeAllViews()
        val siblings = accounts.filter { it.serviceId == acc.serviceId && it.deletedAt == null }
        for (sib in siblings) {
            val active = sib.id == acc.id
            val chip = Button(this).apply {
                text = sib.name; textSize = 13f; isAllCaps = false
                if (active) setTypeface(typeface, Typeface.BOLD)
                setTextColor(if (active) cText else cMuted)
                background = rectBg(
                    if (active) cAccentSoft else cPanel, 24,
                    if (active) cAccentBorder else cLine, 1
                )
                minWidth = 0; minHeight = 0; minimumHeight = dp(controlDp)
                gravity = Gravity.CENTER; includeFontPadding = false
                setPadding(dp(18), dp(12), dp(18), dp(12))
                setOnClickListener { if (!active) openAccount(sib) }
                setOnLongClickListener { showAccountMenu(sib, svc); true }
            }
            chipRow.addView(chip, LinearLayout.LayoutParams(-2, -2).apply { setMargins(0, 0, dp(8), 0) })
        }
        val addChip = Button(this).apply {
            text = t("browser.addChip"); textSize = 13f; isAllCaps = false
            setTextColor(cText)
            background = rectBg(cPanel, 24, cAccentBorder, 1)
            minWidth = 0; minHeight = 0; minimumHeight = dp(controlDp)
            gravity = Gravity.CENTER; includeFontPadding = false
            setPadding(dp(18), dp(12), dp(18), dp(12))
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
        prefs.edit().putString("open_account_id", acc.id).putString("last_account_id", acc.id).apply()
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
    private fun createWebView(acc: Account, host: FrameLayout? = null, stack: MutableList<WebView>? = null): WebView {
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
                val popup = createWebView(acc, host, stack)
                (stack ?: webStack).add(popup)
                (host ?: webContainer).addView(popup, FrameLayout.LayoutParams(-1, -1))
                val transport = resultMsg.obj as WebView.WebViewTransport
                transport.webView = popup
                resultMsg.sendToTarget()
                return true
            }

            override fun onCloseWindow(window: WebView) {
                val st = stack ?: webStack
                if (st.size > 1 && st.contains(window)) {
                    st.remove(window)
                    (host ?: webContainer).removeView(window)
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

    // ---------------- notes ----------------

    private fun loadNotes() {
        notes.clear()
        try {
            val arr = JSONArray(prefs.getString("notebook_json", "[]") ?: "[]")
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                val tags = mutableListOf<String>()
                o.optJSONArray("tags")?.let { ta -> for (j in 0 until ta.length()) tags.add(ta.optString(j)) }
                notes.add(Note(
                    syncId = o.optString("syncId").ifBlank { newSyncId() },
                    title = o.optString("title"), body = o.optString("body"),
                    tags = tags, pinned = o.optBoolean("pinned", false),
                    updatedAt = o.optString("updatedAt").ifBlank { nowIso() },
                    deletedAt = if (o.has("deletedAt") && !o.isNull("deletedAt")) o.optString("deletedAt") else null
                ))
            }
        } catch (e: Exception) { /* corrupt: start empty */ }
    }

    private fun saveNotes() {
        val arr = JSONArray()
        for (n in notes) {
            arr.put(JSONObject().apply {
                put("syncId", n.syncId); put("title", n.title); put("body", n.body)
                put("tags", JSONArray(n.tags)); put("pinned", n.pinned)
                put("updatedAt", n.updatedAt)
                if (n.deletedAt != null) put("deletedAt", n.deletedAt) else put("deletedAt", JSONObject.NULL)
            })
        }
        prefs.edit().putString("notebook_json", arr.toString()).apply()
    }

    private fun buildNotesTab(content: LinearLayout) {
        val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val addBtn = smallButton(t("notes.add"), primary = true)
        addBtn.setOnClickListener { showNoteEditor(null) }
        list.addView(addBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, 0, 0, dp(gapDp)) })
        val visible = notes.filter { it.deletedAt == null }
            .sortedWith(compareByDescending<Note> { it.pinned }.thenByDescending { it.updatedAt })
        if (visible.isEmpty()) {
            val c = card(); c.addView(label(t("notes.empty"), 14f, cMuted)); list.addView(c, cardParams())
        }
        for (note in visible) {
            val c = card()
            c.isClickable = true
            c.setOnClickListener { showNoteEditor(note) }
            c.addView(label((if (note.pinned) "★ " else "") + note.title.ifBlank { t("notes.title") }, 16f, cText, true))
            if (note.body.isNotBlank()) {
                c.addView(label(note.body.take(160), 13f, cMuted).apply { setPadding(0, dp(6), 0, 0); maxLines = 4 })
            }
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            val pinBtn = smallButton(if (note.pinned) t("notes.unpin") else t("notes.pin"))
            pinBtn.setOnClickListener {
                note.pinned = !note.pinned; note.updatedAt = nowIso(); saveNotes(); buildHome()
            }
            row.addView(pinBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(0, dp(12), dp(5), 0) })
            val delBtn = smallButton(t("notes.delete"))
            delBtn.setOnClickListener {
                note.deletedAt = nowIso(); note.updatedAt = note.deletedAt!!; saveNotes(); buildHome()
            }
            row.addView(delBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(dp(5), dp(12), 0, 0) })
            c.addView(row)
            list.addView(c, cardParams())
        }
        content.addView(scrollWrap(list), LinearLayout.LayoutParams(-1, -1))
    }

    private fun showNoteEditor(existing: Note?) {
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(cardPadDp), dp(12), dp(cardPadDp), dp(12))
        }
        val titleInput = EditText(this).apply {
            setText(existing?.title ?: ""); hint = t("notes.titleHint")
            setTextColor(cText); setHintTextColor(cMuted)
            styleInput(this)
        }
        val bodyInput = EditText(this).apply {
            setText(existing?.body ?: ""); hint = t("notes.bodyHint")
            setTextColor(cText); setHintTextColor(cMuted)
            styleInput(this)
            minLines = 8; gravity = Gravity.TOP
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
        }
        box.addView(titleInput)
        box.addView(bodyInput, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(gapDp), 0, 0) })
        AlertDialog.Builder(this)
            .setTitle(t("notes.title"))
            .setView(ScrollView(this).apply { addView(box) })
            .setPositiveButton(t("notes.save")) { _, _ ->
                val title = titleInput.text.toString().trim().take(200)
                val body = bodyInput.text.toString().take(200000)
                if (existing == null) {
                    notes.add(Note(newSyncId(), title, body, emptyList(), false, nowIso(), null))
                } else {
                    existing.title = title; existing.body = body; existing.updatedAt = nowIso()
                }
                saveNotes(); buildHome()
            }
            .setNegativeButton(t("common.cancel"), null)
            .show()
    }

    // ---------------- proxy pools + public proxies ----------------

    private fun loadPools() {
        pools.clear()
        try {
            val arr = JSONArray(prefs.getString("proxy_pools_json", "[]") ?: "[]")
            for (i in 0 until arr.length()) try { pools.add(ProxyPool.fromJson(arr.getJSONObject(i).toString())) } catch (e: Exception) { }
        } catch (e: Exception) { /* corrupt: empty */ }
    }

    private fun savePools() {
        val arr = JSONArray()
        pools.forEach { arr.put(JSONObject(it.toJson())) }
        prefs.edit().putString("proxy_pools_json", arr.toString()).apply()
    }

    private fun ensurePublicSeeds() {
        val hidden = (prefs.getString("pub_hidden", "") ?: "").split(",").toSet()
        var changed = false
        for ((country, host, port) in PubProxy.SEEDS) {
            val key = "$host:$port"
            if (key in hidden) continue
            if (proxyManager.presets.none { it.host == host && it.port == port }) {
                proxyManager.presets.add(ProxyPreset(
                    id = "pub-" + key.replace(".", "-").replace(":", "-"),
                    name = "$country $key", type = "socks5", host = host, port = port
                ))
                changed = true
            }
        }
        if (changed) proxyManager.save(prefs)
    }

    private fun buildProxyTab(content: LinearLayout) {
        val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val active = proxyManager.activePreset()
        val head = card()
        head.addView(label(t("proxy.title"), 17f, cText, true))
        head.addView(label(t("proxy.perAccountNote"), 13f, cMuted).apply { setPadding(0, dp(6), 0, dp(gapDp)) })
        head.addView(label(t("proxy.button", "name" to (active?.name ?: t("proxy.directName"))), 15f, cText, true))
        val manageBtn = smallButton(t("proxy.add"), primary = true)
        manageBtn.setOnClickListener { showProxyDialog() }
        head.addView(manageBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(10), 0, 0) })
        list.addView(head, cardParams())

        // Presets inline (tap = activate globally).
        val presetCard = card()
        presetCard.addView(label(t("nav.proxy"), 16f, cText, true))
        fun presetRow(name: String, sub: String, isActive: Boolean, preset: ProxyPreset?) {
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                background = rectBg(if (isActive) cSurfaceAlt else cPanel, 18, if (isActive) cAccent else cLine, 1)
                minimumHeight = dp(64)
                setPadding(dp(14), dp(12), dp(14), dp(12))
                isClickable = true
                setOnClickListener { activateProxy(preset?.id) { err -> if (err != null) Toast.makeText(this@MainActivity, err, Toast.LENGTH_LONG).show(); buildHome() } }
            }
            val meta = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            meta.addView(label(name, 15f, cText, true))
            val st = preset?.let { pubStatus["${it.host}:${it.port}"] }
            meta.addView(label(sub + (if (st != null) " · $st" else ""), 12f, cMuted).apply {
                setPadding(0, dp(3), 0, 0); maxLines = 2
            })
            row.addView(meta, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(0, 0, dp(gapDp), 0) })
            if (preset != null) {
                val editBtn = smallButton(t("proxy.edit"))
                editBtn.setOnClickListener { showProxyFormDialog(preset) { buildHome() } }
                row.addView(editBtn)
            }
            presetCard.addView(row, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(gapDp), 0, 0) })
        }
        presetRow(t("proxy.direct"), t("proxy.directSub"), proxyManager.activeId == null, null)
        for (preset in proxyManager.presets) {
            presetRow(preset.name, preset.subLabel(), preset.id == proxyManager.activeId, preset)
        }
        val warpBtn = smallButton(t("warp.connect"), primary = true)
        warpBtn.setOnClickListener {
            Toast.makeText(this, t("warp.connecting"), Toast.LENGTH_SHORT).show()
            Thread {
                val text = try {
                    val preset = proxyManager.warpConnect(prefs)
                    try { t("warp.done", "ip" to proxyManager.testPreset(preset)) }
                    catch (e: Exception) { t("warp.doneNoIp", "error" to (e.message ?: "")) }
                } catch (e: Exception) { t("warp.failed", "error" to (e.message ?: "")) }
                runOnUiThread { Toast.makeText(this, text, Toast.LENGTH_LONG).show(); reloadWebViews(); buildHome() }
            }.start()
        }
        presetCard.addView(warpBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(10), 0, 0) })
        val wizardBtn = smallButton(t("wizard.open"))
        wizardBtn.setOnClickListener { showProxyWizardDialog { buildHome() } }
        presetCard.addView(wizardBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(gapDp), 0, 0) })
        list.addView(presetCard, cardParams())

        // Pools: group presets; activating a pool activates its node globally
        // (Android ProxyController is app-wide, there is no per-account route).
        val poolCard = card()
        poolCard.addView(label(t("proxy.pools"), 16f, cText, true))
        for (pool in pools) {
            val row = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            val nodes = pool.presetIds.mapNotNull { id -> proxyManager.presets.firstOrNull { it.id == id } }
            row.addView(label(pool.name, 15f, cText, true).apply { setPadding(0, dp(14), 0, 0) })
            row.addView(label(nodes.joinToString(", ") { it.name }.ifBlank { "-" }, 12f, cMuted))
            val btnRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            val actBtn = smallButton(t("proxy.activatePool"), primary = true)
            actBtn.setOnClickListener {
                val node = nodes.firstOrNull { it.id == pool.nodeId } ?: nodes.firstOrNull()
                if (node == null) {
                    Toast.makeText(this, t("proxy.empty"), Toast.LENGTH_SHORT).show()
                } else {
                    pool.nodeId = node.id; savePools()
                    activateProxy(node.id) { err -> if (err != null) Toast.makeText(this@MainActivity, err, Toast.LENGTH_LONG).show(); buildHome() }
                }
            }
            btnRow.addView(actBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(0, dp(gapDp), dp(5), 0) })
            val addNodeBtn = smallButton(t("proxy.addToPool"))
            addNodeBtn.setOnClickListener {
                val names = proxyManager.presets.map { it.name }.toTypedArray()
                if (names.isEmpty()) { Toast.makeText(this, t("proxy.empty"), Toast.LENGTH_SHORT).show(); return@setOnClickListener }
                AlertDialog.Builder(this).setTitle(pool.name).setItems(names) { _, which ->
                    val preset = proxyManager.presets[which]
                    if (preset.id !in pool.presetIds) pool.presetIds.add(preset.id)
                    if (pool.nodeId == null) pool.nodeId = preset.id
                    savePools(); buildHome()
                }.show()
            }
            btnRow.addView(addNodeBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(dp(5), dp(gapDp), 0, 0) })
            row.addView(btnRow)
            poolCard.addView(row)
        }
        val addPoolBtn = smallButton(t("proxy.addPool"))
        addPoolBtn.setOnClickListener {
            val input = EditText(this).apply {
                hint = t("proxy.poolName"); setTextColor(cText); setHintTextColor(cMuted)
                styleInput(this)
            }
            AlertDialog.Builder(this).setTitle(t("proxy.addPool")).setView(input)
                .setPositiveButton(t("common.add")) { _, _ ->
                    val name = input.text.toString().trim()
                    if (name.isNotEmpty()) {
                        pools.add(ProxyPool(UUID.randomUUID().toString().take(12), name))
                        savePools(); buildHome()
                    }
                }
                .setNegativeButton(t("common.cancel"), null).show()
        }
        poolCard.addView(addPoolBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(10), 0, 0) })
        list.addView(poolCard, cardParams())

        // Public proxies: seeds + test all + find active per country.
        val pubCard = card()
        pubCard.addView(label(t("proxy.publicTitle"), 16f, cText, true))
        pubCard.addView(label(t("proxy.publicWarning"), 12f, cMuted).apply { setPadding(0, dp(6), 0, dp(gapDp)) })
        if (pubBusy.isNotEmpty()) pubCard.addView(label(pubBusy, 13f, cAccent))
        val testAllBtn = smallButton(t("proxy.testAll"))
        testAllBtn.setOnClickListener { testPublicSeeds() }
        pubCard.addView(testAllBtn, LinearLayout.LayoutParams(-1, -2))
        val countrySpinner = Spinner(this)
        countrySpinner.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, PubProxy.COUNTRIES)
        countrySpinner.setSelection(PubProxy.COUNTRIES.indexOf(pubCountry).coerceAtLeast(0))
        countrySpinner.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                pubCountry = PubProxy.COUNTRIES[position]
            }
            override fun onNothingSelected(parent: AdapterView<*>?) {}
        }
        pubCard.addView(label(t("proxy.country"), 12f, cMuted, true).apply { setPadding(0, dp(14), 0, dp(6)) })
        pubCard.addView(styleSpinner(countrySpinner), LinearLayout.LayoutParams(-1, -2))
        val findBtn = smallButton(t("proxy.findActive"), primary = true)
        findBtn.setOnClickListener { findActiveProxies() }
        pubCard.addView(findBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(gapDp), 0, 0) })
        for ((host, port) in pubResults) {
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                minimumHeight = dp(56)
                setPadding(0, dp(gapDp), 0, 0)
            }
            row.addView(label("$pubCountry $host:$port · ${pubStatus["$host:$port"] ?: t("proxy.active")}", 13f, cText),
                LinearLayout.LayoutParams(0, -2, 1f))
            val useBtn = smallButton(t("proxy.use"))
            useBtn.setOnClickListener {
                val preset = savePublicPreset(host, port)
                activateProxy(preset.id) { err -> if (err != null) Toast.makeText(this@MainActivity, err, Toast.LENGTH_LONG).show(); buildHome() }
            }
            row.addView(useBtn)
            pubCard.addView(row)
        }
        list.addView(pubCard, cardParams())
        content.addView(scrollWrap(list), LinearLayout.LayoutParams(-1, -1))
    }

    private fun savePublicPreset(host: String, port: Int): ProxyPreset {
        val existing = proxyManager.presets.firstOrNull { it.host == host && it.port == port }
        if (existing != null) return existing
        val preset = ProxyPreset(
            id = "pub-" + "$host:$port".replace(".", "-").replace(":", "-"),
            name = "$pubCountry $host:$port", type = "socks5", host = host, port = port
        )
        proxyManager.presets.add(preset)
        proxyManager.save(prefs)
        return preset
    }

    private fun testPublicSeeds() {
        if (pubBusy.isNotEmpty()) return
        pubBusy = t("proxy.testing")
        buildHome()
        Thread {
            val seeds = PubProxy.SEEDS.map { (c, h, p) ->
                proxyManager.presets.firstOrNull { it.host == h && it.port == p }
                    ?: ProxyPreset("tmp-$h-$p", "$c $h:$p", "socks5", h, p)
            }
            for ((i, preset) in seeds.withIndex()) {
                runOnUiThread {
                    pubBusy = t("proxy.testingProgress", "x" to "${i + 1}/${seeds.size}")
                    buildHome()
                }
                val started = System.currentTimeMillis()
                pubStatus["${preset.host}:${preset.port}"] = try {
                    val ip = proxyManager.testPreset(preset)
                    "${t("proxy.active")} · ${System.currentTimeMillis() - started} ms · $ip"
                } catch (e: Exception) { t("proxy.dead") }
            }
            runOnUiThread { pubBusy = ""; buildHome() }
        }.start()
    }

    private fun findActiveProxies() {
        if (pubBusy.isNotEmpty()) return
        pubBusy = t("proxy.testing")
        pubResults = emptyList()
        buildHome()
        Thread {
            val found = mutableListOf<Pair<String, Int>>()
            try {
                val candidates = PubProxy.fetchCandidates(pubCountry)
                    .filter { (h, p) -> proxyManager.presets.none { it.host == h && it.port == p } }
                    .take(40)
                for ((i, cand) in candidates.withIndex()) {
                    if (found.size >= 5) break
                    runOnUiThread {
                        pubBusy = t("proxy.testingProgress", "x" to "${i + 1}/${candidates.size} · ${found.size}")
                        buildHome()
                    }
                    val preset = ProxyPreset("tmp", "tmp", "socks5", cand.first, cand.second)
                    val started = System.currentTimeMillis()
                    try {
                        val ip = proxyManager.testPreset(preset)
                        pubStatus["${cand.first}:${cand.second}"] =
                            "${t("proxy.active")} · ${System.currentTimeMillis() - started} ms · $ip"
                        found.add(cand)
                    } catch (e: Exception) { /* dead candidate, keep scanning */ }
                }
            } catch (e: Exception) {
                runOnUiThread { Toast.makeText(this, e.message ?: t("proxy.dead"), Toast.LENGTH_LONG).show() }
            }
            runOnUiThread { pubBusy = ""; pubResults = found; buildHome() }
        }.start()
    }

    // ---------------- split ----------------

    private fun destroySplitWebViews() {
        for (wv in splitWebViews) {
            (wv.parent as? ViewGroup)?.removeView(wv)
            try { wv.stopLoading(); wv.destroy() } catch (e: Exception) { /* gone */ }
        }
        splitWebViews.clear()
    }

    private fun buildSplitTab(content: LinearLayout) {
        destroySplitWebViews()
        val accs = visibleAccounts()
        val landscape = resources.configuration.orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(edgeDp), dp(4), dp(edgeDp), dp(gapDp))
        }
        fun accountSpinner(current: String, onPick: (String) -> Unit): Spinner {
            val spinner = Spinner(this)
            spinner.adapter = ArrayAdapter(
                this, android.R.layout.simple_spinner_dropdown_item,
                accs.map { it.name }.ifEmpty { listOf("-") }
            )
            val idx = accs.indexOfFirst { it.id == current }
            if (idx >= 0) spinner.setSelection(idx)
            spinner.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
                override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                    accs.getOrNull(position)?.let { onPick(it.id) }
                }
                override fun onNothingSelected(parent: AdapterView<*>?) {}
            }
            return styleSpinner(spinner)
        }
        if (splitA.isEmpty()) splitA = accs.getOrNull(0)?.id ?: ""
        if (splitB.isEmpty()) splitB = accs.getOrNull(1)?.id ?: splitA
        bar.addView(label(if (landscape) t("split.left") else t("split.top"), 12f, cMuted, true).apply {
            setPadding(0, 0, dp(8), 0)
        })
        bar.addView(accountSpinner(splitA) { id -> if (id != splitA) { splitA = id; buildHome() } },
            LinearLayout.LayoutParams(0, -2, 1f))
        val swapBtn = smallButton(t("split.swap"))
        swapBtn.setOnClickListener { val tmp = splitA; splitA = splitB; splitB = tmp; buildHome() }
        bar.addView(swapBtn, LinearLayout.LayoutParams(-2, -2).apply { setMargins(dp(8), 0, dp(8), 0) })
        bar.addView(label(if (landscape) t("split.right") else t("split.bottom"), 12f, cMuted, true).apply {
            setPadding(0, 0, dp(8), 0)
        })
        bar.addView(accountSpinner(splitB) { id -> if (id != splitB) { splitB = id; buildHome() } },
            LinearLayout.LayoutParams(0, -2, 1f))
        content.addView(bar)

        if (accs.isEmpty()) {
            val c = card(); c.addView(label(t("home.emptyService"), 14f, cMuted))
            val wrap = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            wrap.addView(c, cardParams())
            content.addView(scrollWrap(wrap), LinearLayout.LayoutParams(-1, -1))
            return
        }
        val panes = LinearLayout(this).apply {
            orientation = if (landscape) LinearLayout.HORIZONTAL else LinearLayout.VERTICAL
            setPadding(dp(9), 0, dp(9), dp(14))
        }
        for (accId in listOf(splitA, splitB)) {
            val acc = accs.firstOrNull { it.id == accId } ?: accs[0]
            val host = FrameLayout(this).apply { background = panelBg() }
            val wv = createWebView(acc, host, splitWebViews)
            splitWebViews.add(wv)
            host.addView(wv, FrameLayout.LayoutParams(-1, -1))
            panes.addView(host, LinearLayout.LayoutParams(
                if (landscape) 0 else -1, if (landscape) -1 else 0, 1f
            ).apply { setMargins(dp(5), dp(5), dp(5), dp(5)) })
            wv.loadUrl(acc.lastUrl ?: serviceOf(acc.serviceId).home)
        }
        content.addView(panes, LinearLayout.LayoutParams(-1, 0, 1f))
    }

    // ---------------- settings + backup ----------------

    private fun buildSettingsTab(content: LinearLayout) {
        val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val appearance = card()
        appearance.addView(label(t("settings.title"), 17f, cText, true))
        val themeBtn = smallButton(t(if (dark) "theme.light" else "theme.dark"))
        themeBtn.setOnClickListener { toggleTheme() }
        appearance.addView(themeBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(10), 0, 0) })
        val langBtn = smallButton(t("lang.button"))
        langBtn.setOnClickListener { toggleLocale() }
        appearance.addView(langBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(gapDp), 0, 0) })
        list.addView(appearance, cardParams())

        val syncCard = card()
        syncCard.addView(label(t("settings.syncBackup"), 16f, cText, true))
        val exportBtn = smallButton(t("export.title"))
        exportBtn.setOnClickListener { exportSync() }
        syncCard.addView(exportBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(10), 0, 0) })
        val importBtn = smallButton(t("import.title"))
        importBtn.setOnClickListener { importSync() }
        syncCard.addView(importBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(gapDp), 0, 0) })
        val backupOutBtn = smallButton(t("backup.export"))
        backupOutBtn.setOnClickListener { askBackupPassword(export = true) }
        syncCard.addView(backupOutBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(gapDp), 0, 0) })
        val backupInBtn = smallButton(t("backup.import"))
        backupInBtn.setOnClickListener { askBackupPassword(export = false) }
        syncCard.addView(backupInBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(gapDp), 0, 0) })
        list.addView(syncCard, cardParams())

        val about = card()
        about.addView(label(t("settings.about"), 16f, cText, true))
        about.addView(label(t("settings.version", "x" to "1.2.0"), 13f, cMuted).apply { setPadding(0, dp(6), 0, dp(4)) })
        val updateBtn = smallButton(t("update.check"), primary = true)
        updateBtn.setOnClickListener { checkForUpdate(updateBtn) }
        about.addView(updateBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(6), 0, dp(10)) })
        about.addView(label(t("home.disclaimer"), 13f, cMuted))
        list.addView(about, cardParams())
        content.addView(scrollWrap(list), LinearLayout.LayoutParams(-1, -1))
    }


    /** Settings -> About -> Check for updates. Same GitHub Releases
     *  check as Windows; installing stays with the Android installer. */
    private fun checkForUpdate(btn: Button) {
        btn.isEnabled = false
        btn.text = t("update.checking")
        Thread {
            val info = UpdateCheck.check()
            runOnUiThread {
                btn.isEnabled = true
                btn.text = t("update.check")
                when {
                    info.error.isNotEmpty() -> AlertDialog.Builder(this)
                        .setTitle(t("update.check"))
                        .setMessage(t("update.failed", "x" to info.error))
                        .setPositiveButton(t("sync.ok"), null)
                        .show()
                    info.updateAvailable -> {
                        val msg = StringBuilder(t("update.available", "x" to info.latest))
                        if (info.notes.isNotBlank()) {
                            msg.append("\n\n").append(t("update.notes")).append("\n")
                                .append(info.notes.replace(Regex("[#>*`]"), "").take(800))
                        }
                        AlertDialog.Builder(this)
                            .setTitle(t("update.check"))
                            .setMessage(msg.toString())
                            .setPositiveButton(t("update.download")) { _, _ ->
                                val url = info.apkUrl.ifEmpty { info.htmlUrl }
                                if (url.isNotEmpty()) {
                                    try {
                                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                                    } catch (e: ActivityNotFoundException) {
                                        Toast.makeText(this, t("proxy.noFilePicker"), Toast.LENGTH_SHORT).show()
                                    }
                                }
                            }
                            .setNegativeButton(t("common.cancel"), null)
                            .show()
                    }
                    else -> Toast.makeText(
                        this, t("update.upToDate", "x" to info.current), Toast.LENGTH_LONG
                    ).show()
                }
            }
        }.start()
    }

    private fun askBackupPassword(export: Boolean) {
        val input = EditText(this).apply {
            hint = t("backup.passwordHint")
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            setTextColor(cText); setHintTextColor(cMuted)
            styleInput(this)
        }
        AlertDialog.Builder(this)
            .setTitle(t("backup.password"))
            .setView(input)
            .setPositiveButton(t("sync.ok")) { _, _ ->
                val password = input.text.toString()
                if (password.isEmpty()) return@setPositiveButton
                pendingBackupPassword = password
                val intent = if (export) {
                    Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "application/octet-stream"
                        putExtra(Intent.EXTRA_TITLE, "omni-gate-backup.omnigate")
                    }
                } else {
                    Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                }
                try {
                    startActivityForResult(intent, if (export) REQ_EXPORT_BACKUP else REQ_IMPORT_BACKUP)
                } catch (e: ActivityNotFoundException) {
                    pendingBackupPassword = ""
                    Toast.makeText(this, t("proxy.noFilePicker"), Toast.LENGTH_SHORT).show()
                }
            }
            .setNegativeButton(t("common.cancel"), null)
            .show()
    }

    private fun buildBackupPayload(): String {
        val root = JSONObject()
        root.put("format", "omni-gate-backup")
        root.put("version", 1)
        root.put("exportedAt", nowIso())
        root.put("sync", buildSyncPayload(accounts, customServices, notes))
        val presetArr = JSONArray()
        proxyManager.presets.forEach { presetArr.put(it.toJson()) }
        root.put("proxy", JSONObject().apply {
            put("activeId", proxyManager.activeId ?: JSONObject.NULL)
            put("presets", presetArr)
        })
        val poolArr = JSONArray()
        pools.forEach { poolArr.put(it.toJson()) }
        root.put("pools", poolArr)
        root.put("theme", if (dark) "dark" else "light")
        root.put("locale", locale)
        return root.toString()
    }

    private fun importBackupPayload(payload: JSONObject) {
        if (payload.optString("format") != "omni-gate-backup") {
            throw IllegalStateException("invalid-backup")
        }
        // Accounts/notes: our own "sync" object, or a Windows backup whose
        // accounts are store records (name instead of label).
        val syncObj = payload.optJSONObject("sync")
        if (syncObj != null) {
            mergeSyncPayload(accounts, customServices, notes, syncObj)
        } else {
            val converted = JSONObject().apply {
                put("format", "omni-gate-sync"); put("version", 1)
                val accArr = JSONArray()
                val rawAccs = payload.optJSONArray("accounts") ?: JSONArray()
                for (i in 0 until rawAccs.length()) {
                    val raw = rawAccs.optJSONObject(i) ?: continue
                    if (raw.optString("syncId").isBlank()) continue
                    accArr.put(JSONObject().apply {
                        put("syncId", raw.optString("syncId"))
                        val svc = raw.optString("serviceId", "muse")
                        if (svc.startsWith("custom-")) {
                            put("serviceId", "custom")
                            put("serviceSyncId", raw.optString("serviceSyncId").ifBlank { svc.removePrefix("custom-") })
                        } else {
                            put("serviceId", svc); put("serviceSyncId", JSONObject.NULL)
                        }
                        put("label", raw.optString("name").ifBlank { raw.optString("label", "Account") })
                        put("loginHint", raw.optString("loginHint"))
                        put("plan", raw.optString("plan"))
                        put("note", raw.optString("note"))
                        put("favorite", raw.optBoolean("favorite", false))
                        put("updatedAt", raw.optString("updatedAt").ifBlank { nowIso() })
                        if (raw.has("deletedAt") && !raw.isNull("deletedAt")) put("deletedAt", raw.optString("deletedAt"))
                        else put("deletedAt", JSONObject.NULL)
                    })
                }
                put("accounts", accArr)
                put("services", payload.optJSONArray("customServices") ?: JSONArray())
                put("notebook", payload.optJSONArray("notebook") ?: JSONArray())
            }
            mergeSyncPayload(accounts, customServices, notes, converted)
        }
        // Proxy presets: add missing, never overwrite local ones.
        val presets = payload.optJSONObject("proxy")?.optJSONArray("presets") ?: JSONArray()
        for (i in 0 until presets.length()) {
            val preset = ProxyPreset.fromJson(presets.optJSONObject(i) ?: continue) ?: continue
            val exists = proxyManager.presets.any {
                it.id == preset.id || (it.type == preset.type && it.host == preset.host &&
                    it.port == preset.port && it.config == preset.config)
            }
            if (!exists) proxyManager.presets.add(preset)
        }
        proxyManager.save(prefs)
        val poolArr = payload.optJSONArray("pools") ?: JSONArray()
        for (i in 0 until poolArr.length()) {
            val pool = try { ProxyPool.fromJson((poolArr.optJSONObject(i) ?: continue).toString()) } catch (e: Exception) { continue }
            if (pools.none { it.id == pool.id }) pools.add(pool)
        }
        savePools()
        saveAccounts(); saveCustomServices(); saveNotes()
    }

    // ---------------- creative studio (multi-agent, one Run, one output) ----------------

    private fun saveCreative() {
        val arr = JSONArray()
        for (a in creativeAgents) {
            arr.put(JSONObject().apply {
                put("role", a.role); put("task", a.task); put("criteria", a.criteria)
                put("accountId", a.accountId); put("dependsOn", JSONArray(a.dependsOn))
                put("status", a.status); put("result", a.result); put("error", a.error)
                put("synthesis", a.synthesis)
            })
        }
        prefs.edit().putString("creative_json", JSONObject().apply {
            put("goal", creativeGoal); put("orchestratorId", creativeOrchestratorId)
            put("agents", arr); put("final", creativeFinal); put("fallback", creativeFallback)
        }.toString()).apply()
    }

    private fun loadCreative() {
        if (creativeAgents.isNotEmpty() || creativeGoal.isNotEmpty()) return
        try {
            val root = JSONObject(prefs.getString("creative_json", "{}") ?: "{}")
            creativeGoal = root.optString("goal")
            creativeOrchestratorId = root.optString("orchestratorId")
            creativeFinal = root.optString("final")
            creativeFallback = root.optBoolean("fallback", false)
            val arr = root.optJSONArray("agents") ?: JSONArray()
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                val deps = mutableListOf<Int>()
                o.optJSONArray("dependsOn")?.let { d -> for (j in 0 until d.length()) deps.add(d.optInt(j)) }
                creativeAgents.add(CreativeAgent(
                    role = o.optString("role"), task = o.optString("task"),
                    criteria = o.optString("criteria"), accountId = o.optString("accountId"),
                    dependsOn = deps,
                    status = o.optString("status", "waiting").let { if (it == "running") "waiting" else it },
                    result = o.optString("result"), error = o.optString("error"),
                    synthesis = o.optBoolean("synthesis", false)
                ))
            }
        } catch (e: Exception) { /* corrupt: empty */ }
    }

    private fun accountSpinner(currentId: String, onPick: (String) -> Unit): Spinner {
        val accs = visibleAccounts()
        val spinner = Spinner(this)
        spinner.adapter = ArrayAdapter(
            this, android.R.layout.simple_spinner_dropdown_item,
            accs.map { it.name }.ifEmpty { listOf("-") }
        )
        val idx = accs.indexOfFirst { it.id == currentId }
        if (idx >= 0) spinner.setSelection(idx)
        spinner.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                accs.getOrNull(position)?.let { onPick(it.id) }
            }
            override fun onNothingSelected(parent: AdapterView<*>?) {}
        }
        return styleSpinner(spinner)
    }

    private fun statusText(status: String): String = when (status) {
        "running" -> t("creative.statusRunning")
        "done" -> t("creative.statusDone")
        "failed" -> t("creative.statusFailed")
        "cancelled" -> t("creative.statusCancelled")
        else -> t("creative.statusWaiting")
    }

    private fun buildCreativeTab(content: LinearLayout) {
        loadCreative()
        val accs = visibleAccounts()
        if (creativeOrchestratorId.isEmpty()) creativeOrchestratorId = accs.firstOrNull()?.id ?: ""
        val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

        val head = card()
        head.addView(label(t("creative.title"), 17f, cText, true))
        val goalInput = EditText(this).apply {
            setText(creativeGoal); hint = t("creative.goalHint")
            setTextColor(cText); setHintTextColor(cMuted)
            styleInput(this)
            minLines = 2; gravity = Gravity.TOP
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
        }
        head.addView(goalInput, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(10), 0, 0) })
        head.addView(label(t("creative.orchestrator"), 12f, cMuted, true).apply { setPadding(0, dp(14), 0, dp(6)) })
        head.addView(accountSpinner(creativeOrchestratorId) { creativeOrchestratorId = it; saveCreative() })
        val splitBtn = smallButton(t("creative.splitGoal"))
        splitBtn.setOnClickListener {
            creativeGoal = goalInput.text.toString().trim()
            splitCreativeGoal()
        }
        head.addView(splitBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(10), 0, 0) })
        if (creativeFallback) {
            head.addView(label(t("creative.fallbackNote"), 12f, cDanger).apply { setPadding(0, dp(8), 0, 0) })
        }
        list.addView(head, cardParams())

        for ((index, agent) in creativeAgents.withIndex()) {
            val c = card()
            val titleRow = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            }
            titleRow.addView(label(
                (if (agent.synthesis) "◆ " else "") + agent.role.ifBlank { "Agent ${index + 1}" },
                16f, cText, true
            ), LinearLayout.LayoutParams(0, -2, 1f))
            val pill = label(statusText(agent.status), 11f, if (agent.status == "failed") cDanger else cAccent, true).apply {
                background = rectBg(cSurfaceAlt, 14, cLine, 1)
                gravity = Gravity.CENTER; minimumHeight = dp(28)
                setPadding(dp(10), dp(6), dp(10), dp(6))
            }
            titleRow.addView(pill)
            c.addView(titleRow)
            if (agent.error.isNotBlank()) {
                c.addView(label(agent.error, 12f, cDanger).apply { setPadding(0, dp(6), 0, 0) })
            }
            fun field(value: String, hint: String, lines: Int, onChange: (String) -> Unit): EditText =
                EditText(this).apply {
                    setText(value); this.hint = hint
                    styleInput(this, 14)
                    minLines = lines; gravity = Gravity.TOP
                    inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
                    setOnFocusChangeListener { _, hasFocus -> if (!hasFocus) { onChange(text.toString()); saveCreative() } }
                }
            c.addView(field(agent.role, t("creative.role"), 1) { agent.role = it },
                LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(gapDp), 0, 0) })
            c.addView(field(agent.task, t("creative.task"), 3) { agent.task = it },
                LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(gapDp), 0, 0) })
            c.addView(field(agent.criteria, t("creative.criteria"), 1) { agent.criteria = it },
                LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(gapDp), 0, 0) })
            c.addView(label(t("creative.account"), 12f, cMuted, true).apply { setPadding(0, dp(14), 0, dp(6)) })
            c.addView(accountSpinner(agent.accountId) { agent.accountId = it; saveCreative() })
            if (agent.dependsOn.isNotEmpty()) {
                val depNames = agent.dependsOn.mapNotNull { creativeAgents.getOrNull(it)?.role }.joinToString(", ")
                c.addView(label("${t("creative.dependsOn")}: $depNames", 12f, cMuted))
            }
            val btnRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            if (agent.status == "failed" && !creativeRunning) {
                val retryBtn = smallButton(t("creative.retry"), primary = true)
                retryBtn.setOnClickListener { retryCreativeAgent(index) }
                btnRow.addView(retryBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(0, dp(12), dp(5), 0) })
            }
            val delBtn = smallButton(t("creative.deleteAgent"))
            delBtn.setOnClickListener {
                creativeAgents.removeAt(index)
                for (a in creativeAgents) {
                    a.dependsOn = a.dependsOn.filter { it != index }
                        .map { if (it > index) it - 1 else it }.toMutableList()
                }
                saveCreative(); buildHome()
            }
            btnRow.addView(delBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(dp(5), dp(12), 0, 0) })
            c.addView(btnRow)
            list.addView(c, cardParams())
        }

        val addAgentBtn = smallButton(t("creative.addAgent"))
        addAgentBtn.setOnClickListener {
            creativeAgents.add(CreativeAgent(
                role = "Agent ${creativeAgents.size + 1}", task = "",
                accountId = accs.getOrNull(creativeAgents.size % maxOf(1, accs.size))?.id ?: ""
            ))
            saveCreative(); buildHome()
        }
        list.addView(addAgentBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, 0, 0, dp(gapDp)) })

        // ONE Run button for the whole workflow.
        if (creativeRunning) {
            val cancelBtn = smallButton(t("creative.cancel"), primary = true)
            cancelBtn.setOnClickListener { cancelCreative() }
            list.addView(cancelBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, 0, 0, dp(gapDp)) })
        } else {
            val runBtn = smallButton(t("creative.run"), primary = true)
            runBtn.setOnClickListener {
                creativeGoal = goalInput.text.toString().trim()
                runCreative()
            }
            list.addView(runBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, 0, 0, dp(gapDp)) })
        }

        // ONE final output.
        val finalCard = card()
        finalCard.addView(label(t("creative.finalOutput"), 16f, cText, true))
        val imageUrl = extractImageUrl(creativeFinal)
        if (imageUrl != null) {
            val img = ImageView(this).apply {
                scaleType = ImageView.ScaleType.FIT_CENTER
                adjustViewBounds = true
                background = rectBg(cSurfaceAlt, 16, cLine, 1)
            }
            finalCard.addView(img, LinearLayout.LayoutParams(-1, dp(320)).apply { setMargins(0, dp(10), 0, 0) })
            Thread {
                try {
                    val bmp = java.net.URL(imageUrl).openStream().use { BitmapFactory.decodeStream(it) }
                    runOnUiThread { if (bmp != null) img.setImageBitmap(bmp) }
                } catch (e: Exception) { /* caption below still shows the link */ }
            }.start()
            val caption = creativeFinal.replace(Regex("""!\[[^\]]*]\([^)]+\)"""), "")
                .replace(imageUrl, "").trim()
            if (caption.isNotEmpty()) finalCard.addView(label(caption, 14f, cText).apply { setPadding(0, dp(gapDp), 0, 0) })
        } else {
            finalCard.addView(label(
                creativeFinal.ifBlank { t("creative.noFinal") }, 14f,
                if (creativeFinal.isBlank()) cMuted else cText
            ).apply { setPadding(0, dp(gapDp), 0, 0); setTextIsSelectable(true) })
        }
        if (creativeFinal.isNotBlank()) {
            val copyBtn = smallButton(t("creative.copyFinal"))
            copyBtn.setOnClickListener {
                val cm = getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager
                cm.setPrimaryClip(android.content.ClipData.newPlainText("Omni Gate", creativeFinal))
                Toast.makeText(this, t("creative.copied"), Toast.LENGTH_SHORT).show()
            }
            finalCard.addView(copyBtn, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(10), 0, 0) })
        }
        list.addView(finalCard, cardParams())
        content.addView(scrollWrap(list), LinearLayout.LayoutParams(-1, -1))
    }

    private fun extractImageUrl(text: String): String? {
        val md = Regex("""!\[[^\]]*]\((https?://[^)\s]+)\)""").find(text)
        if (md != null) return md.groupValues[1]
        val bare = Regex("""https?://\S+\.(?:png|jpe?g|webp|gif)(?:\?\S*)?""", RegexOption.IGNORE_CASE).find(text)
        return bare?.value
    }

    private fun splitCreativeGoal() {
        if (creativeGoal.isBlank()) {
            Toast.makeText(this, t("creative.needGoal"), Toast.LENGTH_SHORT).show(); return
        }
        val acc = visibleAccounts().firstOrNull { it.id == creativeOrchestratorId }
        if (acc == null) {
            Toast.makeText(this, t("creative.needAccount"), Toast.LENGTH_LONG).show(); return
        }
        Toast.makeText(this, t("creative.splitting"), Toast.LENGTH_SHORT).show()
        runPromptOnAccount(acc, orchestratorPrompt(creativeGoal, locale == "id")) { result, error ->
            val parsed = if (error == null && result != null) parseOrchestratorPlan(result) else null
            creativeFallback = parsed == null
            creativeAgents = (parsed ?: fallbackAgentPlan(creativeGoal, locale == "id")).toMutableList()
            val accs = visibleAccounts()
            for ((i, agent) in creativeAgents.withIndex()) {
                if (agent.accountId.isEmpty() && accs.isNotEmpty()) {
                    agent.accountId = if (agent.synthesis) acc.id else accs[i % accs.size].id
                }
                agent.status = "waiting"; agent.result = ""; agent.error = ""
            }
            creativeFinal = ""
            saveCreative()
            if (currentTab == "creative") buildHome()
        }
    }

    private fun runCreative() {
        if (creativeAgents.isEmpty()) { splitCreativeGoal(); return }
        if (visibleAccounts().isEmpty()) {
            Toast.makeText(this, t("creative.needAccount"), Toast.LENGTH_LONG).show(); return
        }
        for (agent in creativeAgents) {
            if (agent.status != "done") { agent.status = "waiting"; agent.error = "" }
        }
        creativeRunning = true
        creativeCancelled = false
        saveCreative(); buildHome()
        scheduleCreative()
    }

    private fun retryCreativeAgent(index: Int) {
        val agent = creativeAgents.getOrNull(index) ?: return
        agent.status = "waiting"; agent.error = ""; agent.result = ""
        // Dependents that never ran go back to waiting too.
        var changed = true
        while (changed) {
            changed = false
            for ((i, a) in creativeAgents.withIndex()) {
                if (a.status == "failed" || a.status == "cancelled") {
                    if (a.dependsOn.any { creativeAgents.getOrNull(it)?.status == "waiting" }) {
                        a.status = "waiting"; a.error = ""; changed = true
                    }
                }
                if (i == index) continue
            }
        }
        creativeRunning = true
        creativeCancelled = false
        saveCreative(); buildHome()
        scheduleCreative()
    }

    private fun cancelCreative() {
        creativeCancelled = true
        creativeRunning = false
        for (agent in creativeAgents) {
            if (agent.status == "running" || agent.status == "waiting") agent.status = "cancelled"
        }
        destroyCreativeWebViews()
        saveCreative(); buildHome()
    }

    private fun destroyCreativeWebViews() {
        for ((_, wv) in creativeWebViews) {
            (wv.parent as? ViewGroup)?.removeView(wv)
            try { wv.stopLoading(); wv.destroy() } catch (e: Exception) { /* gone */ }
        }
        creativeWebViews.clear()
        creativeBusyAccounts.clear()
    }

    private fun scheduleCreative() {
        if (creativeCancelled) return
        var anyRunning = false
        var anyWaiting = false
        for ((index, agent) in creativeAgents.withIndex()) {
            when (agent.status) {
                "running" -> anyRunning = true
                "waiting" -> {
                    anyWaiting = true
                    val depsDone = agent.dependsOn.all {
                        creativeAgents.getOrNull(it)?.status == "done"
                    }
                    val depFailed = agent.dependsOn.any {
                        val st = creativeAgents.getOrNull(it)?.status
                        st == "failed" || st == "cancelled"
                    }
                    if (depFailed) {
                        agent.status = "failed"
                        agent.error = t("creative.failedStage", "x" to "dependency")
                    } else if (depsDone) {
                        val acc = visibleAccounts().firstOrNull { it.id == agent.accountId }
                            ?: visibleAccounts().firstOrNull()
                        if (acc == null) {
                            agent.status = "failed"
                            agent.error = t("creative.needAccount")
                        } else if (acc.id !in creativeBusyAccounts) {
                            agent.accountId = acc.id
                            agent.status = "running"
                            anyRunning = true
                            val predecessors = agent.dependsOn.mapNotNull { dep ->
                                creativeAgents.getOrNull(dep)?.let { it.role to it.result }
                            }
                            val prompt = agentPrompt(creativeGoal, agent, predecessors, locale == "id")
                            saveCreative()
                            if (currentTab == "creative") buildHome()
                            runPromptOnAccount(acc, prompt) { result, error ->
                                if (creativeCancelled) return@runPromptOnAccount
                                if (error == null && !result.isNullOrBlank()) {
                                    agent.status = "done"; agent.result = result; agent.error = ""
                                } else {
                                    agent.status = "failed"
                                    agent.error = error ?: t("creative.failedStage", "x" to "empty")
                                }
                                saveCreative()
                                scheduleCreative()
                            }
                        }
                    }
                }
            }
        }
        val allSettled = creativeAgents.all {
            it.status == "done" || it.status == "failed" || it.status == "cancelled"
        }
        if (allSettled || (!anyRunning && !anyWaiting)) {
            creativeRunning = false
            val synthesis = creativeAgents.lastOrNull { it.synthesis && it.status == "done" }
            val lastDone = creativeAgents.lastOrNull { it.status == "done" }
            creativeFinal = synthesis?.result ?: lastDone?.result ?: creativeFinal
            saveCreative()
        }
        if (currentTab == "creative" && browserContainer.visibility != View.VISIBLE) buildHome()
    }

    /**
     * Send one prompt through a registered Muse account's own WebView
     * session (composer automation, same approach as Windows) and call
     * back with the assistant reply or an honest stage error.
     */
    private fun runPromptOnAccount(acc: Account, prompt: String, callback: (String?, String?) -> Unit) {
        if (acc.id in creativeBusyAccounts) {
            callback(null, t("creative.failedStage", "x" to "busy"))
            return
        }
        creativeBusyAccounts.add(acc.id)
        val host = FrameLayout(this).apply { alpha = 0.02f; isClickable = false }
        root.addView(host, FrameLayout.LayoutParams(dp(360), dp(560), Gravity.BOTTOM))
        val stack = mutableListOf<WebView>()
        val wv = createWebView(acc, host, stack)
        stack.add(wv)
        creativeWebViews[acc.id] = wv
        host.addView(wv, FrameLayout.LayoutParams(-1, -1))
        var finished = false
        val handler = android.os.Handler(android.os.Looper.getMainLooper())
        fun finish(result: String?, error: String?) {
            if (finished) return
            finished = true
            creativeBusyAccounts.remove(acc.id)
            creativeWebViews.remove(acc.id)
            handler.removeCallbacksAndMessages(null)
            (host.parent as? ViewGroup)?.removeView(host)
            try { wv.stopLoading(); wv.destroy() } catch (e: Exception) { /* gone */ }
            callback(result, error)
        }
        val deadline = System.currentTimeMillis() + 180_000
        var injected = false
        fun poll() {
            if (finished) return
            if (creativeCancelled) { finish(null, t("creative.statusCancelled")); return }
            if (System.currentTimeMillis() > deadline) {
                finish(null, t("creative.failedStage", "x" to "timeout")); return
            }
            wv.evaluateJavascript("window.__omniState ? JSON.stringify(window.__omniState) : ''") { raw ->
                if (finished) return@evaluateJavascript
                val text = try {
                    if (raw == null || raw == "null" || raw == "\"\"") "" else JSONObject("{\"v\":$raw}").optString("v")
                } catch (e: Exception) { "" }
                if (text.isNotBlank()) {
                    try {
                        val state = JSONObject(text)
                        when (state.optString("stage")) {
                            "done" -> {
                                val result = state.optString("result")
                                if (result.isBlank()) finish(null, t("creative.failedStage", "x" to "empty"))
                                else finish(result, null)
                                return@evaluateJavascript
                            }
                            "error" -> {
                                finish(null, t("creative.failedStage", "x" to state.optString("error", "page")))
                                return@evaluateJavascript
                            }
                        }
                    } catch (e: Exception) { /* keep polling */ }
                }
                handler.postDelayed({ poll() }, 2000)
            }
        }
        val promptJson = JSONObject.quote(prompt)
        val previousClient = wv.webViewClient
        wv.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                previousClient.shouldOverrideUrlLoading(view, request)
            override fun onPageFinished(view: WebView?, url: String?) {
                previousClient.onPageFinished(view, url)
                if (!injected && view != null) {
                    injected = true
                    handler.postDelayed({
                        if (!finished) {
                            view.evaluateJavascript(composerScript(promptJson), null)
                            poll()
                        }
                    }, 2500)
                }
            }
        }
        wv.loadUrl(serviceOf(acc.serviceId).home)
        // If the page was already loaded from cache and onPageFinished is
        // slow, the deadline in poll() still bounds the run; also inject
        // once after 20s as a fallback.
        handler.postDelayed({
            if (!finished && !injected) {
                injected = true
                wv.evaluateJavascript(composerScript(promptJson), null)
                poll()
            }
        }, 20000)
    }

    private fun composerScript(promptJson: String): String = """
        (function() {
          if (window.__omniState && window.__omniState.stage === 'running') return;
          var prompt = $promptJson;
          window.__omniState = { stage: 'running', result: '', error: '' };
          function assistantTexts() {
            var nodes = document.querySelectorAll(
              '[data-message-author-role="assistant"],[data-role="assistant"],[class*="assistant-message"],[class*="AssistantMessage"]');
            var out = [];
            nodes.forEach(function(n) { var t = (n.innerText || '').trim(); if (t) out.push(t); });
            return out;
          }
          function findComposer() {
            var cands = document.querySelectorAll('textarea,[contenteditable="true"],[role="textbox"]');
            var best = null;
            cands.forEach(function(el) {
              var label = ((el.getAttribute('placeholder') || '') + ' ' +
                (el.getAttribute('aria-label') || '')).toLowerCase();
              if (label.indexOf('search') >= 0 || label.indexOf('cari') >= 0) return;
              var r = el.getBoundingClientRect();
              if (r.width < 80 || r.height < 20) return;
              if (!best || label.indexOf('message') >= 0 || label.indexOf('pesan') >= 0) best = el;
            });
            return best;
          }
          var tries = 0;
          var baseline = assistantTexts();
          var timer = setInterval(function() {
            tries++;
            var composer = findComposer();
            if (!composer) {
              var bodyText = (document.body.innerText || '').toLowerCase();
              if (bodyText.indexOf('log in') >= 0 || bodyText.indexOf('masuk') >= 0) {
                clearInterval(timer);
                window.__omniState = { stage: 'error', error: 'not-logged-in' };
              } else if (tries > 30) {
                clearInterval(timer);
                window.__omniState = { stage: 'error', error: 'composer-not-found' };
              }
              return;
            }
            clearInterval(timer);
            composer.focus();
            if (composer.tagName === 'TEXTAREA' || composer.tagName === 'INPUT') {
              var setter = Object.getOwnPropertyDescriptor(
                Object.getPrototypeOf(composer), 'value');
              if (setter && setter.set) setter.set.call(composer, prompt);
              else composer.value = prompt;
              composer.dispatchEvent(new Event('input', { bubbles: true }));
              composer.dispatchEvent(new Event('change', { bubbles: true }));
            } else {
              document.execCommand('selectAll', false, null);
              document.execCommand('insertText', false, prompt);
              composer.dispatchEvent(new Event('input', { bubbles: true }));
            }
            setTimeout(function() {
              var sendBtn = null;
              document.querySelectorAll('button').forEach(function(b) {
                var label = ((b.getAttribute('aria-label') || '') + ' ' +
                  (b.innerText || '')).toLowerCase();
                if (label.indexOf('send') >= 0 || label.indexOf('kirim') >= 0) sendBtn = b;
              });
              if (sendBtn && !sendBtn.disabled) sendBtn.click();
              else {
                composer.dispatchEvent(new KeyboardEvent('keydown',
                  { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
              }
              var lastText = '';
              var stable = 0;
              var waitTimer = setInterval(function() {
                var texts = assistantTexts();
                var fresh = texts.filter(function(t) { return baseline.indexOf(t) < 0; });
                var current = fresh.length ? fresh[fresh.length - 1] : '';
                if (!current && texts.length && texts[texts.length - 1] !== prompt) {
                  var last = texts[texts.length - 1];
                  if (baseline.indexOf(last) < 0) current = last;
                }
                if (current && current === lastText) {
                  stable++;
                  if (stable >= 3) {
                    clearInterval(waitTimer);
                    window.__omniState = { stage: 'done', result: current };
                  }
                } else {
                  stable = 0;
                  lastText = current;
                }
              }, 2000);
              setTimeout(function() {
                clearInterval(waitTimer);
                if (window.__omniState.stage === 'running') {
                  if (lastText) window.__omniState = { stage: 'done', result: lastText };
                  else window.__omniState = { stage: 'error', error: 'no-reply' };
                }
              }, 170000);
            }, 600);
          }, 1000);
        })();
    """.trimIndent()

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
