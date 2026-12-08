# Omni Gate (Android)

A single-gateway Android app for many AI accounts. Muse is the
primary (first) service, followed by ChatGPT, Gemini, Claude,
Copilot, Perplexity, DeepSeek, and Grok. Each account runs in a
separate WebView profile (AndroidX WebKit MULTI_PROFILE), so each
account's cookies & login sessions are truly separated and many
accounts can be logged in at the same time in one app. No limit
on the number of accounts, no license/premium.

- Package: `com.orion.multiaiakun`
- Version: 1.0.0 (versionCode 3), minSdk 26, targetSdk 35
- Permission: only `android.permission.INTERNET`
- Debug-signed APK: `Omni-Gate.apk` in this folder
  (see the sha256 in GitHub release v1.0.0)

## Features

- Home: service list + accounts per service, colored circle avatars with initials
- Add account: a one-column name dialog, default label "Account 1", "Account 2", ... (per service)
- Rename / delete account via long-press (delete also removes that account's WebView profile)
- While browsing: numbered account chips (1. 2. 3. ...) for fast account switching; each account reopens its last page (lastUrl) and its session persists via its profile
- Toolbar: back to the account list, service Home, reload, dark/light theme toggle (saved)
- File uploads in AI chat are supported (onShowFileChooser), login popup windows are supported
- Domains outside the service's allowlist (including its login/IdP domains) open in the external browser
- A warning (in the UI language) if Android System WebView does not support multi-profile

## Rebuilding

Prerequisites: JDK 17/21 + Android SDK (platform 35, build-tools 35.0.1, platform-tools).
On this build machine all tools are in `tools/` (sdk, gradle-8.9, jdk, gradle-home) and:

```bash
tools/build.sh assembleDebug   # output: app/build/outputs/apk/debug/app-debug.apk
```

Build-machine network note: Gradle cannot fetch some Maven Central
artifacts directly, so `tools/seed-and-build.sh` fills `tools/local-repo`
by downloading the failed artifacts via curl, then retries the build
until it succeeds. On a normal machine `./gradlew assembleDebug` is
enough.

## Notes

Unofficial app. Not affiliated with Meta, OpenAI, Google, Anthropic,
Microsoft, xAI, DeepSeek, or Perplexity. The APK is signed with a
debug key — for wide distribution, re-sign with your own release
keystore.
