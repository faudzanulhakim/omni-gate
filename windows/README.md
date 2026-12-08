# Omni Gate (Windows)

A single-window Windows desktop app for many AI accounts — the
Windows version of Omni Gate (Android), following the reference
app pattern: account sidebar on the left, the service running in
the right panel, fast account switching with Ctrl+1 through
Ctrl+9, and each account staying on its page even after you
switch away to another account.

Muse is the primary (first) service, followed by ChatGPT, Gemini,
Claude, Copilot, Perplexity, DeepSeek, and Grok. No limit on the
number of accounts, no license/premium.

- App name: `Omni Gate`, appId `com.orion.multiaiakun.windows`, version 1.0.1
- Technology: Electron — each account uses a separate persistent
  session partition (`persist:ai-<service>-<accountId>`), so each
  account's cookies & logins are truly separated and many accounts
  can be logged in at the same time in one app.
- Distribution package: `Omni-Gate-Windows.zip` (portable, extract
  and run `Omni Gate.exe` inside — no install needed).

## Features

- Sidebar: accounts grouped per service, colored circle avatars, active account highlighted
- Add account: a simple one-column name dialog, default label "Account 1", "Account 2", ...
- Rename / delete account from the buttons on the account row (delete also wipes that account's partition session data: storage, cache, and auth cache)
- Switch accounts: click, or Ctrl+1 through Ctrl+9 following the account list order; each account's view stays alive in the background (hidden, not killed), so an account left in the middle of a login confirmation returns exactly as it was
- Toolbar: back, forward, service home, reload, open in the default browser
- Login popups (window.open from an allowed domain) open as a window with the same account session so the OAuth flow does not break, and that popup window gets the same navigation guard installed
- Navigation/popups to domains outside the allowlist are silently blocked inside the app (v1.0.1) — no longer forwarded to the default browser. Tracker domains (doubleclick.net, snapchat.com, facebook.net, googleadservices.com, googlesyndication.com, bat.bing.com, ads.linkedin.com) are on a special denylist and are also cancelled at the network level per session partition. The only way out to the default browser is the toolbar "open in browser" button clicked by the user themselves
- Downloads are saved to the Downloads folder; file uploads in chat use the native file dialog
- Dark/light theme is saved; the account list is saved as JSON in the app's userData folder (`multi-ai-akun.json`)

## Running from source

Prerequisite: Node.js LTS.

```bat
npm install
npm start
```

## Build the Windows package (portable zip)

```bat
npm install
npm run dist
```

The output is in the `dist\` folder (a `.zip` file containing the
win64 app folder with `Omni Gate.exe`). Also copy that zip to this
project's root folder as `Omni-Gate-Windows.zip`.

## Notes

Unofficial app. Not affiliated with Meta, OpenAI, Google, Anthropic,
Microsoft, xAI, DeepSeek, or Perplexity. This build was created and
verified statically on Linux (package contents, metadata, and the
app archive were checked); the app has not been run on Windows yet —
first testing is done by the user on their own PC.
