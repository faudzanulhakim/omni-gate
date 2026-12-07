# DESIGN.md — Multi AI Akun, arah "Papan Saklar"

## Design Read

- Surface: Operate tool — a desktop/mobile switchboard for AI accounts; density first, decoration last.
- Audience: the owner of the accounts, using it many times a day; the interface must read at a glance, mid-task.
- Visual language: an electrical switchboard / ledger desk — flat ink and paper surfaces, one signal-yellow actuator color, numbered toggles, ruled ledger rows. Nothing glows, nothing floats.
- ENERGY 2 / RHYTHM 2 / MOTION 1 — one dominant element (the live account view), steady ledger rhythm in the list, motion only as 120ms press/hover feedback.
- Visitor mode: operator, not guest — no hero, no marketing sections; the first screen is the working list.

Direction decision: delegated — the user approved the full slopbane upgrade for all platforms (web + Android + Windows) in chat and left the direction to us.

Direction name: Papan Saklar (switchboard). Chosen because the product literally switches live sessions; refused the category default (violet-blue gradient dashboard, glass cards, pill chips, emoji icons) and its predictable opposite (flat washed editorial with no actuator color).

## Tokens

| Role | Dark | Light |
| --- | --- | --- |
| Background | #101214 | #F7F6F2 |
| Panel | #1A1D20 | #FFFFFF |
| Line | #2E3237 | #D9D6CC |
| Text | #F2F3F0 | #14161A |
| Muted | #9BA1A6 | #5C625F |
| Accent (signal yellow) | #FFD02E | #FFD02E |
| Accent text | #101214 | #101214 |
| Danger | #E5484D | #E5484D |

Service identity colors — used ONLY as a small flat square chip (12px, 2px radius) and the 3px ledger rail of that service's rows:

| Service | Color |
| --- | --- |
| Muse | #5B8DEF |
| ChatGPT | #0FA47A |
| Gemini | #E8710A |
| Claude | #D97757 |
| Copilot | #2F80ED |
| Perplexity | #20808D |
| DeepSeek | #4D6BFE |
| Grok | #888888 |

- Type: Space Grotesk (display/headings, bundled woff2 on Windows; strong system grotesque on Android), Segoe UI / system (UI text on Windows), JetBrains Mono / Typeface.MONOSPACE for account numbers and shortcut hints only. Scale: 12 / 14 / 16 / 20 / 28px — five sizes, nothing under 12px.
- Spacing scale: 4 / 8 / 12 / 16 / 20 / 24 / 32px.
- Radius: 4px (controls, badges, tags), 10px (modals, Android cards), 2px (service identity chips only).
- Elevation: borders everywhere in dark theme; in light theme one hard offset shadow, `3px 3px 0 rgba(0,0,0,0.9)`, on primary buttons, the sticker tag, and modals. No blur shadows, no gradients, no glass, no glow, anywhere.

## Signature moves

1. Numbered Steps — every account row is led by its number (01, 02, 03) in a yellow square badge with black mono numerals; the number is functional: it is the Ctrl+<n> shortcut on Windows and the chip order on Android.
2. Ledger Line — account rows are ledger entries ruled by 1px lines, each opened by a 3px rail in the service identity color.
3. Sticker Tag — the active service name rides in the toolbar as a rectangular yellow tag with a hard black border, rotated -2deg (CSS transform on Windows, View.rotation on Android).

## Material system

- Flat color blocks and 1px rules do all the separating; surfaces never stack cards inside cards.
- Icons are hand-drawn inline SVG strokes (Windows) and plain text labels (Android) — no emoji, no stock icon library.
- Every control has hover, pressed/active, disabled, and focus states; Windows draws a 2px accent focus-visible outline and honors prefers-reduced-motion.

## Gate record (Windows UI, slopbane)

- Before: detector Slop score 93/100, 21 findings (hard 2, purpose 11, quality 5, advisory 3); deep_scan vibe 10/100 with 28 unique colors.
- After: detector Slop score 2/100, 2 findings, both advisory and justified below; deep_scan vibe 14/100 (tokens 38, structure 15, copy 0, code 0, genericness 0), 22 unique colors.
- Remaining detector findings, justified:
  - `missing-og-image` (index.html) — this is an Electron app shell, never shared as a link; an og:image would never be read by anything.
  - `no-motion` (renderer.js) — the detector scans the JS file alone; all motion lives in index.html CSS (120ms ease transitions on hover/press/active plus a prefers-reduced-motion block), which is where motion belongs.
- Deep_scan tokens note: the vibe delta is a tokens-subscore effect — the scanner counts the 8 mandated service identity colors, both theme palettes, and misreads the CSS id selectors `#addBtn` / `#accountList` as hex colors; copy, code, and genericness subscores are 0 and structure is 15.
- Android carries the same tokens in Kotlin (colors as rgb() values, 4/10dp corners, mono badges); the detector targets web files, so Android was verified by build + aapt2, not by a detector score.

## Sinkronisasi v1 (Android)

- Tombol Export sync / Import sync di bawah header beranda (Storage
  Access Framework). Logika murni di `Sync.kt` (build/merge/validasi);
  tidak mengubah profil WebView, allowlist, atau `lastUrl` (lokal,
  tidak ikut sync).
- Layanan custom kini didukung (disimpan di SharedPreferences,
  tampil sebagai kartu seperti layanan bawaan). Spesifikasi lengkap:
  `docs/SYNC.md`.

## Control Deck v2 (2026-12-07, slopbane pass)

Evolusi "Papan Saklar" dari web v2, diterjemahkan ke UI native di
`MainActivity.kt` (UI programatik). Logika sesi/profil WebView,
`Sync.kt`, dan skema SharedPreferences tidak diubah.

- Token v2: paper #F4F1E8, surface #FFFDF6, ink #101014, dim #5F5C4F,
  line #D9D3BD (terang); #0E0E11 / #17171C / #F4F1E8 / #A3A093 /
  #2C2C33 (gelap). Kuning sinyal #FFD02E satu-satunya warna aksi.
- Hard Offset tanpa blur/glow: `hardOffsetDrawable()` — lapis tinta
  di belakang panel/tombol via `LayerDrawable` (offset 4dp panel,
  2dp tombol), bukan elevation. Panel radius 14, stroke 2dp,
  offset 4dp; tombol radius 6, offset 2dp, saat ditekan offset
  hilang (efek "masuk").
- Radii hanya 6/10/14dp; tipografi `sans-serif-black` untuk judul,
  `Typeface.MONOSPACE` tebal + letter-spacing untuk angka/label
  (typeface sistem, tanpa font baru).
- Ledger Line: 3 sel — total akun / total layanan / akun favorit
  (tombstone dikecualikan), sel pertama berisi aksen kuning.
- Marquee Band: strip nama layanan mono uppercase di band tinta,
  scroll horizontal (animasi marquee sengaja diganti strip statis —
  ticker berat dan tidak esensial di HP; web sendiri mematikannya
  di `prefers-reduced-motion`).
- The Breakout: akun favorit sebagai band gelap terbalik
  "★ SAKLAR UTAMA" dengan tombol Buka per akun; tidak tampil bila
  belum ada favorit (favorit diatur dari web/Windows via sync,
  karena toggle favorit belum ada di UI Android).
- Kartu layanan: aturan atas warna brand 5dp, kotak identitas
  brand dipertahankan, Sticker Tag "N AKUN" kuning miring -2deg,
  layout tetap 1 kolom penuh lebar.
- Chip filter: HorizontalScrollView — "Semua (n)" + satu chip per
  layanan dengan jumlah akun; chip aktif kuning; tap memfilter
  kartu yang tampil.
- Tombol tambah akun menonjol: tombol aksen penuh lebar
  "+ Tambah Akun" → dialog pilih layanan → bottom-sheet tambah
  akun (`showBottomSheet()`: sheet bawah, sudut atas 14dp, drag
  handle). Dialog hapus & ringkasan import tetap `AlertDialog`
  di tengah (konfirmasi destruktif/informasi).
- Sengaja tidak di-port: grid 2 kolom / hero split ≥1024px (layar
  HP 1 kolom), Ctrl/Cmd+K dan salin login-hint (shortcut keyboard
  desktop; loginHint di Android hanya disimpan untuk round-trip
  sync, tidak ditampilkan), font IBM Plex (tidak diunduh).
- Detector slopbane (Rust binary) pada MainActivity.kt: 29/100,
  0 hard, 5 purpose, 1 quality, 1 advisory — dengan catatan jujur:
  detector dirancang untuk file web, jadi ini bukan gate yang
  sahih untuk Kotlin; semua aturan yang kena sudah ada sebelum
  port (5x `banner-comment` pembatas seksi v1, `duplicate-block`
  definisi layanan, `long-file` 1363 baris) dan port ini tidak
  menambah temuan baru. Deep scan / ship gate / render check tidak
  dijalankan (dirancang untuk web, tidak berlaku untuk native).
