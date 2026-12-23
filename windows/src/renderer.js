'use strict';

// Renderer for the Windows sidebar + toolbar. All user-visible copy comes
// from the shared string table (i18n.js, loaded before this file) via t();
// nothing user-facing is hardcoded in Indonesian here. The active locale
// arrives with the state from main.js, and switching it re-renders the
// whole UI immediately (set-locale -> sendState -> onState -> render()).

let state = {
  accounts: [], activeAccountId: null, theme: 'dark', locale: 'id', services: [],
  proxy: { activeId: null, activeName: null, presets: [] },
  settings: { uiScale: 100, downloadDir: '', trayMinimize: false, notifyDownload: true, notifySound: false, keepAliveMax: 8, idleReclaimMin: 0, sortMode: 'fav', listWidth: 300 },
  mainView: 'account', version: '1.2.0', notebook: [], shell: null, proxyPools: [], appLog: [],
};

// Fall back to the key itself if the language file failed to load, so the
// sidebar still renders (with raw keys) instead of dying on the first t()
// call — the warning above already explains the failure visibly.
const t = (key, vars) => (window.I18N ? window.I18N.t(state.locale, key, vars) : key);

// If the language file (i18n.js) failed to load, window.I18N is missing and
// the first t() call throws — which used to leave a silently blank sidebar.
// Show the failure in the list area instead so it is visible and diagnosable.
if (typeof window.I18N === 'undefined') {
  const warn = document.createElement('div');
  warn.id = 'langWarn';
  warn.textContent = 'File bahasa gagal dimuat — tutup aplikasinya sampai benar-benar keluar, lalu buka lagi.';
  document.getElementById('accountList').appendChild(warn);
}

const listEl = document.getElementById('accountList');
const brandLogo = document.getElementById('brandLogo');
const railEl = document.getElementById('rail');
const listColumnEl = document.getElementById('listColumn');
const accountsNavBtn = document.getElementById('accountsNavBtn');
const searchInput = document.getElementById('searchInput');
const quickSwitchBtn = document.getElementById('quickSwitchBtn');
const sortBtn = document.getElementById('sortBtn');
const sortMenu = document.getElementById('sortMenu');
const refreshBtn = document.getElementById('refreshBtn');
const overviewBtn = document.getElementById('overviewBtn');
const listResize = document.getElementById('listResize');
const proxyStatusPill = document.getElementById('proxyStatusPill');
const proxyStatusText = document.getElementById('proxyStatusText');
const toggleNavBtn = document.getElementById('toggleNavBtn');
const toggleListBtn = document.getElementById('toggleListBtn');
const activeDot = document.getElementById('activeDot');
const activeAccountName = document.getElementById('activeAccountName');
const toolbarProxyPill = document.getElementById('toolbarProxyPill');

function pad2(n) { return String(n).padStart(2, '0'); }
const pageTitle = document.getElementById('pageTitle');
const backBtn = document.getElementById('backBtn');
const fwdBtn = document.getElementById('fwdBtn');
const reloadBtn = document.getElementById('reloadBtn');
const homeBtn = document.getElementById('homeBtn');
const extBtn = document.getElementById('extBtn');
const zoomWrap = document.getElementById('zoomWrap');
const zoomOutBtn = document.getElementById('zoomOutBtn');
const zoomInBtn = document.getElementById('zoomInBtn');
const zoomLabel = document.getElementById('zoomLabel');
const addBtn = document.getElementById('addBtn');
const syncStatus = document.getElementById('syncStatus');
const disclaimerEl = document.getElementById('disclaimer');
const placeholderTitle = document.getElementById('placeholderTitle');
const placeholderBody = document.getElementById('placeholderBody');
const placeholderHint = document.getElementById('placeholderHint');

function svgIcon(paths, size) {
  const s = size || 18;
  return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ' +
    'aria-hidden="true">' + paths + '</svg>';
}

const ICON = {
  plus: svgIcon('<path d="M12 5v14M5 12h14"/>'),
  sun: svgIcon('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'),
  moon: svgIcon('<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/>'),
  trash: svgIcon('<path d="M4 7h16"/><path d="M9.5 7V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2"/><path d="M6.5 7l.9 12.2A2 2 0 0 0 9.4 21h5.2a2 2 0 0 0 2-1.8L17.5 7"/><path d="M10 11v6M14 11v6"/>', 16),
  pencil: svgIcon('<path d="M17 3.5a2.1 2.1 0 0 1 3 3L8.5 18 4 19.5 5.5 15z"/><path d="m14.5 6 3.5 3.5"/>', 16),
  back: svgIcon('<path d="M20 12H5"/><path d="m11 18-6-6 6-6"/>'),
  forward: svgIcon('<path d="M4 12h15"/><path d="m13 6 6 6-6 6"/>'),
  reload: svgIcon('<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 3v5h-5"/>'),
  upload: svgIcon('<path d="M12 14V3"/><path d="m7 8 5-5 5 5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>'),
  download: svgIcon('<path d="M12 3v11"/><path d="m7 10 5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>'),
  home: svgIcon('<path d="m4 11 8-7 8 7"/><path d="M6 9.5V20a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9.5"/><path d="M10 21v-6h4v6"/>'),
  external: svgIcon('<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M19 13.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5.5"/>'),
  globe: svgIcon('<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.6 3.8 5.7 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/>', 22),
  users: svgIcon('<circle cx="9" cy="8" r="3.5"/><path d="M3.5 20c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5"/><path d="M15.5 5.1a3.5 3.5 0 0 1 0 5.8M17.8 15.3c1.5.7 2.4 2.2 2.7 4.7"/>', 22),
  star: svgIcon('<path d="m12 3.6 2.7 5.5 6 .9-4.4 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6L3.3 10l6-.9z"/>', 16),
  starFilled: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="m12 3.6 2.7 5.5 6 .9-4.4 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6L3.3 10l6-.9z"/></svg>',
  chevron: svgIcon('<path d="m6 9.5 6 6 6-6"/>', 16),
  panel: svgIcon('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>', 16),
  note: svgIcon('<path d="M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v11l-5 5H6a1 1 0 0 1-1-1z"/><path d="M19 15h-4a1 1 0 0 1-1-1v-4"/><path d="M8.5 8h7M8.5 12h4"/>', 22),
  gear: svgIcon('<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/><circle cx="12" cy="12" r="3"/>', 22),
  gearSmall: svgIcon('<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/><circle cx="12" cy="12" r="3"/>', 17),
  sliders: svgIcon('<path d="M3 6h9M19 6h2M3 12h3M13 12h8M3 18h11M21 18h0"/><circle cx="16" cy="6" r="2.2"/><circle cx="10" cy="12" r="2.2"/><circle cx="18" cy="18" r="2.2"/>', 17),
  bolt: svgIcon('<path d="M13 2.5 4.8 13.5H11L9.8 21.5 19 10h-6.2z"/>', 16),
  sort: svgIcon('<path d="M5 5h9M5 12h6M5 19h3"/><path d="M17.5 5v13"/><path d="m14 14.5 3.5 3.5 3.5-3.5"/>', 16),
  grid: svgIcon('<rect x="3.5" y="3.5" width="7" height="9" rx="2"/><rect x="13.5" y="3.5" width="7" height="5" rx="2"/><rect x="13.5" y="11.5" width="7" height="9" rx="2"/><rect x="3.5" y="15.5" width="7" height="5" rx="2"/>', 16),
  pin: svgIcon('<path d="M10 3h4"/><path d="M11 3v6.5L7.5 14h9L13 9.5V3"/><path d="M12 14v7"/>', 16),
  languages: svgIcon('<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>', 22),
  command: svgIcon('<path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 6 0 3 3 0 0 0-3-3H6a3 3 0 0 0 0 6 3 3 0 0 0 3-3V6a3 3 0 0 0-6 0 3 3 0 0 0 3 3h12a3 3 0 0 0 0-6 3 3 0 0 0-3 3z"/>', 15),
  check: svgIcon('<path d="m4.5 12.5 5 5L19.5 7"/>', 16),
  x: svgIcon('<path d="M6 6l12 12M18 6L6 18"/>', 14),
  search: svgIcon('<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.6-4.6"/>', 16),
  sparkles: svgIcon('<path d="M11 4l1.6 4.4L17 10l-4.4 1.6L11 16l-1.6-4.4L5 10l4.4-1.6z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>', 16),
  split: svgIcon('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M12 4.5v15"/>', 16),
  brain: svgIcon('<path d="M9.5 3.5A3 3 0 0 0 6.5 6 3.6 3.6 0 0 0 4 12a3.6 3.6 0 0 0 2.8 5.6A3.4 3.4 0 0 0 10 21c.7 0 1.5-.4 2-1V6c-.6-1.5-1.5-2.5-2.5-2.5z"/><path d="M14.5 3.5a3 3 0 0 1 3 2.5A3.6 3.6 0 0 1 20 12a3.6 3.6 0 0 1-2.8 5.6A3.4 3.4 0 0 1 14 21c-.7 0-1.5-.4-2-1V6c.6-1.5 1.5-2.5 2.5-2.5z"/><path d="M12 6v14"/>', 22),
};

function serviceOf(account) {
  return state.services.find((s) => s.id === account.serviceId) || state.services[0] || { name: '?', color: '#888888' };
}

function applyTheme() {
  document.body.classList.toggle('light', state.theme === 'light');
}

// Static (non-list) copy: brand, ledger labels, toolbar, footer, placeholder,
// modal chrome. Re-applied on every render so a locale switch re-renders
// the whole UI immediately.
function applyStrings() {
  document.documentElement.lang = state.locale;
  brandLogo.alt = t('brand.logoAlt');
  accountsNavBtn.innerHTML = ICON.users + '<span>' + t('nav.accounts') + '</span>';
  accountsNavBtn.title = t('nav.accounts');
  accountsNavBtn.setAttribute('aria-label', t('nav.accounts'));
  searchInput.placeholder = t('search.placeholder');
  searchInput.setAttribute('aria-label', t('search.placeholder'));
  addBtn.innerHTML = ICON.plus + '<span>' + t('add.addAccount') + '</span>';
  quickSwitchBtn.innerHTML = ICON.bolt + '<span>' + t('action.quickSwitch') + '</span>';
  sortBtn.innerHTML = ICON.sort + '<span>' + t('action.sort') + '</span>';
  refreshBtn.innerHTML = ICON.reload + '<span>' + t('action.refresh') + '</span>';
  overviewBtn.innerHTML = ICON.grid + '<span>' + t('action.overview') + '</span>';
  toggleNavBtn.innerHTML = ICON.panel + '<span>' + t('toolbar.nav') + '</span>';
  toggleListBtn.innerHTML = ICON.panel + '<span>' + t('toolbar.list') + '</span>';
  dlPopClose.title = t('dl.close');
  dlPopClose.setAttribute('aria-label', t('dl.close'));
  disclaimerEl.textContent = t('disclaimer');
  backBtn.title = t('toolbar.back');
  backBtn.setAttribute('aria-label', t('toolbar.back'));
  fwdBtn.title = t('toolbar.forward');
  fwdBtn.setAttribute('aria-label', t('toolbar.forward'));
  reloadBtn.title = t('toolbar.reload');
  reloadBtn.setAttribute('aria-label', t('toolbar.reload'));
  homeBtn.title = t('toolbar.home');
  homeBtn.setAttribute('aria-label', t('toolbar.home'));
  extBtn.title = t('toolbar.external');
  extBtn.setAttribute('aria-label', t('toolbar.external'));
  zoomOutBtn.title = t('zoom.outTitle');
  zoomOutBtn.setAttribute('aria-label', t('zoom.outAria'));
  zoomInBtn.title = t('zoom.inTitle');
  zoomInBtn.setAttribute('aria-label', t('zoom.inAria'));
  zoomLabel.title = t('zoom.resetTitle');
  zoomLabel.setAttribute('aria-label', t('zoom.resetAria'));
  placeholderTitle.textContent = t('placeholder.title');
  placeholderBody.innerHTML = t('placeholder.body').split('\n').join('<br>');
  placeholderHint.textContent = t('placeholder.hint');
  document.getElementById('delTitle').textContent = t('del.title');
  document.getElementById('nameCancel').textContent = t('name.cancel');
  document.getElementById('delCancel').textContent = t('del.cancel');
  document.getElementById('delOk').textContent = t('del.ok');
  document.getElementById('nameInput').setAttribute('aria-label', t('name.inputAria'));
  // Proxy modal chrome (the preset list itself is rendered on open).
  const proxyActiveName = state.proxy && state.proxy.activeName;
  const proxyTitle = proxyActiveName
    ? t('proxy.buttonActiveTitle', { name: proxyActiveName })
    : t('proxy.buttonTitle');
  const proxyStatus = proxyActiveName
    ? t('proxy.statusActive', { name: proxyActiveName })
    : t('proxy.statusDirect');
  proxyStatusText.textContent = proxyStatus;
  proxyStatusPill.classList.toggle('on', !!proxyActiveName);
  proxyStatusPill.title = proxyTitle;
  toolbarProxyPill.textContent = proxyStatus;
  toolbarProxyPill.classList.toggle('on', !!proxyActiveName);
  toolbarProxyPill.title = proxyTitle;
  document.getElementById('proxyTitle').textContent = t('proxy.title');
  document.getElementById('proxySub').textContent = t('proxy.sub');
  document.getElementById('proxyAdd').textContent = t('proxy.add');
  document.getElementById('proxyClose').textContent = t('proxy.close');
  document.getElementById('proxyEmpty').textContent = t('proxy.empty');
  document.getElementById('proxyNameLabel').textContent = t('proxy.name');
  document.getElementById('proxyName').placeholder = t('proxy.namePlaceholder');
  document.getElementById('proxyTypeLabel').textContent = t('proxy.type');
  document.getElementById('proxyHostLabel').textContent = t('proxy.host');
  document.getElementById('proxyHost').placeholder = t('proxy.hostPlaceholder');
  document.getElementById('proxyPortLabel').textContent = t('proxy.port');
  document.getElementById('proxyUserLabel').textContent = t('proxy.username');
  document.getElementById('proxyPassLabel').textContent = t('proxy.password');
  document.getElementById('proxyConfigLabel').textContent = t('proxy.config');
  document.getElementById('proxyConfig').placeholder = t('proxy.configPlaceholder');
  document.getElementById('proxyImportConfig').textContent = t('proxy.importConfig');
  document.getElementById('proxyTest').textContent = t('proxy.test');
  document.getElementById('proxyFormCancel').textContent = t('proxy.cancel');
  document.getElementById('proxyFormSave').textContent = t('proxy.save');
  document.getElementById('proxyWarpConnect').textContent = t('warp.connect');
  document.getElementById('proxyWizardOpen').textContent = t('wizard.open');
  document.getElementById('proxyWizardTitle').textContent = t('wizard.title');
  document.getElementById('proxyWizardIntro').textContent = t('wizard.intro');
  document.getElementById('proxyWizardStep1Title').textContent = t('wizard.step1Title');
  document.getElementById('proxyWizardStep1Text').textContent = t('wizard.step1Text');
  document.getElementById('proxyWizardSignup').textContent = t('wizard.step1Btn');
  document.getElementById('proxyWizardStep2Title').textContent = t('wizard.step2Title');
  document.getElementById('proxyWizardStep2Text').textContent = t('wizard.step2Text');
  document.getElementById('proxyWizardDownloads').textContent = t('wizard.step2Btn');
  document.getElementById('proxyWizardInApp').textContent = t('wizard.inAppBtn');
  document.getElementById('proxyWizardStep3Title').textContent = t('wizard.step3Title');
  document.getElementById('proxyWizardStep3Text').textContent = t('wizard.step3Text');
  document.getElementById('proxyWizardImport').textContent = t('wizard.step3Btn');
  document.getElementById('proxyWizardBack').textContent = t('wizard.back');
}

// Toolbar status: green dot + active account name (or the app name).
function renderToolbarStatus() {
  const active = state.accounts.find((a) => a.id === state.activeAccountId);
  activeAccountName.textContent = active ? active.name : 'Omni Gate';
  activeDot.classList.toggle('off', !active);
}

// Stable avatar color derived from the account name (no stored data).
const AVATAR_COLORS = ['#0B8A4B', '#2563EB', '#7C3AED', '#B45309', '#DC2626', '#0E7490', '#DB2777', '#475569'];
function avatarColor(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}


// Account tile: manual avatar when the user set one; otherwise the
// Muse mascot (default); the colored letter only if even the mascot
// asset fails to load. No automatic capture.
function buildAvatarTile(account) {
  const avatar = document.createElement('span');
  avatar.className = 'avatar';
  avatar.style.background = avatarColor(account.name || '?');
  const letter = document.createElement('span');
  letter.className = 'avatarLetter';
  letter.textContent = (account.name || '?').trim().charAt(0).toUpperCase() || '?';
  avatar.appendChild(letter);
  const img = document.createElement('img');
  img.className = 'avatarImg';
  img.alt = '';
  img.draggable = false;
  img.addEventListener('error', () => {
    if (!img.dataset.fellBack) {
      img.dataset.fellBack = '1';
      img.src = 'mascot.png';
    } else {
      img.remove();
      avatar.classList.remove('hasPhoto', 'hasMascot');
    }
  });
  if (account.avatar) {
    img.src = account.avatar;
    avatar.classList.add('hasPhoto');
  } else {
    img.dataset.fellBack = '1';
    img.src = 'mascot.png';
    avatar.classList.add('hasMascot');
  }
  avatar.appendChild(img);
  return avatar;
}

let searchQuery = '';
const collapsedGroups = new Set();
let draggedAccountId = null;

// Mirror of main.js sortAccounts (Ctrl+1..9 numbering must match).
function sortAccounts(list) {
  const mode = state.settings ? state.settings.sortMode : 'fav';
  const arr = [...list];
  if (mode === 'name') arr.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  else if (mode === 'recent') {
    arr.sort((a, b) => String(b.lastOpenedAt || '').localeCompare(String(a.lastOpenedAt || '')));
  }
  return arr;
}

// Effective proxy label for one account (own choice or global).
function effectiveProxyName(account) {
  const pool = (state.proxyPools || []).find((p) => (p.accountIds || []).includes(account.id));
  if (pool && pool.nodePresetId) {
    const preset = (state.proxy.presets || []).find((p) => p.id === pool.nodePresetId);
    if (preset) return preset.name;
  }
  const choice = account.proxyChoice || 'global';
  if (choice === 'direct') return null;
  if (choice !== 'global') {
    const preset = (state.proxy.presets || []).find((p) => p.id === choice);
    if (preset) return preset.name;
  }
  return state.proxy.activeName || null;
}

function buildAccountRow(account, service, idx) {
  const row = document.createElement('div');
  const runtime = account.runtime || { status: 'idle', title: '' };
  row.className = 'account' + (account.id === state.activeAccountId ? ' active' : '');
  row.dataset.status = runtime.status || 'idle';
  row.title = (runtime.title ? runtime.title + ' · ' : '') + 'Ctrl+' + idx;
  row.tabIndex = 0;
  row.setAttribute('role', 'button');

  const avatarWrap = document.createElement('span');
  avatarWrap.className = 'avatarWrap';
  const avatar = buildAvatarTile(account);
  const dot = document.createElement('span');
  dot.className = 'avatarDot status-' + (runtime.status || 'idle');
  dot.title = t('status.' + (runtime.status || 'idle'));
  avatarWrap.append(avatar, dot);

  const meta = document.createElement('div');
  meta.className = 'meta';
  const name = document.createElement('div');
  name.className = 'name';
  name.textContent = account.name;
  const sub = document.createElement('div');
  sub.className = 'sub';
  const proxyName = effectiveProxyName(account);
  sub.textContent = (account.favorite ? '★ · ' : '') +
    (proxyName ? t('account.proxyEffective', { name: proxyName }) : t('account.proxyEffectiveDirect'))
    + ' · ' + t('status.' + (runtime.status || 'idle'));
  meta.append(name, sub);

  const favBtn = document.createElement('button');
  favBtn.className = 'iconBtn' + (account.favorite ? ' favOn' : '');
  favBtn.innerHTML = account.favorite ? ICON.starFilled : ICON.star;
  favBtn.title = account.favorite ? t('account.unfavoriteTitle') : t('account.favoriteTitle');
  favBtn.setAttribute('aria-label', account.favorite
    ? t('account.unfavoriteAria', { name: account.name })
    : t('account.favoriteAria', { name: account.name }));
  favBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    await window.api.toggleFavorite(account.id);
  });

  const renameBtn = document.createElement('button');
  renameBtn.className = 'iconBtn accountGearBtn';
  renameBtn.innerHTML = ICON.pencil;
  renameBtn.title = t('account.settingsTitle');
  renameBtn.setAttribute('aria-label', t('account.settingsTitle') + ': ' + account.name);
  renameBtn.addEventListener('click', (e) => { e.stopPropagation(); openAccountDialog(account); });

  const delBtn = document.createElement('button');
  delBtn.className = 'iconBtn danger';
  delBtn.innerHTML = ICON.trash;
  delBtn.title = t('account.deleteTitle');
  delBtn.setAttribute('aria-label', t('account.deleteAria', { name: account.name }));
  delBtn.addEventListener('click', (e) => { e.stopPropagation(); openDeleteModal(account); });

  row.append(avatarWrap, meta, favBtn, renameBtn, delBtn);
  row.dataset.accountId = account.id;
  row.draggable = true;
  row.addEventListener('dragstart', (e) => {
    draggedAccountId = account.id;
    row.classList.add('dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', account.id); } catch { /* noop */ }
    }
  });
  row.addEventListener('dragend', () => {
    draggedAccountId = null;
    row.classList.remove('dragging');
    listEl.querySelectorAll('.dropBefore,.dropAfter')
      .forEach((el) => el.classList.remove('dropBefore', 'dropAfter'));
  });
  row.addEventListener('dragover', (e) => {
    if (!draggedAccountId || draggedAccountId === account.id) return;
    e.preventDefault();
    const rect = row.getBoundingClientRect();
    const before = (e.clientY - rect.top) < rect.height / 2;
    row.classList.toggle('dropBefore', before);
    row.classList.toggle('dropAfter', !before);
    row.dataset.dropBefore = before ? '1' : '';
  });
  row.addEventListener('dragleave', () => row.classList.remove('dropBefore', 'dropAfter'));
  row.addEventListener('drop', async (e) => {
    e.preventDefault();
    const draggedId = draggedAccountId
      || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
    row.classList.remove('dropBefore', 'dropAfter');
    if (!draggedId || draggedId === account.id) return;
    // Reorder within the visible Muse group (non-favorites), then persist.
    const groupIds = state.accounts
      .filter((a) => !a.favorite && a.serviceId === account.serviceId)
      .map((a) => a.id);
    const from = groupIds.indexOf(draggedId);
    if (from === -1) return;
    groupIds.splice(from, 1);
    let to = groupIds.indexOf(account.id);
    if (!row.dataset.dropBefore) to += 1;
    groupIds.splice(to, 0, draggedId);
    await window.api.reorderAccounts(groupIds);
  });
  row.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (window.__accountContextMenu) window.__accountContextMenu(account, e.clientX, e.clientY);
    else openAccountDialog(account);
  });
  row.addEventListener('click', () => window.api.switchAccount(account.id));
  row.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      window.api.switchAccount(account.id);
    }
  });
  return row;
}

function buildGroupHead(key, title, count, chipColor, chipText) {
  const head = document.createElement('div');
  const collapsed = collapsedGroups.has(key);
  head.className = 'groupHead' + (collapsed ? ' collapsed' : '');
  head.setAttribute('role', 'button');
  head.tabIndex = 0;
  head.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  const chevron = document.createElement('span');
  chevron.className = 'groupChevron';
  chevron.innerHTML = ICON.chevron;
  const chip = document.createElement('span');
  chip.className = 'groupChip';
  chip.style.background = chipColor;
  chip.textContent = chipText;
  const titleEl = document.createElement('span');
  titleEl.className = 'groupTitle';
  titleEl.textContent = title;
  const countEl = document.createElement('span');
  countEl.className = 'groupCount';
  countEl.textContent = String(count);
  head.append(chevron, chip, titleEl, countEl);
  const toggle = () => {
    if (collapsedGroups.has(key)) collapsedGroups.delete(key);
    else collapsedGroups.add(key);
    render();
  };
  head.addEventListener('click', toggle);
  head.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
  });
  return head;
}

function render() {
  applyStrings();
  if (window.__shellRender) window.__shellRender();
  applyTheme();
  renderToolbarStatus();
  renderMainView();
  applyListWidth();
  // No provider filter: the app is Muse-only, so the list always shows
  // every visible account (main.js already hides accounts whose service
  // is unknown — their data stays in the store, they just are not shown).
  const visible = state.accounts;
  // Ctrl+1..9 numbering follows the full displayed order (favorites first,
  // then service groups), independent of the current search filter.
  const orderIndex = new Map();
  let n = 0;
  for (const account of sortAccounts(visible.filter((a) => a.favorite))) { n += 1; orderIndex.set(account.id, n); }
  for (const service of state.services) {
    for (const account of sortAccounts(visible.filter((a) => a.serviceId === service.id && !a.favorite))) {
      n += 1; orderIndex.set(account.id, n);
    }
  }
  const query = searchQuery.trim().toLowerCase();
  const shown = query
    ? visible.filter((a) => (a.name || '').toLowerCase().includes(query))
    : visible;

  listEl.innerHTML = '';
  if (!visible.length || !shown.length) {
    const wrap = document.createElement('div');
    wrap.className = 'emptyState';
    wrap.id = 'emptyList';
    const icon = document.createElement('div');
    icon.className = 'emptyIcon';
    icon.innerHTML = svgIcon('<circle cx="9" cy="8" r="3.5"/><path d="M3.5 20c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5"/><path d="M15.5 5.1a3.5 3.5 0 0 1 0 5.8M17.8 15.3c1.5.7 2.4 2.2 2.7 4.7"/>', 30);
    const title = document.createElement('div');
    title.className = 'emptyTitle';
    title.textContent = visible.length ? t('search.emptyTitle') : t('empty.title');
    const body = document.createElement('div');
    body.className = 'emptyBody';
    body.textContent = visible.length ? t('search.empty') : t('empty.body');
    wrap.append(icon, title, body);
    listEl.appendChild(wrap);
    return;
  }

  // Favorites first, shown once (not repeated in their service group).
  const favorites = sortAccounts(shown.filter((a) => a.favorite));
  if (favorites.length) {
    const section = document.createElement('section');
    section.setAttribute('aria-label', t('fav.aria'));
    section.appendChild(buildGroupHead('__fav', t('fav.band'), favorites.length, '#F5A623', '★', null));
    if (!collapsedGroups.has('__fav')) {
      for (const account of favorites) {
        section.appendChild(buildAccountRow(account, serviceOf(account), orderIndex.get(account.id)));
      }
    }
    listEl.appendChild(section);
  }

  for (const service of state.services) {
    const accounts = sortAccounts(shown.filter((a) => a.serviceId === service.id && !a.favorite));
    const total = visible.filter((a) => a.serviceId === service.id).length;
    if (!accounts.length && !total) continue;
    if (query && !accounts.length) continue;
    const section = document.createElement('section');
    section.setAttribute('aria-label', t('service.aria', { name: service.name }));
    section.appendChild(buildGroupHead(
      service.id, service.name, total, service.color || '#07C160',
      (service.name || '?').charAt(0).toUpperCase(),
    ));
    if (!collapsedGroups.has(service.id)) {
      for (const account of accounts) {
        section.appendChild(buildAccountRow(account, service, orderIndex.get(account.id)));
      }
    }
    listEl.appendChild(section);
  }
}

const nameOverlay = document.getElementById('nameOverlay');
const nameTitle = document.getElementById('nameTitle');
const nameSub = document.getElementById('nameSub');
const nameInput = document.getElementById('nameInput');
const nameOk = document.getElementById('nameOk');
let nameMode = null;

function openNameModal(kind, account) {
  // Hide the active account view first (native, always above the DOM) so
  // this modal is visible and clickable; restored in closeNameModal().
  window.api.modalOpen(true);
  if (kind === 'add') {
    // Muse-only: a new account always belongs to the first service (Muse).
    // Custom services (added via sync import) keep their accounts, but new
    // accounts are never created under them from this UI.
    const serviceId = state.services[0] ? state.services[0].id : 'muse';
    const service = state.services.find((s) => s.id === serviceId);
    const count = state.accounts.filter((a) => a.serviceId === serviceId).length;
    nameMode = { kind: 'add', serviceId };
    nameTitle.textContent = t('name.addTitle');
    nameSub.textContent = t('name.addSub', { service: service ? service.name : '' });
    nameInput.value = t('account.defaultName', { n: count + 1 });
    nameOk.textContent = t('name.addOk');
  } else {
    nameMode = { kind: 'rename', account };
    nameTitle.textContent = t('name.renameTitle');
    nameSub.textContent = '';
    nameInput.value = account.name;
    nameOk.textContent = t('name.renameOk');
  }
  nameOverlay.classList.add('show');
  nameInput.focus();
  nameInput.select();
}
function closeNameModal() { nameOverlay.classList.remove('show'); nameMode = null; window.api.modalOpen(false); }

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
addBtn.addEventListener('click', () => openNameModal('add'));
searchInput.addEventListener('input', () => { searchQuery = searchInput.value; render(); });

// Collapse toggles for the rail / list column. The renderer owns the
// widths; main.js only needs the total to place the account view.
let railVisible = true;
let listVisible = true;
function listWidthPx() {
  const w = state.settings && state.settings.listWidth;
  return Number.isInteger(w) ? Math.min(420, Math.max(280, w)) : 300;
}
function applyListWidth() {
  listColumnEl.style.width = listWidthPx() + 'px';
  listColumnEl.style.minWidth = listWidthPx() + 'px';
}
function applyColumnVisibility() {
  const shellInfo = window.__shellLayoutInfo ? window.__shellLayoutInfo() : { list: true, top: 52 };
  const listShown = listVisible && shellInfo.list;
  railEl.classList.toggle('hiddenCol', !railVisible);
  listColumnEl.classList.toggle('hiddenCol', !listShown);
  toggleNavBtn.classList.toggle('on', railVisible);
  toggleListBtn.classList.toggle('on', listVisible);
  toggleNavBtn.setAttribute('aria-pressed', railVisible ? 'true' : 'false');
  toggleListBtn.setAttribute('aria-pressed', listVisible ? 'true' : 'false');
  if (window.api.setSidebarWidth) {
    // Main window zoom (UI scale) multiplies CSS px; report physical px.
    // Bounds are MEASURED from the main panel + its header (toolbar or
    // split header), never from layout constants: the native account
    // view must sit exactly inside #main, below the header, inset by
    // the panel border — no overlap into the inter-panel gap, no
    // spill past the panel's right/bottom edges.
    const scale = ((state.settings && state.settings.uiScale) || 100) / 100;
    const mainEl = document.getElementById('main');
    const splitHead = document.getElementById('splitHeader');
    const headEl = (splitHead && splitHead.offsetParent !== null
      && getComputedStyle(splitHead).display !== 'none')
      ? splitHead : document.getElementById('toolbar');
    const mr = mainEl.getBoundingClientRect();
    const hr = headEl.getBoundingClientRect();
    const inset = 1; // panel border
    const bounds = {
      x: Math.round((mr.left + inset) * scale),
      y: Math.round((hr.bottom) * scale),
      width: Math.max(0, Math.round((mr.width - inset * 2) * scale)),
      height: Math.max(0, Math.round((mr.bottom - inset - hr.bottom) * scale)),
    };
    window.__lastViewBounds = bounds;
    window.api.setSidebarWidth(bounds.x, bounds.y, bounds);
  }
}
toggleNavBtn.addEventListener('click', () => { railVisible = !railVisible; applyColumnVisibility(); });
toggleListBtn.addEventListener('click', () => { listVisible = !listVisible; applyColumnVisibility(); });
// Window resize moves the main panel; re-measure view bounds each frame.
let resizeRaf = 0;
window.addEventListener('resize', () => {
  if (resizeRaf) return;
  resizeRaf = requestAnimationFrame(() => { resizeRaf = 0; applyColumnVisibility(); });
});
accountsNavBtn.addEventListener('click', () => {
  if (!listVisible) { listVisible = true; applyColumnVisibility(); }
  if (window.__shellGoTab) window.__shellGoTab('accounts');
  else window.api.setMainView('account');
  searchInput.focus();
});
overviewBtn.addEventListener('click', () => window.api.setMainView('overview'));
quickSwitchBtn.addEventListener('click', () => {
  // Pindah cepat: rotate to the next account in display order
  // (favorites first, then per service).
  const order = [];
  order.push(...sortAccounts(state.accounts.filter((a) => a.favorite)));
  for (const service of state.services) {
    order.push(...sortAccounts(state.accounts.filter(
      (a) => a.serviceId === service.id && !a.favorite)));
  }
  if (!order.length) return;
  const idx = order.findIndex((a) => a.id === state.activeAccountId);
  const next = order[(idx + 1) % order.length];
  if (next) window.api.switchAccount(next.id);
});
async function refreshActiveAndReload() {
  refreshBtn.disabled = true;
  try {
    const res = await window.api.refreshActive();
    const msg = t('refresh.done', {
      name: res && res.proxyName ? res.proxyName : t('refresh.direct'),
    });
    syncStatus.textContent = msg;
    if (window.__toast) window.__toast(res && res.ok === false ? 'error' : 'success', msg);
  } finally {
    refreshBtn.disabled = false;
  }
}
refreshBtn.addEventListener('click', refreshActiveAndReload);

// Sort menu (persisted via settings).
function renderSortMenu() {
  sortMenu.innerHTML = '';
  const modes = ['manual', 'fav', 'name', 'recent'];
  for (const mode of modes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.sortMode = mode;
    const label = document.createElement('span');
    label.textContent = t('sort.' + mode);
    const check = document.createElement('span');
    check.className = 'check';
    check.innerHTML = state.settings.sortMode === mode ? ICON.check : '';
    btn.append(label, check);
    btn.addEventListener('click', async () => {
      sortMenu.hidden = true;
      await window.api.setSettings({ sortMode: mode });
    });
    sortMenu.appendChild(btn);
  }
}
sortBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!sortMenu.hidden) { sortMenu.hidden = true; return; }
  renderSortMenu();
  const colRect = listColumnEl.getBoundingClientRect();
  const btnRect = sortBtn.getBoundingClientRect();
  sortMenu.style.left = (btnRect.left - colRect.left) + 'px';
  sortMenu.style.top = (btnRect.bottom - colRect.top + 6) + 'px';
  sortMenu.hidden = false;
});
document.addEventListener('click', (e) => {
  if (!sortMenu.hidden && !sortMenu.contains(e.target)) sortMenu.hidden = true;
});

// Drag-resize the list column (280-420px, persisted on release).
listResize.addEventListener('mousedown', (e) => {
  e.preventDefault();
  const startX = e.clientX;
  const startW = listWidthPx();
  const scale = ((state.settings && state.settings.uiScale) || 100) / 100;
  const onMove = (ev) => {
    const w = Math.min(420, Math.max(280, Math.round(startW + (ev.clientX - startX) / scale)));
    listColumnEl.style.width = w + 'px';
    listColumnEl.style.minWidth = w + 'px';
    state.settings.listWidth = w;
    applyColumnVisibility();
  };
  const onUp = async () => {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    await window.api.setSettings({ listWidth: listWidthPx() });
  };
  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
});

const delOverlay = document.getElementById('delOverlay');
const delText = document.getElementById('delText');
let deleteTarget = null;
function openDeleteModal(account) {
  // Same reason as openNameModal: the active view must be hidden first
  // so the delete modal is visible and clickable.
  window.api.modalOpen(true);
  deleteTarget = account;
  delText.textContent = t('del.text', { name: account.name });
  delOverlay.classList.add('show');
}
document.getElementById('delCancel').addEventListener('click', () => { delOverlay.classList.remove('show'); deleteTarget = null; window.api.modalOpen(false); });
document.getElementById('delOk').addEventListener('click', async () => {
  if (deleteTarget) await window.api.deleteAccount(deleteTarget.id);
  delOverlay.classList.remove('show');
  deleteTarget = null;
  window.api.modalOpen(false);
});

// Global proxy settings: saved presets, at most one active, applied to
// every account by main.js. The modal has two views — the preset list
// (click a row to activate it; "Direct" turns the proxy off) and the
// add/edit form (with a connection test that shows the real exit IP
// before anything is switched). Same modalOpen dance as the other modals:
// the active account view is hidden while this is open.
const proxyOverlay = document.getElementById('proxyOverlay');
const proxyListView = document.getElementById('proxyListView');
const proxyFormView = document.getElementById('proxyFormView');
const proxyWizardView = document.getElementById('proxyWizardView');
const proxyList = document.getElementById('proxyList');
const proxyEmpty = document.getElementById('proxyEmpty');
const proxyFormTitle = document.getElementById('proxyFormTitle');
const proxyNameInput = document.getElementById('proxyName');
const proxyTypeInput = document.getElementById('proxyType');
const proxyHostInput = document.getElementById('proxyHost');
const proxyPortInput = document.getElementById('proxyPort');
const proxyUserInput = document.getElementById('proxyUser');
const proxyPassInput = document.getElementById('proxyPass');
const proxyConfigInput = document.getElementById('proxyConfig');
const proxyEndpointFields = document.getElementById('proxyEndpointFields');
const proxyWireguardFields = document.getElementById('proxyWireguardFields');
const proxyListError = document.getElementById('proxyListError');
const proxyTestResult = document.getElementById('proxyTestResult');
let proxyData = { activeId: null, presets: [] };
let proxyEditingId = null;

function renderProxyList() {
  proxyList.innerHTML = '';
  const direct = document.createElement('div');
  direct.className = 'proxyItem' + (!proxyData.activeId ? ' active' : '');
  direct.setAttribute('role', 'button');
  direct.tabIndex = 0;
  const directMeta = document.createElement('div');
  directMeta.className = 'pmeta';
  const directName = document.createElement('div');
  directName.className = 'pname';
  directName.textContent = t('proxy.direct');
  const directSub = document.createElement('div');
  directSub.className = 'phost';
  directSub.textContent = t('proxy.directSub');
  directMeta.append(directName, directSub);
  direct.appendChild(directMeta);
  direct.addEventListener('click', async () => {
    proxyData = await window.api.setActiveProxy(null);
    proxyListError.hidden = true;
    renderProxyList();
  });
  proxyList.appendChild(direct);

  for (const preset of proxyData.presets) {
    const item = document.createElement('div');
    item.className = 'proxyItem' + (preset.id === proxyData.activeId ? ' active' : '');
    item.setAttribute('role', 'button');
    item.tabIndex = 0;
    const meta = document.createElement('div');
    meta.className = 'pmeta';
    const name = document.createElement('div');
    name.className = 'pname';
    name.textContent = preset.name;
    if (preset.builtin || preset.public) {
      const tag = document.createElement('span');
      tag.className = 'statusPill pubTag';
      tag.textContent = t(preset.builtin ? 'proxy.builtinTag' : 'proxy.publicTag');
      name.append(document.createTextNode(' '), tag);
    }
    const host = document.createElement('div');
    host.className = 'phost';
    host.textContent = preset.type === 'wireguard'
      ? 'WireGuard · ' + (preset.endpoint || '')
      : preset.type + '://' + preset.host + ':' + preset.port;
    meta.append(name, host);

    const editBtn = document.createElement('button');
    editBtn.className = 'iconBtn';
    editBtn.innerHTML = ICON.pencil;
    editBtn.title = t('proxy.editTitle');
    editBtn.setAttribute('aria-label', t('proxy.editTitle'));
    editBtn.addEventListener('click', (e) => { e.stopPropagation(); openProxyForm(preset); });

    const delBtn = document.createElement('button');
    delBtn.className = 'iconBtn danger';
    delBtn.innerHTML = ICON.trash;
    delBtn.title = t('proxy.deleteTitle');
    delBtn.setAttribute('aria-label', t('proxy.deleteTitle'));
    delBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      proxyData = await window.api.deleteProxyPreset(preset.id);
      renderProxyList();
    });

    item.append(meta, editBtn, delBtn);
    item.addEventListener('click', async () => {
      const res = await window.api.setActiveProxy(preset.id);
      proxyData = { activeId: res.activeId, presets: res.presets };
      if (res && res.ok === false) {
        proxyListError.textContent = proxyErrorText(res);
        proxyListError.hidden = false;
      } else {
        proxyListError.hidden = true;
      }
      renderProxyList();
    });
    proxyList.appendChild(item);
  }
  proxyEmpty.hidden = proxyData.presets.length > 0;
  const warn = document.getElementById('proxyPublicWarn');
  if (warn) {
    const hasPublic = proxyData.presets.some((p) => p.public);
    warn.hidden = !hasPublic;
    warn.textContent = hasPublic ? t('proxy.publicWarn') : '';
  }
}

function showProxyList() {
  proxyFormView.hidden = true;
  proxyWizardView.hidden = true;
  proxyListView.hidden = false;
  renderProxyList();
}

function showProxyWizard() {
  proxyListView.hidden = true;
  proxyFormView.hidden = true;
  proxyWizardView.hidden = false;
  document.getElementById('proxyWizardResult').textContent = '';
}

// WireGuard presets take a whole .conf instead of host/port fields.
function syncProxyFormFields() {
  const wg = proxyTypeInput.value === 'wireguard';
  proxyWireguardFields.hidden = !wg;
  proxyEndpointFields.hidden = wg;
}

function openProxyForm(preset) {
  proxyEditingId = preset ? preset.id : null;
  proxyFormTitle.textContent = preset ? t('proxy.formEditTitle') : t('proxy.formAddTitle');
  proxyNameInput.value = preset ? preset.name : '';
  proxyTypeInput.value = preset ? preset.type : 'socks5';
  proxyHostInput.value = preset ? preset.host : '';
  proxyPortInput.value = preset && preset.port ? String(preset.port) : '';
  proxyUserInput.value = preset ? (preset.username || '') : '';
  proxyPassInput.value = preset ? (preset.password || '') : '';
  proxyConfigInput.value = preset ? (preset.config || '') : '';
  proxyTestResult.textContent = '';
  syncProxyFormFields();
  proxyListView.hidden = true;
  proxyWizardView.hidden = true;
  proxyFormView.hidden = false;
  proxyNameInput.focus();
}

function proxyFormValues() {
  return {
    id: proxyEditingId,
    name: proxyNameInput.value,
    type: proxyTypeInput.value,
    host: proxyHostInput.value,
    port: proxyPortInput.value,
    username: proxyUserInput.value,
    password: proxyPassInput.value,
    config: proxyConfigInput.value,
  };
}

function proxyErrorText(res) {
  if (res && res.code === 'invalid-host') return t('proxy.invalidHost');
  if (res && res.code === 'invalid-port') return t('proxy.invalidPort');
  if (res && res.code === 'invalid-config') return t('proxy.invalidConfig');
  if (res && res.code === 'wireguard-failed') {
    return t('proxy.wireguardFailed', { error: res.error || t('sync.unknownError') });
  }
  return t('proxy.testFail', { error: (res && res.error) || t('sync.unknownError') });
}

async function openProxyModal() {
  window.api.modalOpen(true);
  proxyData = await window.api.getProxy();
  showProxyList();
  proxyOverlay.classList.add('show');
}
function closeProxyModal() {
  proxyOverlay.classList.remove('show');
  window.api.modalOpen(false);
}

proxyTypeInput.addEventListener('change', syncProxyFormFields);
const proxyConfigFileInput = document.getElementById('proxyConfigFile');
document.getElementById('proxyImportConfig').addEventListener('click', () => proxyConfigFileInput.click());
proxyConfigFileInput.addEventListener('change', () => {
  const file = proxyConfigFileInput.files && proxyConfigFileInput.files[0];
  proxyConfigFileInput.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    proxyConfigInput.value = String(reader.result || '');
    if (!proxyNameInput.value.trim()) {
      proxyNameInput.value = file.name.replace(/\.(conf|txt)$/i, '').slice(0, 60);
    }
  };
  reader.readAsText(file);
});

document.getElementById('proxyClose').addEventListener('click', closeProxyModal);
document.getElementById('proxyAdd').addEventListener('click', () => openProxyForm(null));
document.getElementById('proxyWarpConnect').addEventListener('click', async () => {
  const result = document.getElementById('proxyWarpResult');
  result.textContent = t('warp.connecting');
  const res = await window.api.warpConnect();
  if (!res || !res.ok) {
    result.textContent = res && res.code === 'wireguard-failed'
      ? proxyErrorText(res)
      : t('warp.failed', { error: (res && res.error) || t('sync.unknownError') });
    return;
  }
  proxyData = { activeId: res.activeId, presets: res.presets };
  renderProxyList();
  const preset = res.presets.find((p) => p.id === res.activeId);
  const tested = preset
    ? await window.api.testProxy({ name: preset.name, type: 'wireguard', config: preset.config })
    : null;
  result.textContent = tested && tested.ok
    ? t('warp.done', { ip: tested.ip })
    : t('warp.doneNoIp', { error: (tested && tested.error) || t('sync.unknownError') });
});
document.getElementById('proxyWizardOpen').addEventListener('click', showProxyWizard);
document.getElementById('proxyWizardBack').addEventListener('click', showProxyList);
document.getElementById('proxyWizardSignup').addEventListener('click', () => {
  window.api.openExternal('https://protonvpn.com/free-vpn');
});
document.getElementById('proxyWizardDownloads').addEventListener('click', () => {
  window.api.openExternal('https://account.protonvpn.com/downloads');
});
document.getElementById('proxyWizardInApp').addEventListener('click', async () => {
  const result = document.getElementById('proxyWizardResult');
  result.textContent = t('wizard.inAppWaiting');
  const res = await window.api.protonSetupOpen();
  if (!res || !res.ok) {
    result.textContent = res && res.code === 'closed'
      ? t('wizard.inAppClosed')
      : proxyErrorText(res);
    if (res && res.presets) proxyData = { activeId: res.activeId, presets: res.presets };
    return;
  }
  proxyData = { activeId: res.activeId, presets: res.presets };
  const preset = res.presets.find((p) => p.id === res.activeId);
  result.textContent = t('wizard.connecting');
  const tested = preset
    ? await window.api.testProxy({ name: preset.name, type: 'wireguard', config: preset.config })
    : null;
  result.textContent = tested && tested.ok
    ? t('wizard.done', { ip: tested.ip })
    : t('wizard.doneNoIp', { error: (tested && tested.error) || t('sync.unknownError') });
});
const proxyWizardFileInput = document.getElementById('proxyWizardFile');
document.getElementById('proxyWizardImport').addEventListener('click', () => proxyWizardFileInput.click());
proxyWizardFileInput.addEventListener('change', () => {
  const file = proxyWizardFileInput.files && proxyWizardFileInput.files[0];
  proxyWizardFileInput.value = '';
  if (!file) return;
  const result = document.getElementById('proxyWizardResult');
  const reader = new FileReader();
  reader.onload = async () => {
    const config = String(reader.result || '');
    const name = file.name.replace(/\.(conf|txt)$/i, '').slice(0, 60) || 'WireGuard';
    result.textContent = t('wizard.connecting');
    const saved = await window.api.saveProxyPreset({ name, type: 'wireguard', config });
    if (!saved || !saved.ok) {
      result.textContent = proxyErrorText(saved);
      return;
    }
    proxyData = { activeId: saved.activeId, presets: saved.presets };
    // Main normalizes the config text, so match trimmed, newest first.
    const preset = [...saved.presets].reverse()
      .find((p) => p.type === 'wireguard' && (p.config || '').trim() === config.trim());
    if (!preset) {
      result.textContent = proxyErrorText(null);
      return;
    }
    const activated = await window.api.setActiveProxy(preset.id);
    if (!activated || !activated.ok) {
      result.textContent = proxyErrorText(activated);
      return;
    }
    proxyData = { activeId: activated.activeId, presets: activated.presets };
    const tested = await window.api.testProxy({ name, type: 'wireguard', config });
    result.textContent = tested && tested.ok
      ? t('wizard.done', { ip: tested.ip })
      : t('wizard.doneNoIp', { error: (tested && tested.error) || t('sync.unknownError') });
  };
  reader.readAsText(file);
});
document.getElementById('proxyFormCancel').addEventListener('click', showProxyList);
document.getElementById('proxyTest').addEventListener('click', async () => {
  proxyTestResult.textContent = t('proxy.testing');
  const res = await window.api.testProxy(proxyFormValues());
  proxyTestResult.textContent = res && res.ok
    ? t('proxy.testOk', { ip: res.ip })
    : proxyErrorText(res);
});
document.getElementById('proxyFormSave').addEventListener('click', async () => {
  const res = await window.api.saveProxyPreset(proxyFormValues());
  if (res && res.ok) {
    proxyData = { activeId: res.activeId, presets: res.presets };
    showProxyList();
  } else {
    proxyTestResult.textContent = proxyErrorText(res);
  }
});

// Escape closes dialogs; clicking the backdrop (not the modal) closes too.
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeNameModal(); delOverlay.classList.remove('show'); deleteTarget = null; proxyOverlay.classList.remove('show'); accountOverlay.classList.remove('show'); sortMenu.hidden = true; window.api.modalOpen(false); }
});
for (const overlay of [nameOverlay, delOverlay, proxyOverlay]) {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      overlay.classList.remove('show');
      if (overlay === nameOverlay) nameMode = null;
      if (overlay === delOverlay) deleteTarget = null;
      window.api.modalOpen(false);
    }
  });
}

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
function renderZoom(factor, has) {
  zoomWrap.hidden = !has;
  zoomLabel.textContent = Math.round((factor || 1) * 100) + '%';
}
zoomOutBtn.addEventListener('click', async () => { const r = await window.api.zoom('out'); if (r) renderZoom(r.factor, r.hasView); });
zoomInBtn.addEventListener('click', async () => { const r = await window.api.zoom('in'); if (r) renderZoom(r.factor, r.hasView); });
zoomLabel.addEventListener('click', async () => { const r = await window.api.zoom('reset'); if (r) renderZoom(r.factor, r.hasView); });

// Download status — honest feedback, not an empty window / silent download:
// file name at start, percent + MB while running, and the final result
// (saved in the Downloads folder / failed). Shown in the footer line AND
// in a floating popup card in the sidebar (spinning ring + animated
// striped bar while running, check/cross when done). Both hide themselves
// 8s after finishing, or immediately via the popup close button.
const dlWrap = document.getElementById('dlWrap');
const dlStatus = document.getElementById('dlStatus');
const dlFill = document.getElementById('dlFill');
const dlPopup = document.getElementById('dlPopup');
const dlPopRing = document.getElementById('dlPopRing');
const dlPopStatus = document.getElementById('dlPopStatus');
const dlPopFill = document.getElementById('dlPopFill');
const dlPopMeta = document.getElementById('dlPopMeta');
const dlPopClose = document.getElementById('dlPopClose');
let dlHideTimer = null;
function fmtMB(n) { return (n / 1048576).toFixed(1) + ' MB'; }
dlPopClose.addEventListener('click', () => {
  clearTimeout(dlHideTimer);
  dlPopup.hidden = true;
  dlWrap.hidden = true;
});
// Named top-level function (not an inline callback) so it can be driven
// from the dev console / CDP for testing: window.handleDownloadEvent({...}).
function handleDownloadEvent(d) {
  if (!d) return;
  clearTimeout(dlHideTimer);
  dlWrap.hidden = false;
  dlPopup.hidden = false;
  if (d.type === 'started') {
    // Restart the pop-in animation on every new download.
    dlPopup.classList.remove('show');
    void dlPopup.offsetWidth;
    dlPopup.classList.add('show');
    const text = t('dl.started', { file: d.filename });
    dlStatus.textContent = text;
    dlPopStatus.textContent = text;
    dlPopMeta.textContent = '';
    dlFill.style.width = '0%';
    dlPopFill.style.width = '0%';
    dlFill.classList.remove('indeterminate');
    dlPopFill.classList.remove('indeterminate');
    dlPopFill.classList.add('busy');
    dlPopRing.className = '';
    dlPopRing.textContent = '';
  } else if (d.type === 'progress') {
    // The server does not always send a total size: getTotalBytes() is then
    // 0 for the whole download. Never show a fake "0%" and "/ 0.0 MB" —
    // show the received MB only, with the sliding indeterminate bar.
    const known = d.total > 0;
    const pct = known ? Math.round((d.received / d.total) * 100) : 0;
    const text = known
      ? t('dl.progress', { file: d.filename, pct, received: fmtMB(d.received), total: fmtMB(d.total) })
      : t('dl.progressUnknown', { file: d.filename, received: fmtMB(d.received) });
    dlStatus.textContent = text;
    dlPopStatus.textContent = text;
    dlPopMeta.textContent = known ? pct + '% · ' + fmtMB(d.received) + ' / ' + fmtMB(d.total) : fmtMB(d.received);
    dlFill.style.width = known ? pct + '%' : '40%';
    dlPopFill.style.width = known ? pct + '%' : '40%';
    dlFill.classList.toggle('indeterminate', !known);
    dlPopFill.classList.toggle('indeterminate', !known);
    dlPopFill.classList.toggle('busy', known);
    dlPopRing.className = '';
    dlPopRing.textContent = '';
  } else if (d.type === 'done') {
    dlFill.classList.remove('indeterminate');
    dlPopFill.classList.remove('indeterminate');
    dlPopFill.classList.remove('busy');
    if (d.state === 'completed') {
      const text = t('dl.done', { file: d.filename });
      dlStatus.textContent = text;
      dlPopStatus.textContent = text;
      dlPopMeta.textContent = '';
      dlFill.style.width = '100%';
      dlPopFill.style.width = '100%';
      dlPopRing.className = 'done';
      dlPopRing.innerHTML = ICON.check;
      if (window.__toast) window.__toast('success', text);
    } else {
      const text = t('dl.failed', { file: d.filename, state: d.state });
      dlStatus.textContent = text;
      dlPopStatus.textContent = text;
      dlPopMeta.textContent = '';
      dlFill.style.width = '0%';
      dlPopFill.style.width = '0%';
      dlPopRing.className = 'failed';
      dlPopRing.innerHTML = ICON.x;
      if (window.__toast) window.__toast('error', text);
    }
    dlHideTimer = setTimeout(() => { dlWrap.hidden = true; dlPopup.hidden = true; }, 8000);
  }
}
window.api.onDownload(handleDownloadEvent);

// Sync (Omni-Gate Sync v1, file-based)
// Custom accounts are grouped under their custom service by render(),
// which already follows state.services (including custom services sent by
// main.js); no change to the account list rendering here.
function formatSummary(s) {
  return t('sync.summary', {
    added: s.added, updated: s.updated, deleted: s.deleted,
    conflicts: s.conflicts, skipped: s.skipped,
    servicesAdded: s.servicesAdded, servicesUpdated: s.servicesUpdated,
    servicesDeleted: s.servicesDeleted,
  });
}

function syncErrorText(res, failedKey) {
  if (!res) return t(failedKey, { error: t('sync.unknownError') });
  if (res.code === 'cancelled') return t(failedKey === 'sync.exportFailed' ? 'sync.exportCancelled' : 'sync.importCancelled');
  if (res.code === 'file-too-large') return t('sync.fileTooLarge');
  if (res.code === 'invalid-json') return t('sync.invalidJson');
  if (res.code === 'invalid-sync') {
    const details = (res.details || []).map((c) => t('sync.err.' + c)).join(' ');
    return t('sync.invalidSync', { details });
  }
  return t(failedKey, { error: res.error || t('sync.unknownError') });
}

// Export/import sync live in Settings > Sinkron & Backup (shell.js);
// these handlers stay here so status text and toasts behave as before.
window.__exportSync = async () => {
  syncStatus.textContent = t('sync.exporting');
  const res = await window.api.exportSync();
  if (res && res.ok) syncStatus.textContent = t('sync.exported', { path: res.path });
  else syncStatus.textContent = syncErrorText(res, 'sync.exportFailed');
  if (window.__toast) window.__toast(res && res.ok ? 'success' : 'error', syncStatus.textContent);
  return syncStatus.textContent;
};

window.__importSync = async () => {
  syncStatus.textContent = t('sync.importing');
  const res = await window.api.importSync();
  if (res && res.ok) syncStatus.textContent = formatSummary(res.summary);
  else syncStatus.textContent = syncErrorText(res, 'sync.importFailed');
  if (window.__toast) window.__toast(res && res.ok ? 'success' : 'error', syncStatus.textContent);
  return syncStatus.textContent;
};

function renderNav(nav) {
  const has = !!nav.hasView;
  backBtn.disabled = !has || !nav.canGoBack;
  fwdBtn.disabled = !has || !nav.canGoForward;
  reloadBtn.disabled = !has;
  homeBtn.disabled = !has;
  extBtn.disabled = !has;
  pageTitle.textContent = has ? (nav.title || nav.url || '') : '';
  renderZoom(nav.zoom || 1, has);
  if (window.__viewLoading) window.__viewLoading(!!nav.loading, has);
}


// ---------- Right-area pages: overview / notebook / settings ----------
const placeholderEl = document.getElementById('placeholder');
const overviewView = document.getElementById('overviewView');
const notebookView = document.getElementById('notebookView');
const settingsView = document.getElementById('settingsView');

function renderMainView() {
  const view = state.mainView || 'account';
  placeholderEl.hidden = view !== 'account';
  overviewView.hidden = view !== 'overview';
  notebookView.hidden = !(view === 'notebook' || view === 'notes');
  settingsView.hidden = view !== 'settings';
  accountsNavBtn.classList.toggle('active', view === 'account' || view === 'overview');
  if (view === 'overview') renderOverview();
  if (view === 'notebook' || view === 'notes') renderNotebook();
  if (view === 'settings') renderSettings();
}

function fmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(state.locale === 'id' ? 'id-ID' : 'en-US', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

function renderOverview() {
  document.getElementById('overviewTitle').textContent = t('overview.title');
  const sub = document.getElementById('overviewSub');
  sub.innerHTML = '';
  const bits = [
    t('overview.accounts', { count: state.accounts.length }),
    t('overview.proxy', {
      name: state.proxy.activeName || t('refresh.direct'),
    }),
    t('overview.themeLang', {
      theme: t(state.theme === 'light' ? 'overview.light' : 'overview.dark'),
      locale: state.locale.toUpperCase(),
    }),
  ];
  for (const bit of bits) {
    const span = document.createElement('span');
    span.textContent = bit;
    sub.appendChild(span);
  }
  const back = document.createElement('button');
  back.className = 'smallBtn';
  back.type = 'button';
  back.textContent = t('overview.close');
  back.addEventListener('click', () => window.api.setMainView('account'));
  sub.appendChild(back);

  const grid = document.getElementById('overviewGrid');
  grid.innerHTML = '';
  const ordered = [];
  ordered.push(...sortAccounts(state.accounts.filter((a) => a.favorite)));
  for (const service of state.services) {
    ordered.push(...sortAccounts(state.accounts.filter(
      (a) => a.serviceId === service.id && !a.favorite)));
  }
  if (!ordered.length) {
    const wrap = document.createElement('div');
    wrap.className = 'emptyState ovEmpty';
    wrap.innerHTML = '<div class="emptyIcon">' + svgIcon('<rect x="3.5" y="3.5" width="7" height="9" rx="2"/><rect x="13.5" y="3.5" width="7" height="5" rx="2"/><rect x="13.5" y="11.5" width="7" height="9" rx="2"/><rect x="3.5" y="15.5" width="7" height="5" rx="2"/>', 30) + '</div>';
    const title = document.createElement('div');
    title.className = 'emptyTitle'; title.textContent = t('overview.emptyTitle');
    const body = document.createElement('div');
    body.className = 'emptyBody'; body.textContent = t('overview.emptyBody');
    wrap.append(title, body);
    grid.appendChild(wrap);
  }
  for (const account of ordered) {
    const card = document.createElement('div');
    card.className = 'ovCard' + (account.id === state.activeAccountId ? ' active' : '');
    card.dataset.status = (account.runtime && account.runtime.status) || 'idle';
    card.dataset.accountId = account.id;
    const head = document.createElement('span');
    head.className = 'ovHead';
    const avatar = buildAvatarTile(account);
    const name = document.createElement('span');
    name.className = 'ovName';
    name.textContent = account.name;
    head.append(avatar, name);
    if (account.favorite) {
      const star = document.createElement('span');
      star.className = 'ovStar';
      star.textContent = '★';
      head.appendChild(star);
    }
    const meta = document.createElement('span');
    meta.className = 'ovMeta';
    const proxyName = effectiveProxyName(account);
    meta.textContent = [
      proxyName
        ? t('account.proxyEffective', { name: proxyName })
        : t('account.proxyEffectiveDirect'),
      account.lastOpenedAt
        ? t('overview.lastOpened', { time: fmtTime(account.lastOpenedAt) })
        : t('overview.never'),
    ].join(' · ');
    const runtime = account.runtime || { status: 'idle', title: '' };
    const statusPill = document.createElement('span');
    statusPill.className = 'ovStatus status-' + (runtime.status || 'idle');
    statusPill.textContent = t('status.' + (runtime.status || 'idle'))
      + (runtime.title ? ' · ' + runtime.title : '');
    statusPill.title = runtime.title || '';
    const actions = document.createElement('span');
    actions.className = 'ovActions';
    const mkAction = (label, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'smallBtn ovAction'; b.textContent = label;
      b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
      return b;
    };
    actions.append(
      mkAction(t('overview.open'), () => window.api.switchAccount(account.id)),
      mkAction(t('overview.splitWith'), () => {
        if (window.__splitWithAccount) window.__splitWithAccount(account.id);
      }),
      mkAction(t('overview.accountSettings'), () => openAccountDialog(account)),
    );
    card.append(head, statusPill, meta);
    card.appendChild(actions);
    card.addEventListener('click', () => window.api.switchAccount(account.id));
    grid.appendChild(card);
  }
}

// ---------- Notebook (Markdown, local + sync) ----------
let selectedNoteId = null;
let noteSearchQuery = '';
let notePreviewOn = false;
let noteSaveTimer = null;
const noteListEl = document.getElementById('noteList');
const noteSearchEl = document.getElementById('noteSearch');
const noteTitleEl = document.getElementById('noteTitle');
const noteTagsEl = document.getElementById('noteTags');
const noteBodyEl = document.getElementById('noteBody');
const notePreviewEl = document.getElementById('notePreview');
const noteSavedEl = document.getElementById('noteSaved');

function sortedNotes() {
  return [...(state.notebook || [])].sort((a, b) => {
    if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
    return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
  });
}
function selectedNote() {
  return (state.notebook || []).find((n) => n.id === selectedNoteId) || null;
}

function renderNotebook() {
  document.getElementById('notesTitle').textContent = t('notes.title');
  noteSearchEl.placeholder = t('notes.search');
  document.getElementById('noteNewBtn').innerHTML = ICON.plus + '<span>' + t('notes.new') + '</span>';
  noteTitleEl.placeholder = t('notes.titlePlaceholder');
  noteTagsEl.placeholder = t('notes.tagsPlaceholder');
  noteBodyEl.placeholder = t('notes.bodyPlaceholder');
  const notes = sortedNotes();
  if (!selectedNote() && notes.length) selectedNoteId = notes[0].id;
  const q = noteSearchQuery.trim().toLowerCase();
  const shown = q
    ? notes.filter((n) => (n.title + ' ' + n.body + ' ' + (n.tags || []).join(' '))
      .toLowerCase().includes(q))
    : notes;
  noteListEl.innerHTML = '';
  if (!notes.length || !shown.length) {
    const div = document.createElement('div');
    div.id = 'noteEmpty';
    div.className = 'emptyState compactEmpty';
    div.innerHTML = '<div class="emptyIcon">' + svgIcon('<path d="M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v11l-5 5H6a1 1 0 0 1-1-1z"/><path d="M19 15h-4a1 1 0 0 1-1-1v-4"/><path d="M8.5 8h7M8.5 12h4"/>', 28) + '</div>';
    const title = document.createElement('div');
    title.className = 'emptyTitle';
    title.textContent = notes.length ? t('search.emptyTitle') : t('notes.title');
    const body = document.createElement('div');
    body.className = 'emptyBody';
    body.textContent = notes.length ? t('notes.noMatch') : t('notes.empty');
    div.append(title, body);
    if (!notes.length) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn primary emptyAction';
      btn.textContent = t('notes.new');
      btn.addEventListener('click', () => document.getElementById('noteNewBtn').click());
      div.appendChild(btn);
    }
    noteListEl.appendChild(div);
  }
  for (const note of shown) {
    const item = document.createElement('div');
    item.className = 'noteItem' + (note.id === selectedNoteId ? ' active' : '');
    item.dataset.noteId = note.id;
    const title = document.createElement('div');
    title.className = 'noteItemTitle';
    title.innerHTML = (note.pinned ? '<span class="notePinMark">' + ICON.pin + '</span>' : '') + '<span></span>';
    title.lastChild.textContent = note.title || t('notes.untitled');
    const meta = document.createElement('div');
    meta.className = 'noteItemMeta';
    meta.textContent = fmtTime(note.updatedAt);
    item.append(title, meta);
    if (note.tags && note.tags.length) {
      const tags = document.createElement('div');
      for (const tag of note.tags) {
        const chip = document.createElement('span');
        chip.className = 'tagChip';
        chip.textContent = tag;
        tags.appendChild(chip);
      }
      item.appendChild(tags);
    }
    item.addEventListener('click', () => {
      selectedNoteId = note.id;
      renderNotebook();
    });
    item.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (window.__noteContextMenu) window.__noteContextMenu(note, e.clientX, e.clientY);
    });
    noteListEl.appendChild(item);
  }
  const note = selectedNote();
  const editor = document.getElementById('noteEditor');
  editor.style.visibility = note ? 'visible' : 'hidden';
  if (note && document.activeElement !== noteTitleEl
      && document.activeElement !== noteTagsEl
      && document.activeElement !== noteBodyEl) {
    noteTitleEl.value = note.title || '';
    noteTagsEl.value = (note.tags || []).join(', ');
    noteBodyEl.value = note.body || '';
  }
  const pinBtn = document.getElementById('notePinBtn');
  pinBtn.innerHTML = ICON.pin + ' ' + (note && note.pinned ? t('notes.unpin') : t('notes.pin'));
  pinBtn.classList.toggle('on', !!(note && note.pinned));
  const previewBtn = document.getElementById('notePreviewBtn');
  previewBtn.textContent = notePreviewOn ? t('notes.edit') : t('notes.preview');
  previewBtn.classList.toggle('on', notePreviewOn);
  document.getElementById('noteExportBtn').textContent = t('notes.export');
  document.getElementById('noteDeleteBtn').textContent = t('notes.delete');
  noteBodyEl.hidden = notePreviewOn;
  notePreviewEl.hidden = !notePreviewOn;
  if (notePreviewOn) {
    notePreviewEl.innerHTML = renderMarkdown(noteBodyEl.value);
  }
  if (window.__notebookEnhance) window.__notebookEnhance(note);
}

// Minimal, safe Markdown: HTML is escaped FIRST, then a small subset
// (headings, bold, italic, code, fenced code, lists, links) is applied
// to the escaped text. Links only http(s).
function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function renderMarkdown(src) {
  const lines = escapeHtml(src || '').split('\n');
  const out = [];
  let inCode = false;
  let listType = null;
  const inline = (line) => line
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g,
      '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  const closeList = () => {
    if (listType) { out.push(listType === 'ul' ? '</ul>' : '</ol>'); listType = null; }
  };
  for (const line of lines) {
    if (/^```/.test(line)) {
      closeList();
      out.push(inCode ? '</code></pre>' : '<pre><code>');
      inCode = !inCode;
      continue;
    }
    if (inCode) { out.push(line); continue; }
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      closeList();
      const level = heading[1].length;
      out.push('<h' + level + '>' + inline(heading[2]) + '</h' + level + '>');
      continue;
    }
    const ul = line.match(/^\s*[-*]\s+(.*)$/);
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ul || ol) {
      const want = ul ? 'ul' : 'ol';
      if (listType !== want) { closeList(); out.push('<' + want + '>'); listType = want; }
      out.push('<li>' + inline((ul || ol)[1]) + '</li>');
      continue;
    }
    closeList();
    if (line.trim()) out.push('<p>' + inline(line) + '</p>');
  }
  closeList();
  if (inCode) out.push('</code></pre>');
  return out.join('\n');
}

function queueNoteSave() {
  clearTimeout(noteSaveTimer);
  noteSaveTimer = setTimeout(async () => {
    const note = selectedNote();
    if (!note) return;
    const res = await window.api.saveNote({
      id: note.id,
      title: noteTitleEl.value,
      tags: noteTagsEl.value.split(',').map((x) => x.trim()).filter(Boolean),
      body: noteBodyEl.value,
    });
    if (res && res.ok) noteSavedEl.textContent = t('notes.saved');
  }, 500);
}
noteTitleEl.addEventListener('input', queueNoteSave);
noteTagsEl.addEventListener('input', queueNoteSave);
noteBodyEl.addEventListener('input', () => {
  queueNoteSave();
  if (notePreviewOn) notePreviewEl.innerHTML = renderMarkdown(noteBodyEl.value);
});
noteSearchEl.addEventListener('input', () => {
  noteSearchQuery = noteSearchEl.value;
  renderNotebook();
});
document.getElementById('noteNewBtn').addEventListener('click', async () => {
  const res = await window.api.saveNote({ title: '', body: '', tags: [], pinned: false });
  if (res && res.note) {
    selectedNoteId = res.note.id;
    notePreviewOn = false;
    renderNotebook();
    noteTitleEl.focus();
  }
});
document.getElementById('notePinBtn').addEventListener('click', async () => {
  const note = selectedNote();
  if (!note) return;
  await window.api.saveNote({ id: note.id, pinned: !note.pinned });
});
document.getElementById('notePreviewBtn').addEventListener('click', () => {
  notePreviewOn = !notePreviewOn;
  renderNotebook();
});
document.getElementById('noteDeleteBtn').addEventListener('click', async () => {
  const note = selectedNote();
  if (!note) return;
  selectedNoteId = null;
  await window.api.deleteNote(note.id);
});
document.getElementById('noteExportBtn').addEventListener('click', async () => {
  const note = selectedNote();
  if (!note) return;
  const res = await window.api.exportNote(note.id);
  if (res && res.ok) noteSavedEl.textContent = t('notes.exported', { path: res.path });
});

// ---------- Settings page ----------
function settingRow(label, hint, control) {
  const row = document.createElement('div');
  row.className = 'settingRow';
  const text = document.createElement('div');
  text.className = 'settingLabel';
  const lab = document.createElement('div');
  lab.textContent = label;
  text.appendChild(lab);
  if (hint) {
    const h = document.createElement('div');
    h.className = 'settingHint';
    h.textContent = hint;
    text.appendChild(h);
  }
  row.append(text, control);
  return row;
}
function switchControl(id, checked, onChange) {
  const wrap = document.createElement('label');
  wrap.className = 'switch';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = id;
  input.checked = !!checked;
  input.addEventListener('change', () => onChange(input.checked));
  const track = document.createElement('span');
  track.className = 'track';
  wrap.append(input, track);
  return wrap;
}
function selectControl(id, options, value, onChange) {
  const select = document.createElement('select');
  select.id = id;
  for (const [val, label] of options) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = label;
    select.appendChild(opt);
  }
  select.value = String(value);
  select.addEventListener('change', () => onChange(select.value));
  return select;
}
function numberControl(id, value, min, max, onChange) {
  const input = document.createElement('input');
  input.type = 'number';
  input.id = id;
  input.value = String(value);
  input.min = String(min);
  input.max = String(max);
  input.addEventListener('change', () => {
    const n = parseInt(input.value, 10);
    if (Number.isInteger(n)) onChange(Math.min(max, Math.max(min, n)));
  });
  return input;
}
function sectionEl(titleKey) {
  const section = document.createElement('div');
  section.className = 'settingsSection';
  const h = document.createElement('h3');
  h.textContent = t(titleKey);
  section.appendChild(h);
  return section;
}

function renderSettings() {
  document.getElementById('settingsTitle').textContent = t('settings.title');
  document.getElementById('settingsSub').textContent = '';
  const body = document.getElementById('settingsBody');
  body.innerHTML = '';
  const st = state.settings;

  const general = sectionEl('settings.general');
  general.appendChild(settingRow(t('settings.language'), '', selectControl(
    'setLanguage', [['id', 'Indonesia'], ['en', 'English']], state.locale,
    (v) => window.api.setLocale(v),
  )));
  general.appendChild(settingRow(t('settings.uiScale'), '', selectControl(
    'setUiScale',
    [70, 80, 90, 100, 110, 125, 150].map((n) => [n, n + '%']),
    st.uiScale,
    async (v) => {
      await window.api.setSettings({ uiScale: parseInt(v, 10) });
      applyColumnVisibility();
    },
  )));
  body.appendChild(general);

  const downloads = sectionEl('settings.downloads');
  const chooseBtn = document.createElement('button');
  chooseBtn.className = 'smallBtn';
  chooseBtn.id = 'setDownloadDirBtn';
  chooseBtn.type = 'button';
  chooseBtn.textContent = t('settings.choose');
  chooseBtn.addEventListener('click', () => window.api.pickDownloadDir());
  downloads.appendChild(settingRow(
    t('settings.downloadDir'),
    st.downloadDir || t('settings.downloadDirDefault'),
    chooseBtn,
  ));
  body.appendChild(downloads);

  const windowSection = sectionEl('settings.window');
  windowSection.appendChild(settingRow(t('settings.tray'), '', switchControl(
    'setTray', st.trayMinimize,
    (v) => window.api.setSettings({ trayMinimize: v }),
  )));
  body.appendChild(windowSection);

  const notifications = sectionEl('settings.notifications');
  notifications.appendChild(settingRow(t('settings.notifyDownload'), '', switchControl(
    'setNotify', st.notifyDownload,
    (v) => window.api.setSettings({ notifyDownload: v }),
  )));
  notifications.appendChild(settingRow(t('settings.notifySound'), '', switchControl(
    'setNotifySound', st.notifySound,
    (v) => window.api.setSettings({ notifySound: v }),
  )));
  body.appendChild(notifications);

  const accounts = sectionEl('settings.accounts');
  accounts.appendChild(settingRow(t('settings.keepAlive'), '', numberControl(
    'setKeepAlive', st.keepAliveMax, 2, 24,
    (v) => window.api.setSettings({ keepAliveMax: v }),
  )));
  accounts.appendChild(settingRow(t('settings.idleReclaim'), '', numberControl(
    'setIdleReclaim', st.idleReclaimMin, 0, 1440,
    (v) => window.api.setSettings({ idleReclaimMin: v }),
  )));
  body.appendChild(accounts);

  const proxySection = sectionEl('settings.proxy');
  proxySection.appendChild(settingRow(
    state.proxy.activeName
      ? t('settings.proxyActive', { name: state.proxy.activeName })
      : t('settings.proxyNone'),
    '', document.createElement('span'),
  ));
  body.appendChild(proxySection);

  const backup = sectionEl('settings.backup');
  const backupHint = document.createElement('p');
  backupHint.style.cssText = 'font-size:13px;color:var(--muted);line-height:1.6;margin-bottom:12px';
  backupHint.textContent = t('settings.backupHint');
  backup.appendChild(backupHint);
  const password = document.createElement('input');
  password.type = 'password';
  password.id = 'backupPassword';
  password.placeholder = t('settings.backupPassword');
  password.autocomplete = 'new-password';
  const backupStatus = document.createElement('p');
  backupStatus.id = 'backupStatus';
  backupStatus.setAttribute('aria-live', 'polite');
  const exportBtn = document.createElement('button');
  exportBtn.className = 'smallBtn';
  exportBtn.id = 'backupExportBtn';
  exportBtn.type = 'button';
  exportBtn.textContent = t('settings.backupExport');
  exportBtn.addEventListener('click', async () => {
    if (!password.value) {
      backupStatus.textContent = t('settings.backupNeedPassword');
      return;
    }
    const res = await window.api.exportBackup(password.value);
    backupStatus.textContent = res && res.ok
      ? t('settings.backupDone', { path: res.path })
      : (res && res.code === 'cancelled' ? '' : t('settings.backupFailed', {
        error: (res && (res.error || res.code)) || t('sync.unknownError'),
      }));
  });
  const importBtn = document.createElement('button');
  importBtn.className = 'smallBtn';
  importBtn.id = 'backupImportBtn';
  importBtn.type = 'button';
  importBtn.textContent = t('settings.backupImport');
  importBtn.addEventListener('click', async () => {
    if (!password.value) {
      backupStatus.textContent = t('settings.backupNeedPassword');
      return;
    }
    const res = await window.api.importBackup(password.value);
    if (res && res.ok) {
      backupStatus.textContent = t('settings.backupImported', res.counts);
    } else if (res && res.code === 'wrong-password') {
      backupStatus.textContent = t('settings.backupWrongPassword');
    } else if (res && res.code === 'cancelled') {
      backupStatus.textContent = '';
    } else {
      backupStatus.textContent = t('settings.backupFailed', {
        error: (res && (res.error || res.code)) || t('sync.unknownError'),
      });
    }
  });
  const backupRow = document.createElement('div');
  backupRow.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap';
  password.style.cssText = 'flex:1;min-width:200px;padding:9px 12px;border-radius:10px;border:1px solid var(--border);background:var(--input-bg);color:var(--text)';
  backupRow.append(password, exportBtn, importBtn);
  backup.append(backupRow, backupStatus);
  body.appendChild(backup);

  const shortcuts = sectionEl('settings.shortcuts');
  const sc1 = document.createElement('div');
  sc1.className = 'settingRow';
  sc1.textContent = t('settings.shortcutSwitch');
  const sc2 = document.createElement('div');
  sc2.className = 'settingRow';
  sc2.textContent = t('settings.shortcutZoom');
  shortcuts.append(sc1, sc2);
  body.appendChild(shortcuts);

  const about = sectionEl('settings.about');
  const aboutRow = document.createElement('div');
  aboutRow.className = 'settingRow';
  aboutRow.textContent = t('settings.version', { version: state.version || '1.2.0' })
    + ' · ' + t('disclaimer');
  about.appendChild(aboutRow);
  body.appendChild(about);
}

// ---------- Account settings dialog ----------
const accountOverlay = document.getElementById('accountOverlay');
let accountDialogTarget = null;

function openAccountDialog(account) {
  accountDialogTarget = account;
  window.api.modalOpen(true);
  document.getElementById('accountDialogTitle').textContent = t('account.settingsTitle');
  document.getElementById('accountNameLabel').textContent = t('account.name');
  document.getElementById('accountNameInput').value = account.name;
  document.getElementById('accountFavLabel').textContent = t('account.favorite');
  document.getElementById('accountFavInput').checked = !!account.favorite;
  document.getElementById('accountAvatarLabel').textContent = t('account.avatar');
  document.getElementById('accountAvatarHint').textContent = t('account.avatarHint');
  document.getElementById('accountAvatarChangeBtn').textContent = t('account.avatarChange');
  const avatarRemoveBtn = document.getElementById('accountAvatarRemoveBtn');
  avatarRemoveBtn.textContent = t('account.avatarRemove');
  avatarRemoveBtn.disabled = !account.avatar;
  const avatarPreview = document.getElementById('accountAvatarPreview');
  avatarPreview.innerHTML = '';
  avatarPreview.appendChild(buildAvatarTile(account));
  document.getElementById('accountProxyLabel').textContent = t('account.proxyChoice');
  const select = document.getElementById('accountProxySelect');
  select.innerHTML = '';
  const options = [
    ['global', t('account.proxyGlobal')
      + (state.proxy.activeName ? ' (' + state.proxy.activeName + ')' : '')],
    ['direct', t('account.proxyDirect')],
    ...(state.proxy.presets || []).map((p) => [p.id, p.name]),
  ];
  for (const [value, label] of options) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    select.appendChild(opt);
  }
  select.value = account.proxyChoice || 'global';
  if (!options.some(([v]) => v === select.value)) select.value = 'global';
  document.getElementById('accountZoomReset').textContent = t('account.zoomReset');
  document.getElementById('accountDeleteBtn').textContent = t('account.delete');
  document.getElementById('accountCookieTitle').textContent = t('account.cookieImport');
  document.getElementById('accountCookieHint').textContent = t('account.cookieHint');
  const cookieText = document.getElementById('accountCookieText');
  cookieText.value = '';
  cookieText.placeholder = t('account.cookiePlaceholder');
  document.getElementById('accountCookieFileBtn').textContent = t('account.cookieFile');
  document.getElementById('accountCookieImportBtn').textContent = t('account.cookieImportBtn');
  document.getElementById('accountCookieResult').textContent = '';
  document.getElementById('accountCancelBtn').textContent = t('account.cancel');
  document.getElementById('accountSaveBtn').textContent = t('account.save');
  accountOverlay.classList.add('show');
}
function closeAccountDialog() {
  accountOverlay.classList.remove('show');
  accountDialogTarget = null;
  window.api.modalOpen(false);
}
document.getElementById('accountCancelBtn').addEventListener('click', closeAccountDialog);
accountOverlay.addEventListener('click', (e) => {
  if (e.target === accountOverlay) closeAccountDialog();
});
document.getElementById('accountSaveBtn').addEventListener('click', async () => {
  if (!accountDialogTarget) return;
  const res = await window.api.updateAccount({
    id: accountDialogTarget.id,
    name: document.getElementById('accountNameInput').value,
    favorite: document.getElementById('accountFavInput').checked,
    proxyChoice: document.getElementById('accountProxySelect').value,
  });
  if (res && res.ok) {
    closeAccountDialog();
  } else {
    document.getElementById('accountCookieResult').textContent = proxyErrorText(res);
  }
});
document.getElementById('accountZoomReset').addEventListener('click', async () => {
  if (accountDialogTarget) await window.api.zoomAccount(accountDialogTarget.id, 'reset');
});
document.getElementById('accountAvatarChangeBtn').addEventListener('click', () => {
  if (accountDialogTarget && window.__pickAccountAvatar) {
    window.__pickAccountAvatar(accountDialogTarget);
  }
});
document.getElementById('accountAvatarRemoveBtn').addEventListener('click', async () => {
  if (!accountDialogTarget) return;
  const res = await window.api.removeAccountAvatar(accountDialogTarget.id);
  if (res && res.ok) {
    accountDialogTarget = { ...accountDialogTarget, avatar: null };
    openAccountDialog(accountDialogTarget);
    if (window.__toast) window.__toast('success', t('account.avatarRemoved'));
  }
});
document.getElementById('accountDeleteBtn').addEventListener('click', () => {
  const account = accountDialogTarget;
  closeAccountDialog();
  if (account) openDeleteModal(account);
});
const accountCookieFile = document.getElementById('accountCookieFile');
document.getElementById('accountCookieFileBtn').addEventListener('click', () => accountCookieFile.click());
accountCookieFile.addEventListener('change', () => {
  const file = accountCookieFile.files && accountCookieFile.files[0];
  accountCookieFile.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    document.getElementById('accountCookieText').value = String(reader.result || '');
  };
  reader.readAsText(file);
});
document.getElementById('accountCookieImportBtn').addEventListener('click', async () => {
  if (!accountDialogTarget) return;
  const result = document.getElementById('accountCookieResult');
  const res = await window.api.importCookies(
    accountDialogTarget.id,
    document.getElementById('accountCookieText').value,
  );
  result.textContent = res && res.ok
    ? t('account.cookieDone', res)
    : t('account.cookieInvalid');
});


window.api.onState((newState) => { state = newState; render(); applyColumnVisibility(); });
window.api.onNavState(renderNav);
applyColumnVisibility();
window.api.getState().then((s) => { state = s; render(); });
