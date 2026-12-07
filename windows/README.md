# Multi AI Akun (Windows)

Aplikasi desktop Windows satu jendela untuk banyak akun AI — versi Windows dari
Multi AI Akun (Android), meniru pola aplikasi referensi: sidebar akun di kiri,
layanan berjalan di panel kanan, pindah akun cepat dengan Ctrl+1 s/d Ctrl+9, dan
tiap akun tetap pada halamannya walaupun ditinggal pindah ke akun lain.

Muse adalah layanan utama (pertama), diikuti ChatGPT, Gemini, Claude, Copilot,
Perplexity, DeepSeek, dan Grok. Tanpa batas jumlah akun, tanpa lisensi/premium.

- Nama aplikasi: `Multi AI Akun`, appId `com.orion.multiaiakun.windows`, versi 1.0.1
- Teknologi: Electron — setiap akun memakai partisi sesi persisten terpisah
  (`persist:ai-<layanan>-<idAkun>`), jadi cookies & login tiap akun benar-benar
  terpisah dan banyak akun bisa login bersamaan di satu aplikasi.
- Paket distribusi: `Multi-AI-Akun-Windows.zip` (portable, ekstrak lalu jalankan
  `Multi AI Akun.exe` di dalamnya — tidak perlu install).

## Fitur

- Sidebar: akun dikelompokkan per layanan, avatar lingkaran berwarna, akun aktif tersorot
- Tambah akun: dialog simpel satu kolom nama, label default "Akun 1", "Akun 2", ...
- Ganti nama / hapus akun dari tombol di baris akun (hapus juga membersihkan data
  sesi partisi akun itu: storage, cache, dan auth cache)
- Pindah akun: klik, atau Ctrl+1 s/d Ctrl+9 mengikuti urutan daftar akun;
  view tiap akun tetap hidup di latar (disembunyikan, bukan dimatikan), jadi akun
  yang ditinggal di tengah konfirmasi login kembali persis seperti semula
- Toolbar: kembali, maju, beranda layanan, muat ulang, buka di browser bawaan
- Popup login (window.open dari domain yang diizinkan) dibuka sebagai jendela
  dengan sesi akun yang sama supaya alur OAuth tidak putus, dan jendela popup
  itu ikut terpasangi penjaga navigasi yang sama
- Navigasi/popup ke domain di luar allowlist diblokir diam-diam di dalam
  aplikasi (v1.0.1) — tidak lagi diteruskan ke browser bawaan. Domain tracker
  (doubleclick.net, snapchat.com, facebook.net, googleadservices.com,
  googlesyndication.com, bat.bing.com, ads.linkedin.com) ada di denylist
  khusus dan juga dibatalkan di level jaringan per partisi sesi. Satu-satunya
  jalan keluar ke browser bawaan adalah tombol toolbar "buka di browser"
  yang diklik pengguna sendiri
- Unduhan tersimpan ke folder Downloads; upload file di chat memakai dialog file bawaan
- Tema gelap/terang tersimpan; daftar akun tersimpan sebagai JSON di folder
  userData aplikasi (`multi-ai-akun.json`)

## Menjalankan dari source

Prasyarat: Node.js LTS.

```bat
npm install
npm start
```

## Build paket Windows (zip portable)

```bat
npm install
npm run dist
```

Hasilnya di folder `dist\` (file `.zip` berisi folder aplikasi win64 dengan
`Multi AI Akun.exe`). Salin juga zip itu ke root folder proyek ini sebagai
`Multi-AI-Akun-Windows.zip`.

## Catatan

Aplikasi tidak resmi. Tidak berafiliasi dengan Meta, OpenAI, Google, Anthropic,
Microsoft, xAI, DeepSeek, atau Perplexity. Build ini dibuat dan diverifikasi
secara statis di Linux (isi paket, metadata, dan arsip app diperiksa); aplikasi
belum dijalankan di Windows — pengujian pertama dilakukan oleh pengguna di PC-nya.
