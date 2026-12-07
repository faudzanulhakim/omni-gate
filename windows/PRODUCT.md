# PRODUCT.md — Multi AI Akun

## Product direction

- Audience: one person (Ade) who owns many accounts on the same AI services and was juggling separate Chrome profiles per account on his PC and phone.
- Job to be done: open any of his AI accounts in one window, switch accounts in under a second, and never lose a login that was in progress on another account.
- Primary action: pick an account from the numbered list (or press Ctrl+1..Ctrl+9 on Windows) and land in that account's live session.
- Content inventory: 8 services (Muse first, then ChatGPT, Gemini, Claude, Copilot, Perplexity, DeepSeek, Grok); per service a ledger of accounts with number, name, and last-opened host; add / rename / delete account; theme toggle.
- States: empty (no accounts yet, names the exact next action: pick a service, tap Tambah akun), browsing (one account view live, others kept alive in background), modal (add / rename / delete-confirm), unsupported-WebView warning on Android.
- Trust surface: sessions are isolated per account inside the app (WebView profiles on Android, persistent session partitions on Windows); no passwords are stored by the app; the unofficial-app disclaimer sits in the sidebar footer / home footer at all times.

## Platforms

- Windows: Electron, sidebar + live web panel, portable ZIP.
- Android: single-activity Kotlin, WebView multi-profile, APK.
- Web registry (separate artifact) keeps the same account list concept; the native apps are the ones with real separated logins.
