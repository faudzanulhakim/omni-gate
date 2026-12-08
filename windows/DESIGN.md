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

## Sync v1 (Windows)

- Export sync / Import sync buttons in the sidebar footer (save/
  open dialogs). Pure logic in `src/sync.js` (build/merge/validate/
  migrate); it does not change session partitions, the tracker
  blocker, or the domain allowlist.
- Custom services are now supported (stored in the store,
  synthesized into a ServiceDef from their URL) so custom accounts
  from web/Android can be opened here. Full spec: `docs/SYNC.md`.

## Control Deck v2 (2026-12-07, slopbane pass)

Evolution of "Papan Saklar" from web v2, ported to Windows without
changing `main.js` (session partitions, tracker blocker, allowlist,
sync IPC intact).

- Token v2: ink #101014 on paper #F4F1E8, signal yellow #FFD02E
  the only action color; dark theme #0E0E11 / #17171C, accent still
  yellow. Hard offset shadows only (2/4/6px, no blur/glow/gradients),
  radii only 6/10/14. Space Grotesk display + JetBrains Mono numbers/
  labels (both already bundled in `src/fonts/`).
- Ledger Line: `<dl id="ledger">` with 3 cells in the sidebar — Accounts
  / Services in use / Favorites, the first cell holding the accent.
- The Breakout: favorite accounts rendered once in a dark #101014 band
  "★ Main switchboard" + a count Sticker Tag (not duplicated in the
  panels, so the Ctrl+N numbering stays unique).
- Service panels: 2px ink border cards, radius 14, hard shadow,
  5px brand-color top stripe + identity square + slanted -2deg
  account-count Sticker Tag.
- Marquee Band: a service-name ticker strip under the brand (28s
  linear animation, fully disabled under `prefers-reduced-motion`).
- Filter chips: "All / ★ Favorites / per service (with count)",
  horizontal scroll, active chip ink + hard shadow; affects the band
  and the panels.
- Dialogs: 2px ink border, radius 14, 6px hard shadow, still centered
  (desktop); new: Escape and backdrop click close the dialog.
- Deliberately not ported: the 2-column panel grid (sidebar is only
  304px, the right panel is occupied by the WebContentsView), the
  large hero, text search + Ctrl+K (no search box; the filter chips
  cover the need), per-account favorite toggles (no `toggle-favorite`
  IPC — favorites arrive via sync import from the web), the "Add
  service" button and copy-login-hint (neither is shown in the
  Windows UI).
- `windows/index.html` (root) is a byte-identical duplicate of
  `src/index.html`; the app loads `src/index.html`
  (`main.js` loads `path.join(__dirname, 'index.html')`). Both are
  kept identical so they do not drift.
- Slopbane detector (Rust + Python, identical results) on the changed
  UI files: 22/100, 0 hard, 0 quality, 2 purpose + 12 advisory
  (web v2: 19/100). Remaining findings, justified: `side-tab` x2 are
  false positives (the sidebar ink divider and the Ledger Line
  divider), `marquee` x9 + `infinite-animation` are the Marquee Band
  (a declared signature move), `missing-og-image` is irrelevant
  (Electron, no link previews), `no-motion` in renderer.js is a false
  positive (the transitions are in the index.html CSS). Score 22 is
  above the ship-gate bar of 10; the full gate (rendered Electron)
  has not been run yet.
- Fixed: `SIDEBAR_W` in main.js was aligned to 304px (the CSS sidebar
  width), and Ctrl+N numbering now follows the same render order as
  the badge numbers (favorites first, then per service) via
  `visibleAccountOrder()`.
