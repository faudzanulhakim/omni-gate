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
  onState: (cb) => ipcRenderer.on('state-changed', (_e, state) => cb(state)),
  onNavState: (cb) => ipcRenderer.on('nav-state', (_e, nav) => cb(nav)),
  onDownload: (cb) => ipcRenderer.on('download-event', (_e, data) => cb(data)),
});
