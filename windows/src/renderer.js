'use strict';

// Renderer for the Windows sidebar + toolbar. All user-visible copy comes
// from the shared string table (i18n.js, loaded before this file) via t();
// nothing user-facing is hardcoded in Indonesian here. The active locale
// arrives with the state from main.js, and switching it re-renders the
// whole UI immediately (set-locale -> sendState -> onState -> render()).

let state = { accounts: [], activeAccountId: null, theme: 'dark', locale: 'id', services: [], proxy: { activeId: null, activeName: null } };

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
const brandTagline = document.getElementById('brandTagline');
const brandLogo = document.getElementById('brandLogo');
const ledgerLine = document.getElementById('ledgerLine');
const ledgerAccounts = document.getElementById('ledgerAccounts');
const ledgerServices = document.getElementById('ledgerServices');
const ledgerFavs = document.getElementById('ledgerFavs');
const ledgerAccountsLabel = document.getElementById('ledgerAccountsLabel');
const ledgerServicesLabel = document.getElementById('ledgerServicesLabel');
const ledgerFavsLabel = document.getElementById('ledgerFavsLabel');

function pad2(n) { return String(n).padStart(2, '0'); }
const pageTitle = document.getElementById('pageTitle');
const serviceTag = document.getElementById('serviceTag');
const backBtn = document.getElementById('backBtn');
const fwdBtn = document.getElementById('fwdBtn');
const reloadBtn = document.getElementById('reloadBtn');
const homeBtn = document.getElementById('homeBtn');
const extBtn = document.getElementById('extBtn');
const zoomWrap = document.getElementById('zoomWrap');
const zoomOutBtn = document.getElementById('zoomOutBtn');
const zoomInBtn = document.getElementById('zoomInBtn');
const zoomLabel = document.getElementById('zoomLabel');
const themeBtn = document.getElementById('themeBtn');
const langBtn = document.getElementById('langBtn');
const addBtn = document.getElementById('addBtn');
const exportSyncBtn = document.getElementById('exportSyncBtn');
const importSyncBtn = document.getElementById('importSyncBtn');
const proxyBtn = document.getElementById('proxyBtn');
const syncStatus = document.getElementById('syncStatus');
const disclaimerEl = document.getElementById('disclaimer');
const placeholderTitle = document.getElementById('placeholderTitle');
const placeholderBody = document.getElementById('placeholderBody');
const placeholderHint = document.getElementById('placeholderHint');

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
  upload: svgIcon('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>'),
  download: svgIcon('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>'),
  home: svgIcon('<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.8V21h14V9.8"/>'),
  external: svgIcon('<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14L21 3"/>'),
  globe: svgIcon('<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>'),
};

function serviceOf(account) {
  return state.services.find((s) => s.id === account.serviceId) || state.services[0] || { name: '?', color: '#888888' };
}

function applyTheme() {
  // The footer theme button is icon-only (no text) to save space.
  document.body.classList.toggle('light', state.theme === 'light');
  themeBtn.innerHTML = state.theme === 'light' ? ICON.sun : ICON.moon;
  themeBtn.title = state.theme === 'light' ? t('theme.lightTitle') : t('theme.darkTitle');
  themeBtn.setAttribute('aria-label', themeBtn.title);
}

// Static (non-list) copy: brand, ledger labels, toolbar, footer, placeholder,
// modal chrome. Re-applied on every render so a locale switch re-renders
// the whole UI immediately.
function applyStrings() {
  document.documentElement.lang = state.locale;
  brandTagline.textContent = t('brand.tagline');
  brandLogo.alt = t('brand.logoAlt');
  ledgerLine.setAttribute('aria-label', t('ledger.aria'));
  ledgerAccountsLabel.textContent = t('ledger.accounts');
  ledgerServicesLabel.textContent = t('ledger.services');
  ledgerFavsLabel.textContent = t('ledger.favorites');
  addBtn.innerHTML = ICON.plus + '<span>' + t('add.addAccount') + '</span>';
  exportSyncBtn.title = t('export.title');
  exportSyncBtn.setAttribute('aria-label', t('export.title'));
  dlPopClose.title = t('dl.close');
  dlPopClose.setAttribute('aria-label', t('dl.close'));
  importSyncBtn.title = t('import.title');
  importSyncBtn.setAttribute('aria-label', t('import.title'));
  themeBtn.title = t('theme.title');
  themeBtn.setAttribute('aria-label', t('theme.title'));
  langBtn.textContent = state.locale.toUpperCase();
  langBtn.title = t('lang.title');
  langBtn.setAttribute('aria-label', t('lang.aria'));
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
  proxyBtn.title = proxyActiveName
    ? t('proxy.buttonActiveTitle', { name: proxyActiveName })
    : t('proxy.buttonTitle');
  proxyBtn.setAttribute('aria-label', proxyBtn.title);
  proxyBtn.classList.toggle('active', !!(state.proxy && state.proxy.activeId));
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

function renderSticker() {
  const active = state.accounts.find((a) => a.id === state.activeAccountId);
  if (!active) {
    serviceTag.hidden = true;
    return;
  }
  serviceTag.hidden = false;
  serviceTag.textContent = serviceOf(active).name;
}

// The ledger counts what the list is currently showing.
function renderLedger(visible) {
  const servicesInUse = state.services.filter(
    (s) => visible.some((a) => a.serviceId === s.id),
  ).length;
  ledgerAccounts.textContent = pad2(visible.length);
  ledgerServices.textContent = pad2(servicesInUse);
  ledgerFavs.textContent = pad2(visible.filter((a) => a.favorite).length);
}

function buildAccountRow(account, service, idx) {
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
  badge.textContent = pad2(idx);

  const meta = document.createElement('div');
  meta.className = 'meta';
  const name = document.createElement('div');
  name.className = 'name';
  name.textContent = account.name;
  // Minimalist account row: name only. The number is already in the badge,
  // the service is already in the panel header, and Ctrl+1-9 keep working.
  meta.append(name);

  const renameBtn = document.createElement('button');
  renameBtn.className = 'iconBtn';
  renameBtn.innerHTML = ICON.pencil;
  renameBtn.title = t('account.renameTitle');
  renameBtn.setAttribute('aria-label', t('account.renameAria', { name: account.name }));
  renameBtn.addEventListener('click', (e) => { e.stopPropagation(); openNameModal('rename', account); });

  const delBtn = document.createElement('button');
  delBtn.className = 'iconBtn danger';
  delBtn.innerHTML = ICON.trash;
  delBtn.title = t('account.deleteTitle');
  delBtn.setAttribute('aria-label', t('account.deleteAria', { name: account.name }));
  delBtn.addEventListener('click', (e) => { e.stopPropagation(); openDeleteModal(account); });

  row.append(rail, badge, meta, renameBtn, delBtn);
  row.addEventListener('click', () => window.api.switchAccount(account.id));
  row.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      window.api.switchAccount(account.id);
    }
  });
  return row;
}

function render() {
  applyStrings();
  applyTheme();
  renderSticker();
  // No provider filter: the app is Muse-only, so the list always shows
  // every visible account (main.js already hides accounts whose service
  // is unknown — their data stays in the store, they just are not shown).
  const visible = state.accounts;
  renderLedger(visible);

  listEl.innerHTML = '';
  if (!visible.length) {
    const div = document.createElement('div');
    div.id = 'emptyList';
    div.textContent = t('empty.noAccounts');
    listEl.appendChild(div);
    return;
  }
  // Displayed-number order follows render order (favorites band first, then
  // service panels), as before: numbers come from the displayed list,
  // not from the stored order.
  let globalIndex = 0;
  const nextIndex = () => { globalIndex += 1; return globalIndex; };

  // The Breakout: favorites shown once, in the dark "Main switch" band,
  // and not repeated in their service panel (narrow sidebar).
  const favorites = visible.filter((a) => a.favorite);
  if (favorites.length) {
    const band = document.createElement('section');
    band.id = 'favBand';
    band.setAttribute('aria-label', t('fav.aria'));
    const head = document.createElement('div');
    head.className = 'favHead';
    const h2 = document.createElement('h2');
    h2.textContent = t('fav.band');
    const tag = document.createElement('span');
    tag.className = 'countTag';
    tag.textContent = t('fav.count', { count: pad2(favorites.length) });
    head.append(h2, tag);
    band.appendChild(head);
    for (const account of favorites) {
      band.appendChild(buildAccountRow(account, serviceOf(account), nextIndex()));
    }
    listEl.appendChild(band);
  }

  for (const service of state.services) {
    // Favorites are already in the band; panels hold non-favorites only.
    const accounts = visible.filter((a) => a.serviceId === service.id && !a.favorite);
    if (!accounts.length) continue;
    const panel = document.createElement('section');
    panel.className = 'servicePanel';
    panel.setAttribute('aria-label', t('service.aria', { name: service.name }));
    const rule = document.createElement('div');
    rule.className = 'panelRule';
    rule.style.background = service.color;
    const head = document.createElement('div');
    head.className = 'groupHead';
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.style.background = service.color;
    const title = document.createElement('span');
    title.className = 'groupTitle';
    title.textContent = service.name;
    const tag = document.createElement('span');
    tag.className = 'countTag';
    // The service's total account count (including favorites shown in the
    // top band), same as the web v2 service panel StickerTag.
    tag.textContent = t('service.count', { count: pad2(visible.filter((a) => a.serviceId === service.id).length) });
    head.append(chip, title, tag);
    panel.append(rule, head);
    for (const account of accounts) {
      panel.appendChild(buildAccountRow(account, service, nextIndex()));
    }
    listEl.appendChild(panel);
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

proxyBtn.innerHTML = ICON.globe;
proxyBtn.addEventListener('click', openProxyModal);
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
  if (e.key === 'Escape') { closeNameModal(); delOverlay.classList.remove('show'); deleteTarget = null; proxyOverlay.classList.remove('show'); window.api.modalOpen(false); }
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
themeBtn.addEventListener('click', () => window.api.setTheme(state.theme === 'light' ? 'dark' : 'light'));
langBtn.addEventListener('click', () => window.api.setLocale(state.locale === 'id' ? 'en' : 'id'));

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
      dlPopRing.textContent = '✓';
    } else {
      const text = t('dl.failed', { file: d.filename, state: d.state });
      dlStatus.textContent = text;
      dlPopStatus.textContent = text;
      dlPopMeta.textContent = '';
      dlFill.style.width = '0%';
      dlPopFill.style.width = '0%';
      dlPopRing.className = 'failed';
      dlPopRing.textContent = '✕';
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

exportSyncBtn.innerHTML = ICON.upload;
exportSyncBtn.addEventListener('click', async () => {
  syncStatus.textContent = t('sync.exporting');
  const res = await window.api.exportSync();
  if (res && res.ok) syncStatus.textContent = t('sync.exported', { path: res.path });
  else syncStatus.textContent = syncErrorText(res, 'sync.exportFailed');
});

importSyncBtn.innerHTML = ICON.download;
importSyncBtn.addEventListener('click', async () => {
  syncStatus.textContent = t('sync.importing');
  const res = await window.api.importSync();
  if (res && res.ok) syncStatus.textContent = formatSummary(res.summary);
  else syncStatus.textContent = syncErrorText(res, 'sync.importFailed');
});

function renderNav(nav) {
  const has = !!nav.hasView;
  backBtn.disabled = !has || !nav.canGoBack;
  fwdBtn.disabled = !has || !nav.canGoForward;
  reloadBtn.disabled = !has;
  homeBtn.disabled = !has;
  extBtn.disabled = !has;
  pageTitle.textContent = has ? (nav.title || nav.url || '') : '';
  renderZoom(nav.zoom || 1, has);
}

window.api.onState((newState) => { state = newState; render(); });
window.api.onNavState(renderNav);
window.api.getState().then((s) => { state = s; render(); });
