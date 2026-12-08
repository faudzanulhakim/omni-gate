# DESIGN.md — Omni Gate, "Papan Saklar" direction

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

## Sync v1 (Android)

- Export sync / Import sync buttons under the home header (Storage
  Access Framework). Pure logic in `Sync.kt` (build/merge/validate);
  it does not change WebView profiles, the allowlist, or `lastUrl`
  (local, not synced).
- Custom services are now supported (stored in SharedPreferences,
  shown as cards like the built-in services). Full spec:
  `docs/SYNC.md`.

## Control Deck v2 (2026-12-07, slopbane pass)

Evolution of "Papan Saklar" from web v2, translated to the native UI
in `MainActivity.kt` (programmatic UI). The WebView session/profile
logic, `Sync.kt`, and the SharedPreferences schema were not changed.

- Token v2: paper #F4F1E8, surface #FFFDF6, ink #101014, dim #5F5C4F,
  line #D9D3BD (light); #0E0E11 / #17171C / #F4F1E8 / #A3A093 /
  #2C2C33 (dark). Signal yellow #FFD02E the only action color.
- Hard Offset without blur/glow: `hardOffsetDrawable()` — an ink
  layer behind panels/buttons via `LayerDrawable` (4dp panel offset,
  2dp button offset), not elevation. Panel radius 14, 2dp stroke,
  4dp offset; button radius 6, 2dp offset, the offset disappears
  when pressed (a "pressed in" effect).
- Radii only 6/10/14dp; `sans-serif-black` typography for titles,
  bold `Typeface.MONOSPACE` + letter-spacing for numbers/labels
  (system typefaces, no new fonts).
- Ledger Line: 3 cells — total accounts / total services / favorite
  accounts (tombstones excluded), the first cell holding the yellow
  accent.
- Marquee Band: a mono uppercase service-name strip in the ink band,
  horizontal scroll (the marquee animation was deliberately replaced
  by a static strip — a heavy ticker and non-essential on a phone;
  the web itself disables it under `prefers-reduced-motion`).
- The Breakout: favorite accounts as an inverted dark band
  "★ MAIN SWITCHBOARD" with an Open button per account; not shown
  when there are no favorites yet (favorites are set from web/Windows
  via sync, because the favorite toggle is not in the Android UI yet).
- Service cards: a 5dp brand-color top rule, the brand identity
  square kept, a yellow -2deg "N ACCOUNTS" Sticker Tag, layout still
  1 full-width column.
- Filter chips: HorizontalScrollView — "All (n)" + one chip per
  service with the account count; the active chip is yellow; tapping
  filters the cards shown.
- Prominent add-account button: a full-width accent button
  "+ Add Account" → service picker dialog → add-account bottom-sheet
  (`showBottomSheet()`: bottom sheet, 14dp top corners, drag
  handle). The delete dialog & import summary stay centered
  `AlertDialog`s (destructive confirmation / information).
- Deliberately not ported: the 2-column grid / split hero ≥1024px
  (a phone screen is 1 column), Ctrl/Cmd+K and copy-login-hint
  (desktop keyboard shortcuts; loginHint on Android is only stored
  for sync round-trip, not displayed), the IBM Plex font (not
  downloaded).
- Slopbane detector (Rust binary) on MainActivity.kt: 29/100,
  0 hard, 5 purpose, 1 quality, 1 advisory — with the honest note:
  the detector is designed for web files, so this is not a valid
  gate for Kotlin; every rule it hit already existed before the port
  (5x `banner-comment` v1 section dividers, `duplicate-block`
  service definitions, `long-file` 1363 lines) and this port adds no
  new findings. Deep scan / ship gate / render check were not run
  (designed for the web, not applicable to native).
