'use strict';

// Omni-Gate Sync v1 — logika sync file-based, MURNI (tanpa Electron).
// Satu-satunya dependensi: node:crypto (untuk UUID).
// Dipakai oleh windows/src/main.js. Aturan mengikuti docs/SYNC.md:
// identitas = syncId, merge last-write-wins per syncId, layanan dulu
// baru akun, tombstone (soft-delete) ikut tersinkron, tidak pernah
// menghapus data lokal yang lebih baru.
//
// Keputusan field lintas platform: Windows tidak punya UI untuk
// loginHint / plan / note / favorite, tapi field-field itu DISIMPAN
// sebagai field opsional di objek akun Windows (bukan ditampilkan),
// supaya tidak hilang saat round-trip Windows -> web/Android.
// buildSyncPayload mengekspornya, mergeSyncPayload menyimpannya.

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

// Normalisasi + validasi satu record akun incoming (SYNC.md §7).
// Kembalikan record ternormalisasi, atau null bila tidak valid (skipped).
// Field yang tidak dikenal diabaikan; field opsional yang hilang diisi default.
// builtinServiceIds (bila diberikan): serviceId bawaan yang tidak ada di
// daftar itu ditolak, supaya ketiga platform menolak akun yatim dengan sama.
function normalizeAccountRecord(rec, builtinServiceIds) {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return null;
  if (!isNonEmptyString(rec.syncId)) return null;
  if (parseTime(rec.updatedAt) === null) return null;
  const deletedAt = rec.deletedAt === undefined ? null : rec.deletedAt;
  if (deletedAt !== null && parseTime(deletedAt) === null) return null;
  if (!isNonEmptyString(rec.serviceId)) return null;

  // Bentuk payload yang sah: serviceId "custom" + serviceSyncId.
  // Bentuk "custom-<syncId>" tidak pernah dihasilkan exporter mana pun,
  // tapi diterima secara defensif: suffix dipakai sebagai serviceSyncId.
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

// Normalisasi + validasi satu record layanan custom incoming (SYNC.md §7).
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

// Perbandingan isi (di luar updatedAt) untuk deteksi konflik §6 aturan 4.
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

// ---------- migrasi (SYNC.md §8) ----------

// Migrasi in-place: tiap akun / custom service tanpa syncId diberi UUID
// baru, updatedAt = createdAt bila ada dan valid, kalau tidak = waktu
// migrasi, deletedAt = null bila undefined. Akun custom (serviceId
// "custom-<syncId>") diberi serviceSyncId dari suffix bila kosong.
// id lokal, sesi, dan partisi TIDAK diubah. Kembalikan true bila ada perubahan.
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

// Bangun payload sync dari store lokal. Akun + layanan terurut syncId,
// TERMASUK tombstone (supaya penghapusan ikut tersebar). Akun builtin:
// serviceId as-is + serviceSyncId null. Akun custom: serviceId "custom"
// + serviceSyncId. loginHint/plan/note/favorite diambil dari field
// opsional akun bila ada, kalau tidak default kosong/false.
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

  return {
    format: 'omni-gate-sync',
    version: 1,
    exportedAt: nowIso(),
    exportedBy: exportedBy || 'windows',
    accounts,
    services,
  };
}

// ---------- validasi top-level (SYNC.md §7) ----------

// Validasi ketat top-level. Penolakan seluruh file hanya untuk:
// format/version/array yang salah. JSON tidak valid dan ukuran > 1 MB
// ditangani pemanggil (parse / stat) sebelum fungsi ini dipanggil.
function validateSyncPayload(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errors: ['File sync harus berupa objek JSON.'] };
  }
  if (obj.format !== 'omni-gate-sync') errors.push('format harus "omni-gate-sync".');
  if (obj.version !== 1) errors.push('version harus 1.');
  if (!Array.isArray(obj.accounts)) errors.push('accounts harus berupa array.');
  if (!Array.isArray(obj.services)) errors.push('services harus berupa array.');
  return { ok: errors.length === 0, errors };
}

// ---------- merge (SYNC.md §6) ----------

// Terapkan merge LWW per syncId: layanan dulu, baru akun.
// Mutasi store.accounts / store.customServices (customServices dibuat
// bila belum ada). Tidak pernah menghapus data lokal yang lebih baru.
// options.builtinServiceIds (opsional): daftar kunci layanan bawaan yang
// diterima; bila tidak diberikan, serviceId apa pun yang non-kosong diterima.
// Kembalikan { summary, purgedAccounts } — purgedAccounts = akun yang
// BARU menjadi tombstone dalam merge ini (main.js menutup view +
// membersihkan sesinya).
function mergeSyncPayload(store, payload, options) {
  const builtinServiceIds =
    options && Array.isArray(options.builtinServiceIds)
      ? options.builtinServiceIds
      : null;
  if (!store || typeof store !== 'object') store = { accounts: [], customServices: [] };
  if (!Array.isArray(store.accounts)) store.accounts = [];
  if (!Array.isArray(store.customServices)) store.customServices = [];

  const summary = {
    added: 0, updated: 0, deleted: 0, conflicts: 0, skipped: 0,
    servicesAdded: 0, servicesUpdated: 0, servicesDeleted: 0,
  };
  const purgedAccounts = [];

  const incomingServices = Array.isArray(payload && payload.services) ? payload.services : [];
  const incomingAccounts = Array.isArray(payload && payload.accounts) ? payload.accounts : [];

  // 1) Layanan dulu.
  for (const rec of incomingServices) {
    const n = normalizeServiceRecord(rec);
    if (!n) {
      summary.skipped += 1;
      continue;
    }
    const local = store.customServices.find((s) => s.syncId === n.syncId);
    if (!local) {
      // Aturan 5: tombstone untuk syncId tak dikenal diabaikan.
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
        // Record yang sudah tombstone tidak dihitung lagi (tidak ada
        // perubahan yang terlihat); kaskade §6.7 di bawah tetap jalan.
        if (wasActive) summary.servicesDeleted += 1;
        // Aturan 7: tombstone layanan ikut men-tombstone akunnya yang
        // updatedAt-nya lebih lama dari tombstone, dengan timestamp sama.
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
      // Aturan 4: timestamp sama + isi berbeda = konflik, lokal menang.
      if (!serviceContentEqual(local, n)) summary.conflicts += 1;
    }
    // Aturan 3: incoming lebih lama -> lokal menang, tanpa perubahan.
  }

  // 2) Baru akun.
  for (const rec of incomingAccounts) {
    const n = normalizeAccountRecord(rec, builtinServiceIds);
    if (!n) {
      summary.skipped += 1;
      continue;
    }
    // Aturan 6: akun AKTIF yang serviceSyncId-nya menunjuk layanan yang
    // tidak ada (atau sudah tombstone) setelah merge layanan -> skipped.
    // Akun tombstone tetap diproses supaya penghapusan bisa menyebar
    // meski layanannya sudah terhapus.
    if (n.deletedAt === null && n.serviceId === 'custom') {
      const svc = store.customServices.find((s) => s.syncId === n.serviceSyncId);
      if (!svc || svc.deletedAt !== null) {
        summary.skipped += 1;
        continue;
      }
    }
    const local = store.accounts.find((a) => a.syncId === n.syncId);
    if (!local) {
      // Aturan 5: tombstone untuk syncId tak dikenal diabaikan.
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
        // Record yang sudah tombstone tidak dihitung lagi (tidak ada
        // perubahan yang terlihat); purgedAccounts hanya untuk yang
        // baru jadi tombstone (main.js menutup view + sesi untuk itu).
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
    // Aturan 3: incoming lebih lama -> lokal menang, tanpa perubahan.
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
