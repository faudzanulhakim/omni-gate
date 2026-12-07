# Design: Papan Saklar (switchboard)

Direction decision: delegated (user asked for a slopbane anti-slop upgrade
across web + Android + Windows; direction picked by Orion, recorded here).

## Product direction
Ade's one access point for many accounts across AI services. Primary action:
open the right account's official site fast. The web surface is a registry +
launcher; true per-account sessions live in the Android/Windows apps.

## Visual system
- Flat only: no gradients, glass, glow, pills, or emoji icons.
- Signal yellow #FFD02E accent on ink/paper neutrals
  (paper #F2EEE1, surface #FFFDF4, ink #171712; dark ground #131311).
- Service brand colors appear only as small square identity chips.
- Signature moves: mono numbered account badges (01/02), ledger-line rows,
  sticker-tag service counts, hard offset shadows (3px 3px 0 ink).
- Radius: 4 and 10 only. Type: IBM Plex Sans + IBM Plex Mono,
  five sizes (12/14/16/20/28), minimum 12px.
- Motion: 120ms press/hover shifts on hard-shadow buttons,
  prefers-reduced-motion honored.

## Detector record
- Before: slop score 92/100, 21 findings (hard 5, purpose 5).
- After: slop score 5/100, 3 findings (hard 0, purpose 0).
  Remaining advisories: long single file, repeated mutation blocks,
  a useEffect/refetch false positive, 

## Sinkronisasi v1

- Bagian "Sinkronisasi" di bawah ringkasan akun: tombol Export
  (unduh `omni-gate-sync.json`) dan Import (pilih file, tampilkan
  ringkasan Ditambah / Diperbarui / Dihapus / Konflik / Dilewati).
- Spesifikasi lengkap: `docs/SYNC.md`. Aturan merge sama dengan
  Windows/Android (LWW per `syncId`, tombstone, layanan dulu baru akun).
- Akun dan layanan custom memakai soft-delete (`deletedAt`) supaya
  penghapusan ikut tersinkron; daftar tidak menampilkan tombstone.
