<p align="center"><img src="assets/omni-gate-logo.png" alt="Omni Gate" width="200"></p>

# Omni Gate

One gateway for many AI accounts. One app / web, many accounts
on the same service, without switching logins and without losing
the session that is currently running.

Built-in services (8): **Muse, ChatGPT, Gemini, Claude, Copilot,
Perplexity, DeepSeek, Grok**. Each service can have unlimited
accounts.

## How it works

- **Windows (Electron) & Android (Kotlin/WebView):** login sessions
  are truly separated per account — persistent session partitions
  on Windows, separate WebView profiles on Android. Switch accounts
  in under 1 second; the account you leave stays alive in the
  background.
- **Web:** an honest registry + launcher. A web browser cannot hold
  many simultaneous logins in one profile, and those services block
  iframes, so the web app stores the account list (labels, login
  hints, plans, notes — **no passwords**) and opens the service's
  official site in a new tab.

This app is unofficial. It is not affiliated with Meta, OpenAI,
Google, Anthropic, Microsoft, xAI, DeepSeek, or Perplexity.
No passwords / API keys are stored by the app.

## Repo structure

```text
web/       Web app (React + TypeScript + Drizzle) — registry & launcher
windows/   Desktop Windows (Electron) — v1.0.1
android/   Android (Kotlin, WebView multi-profile) — v1.0.0
```

## Running

### Web

See `web/AGENTS.md`. This is a TypeScript artifact (React client in
`web/client/`, server actions in `web/server/src/actions.ts`).

### Windows

```bat
cd windows
npm install
npm start      # run from source
npm run dist   # build the portable zip, output in dist\
```

### Android

```bash
cd android
./gradlew assembleDebug   # output: app/build/outputs/apk/debug/app-debug.apk
```

Prerequisites: JDK 17/21 + Android SDK (platform 35).

## Current status

- Web: add / edit / delete accounts, custom services, favorites,
  search, filter, dark/light theme.
- Windows: Ctrl+1 through Ctrl+9 to switch accounts, login popups
  stay in the same account session, tracker blocker, saved theme.
- Android: WebView profile per account, lastUrl per account, file
  upload, login popups, saved theme.

## UI Control Deck v2 (2026-12-07, slopbane pass)

The "Papan Saklar" identity evolved into the Control Deck on all
three platforms: ink #101014 on paper #F4F1E8, signal yellow #FFD02E
as the only action color, hard offset shadows only (no blur/glow/
gradients), radii only 6/10/14, extrabold display + mono for
numbers/labels. Service brand colors are used only as identity
squares and a 5px top stripe per panel/card.

- Web: ledger hero, marquee strip, "Saklar utama" favorites band,
  2-column panel grid, filter chips, floating add button,
  bottom-sheet dialogs on mobile, Ctrl/Cmd+K, copy login hint.
  Slopbane detector 19/100, 0 hard. Details: `web/DATA-PLAN.md`,
  "UI upgrade v2" section.
- Windows: 3-cell ledger in the sidebar, dark favorites band,
  1-column service panels (304px sidebar), filter chips, marquee,
  centered dialogs + Escape/backdrop to close. Detector 22/100,
  0 hard. Details: `windows/DESIGN.md`, "Control Deck v2" section.
- Android: 3-cell ledger, dark favorites band, 1-column service
  cards with a 5dp brand strip, filter chips, add/rename
  bottom-sheet, marquee as a static scrolling strip. Detector
  29/100 on MainActivity.kt, 0 hard (note: the detector is designed
  for the web, not a valid gate for Kotlin). Details:
  `android/DESIGN.md`, "Control Deck v2" section.

Deliberately not ported across platforms: the 2-column grid and
large hero on Windows (the right panel is occupied by the
WebContentsView), per-account favorite toggles on Windows/Android
(favorites arrive via sync import from the web), and marquee
animation on Android (replaced by a static scrolling strip).

## Cross-platform sync (v1)

File-based, offline-first, no server/cloud — see
[`docs/SYNC.md`](docs/SYNC.md) and the example
[`sync/omni-gate-sync-v1.example.json`](sync/omni-gate-sync-v1.example.json).

- Export `omni-gate-sync.json` on one platform, import it on
  another. Last-write-wins merge per `syncId` (a UUID stable across
  platforms); deletions propagate via tombstone.
- What syncs: the account list (labels, login hints, plans, notes,
  favorites) and custom services. **Login sessions do not sync** —
  after importing on a new device, each account must log in again
  once.
- Old accounts that do not have a `syncId` yet are migrated
  automatically (without changing the local id, session, partition,
  or WebView profile).
- Never commit an `omni-gate-sync.json` file to this repo
  (it is already in `.gitignore`).

## Not yet built (development plan)

- Last opened / last used account, and keyboard shortcuts
  on the web (Ctrl+1 through Ctrl+9, like Windows).
