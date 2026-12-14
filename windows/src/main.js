'use strict';

const { app, BrowserWindow, WebContentsView, session, ipcMain, shell, Menu, dialog, nativeTheme, net } = require('electron');
const path = require('path');
const fs = require('fs');
const nodeNet = require('net'); // Node net for the proxy relay (Electron's is `net` above)
const { spawn } = require('child_process'); // runs the bundled wireproxy engine
const crypto = require('crypto');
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
      data.proxy = normalizeProxy(data.proxy);
      if (ensureSyncFields(data)) writeStoreFile(data);
      return data;
    }
  } catch { /* file missing / corrupt -> start fresh */ }
  return { accounts: [], customServices: [], activeAccountId: null, theme: 'dark', zoomByAccount: {}, locale: 'id', proxy: { activeId: null, presets: [] } };
}
let store = { accounts: [], customServices: [], activeAccountId: null, theme: 'dark', zoomByAccount: {}, locale: 'id', proxy: { activeId: null, presets: [] } };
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

// Service ids the UI knows: the built-in list + active custom services.
// Accounts whose service is NOT known (e.g. a service removed from the
// built-in list) are hidden from the UI but KEPT in the store — their data
// and sessions are never deleted, they just get no view, no number, and no
// sync resurrection (sync import rejects unknown built-in serviceIds).
function knownServiceIds() {
  const ids = new Set(SERVICES.map((s) => s.id));
  for (const s of (store.customServices || [])) {
    if (!s.deletedAt) ids.add(customServiceKey(s.syncId));
  }
  return ids;
}
function isVisibleAccount(account) {
  return !account.deletedAt && knownServiceIds().has(account.serviceId);
}

// State sent to the renderer: tombstones (non-null deletedAt) are NOT
// shown, accounts of unknown services are NOT shown (kept in the store),
// and active custom services are included as services.
function publicState() {
  const customServices = (store.customServices || []).filter((s) => !s.deletedAt);
  const knownIds = knownServiceIds();
  const activeProxy = activeProxyPreset();
  return {
    accounts: store.accounts.filter((a) => !a.deletedAt && knownIds.has(a.serviceId)),
    activeAccountId: store.activeAccountId,
    theme: store.theme,
    locale: normalizeLocale(store.locale),
    // Only the active preset's id/name go in the broadcast state (footer
    // button indicator). Host/credentials are fetched via 'get-proxy'
    // when the settings modal opens — never broadcast, never synced.
    proxy: {
      activeId: activeProxy ? activeProxy.id : null,
      activeName: activeProxy ? activeProxy.name : null,
    },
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

// The account order shown in the renderer: favorites first in
// the "Main switch" band, then per service in state.services order,
// non-favorite accounts only — exactly matching the badge numbering in
// renderer.js. Used by Ctrl+1-9 so the pressed number matches
// the displayed badge number. Only visible accounts (known service, not
// a tombstone) are ordered — hidden accounts get no number here.
function visibleAccountOrder() {
  const accounts = store.accounts.filter((a) => isVisibleAccount(a));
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

const wiredWebContents = new Set(); // ids of webContents that already have guards installed

function wireWebContents(wc, account) {
  if (wiredWebContents.has(wc.id)) return;
  wiredWebContents.add(wc.id);
  wc.on('destroyed', () => wiredWebContents.delete(wc.id));

  const service = serviceForAccount(account);
  const ses = session.fromPartition(partitionFor(account));
  installTrackerBlocker(ses, partitionFor(account));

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
  // Apply the global proxy to this account's session BEFORE the first
  // load, so a brand-new account never leaks one direct request.
  // (Existing partitions already got it at boot / on proxy change.)
  applyProxyToSession(ses).then(() => {
    if (!view.webContents.isDestroyed()) view.webContents.loadURL(service.home);
  });
  return view;
}

function switchAccount(accountId) {
  const account = store.accounts.find((a) => a.id === accountId);
  // Hidden accounts (unknown service) can never become active — the
  // renderer never shows them, so this only guards stale IPC / shortcuts.
  if (!account || !isVisibleAccount(account)) return;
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

// If the active account is already a tombstone (deleted / lost a merge)
// or its service is no longer known, move to another visible account
// that still exists; return true if the active account changed.
function ensureActiveAccount() {
  const active = store.accounts.find((a) => a.id === store.activeAccountId);
  if (active && isVisibleAccount(active)) return false;
  const next = store.accounts.find((a) => isVisibleAccount(a));
  store.activeAccountId = next ? next.id : null;
  if (next) getOrCreateView(next);
  return true;
}

// The theme toggle must reach the account webviews too, not just the app's
// own sidebar/toolbar: nativeTheme.themeSource drives the
// prefers-color-scheme media query in every renderer, so sites set to
// follow the system theme switch with the toggle.
// Sites locked to Light/Dark in their own settings keep their own choice.
function applyNativeTheme() {
  try {
    nativeTheme.themeSource = store.theme === 'dark' ? 'dark' : 'light';
  } catch { /* themeSource unavailable on this platform */ }
}

// ---------- Global proxy (one for all accounts) ----------
// Saved presets with at most one active; activeId null = direct
// connection. A preset is either a SOCKS5/HTTP/HTTPS endpoint or a
// WireGuard config (type 'wireguard', full .conf text in `config` —
// e.g. a Proton VPN Free config) run by the bundled wireproxy engine.
// The active preset is applied to EVERY session — the default session
// plus each account partition — so all accounts (and their login
// popups, which share the account session) exit through the same
// route. Presets are LOCAL ONLY: they live in the store file next to
// theme/locale and are never included in sync export
// (buildSyncPayload only carries accounts/services), so proxy
// passwords and WireGuard private keys cannot leak into a shared
// sync file.
const PROXY_TYPES = ['socks5', 'http', 'https', 'wireguard'];

// Light structural check of a wg-quick config; wireproxy itself is the
// strict validator at start time and its error is surfaced to the user.
function wireguardConfigOk(config) {
  return typeof config === 'string'
    && /\[Interface\]/i.test(config)
    && /PrivateKey\s*=/i.test(config)
    && /\[Peer\]/i.test(config)
    && /PublicKey\s*=/i.test(config)
    && /Endpoint\s*=/i.test(config);
}

function wireguardEndpoint(config) {
  const m = String(config || '').match(/Endpoint\s*=\s*(\S+)/i);
  return m ? m[1] : '';
}

function normalizeProxyPreset(p) {
  if (!p || typeof p !== 'object') return null;
  const id = typeof p.id === 'string' && p.id ? p.id : Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  if (p.type === 'wireguard') {
    const config = typeof p.config === 'string' ? p.config.trim() : '';
    if (!wireguardConfigOk(config)) return null;
    return {
      id,
      name: (typeof p.name === 'string' && p.name.trim()) ? p.name.trim().slice(0, 60) : 'WireGuard',
      type: 'wireguard',
      host: '',
      port: 0,
      username: '',
      password: '',
      config,
      endpoint: wireguardEndpoint(config),
    };
  }
  const host = typeof p.host === 'string' ? p.host.trim() : '';
  const port = parseInt(p.port, 10);
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  return {
    id,
    name: (typeof p.name === 'string' && p.name.trim()) ? p.name.trim().slice(0, 60) : host,
    type: PROXY_TYPES.includes(p.type) ? p.type : 'socks5',
    host,
    port,
    username: typeof p.username === 'string' ? p.username : '',
    password: typeof p.password === 'string' ? p.password : '',
    config: '',
    endpoint: '',
  };
}

function normalizeProxy(raw) {
  const presets = (raw && Array.isArray(raw.presets) ? raw.presets : [])
    .map(normalizeProxyPreset)
    .filter(Boolean);
  const activeId = raw && presets.some((p) => p.id === raw.activeId) ? raw.activeId : null;
  return { activeId, presets };
}

function activeProxyPreset() {
  if (!store.proxy) return null;
  return store.proxy.presets.find((p) => p.id === store.proxy.activeId) || null;
}

function proxyRulesFor(preset) {
  return preset.type + '://' + preset.host + ':' + preset.port;
}

// Chromium's SOCKS5 client never offers username/password authentication
// (its greeting is no-auth only — verified 2026-12-13 against a local
// auth SOCKS5: direct setProxy fails ERR_SOCKS_CONNECTION_FAILED, and
// credentials embedded in proxyRules are rejected ERR_NO_SUPPORTED_PROXIES).
// Most VPN SOCKS5 endpoints require credentials, so for those presets the
// app runs a loopback-only HTTP proxy relay that chains to the upstream
// SOCKS5 WITH credentials; sessions point at the relay instead. No-auth
// SOCKS5 and HTTP/HTTPS presets (auth via the 'login' event) go direct.
let proxyRelay = null; // { server, port, key }
let currentProxyRules = null; // null = direct connection

function socks5Connect(preset, host, port) {
  return new Promise((resolve, reject) => {
    const socket = nodeNet.connect(preset.port, preset.host);
    let buf = Buffer.alloc(0);
    let stage = 'greeting';
    const fail = (e) => { try { socket.destroy(); } catch { /* gone */ } reject(e); };
    socket.setTimeout(15000, () => fail(new Error('proxy connect timeout')));
    socket.on('error', fail);
    socket.on('connect', () => {
      socket.write(Buffer.from([0x05, 0x02, 0x00, 0x02])); // offer no-auth + user/pass
    });
    const sendConnect = () => {
      stage = 'reply';
      let addr;
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
        addr = Buffer.concat([Buffer.from([0x01]), Buffer.from(host.split('.').map(Number))]);
      } else {
        const hostBuf = Buffer.from(host);
        addr = Buffer.concat([Buffer.from([0x03, hostBuf.length]), hostBuf]);
      }
      const portBuf = Buffer.alloc(2);
      portBuf.writeUInt16BE(port);
      socket.write(Buffer.concat([Buffer.from([0x05, 0x01, 0x00]), addr, portBuf]));
    };
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      try {
        if (stage === 'greeting') {
          if (buf.length < 2) return;
          const method = buf[1];
          buf = buf.subarray(2);
          if (method === 0x02) {
            const user = Buffer.from(preset.username || '');
            const pass = Buffer.from(preset.password || '');
            socket.write(Buffer.concat([
              Buffer.from([0x01, user.length]), user,
              Buffer.from([pass.length]), pass,
            ]));
            stage = 'auth';
          } else if (method === 0x00) {
            sendConnect();
          } else {
            fail(new Error('proxy rejected auth method'));
            return;
          }
        }
        if (stage === 'auth') {
          if (buf.length < 2) return;
          const status = buf[1];
          buf = buf.subarray(2);
          if (status !== 0x00) { fail(new Error('proxy auth failed')); return; }
          sendConnect();
        }
        if (stage === 'reply') {
          if (buf.length < 4) return;
          const rep = buf[1];
          const atyp = buf[3];
          let need = 4;
          if (atyp === 0x01) need += 4 + 2;
          else if (atyp === 0x03) { if (buf.length < 5) return; need += 1 + buf[4] + 2; }
          else if (atyp === 0x04) need += 16 + 2;
          else { fail(new Error('bad proxy reply')); return; }
          if (buf.length < need) return;
          if (rep !== 0x00) { fail(new Error('proxy connect refused (' + rep + ')')); return; }
          const rest = buf.subarray(need);
          socket.setTimeout(0);
          socket.removeAllListeners('data');
          socket.removeAllListeners('error');
          if (rest.length) socket.unshift(rest);
          resolve(socket);
        }
      } catch (e) {
        fail(e);
      }
    });
  });
}

function splitHostPort(target, defaultPort) {
  if (target.startsWith('[')) {
    const end = target.indexOf(']');
    const host = target.slice(1, end);
    const port = target[end + 1] === ':' ? parseInt(target.slice(end + 2), 10) : defaultPort;
    return [host, port || defaultPort];
  }
  const idx = target.lastIndexOf(':');
  if (idx > 0 && /^\d+$/.test(target.slice(idx + 1))) {
    return [target.slice(0, idx), parseInt(target.slice(idx + 1), 10)];
  }
  return [target, defaultPort];
}

// One relay client = one HTTP-proxy request from Chromium: CONNECT for
// HTTPS, absolute-URI for plain HTTP. Both chain through the upstream
// SOCKS5 with credentials, then bytes pipe both ways.
function handleRelayClient(client, preset) {
  let buf = Buffer.alloc(0);
  const onData = async (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    const headEnd = buf.indexOf('\r\n\r\n');
    if (headEnd === -1) {
      if (buf.length > 65536) client.destroy();
      return;
    }
    client.removeListener('data', onData);
    const head = buf.subarray(0, headEnd).toString('latin1');
    const rest = buf.subarray(headEnd + 4);
    const firstLine = head.split('\r\n')[0];
    const parts = firstLine.split(' ');
    const method = parts[0];
    const target = parts[1] || '';
    try {
      let upstream;
      if (method === 'CONNECT') {
        const [host, port] = splitHostPort(target, 443);
        upstream = await socks5Connect(preset, host, port);
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      } else {
        const url = new URL(target);
        const port = url.port ? parseInt(url.port, 10) : (url.protocol === 'https:' ? 443 : 80);
        upstream = await socks5Connect(preset, url.hostname, port);
        const lines = head.split('\r\n');
        lines[0] = method + ' ' + (url.pathname + url.search) + ' ' + (parts[2] || 'HTTP/1.1');
        const kept = lines.filter((l, i) => i === 0 || !/^proxy-/i.test(l));
        upstream.write(kept.join('\r\n') + '\r\n\r\n');
      }
      if (rest.length) upstream.write(rest);
      client.pipe(upstream);
      upstream.pipe(client);
      upstream.on('error', () => client.destroy());
      client.on('error', () => upstream.destroy());
    } catch {
      try { client.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'); } catch { /* gone */ }
    }
  };
  client.on('data', onData);
  client.on('error', () => {});
}

function createRelayServer(preset) {
  return new Promise((resolve, reject) => {
    const server = nodeNet.createServer((client) => handleRelayClient(client, preset));
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function stopProxyRelay() {
  if (proxyRelay) {
    try { proxyRelay.server.close(); } catch { /* already closed */ }
    proxyRelay = null;
  }
}

// ---------- WireGuard engine (bundled wireproxy) ----------
// wireproxy (github.com/pufferffish/wireproxy, ISC license — notice in
// bin/WIREPROXY-LICENSE.txt) is a userspace WireGuard client that
// exposes a local SOCKS5 proxy: no TUN adapter, no admin rights, and
// only this app's sessions use it. For a WireGuard preset the app
// writes the preset config plus a [Socks5] section to a private file
// in userData, spawns the engine, and points sessions at its SOCKS5.
// The engine is a child process: killed on preset switch/delete/quit.
let wireproxyChild = null; // { proc, port, key, configPath }

function wireproxyBinaryPath() {
  const exe = process.platform === 'win32' ? 'wireproxy.exe' : 'wireproxy';
  if (app.isPackaged) return path.join(process.resourcesPath, 'bin', exe);
  return path.join(__dirname, '..', 'bin', exe);
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = nodeNet.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

// Spawn one wireproxy instance for a config; resolves { proc, port }
// once its SOCKS5 port accepts connections, rejects with the engine's
// own stderr tail when it exits early (bad config, bad key, ...).
async function startWireproxy(configText, configPath) {
  const bin = wireproxyBinaryPath();
  if (!fs.existsSync(bin)) {
    throw new Error('WireGuard engine binary missing: ' + bin);
  }
  const port = await findFreePort();
  const full = configText.trim() + '\n\n[Socks5]\nBindAddress = 127.0.0.1:' + port + '\n';
  fs.writeFileSync(configPath, full, { mode: 0o600 });
  const proc = spawn(bin, ['-c', configPath], { windowsHide: true });
  let stderrTail = '';
  proc.stderr.on('data', (d) => { stderrTail = (stderrTail + d).slice(-2000); });
  proc.stdout.on('data', () => {});
  const exited = new Promise((_, reject) => {
    proc.on('error', reject);
    proc.on('exit', (code) => {
      const detail = stderrTail.trim().split('\n').filter(Boolean).pop() || ('exit code ' + code);
      reject(new Error(detail));
    });
  });
  const listening = (async () => {
    const deadline = Date.now() + 8000;
    for (;;) {
      const ok = await new Promise((resolve) => {
        const s = nodeNet.connect(port, '127.0.0.1');
        s.once('connect', () => { s.destroy(); resolve(true); });
        s.once('error', () => resolve(false));
      });
      if (ok) return;
      if (Date.now() > deadline) throw new Error('WireGuard engine did not start in time');
      await new Promise((r) => setTimeout(r, 200));
    }
  })();
  try {
    await Promise.race([listening, exited]);
  } catch (e) {
    try { proc.kill(); } catch { /* already gone */ }
    try { fs.unlinkSync(configPath); } catch { /* already gone */ }
    throw e;
  }
  return { proc, port };
}

function stopWireproxy() {
  if (wireproxyChild) {
    try { wireproxyChild.proc.kill(); } catch { /* already gone */ }
    try { fs.unlinkSync(wireproxyChild.configPath); } catch { /* already gone */ }
    wireproxyChild = null;
  }
}

// Work out the proxyRules sessions should use right now, starting/stopping
// the relay / WireGuard engine as needed. Keys include credentials /
// config hash so editing the active preset restarts with the new secret.
// Throws when the WireGuard engine fails to start; callers decide how to
// surface it (activation reverts, boot falls back to direct).
async function refreshProxyRules() {
  const preset = activeProxyPreset();
  if (!preset) {
    stopProxyRelay();
    stopWireproxy();
    currentProxyRules = null;
    return;
  }
  if (preset.type === 'wireguard') {
    stopProxyRelay();
    const key = preset.id + '|' + crypto.createHash('sha256').update(preset.config).digest('hex');
    if (!wireproxyChild || wireproxyChild.key !== key || wireproxyChild.proc.exitCode !== null) {
      stopWireproxy();
      const configPath = path.join(app.getPath('userData'), 'wireproxy-active.conf');
      const started = await startWireproxy(preset.config, configPath);
      wireproxyChild = { proc: started.proc, port: started.port, key, configPath };
    }
    currentProxyRules = 'socks5://127.0.0.1:' + wireproxyChild.port;
    return;
  }
  stopWireproxy();
  if (preset.type === 'socks5' && preset.username) {
    const key = [preset.id, preset.host, preset.port, preset.username, preset.password].join('|');
    if (!proxyRelay || proxyRelay.key !== key) {
      stopProxyRelay();
      const relay = await createRelayServer(preset);
      proxyRelay = { server: relay.server, port: relay.port, key };
    }
    currentProxyRules = 'http://127.0.0.1:' + proxyRelay.port;
    return;
  }
  stopProxyRelay();
  currentProxyRules = proxyRulesFor(preset);
}

async function applyProxyToSession(ses) {
  try {
    if (currentProxyRules) {
      await ses.setProxy({ mode: 'fixed_servers', proxyRules: currentProxyRules });
    } else {
      await ses.setProxy({ mode: 'direct' });
    }
  } catch (e) {
    console.error('Failed to set proxy:', e);
  }
}

async function applyProxyEverywhere() {
  await refreshProxyRules();
  const sessions = new Set([session.defaultSession]);
  for (const account of store.accounts) {
    sessions.add(session.fromPartition(partitionFor(account)));
  }
  await Promise.all([...sessions].map((ses) => applyProxyToSession(ses)));
}

app.on('before-quit', () => { stopProxyRelay(); stopWireproxy(); });

function reloadAllViews() {
  for (const view of views.values()) {
    try { view.webContents.reload(); } catch { /* view already gone */ }
  }
}

// Validate/normalize proxy form input from the renderer. Forgiving about
// pasted forms: "socks5://host:1080", "user:pass@host", "host:1080" in the
// host field all parse. Returns { ok, preset } or { ok: false, code }.
function validateProxyInput(input) {
  const type = input && PROXY_TYPES.includes(input.type) ? input.type : 'socks5';
  if (type === 'wireguard') {
    const config = String((input && input.config) || '').trim();
    if (!wireguardConfigOk(config)) return { ok: false, code: 'invalid-config' };
    return {
      ok: true,
      preset: {
        id: input && typeof input.id === 'string' && input.id ? input.id : null,
        name: String((input && input.name) || '').trim().slice(0, 60) || 'WireGuard',
        type,
        host: '',
        port: 0,
        username: '',
        password: '',
        config,
        endpoint: wireguardEndpoint(config),
      },
    };
  }
  let host = String((input && input.host) || '').trim();
  host = host.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split('/')[0].trim();
  if (host.includes('@')) host = host.split('@').pop();
  let port = parseInt(input && input.port, 10);
  const hostPort = host.match(/^(.+):(\d{1,5})$/);
  if (hostPort && !hostPort[1].includes(':') && !Number.isInteger(port)) {
    host = hostPort[1];
    port = parseInt(hostPort[2], 10);
  }
  if (!host) return { ok: false, code: 'invalid-host' };
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { ok: false, code: 'invalid-port' };
  }
  return {
    ok: true,
    preset: {
      id: input && typeof input.id === 'string' && input.id ? input.id : null,
      name: String((input && input.name) || '').trim().slice(0, 60) || host,
      type,
      host,
      port,
      username: String((input && input.username) || ''),
      password: String((input && input.password) || ''),
      config: '',
      endpoint: '',
    },
  };
}

// Proxy authentication for account views/popups: answer with the active
// preset's credentials. Non-proxy auth (site login prompts) is untouched.
app.on('login', (event, _webContents, _request, authInfo, callback) => {
  if (!authInfo.isProxy) return;
  const preset = activeProxyPreset();
  if (preset && preset.username) {
    event.preventDefault();
    callback(preset.username, preset.password || '');
  }
});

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

  // Global proxy settings (see the proxy section above). get-proxy returns
  // the full presets including credentials — only when the settings modal
  // opens, never in the broadcast state.
  // Setup wizard links: only the two Proton pages the wizard names,
  // opened in the system browser on an explicit button click.
  ipcMain.handle('open-external', (_e, url) => {
    const allowed = [
      'https://protonvpn.com/free-vpn',
      'https://account.protonvpn.com/downloads'
    ];
    if (allowed.includes(url)) shell.openExternal(url);
    return { ok: allowed.includes(url) };
  });

  // Instant connect via Cloudflare WARP: anonymous device registration
  // (the same flow the open-source wgcf tool uses), no account, no
  // download. Generates a keypair locally, registers the public key,
  // builds a WireGuard preset from the response, and activates it.
  // Exit country is Cloudflare's nearest point of presence, not chosen.
  ipcMain.handle('warp-connect', async () => {
    try {
      const { privateKey, publicKey } = crypto.generateKeyPairSync('x25519');
      const privJwk = privateKey.export({ format: 'jwk' });
      const pubJwk = publicKey.export({ format: 'jwk' });
      const b64 = (s) => Buffer.from(s, 'base64url').toString('base64');
      const body = JSON.stringify({
        fcm_token: '', install_id: '', key: b64(pubJwk.x), locale: 'en_US',
        model: 'PC', tos: new Date().toISOString(), serial_number: '',
        os_version: '16.0.0', key_type: 'curve25519', tunnel_type: 'wireguard',
      });
      const reg = await new Promise((resolve, reject) => {
        const req = require('https').request({
          host: 'api.cloudflareclient.com', path: '/v0a5641/reg', method: 'POST',
          headers: {
            'Content-Type': 'application/json; charset=UTF-8',
            'User-Agent': '1.1.1.1/6.38.9-5641 (Android 16.0.0)',
            'CF-Client-Version': 'a-6.38.9-5641',
            'Content-Length': Buffer.byteLength(body),
          },
          timeout: 20000,
        }, (res) => {
          let data = '';
          res.on('data', (c) => { data += c; });
          res.on('end', () => {
            if (res.statusCode !== 200) {
              reject(new Error(`Cloudflare registration failed (HTTP ${res.statusCode})`));
              return;
            }
            try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
          });
        });
        req.on('timeout', () => req.destroy(new Error('Cloudflare registration timed out')));
        req.on('error', reject);
        req.end(body);
      });
      const peer = reg && reg.config && reg.config.peers && reg.config.peers[0];
      const addrs = reg && reg.config && reg.config.interface && reg.config.interface.addresses;
      if (!peer || !addrs || !addrs.v4) throw new Error('Cloudflare response had no tunnel config');
      const endpoint = (peer.endpoint && peer.endpoint.host) || 'engage.cloudflareclient.com:2408';
      const config = [
        '[Interface]',
        `PrivateKey = ${b64(privJwk.d)}`,
        `Address = ${addrs.v4}/32${addrs.v6 ? `, ${addrs.v6}/128` : ''}`,
        'DNS = 1.1.1.1, 1.0.0.1',
        'MTU = 1280',
        '',
        '[Peer]',
        `PublicKey = ${peer.public_key}`,
        'AllowedIPs = 0.0.0.0/0, ::/0',
        `Endpoint = ${endpoint}`,
        'PersistentKeepalive = 25',
        '',
      ].join('\n');
      // Replace any previous WARP preset instead of piling up registrations.
      const existing = store.proxy.presets.find(
        (p) => p.type === 'wireguard' && (p.endpoint || '').includes('cloudflareclient.com')
      );
      const preset = {
        id: existing ? existing.id
          : Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        name: 'Cloudflare WARP', type: 'wireguard',
        host: '', port: 0, username: '', password: '',
        config, endpoint,
      };
      const idx = store.proxy.presets.findIndex((p) => p.id === preset.id);
      if (idx >= 0) store.proxy.presets[idx] = preset;
      else store.proxy.presets.push(preset);
      const previousId = store.proxy.activeId;
      store.proxy.activeId = preset.id;
      saveStore();
      try {
        await applyProxyEverywhere();
      } catch (e) {
        store.proxy.activeId = previousId;
        saveStore();
        await applyProxyEverywhere();
        sendState();
        return {
          ok: false, code: 'wireguard-failed',
          error: e && e.message ? e.message : String(e),
          activeId: store.proxy.activeId, presets: store.proxy.presets,
        };
      }
      reloadAllViews();
      sendState();
      return { ok: true, activeId: store.proxy.activeId, presets: store.proxy.presets };
    } catch (e) {
      const raw = e && e.message ? e.message : String(e);
      const friendly = /EPROTO|ECONN|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|socket|TLS|SSL/i.test(raw)
        ? 'could not reach Cloudflare (check your internet connection)'
        : raw;
      return { ok: false, code: 'warp-failed', error: friendly };
    }
  });

  // In-app Proton setup: a dedicated window on its own session where the
  // user registers/logs in and downloads a WireGuard .conf. The download
  // is captured, turned into a preset, and activated automatically — no
  // external browser, no file hunting. Resolves when a config is captured
  // or the window is closed without one.
  let protonSetupResolve = null;
  ipcMain.handle('proton-setup-open', async () => {
    if (protonSetupResolve) return { ok: false, code: 'already-open' };
    const setupSession = session.fromPartition('persist:proton-setup');
    const win = new BrowserWindow({
      width: 980, height: 760,
      parent: mainWindow || undefined,
      title: 'Proton VPN — setup',
      autoHideMenuBar: true,
      webPreferences: { session: setupSession, contextIsolation: true, nodeIntegration: false },
    });
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\//i.test(url)) win.loadURL(url);
      return { action: 'deny' };
    });
    const result = await new Promise((resolve) => {
      protonSetupResolve = resolve;
      const onDownload = (_event, item) => {
        const filename = item.getFilename() || 'proton.conf';
        const tmpPath = path.join(app.getPath('temp'), `omni-gate-${Date.now()}-${filename}`);
        item.setSavePath(tmpPath);
        item.once('done', async (_e, state) => {
          if (state !== 'completed') return;
          let config = '';
          try { config = fs.readFileSync(tmpPath, 'utf8'); } catch { /* unreadable */ }
          try { fs.unlinkSync(tmpPath); } catch { /* already gone */ }
          if (!wireguardConfigOk(config)) return; // not a config; keep waiting
          const name = filename.replace(/\.(conf|txt)$/i, '').slice(0, 60) || 'Proton VPN';
          const preset = {
            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
            name, type: 'wireguard', host: '', port: 0, username: '', password: '',
            config: config.trim(), endpoint: wireguardEndpoint(config),
          };
          store.proxy.presets.push(preset);
          const previousId = store.proxy.activeId;
          store.proxy.activeId = preset.id;
          saveStore();
          try {
            await applyProxyEverywhere();
            reloadAllViews();
            sendState();
            resolve({ ok: true, activeId: store.proxy.activeId, presets: store.proxy.presets });
          } catch (e) {
            store.proxy.activeId = previousId;
            saveStore();
            await applyProxyEverywhere();
            sendState();
            resolve({
              ok: false, code: 'wireguard-failed',
              error: e && e.message ? e.message : String(e),
              activeId: store.proxy.activeId, presets: store.proxy.presets,
            });
          }
          if (!win.isDestroyed()) win.close();
        });
      };
      setupSession.on('will-download', onDownload);
      win.once('closed', () => {
        setupSession.removeListener('will-download', onDownload);
        resolve({ ok: false, code: 'closed' });
      });
      win.loadURL('https://account.protonvpn.com/downloads');
    });
    protonSetupResolve = null;
    return result;
  });

  ipcMain.handle('get-proxy', () => ({
    activeId: store.proxy.activeId,
    presets: store.proxy.presets,
  }));

  ipcMain.handle('save-proxy-preset', async (_e, input) => {
    const v = validateProxyInput(input);
    if (!v.ok) return v;
    const preset = v.preset;
    if (!preset.id) {
      preset.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    }
    const idx = store.proxy.presets.findIndex((p) => p.id === preset.id);
    if (idx >= 0) store.proxy.presets[idx] = preset;
    else store.proxy.presets.push(preset);
    saveStore();
    // Editing the ACTIVE preset changes the live endpoint: re-apply and
    // reload so account pages actually switch to the new route. If the
    // new endpoint cannot start (e.g. broken WireGuard config), fall
    // back to direct instead of leaving sessions on a dead route.
    if (store.proxy.activeId === preset.id) {
      try {
        await applyProxyEverywhere();
      } catch (e) {
        store.proxy.activeId = null;
        saveStore();
        await applyProxyEverywhere();
        reloadAllViews();
        sendState();
        return {
          ok: false, code: 'wireguard-failed',
          error: e && e.message ? e.message : String(e),
          activeId: store.proxy.activeId, presets: store.proxy.presets,
        };
      }
      reloadAllViews();
    }
    sendState();
    return { ok: true, preset, activeId: store.proxy.activeId, presets: store.proxy.presets };
  });

  ipcMain.handle('delete-proxy-preset', async (_e, { id }) => {
    const wasActive = store.proxy.activeId === id;
    store.proxy.presets = store.proxy.presets.filter((p) => p.id !== id);
    if (wasActive) store.proxy.activeId = null;
    saveStore();
    if (wasActive) {
      await applyProxyEverywhere();
      reloadAllViews();
    }
    sendState();
    return { ok: true, activeId: store.proxy.activeId, presets: store.proxy.presets };
  });

  ipcMain.handle('set-active-proxy', async (_e, { id }) => {
    const nextId = store.proxy.presets.some((p) => p.id === id) ? id : null;
    if (nextId === store.proxy.activeId) {
      return { ok: true, activeId: store.proxy.activeId, presets: store.proxy.presets };
    }
    const previousId = store.proxy.activeId;
    store.proxy.activeId = nextId;
    try {
      await applyProxyEverywhere();
    } catch (e) {
      // Engine refused to start: revert to the previous route so the
      // UI never claims a tunnel that is not actually up.
      store.proxy.activeId = previousId;
      saveStore();
      await applyProxyEverywhere();
      sendState();
      return {
        ok: false, code: 'wireguard-failed',
        error: e && e.message ? e.message : String(e),
        activeId: store.proxy.activeId, presets: store.proxy.presets,
      };
    }
    saveStore();
    reloadAllViews();
    sendState();
    return { ok: true, activeId: store.proxy.activeId, presets: store.proxy.presets };
  });

  // Test a proxy endpoint WITHOUT activating it: throwaway session +
  // IP-echo request, so the user sees the real exit IP before switching
  // every account onto it. 15s timeout; error text is shown as-is.
  ipcMain.handle('test-proxy', async (_e, input) => {
    const v = validateProxyInput(input);
    if (!v.ok) return v;
    const preset = v.preset;
    const ses = session.fromPartition(
      'proxy-test-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
    );
    // Authenticated SOCKS5 goes through a temporary relay, same as the
    // live path (Chromium cannot do SOCKS5 auth itself). WireGuard
    // spawns a temporary engine instance, killed after the test.
    let relay = null;
    let engine = null;
    let rules = proxyRulesFor(preset);
    if (preset.type === 'wireguard') {
      const configPath = path.join(
        app.getPath('userData'),
        'wireproxy-test-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.conf',
      );
      try {
        engine = await startWireproxy(preset.config, configPath);
      } catch (e) {
        return { ok: false, code: 'wireguard-failed', error: e && e.message ? e.message : String(e) };
      }
      engine.configPath = configPath;
      rules = 'socks5://127.0.0.1:' + engine.port;
    } else if (preset.type === 'socks5' && preset.username) {
      relay = await createRelayServer(preset);
      rules = 'http://127.0.0.1:' + relay.port;
    }
    try {
      await ses.setProxy({ mode: 'fixed_servers', proxyRules: rules });
      const body = await new Promise((resolve, reject) => {
        const request = net.request({
          method: 'GET',
          url: 'https://api.ipify.org?format=json',
          session: ses,
          useSessionCookies: false,
        });
        const timer = setTimeout(() => {
          try { request.abort(); } catch { /* already done */ }
          reject(new Error('timeout'));
        }, 15000);
        request.on('login', (authInfo, callback) => {
          if (authInfo.isProxy) callback(preset.username || '', preset.password || '');
          else callback();
        });
        request.on('response', (response) => {
          let data = '';
          response.on('data', (chunk) => { data += chunk; });
          response.on('end', () => { clearTimeout(timer); resolve(data); });
          response.on('error', (err) => { clearTimeout(timer); reject(err); });
        });
        request.on('error', (err) => { clearTimeout(timer); reject(err); });
        request.end();
      });
      let ip = '';
      try { ip = JSON.parse(body).ip || ''; } catch { /* not JSON */ }
      return { ok: true, ip: ip || String(body).trim().slice(0, 64) };
    } catch (e) {
      return { ok: false, code: 'test-failed', error: e && e.message ? e.message : String(e) };
    } finally {
      if (relay) { try { relay.server.close(); } catch { /* already closed */ } }
      if (engine) {
        try { engine.proc.kill(); } catch { /* already gone */ }
        try { fs.unlinkSync(engine.configPath); } catch { /* already gone */ }
      }
    }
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
    if (active && isVisibleAccount(active)) getOrCreateView(active);
    else ensureActiveAccount();
  } else if (store.accounts.some((a) => isVisibleAccount(a))) {
    ensureActiveAccount();
  }
  layoutViews();
}

app.whenReady().then(async () => {
  store = loadStore();
  applyNativeTheme();
  registerIpc();
  // Proxy first, window second: account views created in createWindow()
  // must already exit through the active proxy preset. If the active
  // WireGuard engine cannot start, fall back to direct (and say so in
  // the state) rather than blocking the window or faking a tunnel.
  try {
    await applyProxyEverywhere();
  } catch (e) {
    console.error('Active proxy failed at boot, falling back to direct:', e);
    store.proxy.activeId = null;
    saveStore();
    await applyProxyEverywhere();
  }
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
