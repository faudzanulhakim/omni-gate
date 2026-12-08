# Data Plan

## Context provenance
- `gw kan banyak akun muse dan akun AI lainnya kaya chat gpt gemini dll ribet harus buka banyak chrome dan akun kamu bisa buatkan web app dan mobile ga jadi biar satu pintu akses? jadi multi akun gitu` (prior user statement; the core ask: one access point for many accounts across many AI services)
- `versi lebihlengkap` (user chose the fuller multi-service version over Muse-only)
- `jangan apk dulu lah buat versi web apps dlu` (user redirect: build the WEB app first, not the Android APK — this artifact is the web version)
- Assistant proposal accepted in the parent conversation: `8 layanan: Muse, ChatGPT, Gemini, Claude, Copilot, Perplexity, DeepSeek, Grok` with `Tiap layanan bisa banyak akun tanpa batas`, `Tambah / ganti nama / hapus akun`, `Bahasa Indonesia, ada tema gelap/terang`, `Tanpa lisensi, tanpa premium, tanpa kunci akun` (shapes the service catalog, CRUD, language, and theme toggle)
- Parent conversation technical finding: embedding the services' web UIs in one page is blocked by the services (X-Frame-Options) and web logins collide on cookies in one browser profile — so the honest web version is a registry + launcher: accounts are registered once with labels/notes, and each account opens its service's official site in a new tab.
- `Yang web deploy di artifact dlong` (current request: deploy the existing Omni-Gate web implementation, already built and pushed to GitHub at ~/workspace/omni-gate/web, into this artifact slug multi-ai-akun)
- Sync v1 was implemented and accepted in the parent conversation: file-based `omni-gate-sync.json`, last-write-wins per syncId, tombstones, spec at ~/workspace/omni-gate/docs/SYNC.md — included in this deploy.
- 2026-12-08: ADE reversed the multi-service decision — Omni Gate is now Muse-only (the 7 other built-in services were removed from Windows/Android/Web after the Google sign-in fix for ChatGPT could not be made to work). The 8-service proposal above is history, not the current catalog; accounts of the removed services stay stored but are hidden, and sync import rejects them.

## Tested sources
### Existing Omni-Gate web implementation (~/workspace/omni-gate/web)
**Used by**: all client and server code in this artifact (ported verbatim)
**Test command**: `diff -rq ~/workspace/ts-spaces/multi-ai-akun/{client,server} ~/workspace/omni-gate/web/{client,server}` plus file inventory via `find`
**Sample output**: scaffolding files (package.json, client/index.html, client/build.mjs, client/src/api.ts, client/src/main.tsx) are byte-identical between the scaffold and omni-gate/web; the implementation differs only in App.tsx (1256 lines), services.ts (101 lines, catalog), theme.css, server actions.ts (732 lines, CRUD + sync export/import), schema.ts (accounts + custom_services with sync fields), and migrations 0002 (accounts/custom_services tables) and 0003 (sync_id/updated_at/deleted_at columns).
**Processing**: copy the implementation files into this artifact; recreate migrations 0002/0003 through the migration tool with the same SQL; keep space.json metadata, updating only the description to mention cross-platform sync.

### Official service homepages (link-out targets, stored as reference catalog in code — not user data)
**Used by**: client catalog in services.ts + open-service link-out buttons
**Test command**: `browser.search` in the parent conversation — "ChatGPT official website chatgpt.com Gemini gemini.google.com Claude claude.ai official chat sites"
**Sample output**: confirmed official sites chatgpt.com (OpenAI), claude.ai (Anthropic), gemini.google.com (Google), copilot.microsoft.com (Microsoft), www.perplexity.ai; parent conversation analysis confirms https://muse.ai as the Muse web app entry; chat.deepseek.com and grok.com are the services' own chat homepages.
**Processing**: catalog ships as fixed reference rows (name, provider, URL, brand color, login hint). Users can add their own custom service with a name + https URL, so nothing depends on the built-in list being exhaustive. No runtime fetch of these hosts — they are plain link-out hrefs only.

## UI upgrade v2 (2026-12-07)
- User request: `Upgrade the UI to the maximum, anti-AI-slop, more modern and responsive` — visual-only upgrade; no schema, action, or data changes. All CRUD, Sync v1 export/import, theme toggle, search/filter behavior preserved verbatim.
- Direction (delegated by the user's "maksimalkan"): evolve the existing "Papan Saklar" identity into a Control Deck — ink #101014 on paper #F4F1E8, signal yellow as the single action color, hard offset shadows only (no blur/glow/gradient), radii limited to 6/10/14, Plex Sans extrabold display + Plex Mono numbers/labels. Service brand colors appear only as identity squares and a 5px top rule per service panel.
- Signature moves: The Breakout (favorites "Main switchboard" as an always-dark inverted band), Ledger Line (3-cell stat ledger, first cell filled accent), Marquee Band (service-name ticker strip under the header, pauses under prefers-reduced-motion via animation kill), Sticker Tag (rotated count tags, kept from v1), Hard Offset (buttons/panels).
- Responsive: phone-first single column, sticky search header with horizontally scrolling filter chips, floating "Account" action button on small screens, bottom-sheet dialogs on phone / centered on desktop; ≥1024px the hero splits, favorites go 2-column, services render as a 2-column panel grid, sync + note become a 2-column utility row. Container max widened 4xl → 6xl.
- New client-only interactions: Ctrl/Cmd+K focuses search, copy-login-hint button per account (clipboard, with "copied" feedback), Escape closes dialogs, backdrop is a real button. Icons: lucide-react (utilitarian glyphs only) plus the hand-drawn star SVG kept from v1 for the favorite toggle.
- Detector (Rust binary) on changed files: score 19/100, 0 hard findings. Remaining findings are advisories with reasons: marquee ticker is the declared signature move, inline styles carry dynamic per-service brand colors from the DB/catalog, em dashes are pre-existing v1 copy, and the star is the functional favorite affordance inherited from v1.

## Long-term data behavior
- **Refresh policy**: none — no external feeds; account records change only when the user edits them. No cron/refresh triggers.
- **Growth**: user-driven; accounts and custom services accumulate in ctx.db, seeded empty (no invented accounts — the user registers their own).
- **Ordering**: services in catalog order with account counts; accounts listed by service, favorites first, then creation order.
- **Time semantics**: created_at/updated_at stored as instants (ms), rendered viewer-local; sync merge compares updatedAt per SYNC.md.

## Rejected approaches
- **Tried**: embedding each AI service in an iframe inside the artifact so the user chats without leaving the page.
  **Why rejected**: the services block framing (X-Frame-Options / frame-ancestors) and a single browser profile cannot hold multiple simultaneous logins per service — established in the parent conversation's analysis. The web version is an honest registry + one-tap launcher.
- **Tried**: storing passwords or API keys for the accounts.
  **Why rejected**: the registry stores labels, login email hints, plan, and notes only — never passwords.
- **Tried**: rewriting the app from scratch in this artifact.
  **Why rejected**: a complete, already-reviewed implementation exists at ~/workspace/omni-gate/web with identical scaffolding; porting it verbatim is the deploy the user asked for.
