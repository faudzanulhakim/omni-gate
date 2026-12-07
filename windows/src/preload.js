'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getState: () => ipcRenderer.invoke('get-state'),
  addAccount: (serviceId, name) => ipcRenderer.invoke('add-account', { serviceId, name }),
  renameAccount: (id, name) => ipcRenderer.invoke('rename-account', { id, name }),
  deleteAccount: (id) => ipcRenderer.invoke('delete-account', { id }),
  switchAccount: (id) => ipcRenderer.invoke('switch-account', { id }),
  setTheme: (theme) => ipcRenderer.invoke('set-theme', { theme }),
  exportSync: () => ipcRenderer.invoke('export-sync'),
  importSync: () => ipcRenderer.invoke('import-sync'),
  nav: (action) => ipcRenderer.invoke('nav', { action }),
  onState: (cb) => ipcRenderer.on('state-changed', (_e, state) => cb(state)),
  onNavState: (cb) => ipcRenderer.on('nav-state', (_e, nav) => cb(nav)),
});
