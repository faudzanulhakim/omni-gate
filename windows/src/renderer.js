'use strict';

let state = { accounts: [], activeAccountId: null, theme: 'dark', services: [] };

const listEl = document.getElementById('accountList');
const serviceSelect = document.getElementById('serviceSelect');
const pageTitle = document.getElementById('pageTitle');
const serviceTag = document.getElementById('serviceTag');
const backBtn = document.getElementById('backBtn');
const fwdBtn = document.getElementById('fwdBtn');
const reloadBtn = document.getElementById('reloadBtn');
const homeBtn = document.getElementById('homeBtn');
const extBtn = document.getElementById('extBtn');
const themeBtn = document.getElementById('themeBtn');
const addBtn = document.getElementById('addBtn');
const exportSyncBtn = document.getElementById('exportSyncBtn');
const importSyncBtn = document.getElementById('importSyncBtn');
const syncStatus = document.getElementById('syncStatus');

function svgIcon(paths, size) {
  const s = size || 18;
  return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
    'aria-hidden="true">' + paths + '</svg>';
}

const ICON = {
  plus: svgIcon('<path d="M12 5v14M5 12h14"/>'),
  sun: svgIcon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: svgIcon('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
  trash: svgIcon('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>', 16),
  pencil: svgIcon('<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>', 16),
  back: svgIcon('<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>'),
  forward: svgIcon('<path d="M5 12h14"/><path d="M12 5l7 7-7 7"/>'),
  reload: svgIcon('<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>'),
  home: svgIcon('<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.8V21h14V9.8"/>'),
  external: svgIcon('<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14L21 3"/>'),
};

function serviceOf(account) {
  return state.services.find((s) => s.id === account.serviceId) || state.services[0] || { name: '?', color: '#888888' };
}

function applyTheme() {
  document.body.classList.toggle('light', state.theme === 'light');
  themeBtn.innerHTML = (state.theme === 'light' ? ICON.sun : ICON.moon) +
    '<span>' + (state.theme === 'light' ? 'Tema terang' : 'Tema gelap') + '</span>';
}

function renderSticker() {
  const active = state.accounts.find((a) => a.id === state.activeAccountId);
  if (!active) {
    serviceTag.hidden = true;
    return;
  }
  serviceTag.hidden = false;
  serviceTag.textContent = serviceOf(active).name;
}

function render() {
  applyTheme();
  renderSticker();
  const currentService = serviceSelect.value;
  serviceSelect.innerHTML = '';
  for (const s of state.services) {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.name;
    serviceSelect.appendChild(opt);
  }
  if (state.services.some((s) => s.id === currentService)) serviceSelect.value = currentService;

  listEl.innerHTML = '';
  if (!state.accounts.length) {
    const div = document.createElement('div');
    div.id = 'emptyList';
    div.textContent = 'Belum ada akun. Pilih layanan di atas, lalu ketuk tombol Tambah akun untuk membuat akun pertama.';
    listEl.appendChild(div);
    return;
  }
  let globalIndex = 0;
  for (const service of state.services) {
    const accounts = state.accounts.filter((a) => a.serviceId === service.id);
    if (!accounts.length) continue;
    const head = document.createElement('div');
    head.className = 'groupHead';
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.style.background = service.color;
    const title = document.createElement('span');
    title.className = 'groupTitle';
    title.textContent = service.name;
    head.append(chip, title);
    listEl.appendChild(head);
    for (const account of accounts) {
      globalIndex += 1;
      const idx = globalIndex;
      const row = document.createElement('div');
      row.className = 'account' + (account.id === state.activeAccountId ? ' active' : '');
      row.title = 'Ctrl+' + idx;
      row.tabIndex = 0;
      row.setAttribute('role', 'button');

      const rail = document.createElement('span');
      rail.className = 'rail';
      rail.style.background = service.color;

      const badge = document.createElement('span');
      badge.className = 'numBadge';
      badge.textContent = String(idx).padStart(2, '0');

      const meta = document.createElement('div');
      meta.className = 'meta';
      const name = document.createElement('div');
      name.className = 'name';
      name.textContent = account.name;
      const hint = document.createElement('div');
      hint.className = 'hint';
      hint.textContent = 'Ctrl+' + idx + ' - ' + service.name;
      meta.append(name, hint);

      const renameBtn = document.createElement('button');
      renameBtn.className = 'iconBtn';
      renameBtn.innerHTML = ICON.pencil;
      renameBtn.title = 'Ganti nama';
      renameBtn.setAttribute('aria-label', 'Ganti nama akun ' + account.name);
      renameBtn.addEventListener('click', (e) => { e.stopPropagation(); openNameModal('rename', account); });

      const delBtn = document.createElement('button');
      delBtn.className = 'iconBtn danger';
      delBtn.innerHTML = ICON.trash;
      delBtn.title = 'Hapus akun';
      delBtn.setAttribute('aria-label', 'Hapus akun ' + account.name);
      delBtn.addEventListener('click', (e) => { e.stopPropagation(); openDeleteModal(account); });

      row.append(rail, badge, meta, renameBtn, delBtn);
      row.addEventListener('click', () => window.api.switchAccount(account.id));
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          window.api.switchAccount(account.id);
        }
      });
      listEl.appendChild(row);
    }
  }
}

const nameOverlay = document.getElementById('nameOverlay');
const nameTitle = document.getElementById('nameTitle');
const nameSub = document.getElementById('nameSub');
const nameInput = document.getElementById('nameInput');
const nameOk = document.getElementById('nameOk');
let nameMode = null;

function openNameModal(kind, account) {
  if (kind === 'add') {
    const serviceId = serviceSelect.value || 'muse';
    const service = state.services.find((s) => s.id === serviceId);
    const count = state.accounts.filter((a) => a.serviceId === serviceId).length;
    nameMode = { kind: 'add', serviceId };
    nameTitle.textContent = 'Tambah akun';
    nameSub.textContent = 'Akun ' + (service ? service.name : '') + ' baru. Loginnya terpisah dari akun lain.';
    nameInput.value = 'Akun ' + (count + 1);
    nameOk.textContent = 'Tambah';
  } else {
    nameMode = { kind: 'rename', account };
    nameTitle.textContent = 'Ganti nama akun';
    nameSub.textContent = '';
    nameInput.value = account.name;
    nameOk.textContent = 'Simpan';
  }
  nameOverlay.classList.add('show');
  nameInput.focus();
  nameInput.select();
}
function closeNameModal() { nameOverlay.classList.remove('show'); nameMode = null; }

nameOk.addEventListener('click', async () => {
  if (!nameMode) return;
  const value = nameInput.value.trim();
  if (nameMode.kind === 'add') {
    await window.api.addAccount(nameMode.serviceId, value);
  } else if (value) {
    await window.api.renameAccount(nameMode.account.id, value);
  }
  closeNameModal();
});
document.getElementById('nameCancel').addEventListener('click', closeNameModal);
nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') nameOk.click(); });
addBtn.innerHTML = ICON.plus + '<span>Tambah akun</span>';
addBtn.addEventListener('click', () => openNameModal('add'));

const delOverlay = document.getElementById('delOverlay');
const delText = document.getElementById('delText');
let deleteTarget = null;
function openDeleteModal(account) {
  deleteTarget = account;
  delText.textContent = 'Hapus "' + account.name + '"? Login dan data akun ini di aplikasi akan dihapus.';
  delOverlay.classList.add('show');
}
document.getElementById('delCancel').addEventListener('click', () => { delOverlay.classList.remove('show'); deleteTarget = null; });
document.getElementById('delOk').addEventListener('click', async () => {
  if (deleteTarget) await window.api.deleteAccount(deleteTarget.id);
  delOverlay.classList.remove('show');
  deleteTarget = null;
});

backBtn.innerHTML = ICON.back;
fwdBtn.innerHTML = ICON.forward;
reloadBtn.innerHTML = ICON.reload;
homeBtn.innerHTML = ICON.home;
extBtn.innerHTML = ICON.external;
backBtn.addEventListener('click', () => window.api.nav('back'));
fwdBtn.addEventListener('click', () => window.api.nav('forward'));
reloadBtn.addEventListener('click', () => window.api.nav('reload'));
homeBtn.addEventListener('click', () => window.api.nav('home'));
extBtn.addEventListener('click', () => window.api.nav('external'));
themeBtn.addEventListener('click', () => window.api.setTheme(state.theme === 'light' ? 'dark' : 'light'));

// ---------- Sinkronisasi (Omni-Gate Sync v1, file-based) ----------
// Akun custom tampil dikelompokkan di bawah layanan custom-nya lewat
// render() yang sudah mengikuti state.services (termasuk layanan custom
// yang dikirim main.js); tidak ada perubahan render daftar akun di sini.
function formatSummary(s) {
  return 'Import selesai: Ditambah ' + s.added +
    ', Diperbarui ' + s.updated +
    ', Dihapus ' + s.deleted +
    ', Konflik ' + s.conflicts +
    ', Dilewati ' + s.skipped +
    '. Layanan: Ditambah ' + s.servicesAdded +
    ', Diperbarui ' + s.servicesUpdated +
    ', Dihapus ' + s.servicesDeleted + '.';
}

exportSyncBtn.textContent = 'Export sync';
exportSyncBtn.addEventListener('click', async () => {
  syncStatus.textContent = 'Mengekspor…';
  const res = await window.api.exportSync();
  if (res && res.ok) syncStatus.textContent = 'Tersimpan: ' + res.path;
  else if (res && res.error === 'Dibatalkan') syncStatus.textContent = 'Export dibatalkan.';
  else syncStatus.textContent = 'Gagal export: ' + (res && res.error ? res.error : 'tidak diketahui');
});

importSyncBtn.textContent = 'Import sync';
importSyncBtn.addEventListener('click', async () => {
  syncStatus.textContent = 'Mengimpor…';
  const res = await window.api.importSync();
  if (res && res.ok) syncStatus.textContent = formatSummary(res.summary);
  else if (res && res.error === 'Dibatalkan') syncStatus.textContent = 'Import dibatalkan.';
  else syncStatus.textContent = 'Gagal import: ' + (res && res.error ? res.error : 'tidak diketahui');
});

function renderNav(nav) {
  const has = !!nav.hasView;
  backBtn.disabled = !has || !nav.canGoBack;
  fwdBtn.disabled = !has || !nav.canGoForward;
  reloadBtn.disabled = !has;
  homeBtn.disabled = !has;
  extBtn.disabled = !has;
  pageTitle.textContent = has ? (nav.title || nav.url || '') : '';
}

window.api.onState((newState) => { state = newState; render(); });
window.api.onNavState(renderNav);
window.api.getState().then((s) => { state = s; render(); });
