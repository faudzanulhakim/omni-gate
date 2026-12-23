'use strict';

const { app, BrowserWindow, WebContentsView, session, ipcMain, shell, Menu, dialog, nativeTheme, net, Tray, Notification, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const nodeNet = require('net'); // Node net for the proxy relay (Electron's is `net` above)
const http = require('http'); // Built-in Brain / MCP client + local API gateway
const https = require('https');
const { spawn } = require('child_process'); // runs the bundled wireproxy engine
const crypto = require('crypto');
const { SERVICES, serviceById, hostAllowed } = require('./services');
const {
  ensureSyncFields, buildSyncPayload, validateSyncPayload, mergeSyncPayload,
  newSyncId, nowIso, customServiceKey, isCustomServiceKey,
} = require('./sync');
const { t, isLocale, normalizeLocale } = require('./i18n');
const pubProxy = require('./pubproxy');
const updater = require('./updater');

// Total sidebar width (68px icon rail + 300px account list). The renderer
// owns column collapse and reports the current total via 'sidebar-width';
// layoutViews() places the account view right of it.
let sidebarWidth = 402;
let toolbarHeight = 128; // topbar + gaps + toolbar (renderer reports it)
// Measured native-view bounds inside the main panel (renderer reports
// the #main rect + header bottom). Null until first report; the
// sidebarWidth/toolbarHeight fallback below is only a boot estimate.
let viewBounds = null;
// Which right-area view is showing: the account webview, or one of the
// built-in pages (overview / notebook / settings). The native account
// view is hidden unless this is 'account'.
let mainView = 'account';
let lastUpdateCheck = null;
let updateDownloading = false;
function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-status', payload);
  }
}
async function autoCheckUpdate() {
  try {
    const res = await updater.checkForUpdate(app.getVersion());
    lastUpdateCheck = res;
    sendUpdateStatus(res);
    if (res.ok && res.updateAvailable) logApp('Update available: ' + res.latest);
  } catch { /* checkForUpdate already reports failures honestly */ }
}

// ---------- Settings (persisted in the store) ----------
const UI_SCALES = [70, 80, 90, 100, 110, 125, 150];
const SORT_MODES = ['manual', 'fav', 'name', 'recent'];
function defaultSettings() {
  return {
    uiScale: 100, downloadDir: '', trayMinimize: false,
    notifyDownload: true, notifySound: false,
    keepAliveMax: 8, idleReclaimMin: 0,
    sortMode: 'fav', listWidth: 300,
  };
}
function normalizeSettings(raw) {
  const d = defaultSettings();
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    uiScale: UI_SCALES.includes(r.uiScale) ? r.uiScale : d.uiScale,
    downloadDir: typeof r.downloadDir === 'string' ? r.downloadDir : '',
    trayMinimize: r.trayMinimize === true,
    notifyDownload: r.notifyDownload !== false,
    notifySound: r.notifySound === true,
    keepAliveMax: Number.isInteger(r.keepAliveMax)
      ? Math.min(24, Math.max(2, r.keepAliveMax)) : d.keepAliveMax,
    idleReclaimMin: Number.isInteger(r.idleReclaimMin)
      ? Math.min(1440, Math.max(0, r.idleReclaimMin)) : d.idleReclaimMin,
    sortMode: SORT_MODES.includes(r.sortMode) ? r.sortMode : d.sortMode,
    listWidth: Number.isInteger(r.listWidth)
      ? Math.min(420, Math.max(280, r.listWidth)) : d.listWidth,
  };
}

// ---------- Shell state (persisted in the store) ----------
// store.shell holds the newer shell-level features: appearance,
// Built-in Brain (OpenAI-compatible provider config), desktop-control
// preferences, MCP server list, local API gateway config, creative
// projects, and the split-view pairing. brain.apiKey and gateway.token
// are LOCAL ONLY secrets: they live in the store file and are never
// broadcast to the renderer (publicShell() masks them) nor synced.
const SHELL_ACCENTS = ['green', 'blue', 'purple', 'pink', 'orange', 'teal'];
const SHELL_DENSITIES = ['comfortable', 'compact'];
const HIDEABLE_TABS = ['proxies', 'notes', 'split', 'creative'];
const CREATIVE_NODE_KINDS = ['text', 'image', 'prompt'];

function defaultShell() {
  return {
    hiddenTabs: [],
    accent: 'green',
    density: 'comfortable',
    frosted: true,
    reduceMotion: false,
    performance: false,
    brain: { providerName: 'Built-in Brain', baseUrl: '', apiKey: '', model: '', vision: true },
    desktopControl: { enabled: false, mode: 'ask', blocklist: '' },
    mcpServers: [],
    gateway: { port: 19735, token: '' },
    creativeProjects: [],
    split: { leftId: null, rightId: null, ratio: 0.5 },
    paletteRecent: [],
    lastTab: 'accounts',
  };
}

function shellString(value, max) {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function normalizeMcpServer(raw) {
  if (!raw || typeof raw !== 'object') return null;
  // Keep the renderer's fields (name/url/enabled/transport/...) but only
  // plain JSON values, so nothing exotic can ride into the store/broadcast.
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (typeof value === 'string') out[key] = value.slice(0, 2000);
    else if (typeof value === 'boolean' || Number.isFinite(value)) out[key] = value;
    else if (Array.isArray(value)) {
      out[key] = value.filter((v) => typeof v === 'string').map((v) => v.slice(0, 500)).slice(0, 50);
    }
  }
  if (typeof out.id !== 'string' || !out.id) out.id = crypto.randomUUID();
  if (typeof out.name !== 'string') out.name = '';
  if (typeof out.url !== 'string') out.url = '';
  if (typeof out.enabled !== 'boolean') out.enabled = true;
  return out;
}

function normalizeCreativeProject(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const nodes = (Array.isArray(raw.nodes) ? raw.nodes : [])
    .filter((n) => n && typeof n === 'object' && CREATIVE_NODE_KINDS.includes(n.kind))
    .slice(0, 500)
    .map((n) => ({
      id: typeof n.id === 'string' && n.id ? n.id : crypto.randomUUID(),
      kind: n.kind,
      text: shellString(n.text, 20000),
      x: Number.isFinite(Number(n.x)) ? Number(n.x) : 0,
      y: Number.isFinite(Number(n.y)) ? Number(n.y) : 0,
      output: shellString(n.output, 20000),
      // Prompt source: 'brain' (Built-in Brain API) or 'muse' (a
      // registered Muse account view). Old projects have neither and
      // keep the historical Brain behavior.
      source: n.source === 'muse' ? 'muse' : 'brain',
      accountId: typeof n.accountId === 'string' && n.accountId ? n.accountId : null,
      // Multi-agent layer: a prompt block can be an agent with a role
      // and result criteria, or the synthesis block that merges every
      // agent result into the final output. Old blocks keep ''.
      agentKind: n.agentKind === 'agent' || n.agentKind === 'synthesis'
        ? n.agentKind : '',
      role: shellString(n.role, 80),
      criteria: shellString(n.criteria, 500),
      // Persisted run outcome so a failed agent still shows its retry
      // button after a restart; a stale 'running' becomes 'waiting'.
      runState: ['done', 'failed', 'cancelled'].includes(n.runState)
        ? n.runState : (n.runState === 'running' || n.runState === 'waiting'
          ? 'waiting' : ''),
      runError: shellString(n.runError, 500),
    }));
  const nodeIds = new Set(nodes.map((n) => n.id));
  const seenEdges = new Set();
  const edges = (Array.isArray(raw.edges) ? raw.edges : [])
    .filter((e) => e && typeof e === 'object'
      && nodeIds.has(e.from) && nodeIds.has(e.to) && e.from !== e.to)
    .filter((e) => {
      const key = e.from + '>' + e.to;
      if (seenEdges.has(key)) return false;
      seenEdges.add(key);
      return true;
    })
    .slice(0, 1000)
    .map((e) => ({
      id: typeof e.id === 'string' && e.id ? e.id : crypto.randomUUID(),
      from: e.from,
      to: e.to,
    }));
  const orch = raw.orchestrator && typeof raw.orchestrator === 'object'
    ? raw.orchestrator : {};
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    name: shellString(raw.name, 120).trim() || 'Untitled',
    topic: shellString(raw.topic, 500),
    // Multi-agent project fields. Old projects have none of these and
    // keep working as manual block canvases.
    goal: shellString(raw.goal, 2000),
    orchestrator: {
      source: orch.source === 'brain' ? 'brain' : 'muse',
      accountId: typeof orch.accountId === 'string' && orch.accountId
        ? orch.accountId : null,
    },
    // 'structured' when the orchestrator reply parsed as a plan,
    // 'fallback' when the built-in role template was used instead.
    planSource: raw.planSource === 'structured' || raw.planSource === 'fallback'
      ? raw.planSource : '',
    finalOutput: shellString(raw.finalOutput, 20000),
    nodes,
    edges,
    // Marks the built-in Creative Studio example so re-clicking the
    // template refreshes that project instead of piling up copies.
    template: raw.template === true,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : nowIso(),
  };
}

function normalizeShell(raw) {
  const d = defaultShell();
  const r = raw && typeof raw === 'object' ? raw : {};
  const brain = r.brain && typeof r.brain === 'object' ? r.brain : {};
  const desktop = r.desktopControl && typeof r.desktopControl === 'object' ? r.desktopControl : {};
  const gateway = r.gateway && typeof r.gateway === 'object' ? r.gateway : {};
  const split = r.split && typeof r.split === 'object' ? r.split : {};
  const ratio = Number(split.ratio);
  const port = Number(gateway.port);
  return {
    hiddenTabs: [...new Set((Array.isArray(r.hiddenTabs) ? r.hiddenTabs : [])
      .filter((tab) => HIDEABLE_TABS.includes(tab)))],
    accent: SHELL_ACCENTS.includes(r.accent) ? r.accent : d.accent,
    density: SHELL_DENSITIES.includes(r.density) ? r.density : d.density,
    frosted: r.frosted !== false,
    reduceMotion: r.reduceMotion === true,
    performance: r.performance === true,
    brain: {
      providerName: shellString(brain.providerName, 80).trim() || d.brain.providerName,
      baseUrl: shellString(brain.baseUrl, 500).trim().replace(/\/+$/, ''),
      apiKey: shellString(brain.apiKey, 500),
      model: shellString(brain.model, 200).trim(),
      vision: brain.vision !== false,
    },
    desktopControl: {
      enabled: desktop.enabled === true,
      mode: shellString(desktop.mode, 32).trim() || d.desktopControl.mode,
      blocklist: shellString(desktop.blocklist, 5000),
    },
    mcpServers: (Array.isArray(r.mcpServers) ? r.mcpServers : [])
      .map(normalizeMcpServer).filter(Boolean).slice(0, 100),
    gateway: {
      port: Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : d.gateway.port,
      token: shellString(gateway.token, 500),
    },
    creativeProjects: (Array.isArray(r.creativeProjects) ? r.creativeProjects : [])
      .map(normalizeCreativeProject).filter(Boolean).slice(0, 200),
    split: {
      leftId: typeof split.leftId === 'string' && split.leftId ? split.leftId : null,
      rightId: typeof split.rightId === 'string' && split.rightId ? split.rightId : null,
      ratio: Number.isFinite(ratio) ? Math.min(0.8, Math.max(0.2, ratio)) : d.split.ratio,
    },
    paletteRecent: [...new Set((Array.isArray(r.paletteRecent) ? r.paletteRecent : [])
      .filter((x) => typeof x === 'string' && x
        && (!x.startsWith('tab:')
          || ['tab:accounts', 'tab:proxies', 'tab:notes', 'tab:split', 'tab:creative'].includes(x)))
      .map((x) => x.slice(0, 120)))].slice(0, 12),
    // Legacy lastTab values (incl. the removed account-list tab id)
    // fall back to the account list, the default view.
    lastTab: ['accounts', 'proxies', 'notes', 'split', 'creative'].includes(r.lastTab)
      ? r.lastTab : d.lastTab,
  };
}

// Proxy pools: [{ id, name, tz, nodePresetId, accountIds }]. An account in
// a pool whose nodePresetId is a valid preset exits through that preset,
// ahead of its own proxyChoice and the global active preset. When the
// valid id sets are given (store load), dangling references are dropped
// and an account kept in at most one pool (first pool wins).
function normalizeProxyPools(raw, validPresetIds, validAccountIds) {
  const pools = [];
  const seenPoolIds = new Set();
  const claimedAccounts = new Set();
  for (const entry of (Array.isArray(raw) ? raw : [])) {
    if (!entry || typeof entry !== 'object') continue;
    const id = typeof entry.id === 'string' && entry.id ? entry.id : crypto.randomUUID();
    if (seenPoolIds.has(id)) continue;
    seenPoolIds.add(id);
    const nodePresetId = typeof entry.nodePresetId === 'string' && entry.nodePresetId
      && (!validPresetIds || validPresetIds.has(entry.nodePresetId))
      ? entry.nodePresetId : null;
    const accountIds = [];
    for (const accountId of (Array.isArray(entry.accountIds) ? entry.accountIds : [])) {
      if (typeof accountId !== 'string' || !accountId) continue;
      if (validAccountIds && !validAccountIds.has(accountId)) continue;
      if (claimedAccounts.has(accountId)) continue;
      claimedAccounts.add(accountId);
      accountIds.push(accountId);
    }
    const nodePresetIds = [...new Set([
      ...(Array.isArray(entry.nodePresetIds) ? entry.nodePresetIds : []),
      ...(nodePresetId ? [nodePresetId] : []),
    ].filter((pid) => typeof pid === 'string' && pid
      && (!validPresetIds || validPresetIds.has(pid))))].slice(0, 50);
    pools.push({
      id,
      name: shellString(entry.name, 60).trim() || 'Pool',
      tz: shellString(entry.tz, 64).trim(),
      nodePresetId: nodePresetId && nodePresetIds.includes(nodePresetId)
        ? nodePresetId : (nodePresetIds[0] || null),
      nodePresetIds,
      autoFastest: entry.autoFastest === true,
      accountIds,
    });
    if (pools.length >= 100) break;
  }
  return pools;
}

function ensureShell() {
  if (!store.shell || typeof store.shell !== 'object') store.shell = defaultShell();
  if (!Array.isArray(store.proxyPools)) store.proxyPools = [];
  return store.shell;
}

// Ring buffer of recent app events for the settings/log view. Never log
// secrets (api keys, gateway tokens, proxy credentials) here.
const appLog = [];
function logApp(message) {
  appLog.push(new Date().toISOString() + ' ' + String(message).slice(0, 300));
  if (appLog.length > 50) appLog.splice(0, appLog.length - 50);
}

function maskSecret(secret) {
  return secret ? '••••' + String(secret).slice(-4) : '';
}

// Local API gateway runtime state (the server itself is created on demand
// via 'gateway-set'; it does not auto-start at boot).
let gatewayServer = null;
let gatewayRunningPort = null;
function gatewayRunning() {
  return !!(gatewayServer && gatewayServer.listening);
}

// Renderer-safe copy of store.shell: brain.apiKey and gateway.token are
// replaced by hasKey/hasToken + a masked tail, never broadcast in full.
function publicShell() {
  const shellState = ensureShell();
  const brain = shellState.brain || {};
  const gateway = shellState.gateway || {};
  return {
    hiddenTabs: [...(shellState.hiddenTabs || [])],
    accent: shellState.accent,
    density: shellState.density,
    frosted: shellState.frosted,
    reduceMotion: shellState.reduceMotion,
    performance: shellState.performance,
    brain: {
      providerName: brain.providerName || 'Built-in Brain',
      baseUrl: brain.baseUrl || '',
      model: brain.model || '',
      vision: brain.vision !== false,
      hasKey: !!brain.apiKey,
      keyMasked: maskSecret(brain.apiKey),
    },
    desktopControl: { ...(shellState.desktopControl || {}) },
    mcpServers: (shellState.mcpServers || []).map((s) => ({ ...s })),
    gateway: {
      port: gateway.port,
      running: gatewayRunning(),
      hasToken: !!gateway.token,
      tokenMasked: maskSecret(gateway.token),
    },
    creativeProjects: (shellState.creativeProjects || []).map((p) => ({
      ...p,
      nodes: (p.nodes || []).map((n) => ({ ...n })),
      edges: (p.edges || []).map((e) => ({ ...e })),
    })),
    split: { ...(shellState.split || { leftId: null, rightId: null, ratio: 0.5 }) },
    paletteRecent: [...(shellState.paletteRecent || [])],
    lastTab: shellState.lastTab || 'accounts',
  };
}

// ---------- Simple storage (JSON in userData) ----------
function normalizeWindowState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const width = Math.round(Number(raw.width));
  const height = Math.round(Number(raw.height));
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  const out = {
    width: Math.min(7680, Math.max(900, width)),
    height: Math.min(4320, Math.max(560, height)),
    maximized: raw.maximized === true,
  };
  const x = Math.round(Number(raw.x));
  const y = Math.round(Number(raw.y));
  if (Number.isFinite(x) && Number.isFinite(y) && x > -4000 && x < 8000 && y > -2000 && y < 4000) {
    out.x = x; out.y = y;
  }
  return out;
}
function storePath() {
  return path.join(app.getPath('userData'), 'multi-ai-akun.json');
}

// Account avatars: MANUAL only, LOCAL-ONLY (small data URL per account
// id). The default tile is the Muse mascot; the user may replace it per
// account via "Ganti avatar" and remove it again. There is NO automatic
// capture from muse.ai anymore (removed at the owner's decision after
// repeated mis-crops). Never synced, never in backups — buildSyncPayload
// and the backup payload list their fields explicitly and avatars is
// not one of them. Pruned to live accounts on load.
// AVATAR_CACHE_VERSION 4 = manual entries only; older entries (v3 and
// below, auto-captured) are dropped on load, purging the capture cache.
const AVATAR_CACHE_VERSION = 4;
function normalizeAvatars(raw, accounts) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  const live = new Set((accounts || []).filter((a) => a && !a.deletedAt).map((a) => a.id));
  for (const [id, entry] of Object.entries(raw)) {
    if (!live.has(id) || !entry || typeof entry !== 'object') continue;
    if (entry.v !== AVATAR_CACHE_VERSION || entry.manual !== true) continue; // captured/legacy cache purged
    const dataUrl = typeof entry.dataUrl === 'string' ? entry.dataUrl : '';
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) continue;
    if (dataUrl.length > 200000) continue;
    out[id] = {
      dataUrl,
      v: AVATAR_CACHE_VERSION,
      manual: true,
      updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : '',
    };
  }
  return out;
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
      data.windowState = normalizeWindowState(data.windowState);
      data.settings = normalizeSettings(data.settings);
      delete data.quota; // legacy quota cache from older builds
      const avatarCountBefore = data.avatars && typeof data.avatars === 'object'
        ? Object.keys(data.avatars).length : 0;
      data.avatars = normalizeAvatars(data.avatars, data.accounts);
      const avatarsPurged = Object.keys(data.avatars).length !== avatarCountBefore;
      if (!Array.isArray(data.notebook)) data.notebook = [];
      // Shell + proxy-pool migration: old stores get the defaults, and
      // pool references to deleted presets/accounts are dropped.
      const needsShellMigration = !data.shell || typeof data.shell !== 'object'
        || !Array.isArray(data.proxyPools);
      const shellBefore = JSON.stringify(data.shell || null);
      data.shell = normalizeShell(data.shell);
      const shellCleaned = JSON.stringify(data.shell) !== shellBefore;
      const seededBuiltins = seedBuiltinPublicProxies(data);
      data.proxyPools = normalizeProxyPools(
        data.proxyPools,
        new Set(data.proxy.presets.map((p) => p.id)),
        new Set(data.accounts.filter((a) => !a.deletedAt).map((a) => a.id)),
      );
      if (ensureSyncFields(data) || needsShellMigration || seededBuiltins || shellCleaned || avatarsPurged) writeStoreFile(data);
      return data;
    }
  } catch { /* file missing / corrupt -> start fresh */ }
  const fresh = { accounts: [], customServices: [], activeAccountId: null, theme: 'dark', zoomByAccount: {}, locale: 'id', proxy: { activeId: null, presets: [] }, settings: defaultSettings(), notebook: [], shell: defaultShell(), proxyPools: [], windowState: null, publicProxy: normalizePublicProxy(null), avatars: {} };
  seedBuiltinPublicProxies(fresh);
  return fresh;
}
let store = { accounts: [], customServices: [], activeAccountId: null, theme: 'dark', zoomByAccount: {}, locale: 'id', proxy: { activeId: null, presets: [] }, settings: defaultSettings(), notebook: [], shell: defaultShell(), proxyPools: [], windowState: null, publicProxy: normalizePublicProxy(null), avatars: {} };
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
// Live per-account view status from real webContents events
// (did-start-loading / did-finish-load / did-fail-load / title).
const accountRuntime = new Map(); // accountId -> {status,title,url,updatedAt}
function setAccountRuntime(accountId, patch) {
  const prev = accountRuntime.get(accountId) || { status: 'idle', title: '', url: '' };
  const next = { ...prev, ...patch, updatedAt: new Date().toISOString() };
  accountRuntime.set(accountId, next);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('account-status', { accountId, ...next });
  }
  return next;
}

// ---------- Manual account avatars ----------
// Default tile = Muse mascot (renderer). The user can set a manual
// avatar per account (file picker in the renderer center-crops to a
// square, max 256px, sends a PNG data URL here). Main validates the
// payload before storing it locally in store.avatars. No automatic
// capture from any web page happens anywhere in the app.
const MANUAL_AVATAR_MAX_DATAURL = 400000; // ~300 KB binary, plenty for 256px
function validateManualAvatarDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string' || dataUrl.length > MANUAL_AVATAR_MAX_DATAURL) return null;
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  try {
    const image = nativeImage.createFromBuffer(Buffer.from(match[2], 'base64'));
    if (!image || image.isEmpty()) return null;
    const { width, height } = image.getSize();
    if (width < 16 || height < 16 || width > 256 || height > 256) return null;
    // Stored exactly as sent (renderer already center-cropped square).
    return dataUrl;
  } catch {
    return null;
  }
}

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
  // Prefer the measured main-panel bounds; clamp inside the window so a
  // stale report during resize can never spill past the panel edges.
  const area = viewBounds
    ? {
        x: Math.min(Math.max(0, viewBounds.x), width),
        y: Math.min(Math.max(0, viewBounds.y), height),
        width: Math.max(0, Math.min(viewBounds.width, width - viewBounds.x)),
        height: Math.max(0, Math.min(viewBounds.height, height - viewBounds.y)),
      }
    : {
        x: sidebarWidth, y: toolbarHeight,
        width: Math.max(0, width - sidebarWidth - 10),
        height: Math.max(0, height - toolbarHeight - 10),
      };
  const areaWidth = area.width;
  const areaHeight = area.height;
  // Split view: the two paired accounts sit side by side in the right
  // area, widths divided by shell.split.ratio (left gets `ratio`).
  const split = ensureShell().split || {};
  const ratio = Number.isFinite(Number(split.ratio))
    ? Math.min(0.8, Math.max(0.2, Number(split.ratio))) : 0.5;
  const leftWidth = Math.round(areaWidth * ratio);
  for (const [accountId, view] of views) {
    if (modalOpen) {
      view.setVisible(false);
    } else if (mainView === 'account' && accountId === store.activeAccountId) {
      view.setBounds({ x: area.x, y: area.y, width: areaWidth, height: areaHeight });
      view.setVisible(true);
    } else if (mainView === 'split' && split.leftId && accountId === split.leftId
        && split.leftId === split.rightId) {
      // Same account on both sides: one view, full area.
      view.setBounds({ x: area.x, y: area.y, width: areaWidth, height: areaHeight });
      view.setVisible(true);
    } else if (mainView === 'split' && split.leftId && accountId === split.leftId) {
      view.setBounds({ x: area.x, y: area.y, width: leftWidth, height: areaHeight });
      view.setVisible(true);
    } else if (mainView === 'split' && split.rightId && accountId === split.rightId) {
      view.setBounds({
        x: area.x + leftWidth, y: area.y,
        width: Math.max(0, areaWidth - leftWidth), height: areaHeight,
      });
      view.setVisible(true);
    } else {
      // Any other mainView (overview/notebook/notes/settings/proxies/
      // creative) is DOM content: every account view stays hidden.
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
    accounts: store.accounts.filter((a) => !a.deletedAt && knownIds.has(a.serviceId))
      .map((a) => ({
        ...a,
        avatar: (store.avatars && store.avatars[a.id] && store.avatars[a.id].dataUrl) || null,
        runtime: { ...(accountRuntime.get(a.id) || { status: 'idle', title: '', url: '' }) },
      })),
    activeAccountId: store.activeAccountId,
    theme: store.theme,
    locale: normalizeLocale(store.locale),
    // Only the active preset's id/name go in the broadcast state (footer
    // button indicator). Host/credentials are fetched via 'get-proxy'
    // when the settings modal opens — never broadcast, never synced.
    proxy: {
      activeId: activeProxy ? activeProxy.id : null,
      activeName: activeProxy ? activeProxy.name : null,
      // Names/types only (for per-account proxy choice + sub-lines);
      // hosts/credentials/configs stay behind 'get-proxy'.
      presets: store.proxy.presets.map((p) => ({
        id: p.id, name: p.name, type: p.type,
        // Public/built-in endpoints are not secrets; their host:port
        // is shown in the Proxy tab. Private presets stay name-only.
        builtin: !!p.builtin, public: !!p.public, country: p.country || '',
        host: p.public ? p.host : '', port: p.public ? p.port : 0,
        lastLatencyMs: p.lastLatencyMs ?? null, lastExitIp: p.lastExitIp || '',
        lastTestedAt: p.lastTestedAt || '', lastTestOk: p.lastTestOk ?? null,
      })),
    },
    settings: store.settings,
    mainView,
    // Shell state with brain/gateway secrets masked (see publicShell),
    // proxy pools as stored, and the last app-log lines.
    shell: publicShell(),
    proxyPools: (store.proxyPools || []).map((p) => ({
      ...p, accountIds: [...p.accountIds], nodePresetIds: [...(p.nodePresetIds || [])],
    })),
    appLog: appLog.slice(-50),
    version: app.getVersion(),
    notebook: (store.notebook || []).filter((n) => !n.deletedAt),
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
// Sort within a group by the persisted sort mode. 'manual'/'fav' keep
// the stored array order (drag-reorder rewrites it); the favorites band
// always comes first, which is what 'fav' means. Renderer mirrors this.
function sortAccounts(list) {
  const mode = store.settings ? store.settings.sortMode : 'fav';
  const arr = [...list];
  if (mode === 'name') {
    arr.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  } else if (mode === 'recent') {
    arr.sort((a, b) => String(b.lastOpenedAt || '').localeCompare(String(a.lastOpenedAt || '')));
  }
  return arr;
}

function visibleAccountOrder() {
  const accounts = store.accounts.filter((a) => isVisibleAccount(a));
  const services = publicState().services;
  const favorites = sortAccounts(accounts.filter((a) => a.favorite));
  const rest = [];
  for (const service of services) {
    rest.push(...sortAccounts(accounts.filter((a) => a.serviceId === service.id && !a.favorite)));
  }
  return [...favorites, ...rest];
}

function attachShortcutHandler(webContents) {
  webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    // Do not switch accounts while a modal is open (the view is hidden).
    if (modalOpen) return;
    if (input.key === 'Escape' && modalOpen) {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('shell-shortcut', { action: 'escape' });
      }
      return;
    }
    if (!(input.control || input.meta)) {
      if (input.key === '?' && !modalOpen && mainWindow && !mainWindow.isDestroyed()
          && webContents === mainWindow.webContents) {
        mainWindow.webContents.send('shell-shortcut', { action: 'help' });
      }
      return;
    }
    const shellAction = (() => {
      const key = String(input.key || '').toLowerCase();
      if (key === 'tab') return input.shift ? 'prev-tab' : 'next-tab';
      if (key === 'p' && input.shift) return 'palette';
      if (key === ',') return 'settings';
      if (key === 'n' && !input.shift) return 'new-account';
      if (key === 's' && input.shift) return 'split';
      if (key === '/') return 'help';
      if (key === 'k') return 'palette';
      return null;
    })();
    if (shellAction) {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('shell-shortcut', { action: shellAction });
      }
      event.preventDefault();
      return;
    }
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

// Download handling is registered ONCE per session partition (views can
// be reclaimed and recreated; the session outlives them, and stacking a
// handler per recreation would download every file multiple times).
const downloadWiredPartitions = new Set();
function installDownloadHandler(ses, partition) {
  if (downloadWiredPartitions.has(partition)) return;
  downloadWiredPartitions.add(partition);
  ses.on('will-download', (event, item, webContents) => {
    const configured = store.settings && store.settings.downloadDir;
    const downloads = configured && fs.existsSync(configured)
      ? configured : app.getPath('downloads');
    let target = path.join(downloads, item.getFilename());
    let i = 1;
    while (fs.existsSync(target)) {
      const ext = path.extname(item.getFilename());
      const base = path.basename(item.getFilename(), ext);
      target = path.join(downloads, `${base} (${i})${ext}`);
      i += 1;
    }
    item.setSavePath(target);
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
      if (state === 'completed' && store.settings && store.settings.notifyDownload
          && Notification.isSupported()) {
        new Notification({
          title: t(store.locale, 'dl.notifyTitle'),
          body: t(store.locale, 'dl.notifyBody', { file: filename }),
        }).show();
      }
      if (state === 'completed' && store.settings && store.settings.notifySound) {
        shell.beep();
      }
    });
    const win = webContents ? BrowserWindow.fromWebContents(webContents) : null;
    if (win && popupWindows.has(win)) win.close();
  });
}

// Last URL per account (in-memory) so a reclaimed view reopens where it
// was instead of dumping the user back at the service home.
const lastUrlByAccount = new Map();
const viewLastUsed = new Map(); // accountId -> epoch ms of last switch

function getOrCreateView(account) {
  let view = views.get(account.id);
  if (view) return view;
  const service = serviceForAccount(account);
  const ses = session.fromPartition(partitionFor(account));
  installDownloadHandler(ses, partitionFor(account));

  view = new WebContentsView({
    webPreferences: { session: ses, contextIsolation: true, sandbox: true },
  });
  wireWebContents(view.webContents, account);
  views.set(account.id, view);
  viewLastUsed.set(account.id, Date.now());
  view.webContents.setZoomFactor(zoomFor(account.id));
  view.webContents.on('did-navigate', (_e, url) => {
    if (url && hostAllowed(service, url)) lastUrlByAccount.set(account.id, url);
    setAccountRuntime(account.id, { url: url || '' });
  });
  view.webContents.on('did-start-loading', () => {
    setAccountRuntime(account.id, { status: 'loading' });
  });
  view.webContents.on('did-finish-load', () => {
    setAccountRuntime(account.id, {
      status: 'ready', title: view.webContents.getTitle() || '',
      url: view.webContents.getURL() || '',
    });
  });
  view.webContents.on('did-fail-load', (_e, errorCode, _desc, _url, isMainFrame) => {
    if (isMainFrame && errorCode !== -3) { // -3 = aborted (superseded nav)
      setAccountRuntime(account.id, { status: 'failed' });
    }
  });
  view.webContents.on('page-title-updated', (_e, title) => {
    setAccountRuntime(account.id, { title: title || '' });
  });
  view.webContents.on('did-navigate-in-page', (_e, url, isMainFrame) => {
    if (!isMainFrame) return;
    if (url && hostAllowed(service, url)) lastUrlByAccount.set(account.id, url);
  });
  mainWindow.contentView.addChildView(view);
  // Apply this account's effective proxy to its session BEFORE the first
  // load, so a brand-new account never leaks one direct request.
  const startUrl = lastUrlByAccount.get(account.id) || service.home;
  applyProxyToAccount(account).then(() => {
    if (!view.webContents.isDestroyed()) view.webContents.loadURL(startUrl);
  });
  enforceKeepAlive();
  return view;
}

// Close a background view (session/cookies persist in the partition).
function closeAccountView(accountId) {
  const view = views.get(accountId);
  if (!view) return;
  try { mainWindow.contentView.removeChildView(view); } catch { /* ignore */ }
  try { view.webContents.close(); } catch { /* ignore */ }
  views.delete(accountId);
  viewLastUsed.delete(accountId);
  const rt = accountRuntime.get(accountId);
  if (rt) setAccountRuntime(accountId, { status: 'idle' });
}

// Accounts currently shown in split view are never reclaimed either.
function isSplitViewAccount(accountId) {
  if (mainView !== 'split') return false;
  const split = ensureShell().split || {};
  return accountId === split.leftId || accountId === split.rightId;
}

// Keep-alive cap + idle reclaim (Settings → Accounts). The active view
// is never closed; reopening a reclaimed account recreates its view.
function enforceKeepAlive() {
  const max = store.settings ? store.settings.keepAliveMax : 8;
  while (views.size > max) {
    let oldestId = null;
    let oldestTs = Infinity;
    for (const id of views.keys()) {
      if (id === store.activeAccountId || isSplitViewAccount(id)
        || creativeMuseByAccount.has(id)) continue;
      const ts = viewLastUsed.get(id) || 0;
      if (ts < oldestTs) { oldestTs = ts; oldestId = id; }
    }
    if (!oldestId) break;
    closeAccountView(oldestId);
  }
}
setInterval(() => {
  const idleMin = store.settings ? store.settings.idleReclaimMin : 0;
  if (!idleMin) return;
  const cutoff = Date.now() - idleMin * 60000;
  for (const id of [...views.keys()]) {
    if (id === store.activeAccountId || isSplitViewAccount(id)
      || creativeMuseByAccount.has(id)) continue;
    if ((viewLastUsed.get(id) || 0) < cutoff) closeAccountView(id);
  }
}, 60000);

function switchAccount(accountId) {
  const account = store.accounts.find((a) => a.id === accountId);
  // Hidden accounts (unknown service) can never become active — the
  // renderer never shows them, so this only guards stale IPC / shortcuts.
  if (!account || !isVisibleAccount(account)) return;
  store.activeAccountId = accountId;
  account.lastOpenedAt = nowIso();
  mainView = 'account';
  if (ensureShell().lastTab !== 'accounts') store.shell.lastTab = 'accounts';
  saveStore();
  getOrCreateView(account);
  viewLastUsed.set(accountId, Date.now());
  enforceKeepAlive();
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
  closeAccountView(account.id);
  if (store.avatars && store.avatars[account.id]) delete store.avatars[account.id];
  lastUrlByAccount.delete(account.id);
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

function presetStats(p) {
  const lat = Number(p.lastLatencyMs);
  return {
    lastLatencyMs: Number.isFinite(lat) && lat >= 0 ? Math.round(lat) : null,
    lastExitIp: typeof p.lastExitIp === 'string' ? p.lastExitIp.slice(0, 64) : '',
    lastTestedAt: typeof p.lastTestedAt === 'string' ? p.lastTestedAt.slice(0, 40) : '',
    lastTestOk: typeof p.lastTestOk === 'boolean' ? p.lastTestOk : null,
  };
}
// Public-proxy markers on a preset: `builtin` = shipped default the
// user can hide by deleting, `public` = free third-party endpoint,
// `country` = label shown in the UI. Never set from renderer input
// alone for arbitrary presets — only seeding / finder-save set them.
function presetPublicFlags(p) {
  return {
    builtin: !!(p && p.builtin),
    public: !!(p && p.public),
    country: p && typeof p.country === 'string'
      ? p.country.trim().toUpperCase().slice(0, 8) : '',
  };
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
      ...presetStats(p),
      ...presetPublicFlags(p),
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
    ...presetStats(p),
    ...presetPublicFlags(p),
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

// Built-in public proxies are seeded as ordinary presets (selectable,
// testable, usable as pool nodes) but never auto-activated. Deleting
// one records its id in hiddenBuiltinIds so it is not re-seeded.
function normalizePublicProxy(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    hiddenBuiltinIds: [...new Set((Array.isArray(r.hiddenBuiltinIds)
      ? r.hiddenBuiltinIds : []).filter((id) => typeof id === 'string' && id))].slice(0, 50),
  };
}
function seedBuiltinPublicProxies(data) {
  if (!data.proxy || !Array.isArray(data.proxy.presets)) data.proxy = normalizeProxy(data.proxy);
  data.publicProxy = normalizePublicProxy(data.publicProxy);
  const hidden = new Set(data.publicProxy.hiddenBuiltinIds);
  let changed = false;
  for (const entry of pubProxy.BUILTIN_PUBLIC_PROXIES) {
    if (hidden.has(entry.id)) continue;
    if (data.proxy.presets.some((p) => p.id === entry.id)) continue;
    // Same endpoint already saved by hand: do not duplicate it.
    if (data.proxy.presets.some((p) => p.type === 'socks5'
      && p.host === entry.host && p.port === entry.port)) continue;
    data.proxy.presets.push(normalizeProxyPreset(pubProxy.builtinPreset(entry)));
    changed = true;
  }
  return changed;
}
function ensurePublicProxy() {
  if (!store.publicProxy || typeof store.publicProxy !== 'object') {
    store.publicProxy = normalizePublicProxy(null);
  }
  return store.publicProxy;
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
// Relays/engines are SHARED per preset: the global preset and any
// per-account choices pointing at the same preset use one instance.
const relayByKey = new Map(); // key -> { server, port, key }
const engineByKey = new Map(); // key -> { proc, port, key, configPath }
const presetRules = new Map(); // presetId -> proxyRules string (live)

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


// ---------- WireGuard engine (bundled wireproxy) ----------
// wireproxy (github.com/pufferffish/wireproxy, ISC license — notice in
// bin/WIREPROXY-LICENSE.txt) is a userspace WireGuard client that
// exposes a local SOCKS5 proxy: no TUN adapter, no admin rights, and
// only this app's sessions use it. For a WireGuard preset the app
// writes the preset config plus a [Socks5] section to a private file
// in userData, spawns the engine, and points sessions at its SOCKS5.
// The engine is a child process: killed on preset switch/delete/quit.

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

function presetKey(preset) {
  if (preset.type === 'wireguard') {
    return 'wg|' + preset.id + '|' + crypto.createHash('sha256').update(preset.config).digest('hex');
  }
  return ['px', preset.id, preset.type, preset.host, preset.port,
    preset.username || '', preset.password || ''].join('|');
}

// The preset an account actually exits through. Priority: the proxy
// pool the account belongs to (when the pool's node preset is valid),
// then its own choice ('direct' / a preset id), then the global active
// preset. A pool pointing at a deleted preset falls through.
function effectivePresetForAccount(account) {
  if (account && Array.isArray(store.proxyPools)) {
    for (const pool of store.proxyPools) {
      if (pool.nodePresetId && pool.accountIds.includes(account.id)) {
        const preset = store.proxy.presets.find((p) => p.id === pool.nodePresetId);
        if (preset) return preset;
      }
    }
  }
  const choice = account && account.proxyChoice;
  if (choice === 'direct') return null;
  if (choice && choice !== 'global') {
    const preset = store.proxy.presets.find((p) => p.id === choice);
    if (preset) return preset;
  }
  return activeProxyPreset();
}

// proxyRules for one preset, starting its shared relay/engine if needed.
// Returns null for direct. Throws when a WireGuard engine fails to start.
async function rulesForPreset(preset) {
  if (!preset) return null;
  const key = presetKey(preset);
  if (preset.type === 'wireguard') {
    let engine = engineByKey.get(key);
    if (!engine || engine.proc.exitCode !== null) {
      if (engine) {
        try { fs.unlinkSync(engine.configPath); } catch { /* gone */ }
        engineByKey.delete(key);
      }
      const configPath = path.join(
        app.getPath('userData'),
        'wireproxy-' + crypto.createHash('sha256').update(key).digest('hex').slice(0, 16) + '.conf',
      );
      const started = await startWireproxy(preset.config, configPath);
      engine = { proc: started.proc, port: started.port, key, configPath };
      engineByKey.set(key, engine);
    }
    return 'socks5://127.0.0.1:' + engine.port;
  }
  if (preset.type === 'socks5' && preset.username) {
    let relay = relayByKey.get(key);
    if (!relay) {
      const created = await createRelayServer(preset);
      relay = { server: created.server, port: created.port, key };
      relayByKey.set(key, relay);
    }
    return 'http://127.0.0.1:' + relay.port;
  }
  return proxyRulesFor(preset);
}

function stopUnusedProxyEngines(neededKeys) {
  for (const [key, engine] of [...engineByKey]) {
    if (neededKeys.has(key)) continue;
    try { engine.proc.kill(); } catch { /* already gone */ }
    try { fs.unlinkSync(engine.configPath); } catch { /* already gone */ }
    engineByKey.delete(key);
  }
  for (const [key, relay] of [...relayByKey]) {
    if (neededKeys.has(key)) continue;
    try { relay.server.close(); } catch { /* already closed */ }
    relayByKey.delete(key);
  }
}

function stopAllProxyEngines() {
  stopUnusedProxyEngines(new Set());
}

async function setSessionProxy(ses, rules) {
  try {
    // '<-loopback>' removes Chromium's implicit loopback bypass, so
    // EVERY request on this session (account view) follows the same
    // route; without it loopback destinations silently go direct.
    if (rules) {
      await ses.setProxy({
        mode: 'fixed_servers', proxyRules: rules,
        proxyBypassRules: '<-loopback>',
      });
    } else await ses.setProxy({ mode: 'direct' });
  } catch (e) {
    console.error('Failed to set proxy:', e);
  }
}

// Apply the effective preset of one account to its session (used before
// a new view's first load). Uses the live rules cache when available.
async function applyProxyToAccount(account) {
  const preset = effectivePresetForAccount(account);
  const ses = session.fromPartition(partitionFor(account));
  if (!preset) { await setSessionProxy(ses, null); return; }
  let rules = presetRules.get(preset.id);
  if (!rules) {
    try {
      rules = await rulesForPreset(preset);
      presetRules.set(preset.id, rules);
    } catch (e) {
      console.error('Per-account proxy failed, falling back to direct:', e);
      rules = null;
    }
  }
  await setSessionProxy(ses, rules);
}

// Recompute every session's route: default session + global-following
// accounts use the global preset; accounts with their own choice use
// theirs. Engines/relays are shared per preset and unused ones stop.
// Returns { globalError } — non-null when the GLOBAL preset failed to
// start (callers revert the activation); a per-account preset failing
// only drops that account to direct, never fakes a tunnel.
async function applyProxyEverywhere() {
  const globalPreset = activeProxyPreset();
  const needed = new Map(); // presetId -> preset
  if (globalPreset) needed.set(globalPreset.id, globalPreset);
  for (const account of store.accounts) {
    const preset = effectivePresetForAccount(account);
    if (preset) needed.set(preset.id, preset);
  }
  const errors = new Map();
  presetRules.clear();
  for (const preset of needed.values()) {
    try {
      presetRules.set(preset.id, await rulesForPreset(preset));
    } catch (e) {
      errors.set(preset.id, e);
    }
  }
  stopUnusedProxyEngines(new Set([...needed.values()].map(presetKey)));
  const rulesOf = (preset) => (preset ? (presetRules.get(preset.id) || null) : null);
  await setSessionProxy(session.defaultSession, rulesOf(globalPreset));
  await Promise.all(store.accounts.map((account) => setSessionProxy(
    session.fromPartition(partitionFor(account)),
    rulesOf(effectivePresetForAccount(account)),
  )));
  return {
    globalError: globalPreset && errors.has(globalPreset.id)
      ? errors.get(globalPreset.id) : null,
    errors,
  };
}

app.on('before-quit', () => { stopAllProxyEngines(); stopGateway(); });

function reloadAllViews() {
  for (const view of views.values()) {
    try { view.webContents.reload(); } catch { /* view already gone */ }
  }
}

// ---------- Built-in Brain / MCP / local API gateway ----------
// Small JSON-over-HTTP helper on Node's http/https (direct connection,
// never through an account session proxy). Resolves { status, json,
// text }; rejects on network error / timeout / non-http(s) URL.
function httpJsonRequest({ method, url, headers, body, timeoutMs }) {
  return new Promise((resolve, reject) => {
    let target;
    try { target = new URL(url); } catch { reject(new Error('Invalid URL: ' + url)); return; }
    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      reject(new Error('Only http/https URLs are supported'));
      return;
    }
    const payload = body === undefined ? null : JSON.stringify(body);
    const request = (target.protocol === 'https:' ? https : http).request({
      method: method || 'GET',
      hostname: target.hostname,
      port: target.port || (target.protocol === 'https:' ? 443 : 80),
      path: target.pathname + target.search,
      headers: {
        Accept: 'application/json',
        ...(payload !== null ? {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        } : {}),
        ...(headers || {}),
      },
    }, (response) => {
      const chunks = [];
      let size = 0;
      response.on('data', (chunk) => {
        size += chunk.length;
        if (size > 10 * 1024 * 1024) {
          request.destroy(new Error('Response too large'));
          return;
        }
        chunks.push(chunk);
      });
      response.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch { /* non-JSON body */ }
        resolve({ status: response.statusCode || 0, json, text });
      });
      response.on('error', reject);
    });
    request.setTimeout(timeoutMs || 15000, () => {
      request.destroy(new Error('Request timed out'));
    });
    request.on('error', reject);
    if (payload !== null) request.write(payload);
    request.end();
  });
}

function upstreamErrorText(status, json, text) {
  const message = (json && json.error && typeof json.error === 'object' && json.error.message)
    || (json && typeof json.error === 'string' && json.error)
    || (json && typeof json.message === 'string' && json.message)
    || String(text || '').trim().slice(0, 300);
  return 'HTTP ' + status + (message ? ': ' + message : '');
}

function brainConfig() {
  return ensureShell().brain || {};
}

function brainBaseUrl() {
  return String(brainConfig().baseUrl || '').trim().replace(/\/+$/, '');
}

function brainHeaders() {
  const apiKey = brainConfig().apiKey;
  return apiKey ? { Authorization: 'Bearer ' + apiKey } : {};
}

// Extract assistant text from an OpenAI-style chat completion payload
// (string content, content-parts array, or legacy text completion).
function chatCompletionText(json) {
  const choice = json && Array.isArray(json.choices) ? json.choices[0] : null;
  if (!choice) return null;
  const content = choice.message && choice.message.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    const text = content
      .map((part) => (part && typeof part.text === 'string' ? part.text : ''))
      .join('');
    if (text) return text;
  }
  if (typeof choice.text === 'string') return choice.text;
  return null;
}

// --- Local API gateway: OpenAI-compatible facade on 127.0.0.1 that
// forwards to the Built-in Brain provider. /health is open; /v1/*
// requires the gateway bearer token. Started/stopped via 'gateway-set',
// never auto-started, closed on app quit.
function gatewaySendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function gatewayError(res, status, message) {
  gatewaySendJson(res, status, { error: { message, type: 'invalid_request_error' } });
}

function gatewayTokenMatches(header) {
  const token = ensureShell().gateway.token || '';
  if (!token || typeof header !== 'string') return false;
  const presented = Buffer.from(header);
  const expected = Buffer.from('Bearer ' + token);
  return presented.length === expected.length
    && crypto.timingSafeEqual(presented, expected);
}

function readRequestBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function handleGatewayRequest(req, res) {
  let pathname = '/';
  try { pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname; } catch { /* keep '/' */ }
  if (req.method === 'GET' && pathname === '/health') {
    gatewaySendJson(res, 200, { ok: true, service: 'omni-gate-gateway' });
    return;
  }
  const isModels = req.method === 'GET' && pathname === '/v1/models';
  const isChat = req.method === 'POST' && pathname === '/v1/chat/completions';
  if (!isModels && !isChat) {
    gatewayError(res, 404, 'Not found');
    return;
  }
  if (!gatewayTokenMatches(req.headers.authorization)) {
    gatewayError(res, 401, 'Unauthorized');
    return;
  }
  const baseUrl = brainBaseUrl();
  if (!baseUrl) {
    gatewayError(res, 503, 'Built-in Brain is not configured (missing base URL)');
    return;
  }
  try {
    if (isModels) {
      const upstream = await httpJsonRequest({
        method: 'GET', url: baseUrl + '/models',
        headers: brainHeaders(), timeoutMs: 30000,
      });
      if (upstream.json) gatewaySendJson(res, upstream.status, upstream.json);
      else gatewayError(res, 502, upstreamErrorText(upstream.status, null, upstream.text));
      return;
    }
    let body;
    try {
      body = JSON.parse(await readRequestBody(req, 2 * 1024 * 1024));
    } catch {
      gatewayError(res, 400, 'Request body must be valid JSON');
      return;
    }
    if (!body || !Array.isArray(body.messages) || !body.messages.length) {
      gatewayError(res, 400, 'messages must be a non-empty array');
      return;
    }
    const model = (typeof body.model === 'string' && body.model) || brainConfig().model;
    if (!model) {
      gatewayError(res, 503, 'Built-in Brain is not configured (missing model)');
      return;
    }
    const upstream = await httpJsonRequest({
      method: 'POST', url: baseUrl + '/chat/completions',
      headers: brainHeaders(), timeoutMs: 120000,
      // Streaming is forced off: the gateway always answers with JSON.
      body: { ...body, model, messages: body.messages, stream: false },
    });
    if (upstream.json) gatewaySendJson(res, upstream.status, upstream.json);
    else gatewayError(res, 502, upstreamErrorText(upstream.status, null, upstream.text));
  } catch (e) {
    gatewayError(res, 502, 'Brain request failed: ' + (e && e.message ? e.message : String(e)));
  }
}

function startGateway(port) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      handleGatewayRequest(req, res).catch((e) => {
        try { gatewayError(res, 500, 'Gateway error: ' + (e && e.message ? e.message : String(e))); } catch { /* socket gone */ }
      });
    });
    let settled = false;
    server.on('error', (e) => {
      if (gatewayServer === server) { gatewayServer = null; gatewayRunningPort = null; }
      const message = e && e.code === 'EADDRINUSE'
        ? 'Port ' + port + ' is already in use'
        : (e && e.message ? e.message : String(e));
      if (!settled) { settled = true; resolve({ ok: false, error: message }); }
      else { logApp('Gateway error: ' + message); sendState(); }
    });
    server.listen(port, '127.0.0.1', () => {
      gatewayServer = server;
      gatewayRunningPort = port;
      if (!settled) { settled = true; resolve({ ok: true }); }
    });
  });
}

function stopGateway() {
  const server = gatewayServer;
  gatewayServer = null;
  gatewayRunningPort = null;
  if (!server) return Promise.resolve(false);
  return new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(true); } };
    try {
      server.close(finish);
      if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    } catch { finish(); }
    setTimeout(finish, 2000).unref();
  });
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
  // Per-account presets included: answer with the preset whose endpoint
  // is asking, falling back to the global active preset.
  const preset = store.proxy.presets.find((p) => p.username
      && p.host === authInfo.host && p.port === authInfo.port)
    || activeProxyPreset();
  if (preset && preset.username) {
    event.preventDefault();
    callback(preset.username, preset.password || '');
  }
});

// ---------- Creative Studio: run a prompt block on a Muse account ----------
// A registered Muse account is a web session, not an API, so a prompt
// block run drives that account's own view: type into the composer,
// send, wait for the reply to settle, and return only the last
// assistant reply text. The account's proxy route applies because the
// run uses the account view/session as-is. Cookies/tokens are never
// read; chat content is never logged — only the reply the user asked
// for comes back to the canvas. One run per account at a time.
const creativeMuseRuns = new Map(); // runId -> { accountId, cancelled }
const creativeMuseByAccount = new Map(); // accountId -> runId

function creativeMuseProgress(runId, accountId, stage) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('creative-muse-progress', { runId, accountId, stage });
  }
}

// Page-side helper, injected into the account view per run. Defensive
// multi-strategy composer/reply detection so a site markup change
// degrades to an honest stage failure, never an invented result.
const CREATIVE_MUSE_PAGE_HELPER = `
window.__omniCreative = (() => {
  const visible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.display !== 'none'
      && s.visibility !== 'hidden' && Number(s.opacity) !== 0;
  };
  const textOf = (el) => String((el && (el.innerText || el.textContent)) || '')
    .replace(/\\n{3,}/g, '\\n\\n').trim();
  const labelOf = (el) => [
    el.getAttribute && el.getAttribute('aria-label'),
    el.getAttribute && el.getAttribute('placeholder'),
    el.getAttribute && el.getAttribute('title'),
    el.getAttribute && el.getAttribute('data-placeholder'),
  ].filter(Boolean).join(' ');
  function findComposer() {
    const cands = [...document.querySelectorAll(
      'textarea, [contenteditable="true"], [contenteditable=""], [role="textbox"]')];
    let best = null;
    let bestScore = -1;
    for (const el of cands) {
      if (!visible(el) || el.disabled || el.readOnly) continue;
      const label = labelOf(el);
      if (/search|cari/i.test(label)) continue;
      let score = 0;
      if (/message|pesan|chat|ask|tanya|reply|balas|prompt/i.test(label)) score += 4;
      if (el.tagName === 'TEXTAREA') score += 2;
      const r = el.getBoundingClientRect();
      if (r.top > window.innerHeight * 0.45) score += 1;
      if (r.width > 200) score += 1;
      if (score > bestScore) { bestScore = score; best = el; }
    }
    return best;
  }
  function assistantTexts() {
    const selectors = [
      '[data-message-author-role="assistant"]',
      '[data-role="assistant"]',
      '[data-testid*="assistant"]',
      '.bubble.assistant',
      '[class*="assistant-message"]',
      '[class*="AssistantMessage"]',
    ];
    let nodes = [];
    for (const sel of selectors) {
      nodes = [...document.querySelectorAll(sel)].filter(visible);
      if (nodes.length) break;
    }
    if (!nodes.length) {
      // Generic fallback: message-like blocks. The caller diffs against
      // a pre-send baseline and drops the prompt itself, so user blocks
      // mixed in here do not become the result.
      nodes = [...document.querySelectorAll(
        'article, [class*="message"], [class*="Message"]')]
        .filter((el) => visible(el) && !el.querySelector(
          'textarea, [contenteditable="true"], [role="textbox"]'));
    }
    // Keep outermost matches only (a matched wrapper and its matched
    // child would otherwise double-count the same reply).
    const outer = nodes.filter((el) => !nodes.some((o) => o !== el && o.contains(el)));
    const texts = [];
    for (const el of outer) {
      const text = textOf(el);
      if (text && texts[texts.length - 1] !== text) texts.push(text.slice(0, 20000));
    }
    return texts.slice(-12);
  }
  function streaming() {
    const btns = [...document.querySelectorAll('button')].filter(visible);
    if (btns.some((b) => /stop|berhenti/i.test(labelOf(b) + ' ' + textOf(b)))) return true;
    if (document.querySelector('[aria-busy="true"]')) return true;
    return [...document.querySelectorAll(
      '[class*="typing"], [class*="streaming"], [data-testid*="stop"]')].some(visible);
  }
  function loginHint() {
    if (/auth\\.|\\/login|\\/sign-?in/i.test(location.href)) return true;
    const els = [...document.querySelectorAll('button, a')].filter(visible);
    return els.some((el) => /^(sign in|log in|masuk|daftar|sign up)$/i
      .test(textOf(el).slice(0, 40)));
  }
  function snapshot() {
    return {
      url: location.href,
      composer: !!findComposer(),
      loginHint: loginHint(),
      streaming: streaming(),
      assistants: assistantTexts(),
    };
  }
  function setComposerText(el, prompt) {
    el.focus();
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const proto = el.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value');
      if (setter && setter.set) setter.set.call(el, prompt);
      else el.value = prompt;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: prompt }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);
    let ok = false;
    try { ok = document.execCommand('insertText', false, prompt); } catch (e) { ok = false; }
    if (!ok || !textOf(el)) {
      el.textContent = prompt;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: prompt }));
    }
  }
  function findSendButton(composer) {
    const btns = [...document.querySelectorAll('button')].filter(
      (b) => visible(b) && !b.disabled);
    let best = null;
    let bestScore = 0;
    for (const b of btns) {
      const label = labelOf(b) + ' ' + textOf(b);
      if (/stop|berhenti|attach|lampir|voice|suara|mic/i.test(label)) continue;
      let score = 0;
      if (/send|kirim/i.test(label)) score += 5;
      if (b.type === 'submit') score += 2;
      const form = composer.closest('form');
      if (form && form.contains(b)) score += 3;
      const cr = composer.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      if (Math.abs(br.top - cr.top) < 120 && br.left >= cr.left) score += 1;
      if (score > bestScore) { bestScore = score; best = b; }
    }
    return bestScore >= 3 ? best : null;
  }
  function send(prompt) {
    const composer = findComposer();
    if (!composer) return { ok: false, code: 'composer-not-found' };
    composer.scrollIntoView({ block: 'center' });
    setComposerText(composer, prompt);
    const btn = findSendButton(composer);
    if (btn) {
      btn.click();
      return { ok: true, via: 'button' };
    }
    for (const type of ['keydown', 'keypress', 'keyup']) {
      composer.dispatchEvent(new KeyboardEvent(type, {
        key: 'Enter', code: 'Enter', keyCode: 13, which: 13,
        bubbles: true, cancelable: true,
      }));
    }
    return { ok: true, via: 'enter' };
  }
  function stop() {
    const btn = [...document.querySelectorAll('button')].filter(visible)
      .find((b) => /stop|berhenti/i.test(labelOf(b) + ' ' + textOf(b)));
    if (btn) { btn.click(); return true; }
    return false;
  }
  return { snapshot, send, stop };
})();
true;
`;

async function creativeMuseEval(view, expression) {
  return view.webContents.executeJavaScript(expression, true);
}

async function runCreativeMusePrompt({ runId, accountId, prompt }) {
  const account = store.accounts.find((a) => a.id === accountId);
  if (!account || !isVisibleAccount(account)) {
    return { ok: false, code: 'account-not-found', error: 'Account not found' };
  }
  if (!prompt || !prompt.trim()) {
    return { ok: false, code: 'empty-prompt', error: 'Prompt is empty' };
  }
  if (creativeMuseByAccount.has(accountId)) {
    return { ok: false, code: 'busy', error: 'This account is already running a prompt' };
  }
  const run = { accountId, cancelled: false };
  creativeMuseRuns.set(runId, run);
  creativeMuseByAccount.set(accountId, runId);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // Test-only loopback stub (same precedent as OMNI_PUBPROXY_STUB_FILE):
  // lets verification drive a local mock chat as the account page.
  // Loopback-only so it can never redirect a real account elsewhere.
  const stubUrl = process.env.OMNI_CREATIVE_MUSE_STUB_URL || '';
  const useStub = /^http:\/\/127\.0\.0\.1:\d+\//.test(stubUrl);
  const timeoutMs = Math.min(600000, Math.max(3000,
    Number(process.env.OMNI_CREATIVE_MUSE_TIMEOUT_MS) || 180000));
  try {
    creativeMuseProgress(runId, accountId, 'opening');
    const view = getOrCreateView(account);
    viewLastUsed.set(accountId, Date.now());
    await applyProxyToAccount(account);
    const service = serviceForAccount(account);
    const currentUrl = view.webContents.getURL() || '';
    if (useStub) {
      if (!currentUrl.startsWith(stubUrl)) await view.webContents.loadURL(stubUrl);
    } else if (!currentUrl || currentUrl === 'about:blank'
      || !hostAllowed(service, currentUrl)) {
      await view.webContents.loadURL(service.home);
    }
    const snapshot = async () => {
      await creativeMuseEval(view, CREATIVE_MUSE_PAGE_HELPER);
      return creativeMuseEval(view, 'window.__omniCreative.snapshot()');
    };
    // Wait for the composer (page may still be loading / SPA booting).
    let snap = null;
    let loadedNoComposerPolls = 0;
    const composerDeadline = Date.now() + 30000;
    while (Date.now() < composerDeadline) {
      if (run.cancelled) return { ok: false, code: 'cancelled', error: 'Cancelled' };
      try { snap = await snapshot(); } catch { snap = null; }
      if (snap && snap.composer) break;
      // Page clearly loaded but no composer for ~8s: fail with the
      // stage instead of holding the full deadline.
      if (snap && snap.url && snap.url !== 'about:blank'
        && !view.webContents.isLoading()) {
        loadedNoComposerPolls += 1;
        if (loadedNoComposerPolls >= 12) break;
      } else {
        loadedNoComposerPolls = 0;
      }
      if (snap && !snap.composer && snap.loginHint
        && Date.now() > composerDeadline - 20000) {
        return { ok: false, code: 'signed-out', error: 'Account appears signed out' };
      }
      await sleep(700);
    }
    if (!snap || !snap.composer) {
      return snap && snap.loginHint
        ? { ok: false, code: 'signed-out', error: 'Account appears signed out' }
        : { ok: false, code: 'composer-not-found', error: 'Composer not found on the account page' };
    }
    const baseline = new Set(snap.assistants || []);
    const baselineLast = (snap.assistants || []).slice(-1)[0] || '';
    creativeMuseProgress(runId, accountId, 'sending');
    const sent = await creativeMuseEval(view,
      'window.__omniCreative.send(' + JSON.stringify(prompt.slice(0, 20000)) + ')');
    if (!sent || !sent.ok) {
      return { ok: false, code: (sent && sent.code) || 'send-failed', error: 'Could not send the prompt' };
    }
    creativeMuseProgress(runId, accountId, 'waiting');
    const promptNorm = prompt.trim();
    let lastText = '';
    let stablePolls = 0;
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await sleep(700);
      if (run.cancelled) {
        try { await creativeMuseEval(view, 'window.__omniCreative.stop()'); } catch { /* page gone */ }
        return { ok: false, code: 'cancelled', error: 'Cancelled' };
      }
      let cur = null;
      try { cur = await snapshot(); } catch { cur = null; }
      if (!cur) continue;
      const fresh = (cur.assistants || []).filter(
        (text) => text && text !== promptNorm && !baseline.has(text));
      // A reply that replaces/extends the previous last assistant text
      // (same bubble re-rendered) also counts when it changed.
      const last = (cur.assistants || []).slice(-1)[0] || '';
      const candidate = fresh.length ? fresh[fresh.length - 1]
        : (last && last !== baselineLast && last !== promptNorm ? last : '');
      if (candidate && candidate === lastText) {
        stablePolls += 1;
      } else if (candidate) {
        lastText = candidate;
        stablePolls = 0;
      }
      if (lastText && !cur.streaming && stablePolls >= 2) {
        creativeMuseProgress(runId, accountId, 'done');
        return { ok: true, text: lastText.slice(0, 20000) };
      }
      if (!lastText && cur.loginHint && !cur.composer) {
        return { ok: false, code: 'signed-out', error: 'Account appears signed out' };
      }
    }
    if (lastText) {
      // Reply text arrived but never settled before the deadline:
      // return what the account actually produced, marked partial.
      creativeMuseProgress(runId, accountId, 'done');
      return { ok: true, text: lastText.slice(0, 20000), partial: true };
    }
    return { ok: false, code: 'timeout', error: 'Timed out waiting for the reply' };
  } catch (e) {
    return {
      ok: false, code: 'failed',
      error: e && e.message ? String(e.message).slice(0, 300) : 'Run failed',
    };
  } finally {
    creativeMuseRuns.delete(runId);
    if (creativeMuseByAccount.get(accountId) === runId) {
      creativeMuseByAccount.delete(accountId);
    }
    viewLastUsed.set(accountId, Date.now());
  }
}

function registerIpc() {
  ipcMain.handle('get-state', () => publicState());

  // Hide / show the active account view again while a DOM modal is open.
  ipcMain.handle('modal-open', (_e, { open }) => {
    modalOpen = !!open;
    layoutViews();
  });

  // Renderer reports measured native-view bounds inside the main panel
  // (rail/list collapse, resize, UI scale all re-measure).
  ipcMain.handle('sidebar-width', (_e, { width, toolbar, bounds }) => {
    const w = Math.round(Number(width));
    if (Number.isFinite(w)) sidebarWidth = Math.min(2000, Math.max(0, w));
    const th = Math.round(Number(toolbar));
    if (Number.isFinite(th) && th >= 30 && th <= 400) toolbarHeight = th;
    if (bounds && [bounds.x, bounds.y, bounds.width, bounds.height]
        .every((v) => Number.isFinite(Number(v)))) {
      viewBounds = {
        x: Math.round(Number(bounds.x)), y: Math.round(Number(bounds.y)),
        width: Math.max(0, Math.round(Number(bounds.width))),
        height: Math.max(0, Math.round(Number(bounds.height))),
      };
    }
    layoutViews();
    return viewBounds;
  });

  // Right-area view switch. 'notes' is kept as-is (renderer alias of
  // the notebook page); only 'account' and 'split' show account views.
  ipcMain.handle('set-main-view', async (_e, { view }) => {
    if (['account', 'overview', 'notebook', 'settings',
      'proxies', 'notes', 'split', 'creative'].includes(view)) {
      mainView = view;
      const tabOf = { account: 'accounts', proxies: 'proxies', notebook: 'notes',
        notes: 'notes', split: 'split', creative: 'creative' }[view];
      if (tabOf && ensureShell().lastTab !== tabOf) {
        store.shell.lastTab = tabOf;
        saveStore();
      }
      if (view === 'split' && mainWindow) {
        // Make sure both paired accounts have a live view (e.g. after
        // an app restart, when only the active account was created).
        const split = ensureShell().split || {};
        for (const id of [split.leftId, split.rightId]) {
          const account = id && store.accounts.find((a) => a.id === id);
          if (account && isVisibleAccount(account)) {
            getOrCreateView(account);
            viewLastUsed.set(account.id, Date.now());
            await applyProxyToAccount(account);
          }
        }
      }
      layoutViews();
      sendState();
    }
    return mainView;
  });

  ipcMain.handle('set-settings', (_e, partial) => {
    const before = store.settings;
    store.settings = normalizeSettings({ ...before, ...(partial || {}) });
    saveStore();
    if (store.settings.uiScale !== before.uiScale) applyUiScale();
    if (store.settings.trayMinimize !== before.trayMinimize) updateTray();
    if (store.settings.keepAliveMax !== before.keepAliveMax) enforceKeepAlive();
    sendState();
    return store.settings;
  });

  ipcMain.handle('pick-download-dir', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: store.settings.downloadDir || app.getPath('downloads'),
    });
    if (result.canceled || !result.filePaths.length) return { ok: false, code: 'cancelled' };
    store.settings.downloadDir = result.filePaths[0];
    saveStore();
    sendState();
    return { ok: true, path: store.settings.downloadDir };
  });

  // Refresh button: reload the active account and re-apply proxy routes
  // (engines re-checked), reporting the effective preset honestly.
  ipcMain.handle('refresh-active', async () => {
    const applied = await applyProxyEverywhere();
    const view = activeView();
    if (view) view.webContents.reload();
    const account = store.accounts.find((a) => a.id === store.activeAccountId);
    const preset = account ? effectivePresetForAccount(account) : activeProxyPreset();
    sendState();
    return {
      ok: !applied.globalError,
      proxyName: preset ? preset.name : null,
      error: applied.globalError ? applied.globalError.message : null,
    };
  });

  ipcMain.handle('reorder-accounts', (_e, { orderedIds }) => {
    if (!Array.isArray(orderedIds)) return { ok: false };
    const byId = new Map(store.accounts.map((a) => [a.id, a]));
    const subset = orderedIds.filter((id) => byId.has(id));
    const subsetSet = new Set(subset);
    let i = 0;
    store.accounts = store.accounts.map((a) => (subsetSet.has(a.id) ? byId.get(subset[i++]) : a));
    // A manual drag means manual order from now on.
    store.settings.sortMode = 'manual';
    saveStore();
    sendState();
    return { ok: true };
  });

  // Account settings dialog save: name / favorite / per-account proxy.
  ipcMain.handle('update-account', async (_e, { id, name, favorite, proxyChoice }) => {
    const account = store.accounts.find((a) => a.id === id);
    if (!account || account.deletedAt) return { ok: false, code: 'not-found' };
    if (typeof name === 'string' && name.trim()) account.name = name.trim().slice(0, 80);
    if (typeof favorite === 'boolean') account.favorite = favorite;
    const previousChoice = account.proxyChoice || 'global';
    if (typeof proxyChoice === 'string') {
      account.proxyChoice = (proxyChoice === 'global' || proxyChoice === 'direct'
        || store.proxy.presets.some((p) => p.id === proxyChoice))
        ? proxyChoice : 'global';
    }
    account.updatedAt = nowIso();
    saveStore();
    if (account.proxyChoice !== previousChoice) {
      const applied = await applyProxyEverywhere();
      const preset = effectivePresetForAccount(account);
      if (preset && applied.errors.has(preset.id)) {
        // Chosen preset cannot start: revert, never fake the route.
        const e = applied.errors.get(preset.id);
        account.proxyChoice = previousChoice;
        saveStore();
        await applyProxyEverywhere();
        sendState();
        return { ok: false, code: 'wireguard-failed', error: e.message };
      }
      const view = views.get(account.id);
      if (view) view.webContents.reload();
    }
    sendState();
    return { ok: true };
  });

  // Manual avatar set/remove (local only, never synced/backed up).
  ipcMain.handle('set-account-avatar', (_e, { id, dataUrl }) => {
    const account = store.accounts.find((a) => a.id === id);
    if (!account || account.deletedAt) return { ok: false, code: 'not-found' };
    const clean = validateManualAvatarDataUrl(dataUrl);
    if (!clean) return { ok: false, code: 'not-image' };
    if (!store.avatars) store.avatars = {};
    store.avatars[account.id] = {
      dataUrl: clean, v: AVATAR_CACHE_VERSION, manual: true,
      updatedAt: nowIso(),
    };
    saveStore();
    sendState();
    return { ok: true };
  });
  ipcMain.handle('remove-account-avatar', (_e, { id }) => {
    const account = store.accounts.find((a) => a.id === id);
    if (!account || account.deletedAt) return { ok: false, code: 'not-found' };
    if (store.avatars) delete store.avatars[account.id];
    saveStore();
    sendState();
    return { ok: true };
  });

  ipcMain.handle('zoom-account', (_e, { id, action }) => {
    if (action === 'reset') setZoom(id, 1);
    return { factor: zoomFor(id) };
  });

  // ---- Notebook ----
  ipcMain.handle('save-note', (_e, input) => {
    if (!Array.isArray(store.notebook)) store.notebook = [];
    const now = nowIso();
    let note = input && input.id
      ? store.notebook.find((n) => n.id === input.id && !n.deletedAt) : null;
    if (!note) {
      note = {
        id: crypto.randomUUID(), syncId: newSyncId(), title: '', body: '',
        tags: [], pinned: false, createdAt: now, updatedAt: now, deletedAt: null,
      };
      store.notebook.push(note);
    }
    if (typeof input.title === 'string') note.title = input.title.slice(0, 200);
    if (typeof input.body === 'string') note.body = input.body.slice(0, 200000);
    if (Array.isArray(input.tags)) {
      note.tags = input.tags.filter((x) => typeof x === 'string')
        .map((x) => x.trim().slice(0, 40)).filter(Boolean).slice(0, 20);
    }
    if (typeof input.pinned === 'boolean') note.pinned = input.pinned;
    note.updatedAt = now;
    saveStore();
    sendState();
    return { ok: true, note };
  });

  ipcMain.handle('delete-note', (_e, { id }) => {
    const note = (store.notebook || []).find((n) => n.id === id);
    if (note && !note.deletedAt) {
      note.deletedAt = nowIso();
      note.updatedAt = note.deletedAt;
      saveStore();
      sendState();
    }
    return { ok: true };
  });

  // Export one note as .md. filePath is only passed by tests; the UI
  // always goes through the save dialog.
  ipcMain.handle('export-note', async (_e, { id, filePath }) => {
    const note = (store.notebook || []).find((n) => n.id === id && !n.deletedAt);
    if (!note) return { ok: false, code: 'not-found' };
    let target = filePath;
    if (!target) {
      const safe = (note.title || 'note').replace(/[\\/:*?"<>|]/g, '-').slice(0, 60) || 'note';
      const result = await dialog.showSaveDialog(mainWindow, {
        defaultPath: safe + '.md',
        filters: [{ name: 'Markdown', extensions: ['md'] }],
      });
      if (result.canceled || !result.filePath) return { ok: false, code: 'cancelled' };
      target = result.filePath;
    }
    const content = (note.title ? '# ' + note.title + '\n\n' : '') + (note.body || '') + '\n';
    fs.writeFileSync(target, content, 'utf8');
    return { ok: true, path: target };
  });

  // ---- Cookie import (login cookies into one account's session) ----
  ipcMain.handle('import-cookies', async (_e, { accountId, text }) => {
    const account = store.accounts.find((a) => a.id === accountId);
    if (!account || account.deletedAt) return { ok: false, code: 'not-found' };
    let parsed;
    try { parsed = JSON.parse(String(text || '')); } catch {
      return { ok: false, code: 'invalid-json' };
    }
    const list = Array.isArray(parsed) ? parsed
      : (parsed && Array.isArray(parsed.cookies) ? parsed.cookies : null);
    if (!list) return { ok: false, code: 'invalid-json' };
    const service = serviceForAccount(account);
    const ses = session.fromPartition(partitionFor(account));
    let imported = 0; let skipped = 0; let failed = 0;
    for (const c of list.slice(0, 500)) {
      // Cookie VALUES are never logged anywhere.
      if (!c || typeof c.name !== 'string' || !c.name
          || typeof c.value !== 'string'
          || typeof c.domain !== 'string' || !c.domain) { failed += 1; continue; }
      const domain = c.domain.replace(/^\./, '').toLowerCase();
      const allowed = service.domains.some((d) => domain === d || domain.endsWith('.' + d));
      if (!allowed) { skipped += 1; continue; }
      const cookiePath = typeof c.path === 'string' && c.path.startsWith('/') ? c.path : '/';
      const details = {
        url: 'https://' + domain + cookiePath,
        name: c.name, value: c.value, domain: c.domain, path: cookiePath,
        secure: c.secure !== false, httpOnly: c.httpOnly === true,
      };
      const exp = Number(c.expirationDate);
      if (Number.isFinite(exp) && exp > 0) details.expirationDate = exp;
      try {
        await ses.cookies.set(details);
        imported += 1;
      } catch { failed += 1; }
    }
    return { ok: true, imported, skipped, failed };
  });

  // Names+domains only (never values) — settings display / verification.
  ipcMain.handle('account-cookie-names', async (_e, { accountId }) => {
    const account = store.accounts.find((a) => a.id === accountId);
    if (!account) return { ok: false, cookies: [] };
    const ses = session.fromPartition(partitionFor(account));
    const cookies = await ses.cookies.get({});
    return {
      ok: true,
      cookies: cookies.map((c) => ({ name: c.name, domain: c.domain })),
    };
  });

  // ---- Encrypted backup (.omnigate) ----
  ipcMain.handle('export-backup', async (_e, { password, filePath }) => {
    if (!password || typeof password !== 'string') return { ok: false, code: 'need-password' };
    let target = filePath;
    if (!target) {
      const result = await dialog.showSaveDialog(mainWindow, {
        defaultPath: 'omni-gate-backup.omnigate',
        filters: [{ name: 'Omni Gate Backup', extensions: ['omnigate'] }],
      });
      if (result.canceled || !result.filePath) return { ok: false, code: 'cancelled' };
      target = result.filePath;
    }
    try {
      const payload = {
        format: 'omni-gate-backup', version: 1, exportedAt: nowIso(),
        accounts: store.accounts, customServices: store.customServices,
        proxy: store.proxy, notebook: store.notebook || [],
        settings: store.settings, theme: store.theme, locale: store.locale,
        zoomByAccount: store.zoomByAccount || {},
      };
      const salt = crypto.randomBytes(16);
      const iv = crypto.randomBytes(12);
      const key = crypto.scryptSync(password, salt, 32);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const data = Buffer.concat([
        cipher.update(JSON.stringify(payload), 'utf8'), cipher.final(),
      ]);
      const envelope = {
        format: 'omni-gate-backup-encrypted', version: 1, kdf: 'scrypt',
        salt: salt.toString('base64'), iv: iv.toString('base64'),
        tag: cipher.getAuthTag().toString('base64'),
        data: data.toString('base64'),
      };
      fs.writeFileSync(target, JSON.stringify(envelope, null, 2), 'utf8');
      return { ok: true, path: target };
    } catch (e) {
      return { ok: false, code: 'error', error: e.message };
    }
  });

  ipcMain.handle('import-backup', async (_e, { password, filePath }) => {
    if (!password || typeof password !== 'string') return { ok: false, code: 'need-password' };
    let target = filePath;
    if (!target) {
      const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile'],
        filters: [{ name: 'Omni Gate Backup', extensions: ['omnigate', 'json'] }],
      });
      if (result.canceled || !result.filePaths.length) return { ok: false, code: 'cancelled' };
      target = result.filePaths[0];
    }
    let payload;
    try {
      const envelope = JSON.parse(fs.readFileSync(target, 'utf8'));
      if (!envelope || envelope.format !== 'omni-gate-backup-encrypted') {
        return { ok: false, code: 'invalid-backup' };
      }
      const key = crypto.scryptSync(password, Buffer.from(envelope.salt, 'base64'), 32);
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm', key, Buffer.from(envelope.iv, 'base64'));
      decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
      const plain = Buffer.concat([
        decipher.update(Buffer.from(envelope.data, 'base64')), decipher.final(),
      ]).toString('utf8');
      payload = JSON.parse(plain);
      if (!payload || payload.format !== 'omni-gate-backup') {
        return { ok: false, code: 'invalid-backup' };
      }
    } catch {
      return { ok: false, code: 'wrong-password' };
    }
    // Non-destructive merge: add what's missing, LWW-update what's newer,
    // never delete local data, never overwrite current settings/theme.
    const counts = { accounts: 0, presets: 0, notes: 0 };
    const presetIdMap = new Map();
    for (const raw of (payload.proxy && payload.proxy.presets) || []) {
      const preset = normalizeProxyPreset(raw);
      if (!preset) continue;
      const existing = store.proxy.presets.find((p) => p.id === preset.id)
        || store.proxy.presets.find((p) => presetKey(p) === presetKey({ ...preset, id: p.id }));
      if (existing) {
        presetIdMap.set(raw.id, existing.id);
      } else {
        store.proxy.presets.push(preset);
        presetIdMap.set(raw.id, preset.id);
        counts.presets += 1;
      }
    }
    for (const raw of payload.accounts || []) {
      if (!raw || typeof raw.syncId !== 'string') continue;
      const choice = raw.proxyChoice && presetIdMap.has(raw.proxyChoice)
        ? presetIdMap.get(raw.proxyChoice)
        : (raw.proxyChoice === 'direct' ? 'direct' : 'global');
      const local = store.accounts.find((a) => a.syncId === raw.syncId);
      if (!local) {
        if (raw.deletedAt) continue;
        store.accounts.push({
          ...raw, id: crypto.randomUUID(), proxyChoice: choice,
        });
        counts.accounts += 1;
      } else if (!raw.deletedAt && local.deletedAt) {
        // Explicit backup restore revives a locally deleted account.
        local.name = raw.name;
        local.favorite = raw.favorite === true;
        local.proxyChoice = choice;
        local.deletedAt = null;
        local.updatedAt = nowIso();
        counts.accounts += 1;
      } else if (String(raw.updatedAt || '') > String(local.updatedAt || '')
          && !raw.deletedAt && !local.deletedAt) {
        local.name = raw.name;
        local.favorite = raw.favorite === true;
        local.proxyChoice = choice;
        local.updatedAt = raw.updatedAt;
        counts.accounts += 1;
      }
    }
    if (!Array.isArray(store.notebook)) store.notebook = [];
    for (const raw of payload.notebook || []) {
      if (!raw || typeof raw.syncId !== 'string') continue;
      const local = store.notebook.find((n) => n.syncId === raw.syncId);
      if (!local) {
        if (raw.deletedAt) continue;
        store.notebook.push({ ...raw, id: crypto.randomUUID() });
        counts.notes += 1;
      } else if (!raw.deletedAt && local.deletedAt) {
        // Explicit backup restore revives a locally deleted note.
        Object.assign(local, {
          title: raw.title, body: raw.body, tags: raw.tags,
          pinned: raw.pinned, deletedAt: null, updatedAt: nowIso(),
        });
        counts.notes += 1;
      } else if (String(raw.updatedAt || '') > String(local.updatedAt || '')
          && !raw.deletedAt && !local.deletedAt) {
        Object.assign(local, {
          title: raw.title, body: raw.body, tags: raw.tags,
          pinned: raw.pinned, updatedAt: raw.updatedAt,
        });
        counts.notes += 1;
      }
    }
    saveStore();
    await applyProxyEverywhere();
    ensureActiveAccount();
    layoutViews();
    sendState();
    return { ok: true, counts };
  });

  ipcMain.handle('toggle-favorite', (_e, { id }) => {
    const account = store.accounts.find((a) => a.id === id);
    if (account && !account.deletedAt) {
      account.favorite = !account.favorite;
      account.updatedAt = nowIso();
      saveStore();
      sendState();
    }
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
      proxyChoice: 'global',
      lastOpenedAt: null,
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
    // A deleted account leaves every proxy pool and the split pairing.
    for (const pool of (store.proxyPools || [])) {
      pool.accountIds = pool.accountIds.filter((accountId) => accountId !== id);
    }
    const split = ensureShell().split;
    if (split.leftId === id) split.leftId = null;
    if (split.rightId === id) split.rightId = null;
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
      for (const pool of (store.proxyPools || [])) {
        pool.accountIds = pool.accountIds.filter(
          (accountId) => !purgedAccounts.some((a) => a.id === accountId),
        );
      }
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
  // Split-pane mini toolbar: reload / home for a specific account view.
  ipcMain.handle('nav-account', (_e, { id, action }) => {
    const account = store.accounts.find((a) => a.id === id);
    const view = views.get(id);
    if (!account || !view) return { ok: false };
    if (action === 'reload') view.webContents.reload();
    else if (action === 'home') view.webContents.loadURL(serviceForAccount(account).home);
    else return { ok: false };
    return { ok: true };
  });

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
      const applied = await applyProxyEverywhere();
      if (applied.globalError) {
        const e = applied.globalError;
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
          const applied = await applyProxyEverywhere();
          if (!applied.globalError) {
            reloadAllViews();
            sendState();
            resolve({ ok: true, activeId: store.proxy.activeId, presets: store.proxy.presets });
          } else {
            const e = applied.globalError;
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
    if (idx >= 0) {
      store.proxy.presets[idx] = {
        ...preset,
        ...presetStats(store.proxy.presets[idx]),
        ...presetPublicFlags(store.proxy.presets[idx]),
      };
    }
    else store.proxy.presets.push(preset);
    saveStore();
    // Editing the ACTIVE preset changes the live endpoint: re-apply and
    // reload so account pages actually switch to the new route. If the
    // new endpoint cannot start (e.g. broken WireGuard config), fall
    // back to direct instead of leaving sessions on a dead route.
    const inUse = store.proxy.activeId === preset.id
      || store.accounts.some((a) => a.proxyChoice === preset.id)
      || (store.proxyPools || []).some((pool) => pool.nodePresetId === preset.id);
    if (inUse) {
      const applied = await applyProxyEverywhere();
      if (applied.globalError) {
        const e = applied.globalError;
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
    const target = store.proxy.presets.find((p) => p.id === id);
    if (target && target.builtin) {
      // Deleting a built-in hides it for good (no re-seed next boot).
      const pub = ensurePublicProxy();
      if (!pub.hiddenBuiltinIds.includes(id)) pub.hiddenBuiltinIds.push(id);
    }
    const wasActive = store.proxy.activeId === id;
    const usedByAccount = store.accounts.some((a) => a.proxyChoice === id);
    const usedByPool = (store.proxyPools || []).some((pool) => pool.nodePresetId === id);
    store.proxy.presets = store.proxy.presets.filter((p) => p.id !== id);
    if (wasActive) store.proxy.activeId = null;
    for (const account of store.accounts) {
      if (account.proxyChoice === id) account.proxyChoice = 'global';
    }
    // Pools that pointed at the deleted preset lose their node.
    for (const pool of (store.proxyPools || [])) {
      pool.nodePresetIds = (pool.nodePresetIds || []).filter((pid) => pid !== id);
      if (pool.nodePresetId === id) pool.nodePresetId = pool.nodePresetIds[0] || null;
    }
    saveStore();
    if (wasActive || usedByAccount || usedByPool) {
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
    const applied = await applyProxyEverywhere();
    if (applied.globalError) {
      // Engine refused to start: revert to the previous route so the
      // UI never claims a tunnel that is not actually up.
      const e = applied.globalError;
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
  async function testProxyPreset(input, opts) {
    const v = validateProxyInput(input);
    if (!v.ok) return v;
    const preset = v.preset;
    const probeTimeoutMs = opts && Number.isFinite(opts.timeoutMs)
      ? Math.min(15000, Math.max(1000, opts.timeoutMs)) : 15000;
    const startedAt = Date.now();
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
      const probe = (url) => new Promise((resolve, reject) => {
        const request = net.request({
          method: 'GET', url, session: ses, useSessionCookies: false,
        });
        const timer = setTimeout(() => {
          try { request.abort(); } catch { /* already done */ }
          reject(new Error('timeout'));
        }, probeTimeoutMs);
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
      const parseIp = (body) => {
        let ip = '';
        try { ip = JSON.parse(body).ip || ''; } catch { ip = String(body).trim(); }
        return /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) || /^[0-9a-fA-F:]{3,45}$/.test(ip) ? ip : '';
      };
      // HTTPS first; plain HTTP fallback for networks that break TLS to
      // the echo service. Either way the exit IP must parse as an IP.
      let lastError = null;
      // Dev-only probe override (local echo server for VM verification);
      // unset in normal use, where the ipify echo endpoints are probed.
      const probeUrls = process.env.OMNI_PROXY_PROBE_URL
        ? [process.env.OMNI_PROXY_PROBE_URL]
        : ['https://api.ipify.org?format=json', 'http://api.ipify.org?format=json'];
      for (const url of probeUrls) {
        const attemptAt = Date.now();
        try {
          const body = await probe(url);
          const ip = parseIp(body);
          if (!ip) throw new Error('unexpected echo response');
          return { ok: true, ip, latencyMs: Date.now() - attemptAt };
        } catch (e) {
          lastError = e;
        }
      }
      return {
        ok: false, code: 'test-failed',
        error: lastError && lastError.message ? lastError.message : String(lastError),
        latencyMs: Date.now() - startedAt,
      };
    } finally {
      if (relay) { try { relay.server.close(); } catch { /* already closed */ } }
      if (engine) {
        try { engine.proc.kill(); } catch { /* already gone */ }
        try { fs.unlinkSync(engine.configPath); } catch { /* already gone */ }
      }
    }
  }



  function recordPresetTest(presetId, res) {
    const preset = store.proxy.presets.find((x) => x.id === presetId);
    if (!preset || !res) return;
    preset.lastTestedAt = new Date().toISOString();
    preset.lastTestOk = !!res.ok;
    if (res.ok) {
      preset.lastLatencyMs = Number.isFinite(res.latencyMs) ? Math.round(res.latencyMs) : null;
      preset.lastExitIp = res.ip || '';
    }
    saveStore();
    sendState();
  }
  ipcMain.handle('test-proxy', async (_e, input) => {
    const res = await testProxyPreset(input);
    if (input && typeof input.id === 'string' && input.id) recordPresetTest(input.id, res);
    return res;
  });

  // Test every node in a pool (real exit-IP probe per node), record
  // latency/exit-IP stats, and when autoFastest is on switch the pool
  // to the fastest node that actually answered.
  ipcMain.handle('pool-test-nodes', async (_e, payload) => {
    const pool = (store.proxyPools || []).find((x) => x.id === (payload && payload.poolId));
    if (!pool) return { ok: false, error: 'Pool not found' };
    const results = [];
    for (const pid of (pool.nodePresetIds || [])) {
      const preset = store.proxy.presets.find((x) => x.id === pid);
      if (!preset) continue;
      const res = await testProxyPreset(preset);
      recordPresetTest(pid, res);
      results.push({
        presetId: pid, ok: !!res.ok,
        latencyMs: res.ok ? res.latencyMs : null,
        ip: res.ok ? res.ip : '', error: res.ok ? '' : (res.error || res.code || '?'),
      });
    }
    let fastestId = null;
    const okResults = results.filter((r) => r.ok && Number.isFinite(r.latencyMs));
    if (okResults.length) {
      fastestId = okResults.reduce((a, b) => (b.latencyMs < a.latencyMs ? b : a)).presetId;
    }
    let switched = false;
    if (pool.autoFastest && fastestId && pool.nodePresetId !== fastestId) {
      const before = new Map(pool.accountIds.map((id) => {
        const acc = store.accounts.find((a) => a.id === id);
        const eff = acc ? effectivePresetForAccount(acc) : null;
        return [id, eff ? eff.id : null];
      }));
      pool.nodePresetId = fastestId;
      saveStore();
      const applied = await applyProxyEverywhere();
      const failed = applied.errors && applied.errors.get(fastestId);
      if (failed) {
        pool.nodePresetId = pool.nodePresetIds.find((x) => x !== fastestId) || fastestId;
        saveStore();
        await applyProxyEverywhere();
      } else {
        switched = true;
        for (const id of pool.accountIds) {
          const acc = store.accounts.find((a) => a.id === id);
          const eff = acc ? effectivePresetForAccount(acc) : null;
          if ((eff ? eff.id : null) !== before.get(id)) {
            const view = views.get(id);
            if (view) view.webContents.reload();
          }
        }
      }
    }
    logApp('Pool nodes tested: ' + pool.name + ' (' + results.filter((r) => r.ok).length
      + '/' + results.length + ' ok' + (switched ? ', auto-fastest switched' : '') + ')');
    sendState();
    return { ok: true, results, fastestId, switched, nodePresetId: pool.nodePresetId };
  });

  // ---- Public proxies: built-ins + active-proxy finder ----
  // The finder fetches the ProxyScrape free SOCKS5 list for one
  // country (allowlisted host/shape in pubproxy.js), then tests
  // candidates ONE BY ONE with the same exit-IP probe as test-proxy
  // until enough answer or the candidate cap is hit. Sequential on
  // purpose: no parallel hammering of free endpoints. Nothing is
  // activated without an explicit user click afterwards.
  let publicProxyJob = null; // { id, cancelled }
  function sendPublicProxyProgress(payload) {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send('public-proxy-progress', payload);
  }
  function fetchPublicProxyList(country) {
    const url = pubProxy.apiUrl(country);
    if (!url) return Promise.reject(new Error('unknown country'));
    // Dev-only stub (VM verification with a local candidate list);
    // unset in normal use, where the real API is fetched over HTTPS.
    if (process.env.OMNI_PUBPROXY_STUB_FILE) {
      try {
        return Promise.resolve(fs.readFileSync(process.env.OMNI_PUBPROXY_STUB_FILE, 'utf8'));
      } catch (e) { return Promise.reject(e); }
    }
    return new Promise((resolve, reject) => {
      const request = https.request(url, {
        method: 'GET',
        headers: { 'User-Agent': 'OmniGate/1.2.0', Accept: 'text/plain' },
      }, (response) => {
        if (response.statusCode !== 200) {
          response.resume();
          reject(new Error('HTTP ' + response.statusCode));
          return;
        }
        const chunks = [];
        let size = 0;
        response.on('data', (chunk) => {
          size += chunk.length;
          if (size > 512 * 1024) {
            request.destroy(new Error('list too large'));
            return;
          }
          chunks.push(chunk);
        });
        response.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        response.on('error', reject);
      });
      request.setTimeout(15000, () => request.destroy(new Error('timeout')));
      request.on('error', reject);
      request.end();
    });
  }

  ipcMain.handle('public-proxy-cancel', () => {
    if (publicProxyJob) publicProxyJob.cancelled = true;
    return { ok: true, cancelling: !!publicProxyJob };
  });

  ipcMain.handle('public-proxy-search', async (_e, payload) => {
    const country = payload && typeof payload.country === 'string'
      ? payload.country.toLowerCase() : '';
    if (!pubProxy.isCountryCode(country)) {
      return { ok: false, code: 'unknown-country', error: 'unknown country' };
    }
    if (publicProxyJob) return { ok: false, code: 'busy', error: 'search already running' };
    const job = { id: Date.now().toString(36), cancelled: false };
    publicProxyJob = job;
    const countryLabel = country.toUpperCase();
    const wanted = 5;
    const results = [];
    try {
      sendPublicProxyProgress({
        jobId: job.id, phase: 'fetching', country: countryLabel,
        tested: 0, total: 0, found: [],
      });
      const text = await fetchPublicProxyList(country);
      const parsed = pubProxy.parseProxyList(text);
      const savedKeys = store.proxy.presets
        .filter((p) => p.type === 'socks5')
        .map((p) => p.host + ':' + p.port);
      const candidates = pubProxy.pickCandidates(parsed, { limit: 40, skipKeys: savedKeys });
      let tested = 0;
      for (const candidate of candidates) {
        if (job.cancelled || results.length >= wanted) break;
        tested += 1;
        sendPublicProxyProgress({
          jobId: job.id, phase: 'testing', country: countryLabel,
          tested, total: candidates.length, found: results,
          current: candidate.key,
        });
        const res = await testProxyPreset({
          name: pubProxy.publicPresetName(countryLabel, candidate.host, candidate.port),
          type: 'socks5', host: candidate.host, port: candidate.port,
          username: '', password: '',
        }, { timeoutMs: 7000 });
        if (res && res.ok) {
          results.push({
            country: countryLabel, host: candidate.host, port: candidate.port,
            latencyMs: Number.isFinite(res.latencyMs) ? Math.round(res.latencyMs) : null,
            exitIp: res.ip || '',
          });
          sendPublicProxyProgress({
            jobId: job.id, phase: 'testing', country: countryLabel,
            tested, total: candidates.length, found: results,
            current: candidate.key,
          });
        }
      }
      const cancelled = job.cancelled;
      logApp('Public proxy search ' + countryLabel + ': tested ' + tested
        + '/' + candidates.length + ', ' + results.length + ' active'
        + (cancelled ? ' (cancelled)' : ''));
      sendPublicProxyProgress({
        jobId: job.id, phase: cancelled ? 'cancelled' : 'done',
        country: countryLabel, tested, total: candidates.length, found: results,
      });
      return {
        ok: true, country: countryLabel, tested,
        total: candidates.length, listed: parsed.length,
        cancelled, results,
      };
    } catch (e) {
      const error = e && e.message ? e.message : String(e);
      sendPublicProxyProgress({
        jobId: job.id, phase: 'error', country: countryLabel,
        tested: 0, total: 0, found: results, error,
      });
      return { ok: false, code: 'fetch-failed', error, results };
    } finally {
      if (publicProxyJob === job) publicProxyJob = null;
    }
  });

  // Test every visible built-in public preset, sequentially, and
  // persist each result on the preset (lastTestOk/latency/exit IP).
  ipcMain.handle('public-proxy-test-all', async () => {
    if (publicProxyJob) return { ok: false, code: 'busy', error: 'search already running' };
    const job = { id: Date.now().toString(36), cancelled: false };
    publicProxyJob = job;
    try {
      const builtins = store.proxy.presets.filter((p) => p.builtin);
      const results = [];
      let tested = 0;
      for (const preset of builtins) {
        if (job.cancelled) break;
        tested += 1;
        sendPublicProxyProgress({
          jobId: job.id, phase: 'testing-builtins', tested,
          total: builtins.length, found: results, current: preset.name,
        });
        const res = await testProxyPreset(preset, { timeoutMs: 7000 });
        recordPresetTest(preset.id, res);
        results.push({
          presetId: preset.id, name: preset.name, ok: !!res.ok,
          latencyMs: res.ok && Number.isFinite(res.latencyMs) ? Math.round(res.latencyMs) : null,
          exitIp: res.ok ? (res.ip || '') : '',
          error: res.ok ? '' : (res.error || res.code || '?'),
        });
      }
      sendPublicProxyProgress({
        jobId: job.id, phase: job.cancelled ? 'cancelled' : 'done-builtins',
        tested, total: builtins.length, found: results,
      });
      return { ok: true, cancelled: job.cancelled, results };
    } finally {
      if (publicProxyJob === job) publicProxyJob = null;
    }
  });

  // Save a found public proxy as a normal preset, then either
  // activate it globally ('global') or add it as a pool node ('pool').
  ipcMain.handle('public-proxy-use', async (_e, payload) => {
    const candidate = pubProxy.parseCandidate(
      payload && payload.host && payload.port
        ? String(payload.host) + ':' + String(payload.port) : '');
    if (!candidate) return { ok: false, code: 'invalid-candidate', error: 'invalid proxy' };
    const countryLabel = String((payload && payload.country) || '')
      .toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8) || 'PUB';
    let preset = store.proxy.presets.find((p) => p.type === 'socks5'
      && p.host === candidate.host && p.port === candidate.port);
    if (!preset) {
      preset = normalizeProxyPreset({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        name: pubProxy.publicPresetName(countryLabel, candidate.host, candidate.port),
        type: 'socks5', host: candidate.host, port: candidate.port,
        username: '', password: '', public: true, country: countryLabel,
      });
      store.proxy.presets.push(preset);
    }
    if (payload && Number.isFinite(payload.latencyMs)) {
      preset.lastLatencyMs = Math.round(payload.latencyMs);
      preset.lastExitIp = typeof payload.exitIp === 'string' ? payload.exitIp.slice(0, 64) : '';
      preset.lastTestedAt = new Date().toISOString();
      preset.lastTestOk = true;
    }
    if (payload && payload.mode === 'pool') {
      const pool = (store.proxyPools || []).find((p) => p.id === payload.poolId);
      if (!pool) {
        saveStore(); sendState();
        return { ok: false, code: 'pool-not-found', error: 'Pool not found', preset };
      }
      pool.nodePresetIds = [...new Set([...(pool.nodePresetIds || []), preset.id])].slice(0, 50);
      if (!pool.nodePresetId) pool.nodePresetId = preset.id;
      saveStore();
      await applyProxyEverywhere();
      sendState();
      logApp('Public proxy added to pool ' + pool.name + ': ' + preset.name);
      return {
        ok: true, mode: 'pool', preset,
        activeId: store.proxy.activeId, presets: store.proxy.presets,
      };
    }
    const previousId = store.proxy.activeId;
    store.proxy.activeId = preset.id;
    saveStore();
    const applied = await applyProxyEverywhere();
    if (applied.globalError) {
      const e = applied.globalError;
      store.proxy.activeId = previousId;
      saveStore();
      await applyProxyEverywhere();
      sendState();
      return {
        ok: false, code: 'activate-failed',
        error: e && e.message ? e.message : String(e),
        preset, activeId: store.proxy.activeId, presets: store.proxy.presets,
      };
    }
    reloadAllViews();
    sendState();
    logApp('Public proxy activated: ' + preset.name);
    return {
      ok: true, mode: 'global', preset,
      activeId: store.proxy.activeId, presets: store.proxy.presets,
    };
  });

  // ---- Shell settings (appearance / desktop control / MCP) ----
  ipcMain.handle('save-shell', (_e, partial) => {
    ensureShell();
    if (partial && typeof partial === 'object') {
      const next = { ...store.shell };
      for (const key of ['hiddenTabs', 'accent', 'density',
        'frosted', 'reduceMotion', 'performance', 'mcpServers',
        'paletteRecent', 'lastTab']) {
        if (key in partial) next[key] = partial[key];
      }
      if (partial.desktopControl && typeof partial.desktopControl === 'object') {
        next.desktopControl = { ...store.shell.desktopControl, ...partial.desktopControl };
      }
      store.shell = normalizeShell(next);
      saveStore();
      logApp('Shell settings saved');
      sendState();
    }
    return publicShell();
  });

  // ---- Built-in Brain (OpenAI-compatible provider) ----
  ipcMain.handle('brain-save', (_e, payload) => {
    ensureShell();
    const input = payload && typeof payload === 'object' ? payload : {};
    const brain = { ...store.shell.brain };
    if (typeof input.providerName === 'string') brain.providerName = input.providerName;
    if (typeof input.baseUrl === 'string') brain.baseUrl = input.baseUrl;
    if (typeof input.model === 'string') brain.model = input.model;
    if (typeof input.vision === 'boolean') brain.vision = input.vision;
    // The key is only replaced when a non-empty one is sent, so saving
    // other fields from a masked form can never wipe the stored key.
    if (typeof input.apiKey === 'string' && input.apiKey.trim()) {
      brain.apiKey = input.apiKey.trim();
    }
    store.shell = normalizeShell({ ...store.shell, brain });
    saveStore();
    logApp('Brain settings saved (provider: ' + store.shell.brain.providerName
      + ', model: ' + (store.shell.brain.model || '-') + ')');
    sendState();
    return publicShell().brain;
  });

  ipcMain.handle('brain-fetch-models', async () => {
    const baseUrl = brainBaseUrl();
    if (!baseUrl) return { ok: false, error: 'Brain base URL is not configured' };
    try {
      const upstream = await httpJsonRequest({
        method: 'GET', url: baseUrl + '/models',
        headers: brainHeaders(), timeoutMs: 15000,
      });
      if (upstream.status >= 400 || !upstream.json) {
        return { ok: false, error: upstreamErrorText(upstream.status, upstream.json, upstream.text) };
      }
      const list = Array.isArray(upstream.json.data) ? upstream.json.data
        : (Array.isArray(upstream.json.models) ? upstream.json.models : null);
      if (!list) return { ok: false, error: 'Unexpected /models response shape' };
      const models = list
        .map((entry) => (typeof entry === 'string' ? entry : entry && entry.id))
        .filter((id) => typeof id === 'string' && id);
      return { ok: true, models };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
  });

  ipcMain.handle('brain-chat', async (_e, payload) => {
    const prompt = payload && typeof payload.prompt === 'string' ? payload.prompt : '';
    const baseUrl = brainBaseUrl();
    const model = brainConfig().model;
    if (!baseUrl) return { ok: false, error: 'Brain base URL is not configured' };
    if (!model) return { ok: false, error: 'Brain model is not configured' };
    if (!prompt.trim()) return { ok: false, error: 'Prompt is empty' };
    try {
      const upstream = await httpJsonRequest({
        method: 'POST', url: baseUrl + '/chat/completions',
        headers: brainHeaders(), timeoutMs: 60000,
        body: { model, messages: [{ role: 'user', content: prompt }] },
      });
      if (upstream.status >= 400 || !upstream.json) {
        return { ok: false, error: upstreamErrorText(upstream.status, upstream.json, upstream.text) };
      }
      const text = chatCompletionText(upstream.json);
      if (text === null) return { ok: false, error: 'Unexpected chat completion response shape' };
      return { ok: true, text };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
  });

  // ---- MCP server probe (JSON-RPC initialize over HTTP) ----
  ipcMain.handle('mcp-test', async (_e, payload) => {
    const url = payload && typeof payload.url === 'string' ? payload.url.trim() : '';
    if (!url) return { ok: false, error: 'MCP server URL is required' };
    try {
      const upstream = await httpJsonRequest({
        method: 'POST', url, timeoutMs: 10000,
        headers: { Accept: 'application/json, text/event-stream' },
        body: {
          jsonrpc: '2.0', id: 1, method: 'initialize',
          params: {
            protocolVersion: '2024-11-05',
            capabilities: {},
            clientInfo: { name: 'Omni Gate', version: '1.2.0' },
          },
        },
      });
      let json = upstream.json;
      if (!json && upstream.text) {
        // Streamable-HTTP MCP servers may answer with SSE frames.
        for (const line of upstream.text.split(/\r?\n/)) {
          if (!line.startsWith('data:')) continue;
          try {
            const parsed = JSON.parse(line.slice(5).trim());
            if (parsed && (parsed.result || parsed.error)) { json = parsed; break; }
          } catch { /* not a JSON frame */ }
        }
      }
      if (json && json.error) {
        const message = (json.error && json.error.message) || 'MCP initialize failed';
        return { ok: false, error: String(message) };
      }
      if (upstream.status >= 400) {
        return { ok: false, error: upstreamErrorText(upstream.status, json, upstream.text) };
      }
      if (!json || !json.result) {
        return { ok: false, error: 'Invalid MCP initialize response' };
      }
      return { ok: true, serverInfo: json.result.serverInfo || null };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
  });

  // ---- Local API gateway ----
  ipcMain.handle('gateway-set', async (_e, payload) => {
    ensureShell();
    const input = payload && typeof payload === 'object' ? payload : {};
    const enabled = input.enabled === true;
    const wantedPort = Number.isInteger(Number(input.port))
      && Number(input.port) >= 1024 && Number(input.port) <= 65535
      ? Number(input.port) : store.shell.gateway.port;
    // A fresh token is generated only when first needed or on reset;
    // the full token leaves main ONLY in this response, in that case.
    let newToken = null;
    if (input.resetToken === true || (enabled && !store.shell.gateway.token)) {
      newToken = 'og-' + crypto.randomBytes(24).toString('hex');
      store.shell.gateway.token = newToken;
    }
    store.shell.gateway.port = wantedPort;
    store.shell = normalizeShell(store.shell);
    saveStore();
    if (!enabled) {
      const wasRunning = gatewayRunning();
      await stopGateway();
      if (wasRunning) logApp('Gateway stopped');
      sendState();
      return { ok: true, running: false, port: wantedPort, token: newToken };
    }
    if (gatewayRunning() && gatewayRunningPort === wantedPort) {
      if (newToken) logApp('Gateway token reset');
      sendState();
      return { ok: true, running: true, port: wantedPort, token: newToken };
    }
    if (gatewayRunning()) await stopGateway();
    const started = await startGateway(wantedPort);
    if (!started.ok) {
      logApp('Gateway failed to start on port ' + wantedPort + ': ' + started.error);
      sendState();
      return { ok: false, running: false, port: wantedPort, token: newToken, error: started.error };
    }
    logApp('Gateway started on 127.0.0.1:' + wantedPort);
    sendState();
    return { ok: true, running: true, port: wantedPort, token: newToken };
  });

  ipcMain.handle('gateway-status', () => {
    ensureShell();
    return {
      running: gatewayRunning(),
      port: gatewayRunning() ? gatewayRunningPort : store.shell.gateway.port,
      hasToken: !!store.shell.gateway.token,
    };
  });

  // ---- Proxy pools ----
  // Snapshot of effective preset ids, to reload only accounts whose
  // route actually changed (same idea as update-account).
  const effectivePresetIds = (accountIds) => {
    const map = new Map();
    for (const id of accountIds) {
      const account = store.accounts.find((a) => a.id === id);
      const preset = account ? effectivePresetForAccount(account) : null;
      map.set(id, preset ? preset.id : null);
    }
    return map;
  };
  const reloadChangedAccounts = (before, accountIds) => {
    const after = effectivePresetIds(accountIds);
    for (const id of accountIds) {
      if (before.get(id) !== after.get(id)) {
        const view = views.get(id);
        if (view) view.webContents.reload();
      }
    }
  };

  ipcMain.handle('pool-save', async (_e, input) => {
    ensureShell();
    const data = input && typeof input === 'object' ? input : {};
    const name = typeof data.name === 'string' ? data.name.trim().slice(0, 60) : '';
    if (!name) return { ok: false, error: 'Pool name is required' };
    let nodePresetId = null;
    if (data.nodePresetId !== null && data.nodePresetId !== undefined && data.nodePresetId !== '') {
      if (!store.proxy.presets.some((p) => p.id === data.nodePresetId)) {
        return { ok: false, error: 'Proxy preset not found' };
      }
      nodePresetId = data.nodePresetId;
    }
    const nodePresetIds = [...new Set([
      ...(Array.isArray(data.nodePresetIds) ? data.nodePresetIds : []),
      ...(nodePresetId ? [nodePresetId] : []),
    ])];
    for (const pid of nodePresetIds) {
      if (!store.proxy.presets.some((p) => p.id === pid)) {
        return { ok: false, error: 'Proxy preset not found' };
      }
    }
    if (!nodePresetId && nodePresetIds.length) nodePresetId = nodePresetIds[0];
    const autoFastest = data.autoFastest === true;
    const accountIds = [...new Set(Array.isArray(data.accountIds) ? data.accountIds : [])];
    for (const accountId of accountIds) {
      const account = store.accounts.find((a) => a.id === accountId);
      if (!account || account.deletedAt) {
        return { ok: false, error: 'Account not found: ' + accountId };
      }
    }
    const existing = typeof data.id === 'string' && data.id
      ? store.proxyPools.find((p) => p.id === data.id) : null;
    const affected = [...new Set([
      ...(existing ? existing.accountIds : []),
      ...accountIds,
      ...store.proxyPools
        .filter((p) => p !== existing)
        .flatMap((p) => p.accountIds.filter((id) => accountIds.includes(id))),
    ])];
    const before = effectivePresetIds(affected);
    const poolsBefore = JSON.parse(JSON.stringify(store.proxyPools));
    // One account lives in at most one pool.
    for (const pool of store.proxyPools) {
      if (pool !== existing) {
        pool.accountIds = pool.accountIds.filter((id) => !accountIds.includes(id));
      }
    }
    let pool = existing;
    if (pool) {
      pool.name = name;
      pool.tz = typeof data.tz === 'string' ? data.tz.trim().slice(0, 64) : pool.tz;
      pool.nodePresetId = nodePresetId;
      pool.nodePresetIds = nodePresetIds;
      pool.autoFastest = autoFastest;
      pool.accountIds = accountIds;
    } else {
      pool = {
        id: typeof data.id === 'string' && data.id ? data.id : crypto.randomUUID(),
        name,
        tz: typeof data.tz === 'string' ? data.tz.trim().slice(0, 64) : '',
        nodePresetId,
        nodePresetIds,
        autoFastest,
        accountIds,
      };
      store.proxyPools.push(pool);
    }
    saveStore();
    const applied = await applyProxyEverywhere();
    // If the pool's preset cannot start, revert the whole pool change
    // instead of silently dropping its accounts to a direct route.
    const failed = affected
      .map((id) => store.accounts.find((a) => a.id === id))
      .map((account) => (account ? effectivePresetForAccount(account) : null))
      .find((preset) => preset && applied.errors.has(preset.id));
    if (failed) {
      const e = applied.errors.get(failed.id);
      store.proxyPools = poolsBefore;
      saveStore();
      await applyProxyEverywhere();
      logApp('Proxy pool save reverted (preset failed to start): ' + name);
      sendState();
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
    reloadChangedAccounts(before, affected);
    logApp('Proxy pool saved: ' + name + ' (' + accountIds.length + ' account(s))');
    sendState();
    return { ok: true, pool: { ...pool, accountIds: [...pool.accountIds], nodePresetIds: [...pool.nodePresetIds] } };
  });

  ipcMain.handle('pool-delete', async (_e, payload) => {
    ensureShell();
    const id = payload && typeof payload.id === 'string' ? payload.id : null;
    const pool = store.proxyPools.find((p) => p.id === id);
    if (!pool) return { ok: false, error: 'Pool not found' };
    const affected = [...pool.accountIds];
    const before = effectivePresetIds(affected);
    store.proxyPools = store.proxyPools.filter((p) => p.id !== id);
    saveStore();
    await applyProxyEverywhere();
    reloadChangedAccounts(before, affected);
    logApp('Proxy pool deleted: ' + pool.name);
    sendState();
    return { ok: true };
  });

  // ---- Creative projects ----
  ipcMain.handle('creative-save', (_e, payload) => {
    ensureShell();
    const input = payload && payload.project && typeof payload.project === 'object'
      ? payload.project : payload;
    if (!input || typeof input !== 'object') {
      return { ok: false, error: 'Project is required' };
    }
    const project = normalizeCreativeProject({ ...input, updatedAt: nowIso() });
    const idx = store.shell.creativeProjects.findIndex((p) => p.id === project.id);
    if (idx >= 0) store.shell.creativeProjects[idx] = project;
    else store.shell.creativeProjects.push(project);
    saveStore();
    logApp('Creative project saved: ' + project.name);
    sendState();
    return { ok: true, project };
  });

  ipcMain.handle('creative-delete', (_e, payload) => {
    ensureShell();
    const id = payload && typeof payload.id === 'string' ? payload.id : null;
    const before = store.shell.creativeProjects.length;
    store.shell.creativeProjects = store.shell.creativeProjects.filter((p) => p.id !== id);
    if (store.shell.creativeProjects.length !== before) {
      saveStore();
      logApp('Creative project deleted');
      sendState();
    }
    return { ok: true };
  });

  // Run a Creative Studio prompt block on a registered Muse account
  // view; progress stages arrive on 'creative-muse-progress'.
  ipcMain.handle('creative-muse-run', async (_e, payload) => {
    const runId = payload && typeof payload.runId === 'string' && payload.runId
      ? payload.runId : crypto.randomUUID();
    const accountId = payload && typeof payload.accountId === 'string'
      ? payload.accountId : '';
    const prompt = payload && typeof payload.prompt === 'string' ? payload.prompt : '';
    const res = await runCreativeMusePrompt({ runId, accountId, prompt });
    logApp('Creative prompt via Muse account: '
      + (res.ok ? 'done' : 'failed (' + (res.code || 'failed') + ')'));
    return { ...res, runId };
  });

  ipcMain.handle('creative-muse-cancel', (_e, payload) => {
    const runId = payload && typeof payload.runId === 'string' ? payload.runId : '';
    const run = creativeMuseRuns.get(runId);
    if (run) run.cancelled = true;
    return { ok: !!run };
  });

  // ---- Split view ----
  ipcMain.handle('set-split', async (_e, payload) => {
    ensureShell();
    const input = payload && typeof payload === 'object' ? payload : {};
    const resolveSide = (id) => {
      if (id === null || id === undefined || id === '') return { id: null, account: null };
      const account = store.accounts.find((a) => a.id === id);
      if (!account || account.deletedAt) return null;
      return { id, account };
    };
    const left = resolveSide(input.leftId);
    const right = resolveSide(input.rightId);
    if (!left || !right) return { ok: false, error: 'Account not found' };
    const ratio = Number(input.ratio);
    store.shell.split = {
      leftId: left.id,
      rightId: right.id,
      ratio: Number.isFinite(ratio)
        ? Math.min(0.8, Math.max(0.2, ratio)) : store.shell.split.ratio,
    };
    store.shell.lastTab = 'split';
    saveStore();
    mainView = 'split';
    for (const side of [left, right]) {
      if (!side.account || !mainWindow) continue;
      getOrCreateView(side.account);
      viewLastUsed.set(side.account.id, Date.now());
      await applyProxyToAccount(side.account);
    }
    layoutViews();
    logApp('Split view set (ratio ' + store.shell.split.ratio + ')');
    sendState();
    return { ok: true, split: { ...store.shell.split } };
  });

  // ---- Misc shell actions ----
  ipcMain.handle('open-data-folder', async () => {
    const error = await shell.openPath(app.getPath('userData'));
    return error ? { ok: false, error } : { ok: true };
  });

  // ---- Real self-update (GitHub Releases) ----
  ipcMain.handle('check-update', async () => {
    const res = await updater.checkForUpdate(app.getVersion());
    lastUpdateCheck = res;
    sendUpdateStatus(res);
    return res;
  });
  ipcMain.handle('download-update', async () => {
    if (updateDownloading) return { ok: false, error: 'busy' };
    const info = lastUpdateCheck && lastUpdateCheck.updateAvailable
      ? lastUpdateCheck : await updater.checkForUpdate(app.getVersion());
    lastUpdateCheck = info;
    if (!info.ok) return { ok: false, error: info.error || 'check-failed' };
    if (!info.updateAvailable) return { ok: false, error: 'up-to-date', latest: info.latest };
    if (!info.asset) return { ok: false, error: 'no-asset', latest: info.latest };
    updateDownloading = true;
    try {
      const exePath = process.env.PORTABLE_EXECUTABLE_FILE
        || (app.isPackaged ? app.getPath('exe') : '');
      const exeDir = exePath ? path.dirname(exePath) : '';
      const canInstallInPlace = !!(exePath && exeDir && updater.dirWritable(exeDir));
      const targetDir = canInstallInPlace ? exeDir : app.getPath('downloads');
      const newPath = path.join(targetDir,
        canInstallInPlace ? 'Omni-Gate-Portable.new.exe' : 'Omni-Gate-Portable.exe');
      sendUpdateStatus({ phase: 'downloading', latest: info.latest, percent: 0 });
      const got = await updater.downloadAsset(info.asset, newPath, (pr) => {
        sendUpdateStatus({ phase: 'downloading', latest: info.latest, ...pr });
      });
      logApp('Update ' + info.latest + ' downloaded (' + got.size + ' bytes, sha256 '
        + got.sha256.slice(0, 12) + ') to ' + newPath);
      if (!canInstallInPlace) {
        shell.showItemInFolder(newPath);
        sendUpdateStatus({ phase: 'downloaded-manual', latest: info.latest, path: newPath });
        return { ok: true, installed: false, path: newPath, latest: info.latest,
          reason: exePath ? 'folder-not-writable' : 'dev-build' };
      }
      sendUpdateStatus({ phase: 'installing', latest: info.latest });
      updater.spawnInstallHelper(process.pid, newPath, exePath, app.getPath('userData'));
      setTimeout(() => { appQuitting = true; app.quit(); }, 600);
      return { ok: true, installed: true, latest: info.latest };
    } catch (e) {
      const error = (e && (e.code || e.message)) || 'download-failed';
      logApp('Update download failed: ' + error);
      sendUpdateStatus({ phase: 'error', error });
      return { ok: false, error };
    } finally {
      updateDownloading = false;
    }
  });

  // Export arbitrary JSON/text. filePath is only passed by tests; the UI
  // always goes through the save dialog (same pattern as export-note).
  ipcMain.handle('export-json', async (_e, payload) => {
    const input = payload && typeof payload === 'object' ? payload : {};
    if (input.content === undefined || input.content === null) {
      return { ok: false, error: 'Nothing to export' };
    }
    const content = typeof input.content === 'string'
      ? input.content : JSON.stringify(input.content, null, 2);
    let target = typeof input.filePath === 'string' && input.filePath ? input.filePath : null;
    if (!target) {
      const safe = String(input.name || 'export')
        .replace(/[\\/:*?"<>|]/g, '-').slice(0, 60) || 'export';
      const isMd = safe.toLowerCase().endsWith('.md');
      const result = await dialog.showSaveDialog(mainWindow, {
        defaultPath: safe.endsWith('.json') || isMd ? safe : safe + '.json',
        filters: isMd
          ? [{ name: 'Markdown', extensions: ['md'] }]
          : [{ name: 'JSON', extensions: ['json'] }],
      });
      if (result.canceled || !result.filePath) return { ok: false, code: 'cancelled' };
      target = result.filePath;
    }
    try {
      fs.writeFileSync(target, content, 'utf8');
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
    return { ok: true, path: target };
  });
}

// ---------- Tray + UI scale ----------
let tray = null;
let appQuitting = false;
app.on('before-quit', () => { appQuitting = true; });

function updateTray() {
  const enabled = store.settings && store.settings.trayMinimize;
  if (enabled && !tray) {
    try {
      const icon = nativeImage.createFromPath(path.join(__dirname, 'logo.png'))
        .resize({ width: 16, height: 16 });
      tray = new Tray(icon);
      tray.setToolTip('Omni Gate');
      tray.setContextMenu(Menu.buildFromTemplate([
        {
          label: t(store.locale, 'tray.open'),
          click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } },
        },
        { label: t(store.locale, 'tray.quit'), click: () => app.quit() },
      ]));
      tray.on('click', () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } });
    } catch (e) {
      console.error('Tray unavailable:', e);
      tray = null;
    }
  } else if (!enabled && tray) {
    tray.destroy();
    tray = null;
  }
}

// UI scale applies to the app chrome (sidebar/toolbar/pages) via the
// main window zoom; account views keep their own per-account zoom. The
// renderer reports scaled sidebar/toolbar sizes for view bounds.
function applyUiScale() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.setZoomFactor((store.settings.uiScale || 100) / 100);
  }
}

// ---------- Boot ----------
function createWindow() {
  const savedWin = normalizeWindowState(store.windowState);
  mainWindow = new BrowserWindow({
    width: savedWin ? savedWin.width : 1320,
    height: savedWin ? savedWin.height : 840,
    ...(savedWin && Number.isFinite(savedWin.x) ? { x: savedWin.x, y: savedWin.y } : {}),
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
  if (savedWin && savedWin.maximized) mainWindow.maximize();
  let winSaveTimer = null;
  const persistWindowState = () => {
    clearTimeout(winSaveTimer);
    winSaveTimer = setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      const bounds = mainWindow.isMaximized()
        ? (store.windowState || mainWindow.getBounds())
        : mainWindow.getBounds();
      store.windowState = normalizeWindowState({
        ...bounds, maximized: mainWindow.isMaximized(),
      });
      saveStore();
    }, 250);
  };
  mainWindow.on('resize', persistWindowState);
  mainWindow.on('move', persistWindowState);
  mainWindow.on('maximize', persistWindowState);
  mainWindow.on('unmaximize', persistWindowState);
  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.webContents.once('did-finish-load', applyUiScale);
  mainWindow.on('close', (event) => {
    if (!appQuitting && store.settings && store.settings.trayMinimize && tray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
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
  const bootApplied = await applyProxyEverywhere();
  if (bootApplied.globalError) {
    console.error('Active proxy failed at boot, falling back to direct:', bootApplied.globalError);
    store.proxy.activeId = null;
    saveStore();
    await applyProxyEverywhere();
  }
  applyUiScale();
  updateTray();
  const bootTab = ensureShell().lastTab || 'accounts';
  mainView = { accounts: 'account', proxies: 'proxies', notes: 'notebook',
    split: 'split', creative: 'creative' }[bootTab] || 'account';
  createWindow();
  setTimeout(autoCheckUpdate, 12000);
  setInterval(autoCheckUpdate, 6 * 60 * 60 * 1000);
  if (mainView === 'split') {
    const split = ensureShell().split || {};
    for (const id of [split.leftId, split.rightId]) {
      const account = id && store.accounts.find((a) => a.id === id);
      if (account && isVisibleAccount(account)) getOrCreateView(account);
    }
    layoutViews();
  }
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
