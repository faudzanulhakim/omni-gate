'use strict';

// Omni-Gate Sync v1 — file-based sync logic, PURE (no Electron).
// Only dependency: node:crypto (for UUIDs).
// Used by windows/src/main.js. Rules follow docs/SYNC.md:
// identity = syncId, last-write-wins merge per syncId, services first
// then accounts, tombstones (soft-deletes) sync along, never
// deleting newer local data.
//
// Cross-platform field decision: Windows has no UI for
// loginHint / plan / note / favorite, but those fields are STORED
// as optional fields on Windows account objects (not displayed),
// so they survive a Windows -> web/Android round-trip.
// buildSyncPayload exports them, mergeSyncPayload keeps them.

const crypto = require('node:crypto');

function newSyncId() {
  return crypto.randomUUID();
}

function nowIso() {
  return new Date().toISOString();
}

function customServiceKey(syncId) {
  return 'custom-' + syncId;
}

function isCustomServiceKey(key) {
  return typeof key === 'string' && key.startsWith('custom-') && key.length > 'custom-'.length;
}

// ---------- util internal ----------

function parseTime(value) {
  if (typeof value !== 'string' || !value) return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
}

function bySyncId(a, b) {
  if (a.syncId < b.syncId) return -1;
  if (a.syncId > b.syncId) return 1;
  return 0;
}

function isNonEmptyString(v) {
  return typeof v === 'string' && v.length > 0;
}

function isHexColor(v) {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
}

function isHttpUrl(v) {
  return typeof v === 'string' && v.length >= 1 && v.length <= 300 &&
    (v.startsWith('http://') || v.startsWith('https://'));
}

// Normalize + validate one incoming account record (SYNC.md §7).
// Return the normalized record, or null when invalid (skipped).
// Unknown fields are ignored; missing optional fields get defaults.
// builtinServiceIds (when given): built-in serviceIds not in
// the list are rejected, so all three platforms reject orphan accounts the same way.
function normalizeAccountRecord(rec, builtinServiceIds) {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return null;
  if (!isNonEmptyString(rec.syncId)) return null;
  if (parseTime(rec.updatedAt) === null) return null;
  const deletedAt = rec.deletedAt === undefined ? null : rec.deletedAt;
  if (deletedAt !== null && parseTime(deletedAt) === null) return null;
  if (!isNonEmptyString(rec.serviceId)) return null;

  // Valid payload shape: serviceId "custom" + serviceSyncId.
  // The "custom-<syncId>" shape is never produced by any exporter,
  // but is accepted defensively: the suffix is used as serviceSyncId.
  let serviceId = rec.serviceId;
  let serviceSyncId = rec.serviceSyncId === undefined ? null : rec.serviceSyncId;
  if (serviceId === 'custom') {
    if (!isNonEmptyString(serviceSyncId)) return null;
  } else if (isCustomServiceKey(serviceId)) {
    serviceSyncId = serviceId.slice('custom-'.length);
    serviceId = 'custom';
  } else {
    serviceSyncId = null;
  }
  if (
    Array.isArray(builtinServiceIds) &&
    serviceId !== 'custom' &&
    !builtinServiceIds.includes(serviceId)
  ) {
    return null;
  }

  if (typeof rec.label !== 'string' || rec.label.length < 1 || rec.label.length > 80) return null;
  const loginHint = rec.loginHint === undefined ? '' : rec.loginHint;
  if (typeof loginHint !== 'string' || loginHint.length > 120) return null;
  const plan = rec.plan === undefined ? '' : rec.plan;
  if (typeof plan !== 'string' || plan.length > 60) return null;
  const note = rec.note === undefined ? '' : rec.note;
  if (typeof note !== 'string' || note.length > 300) return null;
  const favorite = rec.favorite === undefined ? false : rec.favorite;
  if (typeof favorite !== 'boolean') return null;

  return {
    syncId: rec.syncId,
    serviceId,
    serviceSyncId,
    label: rec.label,
    loginHint,
    plan,
    note,
    favorite,
    updatedAt: rec.updatedAt,
    deletedAt,
  };
}

// Normalize + validate one incoming custom service record (SYNC.md §7).
function normalizeServiceRecord(rec) {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return null;
  if (!isNonEmptyString(rec.syncId)) return null;
  if (parseTime(rec.updatedAt) === null) return null;
  const deletedAt = rec.deletedAt === undefined ? null : rec.deletedAt;
  if (deletedAt !== null && parseTime(deletedAt) === null) return null;
  if (typeof rec.name !== 'string' || rec.name.length < 1 || rec.name.length > 60) return null;
  if (!isHttpUrl(rec.url)) return null;
  if (!isHexColor(rec.color)) return null;
  return {
    syncId: rec.syncId,
    name: rec.name,
    url: rec.url,
    color: rec.color,
    updatedAt: rec.updatedAt,
    deletedAt,
  };
}

// Content comparison (excluding updatedAt) for conflict detection, §6 rule 4.
function accountContentEqual(local, incoming) {
  const localServiceId = isCustomServiceKey(local.serviceId)
    ? 'custom'
    : local.serviceId;
  const localServiceSyncId = local.serviceSyncId !== undefined && local.serviceSyncId !== null
    ? local.serviceSyncId
    : (isCustomServiceKey(local.serviceId) ? local.serviceId.slice('custom-'.length) : null);
  return localServiceId === incoming.serviceId &&
    localServiceSyncId === incoming.serviceSyncId &&
    local.name === incoming.label &&
    (local.loginHint === undefined ? '' : local.loginHint) === incoming.loginHint &&
    (local.plan === undefined ? '' : local.plan) === incoming.plan &&
    (local.note === undefined ? '' : local.note) === incoming.note &&
    (local.favorite === undefined ? false : local.favorite) === incoming.favorite &&
    (local.deletedAt === undefined ? null : local.deletedAt) === incoming.deletedAt;
}

function serviceContentEqual(local, incoming) {
  return local.name === incoming.name &&
    local.url === incoming.url &&
    local.color === incoming.color &&
    (local.deletedAt === undefined ? null : local.deletedAt) === incoming.deletedAt;
}

// Normalize + validate one incoming notebook record. Notebook entries
// sync like accounts: identity = syncId, LWW, tombstones spread deletes.
// Older sync files have no `notebook` array at all — that stays valid.
function normalizeNoteRecord(rec) {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return null;
  if (!isNonEmptyString(rec.syncId)) return null;
  if (parseTime(rec.updatedAt) === null) return null;
  const deletedAt = rec.deletedAt === undefined ? null : rec.deletedAt;
  if (deletedAt !== null && parseTime(deletedAt) === null) return null;
  if (typeof rec.title !== 'string' || rec.title.length > 200) return null;
  if (typeof rec.body !== 'string' || rec.body.length > 200000) return null;
  const tags = rec.tags === undefined ? [] : rec.tags;
  if (!Array.isArray(tags) || tags.length > 20 ||
      tags.some((x) => typeof x !== 'string' || x.length > 40)) return null;
  const pinned = rec.pinned === undefined ? false : rec.pinned;
  if (typeof pinned !== 'boolean') return null;
  return {
    syncId: rec.syncId, title: rec.title, body: rec.body,
    tags: [...tags], pinned, updatedAt: rec.updatedAt, deletedAt,
  };
}

function noteContentEqual(local, incoming) {
  return (local.title || '') === incoming.title &&
    (local.body || '') === incoming.body &&
    JSON.stringify(local.tags || []) === JSON.stringify(incoming.tags) &&
    (local.pinned === undefined ? false : local.pinned) === incoming.pinned &&
    (local.deletedAt === undefined ? null : local.deletedAt) === incoming.deletedAt;
}

// ---------- migrasi (SYNC.md §8) ----------

// In-place migration: every account / custom service without a syncId gets a new UUID,
// updatedAt = createdAt when present and valid, otherwise = migration
// time, deletedAt = null when undefined. Custom accounts (serviceId
// "custom-<syncId>") get serviceSyncId from the suffix when empty.
// Local ids, sessions, and partitions are NOT changed. Return true when anything changed.
function ensureSyncFields(store) {
  if (!store || typeof store !== 'object') return false;
  if (!Array.isArray(store.accounts)) store.accounts = [];
  if (store.customServices !== undefined && !Array.isArray(store.customServices)) {
    store.customServices = [];
  }
  const migrationNow = nowIso();
  let changed = false;

  const ensureCommon = (rec) => {
    if (!isNonEmptyString(rec.syncId)) {
      rec.syncId = newSyncId();
      changed = true;
    }
    if (parseTime(rec.updatedAt) === null) {
      const created = parseTime(rec.createdAt);
      rec.updatedAt = created !== null ? new Date(created).toISOString() : migrationNow;
      changed = true;
    }
    if (rec.deletedAt === undefined) {
      rec.deletedAt = null;
      changed = true;
    }
  };

  for (const account of store.accounts) {
    if (!account || typeof account !== 'object') continue;
    ensureCommon(account);
    if (isCustomServiceKey(account.serviceId)) {
      const suffix = account.serviceId.slice('custom-'.length);
      if (!isNonEmptyString(account.serviceSyncId)) {
        account.serviceSyncId = suffix;
        changed = true;
      }
    } else if (account.serviceSyncId === undefined) {
      account.serviceSyncId = null;
      changed = true;
    }
  }

  if (store.notebook !== undefined && !Array.isArray(store.notebook)) {
    store.notebook = [];
    changed = true;
  }
  if (Array.isArray(store.notebook)) {
    for (const note of store.notebook) {
      if (!note || typeof note !== 'object') continue;
      ensureCommon(note);
    }
  }

  if (Array.isArray(store.customServices)) {
    for (const service of store.customServices) {
      if (!service || typeof service !== 'object') continue;
      ensureCommon(service);
      if (isNonEmptyString(service.syncId) && service.id !== customServiceKey(service.syncId)) {
        service.id = customServiceKey(service.syncId);
        changed = true;
      }
    }
  }
  return changed;
}

// ---------- export (SYNC.md §1–§4) ----------

// Build the sync payload from the local store. Accounts + services sorted by syncId,
// INCLUDING tombstones (so deletions spread too). Built-in accounts:
// serviceId as-is + serviceSyncId null. Custom accounts: serviceId "custom"
// + serviceSyncId. loginHint/plan/note/favorite come from the account's
// optional fields when present, otherwise empty/false defaults.
function buildSyncPayload(store, exportedBy) {
  const accounts = (store && Array.isArray(store.accounts) ? store.accounts : [])
    .filter((a) => a && isNonEmptyString(a.syncId))
    .map((a) => {
      const custom = isCustomServiceKey(a.serviceId);
      return {
        syncId: a.syncId,
        serviceId: custom ? 'custom' : a.serviceId,
        serviceSyncId: custom
          ? (isNonEmptyString(a.serviceSyncId) ? a.serviceSyncId : a.serviceId.slice('custom-'.length))
          : null,
        label: typeof a.name === 'string' ? a.name : '',
        loginHint: typeof a.loginHint === 'string' ? a.loginHint : '',
        plan: typeof a.plan === 'string' ? a.plan : '',
        note: typeof a.note === 'string' ? a.note : '',
        favorite: typeof a.favorite === 'boolean' ? a.favorite : false,
        updatedAt: typeof a.updatedAt === 'string' && a.updatedAt ? a.updatedAt : nowIso(),
        deletedAt: a.deletedAt === undefined ? null : a.deletedAt,
      };
    })
    .sort(bySyncId);

  const services = (store && Array.isArray(store.customServices) ? store.customServices : [])
    .filter((s) => s && isNonEmptyString(s.syncId))
    .map((s) => ({
      syncId: s.syncId,
      name: typeof s.name === 'string' ? s.name : '',
      url: typeof s.url === 'string' ? s.url : '',
      color: typeof s.color === 'string' ? s.color : '#888888',
      updatedAt: typeof s.updatedAt === 'string' && s.updatedAt ? s.updatedAt : nowIso(),
      deletedAt: s.deletedAt === undefined ? null : s.deletedAt,
    }))
    .sort(bySyncId);

  const notebook = (store && Array.isArray(store.notebook) ? store.notebook : [])
    .filter((n) => n && isNonEmptyString(n.syncId))
    .map((n) => ({
      syncId: n.syncId,
      title: typeof n.title === 'string' ? n.title : '',
      body: typeof n.body === 'string' ? n.body : '',
      tags: Array.isArray(n.tags) ? n.tags.filter((x) => typeof x === 'string') : [],
      pinned: typeof n.pinned === 'boolean' ? n.pinned : false,
      updatedAt: typeof n.updatedAt === 'string' && n.updatedAt ? n.updatedAt : nowIso(),
      deletedAt: n.deletedAt === undefined ? null : n.deletedAt,
    }))
    .sort(bySyncId);

  return {
    format: 'omni-gate-sync',
    version: 1,
    exportedAt: nowIso(),
    exportedBy: exportedBy || 'windows',
    accounts,
    services,
    notebook,
  };
}

// ---------- validasi top-level (SYNC.md §7) ----------

// Strict top-level validation. The whole file is rejected only for:
// wrong format/version/arrays. Invalid JSON and size > 1 MB
// are handled by the caller (parse / stat) before this function runs.
function validateSyncPayload(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errors: ['notObject'] };
  }
  if (obj.format !== 'omni-gate-sync') errors.push('badFormat');
  if (obj.version !== 1) errors.push('badVersion');
  if (!Array.isArray(obj.accounts)) errors.push('badAccounts');
  if (!Array.isArray(obj.services)) errors.push('badServices');
  if (obj.notebook !== undefined && !Array.isArray(obj.notebook)) errors.push('badNotebook');
  return { ok: errors.length === 0, errors };
}

// ---------- merge (SYNC.md §6) ----------

// Apply the LWW merge per syncId: services first, then accounts.
// Mutates store.accounts / store.customServices (customServices is created
// when missing). Never deletes newer local data.
// options.builtinServiceIds (optional): the list of accepted built-in service keys;
// when not given, any non-empty serviceId is accepted.
// Return { summary, purgedAccounts } — purgedAccounts = accounts that
// NEWLY became tombstones in this merge (main.js closes their view +
// clears their session).
function mergeSyncPayload(store, payload, options) {
  const builtinServiceIds =
    options && Array.isArray(options.builtinServiceIds)
      ? options.builtinServiceIds
      : null;
  if (!store || typeof store !== 'object') store = { accounts: [], customServices: [] };
  if (!Array.isArray(store.accounts)) store.accounts = [];
  if (!Array.isArray(store.customServices)) store.customServices = [];
  if (!Array.isArray(store.notebook)) store.notebook = [];

  const summary = {
    added: 0, updated: 0, deleted: 0, conflicts: 0, skipped: 0,
    servicesAdded: 0, servicesUpdated: 0, servicesDeleted: 0,
    notesAdded: 0, notesUpdated: 0, notesDeleted: 0,
  };
  const purgedAccounts = [];

  const incomingServices = Array.isArray(payload && payload.services) ? payload.services : [];
  const incomingAccounts = Array.isArray(payload && payload.accounts) ? payload.accounts : [];

  // 1) Services first.
  for (const rec of incomingServices) {
    const n = normalizeServiceRecord(rec);
    if (!n) {
      summary.skipped += 1;
      continue;
    }
    const local = store.customServices.find((s) => s.syncId === n.syncId);
    if (!local) {
      // Rule 5: tombstones for unknown syncIds are ignored.
      if (n.deletedAt !== null) continue;
      store.customServices.push({
        id: customServiceKey(n.syncId),
        syncId: n.syncId,
        name: n.name,
        url: n.url,
        color: n.color,
        updatedAt: n.updatedAt,
        deletedAt: null,
      });
      summary.servicesAdded += 1;
      continue;
    }
    const localTime = parseTime(local.updatedAt) ?? 0;
    const incomingTime = parseTime(n.updatedAt);
    if (incomingTime > localTime) {
      const wasActive = !local.deletedAt;
      const nowTombstone = n.deletedAt !== null;
      local.name = n.name;
      local.url = n.url;
      local.color = n.color;
      local.updatedAt = n.updatedAt;
      local.deletedAt = n.deletedAt;
      local.id = customServiceKey(n.syncId);
      if (nowTombstone) {
        // Records that are already tombstones are not counted again (no
        // visible change); the §6.7 cascade below still runs.
        if (wasActive) summary.servicesDeleted += 1;
        // Rule 7: a service tombstone also tombstones its accounts whose
        // updatedAt is older than the tombstone, with the same timestamp.
        for (const acc of store.accounts) {
          if (acc.deletedAt) continue;
          const accServiceSyncId = isNonEmptyString(acc.serviceSyncId)
            ? acc.serviceSyncId
            : (isCustomServiceKey(acc.serviceId) ? acc.serviceId.slice('custom-'.length) : null);
          if (accServiceSyncId !== n.syncId) continue;
          const accTime = parseTime(acc.updatedAt);
          if (accTime === null || accTime < incomingTime) {
            acc.deletedAt = n.updatedAt;
            acc.updatedAt = n.updatedAt;
            summary.deleted += 1;
            purgedAccounts.push(acc);
          }
        }
      } else {
        summary.servicesUpdated += 1;
      }
    } else if (incomingTime === localTime) {
      // Rule 4: same timestamp + different content = conflict, local wins.
      if (!serviceContentEqual(local, n)) summary.conflicts += 1;
    }
    // Rule 3: incoming is older -> local wins, no change.
  }

  // 2) Then accounts.
  for (const rec of incomingAccounts) {
    const n = normalizeAccountRecord(rec, builtinServiceIds);
    if (!n) {
      summary.skipped += 1;
      continue;
    }
    // Rule 6: ACTIVE accounts whose serviceSyncId points at a service that
    // does not exist (or is tombstoned) after the service merge -> skipped.
    // Tombstone accounts are still processed so deletions can spread
    // even when their service is already deleted.
    if (n.deletedAt === null && n.serviceId === 'custom') {
      const svc = store.customServices.find((s) => s.syncId === n.serviceSyncId);
      if (!svc || svc.deletedAt !== null) {
        summary.skipped += 1;
        continue;
      }
    }
    const local = store.accounts.find((a) => a.syncId === n.syncId);
    if (!local) {
      // Rule 5: tombstones for unknown syncIds are ignored.
      if (n.deletedAt !== null) continue;
      store.accounts.push({
        id: crypto.randomUUID(),
        serviceId: n.serviceId === 'custom' ? customServiceKey(n.serviceSyncId) : n.serviceId,
        serviceSyncId: n.serviceSyncId,
        name: n.label,
        loginHint: n.loginHint,
        plan: n.plan,
        note: n.note,
        favorite: n.favorite,
        syncId: n.syncId,
        updatedAt: n.updatedAt,
        deletedAt: null,
      });
      summary.added += 1;
      continue;
    }
    const localTime = parseTime(local.updatedAt) ?? 0;
    const incomingTime = parseTime(n.updatedAt);
    if (incomingTime > localTime) {
      const wasActive = !local.deletedAt;
      const nowTombstone = n.deletedAt !== null;
      local.serviceId = n.serviceId === 'custom' ? customServiceKey(n.serviceSyncId) : n.serviceId;
      local.serviceSyncId = n.serviceSyncId;
      local.name = n.label;
      local.loginHint = n.loginHint;
      local.plan = n.plan;
      local.note = n.note;
      local.favorite = n.favorite;
      local.updatedAt = n.updatedAt;
      local.deletedAt = n.deletedAt;
      if (nowTombstone) {
        // Records that are already tombstones are not counted again (no
        // visible change); purgedAccounts only lists accounts that
        // newly became tombstones (main.js closes their view + session).
        if (wasActive) {
          summary.deleted += 1;
          purgedAccounts.push(local);
        }
      } else {
        summary.updated += 1;
      }
    } else if (incomingTime === localTime) {
      if (!accountContentEqual(local, n)) summary.conflicts += 1;
    }
    // Rule 3: incoming is older -> local wins, no change.
  }

  // 3) Notebook (absent in older sync files — then nothing changes).
  const incomingNotes = Array.isArray(payload && payload.notebook) ? payload.notebook : [];
  for (const rec of incomingNotes) {
    const n = normalizeNoteRecord(rec);
    if (!n) { summary.skipped += 1; continue; }
    const local = store.notebook.find((x) => x.syncId === n.syncId);
    if (!local) {
      if (n.deletedAt !== null) continue;
      store.notebook.push({
        id: crypto.randomUUID(), syncId: n.syncId, title: n.title,
        body: n.body, tags: n.tags, pinned: n.pinned,
        createdAt: n.updatedAt, updatedAt: n.updatedAt, deletedAt: null,
      });
      summary.notesAdded += 1;
      continue;
    }
    const localTime = parseTime(local.updatedAt) ?? 0;
    const incomingTime = parseTime(n.updatedAt);
    if (incomingTime > localTime) {
      const wasActive = !local.deletedAt;
      local.title = n.title;
      local.body = n.body;
      local.tags = n.tags;
      local.pinned = n.pinned;
      local.updatedAt = n.updatedAt;
      local.deletedAt = n.deletedAt;
      if (n.deletedAt !== null) {
        if (wasActive) summary.notesDeleted += 1;
      } else {
        summary.notesUpdated += 1;
      }
    } else if (incomingTime === localTime && !noteContentEqual(local, n)) {
      summary.conflicts += 1;
    }
  }

  return { summary, purgedAccounts };
}

module.exports = {
  newSyncId,
  nowIso,
  customServiceKey,
  isCustomServiceKey,
  ensureSyncFields,
  buildSyncPayload,
  validateSyncPayload,
  mergeSyncPayload,
};
