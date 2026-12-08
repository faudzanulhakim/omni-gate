'use strict';

const { app, BrowserWindow, WebContentsView, session, ipcMain, shell, Menu, dialog, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const { SERVICES, serviceById, hostAllowed } = require('./services');
const {
  ensureSyncFields, buildSyncPayload, validateSyncPayload, mergeSyncPayload,
  newSyncId, nowIso, customServiceKey, isCustomServiceKey,
} = require('./sync');
const { t, isLocale, normalizeLocale } = require('./i18n');

const SIDEBAR_W = 304; // same as the CSS #sidebar width in index.html
const TOOLBAR_H = 52;

// ---------- Simple storage (JSON in userData) ----------
function storePath() {
  return path.join(app.getPath('userData'), 'multi-ai-akun.json');
}
function loadStore() {
  try {
    const raw = fs.readFileSync(storePath(), 'utf8');
    const data = JSON.parse(raw);
    if (data && Array.isArray(data.accounts)) {
      // Sync v1 migration (docs/SYNC.md §8): assign syncId/updatedAt/deletedAt
      // to old accounts/services, without changing local ids / partitions.
      if (!Array.isArray(data.customServices)) data.customServices = [];
      if (!data.zoomByAccount || typeof data.zoomByAccount !== 'object') data.zoomByAccount = {};
      if (!isLocale(data.locale)) data.locale = 'id';
      if (ensureSyncFields(data)) writeStoreFile(data);
      return data;
    }
  } catch { /* file missing / corrupt -> start fresh */ }
  return { accounts: [], customServices: [], activeAccountId: null, theme: 'dark', zoomByAccount: {}, locale: 'id' };
}
let store = { accounts: [], customServices: [], activeAccountId: null, theme: 'dark', zoomByAccount: {}, locale: 'id' };
function writeStoreFile(data) {
  try {
    fs.mkdirSync(path.dirname(storePath()), { recursive: true });
    fs.writeFileSync(storePath(), JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {
    console.error('Failed to save data:', e);
  }
}
function saveStore() {
  writeStoreFile(store);
}

// Custom services are stored in store.customServices:
// { id: "custom-<syncId>", syncId, name, url, color, updatedAt, deletedAt }.
// Custom accounts store serviceId "custom-<syncId>" + serviceSyncId.
function serviceForAccount(account) {
  if (isCustomServiceKey(account.serviceId)) {
    const syncId = account.serviceId.slice('custom-'.length);
    const custom = (store.customServices || []).find(
      (s) => s.syncId === syncId && !s.deletedAt,
    );
    if (custom) {
      let host = '';
      try { host = new URL(custom.url).hostname; } catch { /* invalid url */ }
      return {
        id: customServiceKey(syncId),
        name: custom.name,
        home: custom.url,
        color: custom.color,
        domains: host ? [host] : [],
      };
    }
    // Custom service not found (e.g. deleted): built-in fallback.
    return serviceById(account.serviceId);
  }
  return serviceById(account.serviceId);
}

function partitionFor(account) {
  return `persist:ai-${account.serviceId}-${account.id}`;
}

// ---------- Tracker denylist ----------
// Ad beacon/pixel hosts seen during login flows (Floodlight,
// Snap Pixel, FB Pixel, etc.). These hosts are NEVER opened anywhere:
// not inside the app, not in the default browser either. Check this denylist
// first in every navigation/popup guard, and it is also
// blocked at the network level per session partition.
const TRACKER_HOSTS = [
  'doubleclick.net',
  'googleadservices.com',
  'googlesyndication.com',
  'snapchat.com',
  'facebook.net',
  'bat.bing.com',
  'ads.linkedin.com',
  'px.ads.linkedin.com',
];

function isTrackerUrl(urlString) {
  let url;
  try {
    url = new URL(urlString);
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase();
  return TRACKER_HOSTS.some((d) => host === d || host.endsWith('.' + d));
}

// Block tracker requests at the network level, once per session partition.
const trackerGuardedPartitions = new Set();
function installTrackerBlocker(ses, partition) {
  if (trackerGuardedPartitions.has(partition)) return;
  trackerGuardedPartitions.add(partition);
  ses.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, callback) => {
    callback({ cancel: isTrackerUrl(details.url) });
  });
}

// User-Agent Client Hints (Sec-CH-UA, ...) that a real Chromium browser
// sends on every navigation. Electron sends NONE — a local probe showed
// the view's requests carry the spoofed Chrome user agent but zero
// Sec-CH-UA headers, and Google rejects that impossible combination as
// "browser may not be secure". The hints must match a genuine Google
// Chrome 134 on Windows exactly, including the "Google Chrome" brand:
// the "browser may not be secure" page is Google's server-side
// disallowed_useragent error, decided from the request headers alone.
// (navigator.userAgentData brands in the page still report Chromium —
// Electron is Chromium-based and there is no API to change that — but
// the server-side gate only sees these headers.)
const CLIENT_HINT_HEADERS = {
  'sec-ch-ua': '"Google Chrome";v="134", "Chromium";v="134", "Not-A.Brand";v="24"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"Windows"',
};
const clientHintsPartitions = new Set();
function installClientHints(ses, partition) {
  if (clientHintsPartitions.has(partition)) return;
  clientHintsPartitions.add(partition);
  ses.webRequest.onBeforeSendHeaders({ urls: ['*://*/*'] }, (details, callback) => {
    callback({ requestHeaders: { ...details.requestHeaders, ...CLIENT_HINT_HEADERS } });
  });
}

// ---------- Main window & per-account views ----------
let mainWindow = null;
const views = new Map(); // accountId -> WebContentsView (kept alive in the background)
const popupWindows = new Set(); // BrowserWindow popups (login/OAuth) — not account views

// URLs that are clearly file downloads (not pages): .exe, .apk, .zip, etc.
// Opening one as a popup only shows a blank white window,
// because the response is not HTML — so it must download directly, no window.
const DOWNLOAD_EXTS = ['.exe', '.apk', '.msi', '.dmg', '.pkg', '.zip', '.tar.gz',
  '.tgz', '.7z', '.rar', '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.mp3', '.mp4', '.png', '.jpg', '.jpeg', '.gif', '.webp'];
function isDownloadUrl(urlString) {
  let path = '';
  try { path = new URL(urlString).pathname.toLowerCase(); } catch { return false; }
  return DOWNLOAD_EXTS.some((ext) => path.endsWith(ext));
}
// A modal in the main window DOM cannot render above a WebContentsView
// (the native view is always above DOM content), so while a modal is open
// the active account view is hidden temporarily — its content stays alive
// in the background, just not visible. See the 'modal-open' ipc in registerIpc().
let modalOpen = false;

function layoutViews() {
  if (!mainWindow) return;
  const { width, height } = mainWindow.getContentBounds();
  for (const [accountId, view] of views) {
    if (accountId === store.activeAccountId && !modalOpen) {
      view.setBounds({ x: SIDEBAR_W, y: TOOLBAR_H, width: Math.max(0, width - SIDEBAR_W), height: Math.max(0, height - TOOLBAR_H) });
      view.setVisible(true);
    } else {
      view.setVisible(false);
    }
  }
}

// State sent to the renderer: tombstones (non-null deletedAt) are NOT
// shown, and active custom services are included as services.
function publicState() {
  const customServices = (store.customServices || []).filter((s) => !s.deletedAt);
  return {
    accounts: store.accounts.filter((a) => !a.deletedAt),
    activeAccountId: store.activeAccountId,
    theme: store.theme,
    locale: normalizeLocale(store.locale),
    services: [
      ...SERVICES.map(({ id, name, home, color }) => ({ id, name, home, color })),
      ...customServices.map((s) => ({
        id: customServiceKey(s.syncId), name: s.name, home: s.url, color: s.color,
      })),
    ],
  };
}

function sendState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('state-changed', publicState());
}

function sendDownloadEvent(payload) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('download-event', payload);
}

function sendNavState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const view = views.get(store.activeAccountId);
  if (!view) {
    mainWindow.webContents.send('nav-state', { hasView: false, zoom: 1 });
    return;
  }
  const wc = view.webContents;
  mainWindow.webContents.send('nav-state', {
    hasView: true,
    canGoBack: wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack(),
    canGoForward: wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward(),
    url: wc.getURL(),
    title: wc.getTitle(),
    loading: wc.isLoading(),
    zoom: zoomFor(store.activeAccountId),
  });
}

// ---------- Account view zoom ----------
// Login / service pages often feel too large — per-account zoom
// (10% steps, 50%–200%) is stored so once set it stays that way
// across account switches / app restarts. Default 100%.
const ZOOM_STEP = 0.1, ZOOM_MIN = 0.5, ZOOM_MAX = 2.0;
function zoomFor(accountId) {
  const z = (store.zoomByAccount || {})[accountId];
  return typeof z === 'number' && z >= ZOOM_MIN && z <= ZOOM_MAX ? z : 1;
}
function applyZoom(accountId) {
  const view = views.get(accountId);
  if (view) view.webContents.setZoomFactor(zoomFor(accountId));
}
function setZoom(accountId, factor) {
  const clamped = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(factor * 10) / 10));
  if (!store.zoomByAccount) store.zoomByAccount = {};
  store.zoomByAccount[accountId] = clamped;
  saveStore();
  applyZoom(accountId);
  sendNavState();
}

// The account order shown in the renderer ("All" filter): favorites first in
// the "Main switch" band, then per service in state.services order,
// non-favorite accounts only — exactly matching the badge numbering in
// renderer.js. Used by Ctrl+1-9 so the pressed number matches
// the displayed badge number. Accounts whose service is not in the
// service list (e.g. a deleted custom service) are not shown in the renderer,
// so they get no number here.
function visibleAccountOrder() {
  const accounts = store.accounts.filter((a) => !a.deletedAt);
  const services = publicState().services;
  const favorites = accounts.filter((a) => a.favorite);
  const rest = [];
  for (const service of services) {
    rest.push(...accounts.filter((a) => a.serviceId === service.id && !a.favorite));
  }
  return [...favorites, ...rest];
}

function attachShortcutHandler(webContents) {
  webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    // Do not switch accounts while a modal is open (the view is hidden).
    if (modalOpen) return;
    if (!(input.control || input.meta)) return;
    // Active account zoom: Ctrl+= / Ctrl+- / Ctrl+0 — also works while focus
    // is on the account login page, not just in the sidebar.
    if (input.key === '=' || input.key === '+' || input.key === '-') {
      const view = activeView();
      if (view) {
        setZoom(store.activeAccountId, view.webContents.getZoomFactor() + (input.key === '-' ? -ZOOM_STEP : ZOOM_STEP));
        event.preventDefault();
      }
      return;
    }
    if (input.key === '0') {
      if (activeView()) {
        setZoom(store.activeAccountId, 1);
        event.preventDefault();
      }
      return;
    }
    const n = parseInt(input.key, 10);
    if (Number.isInteger(n) && n >= 1 && n <= 9) {
      // Same order as the displayed list (tombstones hidden).
      const target = visibleAccountOrder()[n - 1];
      if (target) {
        switchAccount(target.id);
        event.preventDefault();
      }
    }
  });
}

// Google sign-in (and some other identity providers) refuse embedded
// browsers: the default Electron user agent literally contains "Electron",
// so Google's sign-in flow bounces back to the email step after the
// password submit instead of redirecting to the app callback (seen in the
// debug log: zero blocked navigations, Google itself redirects to its own
// identifier with the same OAuth state). Account views therefore identify
// as plain Chrome on Windows — same Chromium version as this Electron
// build, only without the Electron token — so login pages treat the view
// like a normal browser.
const CHROME_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';

const wiredWebContents = new Set(); // ids of webContents that already have guards installed

function wireWebContents(wc, account) {
  if (wiredWebContents.has(wc.id)) return;
  wiredWebContents.add(wc.id);
  wc.on('destroyed', () => wiredWebContents.delete(wc.id));

  const service = serviceForAccount(account);
  const ses = session.fromPartition(partitionFor(account));
  installTrackerBlocker(ses, partitionFor(account));
  installClientHints(ses, partitionFor(account));
  // Plain Chrome user agent — see CHROME_USER_AGENT above. Applies to
  // account views and their login popups (both go through here).
  wc.setUserAgent(CHROME_USER_AGENT);

  wc.setWindowOpenHandler(({ url }) => {
    // Tracker: deny silently, never forward to the default browser.
    if (isTrackerUrl(url)) return { action: 'deny' };
    // File download link (e.g. an .exe from muse.ai): download directly via the
    // account session, without opening a popup window. A popup for a download URL
    // only shows a blank white window — that is what happened when an exe link was clicked in chat.
    if (hostAllowed(service, url) && isDownloadUrl(url)) {
      ses.downloadURL(url);
      return { action: 'deny' };
    }
    if (hostAllowed(service, url)) {
      // Login popups etc. open as real windows with the same account session,
      // so the login (OAuth) flow does not break. Those popup windows get
      // the same guards via the 'web-contents-created' handler.
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 960,
          height: 720,
          autoHideMenuBar: true,
          webPreferences: { session: ses, contextIsolation: true, sandbox: true },
        },
      };
    }
    // Popup outside the allowlist: deny silently. No openExternal here —
    // ad beacons must not pop a tab in the default browser again.
    return { action: 'deny' };
  });

  const guardNavigation = (event, url) => {
    // Tracker & off-allowlist domains: block silently in place,
    // never forward to the default browser.
    if (isTrackerUrl(url)) {
      event.preventDefault();
      return;
    }
    if (hostAllowed(service, url)) return;
    event.preventDefault();
  };
  wc.on('will-navigate', guardNavigation);
  wc.on('will-redirect', guardNavigation);

  wc.on('did-navigate', sendNavState);
  wc.on('did-navigate-in-page', sendNavState);
  wc.on('page-title-updated', sendNavState);
  wc.on('did-start-loading', sendNavState);
  wc.on('did-stop-loading', sendNavState);
  attachShortcutHandler(wc);
}

// Every new webContents (including allowed login popups,
// e.g. Facebook/OAuth) gets the same guards, so a popup cannot
// let its own popups/redirects escape the app.
// The owning account is recognized from its session partition.
app.on('web-contents-created', (_event, wc) => {
  if (wiredWebContents.has(wc.id)) return;
  if (mainWindow && !mainWindow.isDestroyed() && wc === mainWindow.webContents) return;
  const account = store.accounts.find(
    (a) => wc.session === session.fromPartition(partitionFor(a)),
  );
  if (account) wireWebContents(wc, account);
  // Popup window (not an account view): track it so it can be closed when
  // a download starts from inside it — see the will-download handler.
  const win = BrowserWindow.fromWebContents(wc);
  if (win && win !== mainWindow) {
    popupWindows.add(win);
    win.on('closed', () => popupWindows.delete(win));
  }
});

function getOrCreateView(account) {
  let view = views.get(account.id);
  if (view) return view;
  const service = serviceForAccount(account);
  const ses = session.fromPartition(partitionFor(account));

  // Downloads go to the user's Downloads folder.
  ses.on('will-download', (event, item, webContents) => {
    const downloads = app.getPath('downloads');
    let target = path.join(downloads, item.getFilename());
    let i = 1;
    while (fs.existsSync(target)) {
      const ext = path.extname(item.getFilename());
      const base = path.basename(item.getFilename(), ext);
      target = path.join(downloads, `${base} (${i})${ext}`);
      i += 1;
    }
    item.setSavePath(target);
    // Tell the renderer so there is honest feedback: file name,
    // progress, and the final result — do not download silently in the background
    // while the user only sees an empty window / nothing happening.
    const filename = item.getFilename();
    sendDownloadEvent({ type: 'started', filename, path: target });
    item.on('updated', (_event, state) => {
      if (state === 'progressing') {
        sendDownloadEvent({
          type: 'progress', filename,
          received: item.getReceivedBytes(), total: item.getTotalBytes(),
        });
      }
    });
    item.once('done', (_event, state) => {
      sendDownloadEvent({ type: 'done', filename, path: target, state });
    });
    // If the download was triggered from a popup window, close that popup — the window
    // would only show a blank white window because a download is not a page.
    // The download keeps running because the account session stays alive.
    const win = webContents ? BrowserWindow.fromWebContents(webContents) : null;
    if (win && popupWindows.has(win)) win.close();
  });

  view = new WebContentsView({
    webPreferences: { session: ses, contextIsolation: true, sandbox: true },
  });
  wireWebContents(view.webContents, account);
  views.set(account.id, view);
  view.webContents.setZoomFactor(zoomFor(account.id));
  mainWindow.contentView.addChildView(view);
  view.webContents.loadURL(service.home);
  return view;
}

function switchAccount(accountId) {
  const account = store.accounts.find((a) => a.id === accountId);
  if (!account || account.deletedAt) return;
  store.activeAccountId = accountId;
  saveStore();
  getOrCreateView(account);
  layoutViews();
  sendState();
  sendNavState();
}

function activeView() {
  return views.get(store.activeAccountId) || null;
}

// ---------- IPC from the sidebar ----------
// Close the view + clear one account's session. Used by delete-account (soft-delete)
// and import-sync (accounts that became tombstones in the merge).
async function purgeAccountViewAndSession(account) {
  const view = views.get(account.id);
  if (view) {
    try { mainWindow.contentView.removeChildView(view); } catch { /* ignore */ }
    try { view.webContents.close(); } catch { /* ignore */ }
    views.delete(account.id);
  }
  try {
    const ses = session.fromPartition(partitionFor(account));
    await ses.clearStorageData();
    await ses.clearCache();
    await ses.clearAuthCache();
    await ses.clearHostResolverCache();
  } catch (e) {
    console.error('Failed to clear account session:', e);
  }
}

// If the active account is already a tombstone (deleted / lost a merge), move to
// another active account that still exists; return true if the active account changed.
function ensureActiveAccount() {
  const active = store.accounts.find((a) => a.id === store.activeAccountId);
  if (active && !active.deletedAt) return false;
  const next = store.accounts.find((a) => !a.deletedAt);
  store.activeAccountId = next ? next.id : null;
  if (next) getOrCreateView(next);
  return true;
}

// The theme toggle must reach the account webviews too, not just the app's
// own sidebar/toolbar: nativeTheme.themeSource drives the
// prefers-color-scheme media query in every renderer, so sites set to
// follow the system theme (ChatGPT, Gemini, ...) switch with the toggle.
// Sites locked to Light/Dark in their own settings keep their own choice.
function applyNativeTheme() {
  try {
    nativeTheme.themeSource = store.theme === 'dark' ? 'dark' : 'light';
  } catch { /* themeSource unavailable on this platform */ }
}

function registerIpc() {
  ipcMain.handle('get-state', () => publicState());

  // Hide / show the active account view again while a DOM modal is open.
  ipcMain.handle('modal-open', (_e, { open }) => {
    modalOpen = !!open;
    layoutViews();
  });

  ipcMain.handle('add-account', (_e, { serviceId, name }) => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const account = {
      id,
      serviceId,
      serviceSyncId: isCustomServiceKey(serviceId) ? serviceId.slice('custom-'.length) : null,
      name: (name || '').trim() || t(store.locale, 'account.defaultGeneric'),
      // Optional cross-platform fields (SYNC.md §3): not shown in the
      // Windows UI, but stored so they survive a round-trip.
      loginHint: '',
      plan: '',
      note: '',
      favorite: false,
      syncId: newSyncId(),
      updatedAt: nowIso(),
      deletedAt: null,
    };
    store.accounts.push(account);
    saveStore();
    switchAccount(id);
    return account;
  });

  ipcMain.handle('rename-account', (_e, { id, name }) => {
    const account = store.accounts.find((a) => a.id === id);
    // Tombstone accounts are not shown in the UI, so renaming one is ignored.
    if (account && !account.deletedAt && (name || '').trim()) {
      account.name = name.trim();
      account.updatedAt = nowIso();
      saveStore();
      sendState();
    }
  });

  ipcMain.handle('delete-account', async (_e, { id }) => {
    const account = store.accounts.find((a) => a.id === id);
    if (!account || account.deletedAt) return;
    // SOFT-DELETE (SYNC.md §6 rule 9): the account stays in the store as a
    // tombstone so its deletion is exported to other devices.
    const now = nowIso();
    account.deletedAt = now;
    account.updatedAt = now;
    await purgeAccountViewAndSession(account);
    ensureActiveAccount();
    saveStore();
    layoutViews();
    sendState();
    sendNavState();
  });

  ipcMain.handle('export-sync', async () => {
    try {
      if (ensureSyncFields(store)) saveStore();
      const result = await dialog.showSaveDialog(mainWindow, {
        defaultPath: 'omni-gate-sync.json',
        filters: [{ name: 'Omni-Gate Sync', extensions: ['json'] }],
      });
      if (result.canceled || !result.filePath) return { ok: false, code: 'cancelled' };
      const payload = buildSyncPayload(store, 'windows');
      fs.writeFileSync(result.filePath, JSON.stringify(payload, null, 2), 'utf8');
      return { ok: true, path: result.filePath };
    } catch (e) {
      return { ok: false, code: 'error', error: e && e.message ? e.message : String(e) };
    }
  });

  ipcMain.handle('import-sync', async () => {
    try {
      const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile'],
        filters: [{ name: 'Omni-Gate Sync', extensions: ['json'] }],
      });
      if (result.canceled || !result.filePaths || !result.filePaths.length) {
        return { ok: false, code: 'cancelled' };
      }
      const filePath = result.filePaths[0];
      if (fs.statSync(filePath).size > 1024 * 1024) {
        return { ok: false, code: 'file-too-large' };
      }
      let parsed;
      try {
        parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      } catch {
        return { ok: false, code: 'invalid-json' };
      }
      const validation = validateSyncPayload(parsed);
      if (!validation.ok) {
        return { ok: false, code: 'invalid-sync', details: validation.errors };
      }
      if (ensureSyncFields(store)) saveStore();
      const { summary, purgedAccounts } = mergeSyncPayload(store, parsed, {
        builtinServiceIds: SERVICES.map((s) => s.id),
      });
      saveStore();
      for (const account of purgedAccounts) {
        await purgeAccountViewAndSession(account);
      }
      ensureActiveAccount();
      layoutViews();
      sendState();
      sendNavState();
      return { ok: true, summary };
    } catch (e) {
      return { ok: false, code: 'error', error: e && e.message ? e.message : String(e) };
    }
  });

  ipcMain.handle('switch-account', (_e, { id }) => switchAccount(id));

  ipcMain.handle('set-theme', (_e, { theme }) => {
    store.theme = theme === 'light' ? 'light' : 'dark';
    saveStore();
    applyNativeTheme();
    sendState();
  });

  // UI language ('en' | 'id', default 'id'). Saved in the store like the
  // theme; the renderer re-renders from the new state immediately.
  ipcMain.handle('set-locale', (_e, { locale }) => {
    store.locale = normalizeLocale(locale);
    saveStore();
    sendState();
  });

  ipcMain.handle('nav', (_e, { action }) => {
    const view = activeView();
    if (!view) return;
    const wc = view.webContents;
    const account = store.accounts.find((a) => a.id === store.activeAccountId);
    switch (action) {
      case 'back':
        if (wc.navigationHistory) wc.navigationHistory.goBack(); else if (wc.canGoBack()) wc.goBack();
        break;
      case 'forward':
        if (wc.navigationHistory) wc.navigationHistory.goForward(); else if (wc.canGoForward()) wc.goForward();
        break;
      case 'reload':
        wc.reload();
        break;
      case 'home':
        if (account) wc.loadURL(serviceForAccount(account).home);
        break;
      case 'external': {
        // The ONLY shell.openExternal left in the app: an explicit user action
        // via the toolbar "open in browser" button.
        const url = wc.getURL();
        if (url) shell.openExternal(url);
        break;
      }
      default:
        break;
    }
    sendNavState();
  });

  // Active account view zoom ('in' / 'out' / 'reset') — used by the toolbar
  // buttons in the renderer. Values are stored per account, see setZoom().
  ipcMain.handle('zoom', (_e, { action }) => {
    const view = activeView();
    if (!view) return { hasView: false, factor: 1 };
    const current = view.webContents.getZoomFactor();
    let factor = current;
    if (action === 'in') factor = current + ZOOM_STEP;
    else if (action === 'out') factor = current - ZOOM_STEP;
    else if (action === 'reset') factor = 1;
    setZoom(store.activeAccountId, factor);
    return { hasView: true, factor: zoomFor(store.activeAccountId) };
  });
}

// ---------- Boot ----------
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 900,
    minHeight: 560,
    title: 'Omni Gate',
    icon: path.join(__dirname, 'logo.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: false,
    },
  });
  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  attachShortcutHandler(mainWindow.webContents);
  mainWindow.on('resize', layoutViews);
  mainWindow.on('closed', () => { mainWindow = null; });

  if (store.activeAccountId) {
    const active = store.accounts.find((a) => a.id === store.activeAccountId);
    if (active && !active.deletedAt) getOrCreateView(active);
    else ensureActiveAccount();
  } else if (store.accounts.some((a) => !a.deletedAt)) {
    ensureActiveAccount();
  }
  layoutViews();
}

app.whenReady().then(() => {
  store = loadStore();
  applyNativeTheme();
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
