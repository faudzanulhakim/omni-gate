<p align="center"><img src="assets/omni-gate-logo.png" alt="Omni Gate" width="200"></p>

# Omni Gate

One gateway for many Muse accounts. Omni Gate keeps many
[muse.ai](https://muse.ai) accounts logged in at the same
time in a single app — no logging out and back in, no juggling
browser profiles. Muse is the only built-in service, and there is
no limit on the number of accounts.

**Current version: v1.2.0** for Windows and Android.
Download the portable Windows exe and the Android APK from the
[latest release](https://github.com/faudzanulhakim/omni-gate/releases/tag/v1.2.0).

> Unofficial app. Omni Gate is not affiliated with Meta or Muse.
> It stores no passwords: you log in on muse.ai itself, inside each
> account's own isolated session.

## How it works

- **Windows (Electron):** every account gets its own persistent
  session partition, so cookies and logins are truly separated.
  Switch accounts with a click or Ctrl+1 … Ctrl+9; the account you
  leave stays alive in the background.
- **Android (Kotlin/WebView):** every account gets its own WebView
  profile with the same separation, and reopens on its last page.
- **Web:** a registry and launcher. A browser tab cannot hold many
  simultaneous logins in one profile, so the web app stores the
  account list (labels, login hints, notes — no passwords) and
  opens muse.ai in a new tab.

## Features

Both apps share the same layout and liquid-glass look, in dark and
light themes, with an Indonesian/English interface.

- **Accounts** — add, rename, favorite, sort, and quick-switch
  accounts. Each account tile shows the Muse mascot by default, or
  a manual avatar you pick per account (right-click on Windows,
  edit on Android). Live status per account: ready, loading, or
  not opened yet.
- **Proxies** — one proxy for the whole app, plus per-account
  routing on Windows. Presets for SOCKS5, HTTP/HTTPS, and
  WireGuard (a bundled userspace engine, no admin rights, no
  system-wide VPN). Proxy pools, five built-in public SOCKS5
  defaults (never auto-active), test-all with latency and exit IP,
  and find-an-active-proxy per country. One-tap Cloudflare WARP
  connect, and an in-app Proton VPN setup that captures your free
  WireGuard config without leaving the app. On Android the active
  proxy is app-wide — Android cannot route per WebView profile —
  and the app says so plainly.
- **Notes** — a Markdown notebook with search, pins, and tags. It
  travels with the sync file.
- **Split Workspace** — two accounts side by side (stacked on a
  portrait phone), with a picker per side and a swap button.
- **Creative Studio** — multi-agent workflows toward one goal.
  Write one goal, pick an orchestrator account, and it splits the
  goal into agents, each with its own role, task, and registered
  Muse account. Agents that do not depend on each other run in
  parallel; dependent agents receive the earlier results as
  context. There is one Run button and one final output — if the
  goal is an image, you get one image. Agent cards can be edited
  before running, a failed agent can be retried on its own, and
  the result exports as Markdown. A Brain API (your own
  OpenAI-compatible key) can be used instead of a Muse account.
  Creative Studio drives your logged-in muse.ai pages, so it can
  break if the site layout changes; failures name the stage that
  failed instead of inventing a result.
- **Settings** — theme, accent, density, interface language
  (Indonesian/English), notifications, shortcuts, and sync/backup.

## Sync and backup

File-based, offline-first, no server and no cloud account — see
[`docs/SYNC.md`](docs/SYNC.md).

- Export `omni-gate-sync.json` on one platform, import it on
  another. Last-write-wins merge per account/note; deletions
  propagate via tombstones.
- What syncs: the account list and the notebook. **Login sessions
  do not sync** — on a new device each account logs in once.
  Proxy presets and manual avatars stay local and never enter a
  sync file.
- Encrypted backup (`.omnigate`, scrypt + AES-256-GCM) is
  compatible between Windows and Android in both directions.
- Never commit an `omni-gate-sync.json` file to this repo; it is
  already in `.gitignore`.

## Download and run

Get `Omni-Gate-Portable.exe` (Windows) or `omni-gate.apk`
(Android) from the
[v1.2.0 release](https://github.com/faudzanulhakim/omni-gate/releases/tag/v1.2.0).

- **Windows:** the exe is portable — no install. It is unsigned,
  so SmartScreen may warn: choose **More info → Run anyway**. When
  updating, overwrite the old exe in the same folder with the same
  name so a taskbar pin keeps working; pin the file itself from
  File Explorer, not the running app's taskbar icon.
- **Android:** install the APK (Android 8.0 / API 26 or newer).
  It is debug-signed, so Android may ask you to allow installs
  from your browser or file manager.

## Building from source

### Windows

Prerequisites: Node.js LTS. The WireGuard engine binary
(`windows/bin/wireproxy.exe`) is not committed; build
[wireproxy](https://github.com/pufferffish/wireproxy) for
`windows/amd64` and place it there, or the packaged app will not
start WireGuard presets.

```bat
cd windows
npm install
npx electron .                                            :: run from source
npx electron-builder --win portable --config electron-builder-exe.yml
```

The portable exe lands in `windows/dist-exe/`.

### Android

Prerequisites: JDK 17 and the Android SDK (platform 35,
build-tools 35.0.1). The arm64 WireGuard engine
(`android/app/src/main/jniLibs/arm64-v8a/libwireproxy.so`) is not
committed either; build wireproxy for `android/arm64` and place
it there for WireGuard presets to work.

```bash
cd android
./gradlew assembleDebug
# output: app/build/outputs/apk/debug/app-debug.apk
```

### Web

See `web/AGENTS.md` (React + TypeScript).

## Repo structure

```text
windows/   Desktop Windows app (Electron) — v1.2.0
android/   Android app (Kotlin, WebView multi-profile) — v1.2.0
web/       Web registry & launcher (React + TypeScript)
docs/      Sync format documentation
sync/      Example sync file
assets/    Logo and brand assets
```

## License

Apache-2.0 — see [`LICENSE`](LICENSE). The bundled WireGuard
engine (wireproxy) keeps its own ISC-style license, shipped next
to the binary in each package.
