# Data Plan

## Context provenance
- `gw kan banyak akun muse dan akun AI lainnya kaya chat gpt gemini dll ribet harus buka banyak chrome dan akun kamu bisa buatkan web app dan mobile ga jadi biar satu pintu akses? jadi multi akun gitu` (prior user statement; the core ask: one access point for many accounts across many AI services)
- `versi lebihlengkap` (user chose the fuller multi-service version over Muse-only)
- `jangan apk dulu lah buat versi web apps dlu` (user redirect: build the WEB app first, not the Android APK — this artifact is the web version)
- Assistant proposal accepted in the parent conversation: `8 layanan: Muse, ChatGPT, Gemini, Claude, Copilot, Perplexity, DeepSeek, Grok` with `Tiap layanan bisa banyak akun tanpa batas`, `Tambah / ganti nama / hapus akun`, `Bahasa Indonesia, ada tema gelap/terang`, `Tanpa lisensi, tanpa premium, tanpa kunci akun` (shapes the service catalog, CRUD, language, and theme toggle)
- Parent conversation technical finding: embedding the services' web UIs in one page is blocked by the services (X-Frame-Options) and web logins collide on cookies in one browser profile — so the honest web version is a registry + launcher: accounts are registered once with labels/notes, and each account opens its service's official site in a new tab. The Android WebView multi-profile trick is explicitly out of scope for this web build (user deferred the APK).

## Tested sources
### Official service homepages (link-out targets, stored as reference catalog in code — not user data)
**Used by**: client catalog + `openService` link-out buttons
**Test command**: `browser.search` — "ChatGPT official website chatgpt.com Gemini gemini.google.com Claude claude.ai official chat sites"
**Sample output**: results confirm official sites chatgpt.com (OpenAI), claude.ai (Anthropic), gemini.google.com (Google), copilot.microsoft.com (Microsoft), www.perplexity.ai; parent conversation APK analysis confirms https://muse.ai as the Muse web app entry. DeepSeek chat (chat.deepseek.com) and Grok (grok.com) are the services' own well-known chat homepages, included as catalog entries the user can edit/remove via custom-service support.
**Processing**: catalog ships as fixed reference rows (name, provider, URL, brand color, login hint). Users can also add their own custom service with a name + https URL, so nothing depends on the built-in list being exhaustive.

## Long-term data behavior
- **Refresh policy**: none — no external feeds; account records change only when the user edits them. No cron/refresh triggers.
- **Growth**: user-driven; accounts and custom services accumulate in ctx.db, seeded empty (no invented accounts — the user registers their own).
- **Ordering**: services shown in catalog order with account counts; accounts listed by service, then by creation order; favorites pinned first within a service.
- **Time semantics**: created_at stored as instants, rendered viewer-local; no event-time reasoning needed.

## Rejected approaches
- **Tried**: embedding each AI service in an iframe inside the artifact so the user chats without leaving the page.
  **Why rejected**: the services block framing (X-Frame-Options / frame-ancestors) and a single browser profile cannot hold multiple simultaneous logins per service — established in the parent conversation's analysis. The web version is therefore an honest registry + one-tap launcher, and the UI states plainly that true in-app multi-profile browsing is the future Android version's job.
- **Tried**: storing passwords or API keys for the accounts.
  **Why rejected**: the parent conversation explicitly warned never to paste credentials in chat; the registry stores labels, login email hints, plan, and notes only — never passwords.
