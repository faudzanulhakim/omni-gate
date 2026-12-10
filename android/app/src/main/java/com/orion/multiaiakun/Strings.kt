package com.orion.multiaiakun

/**
 * UI strings for the Android app (English + Indonesian).
 *
 * Every user-visible string goes through [AppStrings.get] via
 * MainActivity.t(). No Indonesian copy is hardcoded in MainActivity —
 * the 'id' table is the only place Indonesian text lives.
 *
 * Locale values: 'en' | 'id'. Default is 'id' (the language the app
 * shipped with), stored in SharedPreferences next to the theme.
 * Placeholders use {name} and are replaced by the caller.
 */
object AppStrings {
    private val en: Map<String, String> = mapOf(
        "app.tagline" to "One door for all your Muse accounts.",
        "webview.updateTitle" to "WebView needs an update",
        "webview.updateMessage" to "This app needs the latest Android System WebView so each account's login stays separate. Update it via the Play Store, then reopen the app. Without it, all accounts will share the same login session.",
        "webview.openStore" to "Open Play Store",
        "webview.later" to "Later",
        "sync.exported" to "Sync file exported",
        "download.started" to "Download started: {name}",
        "download.failed" to "Download failed, opening in browser",
        "sync.exportFailed" to "Failed to export sync file",
        "sync.noStorageApp" to "No file storage app available",
        "sync.noPickerApp" to "No file picker app available",
        "sync.readFailed" to "Failed to read sync file",
        "sync.tooLarge" to "Sync file too large (max 1 MB)",
        "sync.invalidNotJson" to "Invalid sync file: not JSON",
        "sync.invalidWithErrors" to "Invalid sync file: {errors}",
        "sync.err.badFormat" to "format must be \"omni-gate-sync\".",
        "sync.err.badVersion" to "version must be 1.",
        "sync.err.badAccounts" to "accounts must be an array.",
        "sync.err.badServices" to "services must be an array.",
        "sync.importTitle" to "Import finished",
        "sync.importSummary" to "Added: {added}\nUpdated: {updated}\nDeleted: {deleted}\nConflicts: {conflicts}\nSkipped: {skipped}\nServices added: {servicesAdded}\nServices updated: {servicesUpdated}\nServices deleted: {servicesDeleted}",
        "sync.ok" to "OK",
        "ledger.accounts" to "ACCOUNTS",
        "ledger.services" to "SERVICES",
        "ledger.favorites" to "FAVORITES",
        "fav.band" to "★  MAIN SWITCH",
        "service.count" to "{n} ACCOUNTS",
        "home.addAccount" to "+ Add Account",
        "home.addAccountService" to "+ Add account",
        "home.emptyService" to "No accounts yet. Tap Add account to create a new login profile.",
        "home.disclaimer" to "Unofficial app. Not affiliated with Meta.",
        "home.webviewWarning" to "Note: the Android System WebView on this phone does not support separate profiles yet. Update WebView via the Play Store so each account's login stays separate.",
        "theme.light" to "Light theme",
        "theme.dark" to "Dark theme",
        "theme.button" to "Theme",
        "lang.button" to "Language: EN",
        "account.open" to "Open",
        "account.rename" to "Rename",
        "account.delete" to "Delete account",
        "account.lastOpened" to "Last opened: {host}",
        "account.neverOpened" to "Never opened",
        "account.deleted" to "Account deleted",
        "add.pickService" to "Add account — choose a service",
        "add.title" to "Add {service} account",
        "add.hint" to "Account name",
        "add.defaultName" to "Account {n}",
        "add.ok" to "Add",
        "rename.title" to "Rename account",
        "rename.ok" to "Save",
        "common.cancel" to "Cancel",
        "delete.title" to "Delete \"{name}\"?",
        "delete.message" to "The login and account data for this {service} account will be deleted from its profile.",
        "delete.ok" to "Delete",
        "browser.back" to "‹ List",
        "browser.home" to "Home",
        "browser.reload" to "Reload",
        "browser.addChip" to "+ Add",
        "export.title" to "Export sync",
        "import.title" to "Import sync"
    )

    private val id: Map<String, String> = mapOf(
        "app.tagline" to "Satu pintu untuk semua akun Muse kamu.",
        "webview.updateTitle" to "WebView perlu diperbarui",
        "webview.updateMessage" to "Aplikasi ini butuh Android System WebView versi terbaru agar login tiap akun terpisah. Perbarui lewat Play Store lalu buka ulang aplikasi. Tanpa itu, semua akun akan berbagi sesi login yang sama.",
        "webview.openStore" to "Buka Play Store",
        "webview.later" to "Nanti saja",
        "sync.exported" to "File sync berhasil diekspor",
        "download.started" to "Download dimulai: {name}",
        "download.failed" to "Download gagal, dibuka di browser",
        "sync.exportFailed" to "Gagal mengekspor file sync",
        "sync.noStorageApp" to "Tidak ada aplikasi penyimpanan file",
        "sync.noPickerApp" to "Tidak ada aplikasi pemilih file",
        "sync.readFailed" to "Gagal membaca file sync",
        "sync.tooLarge" to "File sync terlalu besar (maks 1 MB)",
        "sync.invalidNotJson" to "File sync tidak valid: bukan JSON",
        "sync.invalidWithErrors" to "File sync tidak valid: {errors}",
        "sync.err.badFormat" to "format harus \"omni-gate-sync\".",
        "sync.err.badVersion" to "version harus 1.",
        "sync.err.badAccounts" to "accounts harus berupa array.",
        "sync.err.badServices" to "services harus berupa array.",
        "sync.importTitle" to "Import sync selesai",
        "sync.importSummary" to "Ditambah: {added}\nDiperbarui: {updated}\nDihapus: {deleted}\nKonflik: {conflicts}\nDilewati: {skipped}\nLayanan ditambah: {servicesAdded}\nLayanan diperbarui: {servicesUpdated}\nLayanan dihapus: {servicesDeleted}",
        "sync.ok" to "OK",
        "ledger.accounts" to "AKUN",
        "ledger.services" to "LAYANAN",
        "ledger.favorites" to "FAVORIT",
        "fav.band" to "★  SAKLAR UTAMA",
        "service.count" to "{n} AKUN",
        "home.addAccount" to "+ Tambah Akun",
        "home.addAccountService" to "+ Tambah akun",
        "home.emptyService" to "Belum ada akun. Ketuk Tambah akun untuk membuat profil login baru.",
        "home.disclaimer" to "Aplikasi tidak resmi. Tidak berafiliasi dengan Meta.",
        "home.webviewWarning" to "Perhatian: Android System WebView di HP ini belum mendukung profil terpisah. Perbarui WebView lewat Play Store agar login tiap akun tidak tercampur.",
        "theme.light" to "Tema terang",
        "theme.dark" to "Tema gelap",
        "theme.button" to "Tema",
        "lang.button" to "Bahasa: ID",
        "account.open" to "Buka",
        "account.rename" to "Ganti nama",
        "account.delete" to "Hapus akun",
        "account.lastOpened" to "Terakhir dibuka: {host}",
        "account.neverOpened" to "Belum pernah dibuka",
        "account.deleted" to "Akun dihapus",
        "add.pickService" to "Tambah akun — pilih layanan",
        "add.title" to "Tambah akun {service}",
        "add.hint" to "Nama akun",
        "add.defaultName" to "Akun {n}",
        "add.ok" to "Tambah",
        "rename.title" to "Ganti nama akun",
        "rename.ok" to "Simpan",
        "common.cancel" to "Batal",
        "delete.title" to "Hapus \"{name}\"?",
        "delete.message" to "Login dan data akun {service} ini di aplikasi akan dihapus dari profilnya.",
        "delete.ok" to "Hapus",
        "browser.back" to "‹ Daftar",
        "browser.home" to "Beranda",
        "browser.reload" to "Muat ulang",
        "browser.addChip" to "+ Tambah",
        "export.title" to "Export sync",
        "import.title" to "Import sync"
    )

    fun get(locale: String, key: String, vararg pairs: Pair<String, String>): String {
        val table = if (locale == "en") en else id
        var text = table[key] ?: en[key] ?: key
        for ((name, value) in pairs) text = text.replace("{$name}", value)
        return text
    }
}
