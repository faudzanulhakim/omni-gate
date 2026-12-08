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
  zoom: (action) => ipcRenderer.invoke('zoom', { action }),
  // Modal (tambah/ganti nama/hapus akun) dirender di DOM jendela utama,
  // sementara WebContentsView akun aktif adalah view native yang selalu
  // berada DI ATAS konten DOM — tanpa menyembunyikan view itu, modal
  // terbuka tapi tidak terlihat / tidak bisa diklik. Main menyembunyikan
  // view selama modal terbuka dan menampilkannya lagi saat modal ditutup.
  modalOpen: (open) => ipcRenderer.invoke('modal-open', { open: !!open }),
  onState: (cb) => ipcRenderer.on('state-changed', (_e, state) => cb(state)),
  onNavState: (cb) => ipcRenderer.on('nav-state', (_e, nav) => cb(nav)),
  onDownload: (cb) => ipcRenderer.on('download-event', (_e, data) => cb(data)),
});
