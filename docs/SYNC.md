# Cross-Platform Sync — Omni-Gate Sync v1

File-based, offline-first. No server, cloud, or new account.
No cost. No passwords / API keys are synced.

The only thing that syncs is the **account list and custom
services**: labels, login hints, plans, notes, favorites, and
custom services. **Login sessions do NOT sync** — cookies,
Windows session partitions, and Android WebView profiles cannot
move between devices. After importing on a new device, each
account must log in again once in its own service.

## 1. Sync file

- Default file name: `omni-gate-sync.json`
- Format: JSON, UTF-8, a single object at the root.
- Transport v1 = file only. The user stores this file themselves
  (Drive / private repo / USB / send it to themselves). **Never
  commit this file to the omni-gate repo** (that repo is public and
  the file contains account labels + login hints). The file is
  already in the root `.gitignore`.
- Size: import rejects files over 1 MB.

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
- `accounts` / `services`: arrays, sorted by `syncId`
  (deterministic, so diffs between exports are easy to read).
- A complete valid example: `sync/omni-gate-sync-v1.example.json`.

## 2. Identity: `syncId`

The stable cross-platform identity is `syncId` — a UUID string
(`crypto.randomUUID()` / `java.util.UUID.randomUUID()`).

- The local `id` is **not** the sync identity: local ids can
  collide across platforms (the web uses integer autoincrement,
  Windows/Android use random strings). The local `id` never leaves
  the sync file and is never read from the sync file.
- Every account and every custom service has exactly one `syncId`.
- The only built-in service is `muse` — it does **not** go into
  `services`, every platform already knows it from the built-in
  catalog. (ChatGPT, Gemini, Claude, Copilot, Perplexity, DeepSeek
  and Grok were removed on 2026-12-08; accounts of those services
  are skipped on import, their local data is kept but hidden.)

## 3. Account record (`accounts[]`)

| Field | Type | Notes |
|---|---|---|
| `syncId` | string UUID | required |
| `serviceId` | string | built-in service key (`"muse"`, …) or `"custom"` |
| `serviceSyncId` | string \| null | UUID of the custom service when `serviceId == "custom"`, otherwise `null` |
| `label` | string, 1–80 | displayed account name |
| `loginHint` | string, 0–120 | login hint (email etc.), may be empty |
| `plan` | string, 0–60 | plan, may be empty |
| `note` | string, 0–300 | note, may be empty |
| `favorite` | boolean | |
| `updatedAt` | string ISO UTC | time of the last change to this record |
| `deletedAt` | string ISO UTC \| null | `null` = active; non-null = tombstone (deleted) |

Example account on a built-in service:

```json
{
  "syncId": "11111111-1111-4111-8111-111111111111",
  "serviceId": "muse",
  "serviceSyncId": null,
  "label": "Main Muse",
  "loginHint": "ade.utama@gmail.com",
  "plan": "Pro",
  "note": "",
  "favorite": true,
  "updatedAt": "2026-12-07T14:00:00.000Z",
  "deletedAt": null
}
```

Example account on a custom service (`serviceSyncId` points to a
record in `services[]`):

```json
{
  "syncId": "22222222-2222-4222-8222-222222222222",
  "serviceId": "custom",
  "serviceSyncId": "33333333-3333-4333-8333-333333333333",
  "label": "Backup Meta AI",
  "loginHint": "",
  "plan": "Free",
  "note": "",
  "favorite": false,
  "updatedAt": "2026-12-07T14:00:00.000Z",
  "deletedAt": null
}
```

## 4. Custom service record (`services[]`)

Custom services only. Built-in services never appear here.

| Field | Type | Notes |
|---|---|---|
| `syncId` | string UUID | required |
| `name` | string, 1–60 | |
| `url` | string, 1–300 | must be `http://` or `https://` |
| `color` | string | hex `#rrggbb` |
| `updatedAt` | string ISO UTC | |
| `deletedAt` | string ISO UTC \| null | `null` = active; non-null = tombstone |

## 5. Local keys for custom services (per platform)

The sync file carries no local keys. Each platform maps a
`serviceSyncId` to its own local key on export/import:

- **Web:** custom services are stored in the `custom_services`
  table (local integer id). The local account key is
  `"custom-<id>"`. On export, an account's `serviceId`
  `"custom-<id>"` maps to `serviceId: "custom"` +
  `serviceSyncId: <service syncId>`. On import, look up the local
  service by `syncId`; if it does not exist yet, create it from
  the `services[]` record, then the account's local key is
  `"custom-<new id>"`.
- **Windows / Android:** the local key of a custom service is
  `"custom-<syncId>"` (it uses the syncId directly, so it is
  stable across platforms). A custom account stores
  `serviceId: "custom-<syncId>"` and `serviceSyncId: <syncId>`.
  The service definition for browsing is synthesized from the
  custom service data: `home = url`,
  `domains = [host from url]`.

## 6. Merge rules (last-write-wins per `syncId`)

The merge runs per record type, **services first, then accounts**
(an account needs its custom service to exist already). The exact
same rules on all three platforms:

1. Match by `syncId` only.
2. Incoming `updatedAt` **newer** than local → apply the incoming
   record (all fields overwritten; if `deletedAt` is non-null the
   record becomes a tombstone; if `deletedAt` is null the record
   becomes active again / the local `deletedAt` is cleared).
3. Incoming `updatedAt` **older** than local → local wins,
   no change. Newer local data is **never** deleted by an
   imported file.
4. `updatedAt` **exactly equal** and record contents differ →
   conflict: local wins, counted as `conflicts` in the summary.
   Same contents → no-op.
5. Incoming tombstone for a `syncId` unknown locally → ignore
   (nothing to delete, and tombstones for unknown records are
   not stored).
6. An incoming account whose `serviceSyncId` points to a service
   that does not exist after the service merge → skip, counted as
   `skipped`. Same for an active account whose service is already
   a tombstone. (Tombstone accounts are still processed so the
   deletion can propagate.)
7. When a service tombstone is applied, all local accounts using
   that service whose `updatedAt` is older than the tombstone
   become tombstones too, with the same timestamp.
8. An incoming record that fails validation (see §7) → skip,
   counted as `skipped`; merging the other records continues.
9. Export always includes tombstones, so deletions propagate to
   other devices. Tombstones are stored locally (soft-delete),
   not deleted permanently.
10. An incoming newer tombstone applied to a record that is
    already a tombstone is **not counted** as `deleted`/`updated`
    (no visible change on that device). The rule 7 cascade still
    runs.

Import result summary (in the UI language):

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

`added`/`updated`/`deleted` = accounts; `services*` = custom
services. `deleted` = the number of accounts that became
tombstones because of this import.

## 7. Import file validation

The whole file is rejected (no changes at all) when:

- it is not valid JSON, or
- `format !== "omni-gate-sync"`, or
- `version !== 1`, or
- `accounts` / `services` are not arrays, or
- the file size is > 1 MB.

A record is skipped one by one (`skipped`) when:

- `syncId` is not a non-empty string,
- `updatedAt` is not a parseable ISO date, or
  `deletedAt` is non-null but not a parseable ISO date,
- `serviceId` is not a non-empty string, or
  `serviceId == "custom"` but `serviceSyncId` is empty, or
  `serviceId` is not `"custom"` and not `"muse"` (the only
  built-in service key since 2026-12-08) — orphan accounts from
  unknown or removed services are rejected the same way on all
  three platforms,
- `label` / `name` is empty or > 80 / > 60 characters,
  `loginHint` > 120, `plan` > 60, `note` > 300,
- custom service: `url` is not `http(s)://…` or > 300 characters,
  `color` is not a `#rrggbb` hex,
- `favorite` is not a boolean.

No other fields are read from the file. Unknown fields are
ignored.

## 8. Migration (backward-compatible)

Accounts / services that already exist before sync v1 and do not
have a `syncId` / `updatedAt` yet:

- get a new `syncId` (random UUID),
- `updatedAt` = `createdAt` when present, otherwise = migration
  time,
- `deletedAt` = `null`,
- **without** changing the local `id`, login session, session
  partition (Windows), WebView profile, or `lastUrl` (Android)
  that already exists.

Migration runs automatically (lazy) on the first export / import /
list after the update, and is saved permanently so the next export
is stable (the same syncId does not keep changing).

Per platform:

- **Web:** new columns `sync_id TEXT`, `updated_at INTEGER`
  (ms, like `created_at`), `deleted_at INTEGER NULL` on
  `accounts` and `custom_services` (Drizzle migration `0003`).
  Backfill in the server code (`ensureSyncIds`) on
  list/export/import.
- **Windows:** new fields on each account / custom service in the
  JSON store: `syncId`, `serviceSyncId`, `updatedAt` (ISO string),
  `deletedAt` (ISO string | null). Migration in `loadStore()`.
- **Android:** new fields on `Account` / `CustomService` in the
  JSON SharedPreferences: `syncId`, `serviceSyncId`, `updatedAt`
  (ISO), `deletedAt`. Migration in `loadAccounts()` /
  `loadCustomServices()`.

## 9. What does NOT sync

- Login sessions / cookies / tokens (Windows partitions, Android
  WebView profiles, web browser cookies).
- Android `lastUrl` (last page per account — local per device).
- `activeAccountId` / the account currently open.
- Theme (dark/light).
- Local `id` (web integer, native random string).

## 10. How to use

### Web

1. Open the web page → the **Sync** section.
2. **Export sync** → download `omni-gate-sync.json`.
   Keep that file in a safe place of your own.
3. On another device / platform: **Import sync** → pick the
   same file → read the summary (added / updated /
   deleted / conflicts / skipped).
4. Repeat from any platform; the newest file is the result of
   the last export from any platform. There is no required
   order — the merge uses `updatedAt`, not export order.

### Windows

Sidebar → **Export sync** button (pick the save location via
dialog) / **Import sync** (pick the file via dialog). The import
result summary is shown in the app.

### Android

Home → **Export sync** button (pick the save location via the
Storage Access Framework) / **Import sync** (pick the file via
the Storage Access Framework). The import result summary is shown
as a Toast/dialog.

### Two-way flow (example)

1. Add an account on Windows → Export sync on Windows.
2. Import that file on the web → the account appears on the web.
3. Edit that account's label on the web → Export sync on the web.
4. Import that file on Windows → the label changes too (because
   the web `updatedAt` is newer).

## 11. v1 limitations (honest)

- Manual, file-based — not realtime and not automatic.
  The user moves the file themselves.
- If two devices change the same account and export-import is
  done with exactly the same `updatedAt`, the local data wins
  (counted as a conflict in the summary).
- A device clock that is wrong (far ahead/behind) can make the
  merge go the wrong way — LWW trusts `updatedAt`. Make sure
  device clocks are correct.
- Accounts permanently deleted the old way (before sync v1,
  hard-delete) cannot propagate their deletion — only deletions
  after sync v1 (tombstones) propagate.
- Tombstones are kept forever in v1 (no automatic purge),
  so a deletion is not lost before it has been imported on
  another device.
