# Omni-Gate — Multi AI Akun

Satu pintu akses untuk banyak akun AI. Satu aplikasi / web, banyak akun
di layanan yang sama, tanpa gonta-ganti login dan tanpa kehilangan sesi
yang lagi berjalan.

Layanan bawaan (8): **Muse, ChatGPT, Gemini, Claude, Copilot,
Perplexity, DeepSeek, Grok**. Tiap layanan bisa punya banyak akun
tanpa batas.

## Cara kerja

- **Windows (Electron) & Android (Kotlin/WebView):** sesi login
  benar-benar terpisah per akun — partisi sesi persisten di Windows,
  profil WebView terpisah di Android. Pindah akun < 1 detik, akun
  yang ditinggal tetap hidup di latar.
- **Web:** registry + launcher yang jujur. Browser web tidak bisa
  menahan banyak login sekaligus di satu profil dan layanan-layanan
  itu memblokir iframe, jadi web menyimpan daftar akun (label,
  petunjuk login, paket, catatan — **tanpa password**) dan membuka
  situs resmi layanan di tab baru.

Aplikasi ini tidak resmi. Tidak berafiliasi dengan Meta, OpenAI,
Google, Anthropic, Microsoft, xAI, DeepSeek, atau Perplexity.
Tidak ada password / API key yang disimpan aplikasi.

## Struktur repo

```text
web/       Web app (React + TypeScript + Drizzle) — registry & launcher
windows/   Desktop Windows (Electron) — v1.0.1
android/   Android (Kotlin, WebView multi-profile) — v1.0.0
```

## Menjalankan

### Web

Lihat `web/AGENTS.md`. Ini artifact TypeScript (React client di
`web/client/`, server actions di `web/server/src/actions.ts`).

### Windows

```bat
cd windows
npm install
npm start      # jalan dari source
npm run dist   # build zip portable, hasil di dist\
```

### Android

```bash
cd android
./gradlew assembleDebug   # hasil: app/build/outputs/apk/debug/app-debug.apk
```

Prasyarat: JDK 17/21 + Android SDK (platform 35).

## Status saat ini

- Web: tambah / edit / hapus akun, layanan custom, favorit, cari,
  filter, tema gelap/terang.
- Windows: Ctrl+1 s/d Ctrl+9 untuk pindah akun, popup login tetap
  di sesi akun yang sama, pemblokir tracker, tema tersimpan.
- Android: profil WebView per akun, lastUrl per akun, upload file,
  popup login, tema tersimpan.

## Sinkronisasi antar platform (v1)

File-based, offline-first, tanpa server/cloud — lihat
[`docs/SYNC.md`](docs/SYNC.md) dan contoh
[`sync/omni-gate-sync-v1.example.json`](sync/omni-gate-sync-v1.example.json).

- Export `omni-gate-sync.json` di satu platform, import di platform
  lain. Merge last-write-wins per `syncId` (UUID stabil lintas
  platform); penghapusan ikut menyebar lewat tombstone.
- Yang tersinkron: daftar akun (label, petunjuk login, paket,
  catatan, favorit) dan layanan custom. **Sesi login tidak ikut
  tersinkron** — setelah import di device baru, tiap akun harus
  login lagi sekali.
- Akun lama yang belum punya `syncId` dimigrasi otomatis (tanpa
  mengubah id lokal, sesi, partisi, atau profil WebView).
- Jangan pernah commit file `omni-gate-sync.json` ke repo ini
  (sudah ada di `.gitignore`).

## Yang belum ada (rencana pengembangan)

- Terakhir dibuka / akun terakhir dipakai, dan shortcut keyboard
  di web (Ctrl+1 s/d Ctrl+9, seperti Windows).
