'use strict';

const { app, BrowserWindow, WebContentsView, session, ipcMain, shell, Menu, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { SERVICES, serviceById, hostAllowed } = require('./services');
const {
  ensureSyncFields, buildSyncPayload, validateSyncPayload, mergeSyncPayload,
  newSyncId, nowIso, customServiceKey, isCustomServiceKey,
} = require('./sync');

const SIDEBAR_W = 304; // sama dengan lebar CSS #sidebar di index.html
const TOOLBAR_H = 52;

// ---------- Penyimpanan sederhana (JSON di userData) ----------
function storePath() {
  return path.join(app.getPath('userData'), 'multi-ai-akun.json');
}
function loadStore() {
  try {
    const raw = fs.readFileSync(storePath(), 'utf8');
    const data = JSON.parse(raw);
    if (data && Array.isArray(data.accounts)) {
      // Migrasi sync v1 (docs/SYNC.md §8): beri syncId/updatedAt/deletedAt
      // pada akun/layanan lama, tanpa mengubah id lokal / partisi.
      if (!Array.isArray(data.customServices)) data.customServices = [];
      if (!data.zoomByAccount || typeof data.zoomByAccount !== 'object') data.zoomByAccount = {};
      if (ensureSyncFields(data)) writeStoreFile(data);
      return data;
    }
  } catch { /* file belum ada / rusak -> mulai baru */ }
  return { accounts: [], customServices: [], activeAccountId: null, theme: 'dark', zoomByAccount: {} };
}
let store = { accounts: [], customServices: [], activeAccountId: null, theme: 'dark', zoomByAccount: {} };
function writeStoreFile(data) {
  try {
    fs.mkdirSync(path.dirname(storePath()), { recursive: true });
    fs.writeFileSync(storePath(), JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {
    console.error('Gagal menyimpan data:', e);
  }
}
function saveStore() {
  writeStoreFile(store);
}

// Layanan custom disimpan di store.customServices:
// { id: "custom-<syncId>", syncId, name, url, color, updatedAt, deletedAt }.
// Akun custom menyimpan serviceId "custom-<syncId>" + serviceSyncId.
function serviceForAccount(account) {
  if (isCustomServiceKey(account.serviceId)) {
    const syncId = account.serviceId.slice('custom-'.length);
    const custom = (store.customServices || []).find(
      (s) => s.syncId === syncId && !s.deletedAt,
    );
    if (custom) {
      let host = '';
      try { host = new URL(custom.url).hostname; } catch { /* url tidak valid */ }
      return {
        id: customServiceKey(syncId),
        name: custom.name,
        home: custom.url,
        color: custom.color,
        domains: host ? [host] : [],
      };
    }
    // Layanan custom tidak ketemu (mis. terhapus): fallback bawaan.
    return serviceById(account.serviceId);
  }
  return serviceById(account.serviceId);
}

function partitionFor(account) {
  return `persist:ai-${account.serviceId}-${account.id}`;
}

// ---------- Denylist tracker ----------
// Host beacon/pixel iklan yang muncul selama alur login (Floodlight,
// Snap Pixel, FB Pixel, dsb.). Host ini TIDAK PERNAH dibuka di mana pun:
// tidak di dalam aplikasi, tidak juga di browser bawaan. Cek denylist ini
// selalu paling pertama di semua penjaga navigasi/popup, dan juga
// diblokir di level jaringan per partisi sesi.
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

// Blokir request tracker di level jaringan, sekali per partisi sesi.
const trackerGuardedPartitions = new Set();
function installTrackerBlocker(ses, partition) {
  if (trackerGuardedPartitions.has(partition)) return;
  trackerGuardedPartitions.add(partition);
  ses.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, callback) => {
    callback({ cancel: isTrackerUrl(details.url) });
  });
}

// ---------- Jendela utama & view per akun ----------
let mainWindow = null;
const views = new Map(); // accountId -> WebContentsView (tetap hidup di latar)
const popupWindows = new Set(); // BrowserWindow popup (login/OAuth) — bukan view akun

// URL yang jelas-jelas file download (bukan halaman): .exe, .apk, .zip, dsb.
// Link seperti ini kalau dibuka sebagai popup hanya tampil putih kosong,
// karena responsnya bukan HTML — jadi harus diunduh langsung tanpa jendela.
const DOWNLOAD_EXTS = ['.exe', '.apk', '.msi', '.dmg', '.pkg', '.zip', '.tar.gz',
  '.tgz', '.7z', '.rar', '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.mp3', '.mp4', '.png', '.jpg', '.jpeg', '.gif', '.webp'];
function isDownloadUrl(urlString) {
  let path = '';
  try { path = new URL(urlString).pathname.toLowerCase(); } catch { return false; }
  return DOWNLOAD_EXTS.some((ext) => path.endsWith(ext));
}
// Modal di DOM jendela utama tidak bisa tampil di atas WebContentsView
// (view native selalu di atas konten DOM), jadi selama ada modal terbuka
// view akun aktif disembunyikan sementara — isinya tetap hidup di latar,
// hanya tidak terlihat. Lihat ipc 'modal-open' di registerIpc().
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

// State yang dikirim ke renderer: tombstone (deletedAt non-null) TIDAK
// tampil, dan layanan custom aktif ikut sebagai layanan.
function publicState() {
  const customServices = (store.customServices || []).filter((s) => !s.deletedAt);
  return {
    accounts: store.accounts.filter((a) => !a.deletedAt),
    activeAccountId: store.activeAccountId,
    theme: store.theme,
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

// ---------- Zoom tampilan akun ----------
// Halaman login / layanan sering terasa terlalu besar — zoom per akun
// (langkah 10%, 50%–200%) disimpan di store supaya sekali diatur tetap
// begitu tiap pindah akun / buka lagi aplikasi. Default 100%.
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

// Urutan akun yang tampil di renderer (filter "Semua"): favorit dulu di
// band "Saklar utama", lalu per layanan dalam urutan state.services,
// akun non-favorit saja — sama persis dengan penomoran badge di
// renderer.js. Dipakai Ctrl+1-9 supaya nomor yang ditekan sama dengan
// nomor badge yang tampil. Akun yang layanannya tidak ada di daftar
// layanan (mis. layanan custom terhapus) tidak tampil di renderer,
// jadi tidak mendapat nomor di sini.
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
    // Jangan pindah akun di tengah modal terbuka (view sedang disembunyikan).
    if (modalOpen) return;
    if (!(input.control || input.meta)) return;
    // Zoom akun aktif: Ctrl+= / Ctrl+- / Ctrl+0 — jalan juga saat fokus
    // sedang di halaman login akun, bukan cuma di sidebar.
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
      // Urutan yang sama dengan daftar yang tampil (tombstone disembunyikan).
      const target = visibleAccountOrder()[n - 1];
      if (target) {
        switchAccount(target.id);
        event.preventDefault();
      }
    }
  });
}

const wiredWebContents = new Set(); // id webContents yang sudah dipasangi penjaga

function wireWebContents(wc, account) {
  if (wiredWebContents.has(wc.id)) return;
  wiredWebContents.add(wc.id);
  wc.on('destroyed', () => wiredWebContents.delete(wc.id));

  const service = serviceForAccount(account);
  const ses = session.fromPartition(partitionFor(account));
  installTrackerBlocker(ses, partitionFor(account));

  wc.setWindowOpenHandler(({ url }) => {
    // Tracker: tolak diam-diam, jangan pernah diteruskan ke browser bawaan.
    if (isTrackerUrl(url)) return { action: 'deny' };
    // Link file download (mis. .exe dari muse.ai): unduh langsung lewat sesi
    // akun, tanpa membuka jendela popup. Popup untuk URL download hanya
    // tampil putih kosong — itu yang terjadi saat link exe diklik di chat.
    if (hostAllowed(service, url) && isDownloadUrl(url)) {
      ses.downloadURL(url);
      return { action: 'deny' };
    }
    if (hostAllowed(service, url)) {
      // Popup login dsb. dibuka sebagai jendela sungguhan dengan sesi akun yang sama,
      // supaya alur login (OAuth) tidak putus. Jendela popup itu sendiri ikut
      // terpasangi penjaga yang sama lewat handler 'web-contents-created'.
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
    // Popup di luar allowlist: tolak diam-diam. Tidak ada openExternal di sini —
    // beacon iklan tidak boleh lagi menyembulkan tab di browser bawaan.
    return { action: 'deny' };
  });

  const guardNavigation = (event, url) => {
    // Tracker & domain di luar allowlist: cegah diam-diam di tempat,
    // jangan pernah diteruskan ke browser bawaan.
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

// Semua webContents baru (termasuk jendela popup login yang diizinkan,
// mis. Facebook/OAuth) ikut dipasangi penjaga yang sama, supaya popup
// tidak bisa meloloskan popup/redirect turunannya keluar aplikasi.
// Akun pemilik dikenali dari partisi sesinya.
app.on('web-contents-created', (_event, wc) => {
  if (wiredWebContents.has(wc.id)) return;
  if (mainWindow && !mainWindow.isDestroyed() && wc === mainWindow.webContents) return;
  const account = store.accounts.find(
    (a) => wc.session === session.fromPartition(partitionFor(a)),
  );
  if (account) wireWebContents(wc, account);
  // Jendela popup (bukan view akun): catat supaya bisa ditutup saat
  // download dimulai dari dalamnya — lihat handler will-download.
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

  // Unduhan masuk ke folder Downloads pengguna.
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
    // Beri tahu renderer supaya ada umpan balik yang jujur: nama file,
    // progres, dan hasil akhirnya — jangan diam-diam mengunduh di latar
    // sementara pengguna hanya melihat jendela kosong / tidak terjadi apa-apa.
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
    // Kalau download dipicu dari jendela popup, tutup popup itu — jendela
    // tersebut hanya akan tampil putih kosong karena download bukan halaman.
    // Download tetap berjalan karena sesi akunnya tetap hidup.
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

// ---------- IPC dari sidebar ----------
// Tutup view + bersihkan sesi satu akun. Dipakai delete-account (soft-delete)
// dan import-sync (akun yang jadi tombstone karena merge).
async function purgeAccountViewAndSession(account) {
  const view = views.get(account.id);
  if (view) {
    try { mainWindow.contentView.removeChildView(view); } catch { /* abaikan */ }
    try { view.webContents.close(); } catch { /* abaikan */ }
    views.delete(account.id);
  }
  try {
    const ses = session.fromPartition(partitionFor(account));
    await ses.clearStorageData();
    await ses.clearCache();
    await ses.clearAuthCache();
    await ses.clearHostResolverCache();
  } catch (e) {
    console.error('Gagal membersihkan sesi akun:', e);
  }
}

// Bila akun aktif sudah tombstone (dihapus / kalah merge), pindah ke akun
// aktif lain yang masih ada; kembalikan true bila akun aktif berubah.
function ensureActiveAccount() {
  const active = store.accounts.find((a) => a.id === store.activeAccountId);
  if (active && !active.deletedAt) return false;
  const next = store.accounts.find((a) => !a.deletedAt);
  store.activeAccountId = next ? next.id : null;
  if (next) getOrCreateView(next);
  return true;
}

function registerIpc() {
  ipcMain.handle('get-state', () => publicState());

  // Sembunyikan / tampilkan lagi view akun aktif selama modal DOM terbuka.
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
      name: (name || '').trim() || 'Akun',
      // Field opsional lintas platform (SYNC.md §3): tidak ditampilkan di
      // UI Windows, tapi disimpan supaya tidak hilang saat round-trip.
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
    // Akun tombstone tidak tampil di UI, jadi rename terhadapnya diabaikan.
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
    // SOFT-DELETE (SYNC.md §6 aturan 9): akun tetap di store sebagai
    // tombstone supaya penghapusannya ikut ter-export ke device lain.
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
      if (result.canceled || !result.filePath) return { ok: false, error: 'Dibatalkan' };
      const payload = buildSyncPayload(store, 'windows');
      fs.writeFileSync(result.filePath, JSON.stringify(payload, null, 2), 'utf8');
      return { ok: true, path: result.filePath };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
  });

  ipcMain.handle('import-sync', async () => {
    try {
      const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile'],
        filters: [{ name: 'Omni-Gate Sync', extensions: ['json'] }],
      });
      if (result.canceled || !result.filePaths || !result.filePaths.length) {
        return { ok: false, error: 'Dibatalkan' };
      }
      const filePath = result.filePaths[0];
      if (fs.statSync(filePath).size > 1024 * 1024) {
        return { ok: false, error: 'File lebih dari 1 MB, ditolak.' };
      }
      let parsed;
      try {
        parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      } catch {
        return { ok: false, error: 'File bukan JSON yang valid.' };
      }
      const validation = validateSyncPayload(parsed);
      if (!validation.ok) {
        return { ok: false, error: 'File sync tidak valid: ' + validation.errors.join(' ') };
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
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
  });

  ipcMain.handle('switch-account', (_e, { id }) => switchAccount(id));

  ipcMain.handle('set-theme', (_e, { theme }) => {
    store.theme = theme === 'light' ? 'light' : 'dark';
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
        // SATU-SATUNYA shell.openExternal yang tersisa di aplikasi: aksi
        // eksplisit pengguna lewat tombol toolbar "buka di browser".
        const url = wc.getURL();
        if (url) shell.openExternal(url);
        break;
      }
      default:
        break;
    }
    sendNavState();
  });

  // Zoom tampilan akun aktif ('in' / 'out' / 'reset') — dipakai tombol
  // toolbar di renderer. Nilai tersimpan per akun, lihat setZoom().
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
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
