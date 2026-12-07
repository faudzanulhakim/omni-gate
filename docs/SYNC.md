# Sinkronisasi Antar Platform — Omni-Gate Sync v1

File-based, offline-first. Tidak ada server, cloud, atau akun baru.
Tidak ada biaya. Tidak ada password / API key yang ikut tersinkron.

Satu-satunya yang tersinkron adalah **daftar akun dan layanan custom**:
label, petunjuk login, paket, catatan, favorit, dan layanan custom.
**Sesi login TIDAK ikut tersinkron** — cookie, partisi sesi Windows,
dan profil WebView Android tidak bisa dipindah antar device. Setelah
import di device baru, tiap akun harus login lagi sekali di layanan
masing-masing.

## 1. File sync

- Nama file default: `omni-gate-sync.json`
- Format: JSON, UTF-8, satu objek di root.
- Transport v1 = file saja. Pengguna menyimpan file ini sendiri
  (Drive / repo privat / USB / kirim ke diri sendiri). **Jangan
  pernah commit file ini ke repo omni-gate** (repo itu publik dan
  file berisi label + petunjuk login akun). File ini sudah ada di
  `.gitignore` root.
- Ukuran: import menolak file di atas 1 MB.

```json
{
  "format": "omni-gate-sync",
  "version": 1,
  "exportedAt": "2026-12-07T14:00:00.000Z",
  "exportedBy": "web",
  "accounts": [],
  "services": []
}
```

- `exportedBy`: `"web"` | `"windows"` | `"android"`.
- `exportedAt`: ISO 8601 UTC (`Instant.toString()` / `Date.toISOString()`).
- `accounts` / `services`: array, diurutkan berdasarkan `syncId`
  (deterministik, supaya diff antar export mudah dibaca).
- Contoh lengkap yang valid: `sync/omni-gate-sync-v1.example.json`.

## 2. Identitas: `syncId`

Identitas stabil lintas platform adalah `syncId` — UUID string
(`crypto.randomUUID()` / `java.util.UUID.randomUUID()`).

- `id` lokal **bukan** identitas sync: id lokal bisa tabrakan antar
  platform (web memakai integer autoincrement, Windows/Android
  memakai string acak). `id` lokal tidak pernah keluar ke file sync
  dan tidak pernah dibaca dari file sync.
- Setiap akun dan setiap layanan custom punya tepat satu `syncId`.
- Layanan bawaan (muse, chatgpt, gemini, claude, copilot,
  perplexity, deepseek, grok) **tidak** masuk ke `services` — mereka
  sudah dikenal semua platform dari katalog bawaan.

## 3. Record akun (`accounts[]`)

| Field | Tipe | Keterangan |
|---|---|---|
| `syncId` | string UUID | wajib |
| `serviceId` | string | kunci layanan bawaan (`"muse"`, …) atau `"custom"` |
| `serviceSyncId` | string \| null | UUID layanan custom bila `serviceId == "custom"`, selain itu `null` |
| `label` | string, 1–80 | nama akun yang tampil |
| `loginHint` | string, 0–120 | petunjuk login (email dsb.), boleh kosong |
| `plan` | string, 0–60 | paket, boleh kosong |
| `note` | string, 0–300 | catatan, boleh kosong |
| `favorite` | boolean | |
| `updatedAt` | string ISO UTC | jam perubahan terakhir record ini |
| `deletedAt` | string ISO UTC \| null | `null` = aktif; non-null = tombstone (terhapus) |

Contoh akun layanan bawaan:

```json
{
  "syncId": "11111111-1111-4111-8111-111111111111",
  "serviceId": "muse",
  "serviceSyncId": null,
  "label": "Muse utama",
  "loginHint": "ade.utama@gmail.com",
  "plan": "Pro",
  "note": "",
  "favorite": true,
  "updatedAt": "2026-12-07T14:00:00.000Z",
  "deletedAt": null
}
```

Contoh akun layanan custom (`serviceSyncId` menunjuk ke record
di `services[]`):

```json
{
  "syncId": "22222222-2222-4222-8222-222222222222",
  "serviceId": "custom",
  "serviceSyncId": "33333333-3333-4333-8333-333333333333",
  "label": "Meta AI cadangan",
  "loginHint": "",
  "plan": "Gratis",
  "note": "",
  "favorite": false,
  "updatedAt": "2026-12-07T14:00:00.000Z",
  "deletedAt": null
}
```

## 4. Record layanan custom (`services[]`)

Hanya layanan custom. Layanan bawaan tidak pernah ada di sini.

| Field | Tipe | Keterangan |
|---|---|---|
| `syncId` | string UUID | wajib |
| `name` | string, 1–60 | |
| `url` | string, 1–300 | harus `http://` atau `https://` |
| `color` | string | hex `#rrggbb` |
| `updatedAt` | string ISO UTC | |
| `deletedAt` | string ISO UTC \| null | `null` = aktif; non-null = tombstone |

## 5. Kunci lokal layanan custom (per platform)

File sync tidak membawa kunci lokal. Tiap platform memetakan
`serviceSyncId` ke kunci lokalnya sendiri saat export/import:

- **Web:** layanan custom disimpan di tabel `custom_services`
  (id integer lokal). Kunci lokal akun = `"custom-<id>"`.
  Saat export, `serviceId` akun `"custom-<id>"` dipetakan ke
  `serviceId: "custom"` + `serviceSyncId: <syncId layanan>`.
  Saat import, cari layanan lokal berdasarkan `syncId`; kalau
  belum ada, buat dari record `services[]`, lalu kunci lokal akun
  = `"custom-<id baru>"`.
- **Windows / Android:** kunci lokal layanan custom =
  `"custom-<syncId>"` (langsung memakai syncId, jadi stabil lintas
  platform). Akun custom menyimpan `serviceId: "custom-<syncId>"`
  dan `serviceSyncId: <syncId>`. Definisi layanan untuk browsing
  disintesis dari data custom service: `home = url`,
  `domains = [host dari url]`.

## 6. Aturan merge (last-write-wins per `syncId`)

Merge dijalankan per tipe record, **layanan dulu, baru akun**
(akun butuh layanan custom-nya sudah ada). Aturan yang sama persis
di ketiga platform:

1. Cocokkan berdasarkan `syncId` saja.
2. `updatedAt` incoming **lebih baru** dari lokal → terapkan
   incoming (semua field ditimpa; bila `deletedAt` non-null,
   record jadi tombstone; bila `deletedAt` null, record aktif
   kembali / `deletedAt` lokal dibersihkan).
3. `updatedAt` incoming **lebih lama** dari lokal → lokal menang,
   tidak ada perubahan. Data lokal yang lebih baru **tidak pernah**
   dihapus oleh file impor.
4. `updatedAt` **sama persis** dan isi record berbeda → konflik:
   lokal menang, hitung sebagai `conflicts` di ringkasan.
   Isi sama → bukan apa-apa (no-op).
5. Tombstone incoming untuk `syncId` yang tidak dikenal lokal →
   abaikan (tidak ada yang perlu dihapus, dan tombstone untuk
   record yang tidak dikenal tidak disimpan).
6. Akun incoming yang `serviceSyncId`-nya menunjuk layanan yang
   tidak ada setelah merge layanan → lewati, hitung `skipped`.
   Sama untuk akun aktif yang layanannya sudah tombstone.
   (Akun tombstone tetap diproses supaya penghapusan bisa menyebar.)
7. Saat tombstone layanan diterapkan, semua akun lokal yang
   memakai layanan itu dan `updatedAt`-nya lebih lama dari
   tombstone ikut dijadikan tombstone dengan timestamp yang sama.
8. Record incoming yang gagal validasi (lihat §7) → lewati,
   hitung `skipped`, merge record lain tetap jalan.
9. Export selalu menyertakan tombstone, supaya penghapusan ikut
   menyebar ke device lain. Tombstone disimpan lokal (soft-delete),
   bukan dihapus permanen.
10. Tombstone incoming yang lebih baru diterapkan ke record yang
    sudah tombstone **tidak dihitung** sebagai `deleted`/`updated`
    (tidak ada perubahan yang terlihat di device itu). Kaskade
    aturan 7 tetap jalan.

Ringkasan hasil import (bahasa Indonesia di UI):

```json
{
  "added": 0,
  "updated": 0,
  "deleted": 0,
  "conflicts": 0,
  "skipped": 0,
  "servicesAdded": 0,
  "servicesUpdated": 0,
  "servicesDeleted": 0
}
```

`added`/`updated`/`deleted` = akun; `services*` = layanan custom.
`deleted` = jumlah akun yang menjadi tombstone akibat import ini.

## 7. Validasi file import

File ditolak seluruhnya (tanpa perubahan apa pun) bila:

- bukan JSON yang valid, atau
- `format !== "omni-gate-sync"`, atau
- `version !== 1`, atau
- `accounts` / `services` bukan array, atau
- ukuran file > 1 MB.

Record dilewati satu-per-satu (`skipped`) bila:

- `syncId` bukan string non-kosong,
- `updatedAt` bukan ISO yang bisa di-parse, atau
  `deletedAt` non-null tapi bukan ISO yang bisa di-parse,
- `serviceId` bukan string non-kosong, atau
  `serviceId == "custom"` tapi `serviceSyncId` kosong, atau
  `serviceId` bukan `"custom"` dan bukan salah satu kunci layanan
  bawaan (muse, chatgpt, gemini, claude, copilot, perplexity,
  deepseek, grok) — akun yatim dari layanan tak dikenal ditolak
  sama di ketiga platform,
- `label` / `name` kosong atau > 80 / > 60 karakter,
  `loginHint` > 120, `plan` > 60, `note` > 300,
- layanan custom: `url` bukan `http(s)://…` atau > 300 karakter,
  `color` bukan hex `#rrggbb`,
- `favorite` bukan boolean.

Tidak ada field lain yang dibaca dari file. Field yang tidak
dikenal diabaikan.

## 8. Migrasi (backward-compatible)

Akun / layanan yang sudah ada sebelum sync v1 dan belum punya
`syncId` / `updatedAt`:

- beri `syncId` baru (UUID acak),
- `updatedAt` = `createdAt` bila ada, kalau tidak ada = waktu migrasi,
- `deletedAt` = `null`,
- **tanpa** mengubah `id` lokal, sesi login, partisi sesi
  (Windows), profil WebView, atau `lastUrl` (Android) yang sudah ada.

Migrasi jalan otomatis (lazy) saat pertama kali export / import /
list sesudah update, dan disimpan permanen supaya export berikutnya
stabil (syncId yang sama tidak berubah-ubah).

Per platform:

- **Web:** kolom baru `sync_id TEXT`, `updated_at INTEGER`
  (ms, seperti `created_at`), `deleted_at INTEGER NULL` di
  `accounts` dan `custom_services` (migrasi Drizzle `0003`).
  Backfill di kode server (`ensureSyncIds`) saat list/export/import.
- **Windows:** field baru di tiap akun / custom service di JSON
  store: `syncId`, `serviceSyncId`, `updatedAt` (ISO string),
  `deletedAt` (ISO string | null). Migrasi di `loadStore()`.
- **Android:** field baru di `Account` / `CustomService` di JSON
  SharedPreferences: `syncId`, `serviceSyncId`, `updatedAt` (ISO),
  `deletedAt`. Migrasi di `loadAccounts()` / `loadCustomServices()`.

## 9. Yang TIDAK ikut tersinkron

- Sesi login / cookie / token (partisi Windows, profil WebView
  Android, cookie browser web).
- `lastUrl` Android (halaman terakhir per akun — lokal per device).
- `activeAccountId` / akun yang sedang dibuka.
- Tema (gelap/terang).
- `id` lokal (integer web, string acak native).

## 10. Cara pakai

### Web

1. Buka halaman web → bagian **Sinkronisasi**.
2. **Export sinkronisasi** → unduh `omni-gate-sync.json`.
   Simpan file itu di tempat aman milikmu sendiri.
3. Di device / platform lain: **Import sinkronisasi** → pilih
   file yang sama → baca ringkasan (ditambah / diperbarui /
   dihapus / konflik / dilewati).
4. Ulangi dari platform mana pun; file terbaru adalah hasil
   export terakhir dari platform mana pun. Tidak ada urutan
   wajib — merge memakai `updatedAt`, bukan urutan export.

### Windows

Sidebar → tombol **Export sync** (pilih lokasi simpan lewat
dialog) / **Import sync** (pilih file lewat dialog). Ringkasan
hasil import tampil di aplikasi.

### Android

Beranda → tombol **Export sync** (pilih lokasi simpan lewat
Storage Access Framework) / **Import sync** (pilih file lewat
Storage Access Framework). Ringkasan hasil import tampil
sebagai Toast/dialog.

### Alur dua arah (contoh)

1. Tambah akun di Windows → Export sync di Windows.
2. Import file itu di web → akun muncul di web.
3. Edit label akun itu di web → Export sync di web.
4. Import file itu di Windows → label ikut berubah (karena
   `updatedAt` web lebih baru).

## 11. Batasan v1 (jujur)

- Manual, file-based — bukan realtime dan bukan otomatis.
  Pengguna yang memindahkan file-nya sendiri.
- Bila dua device mengubah akun yang sama dan export-import
  dilakukan dengan `updatedAt` yang sama persis, yang menang
  adalah data lokal (dihitung sebagai konflik di ringkasan).
- Jam device yang salah (maju/mundur jauh) bisa membuat merge
  salah arah — LWW percaya pada `updatedAt`. Pastikan jam
  device benar.
- Akun yang dihapus permanen dengan cara lama (sebelum sync v1,
  hard-delete) tidak bisa menyebarkan penghapusannya — hanya
  penghapusan sesudah sync v1 (tombstone) yang menyebar.
- Tombstone disimpan selamanya di v1 (tidak ada purge otomatis),
  supaya penghapusan tidak hilang sebelum sempat di-import di
  device lain.
