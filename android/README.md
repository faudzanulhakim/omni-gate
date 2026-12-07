# Multi AI Akun (Android)

Aplikasi Android satu pintu untuk banyak akun AI. Muse adalah layanan utama (pertama),
diikuti ChatGPT, Gemini, Claude, Copilot, Perplexity, DeepSeek, dan Grok.
Setiap akun berjalan di profil WebView terpisah (AndroidX WebKit MULTI_PROFILE),
jadi cookies & sesi login tiap akun benar-benar terpisah dan banyak akun bisa
login bersamaan di satu aplikasi. Tanpa batas jumlah akun, tanpa lisensi/premium.

- Package: `com.orion.multiaiakun`
- Versi: 1.0.0 (versionCode 1), minSdk 26, targetSdk 35
- Permission: hanya `android.permission.INTERNET`
- APK debug-signed: `Multi-AI-Akun.apk` di folder ini
  (sha256: 698cdb17b2a4d43dd1752be1312716f3ffa95ed09825e2801130714cc2578cad)

## Fitur

- Beranda: daftar layanan + akun per layanan, avatar lingkaran berwarna dengan huruf awal
- Tambah akun: dialog satu kolom nama, label default "Akun 1", "Akun 2", ... (per layanan)
- Ganti nama / hapus akun via tekan-lama (hapus juga menghapus profil WebView akun itu)
- Saat browsing: chip akun bernomor (1. 2. 3. ...) untuk pindah akun cepat;
  setiap akun membuka kembali halaman terakhirnya (lastUrl) dan sesinya persisten via profil
- Toolbar: kembali ke daftar akun, Beranda layanan, muat ulang, ganti tema gelap/terang (tersimpan)
- Upload file di chat AI didukung (onShowFileChooser), jendela popup login didukung
- Domain di luar daftar izin layanan (termasuk domain login/IdP-nya) dibuka di browser eksternal
- Peringatan Bahasa Indonesia jika Android System WebView belum mendukung multi-profile

## Build ulang

Prasyarat: JDK 17/21 + Android SDK (platform 35, build-tools 35.0.1, platform-tools).
Di mesin ini semua tool ada di `tools/` (sdk, gradle-8.9, jdk, gradle-home) dan:

```bash
tools/build.sh assembleDebug   # hasil: app/build/outputs/apk/debug/app-debug.apk
```

Catatan jaringan mesin build ini: Gradle tidak bisa mengambil sebagian artefak
Maven Central langsung, jadi `tools/seed-and-build.sh` mengisi `tools/local-repo`
dengan mengunduh artefak yang gagal via curl, lalu mengulang build sampai sukses.
Di mesin normal cukup `./gradlew assembleDebug`.

## Catatan

Aplikasi tidak resmi. Tidak berafiliasi dengan Meta, OpenAI, Google, Anthropic,
Microsoft, xAI, DeepSeek, atau Perplexity. APK ditandatangani dengan debug key —
untuk distribusi luas, tanda tangani ulang dengan keystore rilis sendiri.
