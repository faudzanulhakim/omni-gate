'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getState: () => ipcRenderer.invoke('get-state'),
  addAccount: (serviceId, name) => ipcRenderer.invoke('add-account', { serviceId, name }),
  renameAccount: (id, name) => ipcRenderer.invoke('rename-account', { id, name }),
  deleteAccount: (id) => ipcRenderer.invoke('delete-account', { id }),
  switchAccount: (id) => ipcRenderer.invoke('switch-account', { id }),
  setTheme: (theme) => ipcRenderer.invoke('set-theme', { theme }),
  setLocale: (locale) => ipcRenderer.invoke('set-locale', { locale }),
  exportSync: () => ipcRenderer.invoke('export-sync'),
  importSync: () => ipcRenderer.invoke('import-sync'),
  nav: (action) => ipcRenderer.invoke('nav', { action }),
  zoom: (action) => ipcRenderer.invoke('zoom', { action }),
  // Global proxy (one for all accounts): saved presets, one active.
  getProxy: () => ipcRenderer.invoke('get-proxy'),
  saveProxyPreset: (preset) => ipcRenderer.invoke('save-proxy-preset', preset),
  deleteProxyPreset: (id) => ipcRenderer.invoke('delete-proxy-preset', { id }),
  setActiveProxy: (id) => ipcRenderer.invoke('set-active-proxy', { id }),
  testProxy: (preset) => ipcRenderer.invoke('test-proxy', preset),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  warpConnect: () => ipcRenderer.invoke('warp-connect'),
  protonSetupOpen: () => ipcRenderer.invoke('proton-setup-open'),
  // Modals (add/rename/delete account) render in the main window DOM,
  // while the active account's WebContentsView is a native view that is always
  // ABOVE the DOM content — without hiding that view, an open modal
  // is invisible / unclickable. Main hides the view while a modal is open
  // and shows it again when the modal closes.
  modalOpen: (open) => ipcRenderer.invoke('modal-open', { open: !!open }),
  setSidebarWidth: (width, toolbar, bounds) => ipcRenderer.invoke('sidebar-width', { width, toolbar, bounds }),
  toggleFavorite: (id) => ipcRenderer.invoke('toggle-favorite', { id }),
  // Supporting features: right-area pages, settings, notebook,
  // per-account proxy, cookie import, encrypted backup, reorder.
  setMainView: (view) => ipcRenderer.invoke('set-main-view', { view }),
  setSettings: (partial) => ipcRenderer.invoke('set-settings', partial),
  pickDownloadDir: () => ipcRenderer.invoke('pick-download-dir'),
  refreshActive: () => ipcRenderer.invoke('refresh-active'),
  reorderAccounts: (orderedIds) => ipcRenderer.invoke('reorder-accounts', { orderedIds }),
  updateAccount: (payload) => ipcRenderer.invoke('update-account', payload),
  setAccountAvatar: (id, dataUrl) => ipcRenderer.invoke('set-account-avatar', { id, dataUrl }),
  removeAccountAvatar: (id) => ipcRenderer.invoke('remove-account-avatar', { id }),
  zoomAccount: (id, action) => ipcRenderer.invoke('zoom-account', { id, action }),
  saveNote: (note) => ipcRenderer.invoke('save-note', note),
  deleteNote: (id) => ipcRenderer.invoke('delete-note', { id }),
  exportNote: (id, filePath) => ipcRenderer.invoke('export-note', { id, filePath }),
  importCookies: (accountId, text) => ipcRenderer.invoke('import-cookies', { accountId, text }),
  accountCookieNames: (accountId) => ipcRenderer.invoke('account-cookie-names', { accountId }),
  exportBackup: (password, filePath) => ipcRenderer.invoke('export-backup', { password, filePath }),
  importBackup: (password, filePath) => ipcRenderer.invoke('import-backup', { password, filePath }),
  // Shell features: appearance, Built-in Brain, MCP probe,
  // local API gateway, proxy pools, creative projects, split view.
  // Secrets (brain apiKey, gateway token) never come back through
  // state; the gateway token is returned once by gatewaySet when it
  // is newly created/reset.
  saveShell: (partial) => ipcRenderer.invoke('save-shell', partial),
  brainSave: (payload) => ipcRenderer.invoke('brain-save', payload),
  brainFetchModels: () => ipcRenderer.invoke('brain-fetch-models'),
  brainChat: (payload) => ipcRenderer.invoke('brain-chat',
    typeof payload === 'string' ? { prompt: payload } : payload),
  mcpTest: (payload) => ipcRenderer.invoke('mcp-test',
    typeof payload === 'string' ? { url: payload } : payload),
  gatewaySet: (payload) => ipcRenderer.invoke('gateway-set', payload),
  gatewayStatus: () => ipcRenderer.invoke('gateway-status'),
  poolSave: (pool) => ipcRenderer.invoke('pool-save', pool),
  poolTestNodes: (poolId) => ipcRenderer.invoke('pool-test-nodes', { poolId }),
  // Public proxies: built-in presets + active-proxy finder. Progress
  // arrives on 'public-proxy-progress'; nothing auto-activates.
  publicProxySearch: (country) => ipcRenderer.invoke('public-proxy-search', { country }),
  publicProxyCancel: () => ipcRenderer.invoke('public-proxy-cancel'),
  publicProxyTestAll: () => ipcRenderer.invoke('public-proxy-test-all'),
  publicProxyUse: (payload) => ipcRenderer.invoke('public-proxy-use', payload),
  onPublicProxyProgress: (cb) => ipcRenderer.on('public-proxy-progress', (_e, data) => cb(data)),
  navAccount: (id, action) => ipcRenderer.invoke('nav-account', { id, action }),
  poolDelete: (payload) => ipcRenderer.invoke('pool-delete',
    typeof payload === 'string' ? { id: payload } : payload),
  creativeSave: (payload) => ipcRenderer.invoke('creative-save',
    payload && payload.project ? payload : { project: payload }),
  creativeDelete: (payload) => ipcRenderer.invoke('creative-delete',
    typeof payload === 'string' ? { id: payload } : payload),
  // Creative Studio prompt on a registered Muse account view.
  creativeMuseRun: (payload) => ipcRenderer.invoke('creative-muse-run', payload),
  creativeMuseCancel: (runId) => ipcRenderer.invoke('creative-muse-cancel', { runId }),
  onCreativeMuseProgress: (cb) => ipcRenderer.on('creative-muse-progress', (_e, data) => cb(data)),
  setSplit: (payload) => ipcRenderer.invoke('set-split', payload),
  openDataFolder: () => ipcRenderer.invoke('open-data-folder'),
  checkUpdate: () => ipcRenderer.invoke('check-update'),
  downloadUpdate: () => ipcRenderer.invoke('download-update'),
  onUpdateStatus: (cb) => ipcRenderer.on('update-status', (_e, data) => cb(data)),
  exportJson: (payload) => ipcRenderer.invoke('export-json', payload),
  onState: (cb) => ipcRenderer.on('state-changed', (_e, state) => cb(state)),
  onNavState: (cb) => ipcRenderer.on('nav-state', (_e, nav) => cb(nav)),
  onDownload: (cb) => ipcRenderer.on('download-event', (_e, data) => cb(data)),
  onAccountStatus: (cb) => ipcRenderer.on('account-status', (_e, data) => cb(data)),
  onShellShortcut: (cb) => ipcRenderer.on('shell-shortcut', (_e, data) => cb(data)),
});
