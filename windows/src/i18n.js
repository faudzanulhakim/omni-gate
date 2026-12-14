'use strict';

// Language strings for the Windows UI (English + Indonesian).
//
// Shared by main.js (CommonJS require) and renderer.js (classic <script>
// tag in index.html): the module detects its environment and exposes the
// same API on both sides. No other file hardcodes UI copy — every
// user-visible string goes through t().
//
// Locale values: 'en' | 'id'. Default is 'id' (the UI language the app
// shipped with), stored in the JSON store next to `theme` (main.js).

const STRINGS = {
  en: {
    'brand.tagline': 'One door for all your Muse accounts.',
    'brand.logoAlt': 'Omni Gate logo',
    'ledger.aria': 'Account summary',
    'ledger.accounts': 'accounts',
    'ledger.services': 'services',
    'ledger.favorites': 'favorites',
    'add.addAccount': 'Add account',
    'empty.noAccounts': 'No accounts yet. Tap Add account to create your first account.',
    'fav.band': '★ Main switch',
    'fav.count': '{count} favorites',
    'fav.aria': 'Favorite accounts',
    'service.count': '{count} accounts',
    'service.aria': 'Service {name}',
    'account.renameTitle': 'Rename account',
    'account.renameAria': 'Rename account {name}',
    'account.deleteTitle': 'Delete account',
    'account.deleteAria': 'Delete account {name}',
    'account.defaultName': 'Account {n}',
    'account.defaultGeneric': 'Account',
    'name.addTitle': 'Add account',
    'name.addSub': 'New {service} account. Its login is separate from other accounts.',
    'name.addOk': 'Add',
    'name.renameTitle': 'Rename account',
    'name.renameOk': 'Save',
    'name.cancel': 'Cancel',
    'name.inputAria': 'Account name',
    'del.title': 'Delete account',
    'del.text': 'Delete "{name}"? The login and data of this account in the app will be deleted.',
    'del.cancel': 'Cancel',
    'del.ok': 'Delete',
    'toolbar.back': 'Back',
    'toolbar.forward': 'Forward',
    'toolbar.reload': 'Reload',
    'toolbar.home': 'Service home',
    'toolbar.external': 'Open in default browser',
    'zoom.outTitle': 'Zoom out (Ctrl+-)',
    'zoom.outAria': 'Zoom out',
    'zoom.inTitle': 'Zoom in (Ctrl++)',
    'zoom.inAria': 'Zoom in',
    'zoom.resetTitle': 'Click to reset to 100% (Ctrl+0)',
    'zoom.resetAria': 'Zoom level, click to reset',
    'placeholder.title': 'No account open yet',
    'placeholder.body': 'Tap Add account, name the account,\nthen log in as usual in this panel. Each account has its own login session\nand stays saved even when you switch accounts.',
    'placeholder.hint': 'Ctrl+1 .. Ctrl+9 = switch accounts without clicking · Ctrl++ / Ctrl+- = zoom · Ctrl+0 = reset zoom',
    'theme.lightTitle': 'Light theme — click for dark theme',
    'theme.darkTitle': 'Dark theme — click for light theme',
    'theme.title': 'Change theme',
    'lang.title': 'Language: English — click to switch to Indonesian',
    'lang.aria': 'Language: English. Click to switch to Indonesian.',
    'export.title': 'Export sync',
    'import.title': 'Import sync',
    'proxy.buttonTitle': 'Proxy settings',
    'proxy.buttonActiveTitle': 'Proxy on: {name} — click for settings',
    'proxy.title': 'Proxy (all accounts)',
    'proxy.sub': 'One proxy for every account. Switching proxy reloads the account pages.',
    'proxy.direct': 'Direct (no proxy)',
    'proxy.directSub': 'Use your normal connection',
    'proxy.empty': 'No proxies yet. Add one to route all accounts through it.',
    'proxy.add': 'Add proxy',
    'proxy.close': 'Close',
    'proxy.editTitle': 'Edit proxy',
    'proxy.deleteTitle': 'Delete proxy',
    'proxy.formAddTitle': 'Add proxy',
    'proxy.formEditTitle': 'Edit proxy',
    'proxy.name': 'Name',
    'proxy.namePlaceholder': 'e.g. US',
    'proxy.type': 'Type',
    'proxy.host': 'Host',
    'proxy.hostPlaceholder': 'proxy.example.com',
    'proxy.port': 'Port',
    'proxy.username': 'Username (optional)',
    'proxy.password': 'Password (optional)',
    'proxy.test': 'Test connection',
    'proxy.testing': 'Testing…',
    'proxy.testOk': 'Works. Exit IP: {ip}',
    'proxy.testFail': 'Failed: {error}',
    'proxy.save': 'Save',
    'proxy.cancel': 'Cancel',
    'proxy.invalidHost': 'Host is required.',
    'proxy.invalidPort': 'Port must be a number from 1 to 65535.',
    'proxy.config': 'WireGuard config (.conf)',
    'proxy.configPlaceholder': 'Paste the .conf contents, or import the file below.',
    'proxy.importConfig': 'Import .conf file',
    'proxy.invalidConfig': 'That does not look like a WireGuard config (needs [Interface] with PrivateKey and [Peer] with PublicKey + Endpoint).',
    'proxy.wireguardFailed': 'WireGuard failed to start: {error}',
    'disclaimer': 'Unofficial app — not affiliated.',
    'dl.started': 'Downloading {file}…',
    'dl.progress': 'Downloading {file} — {pct}% ({received} / {total})',
    'dl.progressUnknown': 'Downloading {file}… {received}',
    'dl.done': 'Saved: {file} (Downloads folder)',
    'dl.failed': 'Failed to download {file} ({state})',
    'dl.close': 'Close',
    'sync.summary': 'Import done: Added {added}, Updated {updated}, Deleted {deleted}, Conflicts {conflicts}, Skipped {skipped}. Services: Added {servicesAdded}, Updated {servicesUpdated}, Deleted {servicesDeleted}.',
    'sync.exporting': 'Exporting…',
    'sync.exported': 'Saved: {path}',
    'sync.exportCancelled': 'Export cancelled.',
    'sync.exportFailed': 'Export failed: {error}',
    'sync.importing': 'Importing…',
    'sync.importCancelled': 'Import cancelled.',
    'sync.importFailed': 'Import failed: {error}',
    'sync.unknownError': 'unknown',
    'sync.invalidSync': 'Invalid sync file: {details}',
    'sync.fileTooLarge': 'File is over 1 MB, rejected.',
    'sync.invalidJson': 'File is not valid JSON.',
    'sync.err.notObject': 'Sync file must be a JSON object.',
    'sync.err.badFormat': 'format must be "omni-gate-sync".',
    'sync.err.badVersion': 'version must be 1.',
    'sync.err.badAccounts': 'accounts must be an array.',
    'sync.err.badServices': 'services must be an array.',
  },
  id: {
    'brand.tagline': 'Satu pintu untuk semua akun Muse kamu.',
    'brand.logoAlt': 'Logo Omni Gate',
    'ledger.aria': 'Ringkasan akun',
    'ledger.accounts': 'akun',
    'ledger.services': 'layanan',
    'ledger.favorites': 'favorit',
    'add.addAccount': 'Tambah akun',
    'empty.noAccounts': 'Belum ada akun. Ketuk tombol Tambah akun untuk membuat akun pertama.',
    'fav.band': '★ Saklar utama',
    'fav.count': '{count} favorit',
    'fav.aria': 'Akun favorit',
    'service.count': '{count} akun',
    'service.aria': 'Layanan {name}',
    'account.renameTitle': 'Ganti nama',
    'account.renameAria': 'Ganti nama akun {name}',
    'account.deleteTitle': 'Hapus akun',
    'account.deleteAria': 'Hapus akun {name}',
    'account.defaultName': 'Akun {n}',
    'account.defaultGeneric': 'Akun',
    'name.addTitle': 'Tambah akun',
    'name.addSub': 'Akun {service} baru. Loginnya terpisah dari akun lain.',
    'name.addOk': 'Tambah',
    'name.renameTitle': 'Ganti nama akun',
    'name.renameOk': 'Simpan',
    'name.cancel': 'Batal',
    'name.inputAria': 'Nama akun',
    'del.title': 'Hapus akun',
    'del.text': 'Hapus "{name}"? Login dan data akun ini di aplikasi akan dihapus.',
    'del.cancel': 'Batal',
    'del.ok': 'Hapus',
    'toolbar.back': 'Kembali',
    'toolbar.forward': 'Maju',
    'toolbar.reload': 'Muat ulang',
    'toolbar.home': 'Beranda layanan',
    'toolbar.external': 'Buka di browser bawaan',
    'zoom.outTitle': 'Perkecil (Ctrl+-)',
    'zoom.outAria': 'Perkecil tampilan',
    'zoom.inTitle': 'Perbesar (Ctrl++)',
    'zoom.inAria': 'Perbesar tampilan',
    'zoom.resetTitle': 'Klik untuk reset ke 100% (Ctrl+0)',
    'zoom.resetAria': 'Ukuran zoom, klik untuk reset',
    'placeholder.title': 'Belum ada akun yang dibuka',
    'placeholder.body': 'Ketuk tombol Tambah akun, beri nama akunnya,\nlalu login seperti biasa di panel ini. Tiap akun punya sesi login sendiri\ndan tetap tersimpan walaupun kamu berpindah akun.',
    'placeholder.hint': 'Ctrl+1 .. Ctrl+9 = pindah akun tanpa klik · Ctrl++ / Ctrl+- = zoom · Ctrl+0 = reset zoom',
    'theme.lightTitle': 'Tema terang — klik untuk tema gelap',
    'theme.darkTitle': 'Tema gelap — klik untuk tema terang',
    'theme.title': 'Ganti tema',
    'lang.title': 'Bahasa: Indonesia — klik untuk beralih ke English',
    'lang.aria': 'Bahasa: Indonesia. Klik untuk beralih ke English.',
    'export.title': 'Export sync',
    'import.title': 'Import sync',
    'proxy.buttonTitle': 'Pengaturan proxy',
    'proxy.buttonActiveTitle': 'Proxy aktif: {name} — klik untuk pengaturan',
    'proxy.title': 'Proxy (semua akun)',
    'proxy.sub': 'Satu proxy untuk semua akun. Ganti proxy akan memuat ulang halaman akun.',
    'proxy.direct': 'Langsung (tanpa proxy)',
    'proxy.directSub': 'Pakai koneksi biasa',
    'proxy.empty': 'Belum ada proxy. Tambah satu untuk mengarahkan semua akun lewat proxy itu.',
    'proxy.add': 'Tambah proxy',
    'proxy.close': 'Tutup',
    'proxy.editTitle': 'Edit proxy',
    'proxy.deleteTitle': 'Hapus proxy',
    'proxy.formAddTitle': 'Tambah proxy',
    'proxy.formEditTitle': 'Edit proxy',
    'proxy.name': 'Nama',
    'proxy.namePlaceholder': 'mis. US',
    'proxy.type': 'Tipe',
    'proxy.host': 'Host',
    'proxy.hostPlaceholder': 'proxy.example.com',
    'proxy.port': 'Port',
    'proxy.username': 'Username (opsional)',
    'proxy.password': 'Password (opsional)',
    'proxy.test': 'Tes koneksi',
    'proxy.testing': 'Menguji…',
    'proxy.testOk': 'Berhasil. IP keluar: {ip}',
    'proxy.testFail': 'Gagal: {error}',
    'proxy.save': 'Simpan',
    'proxy.cancel': 'Batal',
    'proxy.invalidHost': 'Host wajib diisi.',
    'proxy.invalidPort': 'Port harus angka 1 sampai 65535.',
    'proxy.config': 'Konfigurasi WireGuard (.conf)',
    'proxy.configPlaceholder': 'Tempel isi file .conf, atau import filenya di bawah.',
    'proxy.importConfig': 'Import file .conf',
    'proxy.invalidConfig': 'Itu tidak terlihat seperti konfigurasi WireGuard (butuh [Interface] dengan PrivateKey dan [Peer] dengan PublicKey + Endpoint).',
    'proxy.wireguardFailed': 'WireGuard gagal menyala: {error}',
    'disclaimer': 'Aplikasi tidak resmi — tidak berafiliasi.',
    'dl.started': 'Mengunduh {file}…',
    'dl.progress': 'Mengunduh {file} — {pct}% ({received} / {total})',
    'dl.progressUnknown': 'Mengunduh {file}… {received}',
    'dl.done': 'Tersimpan: {file} (folder Downloads)',
    'dl.failed': 'Gagal mengunduh {file} ({state})',
    'dl.close': 'Tutup',
    'sync.summary': 'Import selesai: Ditambah {added}, Diperbarui {updated}, Dihapus {deleted}, Konflik {conflicts}, Dilewati {skipped}. Layanan: Ditambah {servicesAdded}, Diperbarui {servicesUpdated}, Dihapus {servicesDeleted}.',
    'sync.exporting': 'Mengekspor…',
    'sync.exported': 'Tersimpan: {path}',
    'sync.exportCancelled': 'Export dibatalkan.',
    'sync.exportFailed': 'Gagal export: {error}',
    'sync.importing': 'Mengimpor…',
    'sync.importCancelled': 'Import dibatalkan.',
    'sync.importFailed': 'Gagal import: {error}',
    'sync.unknownError': 'tidak diketahui',
    'sync.invalidSync': 'File sync tidak valid: {details}',
    'sync.fileTooLarge': 'File lebih dari 1 MB, ditolak.',
    'sync.invalidJson': 'File bukan JSON yang valid.',
    'sync.err.notObject': 'File sync harus berupa objek JSON.',
    'sync.err.badFormat': 'format harus "omni-gate-sync".',
    'sync.err.badVersion': 'version harus 1.',
    'sync.err.badAccounts': 'accounts harus berupa array.',
    'sync.err.badServices': 'services harus berupa array.',
  },
};

const DEFAULT_LOCALE = 'id';

function isLocale(value) {
  return value === 'en' || value === 'id';
}

function normalizeLocale(value) {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

// Look up a key in the given locale (falling back to English, then the key
// itself), replacing {placeholders} from vars.
// NOTE: this function is intentionally NOT named `t` — the name `t` is used
// by renderer.js for its own local helper, and a top-level `function t`
// here would share the global scope with it (both are classic <script>s)
// and break the whole renderer with "Identifier 't' has already been
// declared". That exact collision shipped in the i18n build and left the
// sidebar blank (no accounts, no services, empty Add button).
function translate(locale, key, vars) {
  const table = STRINGS[normalizeLocale(locale)] || STRINGS.en;
  let text = table[key];
  if (typeof text !== 'string') text = STRINGS.en[key];
  if (typeof text !== 'string') return key;
  if (vars) {
    for (const name of Object.keys(vars)) {
      text = text.split('{' + name + '}').join(String(vars[name]));
    }
  }
  return text;
}

// NOTE: this object is intentionally NOT named `api` — preload.js exposes
// `api` into the main world via contextBridge, and a top-level `const api`
// in this classic <script> then breaks the whole file with
// "Identifier 'api' has already been declared" (proven 2026-12-08: with the
// preload bridge present, window.I18N stayed undefined and the sidebar died;
// without the bridge, the same file loaded fine). Same class of bug as the
// earlier `t` collision — top-level names in classic scripts share the
// global scope with the preload bridge.
const i18nApi = { STRINGS, DEFAULT_LOCALE, isLocale, normalizeLocale, t: translate };

if (typeof module !== 'undefined' && module.exports) module.exports = i18nApi;
if (typeof window !== 'undefined') window.I18N = i18nApi;
