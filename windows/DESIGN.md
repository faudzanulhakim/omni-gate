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

## Sinkronisasi v1 (Windows)

- Tombol Export sync / Import sync di footer sidebar (dialog
  save/open). Logika murni di `src/sync.js` (build/merge/validasi/
  migrasi); tidak mengubah partisi sesi, tracker blocker, atau
  allowlist domain.
- Layanan custom kini didukung (disimpan di store, disintesis jadi
  ServiceDef dari URL-nya) supaya akun custom dari web/Android bisa
  dibuka di sini. Spesifikasi lengkap: `docs/SYNC.md`.

## Control Deck v2 (2026-12-07, slopbane pass)

Evolusi "Papan Saklar" dari web v2, di-port ke Windows tanpa mengubah
`main.js` (partisi sesi, tracker blocker, allowlist, IPC sync utuh).

- Token v2: ink #101014 di atas paper #F4F1E8, kuning sinyal #FFD02E
  satu-satunya warna aksi; tema gelap #0E0E11 / #17171C, aksen tetap
  kuning. Hard offset shadows saja (2/4/6px, tanpa blur/glow/gradasi),
  radii hanya 6/10/14. Space Grotesk display + JetBrains Mono angka/
  label (keduanya sudah di-bundle di `src/fonts/`).
- Ledger Line: `<dl id="ledger">` 3 sel di sidebar — Akun / Layanan
  terpakai / Favorit, sel pertama berisi aksen.
- The Breakout: akun favorit dirender sekali di band gelap #101014
  "★ Saklar utama" + Sticker Tag jumlah (tidak diduplikasi di panel,
  supaya penomoran Ctrl+N tetap unik).
- Panel layanan: kartu border 2px ink, radius 14, hard shadow, garis
  atas warna brand 5px + kotak identitas + Sticker Tag jumlah akun
  miring -2deg.
- Marquee Band: strip ticker nama layanan di bawah brand (animasi
  28s linear, dimatikan total di `prefers-reduced-motion`).
- Filter chip: "Semua / ★ Favorit / per layanan (dengan jumlah)",
  scroll horizontal, chip aktif ink + hard shadow; memengaruhi band
  dan panel.
- Dialog: border ink 2px, radius 14, hard shadow 6px, tetap centered
  (desktop); baru: Escape dan klik backdrop menutup dialog.
- Sengaja tidak di-port: grid 2 kolom panel (sidebar hanya 304px,
  panel kanan ditempati WebContentsView), hero besar, pencarian teks
  + Ctrl+K (tidak ada search box; filter chip menutupi kebutuhan),
  toggle favorit per akun (tidak ada IPC `toggle-favorite` — favorit
  masuk lewat import sync dari web), tombol "Tambah layanan" dan
  copy-login-hint (keduanya memang tidak ditampilkan di UI Windows).
- `windows/index.html` (root) adalah duplikat byte-identik dari
  `src/index.html`; yang di-load app adalah `src/index.html`
  (`main.js` memuat `path.join(__dirname, 'index.html')`). Keduanya
  dijaga tetap sama supaya tidak drift.
- Detector slopbane (Rust + Python, hasil identik) pada file UI yang
  berubah: 22/100, 0 hard, 0 quality, 2 purpose + 12 advisory
  (web v2: 19/100). Sisa temuan terjustifikasi: `side-tab` x2 adalah
  false positive (pembatas ink sidebar dan divider Ledger Line),
  `marquee` x9 + `infinite-animation` adalah Marquee Band (signature
  move yang dideklarasikan), `missing-og-image` tidak relevan
  (Electron, tanpa link preview), `no-motion` di renderer.js false
  positive (transisi ada di CSS index.html). Skor 22 di atas ambang
  ship-gate 10; gate penuh (render Electron) belum dijalankan.
- Catatan: `SIDEBAR_W = 300` di main.js vs lebar CSS sidebar 304px
  (mismatch lama, dibiarkan); penomoran Ctrl+N (urutan simpan di
  main.js) vs nomor badge (urutan render, band favorit dulu) sudah
  bisa berbeda sejak sebelum port dan tidak diubah di sini.
