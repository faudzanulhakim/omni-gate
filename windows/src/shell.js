'use strict';
/* Omni Gate video shell: top tab bar (Proxies/Notes/Split
   Workspace/Creative Studio; the account list is the default view,
   not a tab), command palette, proxy pools, split view,
   creative studio, Built-in Brain modal, sectioned settings modal.
   Loaded after renderer.js; shares its global lexical scope (state, t,
   ICON, render helpers). All shell-prefixed names to avoid collisions. */

const SHELL_STRINGS = {
  id: {
    accounts: 'Akun', proxies: 'Proxy', notes: 'Catatan', split: 'Split Workspace', creative: 'Creative Studio',
    command: 'Command', update: 'Update', upToDate: 'Sudah terbaru',
    updTitle: 'Pembaruan Omni Gate', updChecking: 'Mengecek versi terbaru…',
    updCurrent: 'Versi kamu: v{v}', updLatest: 'Versi terbaru: v{v}',
    updAvailable: 'Ada versi baru v{v}. Unduh dan pasang sekarang? Aplikasi akan restart sendiri.',
    updInstall: 'Unduh & pasang', updDownloading: 'Mengunduh v{v}… {p}%',
    updInstalling: 'Selesai diunduh. Aplikasi restart untuk memasang v{v}…',
    updManual: 'Folder aplikasi tidak bisa ditulis, jadi v{v} disimpan di {path}. Tutup aplikasi lalu timpa exe lama dengan file itu.',
    updFailed: 'Gagal mengecek pembaruan: {error}. Cek koneksi internetmu lalu coba lagi.',
    updDownloadFailed: 'Unduhan gagal: {error}. Tidak ada yang berubah.',
    updNotes: 'Catatan rilis', updRetry: 'Coba lagi', save: 'Simpan', cancel: 'Batal', close: 'Tutup', customize: 'Kustomisasi tab',
    customizeHint: 'Sembunyikan tab yang tidak dipakai. Daftar akun selalu tampil sebagai tampilan utama.',
    brain: 'Built-in Brain', downloads: 'Unduhan', settings: 'Pengaturan', theme: 'Tema',
    poolsTitle: 'Global proxy pools', poolsSub: 'Pool dipakai bersama antar akun. Akun yang terhubung memakai node aktif pool-nya.',
    managePools: 'Kelola node', newPool: 'Pool baru', searchPools: 'Cari pool…', nodes: 'node', linked: 'terhubung',
    noPools: 'Belum ada pool. Buat pool lalu hubungkan akun dan node proxy.',
    poolName: 'Nama pool', poolTz: 'Zona waktu', poolNode: 'Node aktif (preset proxy)', poolAccounts: 'Akun terhubung',
    poolNone: 'Belum ada node', testNode: 'Tes node', addNode: 'Tambah node', deletePool: 'Hapus pool',
    splitTitle: 'Split Workspace', splitSub: 'Dua akun Muse berdampingan.', left: 'Kiri', right: 'Kanan',
    swap: 'Tukar', exitSplit: 'Keluar split', pickAccount: 'Pilih akun', splitEmpty: 'Pilih akun untuk panel ini.',
    creativeTitle: 'Creative Studio', creativeSub: 'Workflow lokal: hubungkan blok prompt, hasil mengalir jadi konteks blok berikutnya. Berjalan lewat akun Muse terdaftar atau Built-in Brain API.',
    newCanvas: 'Kanvas kosong baru', template: 'Template alur', recentProjects: 'Proyek terakhir',
    noProjects: 'Belum ada proyek. Buat kanvas kosong atau dari template.',
    addText: 'Blok teks', addImage: 'Blok gambar', addPrompt: 'Blok prompt', exportJson: 'Ekspor JSON',
    deleteProject: 'Hapus proyek', brainNeeded: 'Konfigurasi Built-in Brain dulu (ikon otak di rail) agar prompt bisa berjalan.',
    brainSub: 'Satu model utama kompatibel OpenAI untuk prompt Creative Studio dan API Gateway lokal.',
    model: 'Model', desktop: 'Desktop Control', mcp: 'MCP Extensions', gateway: 'API Gateway',
    presets: 'Preset', displayName: 'Nama tampilan', baseUrl: 'Base URL', apiKey: 'API Key',
    apiKeyHint: 'Disimpan lokal di perangkat ini (tidak terenkripsi). Jangan bagikan file data aplikasi.',
    modelName: 'Nama model', fetchModels: 'Ambil model', vision: 'Mendukung vision',
    testChat: 'Tes chat', testPrompt: 'Halo, balas singkat saja.', send: 'Kirim',
    desktopHint: 'Kendali PC sungguhan belum diaktifkan di Omni Gate. Konfigurasi di bawah hanya disimpan; tidak ada eksekusi kendali.',
    desktopMode: 'Mode persetujuan', desktopAsk: 'Selalu tanya', desktopAuto: 'Otomatis + konfirmasi berbahaya', desktopBlock: 'Daftar blokir aplikasi (satu per baris)',
    desktopStatus: 'Status: belum diaktifkan',
    mcpHint: 'Server MCP yang disimpan. Tes koneksi mengirim initialize JSON-RPC ke endpoint HTTP.',
    mcpName: 'Nama', mcpUrl: 'URL HTTP', mcpAdd: 'Tambah server', mcpTest: 'Tes', mcpEmpty: 'Belum ada server MCP.',
    gwTitle: 'Gateway API lokal kompatibel OpenAI', gwEnable: 'Aktifkan gateway HTTP lokal (/v1/models & /v1/chat/completions)',
    gwPort: 'Port', gwBase: 'Base URL', gwToken: 'Token (Bearer)', gwReset: 'Reset token', gwCopy: 'Salin Base URL',
    gwRunning: 'Berjalan', gwStopped: 'Berhenti', gwHint: 'Hanya 127.0.0.1. Meneruskan ke provider Built-in Brain di atas.',
    setGeneral: 'Umum', setAppearance: 'Tampilan', setAiSync: 'Sinkron & Backup', setNotif: 'Notifikasi',
    setIntegrations: 'Integrasi', setNetwork: 'Jaringan & Debug',
    language: 'Bahasa', downloadDir: 'Folder unduhan', pick: 'Pilih…', tray: 'Minimize ke tray saat jendela ditutup',
    keepAlive: 'Maks view keep-alive', idleReclaim: 'Reclaim idle (menit, 0=mati)',
    accent: 'Warna aksen', density: 'Kepadatan', comfortable: 'Nyaman', compact: 'Rapat', uiZoom: 'Zoom UI',
    frosted: 'Blur kaca (frosted)', reduceMotion: 'Kurangi animasi', performance: 'Mode performa',
    themeMode: 'Tema', light: 'Terang', dark: 'Gelap',
    syncExport: 'Ekspor sinkron', syncImport: 'Impor sinkron', backup: 'Backup terenkripsi',
    backupPass: 'Password backup', backupExport: 'Ekspor backup', backupImport: 'Impor backup',
    notifDone: 'Notifikasi saat unduhan selesai', notifSound: 'Suara notifikasi',
    cookieHint: 'Impor cookie login ada di dialog pengaturan tiap akun (klik kanan baris akun).',
    gatewaySummary: 'API Gateway',
    proxyStatus: 'Status proxy', appLog: 'Log aplikasi', openData: 'Buka folder data',
    palettePlaceholder: 'Cari akun, tab, atau aksi…', paletteEmpty: 'Tidak ada hasil.',
    actAddAccount: 'Tambah akun',
    actSettings: 'Buka Pengaturan', actBrain: 'Buka Built-in Brain', actTheme: 'Ganti tema',
    kindAccount: 'Akun', kindTab: 'Tab', kindAction: 'Aksi', goTab: 'Buka tab {name}',
    saved: 'Tersimpan.', failed: 'Gagal: {error}', copied: 'Tersalin.', untitled: 'Tanpa judul',
    projectName: 'Proyek {n}', nodeText: 'Teks', nodeImage: 'Gambar', nodePrompt: 'Prompt',
    toastSaved: 'Tersimpan.', toastDeleted: 'Terhapus.', toastPoolSaved: 'Pool tersimpan.',
    toastNoteExported: 'Catatan diekspor.', toastCopied: 'Tersalin ke clipboard.',
    ctxOpen: 'Buka akun', ctxSplit: 'Split dengan akun ini', ctxSettings: 'Pengaturan akun',
    ctxAvatarChange: 'Ganti avatar', ctxAvatarRemove: 'Hapus avatar',
    ctxFavorite: 'Tandai favorit', ctxUnfavorite: 'Hapus favorit', ctxDelete: 'Hapus akun',
    ctxEditPool: 'Edit pool', ctxTestNodes: 'Tes semua node', ctxDeletePool: 'Hapus pool',
    ctxOpenNote: 'Buka catatan', ctxPinNote: 'Sematkan', ctxUnpinNote: 'Lepas sematan',
    ctxExportNote: 'Ekspor catatan', ctxDeleteNote: 'Hapus catatan',
    kindSettings: 'Pengaturan', kindRecent: 'Terakhir dipakai',
    paletteHintAccount: 'Ctrl+{n}', actAccounts: 'Buka Akun', actOverview: 'Buka Ringkasan', actShortcuts: 'Bantuan shortcut',
    setSearch: 'Cari pengaturan…', setNoMatch: 'Tidak ada pengaturan yang cocok dengan “{q}”.',
    shortcutsTitle: 'Shortcut keyboard', shortcutsSub: 'Semua shortcut Omni Gate dalam satu tempat.',
    scPalette: 'Command palette', scTabs: 'Pindah tab shell', scAccounts: 'Pindah akun 1–9',
    scSettings: 'Buka Pengaturan', scNew: 'Akun baru', scSplit: 'Split Workspace',
    scHelp: 'Bantuan shortcut ini', scEsc: 'Tutup modal / menu', scZoom: 'Zoom akun aktif',
    nodesInPool: 'Node di pool', autoFastest: 'Otomatis pilih node tercepat',
    autoFastestHint: 'Setelah tes semua node, pool pindah ke node tercepat yang menjawab.',
    testAllNodes: 'Tes semua node', testingNodes: 'Menguji node…',
    fastest: 'Tercepat', activeNode: 'Aktif', noTestYet: 'belum dites', testFailed: 'gagal',
    exitIp: 'IP keluar', lastTest: 'tes terakhir',
    poolEmptyTitle: 'Belum ada pool', poolEmptyBody: 'Buat pool, hubungkan akun, lalu pilih node proxy untuk pool itu.',
    pubTitle: 'Proxy publik gratis', pubBuiltin: 'Bawaan', pubUse: 'Pakai', pubTest: 'Tes',
    pubTestAll: 'Tes semua bawaan', pubTestingAll: 'Menguji bawaan {x}/{y}…',
    pubWarn: 'Proxy publik adalah endpoint pihak ketiga: operatornya bisa melihat metadata lalu lintasmu dan proxy gratis cepat mati. Isi HTTPS tetap terenkripsi, tapi untuk login sensitif WARP/Proton lebih aman. Tidak ada yang aktif otomatis — kamu yang memilih.',
    pubFind: 'Cari proxy aktif', pubCountry: 'Negara', pubCancel: 'Batalkan',
    pubFetching: 'Mengambil daftar {country}…', pubProgress: 'Menguji {x}/{y} · {n} aktif',
    pubFound: '{n} proxy aktif ditemukan', pubNone: 'Tidak ada yang aktif dari {y} kandidat yang diuji. Coba lagi nanti atau negara lain.',
    pubCancelled: 'Pencarian dibatalkan.', pubAddPool: 'Tambah ke pool', pubPoolPick: 'Pool tujuan',
    pubActive: 'Aktif', pubDead: 'Mati', pubUntested: 'Belum dites',
    pubUsed: 'Proxy publik aktif: {name}', pubAddedPool: 'Ditambah ke pool: {name}',
    pubSearchFail: 'Gagal mencari: {error}', pubExitIp: 'IP keluar',
    splitPreset: 'Rasio', reloadPane: 'Muat ulang panel', homePane: 'Beranda panel',
    words: '{n} kata', chars: '{n} karakter', readMin: '{n} mnt baca',
    findInNote: 'Cari di catatan…', findCount: '{n} hasil', outline: 'Outline',
    creativeZoomIn: 'Perbesar kanvas', creativeZoomOut: 'Perkecil kanvas', creativeZoomReset: 'Reset zoom kanvas', creativeFit: 'Pas-kan', creativeFitTip: 'Pas-kan semua card ke kanvas', connectHint2: 'Scroll untuk geser kanvas, Shift+scroll untuk geser samping, Ctrl+scroll untuk zoom, tarik latar untuk pan.',
    snapGrid: 'Snap grid', duplicateBlock: 'Duplikat blok', undo: 'Urungkan', redo: 'Ulangi',
    creativeEmptyTitle: 'Kanvas masih kosong', creativeEmptyBody: 'Tambahkan blok teks, gambar, atau prompt untuk mulai menyusun alurmu.',
    loadingView: 'Memuat halaman akun…',
    imageHint: 'URL gambar atau deskripsi visual…', promptHint: 'Tulis prompt…', textHint: 'Tulis teks…',
    promptSource: 'Sumber', sourceBrain: 'Brain API', sourceMuse: 'Akun Muse',
    pickMuseAccount: 'Pilih akun Muse', noMuseAccounts: 'Belum ada akun Muse terdaftar.',
    runOpening: 'Membuka akun…', runSending: 'Mengirim prompt…', runWaiting: 'Menunggu balasan…',
    runDone: 'Selesai', runPartial: 'Selesai (sebagian)', cancelRun: 'Batal',
    runErrBusy: 'Akun ini sedang menjalankan prompt lain.',
    runErrSignedOut: 'Akun terlihat belum login. Buka akun itu dan login dulu.',
    runErrComposer: 'Composer tidak ketemu di halaman akun. Tampilan situs mungkin berubah.',
    runErrTimeout: 'Timeout menunggu balasan akun.',
    runErrCancelled: 'Dibatalkan.',
    runErrEmpty: 'Prompt masih kosong.',
    runErrNoAccount: 'Pilih akun Muse dulu.',
    runErrGeneric: 'Gagal: {error}',
    exampleTitle: 'Contoh multi-agent: panduan 7 hari',
    exampleIntro: 'Cara pakai:\n1. Isi field Topik di atas canvas sekali saja.\n2. Tekan Jalankan semua: Ringkasan berjalan dulu, hasilnya mengalir ke Risiko, lalu keduanya ke Rencana aksi.\n3. Garis antar blok adalah aliran hasil; tulis kesimpulanmu di blok terakhir.',
    examplePromptSummary: 'Ringkas topik berikut untuk pemula: [TOPIK]. Jelaskan inti, istilah penting, dan contoh nyata dalam maksimal 8 poin singkat.',
    examplePromptRisks: 'Berdasarkan ringkasan berikut, cari risiko dan kelemahan dari topik [TOPIK]. Sebutkan risiko terbesar, tanda awalnya, dan cara menguranginya dalam maksimal 8 poin singkat.\n\nRingkasan:\n{{hasil}}',
    examplePromptPlan: 'Berdasarkan ringkasan dan risiko berikut, buat rencana aksi 7 hari untuk memulai topik [TOPIK]. Urutkan langkah per hari, realistis untuk pemula, hindari risiko yang disebut, dan sebutkan hasil yang harus terlihat tiap hari.\n\n{{hasil}}',
    exampleConclusion: 'Kesimpulanku:\n- Yang paling penting:\n- Risiko yang harus dijaga:\n- Langkah pertama besok:',
    topicLabel: 'Topik', topicHint: 'Isi topik sekali, menggantikan [TOPIK] di semua blok…',
    runAll: 'Jalankan semua', cancelAll: 'Batalkan semua',
    runProgress: 'Menjalankan {x}/{y}: {name}',
    workflowDone: 'Workflow selesai ({y} blok).',
    workflowStopped: 'Workflow berhenti di blok {x}/{y}: {error}',
    workflowCancelled: 'Workflow dibatalkan. Hasil sebelumnya tetap tersimpan.',
    exportMd: 'Ekspor Markdown', deleteEdge: 'Hapus koneksi',
    connectHint: 'Tarik titik kanan blok ke titik kiri blok lain untuk menghubungkan hasil.',
    cycleErr: 'Koneksi ditolak: akan membentuk siklus.',
    contextLabel: 'Konteks dari blok sebelumnya',
    noPromptBlocks: 'Belum ada blok prompt untuk dijalankan.',
    upstreamEmpty: 'Blok sebelumnya belum punya hasil. Tekan Jalankan semua agar rantainya berjalan berurutan.',
    mdTopic: 'Topik', mdPrompt: 'Prompt', mdResult: 'Hasil', mdAccount: 'Akun',
    mdConclusion: 'Kesimpulan', mdBlock: 'Blok',
    goalLabel: 'Satu tujuan', goalHint: 'Tujuan akhir proyek ini. Contoh: Buat rencana konten 30 hari untuk kedai kopi kecil…',
    orchLabel: 'Otak / Orkestrator', orchBrainModel: 'Brain API · {model}', orchBrainNoModel: 'Brain API (model belum diatur)',
    decompose: 'Pecah tujuan', decomposing: 'Orkestrator memecah tujuan…',
    goalEmpty: 'Isi satu tujuan dulu, lalu tekan Pecah tujuan.',
    planStructured: 'Rencana dari orkestrator (terstruktur). Periksa dan edit agent sebelum jalan.',
    planFallback: 'Balasan orkestrator tidak terstruktur — memakai template peran bawaan. Edit agent sebelum jalan.',
    planFailed: 'Orkestrator gagal: {error}',
    addAgent: 'Tambah agent', agentLabel: 'Agent', synthesisLabel: 'Sintesis',
    roleLabel: 'Peran', roleHint: 'Peran, mis. Peneliti', taskHint: 'Task agent ini…',
    criteriaLabel: 'Kriteria hasil', criteriaHint: 'Kriteria hasil yang bagus…',
    dependsOn: 'Bergantung pada', addDep: '+ dependensi', noDeps: 'tanpa dependensi (jalan paralel)',
    retryAgent: 'Ulangi', stateWaiting: 'Menunggu', stateRunning: 'Berjalan',
    stateDone: 'Selesai', stateFailed: 'Gagal', stateCancelled: 'Dibatalkan',
    stateQueuedAccount: 'Antre akun…', blockedBy: 'Menunggu pendahulu yang gagal. Ulangi agent itu dulu.',
    finalTitle: 'Output final', finalEmpty: 'Belum ada output final. Tekan Jalankan semua; satu output final tampil di sini.',
    copyFinal: 'Salin output final', agentsProgress: '{done}/{total} agent selesai',
    workflowDoneAgents: 'Semua agent selesai ({total}). Output final siap.',
    workflowFailedAgents: '{failed} agent gagal, {blocked} menunggu. Ulangi agent yang gagal saja.',
    mdGoal: 'Tujuan', mdOrchestrator: 'Orkestrator', mdAgent: 'Agent', mdTask: 'Task',
    mdCriteria: 'Kriteria hasil', mdFinal: 'Output final', mdRole: 'Peran',
    exampleGoal: 'Buat panduan praktis 7 hari untuk mulai belajar Docker bagi pemula yang sibuk.',
    roleResearcher: 'Peneliti', roleCritic: 'Kritikus', rolePlanner: 'Perencana', roleWriter: 'Penulis',
    exampleTaskResearch: 'Kumpulkan fakta inti, istilah penting, dan contoh nyata yang relevan dengan tujuan. Maksimal 8 poin padat, sebutkan yang paling sering disalahpahami pemula.',
    exampleTaskCritic: 'Cari risiko, jebakan, dan kelemahan pendekatan umum untuk tujuan ini. Sebutkan tanda awalnya dan cara menguranginya, maksimal 8 poin.',
    exampleTaskWrite: 'Susun draf panduan langkah demi langkah berdasarkan hasil Peneliti dan Kritikus. Urutkan per hari, realistis untuk orang sibuk, dan hindari risiko yang disebut.',
    exampleCriteriaResearch: 'Fakta akurat, istilah dijelaskan singkat, ada contoh nyata.',
    exampleCriteriaCritic: 'Risiko konkret dengan tanda awal dan mitigasi.',
    exampleCriteriaWrite: 'Langkah harian jelas, hasil tiap hari terlihat, bahasa pemula.',
    synthesisTask: 'Gabungkan semua hasil agent menjadi satu dokumen final yang rapi dan langsung bisa dipakai untuk mencapai tujuan. Hilangkan duplikasi, selesaikan pertentangan antar agent, dan jangan menyebut proses internal agent.',
    synthesisCriteria: 'Satu dokumen utuh: pembuka singkat, isi terstruktur dengan heading, penutup berisi langkah pertama.',
    fallbackTaskResearch: 'Riset hal-hal terpenting untuk mencapai tujuan berikut: [TUJUAN]. Kumpulkan fakta, opsi, dan contoh nyata dalam maksimal 8 poin padat.',
    fallbackTaskCritic: 'Kritisi pendekatan umum untuk tujuan berikut: [TUJUAN]. Cari risiko, kelemahan, dan hal yang sering terlewat, maksimal 8 poin.',
    fallbackTaskWrite: 'Berdasarkan hasil Peneliti dan Kritikus, susun draf hasil akhir untuk tujuan berikut: [TUJUAN]. Buat terstruktur dan langsung bisa dipakai.',
  },
  en: {
    accounts: 'Accounts', proxies: 'Proxies', notes: 'Notes', split: 'Split Workspace', creative: 'Creative Studio',
    command: 'Command', update: 'Update', upToDate: 'Up to date',
    updTitle: 'Omni Gate update', updChecking: 'Checking for the latest version…',
    updCurrent: 'Your version: v{v}', updLatest: 'Latest version: v{v}',
    updAvailable: 'Version v{v} is available. Download and install it now? The app will restart itself.',
    updInstall: 'Download & install', updDownloading: 'Downloading v{v}… {p}%',
    updInstalling: 'Downloaded. Restarting to install v{v}…',
    updManual: 'The app folder is not writable, so v{v} was saved to {path}. Close the app and replace the old exe with that file.',
    updFailed: 'Update check failed: {error}. Check your connection and try again.',
    updDownloadFailed: 'Download failed: {error}. Nothing was changed.',
    updNotes: 'Release notes', updRetry: 'Try again', save: 'Save', cancel: 'Cancel', close: 'Close', customize: 'Customize tabs',
    customizeHint: 'Hide tabs you do not use. The account list always stays as the main view.',
    brain: 'Built-in Brain', downloads: 'Downloads', settings: 'Settings', theme: 'Theme',
    poolsTitle: 'Global proxy pools', poolsSub: 'Pools are shared across accounts. Linked accounts use the pool active node.',
    managePools: 'Manage nodes', newPool: 'New pool', searchPools: 'Search pools…', nodes: 'nodes', linked: 'linked',
    noPools: 'No pools yet. Create a pool, then link accounts and a proxy node.',
    poolName: 'Pool name', poolTz: 'Time zone', poolNode: 'Active node (proxy preset)', poolAccounts: 'Linked accounts',
    poolNone: 'No node yet', testNode: 'Test node', addNode: 'Add node', deletePool: 'Delete pool',
    splitTitle: 'Split Workspace', splitSub: 'Two Muse accounts side by side.', left: 'Left', right: 'Right',
    swap: 'Swap', exitSplit: 'Exit split', pickAccount: 'Pick account', splitEmpty: 'Pick an account for this pane.',
    creativeTitle: 'Creative Studio', creativeSub: 'Local workflow canvas: connect prompt blocks and results flow as context into the next block. Runs through a registered Muse account or the Built-in Brain API.',
    newCanvas: 'New blank canvas', template: 'Workflow template', recentProjects: 'Recent projects',
    noProjects: 'No projects yet. Create a blank canvas or one from a template.',
    addText: 'Text block', addImage: 'Image block', addPrompt: 'Prompt block', exportJson: 'Export JSON',
    deleteProject: 'Delete project', brainNeeded: 'Configure Built-in Brain first (brain icon in the rail) so prompts can run.',
    brainSub: 'One primary OpenAI-compatible model for Creative Studio prompts and the local API Gateway.',
    model: 'Model', desktop: 'Desktop Control', mcp: 'MCP Extensions', gateway: 'API Gateway',
    presets: 'Presets', displayName: 'Display Name', baseUrl: 'Base URL', apiKey: 'API Key',
    apiKeyHint: 'Stored locally on this device (not encrypted). Do not share the app data file.',
    modelName: 'Model Name', fetchModels: 'Fetch Models', vision: 'Supports Vision',
    testChat: 'Test chat', testPrompt: 'Hello, reply briefly.', send: 'Send',
    desktopHint: 'Real PC control is not enabled in Omni Gate. The settings below are only stored; nothing is executed.',
    desktopMode: 'Approval mode', desktopAsk: 'Always ask', desktopAuto: 'Auto + confirm dangerous', desktopBlock: 'App blocklist (one per line)',
    desktopStatus: 'Status: not enabled',
    mcpHint: 'Saved MCP servers. Test sends a JSON-RPC initialize to the HTTP endpoint.',
    mcpName: 'Name', mcpUrl: 'HTTP URL', mcpAdd: 'Add server', mcpTest: 'Test', mcpEmpty: 'No MCP servers yet.',
    gwTitle: 'Local OpenAI-compatible API Gateway', gwEnable: 'Enable local HTTP gateway (/v1/models & /v1/chat/completions)',
    gwPort: 'Port', gwBase: 'Base URL', gwToken: 'Token (Bearer)', gwReset: 'Reset token', gwCopy: 'Copy Base URL',
    gwRunning: 'Running', gwStopped: 'Stopped', gwHint: '127.0.0.1 only. Forwards to the Built-in Brain provider above.',
    setGeneral: 'General', setAppearance: 'Appearance', setAiSync: 'Sync & Backup', setNotif: 'Notifications',
    setIntegrations: 'Integrations', setNetwork: 'Network & Debug',
    language: 'Language', downloadDir: 'Download folder', pick: 'Pick…', tray: 'Minimize to tray when closing',
    keepAlive: 'Max keep-alive views', idleReclaim: 'Idle reclaim (minutes, 0=off)',
    accent: 'Accent color', density: 'Density', comfortable: 'Comfortable', compact: 'Compact', uiZoom: 'UI zoom',
    frosted: 'Frosted blur', reduceMotion: 'Reduce motion', performance: 'Performance mode',
    themeMode: 'Theme', light: 'Light', dark: 'Dark',
    syncExport: 'Export sync', syncImport: 'Import sync', backup: 'Encrypted backup',
    backupPass: 'Backup password', backupExport: 'Export backup', backupImport: 'Import backup',
    notifDone: 'Notify when a download finishes', notifSound: 'Notification sound',
    cookieHint: 'Cookie login import lives in each account settings dialog (right-click an account row).',
    gatewaySummary: 'API Gateway',
    proxyStatus: 'Proxy status', appLog: 'App log', openData: 'Open data folder',
    palettePlaceholder: 'Search accounts, tabs, or actions…', paletteEmpty: 'No results.',
    actAddAccount: 'Add account',
    actSettings: 'Open Settings', actBrain: 'Open Built-in Brain', actTheme: 'Toggle theme',
    kindAccount: 'Account', kindTab: 'Tab', kindAction: 'Action', goTab: 'Open {name} tab',
    saved: 'Saved.', failed: 'Failed: {error}', copied: 'Copied.', untitled: 'Untitled',
    projectName: 'Project {n}', nodeText: 'Text', nodeImage: 'Image', nodePrompt: 'Prompt',
    toastSaved: 'Saved.', toastDeleted: 'Deleted.', toastPoolSaved: 'Pool saved.',
    toastNoteExported: 'Note exported.', toastCopied: 'Copied to clipboard.',
    ctxOpen: 'Open account', ctxSplit: 'Split with this account', ctxSettings: 'Account settings',
    ctxAvatarChange: 'Change avatar', ctxAvatarRemove: 'Remove avatar',
    ctxFavorite: 'Mark favorite', ctxUnfavorite: 'Remove favorite', ctxDelete: 'Delete account',
    ctxEditPool: 'Edit pool', ctxTestNodes: 'Test all nodes', ctxDeletePool: 'Delete pool',
    ctxOpenNote: 'Open note', ctxPinNote: 'Pin note', ctxUnpinNote: 'Unpin note',
    ctxExportNote: 'Export note', ctxDeleteNote: 'Delete note',
    kindSettings: 'Settings', kindRecent: 'Recent',
    paletteHintAccount: 'Ctrl+{n}', actAccounts: 'Open Accounts', actOverview: 'Open Overview', actShortcuts: 'Keyboard shortcuts',
    setSearch: 'Search settings…', setNoMatch: 'No settings match “{q}”.',
    shortcutsTitle: 'Keyboard shortcuts', shortcutsSub: 'Every Omni Gate shortcut in one place.',
    scPalette: 'Command palette', scTabs: 'Switch shell tab', scAccounts: 'Switch account 1–9',
    scSettings: 'Open Settings', scNew: 'New account', scSplit: 'Split Workspace',
    scHelp: 'This shortcut help', scEsc: 'Close modal / menu', scZoom: 'Zoom active account',
    nodesInPool: 'Nodes in pool', autoFastest: 'Auto-pick fastest node',
    autoFastestHint: 'After testing all nodes, the pool switches to the fastest node that answered.',
    testAllNodes: 'Test all nodes', testingNodes: 'Testing nodes…',
    fastest: 'Fastest', activeNode: 'Active', noTestYet: 'not tested', testFailed: 'failed',
    exitIp: 'Exit IP', lastTest: 'last test',
    poolEmptyTitle: 'No pools yet', poolEmptyBody: 'Create a pool, link accounts, then pick proxy nodes for it.',
    pubTitle: 'Free public proxies', pubBuiltin: 'Built-in', pubUse: 'Use', pubTest: 'Test',
    pubTestAll: 'Test all built-ins', pubTestingAll: 'Testing built-ins {x}/{y}…',
    pubWarn: 'Public proxies are third-party endpoints: the operator can see your traffic metadata and free proxies die quickly. HTTPS content stays encrypted, but WARP/Proton is safer for sensitive logins. Nothing activates automatically — you choose.',
    pubFind: 'Find active proxies', pubCountry: 'Country', pubCancel: 'Cancel',
    pubFetching: 'Fetching the {country} list…', pubProgress: 'Testing {x}/{y} · {n} active',
    pubFound: '{n} active proxies found', pubNone: 'None active out of {y} tested candidates. Try again later or another country.',
    pubCancelled: 'Search cancelled.', pubAddPool: 'Add to pool', pubPoolPick: 'Target pool',
    pubActive: 'Active', pubDead: 'Dead', pubUntested: 'Not tested',
    pubUsed: 'Public proxy active: {name}', pubAddedPool: 'Added to pool: {name}',
    pubSearchFail: 'Search failed: {error}', pubExitIp: 'Exit IP',
    splitPreset: 'Ratio', reloadPane: 'Reload pane', homePane: 'Pane home',
    words: '{n} words', chars: '{n} characters', readMin: '{n} min read',
    findInNote: 'Find in note…', findCount: '{n} matches', outline: 'Outline',
    creativeZoomIn: 'Zoom canvas in', creativeZoomOut: 'Zoom canvas out', creativeZoomReset: 'Reset canvas zoom', creativeFit: 'Fit', creativeFitTip: 'Fit all cards in the canvas', connectHint2: 'Scroll to pan, Shift+scroll to pan sideways, Ctrl+scroll to zoom, drag the background to pan.',
    snapGrid: 'Snap grid', duplicateBlock: 'Duplicate block', undo: 'Undo', redo: 'Redo',
    creativeEmptyTitle: 'Canvas is empty', creativeEmptyBody: 'Add a text, image, or prompt block to start building your flow.',
    loadingView: 'Loading account page…',
    imageHint: 'Image URL or visual description…', promptHint: 'Write a prompt…', textHint: 'Write text…',
    promptSource: 'Source', sourceBrain: 'Brain API', sourceMuse: 'Muse account',
    pickMuseAccount: 'Pick a Muse account', noMuseAccounts: 'No Muse account registered yet.',
    runOpening: 'Opening account…', runSending: 'Sending prompt…', runWaiting: 'Waiting for reply…',
    runDone: 'Done', runPartial: 'Done (partial)', cancelRun: 'Cancel',
    runErrBusy: 'This account is already running another prompt.',
    runErrSignedOut: 'The account looks signed out. Open it and sign in first.',
    runErrComposer: 'Composer not found on the account page. The site layout may have changed.',
    runErrTimeout: 'Timed out waiting for the account reply.',
    runErrCancelled: 'Cancelled.',
    runErrEmpty: 'The prompt is empty.',
    runErrNoAccount: 'Pick a Muse account first.',
    runErrGeneric: 'Failed: {error}',
    exampleTitle: 'Multi-agent example: 7-day guide',
    exampleIntro: 'How to use:\n1. Fill the Topic field above the canvas once.\n2. Press Run all: Summary runs first, its result flows into Risks, then both flow into the Action plan.\n3. The lines between blocks are the result flow; write your conclusion in the last block.',
    examplePromptSummary: 'Summarize this topic for a beginner: [TOPIC]. Explain the core idea, key terms, and a real example in at most 8 short points.',
    examplePromptRisks: 'Based on the summary below, find the risks and weaknesses of this topic: [TOPIC]. Name the biggest risks, their early signs, and how to reduce them in at most 8 short points.\n\nSummary:\n{{hasil}}',
    examplePromptPlan: 'Based on the summary and risks below, make a 7-day action plan to get started with this topic: [TOPIC]. Order the steps by day, keep them realistic for a beginner, avoid the named risks, and state the visible result expected each day.\n\n{{hasil}}',
    exampleConclusion: 'My conclusion:\n- What matters most:\n- Risks to watch:\n- First step tomorrow:',
    topicLabel: 'Topic', topicHint: 'Type the topic once; it replaces [TOPIC] in every block…',
    runAll: 'Run all', cancelAll: 'Cancel all',
    runProgress: 'Running {x}/{y}: {name}',
    workflowDone: 'Workflow done ({y} blocks).',
    workflowStopped: 'Workflow stopped at block {x}/{y}: {error}',
    workflowCancelled: 'Workflow cancelled. Earlier results stay saved.',
    exportMd: 'Export Markdown', deleteEdge: 'Delete connection',
    connectHint: 'Drag the right dot of a block to the left dot of another to connect its result.',
    cycleErr: 'Connection rejected: it would create a cycle.',
    contextLabel: 'Context from previous blocks',
    noPromptBlocks: 'No prompt blocks to run yet.',
    upstreamEmpty: 'A previous block has no result yet. Press Run all so the chain runs in order.',
    mdTopic: 'Topic', mdPrompt: 'Prompt', mdResult: 'Result', mdAccount: 'Account',
    mdConclusion: 'Conclusion', mdBlock: 'Block',
    goalLabel: 'One goal', goalHint: 'The final goal of this project. Example: Build a 30-day content plan for a small coffee shop…',
    orchLabel: 'Brain / Orchestrator', orchBrainModel: 'Brain API · {model}', orchBrainNoModel: 'Brain API (no model set)',
    decompose: 'Split the goal', decomposing: 'Orchestrator is splitting the goal…',
    goalEmpty: 'Fill in one goal first, then press Split the goal.',
    planStructured: 'Plan from the orchestrator (structured). Review and edit the agents before running.',
    planFallback: 'The orchestrator reply was not structured — using the built-in role template. Edit the agents before running.',
    planFailed: 'Orchestrator failed: {error}',
    addAgent: 'Add agent', agentLabel: 'Agent', synthesisLabel: 'Synthesis',
    roleLabel: 'Role', roleHint: 'Role, e.g. Researcher', taskHint: 'This agent task…',
    criteriaLabel: 'Result criteria', criteriaHint: 'What a good result looks like…',
    dependsOn: 'Depends on', addDep: '+ dependency', noDeps: 'no dependencies (runs in parallel)',
    retryAgent: 'Retry', stateWaiting: 'Waiting', stateRunning: 'Running',
    stateDone: 'Done', stateFailed: 'Failed', stateCancelled: 'Cancelled',
    stateQueuedAccount: 'Queued for account…', blockedBy: 'Waiting on a failed predecessor. Retry that agent first.',
    finalTitle: 'Final output', finalEmpty: 'No final output yet. Press Run all; the single final output appears here.',
    copyFinal: 'Copy final output', agentsProgress: '{done}/{total} agents done',
    workflowDoneAgents: 'All agents done ({total}). Final output is ready.',
    workflowFailedAgents: '{failed} agent(s) failed, {blocked} waiting. Retry just the failed agent.',
    mdGoal: 'Goal', mdOrchestrator: 'Orchestrator', mdAgent: 'Agent', mdTask: 'Task',
    mdCriteria: 'Result criteria', mdFinal: 'Final output', mdRole: 'Role',
    exampleGoal: 'Create a practical 7-day guide to start learning Docker for busy beginners.',
    roleResearcher: 'Researcher', roleCritic: 'Critic', rolePlanner: 'Planner', roleWriter: 'Writer',
    exampleTaskResearch: 'Collect the core facts, key terms, and real examples relevant to the goal. At most 8 dense points, including what beginners most often misunderstand.',
    exampleTaskCritic: 'Find the risks, traps, and weaknesses of the common approach to this goal. Name early signs and how to reduce them, at most 8 points.',
    exampleTaskWrite: 'Draft a step-by-step guide based on the Researcher and Critic results. Order it by day, keep it realistic for busy people, and avoid the named risks.',
    exampleCriteriaResearch: 'Accurate facts, terms explained briefly, real examples included.',
    exampleCriteriaCritic: 'Concrete risks with early signs and mitigations.',
    exampleCriteriaWrite: 'Clear daily steps, visible result each day, beginner language.',
    synthesisTask: 'Merge all agent results into one clean final document that can be used right away to reach the goal. Remove duplication, resolve disagreements between agents, and do not mention the internal agent process.',
    synthesisCriteria: 'One complete document: short opening, structured body with headings, closing with the first step.',
    fallbackTaskResearch: 'Research the most important things for reaching this goal: [GOAL]. Collect facts, options, and real examples in at most 8 dense points.',
    fallbackTaskCritic: 'Critique the common approach to this goal: [GOAL]. Find risks, weaknesses, and often-missed points, at most 8 points.',
    fallbackTaskWrite: 'Based on the Researcher and Critic results, draft the final result for this goal: [GOAL]. Make it structured and ready to use.',
  },
};
function st(key, vars) {
  const table = SHELL_STRINGS[state.locale] || SHELL_STRINGS.id;
  let text = table[key] || SHELL_STRINGS.en[key] || key;
  if (vars) for (const k of Object.keys(vars)) text = text.split('{' + k + '}').join(String(vars[k]));
  return text;
}
function shellData() {
  return state.shell || {
    hiddenTabs: [], accent: 'green', density: 'comfortable',
    frosted: true, reduceMotion: false, performance: false,
    brain: { providerName: 'Built-in Brain', baseUrl: '', model: '', vision: true, hasKey: false, keyMasked: '' },
    desktopControl: { enabled: false, mode: 'ask', blocklist: '' },
    mcpServers: [], gateway: { port: 19735, running: false, hasToken: false, tokenMasked: '' },
    creativeProjects: [], split: { leftId: null, rightId: null, ratio: 0.5 },
  };
}
const SHELL_TABS = [
  { id: 'proxies', icon: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.6 3.8 5.7 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/>' },
  { id: 'notes', icon: '<path d="M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v11l-5 5H6a1 1 0 0 1-1-1z"/><path d="M19 15h-4a1 1 0 0 1-1-1v-4"/><path d="M8.5 8h7M8.5 12h4"/>' },
  { id: 'split', icon: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M12 4.5v15"/>' },
  { id: 'creative', icon: '<path d="M11 4l1.6 4.4L17 10l-4.4 1.6L11 16l-1.6-4.4L5 10l4.4-1.6z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>' },
];
function shellTabOfView(view) {
  if (view === 'proxies') return 'proxies';
  if (view === 'notebook' || view === 'notes') return 'notes';
  if (view === 'split') return 'split';
  if (view === 'creative') return 'creative';
  return 'accounts';
}
let shellCurrentTab = 'accounts';
const ACCENTS = {
  green: ['#07C160', '#06AD56', 'rgba(7,193,96,.12)'],
  blue: ['#2563EB', '#1D4ED8', 'rgba(37,99,235,.12)'],
  purple: ['#7C3AED', '#6D28D9', 'rgba(124,58,237,.12)'],
  pink: ['#DB2777', '#BE185D', 'rgba(219,39,119,.12)'],
  orange: ['#EA580C', '#C2410C', 'rgba(234,88,12,.12)'],
  teal: ['#0D9488', '#0F766E', 'rgba(13,148,136,.12)'],
};
function applyShellAppearance() {
  const sh = shellData();
  const accent = ACCENTS[sh.accent] || ACCENTS.green;
  document.documentElement.style.setProperty('--accent', accent[0]);
  document.documentElement.style.setProperty('--accent-hover', accent[1]);
  document.documentElement.style.setProperty('--accent-tint', accent[2]);
  document.body.classList.toggle('compact', sh.density === 'compact');
  document.body.classList.toggle('frosted', sh.frosted !== false);
  document.body.classList.toggle('reduceMotion', !!sh.reduceMotion);
  document.body.classList.toggle('performance', !!sh.performance);
}
function shellLayoutInfo() {
  // List column only on accounts/proxies; top offset for native views.
  const tab = shellCurrentTab;
  const list = tab === 'accounts' || tab === 'proxies';
  let top = 56 + 10 + 52; // topbar + margin + toolbar
  if (tab === 'split') top = 56 + 10 + 57; // topbar + split header
  return { list, top };
}
window.__shellLayoutInfo = shellLayoutInfo;

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}
function shellBtn(cls, text, onClick) {
  const b = el('button', cls, text);
  b.type = 'button';
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

/* ---------- Shell DOM construction ---------- */
const shellSidebar = document.getElementById('sidebar');
const shellMain = document.getElementById('main');
const shellWorkArea = el('div'); shellWorkArea.id = 'workArea';
document.body.insertBefore(shellWorkArea, shellSidebar);
shellWorkArea.append(shellSidebar, shellMain);

const topbar = el('header'); topbar.id = 'topbar';
document.body.insertBefore(topbar, shellWorkArea);

const poolPanel = el('div'); poolPanel.id = 'poolPanel'; poolPanel.hidden = true;
document.getElementById('listColumn').insertBefore(poolPanel, document.getElementById('listFoot'));

const splitHeader = el('div'); splitHeader.id = 'splitHeader';
const splitPanes = el('div'); splitPanes.id = 'splitPanes';
shellMain.insertBefore(splitHeader, document.getElementById('placeholder'));
shellMain.insertBefore(splitPanes, document.getElementById('placeholder'));

const creativeView = el('div'); creativeView.id = 'creativeView';
shellMain.appendChild(creativeView);
const proxiesMain = el('div'); proxiesMain.id = 'proxiesMain'; proxiesMain.hidden = true;
shellMain.appendChild(proxiesMain);

// Rail extra: brain button (account avatars intentionally not shown in rail).
const railElShell = document.getElementById('rail');
const brainRailBtn = el('button', 'railBtn'); brainRailBtn.type = 'button'; brainRailBtn.id = 'brainRailBtn';
railElShell.appendChild(brainRailBtn);
brainRailBtn.addEventListener('click', () => openBrainModal('model'));

async function goTab(tab) {
  shellCurrentTab = tab;
  if (tab === 'accounts') await window.api.setMainView('account');
  else if (tab === 'proxies') await window.api.setMainView('proxies');
  else if (tab === 'notes') await window.api.setMainView('notebook');
  else if (tab === 'creative') await window.api.setMainView('creative');
  else if (tab === 'split') {
    const sh = shellData();
    const ids = state.accounts.map((a) => a.id);
    const leftId = ids.includes(sh.split.leftId) ? sh.split.leftId : (state.activeAccountId || ids[0] || null);
    const rightId = ids.includes(sh.split.rightId) && sh.split.rightId !== leftId
      ? sh.split.rightId : (ids.find((id) => id !== leftId) || null);
    if (window.api.setSplit) await window.api.setSplit({ leftId, rightId, ratio: sh.split.ratio || 0.5 });
    else await window.api.setMainView('split');
  }
  renderShell();
  if (typeof applyColumnVisibility === 'function') applyColumnVisibility();
}
window.__shellGoTab = goTab;


/* ---------- Self-update ---------- */
let updateAvailableVersion = '';
let updateModalState = null;
const updateOverlay = makeOverlay('updateOverlay');
function applyUpdateStatus(data) {
  if (!data) return;
  if (data.phase === 'downloading' || data.phase === 'installing'
      || data.phase === 'downloaded-manual' || data.phase === 'error') {
    updateModalState = { ...updateModalState, ...data };
    if (updateOverlay.classList.contains('show')) renderUpdateModal();
    return;
  }
  if (data.ok && data.updateAvailable) {
    const isNew = updateAvailableVersion !== data.latest;
    updateAvailableVersion = data.latest;
    updateModalState = { ...data };
    if (isNew) renderTopbar();
    if (updateOverlay.classList.contains('show')) renderUpdateModal();
  } else if (data.ok) {
    if (updateAvailableVersion) { updateAvailableVersion = ''; renderTopbar(); }
    updateModalState = { ...data };
    if (updateOverlay.classList.contains('show')) renderUpdateModal();
  } else if (data.ok === false) {
    updateModalState = { ...data };
    if (updateOverlay.classList.contains('show')) renderUpdateModal();
  }
}
if (window.api.onUpdateStatus) window.api.onUpdateStatus(applyUpdateStatus);
async function openUpdateModal() {
  updateModalState = { phase: 'checking' };
  renderUpdateModal();
  openShellOverlay(updateOverlay);
  const res = window.api.checkUpdate ? await window.api.checkUpdate() : null;
  if (res) applyUpdateStatus(res);
  else { updateModalState = { ok: false, error: 'no-updater' }; renderUpdateModal(); }
}
function renderUpdateModal() {
  const d = updateModalState || {};
  updateOverlay.innerHTML = '';
  const modal = el('div', 'modal updateModal');
  modal.appendChild(el('h2', null, st('updTitle')));
  modal.appendChild(el('p', 'updateVer', st('updCurrent', { v: state.version || '1.2.0' })
    + (d.latest ? ' · ' + st('updLatest', { v: d.latest }) : '')));
  const body = el('div', 'updateBody');
  const foot = el('div', 'row');
  if (d.phase === 'checking') {
    body.appendChild(el('p', null, st('updChecking')));
  } else if (d.phase === 'downloading') {
    body.appendChild(el('p', null, st('updDownloading', { v: d.latest || '', p: d.percent || 0 })));
    const bar = el('div', 'updateBar');
    const fill = el('div', 'updateBarFill');
    fill.style.width = Math.min(100, d.percent || 0) + '%';
    bar.appendChild(fill);
    body.appendChild(bar);
  } else if (d.phase === 'installing') {
    body.appendChild(el('p', null, st('updInstalling', { v: d.latest || '' })));
  } else if (d.phase === 'downloaded-manual') {
    body.appendChild(el('p', null, st('updManual', { v: d.latest || '', path: d.path || '' })));
  } else if (d.phase === 'error') {
    body.appendChild(el('p', null, st('updDownloadFailed', { error: d.error || '?' })));
  } else if (d.ok === false) {
    body.appendChild(el('p', null, st('updFailed', { error: d.error || '?' })));
    foot.appendChild(shellBtn('btn', st('updRetry'), () => openUpdateModal()));
  } else if (d.ok && d.updateAvailable) {
    body.appendChild(el('p', null, st('updAvailable', { v: d.latest })));
    if (d.notes) {
      body.appendChild(el('p', 'hint', st('updNotes')));
      const notes = el('div', 'updateNotes');
      notes.textContent = String(d.notes).replace(/[#>*`]/g, '').slice(0, 1200);
      body.appendChild(notes);
    }
    const installBtn = shellBtn('btn primary', st('updInstall'), async () => {
      installBtn.disabled = true;
      updateModalState = { ...updateModalState, phase: 'downloading', percent: 0 };
      renderUpdateModal();
      const res = window.api.downloadUpdate ? await window.api.downloadUpdate() : null;
      if (res && res.ok && !res.installed) {
        updateModalState = { phase: 'downloaded-manual', latest: res.latest, path: res.path };
        renderUpdateModal();
      } else if (res && !res.ok) {
        updateModalState = { phase: 'error', error: res.error || '?' };
        renderUpdateModal();
      }
      // installed: main quits and the helper relaunches the new exe.
    });
    installBtn.id = 'updateInstallBtn';
    foot.appendChild(installBtn);
  } else if (d.ok) {
    body.appendChild(el('p', null, st('upToDate') + ' v' + (d.current || state.version)));
  } else {
    body.appendChild(el('p', null, st('updChecking')));
  }
  modal.appendChild(body);
  if (d.phase !== 'downloading' && d.phase !== 'installing') {
    foot.appendChild(shellBtn('btn', st('close'), () => closeShellOverlay(updateOverlay)));
  }
  modal.appendChild(foot);
  updateOverlay.appendChild(modal);
}

function renderTopbar() {
  const sh = shellData();
  topbar.innerHTML = '';
  const brand = el('div'); brand.id = 'topBrand';
  const logo = document.createElement('img'); logo.src = 'logo.png'; logo.alt = 'Omni Gate';
  const nameWrap = el('span');
  nameWrap.append(el('span', 'brandName', 'Omni Gate'), document.createTextNode(' '),
    el('span', 'brandVer', 'v' + (state.version || '1.2.0')));
  brand.append(logo, nameWrap);
  topbar.appendChild(brand);

  for (const tab of SHELL_TABS) {
    if ((sh.hiddenTabs || []).includes(tab.id)) continue;
    const b = shellBtn('topTab' + (shellCurrentTab === tab.id ? ' active' : ''), null, () => goTab(tab.id));
    b.dataset.tab = tab.id;
    b.innerHTML = svgIcon(tab.icon, 16) + '<span>' + st(tab.id) + '</span>';
    topbar.appendChild(b);
  }
  const customizeBtn = shellBtn('topIconBtn', null, openCustomizeModal);
  customizeBtn.id = 'customizeTabsBtn';
  customizeBtn.dataset.tip = st('customize'); customizeBtn.setAttribute('aria-label', st('customize'));
  customizeBtn.innerHTML = ICON.sliders;
  topbar.appendChild(customizeBtn);

  topbar.appendChild(el('span', 'topSpacer'));
  const cmdBtn = shellBtn('topBtn', null, openPalette);
  cmdBtn.id = 'commandBtn';
  cmdBtn.innerHTML = ICON.command + '<span>' + st('command') + '</span><kbd>Ctrl K</kbd>';
  topbar.appendChild(cmdBtn);

  const themeTopBtn = shellBtn('topIconBtn', null, () => window.api.setTheme(state.theme === 'light' ? 'dark' : 'light'));
  themeTopBtn.id = 'themeTopBtn'; themeTopBtn.dataset.tip = st('theme'); themeTopBtn.setAttribute('aria-label', st('theme'));
  themeTopBtn.innerHTML = state.theme === 'light' ? ICON.sun : ICON.moon;
  topbar.appendChild(themeTopBtn);

  const dlBtn = shellBtn('topIconBtn', null, () => {
    const popup = document.getElementById('dlPopup');
    popup.hidden = !popup.hidden;
  });
  dlBtn.id = 'downloadsTopBtn'; dlBtn.dataset.tip = st('downloads'); dlBtn.setAttribute('aria-label', st('downloads'));
  dlBtn.innerHTML = ICON.download;
  topbar.appendChild(dlBtn);


  const updateBtn = shellBtn('topBtn update', null, () => openUpdateModal());
  updateBtn.id = 'updateBtn';
  updateBtn.innerHTML = ICON.reload + '<span></span>'
    + (updateAvailableVersion ? '<span class="updateDot" aria-hidden="true"></span>' : '');
  updateBtn.querySelector('span').textContent = updateAvailableVersion
    ? st('update') + ' v' + updateAvailableVersion : st('update');
  topbar.appendChild(updateBtn);

  const gearBtn = shellBtn('topIconBtn', null, () => openSettingsModal('general'));
  gearBtn.id = 'settingsTopBtn'; gearBtn.dataset.tip = st('settings') + ' (Ctrl+,)'; gearBtn.setAttribute('aria-label', st('settings'));
  gearBtn.innerHTML = ICON.gearSmall;
  topbar.appendChild(gearBtn);

}

function renderRailExtras() {
  brainRailBtn.innerHTML = ICON.brain + '<span>Brain</span>';
  brainRailBtn.dataset.tip = st('brain'); brainRailBtn.setAttribute('aria-label', st('brain'));
}

/* ---------- Proxy pools ---------- */
let poolSearchQuery = '';
function poolOfAccount(accountId) {
  return (state.proxyPools || []).find((p) => (p.accountIds || []).includes(accountId)) || null;
}
function presetById(id) {
  return (state.proxy.presets || []).find((p) => p.id === id) || null;
}
function fastestPresetId(presetIds) {
  let best = null;
  for (const id of presetIds || []) {
    const preset = presetById(id);
    if (preset && preset.lastTestOk && Number.isFinite(preset.lastLatencyMs)) {
      if (!best || preset.lastLatencyMs < presetById(best).lastLatencyMs) best = id;
    }
  }
  return best;
}
function latencyPill(preset) {
  if (!preset || !preset.lastTestedAt) return el('span', 'latencyPill', st('noTestYet'));
  if (!preset.lastTestOk) return el('span', 'latencyPill fail', st('testFailed'));
  return el('span', 'latencyPill ok', preset.lastLatencyMs + ' ms');
}
function nodeMetaText(preset) {
  if (!preset) return '';
  const bits = [preset.type];
  if (preset.lastExitIp) bits.push(preset.lastExitIp);
  return bits.join(' · ');
}
async function testPoolNodes(pool, btn) {
  if (btn) { btn.disabled = true; btn.textContent = st('testingNodes'); }
  const res = window.api.poolTestNodes ? await window.api.poolTestNodes(pool.id) : null;
  if (btn) { btn.disabled = false; btn.textContent = st('testAllNodes'); }
  if (res && res.ok) {
    const okCount = res.results.filter((r) => r.ok).length;
    toast(okCount ? 'success' : 'error',
      pool.name + ': ' + okCount + '/' + res.results.length + ' node OK'
      + (res.switched ? ' · ' + st('fastest') + ' → ' + ((presetById(res.nodePresetId) || {}).name || '') : ''));
  } else {
    toast('error', st('failed', { error: (res && res.error) || '?' }));
  }
  return res;
}
function renderPools() {
  poolPanel.innerHTML = '';
  const searchRow = el('div'); searchRow.style.display = 'flex'; searchRow.style.gap = '8px';
  const search = document.createElement('input');
  search.type = 'text'; search.placeholder = st('searchPools'); search.value = poolSearchQuery;
  search.style.cssText = 'flex:1;height:36px;padding:0 12px;border:1px solid transparent;border-radius:10px;background:var(--input-bg);color:var(--text);outline:none;min-width:0';
  search.addEventListener('input', () => { poolSearchQuery = search.value; renderPools(); const s = poolPanel.querySelector('input'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } });
  const add = shellBtn('actionBtn primary', null, () => openPoolEditor(null));
  add.innerHTML = ICON.plus;
  add.style.width = '36px'; add.dataset.tip = st('newPool'); add.setAttribute('aria-label', st('newPool'));
  searchRow.append(search, add);
  poolPanel.appendChild(searchRow);

  const globalCard = el('div', 'poolCard poolGlobal');
  globalCard.append(el('h3', null, st('poolsTitle')), el('p', null, st('poolsSub')));
  const manage = shellBtn('btn primary', st('managePools'), () => openProxyModal());
  globalCard.appendChild(manage);
  poolPanel.appendChild(globalCard);

  const pools = (state.proxyPools || []).filter((p) =>
    !poolSearchQuery || (p.name || '').toLowerCase().includes(poolSearchQuery.toLowerCase()));
  if (!pools.length && !poolSearchQuery) {
    poolPanel.appendChild(emptyState(
      '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.6 3.8 5.7 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/>',
      st('poolEmptyTitle'), st('poolEmptyBody'),
      '+ ' + st('newPool'), () => openPoolEditor(null)));
  } else if (!pools.length) {
    poolPanel.appendChild(el('p', 'poolMeta', st('paletteEmpty')));
  }
  for (const pool of pools) {
    const nodeIds = pool.nodePresetIds && pool.nodePresetIds.length
      ? pool.nodePresetIds : (pool.nodePresetId ? [pool.nodePresetId] : []);
    const preset = presetById(pool.nodePresetId);
    const fastestId = fastestPresetId(nodeIds);
    const card = el('div', 'poolCard');
    card.dataset.poolId = pool.id;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    const head = el('div', 'poolName');
    head.append(el('span', null, pool.name),
      el('span', 'statusPill' + (preset ? ' on' : ''), nodeIds.length + ' ' + st('nodes')));
    card.appendChild(head);
    card.appendChild(el('div', 'poolMeta',
      'TZ: ' + (pool.tz || 'Asia/Jakarta') + ' · ' + (pool.accountIds || []).length + ' ' + st('linked')
      + (preset ? ' · ' + st('activeNode') + ': ' + preset.name : ' · ' + st('poolNone'))
      + (pool.autoFastest ? ' · ' + st('autoFastest') : '')));
    for (const pid of nodeIds) {
      const node = presetById(pid);
      if (!node) continue;
      const row = el('div', 'poolNodeRow');
      const grow = el('span', 'grow');
      grow.append(el('div', 'nodeName', node.name), el('div', 'nodeMeta', nodeMetaText(node)));
      row.appendChild(grow);
      if (pid === fastestId) row.appendChild(el('span', 'fastestTag', st('fastest')));
      if (pid === pool.nodePresetId) row.appendChild(el('span', 'statusPill on', st('activeNode')));
      row.appendChild(latencyPill(node));
      card.appendChild(row);
    }
    const chipRow = el('div');
    for (const id of pool.accountIds || []) {
      const acc = state.accounts.find((a) => a.id === id);
      if (acc) chipRow.appendChild(el('span', 'poolChip', acc.name));
    }
    if (chipRow.children.length) card.appendChild(chipRow);
    if (nodeIds.length) {
      const testBtn = shellBtn('btn', st('testAllNodes'), (e) => {
        e.stopPropagation();
        testPoolNodes(pool, testBtn);
      });
      testBtn.style.marginTop = '10px';
      testBtn.style.width = '100%';
      testBtn.dataset.testPool = pool.id;
      card.appendChild(testBtn);
    }
    card.addEventListener('click', () => openPoolEditor(pool));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPoolEditor(pool); }
    });
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      openContextMenu(e.clientX, e.clientY, [
        { label: st('ctxEditPool'), icon: CTX_ICON.pencil, run: () => openPoolEditor(pool) },
        { label: st('ctxTestNodes'), icon: CTX_ICON.bolt, run: () => testPoolNodes(pool, null) },
        { sep: true },
        { label: st('ctxDeletePool'), icon: CTX_ICON.trash, danger: true, run: async () => {
          if (window.api.poolDelete) await window.api.poolDelete(pool.id);
          toast('info', st('toastDeleted'));
        } },
      ]);
    });
    poolPanel.appendChild(card);
  }
  const newBtn = shellBtn('actionBtn primary', '+ ' + st('newPool'), () => openPoolEditor(null));
  newBtn.id = 'newPoolBtn';
  poolPanel.appendChild(newBtn);
}


/* ---------- Generic shell modal ---------- */
function makeOverlay(id) {
  const overlay = el('div', 'overlay'); overlay.id = id;
  document.body.appendChild(overlay);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeShellOverlay(overlay); });
  return overlay;
}
function openShellOverlay(overlay) { window.api.modalOpen(true); overlay.classList.add('show'); }
function closeShellOverlay(overlay) { overlay.classList.remove('show'); window.api.modalOpen(false); }
function shellField(labelText, input) {
  const wrap = el('div', 'shellField');
  wrap.append(el('label', null, labelText), input);
  return wrap;
}
function shellInput(type, value, placeholder) {
  const input = document.createElement('input');
  input.type = type || 'text';
  if (value != null) input.value = value;
  if (placeholder) input.placeholder = placeholder;
  input.autocomplete = 'off'; input.spellcheck = false;
  return input;
}
function shellSelect(options, value) {
  const select = document.createElement('select');
  for (const [val, label] of options) {
    const opt = document.createElement('option');
    opt.value = val; opt.textContent = label;
    if (val === value) opt.selected = true;
    select.appendChild(opt);
  }
  return select;
}
function switchRow(labelText, checked, onChange) {
  const row = el('div', 'settingRow');
  row.appendChild(el('span', 'settingLabel', labelText));
  const sw = el('label', 'switch');
  const input = document.createElement('input'); input.type = 'checkbox'; input.checked = !!checked;
  input.addEventListener('change', () => onChange(input.checked));
  sw.append(input, el('span', 'track'));
  row.appendChild(sw);
  return row;
}

/* ---------- Customize tabs ---------- */
const customizeOverlay = makeOverlay('customizeOverlay');
function openCustomizeModal() {
  const sh = shellData();
  customizeOverlay.innerHTML = '';
  const modal = el('div', 'modal');
  modal.append(el('h2', null, st('customize')), el('p', null, st('customizeHint')));
  const hidden = new Set(sh.hiddenTabs || []);
  for (const tab of SHELL_TABS) {
    modal.appendChild(switchRow(st(tab.id), !hidden.has(tab.id), async (visible) => {
      const next = new Set(shellData().hiddenTabs || []);
      if (visible) next.delete(tab.id); else next.add(tab.id);
      if (window.api.saveShell) await window.api.saveShell({ hiddenTabs: [...next] });
    }));
  }
  const row = el('div', 'row');
  row.appendChild(shellBtn('btn primary', st('close'), () => closeShellOverlay(customizeOverlay)));
  modal.appendChild(row);
  customizeOverlay.appendChild(modal);
  openShellOverlay(customizeOverlay);
}

/* ---------- Pool editor ---------- */
const poolOverlay = makeOverlay('poolOverlay');
function openPoolEditor(pool) {
  poolOverlay.innerHTML = '';
  const modal = el('div', 'modal'); modal.style.width = '520px';
  modal.append(el('h2', null, pool ? pool.name : st('newPool')), el('p', null, st('poolsSub')));
  const nameInput = shellInput('text', pool ? pool.name : '', st('poolName'));
  nameInput.id = 'poolNameInput';
  modal.appendChild(shellField(st('poolName'), nameInput));
  const tzSelect = shellSelect(
    ['Asia/Jakarta', 'Asia/Tokyo', 'America/Los_Angeles', 'America/New_York', 'Europe/London', 'Europe/Berlin', 'Australia/Sydney', 'UTC']
      .map((z) => [z, z]), pool ? pool.tz : 'Asia/Jakarta');
  modal.appendChild(shellField(st('poolTz'), tzSelect));

  modal.appendChild(el('label', null, st('nodesInPool')));
  const nodeWrap = el('div'); nodeWrap.id = 'poolNodeList'; nodeWrap.style.margin = '8px 0 4px';
  const nodeChecks = [];
  let activeNodeId = pool ? pool.nodePresetId : null;
  const memberIds = new Set(pool
    ? (pool.nodePresetIds && pool.nodePresetIds.length ? pool.nodePresetIds
      : (pool.nodePresetId ? [pool.nodePresetId] : []))
    : []);
  const fastestId = fastestPresetId([...memberIds]);
  const presets = state.proxy.presets || [];
  if (!presets.length) nodeWrap.appendChild(el('p', 'poolMeta', st('poolNone')));
  for (const preset of presets) {
    const row = el('div', 'poolNodeRow');
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.checked = memberIds.has(preset.id);
    cb.dataset.presetId = preset.id;
    cb.setAttribute('aria-label', preset.name);
    const radio = document.createElement('input');
    radio.type = 'radio'; radio.name = 'poolActiveNode';
    radio.checked = activeNodeId === preset.id;
    radio.dataset.presetId = preset.id;
    radio.title = st('activeNode');
    radio.addEventListener('change', () => {
      activeNodeId = preset.id;
      cb.checked = true;
    });
    cb.addEventListener('change', () => {
      if (!cb.checked && activeNodeId === preset.id) {
        activeNodeId = null;
        radio.checked = false;
      }
      if (cb.checked && !activeNodeId) { activeNodeId = preset.id; radio.checked = true; }
    });
    nodeChecks.push(cb);
    const grow = el('span', 'grow');
    grow.append(el('div', 'nodeName', preset.name), el('div', 'nodeMeta', nodeMetaText(preset)));
    row.append(cb, radio, grow);
    if (preset.id === fastestId) row.appendChild(el('span', 'fastestTag', st('fastest')));
    row.appendChild(latencyPill(preset));
    nodeWrap.appendChild(row);
  }
  modal.appendChild(nodeWrap);
  let autoFastest = !!(pool && pool.autoFastest);
  const autoRow = switchRow(st('autoFastest'), autoFastest, (v) => { autoFastest = v; });
  autoRow.id = 'poolAutoFastestRow';
  modal.append(autoRow, el('p', 'hint', st('autoFastestHint')));
  const nodeRow = el('div', 'rowSpread'); nodeRow.style.margin = '10px 0 12px';
  const testResult = el('span', 'shellResult');
  const testAllBtn = shellBtn('btn', st('testAllNodes'), async () => {
    if (!pool) { testResult.textContent = st('poolEmptyTitle'); return; }
    testResult.textContent = st('testingNodes');
    const res = await testPoolNodes(pool, testAllBtn);
    if (res && res.ok) {
      testResult.textContent = res.results.map((r) => {
        const node = presetById(r.presetId);
        return (node ? node.name : r.presetId) + ': '
          + (r.ok ? r.latencyMs + ' ms · ' + r.ip : st('testFailed') + ' (' + r.error + ')');
      }).join('\n');
      setTimeout(() => {
        const fresh = (state.proxyPools || []).find((p) => p.id === pool.id);
        if (fresh && poolOverlay.classList.contains('show')) openPoolEditor(fresh);
      }, 600);
    } else {
      testResult.textContent = st('failed', { error: (res && res.error) || '?' });
    }
  });
  testAllBtn.id = 'poolTestAllBtn';
  nodeRow.append(
    shellBtn('btn', st('addNode'), () => { closeShellOverlay(poolOverlay); openProxyModal(); }),
    testAllBtn);
  modal.append(nodeRow, testResult);
  modal.appendChild(el('label', null, st('poolAccounts')));
  const checks = [];
  for (const account of state.accounts) {
    const row = el('label', 'checkRow');
    const cb = document.createElement('input'); cb.type = 'checkbox';
    cb.checked = !!(pool && (pool.accountIds || []).includes(account.id));
    cb.dataset.accountId = account.id;
    checks.push(cb);
    row.append(cb, el('span', null, account.name));
    modal.appendChild(row);
  }
  const foot = el('div', 'rowSpread');
  if (pool) {
    foot.appendChild(shellBtn('btn danger', st('deletePool'), async () => {
      if (window.api.poolDelete) await window.api.poolDelete(pool.id);
      closeShellOverlay(poolOverlay);
      toast('info', st('toastDeleted'));
    }));
  } else foot.appendChild(el('span'));
  const right = el('span', 'rowEnd');
  right.append(shellBtn('btn', st('cancel'), () => closeShellOverlay(poolOverlay)),
    shellBtn('btn primary', st('save'), async () => {
      const nodePresetIds = nodeChecks.filter((c) => c.checked).map((c) => c.dataset.presetId);
      if (window.api.poolSave) {
        const res = await window.api.poolSave({
          id: pool ? pool.id : undefined,
          name: nameInput.value.trim() || st('newPool'),
          tz: tzSelect.value,
          nodePresetId: activeNodeId && nodePresetIds.includes(activeNodeId)
            ? activeNodeId : (nodePresetIds[0] || null),
          nodePresetIds,
          autoFastest,
          accountIds: checks.filter((c) => c.checked).map((c) => c.dataset.accountId),
        });
        if (res && res.ok === false) {
          toast('error', st('failed', { error: res.error || '?' }));
          return;
        }
      }
      closeShellOverlay(poolOverlay);
      toast('success', st('toastPoolSaved'));
    }));
  foot.appendChild(right);
  modal.appendChild(foot);
  poolOverlay.appendChild(modal);
  openShellOverlay(poolOverlay);
}


/* ---------- Split workspace ---------- */
function renderSplit() {
  const sh = shellData();
  const split = sh.split || {};
  const ratio = split.ratio || 0.5;
  splitHeader.innerHTML = '';
  const titleWrap = el('span', 'splitTitleWrap');
  titleWrap.append(el('b', null, st('splitTitle')), el('span', null, st('splitSub')));
  splitHeader.appendChild(titleWrap);
  const options = [['', st('pickAccount')]].concat(state.accounts.map((a) => [a.id, a.name]));
  const leftSelect = shellSelect(options, split.leftId || '');
  leftSelect.id = 'splitLeftSelect';
  const rightSelect = shellSelect(options, split.rightId || '');
  rightSelect.id = 'splitRightSelect';
  const apply = async (nextRatio) => {
    if (window.api.setSplit) {
      await window.api.setSplit({
        leftId: leftSelect.value || null,
        rightId: rightSelect.value || null,
        ratio: Number.isFinite(nextRatio) ? nextRatio : ratio,
      });
    }
  };
  leftSelect.addEventListener('change', () => apply());
  rightSelect.addEventListener('change', () => apply());
  const miniBtn = (icon, tip, accountId, action) => {
    const b = shellBtn('splitMiniBtn', null, async () => {
      if (!accountId) return;
      if (window.api.navAccount) await window.api.navAccount(accountId, action);
    });
    b.innerHTML = svgIcon(icon, 16);
    b.dataset.tip = tip;
    b.setAttribute('aria-label', tip);
    b.disabled = !accountId;
    return b;
  };
  const sideGroup = (label, select, accountId) => {
    const group = el('span', 'splitSide');
    group.append(el('span', 'statusPill', label), select,
      miniBtn('<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 3v5h-5"/>',
        st('reloadPane'), accountId, 'reload'),
      miniBtn('<path d="m4 11 8-7 8 7"/><path d="M6 9.5V20a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9.5"/><path d="M10 21v-6h4v6"/>',
        st('homePane'), accountId, 'home'));
    return group;
  };
  const presets = el('span', 'splitPresets');
  presets.id = 'splitPresets';
  presets.setAttribute('aria-label', st('splitPreset'));
  for (const [label, value] of [['50/50', 0.5], ['60/40', 0.6], ['40/60', 0.4]]) {
    const b = shellBtn(Math.abs(ratio - value) < 0.01 ? 'active' : '', label, () => apply(value));
    b.dataset.ratio = String(value);
    presets.appendChild(b);
  }
  const ratioInput = document.createElement('input');
  ratioInput.type = 'range'; ratioInput.min = '25'; ratioInput.max = '75';
  ratioInput.value = String(Math.round(ratio * 100));
  ratioInput.id = 'splitRatio';
  ratioInput.style.width = '86px';
  ratioInput.dataset.tip = st('splitPreset') + ' ' + Math.round(ratio * 100) + '/' + Math.round((1 - ratio) * 100);
  ratioInput.addEventListener('change', () => apply(Number(ratioInput.value) / 100));
  splitHeader.append(
    sideGroup(st('left'), leftSelect, split.leftId),
    shellBtn('btn', st('swap'), async () => {
      if (window.api.setSplit) {
        await window.api.setSplit({ leftId: split.rightId || null, rightId: split.leftId || null, ratio });
      }
    }),
    sideGroup(st('right'), rightSelect, split.rightId),
    presets, ratioInput,
    shellBtn('btn', st('exitSplit'), () => goTab('accounts')));
  splitPanes.innerHTML = '';
  for (const [label, id] of [[st('left'), split.leftId], [st('right'), split.rightId]]) {
    const pane = el('div', 'splitPane');
    const account = state.accounts.find((a) => a.id === id);
    const runtime = account && account.runtime ? account.runtime : { status: 'idle', title: '' };
    pane.append(el('span', 'statusPill', label),
      el('b', null, account ? account.name : st('pickAccount')),
      el('span', 'paneStatus', account
        ? t('status.' + (runtime.status || 'idle')) + (runtime.title ? ' · ' + runtime.title : ' · muse.ai')
        : st('splitEmpty')));
    if (!account) {
      pane.appendChild(shellBtn('btn primary', st('pickAccount'), () => {
        (label === st('left') ? leftSelect : rightSelect).focus();
      }));
    }
    splitPanes.appendChild(pane);
  }
  const panes = splitPanes.children;
  if (panes.length === 2) {
    panes[0].style.flex = String(ratio);
    panes[1].style.flex = String(1 - ratio);
  }
}


/* ---------- Creative studio ---------- */
let creativeProjectId = null;
function creativeProjects() { return shellData().creativeProjects || []; }
async function saveCreativeProject(project) {
  if (window.api.creativeSave) await window.api.creativeSave(project);
}
const creativeUi = { zoom: 1, panX: 0, panY: 0, snap: true, selectedId: null, fitPending: true, fittedProjectId: null };
// In-flight prompt runs by node id: { runId, stage }. Progress events
// update the node's status line in place (no canvas re-render, so the
// prompt textarea keeps focus while a run is waiting).
const creativeRuns = new Map();
// Last finished run status per node, so it survives the canvas
// re-render that saving the output triggers.
const creativeNodeStatus = new Map();
function creativeRunStageText(stage) {
  return st({
    opening: 'runOpening', sending: 'runSending', waiting: 'runWaiting',
    done: 'runDone',
  }[stage] || 'runWaiting');
}
function creativeRunErrorText(res) {
  const code = res && res.code;
  if (code === 'busy') return st('runErrBusy');
  if (code === 'signed-out') return st('runErrSignedOut');
  if (code === 'composer-not-found') return st('runErrComposer');
  if (code === 'timeout') return st('runErrTimeout');
  if (code === 'cancelled') return st('runErrCancelled');
  if (code === 'empty-prompt') return st('runErrEmpty');
  if (code === 'account-not-found') return st('runErrNoAccount');
  return st('runErrGeneric', { error: (res && res.error) || '?' });
}
if (window.api.onCreativeMuseProgress) {
  window.api.onCreativeMuseProgress((data) => {
    if (!data) return;
    for (const [nodeId, run] of creativeRuns) {
      if (run.runId !== data.runId) continue;
      run.stage = data.stage;
      const box = document.querySelector(
        '.creativeNode[data-node-id="' + nodeId + '"] .nodeStatus');
      if (box) box.textContent = creativeRunStageText(data.stage);
    }
  });
}
const creativeHistory = new Map(); // projectId -> {undo:[], redo:[]}
function creativeHist(projectId) {
  if (!creativeHistory.has(projectId)) creativeHistory.set(projectId, { undo: [], redo: [] });
  return creativeHistory.get(projectId);
}
function creativeSnapshot(project) {
  return JSON.stringify({
    nodes: project.nodes || [], edges: project.edges || [],
    topic: project.topic || '', goal: project.goal || '',
    orchestrator: project.orchestrator || null,
    planSource: project.planSource || '',
    finalOutput: project.finalOutput || '',
  });
}
function creativeRestoreSnapshot(project, snap) {
  const data = JSON.parse(snap);
  if (Array.isArray(data)) { project.nodes = data; return; }
  project.nodes = data.nodes || [];
  project.edges = data.edges || [];
  project.topic = data.topic || '';
  project.goal = data.goal || '';
  project.orchestrator = data.orchestrator || { source: 'muse', accountId: null };
  project.planSource = data.planSource || '';
  project.finalOutput = data.finalOutput || '';
}
async function creativeCommit(project, mutate) {
  const hist = creativeHist(project.id);
  hist.undo.push(creativeSnapshot(project));
  if (hist.undo.length > 60) hist.undo.shift();
  hist.redo = [];
  mutate();
  project.updatedAt = new Date().toISOString();
  await saveCreativeProject(project);
}
async function creativeUndo(project) {
  const hist = creativeHist(project.id);
  if (!hist.undo.length) return;
  hist.redo.push(creativeSnapshot(project));
  creativeRestoreSnapshot(project, hist.undo.pop());
  project.updatedAt = new Date().toISOString();
  await saveCreativeProject(project);
}
async function creativeRedo(project) {
  const hist = creativeHist(project.id);
  if (!hist.redo.length) return;
  hist.undo.push(creativeSnapshot(project));
  creativeRestoreSnapshot(project, hist.redo.pop());
  project.updatedAt = new Date().toISOString();
  await saveCreativeProject(project);
}
// Built-in example: research one topic from three angles, each prompt
// block pre-wired to a registered Muse account (round-robin). With no
// account registered the blocks still default to the Muse source and
// Run reports that honestly instead of silently switching to Brain.
function creativeExampleProject(existingId) {
  const accounts = state.accounts || [];
  const accountFor = (i) => (accounts.length ? accounts[i % accounts.length].id : null);
  const agent = (id, role, text, criteria, x, y, i) => ({
    id, kind: 'prompt', text, x, y, output: '',
    source: accounts.length ? 'muse' : 'brain', accountId: accountFor(i),
    agentKind: 'agent', role, criteria, runState: '', runError: '',
  });
  return {
    id: existingId || 'cp-' + Date.now(),
    name: st('exampleTitle'),
    template: true,
    topic: '',
    goal: st('exampleGoal'),
    orchestrator: {
      source: accounts.length ? 'muse' : 'brain', accountId: accountFor(0),
    },
    planSource: 'structured',
    finalOutput: '',
    updatedAt: new Date().toISOString(),
    edges: [
      { id: 'ex-e1', from: 'ex-research', to: 'ex-write' },
      { id: 'ex-e2', from: 'ex-critic', to: 'ex-write' },
      { id: 'ex-e3', from: 'ex-research', to: 'ex-synthesis' },
      { id: 'ex-e4', from: 'ex-critic', to: 'ex-synthesis' },
      { id: 'ex-e5', from: 'ex-write', to: 'ex-synthesis' },
    ],
    nodes: [
      agent('ex-research', st('roleResearcher'), st('exampleTaskResearch'),
        st('exampleCriteriaResearch'), 24, 24, 0),
      agent('ex-critic', st('roleCritic'), st('exampleTaskCritic'),
        st('exampleCriteriaCritic'), 24, 564, 1),
      agent('ex-write', st('roleWriter'), st('exampleTaskWrite'),
        st('exampleCriteriaWrite'), 336, 294, 2),
      {
        id: 'ex-synthesis', kind: 'prompt', text: st('synthesisTask'),
        x: 648, y: 294, output: '',
        source: accounts.length ? 'muse' : 'brain', accountId: accountFor(0),
        agentKind: 'synthesis', role: st('synthesisLabel'),
        criteria: st('synthesisCriteria'), runState: '', runError: '',
      },
    ],
  };
}
function isOldCreativeTemplate(project) {
  // The pre-example template: named exactly "Workflow template" /
  // "Template alur" with three empty blocks. Anything the user has
  // edited or renamed is their project and stays untouched.
  const names = [SHELL_STRINGS.id.template, SHELL_STRINGS.en.template];
  const nodes = project.nodes || [];
  return names.includes(project.name) && nodes.length === 3
    && nodes.every((n) => !(n.text || '').trim() && !(n.output || '').trim());
}

/* ---------- Creative workflow engine ---------- */
function creativeEdges(project) {
  project.edges = Array.isArray(project.edges) ? project.edges : [];
  return project.edges;
}
function creativeNodeValue(node) {
  if (!node) return '';
  return (node.kind === 'prompt' ? (node.output || '') : (node.text || '')).trim();
}
function creativeUpstream(project, node) {
  const byId = new Map((project.nodes || []).map((n) => [n.id, n]));
  return creativeEdges(project)
    .filter((e) => e.to === node.id)
    .map((e) => byId.get(e.from))
    .filter(Boolean);
}
// Final prompt text for a block: topic placeholder filled once from the
// project topic, upstream results injected at {{hasil}}/{{prev}} or
// prepended as labelled context. The block's own text is never mutated.
function buildCreativePrompt(project, node) {
  let text = node.text || '';
  const topic = (project.topic || '').trim();
  if (topic) text = text.split('[TOPIC]').join(topic).split('[TOPIK]').join(topic);
  const goal = (project.goal || '').trim();
  if (goal) text = text.split('[GOAL]').join(goal).split('[TUJUAN]').join(goal);
  const upstream = creativeUpstream(project, node);
  // Synthesis reads every agent result, not only its wired inputs, so
  // the final document never misses an agent that finished.
  const contextNodes = node.agentKind === 'synthesis'
    ? [...new Map([...upstream,
      ...(project.nodes || []).filter((n) => n.agentKind === 'agent')]
      .map((n) => [n.id, n])).values()]
    : upstream;
  const parts = contextNodes
    .map((n) => ({ node: n, value: creativeNodeValue(n) }))
    .filter((x) => x.value);
  const missing = upstream.some((n) => n.kind === 'prompt' && !creativeNodeValue(n));
  const joined = parts.map((x) => {
    const label = x.node.role || x.node.kind;
    return '[' + label + ']\n' + x.value;
  }).join('\n\n');
  let prompt;
  if (/\{\{\s*(hasil|prev)\s*\}\}/i.test(text)) {
    prompt = text.replace(/\{\{\s*(hasil|prev)\s*\}\}/gi, joined);
  } else if (node.agentKind) {
    const id = state.locale !== 'en';
    const lines = [];
    if (node.agentKind === 'synthesis') {
      lines.push(id
        ? 'Kamu adalah orkestrator yang menggabungkan hasil tim agent menjadi output final.'
        : 'You are the orchestrator merging the agent team results into the final output.');
    } else {
      lines.push(id
        ? 'Kamu adalah agent berperan ' + (node.role || 'Agent') + ' dalam tim multi-agent.'
        : 'You are an agent with the role ' + (node.role || 'Agent') + ' in a multi-agent team.');
    }
    if (goal) lines.push((id ? 'Satu tujuan tim: ' : 'The team one goal: ') + goal);
    lines.push((id ? 'Task kamu: ' : 'Your task: ') + text);
    if ((node.criteria || '').trim()) {
      lines.push((id ? 'Kriteria hasil: ' : 'Result criteria: ') + node.criteria.trim());
    }
    if (joined) {
      lines.push((id ? 'Hasil agent pendahulu:' : 'Results from predecessor agents:')
        + '\n' + joined);
    }
    lines.push(id
      ? 'Tulis hanya hasil task kamu, tanpa basa-basi pembuka.'
      : 'Write only the result of your task, with no preamble.');
    prompt = lines.join('\n\n');
  } else if (joined) {
    prompt = st('contextLabel') + ':\n' + joined + '\n\n' + text;
  } else {
    prompt = text;
  }
  return { prompt: prompt.trim(), upstreamCount: upstream.length, missing };
}
// Topological order of prompt blocks (edges among prompts). Returns
// null on a cycle.
function creativeTopoOrder(project) {
  const prompts = (project.nodes || []).filter((n) => n.kind === 'prompt');
  const ids = new Set(prompts.map((n) => n.id));
  const indeg = new Map(prompts.map((n) => [n.id, 0]));
  const next = new Map(prompts.map((n) => [n.id, []]));
  for (const e of creativeEdges(project)) {
    if (!ids.has(e.from) || !ids.has(e.to)) continue;
    next.get(e.from).push(e.to);
    indeg.set(e.to, indeg.get(e.to) + 1);
  }
  const byId = new Map(prompts.map((n) => [n.id, n]));
  const queue = prompts.filter((n) => indeg.get(n.id) === 0).map((n) => n.id);
  const order = [];
  while (queue.length) {
    const id = queue.shift();
    order.push(byId.get(id));
    for (const to of next.get(id)) {
      indeg.set(to, indeg.get(to) - 1);
      if (indeg.get(to) === 0) queue.push(to);
    }
  }
  return order.length === prompts.length ? order : null;
}
function creativeWouldCycle(project, from, to) {
  const next = new Map();
  for (const e of creativeEdges(project)) {
    if (!next.has(e.from)) next.set(e.from, []);
    next.get(e.from).push(e.to);
  }
  const seen = new Set();
  const stack = [to];
  while (stack.length) {
    const id = stack.pop();
    if (id === from) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const n of next.get(id) || []) stack.push(n);
  }
  return false;
}

// The studio has exactly ONE output: the final one. Agent results
// stay internal context for the next agent / synthesis and are
// never shown on cards. Without a synthesis block, the last
// prompt block in chain order that produced output is the final.
function creativeFinalText(project) {
  const stored = (project.finalOutput || '').trim();
  if (stored) return stored;
  const synthesis = (project.nodes || [])
    .find((n) => n.agentKind === 'synthesis');
  if (synthesis && (synthesis.output || '').trim()) {
    return synthesis.output.trim();
  }
  const order = creativeTopoOrder(project)
    || (project.nodes || []).filter((n) => n.kind === 'prompt');
  for (let i = order.length - 1; i >= 0; i--) {
    if ((order[i].output || '').trim()) return order[i].output.trim();
  }
  return '';
}
// If the final output carries an image (markdown image, bare image
// URL, or data URI), surface the first one as a real picture in
// the final panel instead of raw text. Returns { url, alt, rest }.
function creativeFinalImage(text) {
  const md = /!\[([^\]]*)\]\((https?:\/\/[^\s)]+|data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+)\)/.exec(text);
  if (md) {
    return { url: md[2], alt: md[1] || '',
      rest: (text.slice(0, md.index) + text.slice(md.index + md[0].length)).trim() };
  }
  const bare = /(https?:\/\/[^\s<>"']+\.(?:png|jpe?g|webp|gif|avif)(?:\?[^\s<>"']*)?)/i.exec(text)
    || /(data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+)/.exec(text);
  if (bare) {
    return { url: bare[1], alt: '',
      rest: (text.slice(0, bare.index) + text.slice(bare.index + bare[0].length)).trim() };
  }
  return null;
}
function creativeMarkdown(project) {
  const lines = ['# ' + (project.name || st('untitled')), ''];
  const accountName = (id) => {
    const a = (state.accounts || []).find((x) => x.id === id);
    return a ? a.name : '';
  };
  const whoOf = (source, accountId) => (source === 'muse'
    ? accountName(accountId) || st('sourceMuse') : st('sourceBrain'));
  if ((project.goal || '').trim()) {
    lines.push('## ' + st('mdGoal'), '', project.goal.trim(), '');
    const orch = project.orchestrator || {};
    lines.push('**' + st('mdOrchestrator') + ':** '
      + whoOf(orch.source, orch.accountId), '');
  }
  if ((project.topic || '').trim()) {
    lines.push('**' + st('mdTopic') + ':** ' + project.topic.trim(), '');
  }
  // One output only: the final result is the document's main
  // result. Agents are listed by role/task/criteria for the
  // record; their individual results are internal context and
  // are not exported as separate outputs.
  const finalText = creativeFinalText(project);
  if (finalText) {
    lines.push('## ' + st('mdFinal'), '', finalText, '');
  }
  const order = creativeTopoOrder(project)
    || (project.nodes || []).filter((n) => n.kind === 'prompt');
  order.forEach((node, i) => {
    if (node.agentKind) {
      lines.push('## ' + st(node.agentKind === 'synthesis'
        ? 'synthesisLabel' : 'mdAgent') + ': ' + (node.role || ''), '');
    } else {
      lines.push('## ' + (i + 1) + '. ' + st('mdBlock') + ' ' + (i + 1), '');
    }
    lines.push('**' + st('mdAccount') + ':** '
      + whoOf(node.source, node.accountId), '');
    lines.push('### ' + st(node.agentKind ? 'mdTask' : 'mdPrompt'), '',
      (node.text || '').trim(), '');
    if ((node.criteria || '').trim()) {
      lines.push('### ' + st('mdCriteria'), '', node.criteria.trim(), '');
    }
  });
  for (const node of project.nodes || []) {
    if (node.kind !== 'text') continue;
    const text = (node.text || '').trim();
    if (!text) continue;
    lines.push('## ' + st('mdConclusion'), '', text, '');
  }
  return lines.join('\n');
}
const creativeRunAllState = {
  projectId: null, cancelled: false, running: false,
  done: 0, total: 0, label: '', message: '',
};
// Live per-node run state. Saving a result re-renders the canvas from
// broadcast state, so waiting/running (not persisted) lives here and
// the node pill reads this map first.
const creativeAgentLive = new Map(); // nodeId -> { state, error }
function creativeNodeRunState(node) {
  const live = creativeAgentLive.get(node.id);
  return (live && live.state) || node.runState || '';
}
function creativeStateText(state) {
  return st({
    waiting: 'stateWaiting', running: 'stateRunning', done: 'stateDone',
    failed: 'stateFailed', cancelled: 'stateCancelled',
  }[state] || 'stateWaiting');
}
function creativeNodeEls(nodeId) {
  const box = document.querySelector(
    '.creativeNode[data-node-id="' + nodeId + '"]');
  if (!box) return {};
  return {
    box,
    area: box.querySelector('textarea'),
    status: box.querySelector('.nodeStatus'),
    pill: box.querySelector('.agentStatusPill'),
    sourceSel: box.querySelector('.nodeSourceSel'),
    accountSel: box.querySelector('.nodeAccountSel'),
    roleInput: box.querySelector('.agentRoleInput'),
    criteriaInput: box.querySelector('.agentCriteriaInput'),
  };
}
function creativeSetStatus(node, text) {
  creativeNodeStatus.set(node.id, text);
  const { status } = creativeNodeEls(node.id);
  if (status) status.textContent = text;
}
function creativeSetAgentState(node, state, error) {
  creativeAgentLive.set(node.id, { state, error: error || '' });
  if (['done', 'failed', 'cancelled', 'waiting'].includes(state)) {
    node.runState = state;
    node.runError = error || '';
  }
  const { pill, box } = creativeNodeEls(node.id);
  if (pill) {
    pill.textContent = creativeStateText(state);
    pill.dataset.state = state;
    pill.hidden = false;
  }
  if (box) box.dataset.runState = state;
  if (error) creativeSetStatus(node, error);
  creativeUpdateProgress();
}
function creativeUpdateProgress() {
  const prog = document.getElementById('creativeRunProgress');
  if (prog && !creativeRunAllState.running && creativeRunAllState.message) {
    prog.textContent = creativeRunAllState.message;
  } else if (prog && creativeRunAllState.total) {
    prog.textContent = st('agentsProgress', {
      done: creativeRunAllState.done, total: creativeRunAllState.total,
    }) + (creativeRunAllState.label ? ' · ' + creativeRunAllState.label : '');
  }
  const fill = document.getElementById('creativeProgressBarFill');
  if (fill) {
    const pct = creativeRunAllState.total
      ? Math.round((creativeRunAllState.done / creativeRunAllState.total) * 100)
      : 0;
    fill.style.width = pct + '%';
  }
}
// One run per Muse account: agents sharing an account queue here
// instead of hitting the main-process busy error. Different accounts
// (and Brain) run truly in parallel.
const creativeAccountQueues = new Map();
function creativeWithAccountLock(accountId, fn, onQueued) {
  const prev = creativeAccountQueues.get(accountId) || Promise.resolve();
  let release;
  const gate = new Promise((r) => { release = r; });
  const tail = prev.then(() => gate);
  creativeAccountQueues.set(accountId, tail);
  let queued = true;
  prev.then(() => { queued = false; });
  if (onQueued) {
    setTimeout(() => { if (queued) onQueued(); }, 30);
  }
  return prev.then(fn).finally(() => {
    release();
    if (creativeAccountQueues.get(accountId) === tail) {
      creativeAccountQueues.delete(accountId);
    }
  });
}
// Run one raw prompt through a Muse account view (existing path,
// proxy route included) or the Brain API. Returns { ok, text,
// errorText, code }.
async function creativeRunRaw({ source, accountId, prompt, node }) {
  if (source !== 'muse') {
    const brain = shellData().brain;
    if (!brain.baseUrl || !brain.model) {
      return { ok: false, errorText: st('brainNeeded') };
    }
    const res = window.api.brainChat
      ? await window.api.brainChat({ prompt }) : null;
    if (res && res.ok) return { ok: true, text: res.text };
    return { ok: false, errorText: st('failed', { error: (res && res.error) || '?' }) };
  }
  if (!state.accounts.length) return { ok: false, errorText: st('noMuseAccounts') };
  if (!accountId) return { ok: false, errorText: st('runErrNoAccount') };
  const runKey = node ? node.id
    : 'orch-' + Math.random().toString(36).slice(2, 8);
  return creativeWithAccountLock(accountId, async () => {
    if (creativeRunAllState.cancelled && creativeRunAllState.running) {
      return { ok: false, code: 'cancelled', errorText: st('runErrCancelled') };
    }
    const runId = 'cr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    creativeRuns.set(runKey, { runId, stage: 'opening' });
    if (node) creativeSetStatus(node, st('runOpening'));
    const res = window.api.creativeMuseRun
      ? await window.api.creativeMuseRun({ runId, accountId, prompt })
      : { ok: false, code: 'failed', error: 'Unavailable' };
    creativeRuns.delete(runKey);
    if (res && res.ok) {
      return { ok: true, text: res.text, partial: res.partial };
    }
    return { ok: false, code: res && res.code, errorText: creativeRunErrorText(res) };
  }, () => {
    if (node) {
      creativeSetAgentState(node, 'waiting');
      creativeSetStatus(node, st('stateQueuedAccount'));
    }
  });
}
function creativeSyncDom(project) {
  const goalEl = document.getElementById('creativeGoal');
  if (goalEl) project.goal = goalEl.value;
  const topicEl = document.getElementById('creativeTopic');
  if (topicEl) project.topic = topicEl.value;
  const orchSource = document.getElementById('creativeOrchSource');
  const orchAccount = document.getElementById('creativeOrchAccount');
  if (orchSource) {
    project.orchestrator = {
      source: orchSource.value,
      accountId: orchAccount ? orchAccount.value || null : null,
    };
  }
  for (const n of project.nodes || []) {
    const els = creativeNodeEls(n.id);
    if (els.area) n.text = els.area.value;
    if (els.sourceSel) n.source = els.sourceSel.value;
    if (els.accountSel) n.accountId = els.accountSel.value || null;
    if (els.roleInput) n.role = els.roleInput.value;
    if (els.criteriaInput) n.criteria = els.criteriaInput.value;
  }
}
// Run one prompt block / agent, injecting goal + predecessor context.
// Returns { ok, errorText, code } and saves the output.
async function runCreativeNode(project, node) {
  const els = creativeNodeEls(node.id);
  if (els.area) node.text = els.area.value;
  if (els.sourceSel) node.source = els.sourceSel.value;
  if (els.accountSel) node.accountId = els.accountSel.value || null;
  if (els.roleInput) node.role = els.roleInput.value;
  if (els.criteriaInput) node.criteria = els.criteriaInput.value;
  const built = buildCreativePrompt(project, node);
  if (!built.prompt || !(node.text || '').trim()) {
    creativeSetAgentState(node, 'failed', st('runErrEmpty'));
    return { ok: false, errorText: st('runErrEmpty') };
  }
  if (built.missing
    && (node.agentKind || /\{\{\s*(hasil|prev)\s*\}\}/i.test(node.text || ''))) {
    creativeSetAgentState(node, 'waiting', st('upstreamEmpty'));
    return { ok: false, errorText: st('upstreamEmpty'), blocked: true };
  }
  if (creativeRuns.has(node.id)) {
    return { ok: false, errorText: st('runErrBusy') };
  }
  creativeSetAgentState(node, 'running');
  creativeSetStatus(node, st('runWaiting'));
  const res = await creativeRunRaw({
    source: node.source, accountId: node.accountId,
    prompt: built.prompt, node,
  });
  if (creativeRunAllState.running && creativeRunAllState.cancelled
    && node.source !== 'muse') {
    // Brain has no cancel channel; a reply landing after Batal is
    // discarded instead of silently completing the agent.
    creativeSetAgentState(node, 'cancelled', st('runErrCancelled'));
    await saveCreativeProject(project);
    return { ok: false, code: 'cancelled', errorText: st('runErrCancelled') };
  }
  if (res.ok) {
    creativeSetAgentState(node, 'done');
    creativeSetStatus(node, res.partial ? st('runPartial') : st('runDone'));
    await creativeCommit(project, () => {
      node.output = res.text;
      node.runState = 'done';
      node.runError = '';
      if (node.agentKind === 'synthesis') project.finalOutput = res.text;
    });
    return { ok: true };
  }
  const state = res.code === 'cancelled' ? 'cancelled' : 'failed';
  creativeSetAgentState(node, state, res.errorText);
  await saveCreativeProject(project);
  return { ok: false, errorText: res.errorText, code: res.code };
}
function creativeDownstream(project, nodeId) {
  const next = new Map();
  for (const e of creativeEdges(project)) {
    if (!next.has(e.from)) next.set(e.from, []);
    next.get(e.from).push(e.to);
  }
  const seen = new Set();
  const stack = [...(next.get(nodeId) || [])];
  while (stack.length) {
    const id = stack.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    for (const n of next.get(id) || []) stack.push(n);
  }
  return seen;
}
// Parallel scheduler: an agent starts as soon as its wired
// predecessors finished; independent agents run together (same Muse
// account still queues inside creativeRunRaw). A failure blocks only
// its dependents. onlyIds limits the run (retry one agent + the
// dependents that still need it).
async function runCreativeWorkflow(project, onlyIds) {
  creativeSyncDom(project);
  const all = (project.nodes || []).filter((n) => n.kind === 'prompt');
  const nodes = onlyIds ? all.filter((n) => onlyIds.has(n.id)) : all;
  if (!nodes.length) return { ok: false, empty: true };
  if (!creativeTopoOrder(project)) return { ok: false, cycle: true };
  const ids = new Set(nodes.map((n) => n.id));
  const depsOf = (node) => creativeEdges(project)
    .filter((e) => e.to === node.id && ids.has(e.from))
    .map((e) => e.from);
  creativeRunAllState.running = true;
  creativeRunAllState.cancelled = false;
  creativeRunAllState.projectId = project.id;
  creativeRunAllState.done = 0;
  creativeRunAllState.message = '';
  creativeRunAllState.total = nodes.length;
  creativeRunAllState.label = '';
  for (const n of nodes) creativeSetAgentState(n, 'waiting');
  creativeUpdateProgress();
  const finished = new Map(); // id -> ok
  const inFlight = new Map(); // id -> promise
  const launch = (node) => {
    creativeRunAllState.label = node.role || st('nodePrompt');
    creativeUpdateProgress();
    const p = runCreativeNode(project, node).then((res) => {
      finished.set(node.id, !!res.ok);
      if (res.ok) creativeRunAllState.done += 1;
      inFlight.delete(node.id);
      creativeUpdateProgress();
      return res;
    });
    inFlight.set(node.id, p);
  };
  while (finished.size < nodes.length) {
    if (!creativeRunAllState.cancelled) {
      for (const node of nodes) {
        if (finished.has(node.id) || inFlight.has(node.id)) continue;
        if (depsOf(node).every((d) => finished.get(d) === true)) launch(node);
      }
    }
    if (!inFlight.size) break;
    await Promise.race(inFlight.values());
  }
  const blocked = nodes.filter((n) => !finished.has(n.id));
  for (const node of blocked) {
    creativeSetAgentState(node,
      creativeRunAllState.cancelled ? 'cancelled' : 'waiting',
      creativeRunAllState.cancelled ? st('runErrCancelled') : st('blockedBy'));
  }
  if (blocked.length) await saveCreativeProject(project);
  const failed = nodes.filter((n) => finished.get(n.id) === false
    && creativeNodeRunState(n) === 'failed');
  const wasCancelled = creativeRunAllState.cancelled;
  creativeRunAllState.running = false;
  creativeRunAllState.label = '';
  creativeRunAllState.message = wasCancelled ? st('workflowCancelled')
    : (!failed.length && !blocked.length)
      ? st('workflowDoneAgents', { total: nodes.length })
      : st('workflowFailedAgents', {
        failed: failed.length, blocked: blocked.length,
      });
  return {
    ok: !failed.length && !blocked.length && !wasCancelled,
    failed, blocked, cancelled: wasCancelled, total: nodes.length,
  };
}
async function retryCreativeAgent(project, node) {
  if (creativeRunAllState.running) return;
  const down = creativeDownstream(project, node.id);
  const only = new Set([node.id]);
  for (const n of project.nodes || []) {
    if (!down.has(n.id) || n.kind !== 'prompt') continue;
    const state = creativeNodeRunState(n);
    if (state !== 'done' || !(n.output || '').trim()) only.add(n.id);
  }
  const res = await runCreativeWorkflow(project, only);
  renderCreative();
  if (res.ok) toast('success', st('workflowDoneAgents', { total: res.total }));
  else if (res.cancelled) toast('info', st('workflowCancelled'));
  else {
    toast('error', st('workflowFailedAgents', {
      failed: res.failed.length, blocked: res.blocked.length,
    }));
  }
  creativeUpdateProgress();
}
/* ---------- Orchestrator: split one goal into agents ---------- */
function creativeOrchestratorPrompt(goal) {
  if (state.locale === 'en') {
    return 'You are the orchestrator (brain) of a multi-agent team. Split the goal below into 3-5 agents with clear roles (for example Researcher, Critic, Planner, Writer). Independent agents get an empty dependsOn so they run in parallel; an agent that needs another result lists that agent index in dependsOn.\n\nGoal: ' + goal
      + '\n\nReply with ONLY valid JSON in exactly this shape, no other text:\n'
      + '{"agents":[{"role":"Researcher","task":"...","criteria":"...","dependsOn":[]},{"role":"Writer","task":"...","criteria":"...","dependsOn":[0]}],"synthesis":{"task":"...","criteria":"..."}}';
  }
  return 'Kamu adalah orkestrator (otak) tim multi-agent. Pecah tujuan berikut menjadi 3-5 agent berperan jelas (misalnya Peneliti, Kritikus, Perencana, Penulis). Agent yang independen beri dependsOn kosong agar jalan paralel; agent yang butuh hasil agent lain cantumkan indeks agent itu di dependsOn.\n\nTujuan: ' + goal
    + '\n\nBalas HANYA JSON valid dengan bentuk persis ini, tanpa teks lain:\n'
    + '{"agents":[{"role":"Peneliti","task":"...","criteria":"...","dependsOn":[]},{"role":"Penulis","task":"...","criteria":"...","dependsOn":[0]}],"synthesis":{"task":"...","criteria":"..."}}';
}
// Defensive plan parser: fenced JSON, JSON embedded in prose, a bare
// array, dependsOn as indices or role names. Returns null when the
// reply carries no usable plan (caller falls back honestly).
function parseCreativePlan(text) {
  if (!text || typeof text !== 'string') return null;
  const candidates = [];
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) candidates.push(fenced[1]);
  candidates.push(text);
  for (const cand of candidates) {
    for (const open of ['{', '[']) {
      const start = cand.indexOf(open);
      if (start < 0) continue;
      let depth = 0;
      let inStr = false;
      let esc = false;
      for (let i = start; i < cand.length; i++) {
        const ch = cand[i];
        if (inStr) {
          if (esc) esc = false;
          else if (ch === '\\') esc = true;
          else if (ch === '"') inStr = false;
          continue;
        }
        if (ch === '"') inStr = true;
        else if (ch === '{' || ch === '[') depth += 1;
        else if (ch === '}' || ch === ']') {
          depth -= 1;
          if (depth === 0) {
            try {
              const parsed = JSON.parse(cand.slice(start, i + 1));
              const plan = normalizeCreativePlan(parsed);
              if (plan) return plan;
            } catch { /* keep scanning */ }
            break;
          }
        }
      }
    }
  }
  return null;
}
function normalizeCreativePlan(parsed) {
  const rawAgents = Array.isArray(parsed) ? parsed
    : (parsed && Array.isArray(parsed.agents) ? parsed.agents : null);
  if (!rawAgents || !rawAgents.length) return null;
  const agents = [];
  for (const raw of rawAgents.slice(0, 8)) {
    if (!raw || typeof raw !== 'object') continue;
    const role = String(raw.role || raw.name || '').trim().slice(0, 80);
    const task = String(raw.task || raw.prompt || raw.description || '').trim();
    if (!role || !task) continue;
    agents.push({
      role,
      task: task.slice(0, 4000),
      criteria: String(raw.criteria || raw.criterion || '').trim().slice(0, 500),
      dependsOn: Array.isArray(raw.dependsOn) ? raw.dependsOn
        : (Array.isArray(raw.dependencies) ? raw.dependencies : []),
    });
  }
  if (!agents.length) return null;
  const roleIndex = new Map(agents.map((a, i) => [a.role.toLowerCase(), i]));
  agents.forEach((agent, i) => {
    const deps = new Set();
    for (const dep of agent.dependsOn) {
      let idx = null;
      if (Number.isInteger(dep)) idx = dep;
      else if (typeof dep === 'string' && roleIndex.has(dep.trim().toLowerCase())) {
        idx = roleIndex.get(dep.trim().toLowerCase());
      } else if (typeof dep === 'string' && /^\d+$/.test(dep.trim())) {
        idx = Number(dep.trim());
      }
      // A 1-based index past the end (== length) is read as 1-based.
      if (idx !== null && idx === agents.length && idx > 0) idx -= 1;
      if (idx !== null && idx >= 0 && idx < agents.length && idx !== i) deps.add(idx);
    }
    agent.dependsOn = [...deps];
  });
  // Drop dependency cycles defensively: keep an edge only when it
  // points to an earlier agent in topological terms.
  const order = [];
  const placed = new Set();
  let progress = true;
  while (progress && order.length < agents.length) {
    progress = false;
    agents.forEach((agent, i) => {
      if (placed.has(i)) return;
      if (agent.dependsOn.every((d) => placed.has(d))) {
        placed.add(i); order.push(i); progress = true;
      }
    });
  }
  if (order.length < agents.length) {
    agents.forEach((agent, i) => {
      if (!placed.has(i)) agent.dependsOn = agent.dependsOn.filter((d) => placed.has(d));
    });
  }
  const rawSynth = parsed && !Array.isArray(parsed) ? parsed.synthesis : null;
  const synthesis = rawSynth && typeof rawSynth === 'object'
    ? {
      task: String(rawSynth.task || '').trim().slice(0, 4000),
      criteria: String(rawSynth.criteria || '').trim().slice(0, 500),
    }
    : { task: '', criteria: '' };
  return { agents, synthesis };
}
function creativeFallbackPlan() {
  return {
    agents: [
      {
        role: st('roleResearcher'), task: st('fallbackTaskResearch'),
        criteria: st('exampleCriteriaResearch'), dependsOn: [],
      },
      {
        role: st('roleCritic'), task: st('fallbackTaskCritic'),
        criteria: st('exampleCriteriaCritic'), dependsOn: [],
      },
      {
        role: st('roleWriter'), task: st('fallbackTaskWrite'),
        criteria: st('exampleCriteriaWrite'), dependsOn: [0, 1],
      },
    ],
    synthesis: { task: st('synthesisTask'), criteria: st('synthesisCriteria') },
  };
}
// Turn a plan into agent blocks wired by dependency, laid out in
// depth columns, accounts round-robin from the registered ones.
function creativeApplyPlan(project, plan, planSource) {
  const accounts = state.accounts || [];
  const orch = project.orchestrator || { source: 'muse', accountId: null };
  const stamp = Date.now();
  const depthOf = (i, seen) => {
    const deps = plan.agents[i].dependsOn;
    if (!deps.length || seen.has(i)) return 0;
    seen.add(i);
    return 1 + Math.max(...deps.map((d) => depthOf(d, seen)));
  };
  const depths = plan.agents.map((_, i) => depthOf(i, new Set()));
  const colCount = new Map();
  const nodes = plan.agents.map((agent, i) => {
    const depth = depths[i];
    const row = colCount.get(depth) || 0;
    colCount.set(depth, row + 1);
    return {
      id: 'ag-' + stamp + '-' + i, kind: 'prompt', text: agent.task,
      x: 24 + depth * 312, y: 24 + row * 540, output: '',
      source: accounts.length ? 'muse' : 'brain',
      accountId: accounts.length ? accounts[i % accounts.length].id : null,
      agentKind: 'agent', role: agent.role, criteria: agent.criteria,
      runState: '', runError: '',
    };
  });
  const synthDepth = Math.max(...depths) + 1;
  const synthesis = {
    id: 'ag-' + stamp + '-synthesis', kind: 'prompt',
    text: plan.synthesis.task || st('synthesisTask'),
    x: 24 + synthDepth * 312, y: 24, output: '',
    source: orch.source,
    accountId: orch.source === 'muse'
      ? orch.accountId || (accounts[0] && accounts[0].id) || null : null,
    agentKind: 'synthesis', role: st('synthesisLabel'),
    criteria: plan.synthesis.criteria || st('synthesisCriteria'),
    runState: '', runError: '',
  };
  const edges = [];
  plan.agents.forEach((agent, i) => {
    for (const dep of agent.dependsOn) {
      edges.push({
        id: 'age-' + stamp + '-' + dep + '-' + i,
        from: nodes[dep].id, to: nodes[i].id,
      });
    }
    edges.push({
      id: 'age-' + stamp + '-' + i + '-synthesis',
      from: nodes[i].id, to: synthesis.id,
    });
  });
  return creativeCommit(project, () => {
    const keep = (project.nodes || []).filter((n) => !n.agentKind);
    const keepIds = new Set(keep.map((n) => n.id));
    project.nodes = [...keep, ...nodes, synthesis];
    project.edges = [
      ...creativeEdges(project).filter((e) => keepIds.has(e.from) && keepIds.has(e.to)),
      ...edges,
    ];
    project.planSource = planSource;
    project.finalOutput = '';
  });
}
async function decomposeCreativeGoal(project) {
  creativeSyncDom(project);
  const goal = (project.goal || '').trim();
  if (!goal) {
    toast('error', st('goalEmpty'));
    return;
  }
  if (creativeRunAllState.running) return;
  const orch = project.orchestrator || { source: 'muse', accountId: null };
  const prog = document.getElementById('creativeRunProgress');
  if (prog) prog.textContent = st('decomposing');
  const btn = document.getElementById('creativeDecomposeBtn');
  if (btn) btn.disabled = true;
  const res = await creativeRunRaw({
    source: orch.source, accountId: orch.accountId,
    prompt: creativeOrchestratorPrompt(goal), node: null,
  });
  if (btn) btn.disabled = false;
  if (!res.ok) {
    if (prog) prog.textContent = st('planFailed', { error: res.errorText });
    toast('error', st('planFailed', { error: res.errorText }));
    return;
  }
  const plan = parseCreativePlan(res.text);
  await creativeApplyPlan(project, plan || creativeFallbackPlan(),
    plan ? 'structured' : 'fallback');
  creativeUi.fitPending = true;
  renderCreative();
  toast(plan ? 'success' : 'info',
    st(plan ? 'planStructured' : 'planFallback'));
}


function renderCreative() {
  const projects = creativeProjects();
  if (!projects.find((p) => p.id === creativeProjectId)) {
    creativeProjectId = projects.length ? projects[0].id : null;
  }
  const project = projects.find((p) => p.id === creativeProjectId) || null;
  creativeView.innerHTML = '';
  const head = el('div', 'creativeHead');
  const titleWrap = el('div'); titleWrap.style.flex = '1';
  titleWrap.append(el('h2', null, st('creativeTitle')), el('p', null, st('creativeSub')));
  head.appendChild(titleWrap);
  const newCanvasBtn = shellBtn('btn', '+ ' + st('newCanvas'), async () => {
    const p = { id: 'cp-' + Date.now(), name: st('projectName', { n: projects.length + 1 }), topic: '', goal: '', orchestrator: { source: state.accounts.length ? 'muse' : 'brain', accountId: (state.accounts[0] && state.accounts[0].id) || null }, planSource: '', finalOutput: '', nodes: [], edges: [], updatedAt: new Date().toISOString() };
    creativeProjectId = p.id;
    await saveCreativeProject(p);
    toast('success', st('toastSaved'));
  });
  head.append(newCanvasBtn,
    shellBtn('btn primary', '+ ' + st('template'), async () => {
      // Refresh the built-in example in place (or replace the old
      // empty template); user projects are never touched.
      const existing = projects.find((p) => p.template === true)
        || projects.find(isOldCreativeTemplate);
      const p = creativeExampleProject(existing && existing.id);
      creativeProjectId = p.id;
      creativeUi.selectedId = null;
      for (const n of p.nodes) creativeNodeStatus.delete(n.id);
      for (const n of p.nodes) creativeAgentLive.delete(n.id);
      creativeUi.fitPending = true;
      await saveCreativeProject(p);
      toast('success', st('toastSaved'));
    }));
  creativeView.appendChild(head);

  creativeView.appendChild(el('h3', null, st('recentProjects') + ' (' + projects.length + ')'));
  if (!projects.length) {
    const empty = emptyState(
      '<path d="M11 4l1.6 4.4L17 10l-4.4 1.6L11 16l-1.6-4.4L5 10l4.4-1.6z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
      st('creativeEmptyTitle'), st('noProjects'),
      '+ ' + st('newCanvas'), () => newCanvasBtn.click());
    empty.classList.add('creativeEmpty');
    creativeView.appendChild(empty);
    return;
  }
  const listRow = el('div', 'presetRow'); listRow.style.marginTop = '12px';
  for (const p of projects) {
    const chip = shellBtn('presetChip', p.name, () => { creativeProjectId = p.id; creativeUi.selectedId = null; creativeUi.fitPending = true; renderCreative(); });
    if (project && p.id === project.id) chip.style.borderColor = 'var(--accent)';
    listRow.appendChild(chip);
  }
  creativeView.appendChild(listRow);
  if (!project) return;
  project.nodes = project.nodes || [];
  const hist = creativeHist(project.id);

  // One goal + orchestrator panel: the brain splits the goal into
  // agent blocks; agents and synthesis then run on the canvas below.
  const goalPanel = el('div', 'creativeGoalPanel');
  const goalMain = el('div', 'creativeGoalMain');
  goalMain.appendChild(el('label', 'creativeGoalLabel', st('goalLabel')));
  const goalInput = document.createElement('textarea');
  goalInput.id = 'creativeGoal';
  goalInput.rows = 2;
  goalInput.value = project.goal || '';
  goalInput.placeholder = st('goalHint');
  goalInput.setAttribute('aria-label', st('goalLabel'));
  goalInput.addEventListener('change', async () => {
    if (goalInput.value === (project.goal || '')) return;
    await creativeCommit(project, () => { project.goal = goalInput.value; });
  });
  goalMain.appendChild(goalInput);
  if (project.planSource) {
    const badge = el('div', 'creativePlanBadge',
      st(project.planSource === 'fallback' ? 'planFallback' : 'planStructured'));
    badge.id = 'creativePlanBadge';
    badge.dataset.planSource = project.planSource;
    goalMain.appendChild(badge);
  }
  const orchWrap = el('div', 'creativeOrchWrap');
  orchWrap.appendChild(el('label', 'creativeGoalLabel', st('orchLabel')));
  const orch = project.orchestrator || { source: 'muse', accountId: null };
  const orchRow = el('div', 'creativeOrchRow');
  const orchSourceSel = document.createElement('select');
  orchSourceSel.id = 'creativeOrchSource';
  orchSourceSel.setAttribute('aria-label', st('orchLabel'));
  const brainModel = shellData().brain.model;
  for (const [value, label] of [
    ['muse', st('sourceMuse')],
    ['brain', brainModel
      ? st('orchBrainModel', { model: brainModel }) : st('orchBrainNoModel')],
  ]) {
    const opt = document.createElement('option');
    opt.value = value; opt.textContent = label;
    orchSourceSel.appendChild(opt);
  }
  orchSourceSel.value = orch.source === 'brain' ? 'brain' : 'muse';
  const orchAccountSel = document.createElement('select');
  orchAccountSel.id = 'creativeOrchAccount';
  orchAccountSel.setAttribute('aria-label', st('pickMuseAccount'));
  const orchPlaceholder = document.createElement('option');
  orchPlaceholder.value = ''; orchPlaceholder.textContent = st('pickMuseAccount');
  orchAccountSel.appendChild(orchPlaceholder);
  for (const account of state.accounts) {
    const opt = document.createElement('option');
    opt.value = account.id; opt.textContent = account.name;
    orchAccountSel.appendChild(opt);
  }
  orchAccountSel.value = orch.accountId
    && state.accounts.some((a) => a.id === orch.accountId) ? orch.accountId : '';
  orchAccountSel.hidden = orchSourceSel.value !== 'muse';
  const saveOrch = async () => {
    orchAccountSel.hidden = orchSourceSel.value !== 'muse';
    await creativeCommit(project, () => {
      project.goal = goalInput.value;
      project.orchestrator = {
        source: orchSourceSel.value,
        accountId: orchAccountSel.value || null,
      };
    });
  };
  orchSourceSel.addEventListener('change', saveOrch);
  orchAccountSel.addEventListener('change', saveOrch);
  orchRow.append(orchSourceSel, orchAccountSel);
  const decomposeBtn = shellBtn('btn primary', st('decompose'),
    () => decomposeCreativeGoal(project));
  decomposeBtn.id = 'creativeDecomposeBtn';
  const addAgentBtn = shellBtn('btn', '+ ' + st('addAgent'), async () => {
    const agentCount = project.nodes.filter((n) => n.agentKind === 'agent').length;
    await creativeCommit(project, () => {
      project.nodes.push({
        id: 'ag-' + Date.now(), kind: 'prompt', text: '',
        x: 24 + (agentCount % 3) * 312,
        y: 24 + Math.floor(agentCount / 3) * 540,
        output: '',
        source: state.accounts.length ? 'muse' : 'brain',
        accountId: state.accounts.length
          ? state.accounts[agentCount % state.accounts.length].id : null,
        agentKind: 'agent', role: st('rolePlanner'), criteria: '',
        runState: '', runError: '',
      });
    });
  });
  addAgentBtn.id = 'creativeAddAgentBtn';
  const orchBtnRow = el('div', 'creativeOrchRow');
  orchBtnRow.append(decomposeBtn, addAgentBtn);
  orchWrap.append(orchRow, orchBtnRow);
  goalPanel.append(goalMain, orchWrap);
  const progressBar = el('div', 'creativeProgressBar');
  const progressFill = el('div', 'creativeProgressBarFill');
  progressFill.id = 'creativeProgressBarFill';
  progressFill.style.width = (creativeRunAllState.total
    ? Math.round((creativeRunAllState.done / creativeRunAllState.total) * 100)
    : 0) + '%';
  progressBar.appendChild(progressFill);
  goalPanel.appendChild(progressBar);
  creativeView.appendChild(goalPanel);

  const tools = el('div', 'creativeTools');
  const addNode = async (kind) => {
    await creativeCommit(project, () => {
      project.nodes.push({
        id: 'n' + Date.now(), kind, text: '',
        x: 24 + (project.nodes.length % 3) * 252, y: 24 + Math.floor(project.nodes.length / 3) * 192,
        // New prompt blocks default to a registered Muse account when
        // one exists; Brain API stays selectable per block.
        ...(kind === 'prompt' ? {
          source: state.accounts.length ? 'muse' : 'brain',
          accountId: state.activeAccountId || (state.accounts[0] && state.accounts[0].id) || null,
        } : {}),
      });
    });
  };
  const duplicateSelected = async () => {
    const node = project.nodes.find((n) => n.id === creativeUi.selectedId)
      || project.nodes[project.nodes.length - 1];
    if (!node) return;
    await creativeCommit(project, () => {
      const copy = { ...node, id: 'n' + Date.now(), x: (node.x || 24) + 28, y: (node.y || 24) + 28 };
      project.nodes.push(copy);
      creativeUi.selectedId = copy.id;
    });
  };
  const zoomCtl = el('span', 'zoomCtl');
  const zoomPct = el('span', 'zoomPct', Math.round(creativeUi.zoom * 100) + '%');
  zoomPct.id = 'creativeZoomPct';
  const setZoom = (z, point) => {
    const canvasEl = document.getElementById('creativeCanvas');
    const rect = canvasEl ? canvasEl.getBoundingClientRect() : null;
    const px = point ? point.x : (rect ? rect.width / 2 : 0);
    const py = point ? point.y : (rect ? rect.height / 2 : 0);
    const oldZoom = creativeUi.zoom;
    const next = Math.min(2, Math.max(0.25, Math.round(z * 100) / 100));
    // Keep the world point under the cursor / viewport centre fixed,
    // so zooming visibly grows cards around what the user is looking at.
    creativeUi.panX = px - ((px - creativeUi.panX) / oldZoom) * next;
    creativeUi.panY = py - ((py - creativeUi.panY) / oldZoom) * next;
    creativeUi.zoom = next;
    creativeApplyTransform();
  };
  window.__creativeSetZoom = setZoom;
  const zoomOut = shellBtn('iconOnly', null, () => setZoom(creativeUi.zoom - 0.1));
  zoomOut.innerHTML = svgIcon('<path d="M5 12h14"/>', 15);
  zoomOut.dataset.tip = st('creativeZoomOut'); zoomOut.id = 'creativeZoomOut';
  const zoomReset = shellBtn('', null, () => { creativeUi.panX = 0; creativeUi.panY = 0; creativeUi.zoom = 1; creativeApplyTransform(); });
  zoomReset.appendChild(zoomPct);
  zoomReset.dataset.tip = st('creativeZoomReset'); zoomReset.id = 'creativeZoomReset';
  zoomReset.style.width = 'auto';
  const zoomIn = shellBtn('iconOnly', null, () => setZoom(creativeUi.zoom + 0.1));
  zoomIn.innerHTML = svgIcon('<path d="M12 5v14M5 12h14"/>', 15);
  zoomIn.dataset.tip = st('creativeZoomIn'); zoomIn.id = 'creativeZoomIn';
  const fitBtn = shellBtn('btn', st('creativeFit'), () => creativeFitView());
  fitBtn.id = 'creativeFitBtn';
  fitBtn.dataset.tip = st('creativeFitTip');
  zoomCtl.append(zoomOut, zoomReset, zoomIn);
  const snapBtn = shellBtn('btn' + (creativeUi.snap ? ' primary' : ''), st('snapGrid'), () => {
    creativeUi.snap = !creativeUi.snap;
    renderCreative();
  });
  snapBtn.id = 'creativeSnapBtn';
  snapBtn.setAttribute('aria-pressed', creativeUi.snap ? 'true' : 'false');
  const undoBtn = shellBtn('btn', st('undo'), () => creativeUndo(project));
  undoBtn.id = 'creativeUndoBtn'; undoBtn.disabled = !hist.undo.length;
  const redoBtn = shellBtn('btn', st('redo'), () => creativeRedo(project));
  redoBtn.id = 'creativeRedoBtn'; redoBtn.disabled = !hist.redo.length;
  const dupBtn = shellBtn('btn', st('duplicateBlock'), duplicateSelected);
  dupBtn.id = 'creativeDuplicateBtn';
  const topicWrap = el('span', 'creativeTopicWrap');
  topicWrap.appendChild(el('label', null, st('topicLabel')));
  const topicInput = document.createElement('input');
  topicInput.id = 'creativeTopic';
  topicInput.type = 'text';
  topicInput.value = project.topic || '';
  topicInput.placeholder = st('topicHint');
  topicInput.setAttribute('aria-label', st('topicLabel'));
  topicInput.addEventListener('change', async () => {
    if (topicInput.value === (project.topic || '')) return;
    await creativeCommit(project, () => { project.topic = topicInput.value; });
  });
  topicWrap.appendChild(topicInput);
  const progressEl = el('span', 'creativeProgress',
    creativeRunAllState.message || (creativeRunAllState.total ? st('agentsProgress', {
      done: creativeRunAllState.done, total: creativeRunAllState.total,
    }) : ''));
  progressEl.id = 'creativeRunProgress';
  const runAllBtn = shellBtn('btn primary', st('runAll'), async () => {
    if (creativeRunAllState.running) return;
    creativeSyncDom(project);
    if (!creativeTopoOrder(project)) {
      progressEl.textContent = st('cycleErr');
      toast('error', st('cycleErr'));
      return;
    }
    if (!project.nodes.some((n) => n.kind === 'prompt')) {
      progressEl.textContent = st('noPromptBlocks');
      return;
    }
    runAllBtn.disabled = true;
    cancelAllBtn.hidden = false;
    const res = await runCreativeWorkflow(project);
    runAllBtn.disabled = false;
    cancelAllBtn.hidden = true;
    let message;
    if (res.cancelled) message = st('workflowCancelled');
    else if (res.ok) message = st('workflowDoneAgents', { total: res.total });
    else {
      message = st('workflowFailedAgents', {
        failed: res.failed.length, blocked: res.blocked.length,
      });
    }
    toast(res.ok ? 'success' : res.cancelled ? 'info' : 'error', message);
    renderCreative();
    const done = document.getElementById('creativeRunProgress');
    if (done) done.textContent = message;
    creativeUpdateProgress();
    if (done) done.textContent = message;
  });
  runAllBtn.id = 'creativeRunAllBtn';
  const cancelAllBtn = shellBtn('btn', st('cancelAll'), async () => {
    creativeRunAllState.cancelled = true;
    for (const run of creativeRuns.values()) {
      if (window.api.creativeMuseCancel) {
        await window.api.creativeMuseCancel(run.runId);
      }
    }
  });
  cancelAllBtn.id = 'creativeCancelAllBtn';
  cancelAllBtn.hidden = !creativeRunAllState.running;
  const exportMdBtn = shellBtn('btn', st('exportMd'), async () => {
    creativeSyncDom(project);
    if (window.api.exportJson) {
      const res = await window.api.exportJson({
        name: project.name + '.md', content: creativeMarkdown(project),
      });
      if (res && res.ok) toast('success', st('toastSaved'));
      else if (res && res.code !== 'cancelled') {
        toast('error', st('failed', { error: (res && res.error) || '?' }));
      }
    }
  });
  exportMdBtn.id = 'creativeExportMdBtn';
  tools.append(topicWrap, runAllBtn, cancelAllBtn, progressEl,
    shellBtn('btn', '+ ' + st('addText'), () => addNode('text')),
    shellBtn('btn', '+ ' + st('addImage'), () => addNode('image')),
    shellBtn('btn', '+ ' + st('addPrompt'), () => addNode('prompt')),
    dupBtn, undoBtn, redoBtn, snapBtn, zoomCtl, fitBtn,
    shellBtn('btn', st('exportJson'), async () => {
      if (window.api.exportJson) {
        const res = await window.api.exportJson({ name: project.name + '.json', content: JSON.stringify(project, null, 2) });
        if (res && res.ok) toast('success', st('toastSaved'));
        else if (res && res.code !== 'cancelled') toast('error', st('failed', { error: (res && res.error) || '?' }));
      }
    }),
    exportMdBtn,
    shellBtn('btn danger', st('deleteProject'), async () => {
      if (window.api.creativeDelete) await window.api.creativeDelete(project.id);
      creativeProjectId = null;
      toast('info', st('toastDeleted'));
    }));
  creativeView.appendChild(tools);
  creativeView.appendChild(el('p', 'creativeConnectHint', st('connectHint') + ' ' + st('connectHint2')));

  const canvas = el('div'); canvas.id = 'creativeCanvas';
  if (creativeUi.snap) canvas.classList.add('snapGrid');
  const world = el('div'); world.id = 'creativeWorld';
  world.style.transform = creativeTransform();
  canvas.appendChild(world);
  const canvasPos = el('div'); canvasPos.id = 'creativeCanvasPos';
  canvas.appendChild(canvasPos);
  const edgesSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  edgesSvg.id = 'creativeEdges';
  edgesSvg.setAttribute('width', '6000');
  edgesSvg.setAttribute('height', '4000');
  world.appendChild(edgesSvg);
  const edgeChips = el('div'); edgeChips.id = 'creativeEdgeChips';
  world.appendChild(edgeChips);
  const nodePos = (node, overrides) => {
    const o = overrides && overrides[node.id];
    return { x: o ? o.x : (node.x || 24), y: o ? o.y : (node.y || 24) };
  };
  const nodeWidth = (node) => (node && node.agentKind ? 288 : 248);
  const edgePath = (a, b, aw) => {
    const x1 = a.x + (aw || 248); const y1 = a.y + 34;
    const x2 = b.x; const y2 = b.y + 34;
    const bend = Math.max(40, Math.abs(x2 - x1) / 2);
    return 'M ' + x1 + ' ' + y1 + ' C ' + (x1 + bend) + ' ' + y1
      + ', ' + (x2 - bend) + ' ' + y2 + ', ' + x2 + ' ' + y2;
  };
  function drawCreativeEdges(overrides, temp) {
    const byId = new Map(project.nodes.map((n) => [n.id, n]));
    let html = '';
    for (const e of creativeEdges(project)) {
      const from = byId.get(e.from); const to = byId.get(e.to);
      if (!from || !to) continue;
      html += '<path class="creativeEdge" data-edge-id="' + e.id + '" d="'
        + edgePath(nodePos(from, overrides), nodePos(to, overrides),
          nodeWidth(from)) + '"/>';
    }
    if (temp) {
      html += '<path class="creativeEdge temp" d="'
        + edgePath(temp.from, temp.to) + '"/>';
    }
    edgesSvg.innerHTML = html;
    edgeChips.innerHTML = '';
    for (const e of creativeEdges(project)) {
      const from = byId.get(e.from); const to = byId.get(e.to);
      if (!from || !to) continue;
      const a = nodePos(from, overrides); const b = nodePos(to, overrides);
      const chip = shellBtn('edgeDelete', null, async (ev) => {
        ev.stopPropagation();
        await creativeCommit(project, () => {
          project.edges = creativeEdges(project).filter((x) => x.id !== e.id);
        });
      });
      chip.innerHTML = ICON.x;
      chip.dataset.tip = st('deleteEdge');
      chip.dataset.edgeId = e.id;
      chip.style.left = ((a.x + nodeWidth(from) + b.x) / 2) + 'px';
      chip.style.top = ((a.y + 34 + b.y + 34) / 2) + 'px';
      edgeChips.appendChild(chip);
    }
  }
  window.__creativeDrawEdges = drawCreativeEdges;
  if (!project.nodes.length) {
    const empty = emptyState(
      '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M12 9v6M9 12h6"/>',
      st('creativeEmptyTitle'), st('creativeEmptyBody'),
      '+ ' + st('addText'), () => addNode('text'));
    empty.style.position = 'relative';
    world.appendChild(empty);
  }
  for (const node of project.nodes) {
    const box = el('div', 'creativeNode'
      + (node.agentKind ? ' agentNode' : '')
      + (node.agentKind === 'synthesis' ? ' synthesisNode' : '')
      + (node.id === creativeUi.selectedId ? ' selected' : ''));
    box.dataset.nodeId = node.id;
    if (node.agentKind) box.dataset.agentKind = node.agentKind;
    box.dataset.runState = creativeNodeRunState(node);
    box.style.left = (node.x || 24) + 'px';
    box.style.top = (node.y || 24) + 'px';
    const headRow = el('div', 'nodeHead');
    const nodeTools = el('span', 'nodeTools');
    const dupNodeBtn = shellBtn('iconBtn', null, async (e) => {
      e.stopPropagation();
      creativeUi.selectedId = node.id;
      await duplicateSelected();
    });
    dupNodeBtn.innerHTML = svgIcon('<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>', 15);
    dupNodeBtn.dataset.tip = st('duplicateBlock');
    dupNodeBtn.style.opacity = '1';
    const delNodeBtn = shellBtn('iconBtn', null, async () => {
      await creativeCommit(project, () => {
        project.nodes = project.nodes.filter((n) => n.id !== node.id);
        project.edges = creativeEdges(project)
          .filter((e) => e.from !== node.id && e.to !== node.id);
      });
    });
    delNodeBtn.innerHTML = ICON.x;
    delNodeBtn.style.opacity = '1';
    nodeTools.append(dupNodeBtn, delNodeBtn);
    const headLabel = node.agentKind
      ? st(node.agentKind === 'synthesis' ? 'synthesisLabel' : 'agentLabel')
        + (node.role && node.agentKind === 'agent' ? ' · ' + node.role : '')
      : st('node' + node.kind.charAt(0).toUpperCase() + node.kind.slice(1));
    headRow.append(el('span', 'nodeHeadLabel', headLabel));
    if (node.agentKind) {
      const pillState = creativeNodeRunState(node);
      const pill = el('span', 'agentStatusPill',
        pillState ? creativeStateText(pillState) : '');
      pill.dataset.state = pillState;
      pill.hidden = !pillState;
      headRow.appendChild(pill);
    }
    headRow.appendChild(nodeTools);
    box.appendChild(headRow);
    if (node.agentKind) {
      const roleInput = document.createElement('input');
      roleInput.className = 'agentRoleInput';
      roleInput.type = 'text';
      roleInput.value = node.role || '';
      roleInput.placeholder = st('roleHint');
      roleInput.setAttribute('aria-label', st('roleLabel'));
      roleInput.addEventListener('change', async () => {
        await creativeCommit(project, () => { node.role = roleInput.value; });
      });
      box.appendChild(roleInput);
    }
    for (const side of ['in', 'out']) {
      const port = el('button', 'nodePort ' + side);
      port.type = 'button';
      port.dataset.nodeId = node.id;
      port.dataset.side = side;
      port.setAttribute('aria-label', side === 'out' ? 'output' : 'input');
      port.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const startNode = node;
        const fromPos = side === 'out'
          ? { x: node.x || 24, y: node.y || 24 }
          : null;
        const onMove = (ev) => {
          const rect = canvas.getBoundingClientRect();
          const wx = (ev.clientX - rect.left - creativeUi.panX) / creativeUi.zoom;
          const wy = (ev.clientY - rect.top - creativeUi.panY) / creativeUi.zoom;
          if (side === 'out') {
            drawCreativeEdges(null, {
              from: fromPos, to: { x: wx, y: wy - 34 },
            });
          } else {
            drawCreativeEdges(null, {
              from: { x: wx - 248, y: wy - 34 },
              to: { x: node.x || 24, y: node.y || 24 },
            });
          }
        };
        const onUp = async (ev) => {
          document.removeEventListener('mousemove', onMove);
          document.removeEventListener('mouseup', onUp);
          drawCreativeEdges();
          const target = document.elementFromPoint(ev.clientX, ev.clientY);
          const targetPort = target && target.closest
            ? target.closest('.nodePort') : null;
          if (!targetPort || targetPort.dataset.nodeId === startNode.id) return;
          const from = side === 'out' ? startNode.id : targetPort.dataset.nodeId;
          const to = side === 'out' ? targetPort.dataset.nodeId : startNode.id;
          if (creativeEdges(project).some((x) => x.from === from && x.to === to)) return;
          if (creativeWouldCycle(project, from, to)) {
            toast('error', st('cycleErr'));
            const prog = document.getElementById('creativeRunProgress');
            if (prog) prog.textContent = st('cycleErr');
            return;
          }
          await creativeCommit(project, () => {
            creativeEdges(project).push({
              id: 'e' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
              from, to,
            });
          });
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
      });
      box.appendChild(port);
    }
    const area = document.createElement('textarea');
    area.value = node.text || '';
    area.placeholder = node.agentKind ? st('taskHint') : node.kind === 'image' ? st('imageHint') : node.kind === 'prompt' ? st('promptHint') : st('textHint');
    area.addEventListener('change', async () => {
      if (area.value === (node.text || '')) return;
      await creativeCommit(project, () => { node.text = area.value; });
    });
    box.appendChild(area);
    if (node.kind === 'prompt') {
      const liveState = creativeAgentLive.get(node.id);
      const status = el('div', 'nodeStatus',
        (liveState && liveState.error) || node.runError
        || creativeNodeStatus.get(node.id) || '');
      const source = node.source === 'muse' ? 'muse' : 'brain';
      const sourceRow = el('div', 'nodeSourceRow');
      const sourceSel = document.createElement('select');
      sourceSel.className = 'nodeSourceSel';
      sourceSel.setAttribute('aria-label', st('promptSource'));
      for (const [value, label] of [['muse', st('sourceMuse')], ['brain', st('sourceBrain')]]) {
        const opt = document.createElement('option');
        opt.value = value; opt.textContent = label;
        sourceSel.appendChild(opt);
      }
      sourceSel.value = source;
      const accountSel = document.createElement('select');
      accountSel.className = 'nodeAccountSel';
      accountSel.setAttribute('aria-label', st('pickMuseAccount'));
      const placeholderOpt = document.createElement('option');
      placeholderOpt.value = ''; placeholderOpt.textContent = st('pickMuseAccount');
      accountSel.appendChild(placeholderOpt);
      for (const account of state.accounts) {
        const opt = document.createElement('option');
        opt.value = account.id; opt.textContent = account.name;
        accountSel.appendChild(opt);
      }
      accountSel.value = node.accountId
        && state.accounts.some((a) => a.id === node.accountId) ? node.accountId : '';
      accountSel.hidden = source !== 'muse';
      sourceSel.addEventListener('change', async () => {
        accountSel.hidden = sourceSel.value !== 'muse';
        await creativeCommit(project, () => {
          node.source = sourceSel.value;
          node.accountId = accountSel.value || null;
          node.text = area.value;
        });
      });
      accountSel.addEventListener('change', async () => {
        await creativeCommit(project, () => {
          node.source = 'muse';
          node.accountId = accountSel.value || null;
          node.text = area.value;
        });
      });
      sourceRow.append(sourceSel, accountSel);
      if (node.agentKind) {
        const criteriaInput = document.createElement('input');
        criteriaInput.className = 'agentCriteriaInput';
        criteriaInput.type = 'text';
        criteriaInput.value = node.criteria || '';
        criteriaInput.placeholder = st('criteriaHint');
        criteriaInput.setAttribute('aria-label', st('criteriaLabel'));
        criteriaInput.addEventListener('change', async () => {
          await creativeCommit(project, () => {
            node.criteria = criteriaInput.value;
          });
        });
        box.appendChild(criteriaInput);
        const depRow = el('div', 'agentDepRow');
        depRow.appendChild(el('span', 'agentDepLabel', st('dependsOn') + ':'));
        const upstreamNodes = creativeUpstream(project, node);
        if (!upstreamNodes.length) {
          depRow.appendChild(el('span', 'agentDepNone', st('noDeps')));
        }
        for (const up of upstreamNodes) {
          const chip = el('span', 'agentDepChip', up.role || up.kind);
          const removeDep = shellBtn('agentDepRemove', null, async () => {
            await creativeCommit(project, () => {
              project.edges = creativeEdges(project)
                .filter((e) => !(e.from === up.id && e.to === node.id));
            });
          });
          removeDep.innerHTML = ICON.x;
          removeDep.dataset.tip = st('deleteEdge');
          chip.appendChild(removeDep);
          depRow.appendChild(chip);
        }
        const depSel = document.createElement('select');
        depSel.className = 'agentDepSel';
        depSel.setAttribute('aria-label', st('dependsOn'));
        const depPlaceholder = document.createElement('option');
        depPlaceholder.value = ''; depPlaceholder.textContent = st('addDep');
        depSel.appendChild(depPlaceholder);
        for (const other of project.nodes) {
          if (other.id === node.id || other.kind !== 'prompt') continue;
          if (upstreamNodes.some((u) => u.id === other.id)) continue;
          if (creativeWouldCycle(project, other.id, node.id)) continue;
          const opt = document.createElement('option');
          opt.value = other.id;
          opt.textContent = other.role || st('nodePrompt');
          depSel.appendChild(opt);
        }
        depSel.addEventListener('change', async () => {
          if (!depSel.value) return;
          const from = depSel.value;
          await creativeCommit(project, () => {
            creativeEdges(project).push({
              id: 'e' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
              from, to: node.id,
            });
          });
        });
        depRow.appendChild(depSel);
        box.appendChild(depRow);
      }
      // One Run button for the whole studio: the toolbar
      // Jalankan semua. Cards only carry status, a Batal while
      // this node is actually running, and Ulangi on a failed
      // agent — never their own Run.
      const runRow = el('div', 'nodeRunRow');
      const activeRun = creativeRuns.get(node.id);
      const cancelBtn = shellBtn('btn nodeCancelBtn', st('cancelRun'), async () => {
        const current = creativeRuns.get(node.id);
        if (current && window.api.creativeMuseCancel) {
          status.textContent = st('runErrCancelled');
          await window.api.creativeMuseCancel(current.runId);
        }
      });
      cancelBtn.hidden = !activeRun;
      if (activeRun) {
        status.textContent = creativeRunStageText(activeRun.stage);
      }
      runRow.appendChild(cancelBtn);
      if (node.agentKind && creativeNodeRunState(node) === 'failed'
        && !creativeRunAllState.running) {
        const retryBtn = shellBtn('btn agentRetryBtn', st('retryAgent'),
          () => retryCreativeAgent(project, node));
        runRow.appendChild(retryBtn);
      }
      runRow.hidden = !runRow.querySelector('button:not([hidden])');
      // Card = role/task/status only. The agent result is
      // internal context; the single output lives in the
      // Output final panel below the canvas.
      box.append(sourceRow, runRow, status);
    }
    box.addEventListener('mousedown', () => {
      if (creativeUi.selectedId !== node.id) {
        creativeUi.selectedId = node.id;
        world.querySelectorAll('.creativeNode').forEach((n) =>
          n.classList.toggle('selected', n.dataset.nodeId === node.id));
      }
    });
    headRow.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = node.x || 24;
      const origY = node.y || 24;
      let moved = false;
      const onMove = (ev) => {
        moved = true;
        let nx = origX + (ev.clientX - startX) / creativeUi.zoom;
        let ny = origY + (ev.clientY - startY) / creativeUi.zoom;
        if (creativeUi.snap) { nx = Math.round(nx / 24) * 24; ny = Math.round(ny / 24) * 24; }
        box.style.left = nx + 'px';
        box.style.top = ny + 'px';
        drawCreativeEdges({ [node.id]: { x: nx, y: ny } });
      };
      const onUp = async () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        if (!moved) return;
        const nx = parseFloat(box.style.left) || 0;
        const ny = parseFloat(box.style.top) || 0;
        if (nx === origX && ny === origY) return;
        await creativeCommit(project, () => { node.x = nx; node.y = ny; });
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
    world.appendChild(box);
  }
  drawCreativeEdges();
  // Pan: drag background (or middle-drag anywhere), wheel scrolls
  // vertically, Shift+wheel / horizontal wheel scrolls sideways,
  // Ctrl+wheel zooms toward the cursor. No bounds: cards below the
  // fold are always reachable.
  canvas.addEventListener('mousedown', (e) => {
    const onControl = e.target.closest
      && e.target.closest('.creativeNode, button, select, textarea, input, a');
    if (e.button !== 1 && onControl) return;
    if (e.button !== 0 && e.button !== 1) return;
    e.preventDefault();
    canvas.classList.add('panning');
    const startX = e.clientX - creativeUi.panX;
    const startY = e.clientY - creativeUi.panY;
    const onMove = (ev) => {
      creativeUi.panX = ev.clientX - startX;
      creativeUi.panY = ev.clientY - startY;
      creativeApplyTransform();
    };
    const onUp = () => {
      canvas.classList.remove('panning');
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  });
  canvas.addEventListener('wheel', (e) => {
    const field = e.target.closest
      && e.target.closest('textarea, select, input');
    if (field && !e.ctrlKey && !e.metaKey) {
      // A field only swallows the wheel while its own content can
      // still scroll that way; otherwise the canvas pans, so
      // scrolling over a card still reaches cards below the fold.
      const canScroll = field.scrollHeight > field.clientHeight + 1
        && ((e.deltaY > 0 && field.scrollTop + field.clientHeight < field.scrollHeight - 1)
          || (e.deltaY < 0 && field.scrollTop > 0));
      if (canScroll || field.tagName === 'SELECT' || field.tagName === 'INPUT') return;
    }
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const rect = canvas.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * 0.0015);
      setZoom(creativeUi.zoom * factor,
        { x: e.clientX - rect.left, y: e.clientY - rect.top });
      return;
    }
    let dx = e.deltaX;
    let dy = e.deltaY;
    if (e.shiftKey && !dx) { dx = dy; dy = 0; }
    const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? canvas.clientHeight : 1;
    creativeUi.panX -= dx * unit;
    creativeUi.panY -= dy * unit;
    creativeApplyTransform();
  }, { passive: false });
  creativeView.appendChild(canvas);
  // Exactly one output panel for the whole studio, shown
  // whenever the project has prompt/agent blocks.
  if (project.nodes.some((n) => n.kind === 'prompt')) {
    const finalPanel = el('div', 'creativeFinalPanel');
    finalPanel.id = 'creativeFinalPanel';
    const finalHead = el('div', 'creativeFinalHead');
    finalHead.appendChild(el('h3', null, st('finalTitle')));
    const finalText = creativeFinalText(project);
    const copyFinalBtn = shellBtn('btn', st('copyFinal'), async () => {
      try {
        await navigator.clipboard.writeText(finalText);
        toast('success', st('toastCopied'));
      } catch { toast('error', st('failed', { error: 'clipboard' })); }
    });
    copyFinalBtn.id = 'creativeFinalCopy';
    copyFinalBtn.disabled = !finalText;
    const exportFinalBtn = shellBtn('btn', st('exportMd'),
      () => exportMdBtn.click());
    exportFinalBtn.id = 'creativeFinalExportMd';
    finalHead.append(copyFinalBtn, exportFinalBtn);
    const finalBody = el('div', 'creativeFinalBody');
    finalBody.id = 'creativeFinalBody';
    const finalImage = finalText ? creativeFinalImage(finalText) : null;
    if (finalImage) {
      // One big picture, not raw markdown/URL text. Any remaining
      // caption text stays below it.
      const img = document.createElement('img');
      img.className = 'creativeFinalImage';
      img.src = finalImage.url;
      img.alt = finalImage.alt || st('finalTitle');
      finalBody.appendChild(img);
      if (finalImage.rest) {
        finalBody.appendChild(el('div', 'creativeFinalCaption',
          finalImage.rest));
      }
    } else {
      finalBody.textContent = finalText || st('finalEmpty');
    }
    finalPanel.append(finalHead, finalBody);
    creativeView.appendChild(finalPanel);
  }
  creativeApplyTransform();
  if (creativeUi.fitPending || creativeUi.fittedProjectId !== project.id) {
    requestAnimationFrame(() => {
      const canvasEl = document.getElementById('creativeCanvas');
      const bounds = creativeNodeBounds();
      if (!canvasEl || !bounds || !canvasEl.clientWidth) return;
      const left = creativeUi.panX + bounds.minX * creativeUi.zoom;
      const top = creativeUi.panY + bounds.minY * creativeUi.zoom;
      const right = creativeUi.panX + bounds.maxX * creativeUi.zoom;
      const bottom = creativeUi.panY + bounds.maxY * creativeUi.zoom;
      const outside = left < 8 || top < 8
        || right > canvasEl.clientWidth - 8
        || bottom > canvasEl.clientHeight - 8;
      if (outside) creativeFitView();
      creativeUi.fitPending = false;
      creativeUi.fittedProjectId = project.id;
    });
  }
}
function creativeApplyTransform() {
  const world = document.getElementById('creativeWorld');
  if (world) world.style.transform = creativeTransform();
  const pct = document.getElementById('creativeZoomPct');
  if (pct) pct.textContent = Math.round(creativeUi.zoom * 100) + '%';
  const pos = document.getElementById('creativeCanvasPos');
  if (pos) {
    pos.textContent = Math.round(creativeUi.zoom * 100) + '%'
      + ' \u00b7 x ' + Math.round(-creativeUi.panX / creativeUi.zoom)
      + ', y ' + Math.round(-creativeUi.panY / creativeUi.zoom);
  }
}
function creativeNodeBounds() {
  const nodes = document.querySelectorAll('#creativeWorld .creativeNode');
  if (!nodes.length) return null;
  let minX = Infinity; let minY = Infinity;
  let maxX = -Infinity; let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.offsetLeft);
    minY = Math.min(minY, n.offsetTop);
    maxX = Math.max(maxX, n.offsetLeft + n.offsetWidth);
    maxY = Math.max(maxY, n.offsetTop + n.offsetHeight);
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}
function creativeFitView() {
  const canvas = document.getElementById('creativeCanvas');
  const bounds = creativeNodeBounds();
  if (!canvas || !bounds || !canvas.clientWidth || !canvas.clientHeight) return false;
  const pad = 36;
  const zoom = Math.min(2, Math.max(0.25, Math.min(
    (canvas.clientWidth - pad * 2) / Math.max(1, bounds.width),
    (canvas.clientHeight - pad * 2) / Math.max(1, bounds.height))));
  creativeUi.zoom = Math.round(zoom * 100) / 100;
  creativeUi.panX = (canvas.clientWidth - bounds.width * creativeUi.zoom) / 2
    - bounds.minX * creativeUi.zoom;
  creativeUi.panY = (canvas.clientHeight - bounds.height * creativeUi.zoom) / 2
    - bounds.minY * creativeUi.zoom;
  creativeApplyTransform();
  return true;
}
window.__creativeFitView = creativeFitView;
function creativeTransform() {
  return 'translate(' + creativeUi.panX + 'px,' + creativeUi.panY + 'px) scale(' + creativeUi.zoom + ')';
}


/* ---------- Built-in Brain modal ---------- */
const brainOverlay = makeOverlay('brainOverlay');
let brainTab = 'model';
function openBrainModal(tab) {
  brainTab = tab || 'model';
  renderBrainModal();
  openShellOverlay(brainOverlay);
}
function renderBrainModal() {
  const sh = shellData();
  brainOverlay.innerHTML = '';
  const modal = el('div', 'modal shellModal');
  const head = el('div', 'shellModalHead');
  head.append(el('h2', null, st('brain')), el('p', null, st('brainSub')));
  modal.appendChild(head);
  const tabs = el('div', 'shellTabs');
  for (const [id, label] of [['model', st('model')], ['desktop', st('desktop')], ['mcp', st('mcp')], ['gateway', st('gateway')]]) {
    const b = shellBtn(brainTab === id ? 'active' : '', label, () => { brainTab = id; renderBrainModal(); });
    b.dataset.brainTab = id;
    tabs.appendChild(b);
  }
  modal.appendChild(tabs);
  const body = el('div', 'shellModalBody');
  modal.appendChild(body);
  const foot = el('div', 'shellModalFoot');
  foot.appendChild(shellBtn('btn', st('close'), () => closeShellOverlay(brainOverlay)));
  modal.appendChild(foot);
  brainOverlay.appendChild(modal);

  if (brainTab === 'model') {
    const card = el('div', 'shellCard');
    card.appendChild(el('p', 'hint', st('presets')));
    const presetRow = el('div', 'presetRow');
    const presets = [
      ['OpenAI', 'https://api.openai.com/v1'], ['OpenRouter', 'https://openrouter.ai/api/v1'],
      ['Gemini OpenAI', 'https://generativelanguage.googleapis.com/v1beta/openai'],
      ['DeepSeek', 'https://api.deepseek.com/v1'], ['Local Ollama', 'http://127.0.0.1:11434/v1'],
      ['Magpie Local', 'http://127.0.0.1:3425/v1'],
    ];
    const nameInput = shellInput('text', sh.brain.providerName || 'Built-in Brain');
    const baseInput = shellInput('text', sh.brain.baseUrl || '', 'https://api.openai.com/v1');
    baseInput.id = 'brainBaseUrl';
    const keyInput = shellInput('password', '', sh.brain.hasKey ? sh.brain.keyMasked : 'sk-…');
    keyInput.id = 'brainApiKey';
    const modelInput = shellInput('text', sh.brain.model || '', 'gpt-4o');
    modelInput.id = 'brainModel';
    for (const [label, url] of presets) {
      presetRow.appendChild(shellBtn('presetChip', label, () => { baseInput.value = url; nameInput.value = label; }));
    }
    card.append(presetRow,
      shellField(st('displayName'), nameInput),
      shellField(st('baseUrl'), baseInput),
      shellField(st('apiKey'), keyInput),
      el('p', 'hint', st('apiKeyHint')));
    const modelRow = el('div', 'fieldRow');
    const modelField = shellField(st('modelName'), modelInput);
    const fetchWrap = el('div'); fetchWrap.style.flex = '0 0 auto'; fetchWrap.style.paddingTop = '22px';
    const result = el('div', 'shellResult'); result.id = 'brainResult';
    fetchWrap.appendChild(shellBtn('btn', st('fetchModels'), async () => {
      await saveBrainForm();
      result.textContent = '…';
      const res = window.api.brainFetchModels ? await window.api.brainFetchModels() : null;
      if (res && res.ok) {
        result.textContent = res.models.slice(0, 30).join('\n');
        if (res.models.length && !modelInput.value) modelInput.value = res.models[0];
      } else result.textContent = st('failed', { error: (res && res.error) || '?' });
    }));
    modelRow.append(modelField, fetchWrap);
    card.appendChild(modelRow);
    const visionRow = el('label', 'checkRow');
    const visionCb = document.createElement('input'); visionCb.type = 'checkbox'; visionCb.checked = !!sh.brain.vision;
    visionRow.append(visionCb, el('span', null, st('vision')));
    card.appendChild(visionRow);
    async function saveBrainForm() {
      if (window.api.brainSave) {
        await window.api.brainSave({
          providerName: nameInput.value.trim(), baseUrl: baseInput.value.trim(),
          model: modelInput.value.trim(), vision: visionCb.checked,
          apiKey: keyInput.value.trim() || undefined,
        });
      }
    }
    card.appendChild(shellBtn('btn primary', st('save'), async () => {
      await saveBrainForm();
      result.textContent = st('saved');
      toast('success', st('toastSaved'));
    }));
    body.appendChild(card);

    const testCard = el('div', 'shellCard');
    testCard.appendChild(el('h3', null, st('testChat')));
    const promptInput = shellInput('text', st('testPrompt'));
    const testOut = el('div', 'shellResult');
    testCard.append(shellField(st('testChat'), promptInput),
      shellBtn('btn', st('send'), async () => {
        await saveBrainForm();
        testOut.textContent = '…';
        const res = window.api.brainChat ? await window.api.brainChat({ prompt: promptInput.value }) : null;
        testOut.textContent = res && res.ok ? res.text : st('failed', { error: (res && res.error) || '?' });
      }), testOut);
    body.appendChild(testCard);
    body.appendChild(result);
  }

  if (brainTab === 'desktop') {
    const card = el('div', 'shellCard');
    const status = el('span', 'statusPill', st('desktopStatus'));
    card.append(el('h3', null, st('desktop')), el('p', 'hint', st('desktopHint')), status);
    const dc = sh.desktopControl || {};
    const modeSelect = shellSelect([['ask', st('desktopAsk')], ['auto', st('desktopAuto')]], dc.mode || 'ask');
    const blockArea = document.createElement('textarea');
    blockArea.value = dc.blocklist || ''; blockArea.rows = 4;
    card.append(shellField(st('desktopMode'), modeSelect), shellField(st('desktopBlock'), blockArea),
      shellBtn('btn primary', st('save'), async () => {
        if (window.api.saveShell) {
          await window.api.saveShell({ desktopControl: { enabled: false, mode: modeSelect.value, blocklist: blockArea.value } });
        }
      }));
    body.appendChild(card);
  }

  if (brainTab === 'mcp') {
    const card = el('div', 'shellCard');
    card.append(el('h3', null, st('mcp')), el('p', 'hint', st('mcpHint')));
    const servers = sh.mcpServers || [];
    if (!servers.length) card.appendChild(el('p', 'hint', st('mcpEmpty')));
    for (const server of servers) {
      const row = el('div', 'mcpRow');
      const out = el('span', 'shellResult');
      row.append(el('span', 'grow', server.name + ' · ' + server.url),
        shellBtn('btn', st('mcpTest'), async () => {
          out.textContent = '…';
          const res = window.api.mcpTest ? await window.api.mcpTest({ url: server.url }) : null;
          out.textContent = res && res.ok ? 'OK' : st('failed', { error: (res && res.error) || '?' });
        }),
        (() => {
          const b = shellBtn('btn danger iconOnly', null, async () => {
            if (window.api.saveShell) {
              await window.api.saveShell({ mcpServers: servers.filter((s) => s.id !== server.id) });
            }
            renderBrainModal();
          });
          b.innerHTML = ICON.x;
          return b;
        })(), out);
      card.appendChild(row);
    }
    const nameInput = shellInput('text', '', st('mcpName'));
    const urlInput = shellInput('text', '', 'http://127.0.0.1:3000/mcp');
    card.append(shellField(st('mcpName'), nameInput), shellField(st('mcpUrl'), urlInput),
      shellBtn('btn primary', st('mcpAdd'), async () => {
        if (!nameInput.value.trim() || !urlInput.value.trim()) return;
        if (window.api.saveShell) {
          await window.api.saveShell({
            mcpServers: servers.concat([{
              id: 'mcp-' + Date.now(), name: nameInput.value.trim(),
              transport: 'http', url: urlInput.value.trim(), command: '',
            }]),
          });
        }
        renderBrainModal();
      }));
    body.appendChild(card);
  }

  if (brainTab === 'gateway') {
    const gw = sh.gateway || {};
    const card = el('div', 'shellCard');
    const headRow = el('div', 'rowSpread');
    headRow.append(el('h3', null, st('gwTitle')),
      el('span', 'statusPill' + (gw.running ? ' on' : ''), gw.running ? st('gwRunning') : st('gwStopped')));
    card.append(headRow, el('p', 'hint', st('gwHint')));
    let enabled = !!gw.running;
    card.appendChild(switchRow(st('gwEnable'), enabled, (v) => { enabled = v; }));
    const portInput = shellInput('number', gw.port || 19735);
    portInput.id = 'gatewayPort';
    const baseInput = shellInput('text', 'http://127.0.0.1:' + (gw.port || 19735) + '/v1');
    baseInput.readOnly = true;
    const tokenInput = shellInput('text', gw.hasToken ? gw.tokenMasked : '');
    tokenInput.readOnly = true; tokenInput.id = 'gatewayToken';
    const result = el('div', 'shellResult'); result.id = 'gatewayResult';
    const applyGateway = async (resetToken) => {
      result.textContent = '…';
      const res = window.api.gatewaySet
        ? await window.api.gatewaySet({ enabled, port: Number(portInput.value), resetToken: !!resetToken })
        : null;
      if (res && res.ok) {
        baseInput.value = 'http://127.0.0.1:' + res.port + '/v1';
        if (res.token) tokenInput.value = res.token;
        result.textContent = (res.running ? st('gwRunning') : st('gwStopped')) + ' · ' + baseInput.value;
        toast('success', result.textContent);
      } else { result.textContent = st('failed', { error: (res && res.error) || '?' }); toast('error', result.textContent); }
      setTimeout(renderBrainModal, 400);
    };
    card.append(shellField(st('gwPort'), portInput), shellField(st('gwBase'), baseInput),
      shellField(st('gwToken'), tokenInput));
    const btnRow = el('div', 'presetRow');
    btnRow.append(
      shellBtn('btn primary', st('save'), () => applyGateway(false)),
      shellBtn('btn', st('gwReset'), () => applyGateway(true)),
      shellBtn('btn', st('gwCopy'), async () => {
        try { await navigator.clipboard.writeText(baseInput.value); result.textContent = st('copied'); toast('success', st('toastCopied')); }
        catch { result.textContent = baseInput.value; }
      }));
    card.append(btnRow, result);
    body.appendChild(card);
  }
}

/* ---------- Settings modal (sectioned, video style) ---------- */
const settingsOverlay = makeOverlay('settingsModal');
let settingsSection = 'general';
function openSettingsModal(section) {
  settingsSection = section || 'general';
  renderSettingsModal();
  openShellOverlay(settingsOverlay);
}
let settingsQuery = '';
const settingsChanged = new Set();
function renderSettingsModal() {
  const sh = shellData();
  const set = state.settings || {};
  settingsOverlay.innerHTML = '';
  const modal = el('div', 'modal');
  const layout = el('div', 'settingsLayout');
  const nav = el('nav', 'settingsNav');
  nav.appendChild(el('h2', null, st('settings')));
  const sections = [
    ['general', st('setGeneral')], ['appearance', st('setAppearance')],
    ['aisync', st('setAiSync')], ['notifications', st('setNotif')],
    ['integrations', st('setIntegrations')], ['network', st('setNetwork')],
  ];
  const navButtons = {};
  for (const [id, label] of sections) {
    const b = shellBtn(settingsSection === id && !settingsQuery ? 'active' : '', label, () => {
      settingsSection = id;
      settingsQuery = '';
      renderSettingsModal();
    });
    b.dataset.section = id;
    if (settingsChanged.has(id)) b.appendChild(el('span', 'navChanged'));
    navButtons[id] = b;
    nav.appendChild(b);
  }
  const navFoot = el('div', 'navFoot', 'Omni Gate v' + (state.version || '1.2.0'));
  nav.appendChild(navFoot);
  const rightCol = el('div');
  rightCol.style.cssText = 'flex:1;display:flex;flex-direction:column;min-width:0;min-height:0';
  const searchWrap = el('div'); searchWrap.id = 'settingsSearchWrap';
  searchWrap.style.paddingTop = '22px';
  const search = document.createElement('input');
  search.id = 'settingsSearch';
  search.type = 'text'; search.autocomplete = 'off'; search.spellcheck = false;
  search.placeholder = st('setSearch');
  search.value = settingsQuery;
  searchWrap.appendChild(search);
  const body = el('div', 'settingsBody');
  body.style.paddingTop = '4px';
  rightCol.append(searchWrap, body);
  layout.append(nav, rightCol);
  modal.appendChild(layout);
  const foot = el('div', 'shellModalFoot');
  foot.appendChild(shellBtn('btn primary', st('close'), () => closeShellOverlay(settingsOverlay)));
  modal.appendChild(foot);
  settingsOverlay.appendChild(modal);

  const setSettings = (partial) => window.api.setSettings(partial);
  const saveShell = (partial) => window.api.saveShell && window.api.saveShell(partial);
  const sectionEls = {};
  const makeSection = (id, label) => {
    const wrap = el('div', 'settingsSectionBlock');
    wrap.dataset.section = id;
    wrap.appendChild(el('h3', null, label));
    const card = el('div', 'shellCard');
    wrap.appendChild(card);
    body.appendChild(wrap);
    sectionEls[id] = { wrap, card };
    card.addEventListener('change', (e) => {
      settingsChanged.add(id);
      const row = e.target.closest('.settingRow');
      if (row) row.classList.add('changed');
      if (navButtons[id] && !navButtons[id].querySelector('.navChanged')) {
        navButtons[id].appendChild(el('span', 'navChanged'));
      }
    });
    return card;
  };
  const cards = {};
  for (const [id, label] of sections) cards[id] = makeSection(id, label);

  { // general
    const card = cards.general;
    const langSelect = shellSelect([['id', 'Indonesia'], ['en', 'English']], state.locale);
    langSelect.addEventListener('change', () => window.api.setLocale(langSelect.value));
    const langRow = el('div', 'settingRow');
    langRow.append(el('span', 'settingLabel', st('language')), langSelect);
    card.appendChild(langRow);
    const dirRow = el('div', 'settingRow');
    const dirLabel = el('span', 'settingLabel', st('downloadDir'));
    dirLabel.appendChild(el('div', 'settingHint', set.downloadDir || 'Downloads'));
    dirRow.append(dirLabel, shellBtn('btn', st('pick'), async () => {
      await window.api.pickDownloadDir();
      setTimeout(renderSettingsModal, 300);
    }));
    card.appendChild(dirRow);
    card.appendChild(switchRow(st('tray'), set.trayMinimize, (v) => setSettings({ trayMinimize: v })));
    const keepInput = shellInput('number', set.keepAliveMax || 8);
    keepInput.style.width = '90px';
    keepInput.addEventListener('change', () => setSettings({ keepAliveMax: Number(keepInput.value) }));
    const keepRow = el('div', 'settingRow');
    keepRow.append(el('span', 'settingLabel', st('keepAlive')), keepInput);
    card.appendChild(keepRow);
    const idleInput = shellInput('number', set.idleReclaimMin || 0);
    idleInput.style.width = '90px';
    idleInput.addEventListener('change', () => setSettings({ idleReclaimMin: Number(idleInput.value) }));
    const idleRow = el('div', 'settingRow');
    idleRow.append(el('span', 'settingLabel', st('idleReclaim')), idleInput);
    card.appendChild(idleRow);
  }
  { // appearance
    const card = cards.appearance;
    const accentRow = el('div', 'settingRow');
    accentRow.appendChild(el('span', 'settingLabel', st('accent')));
    const dots = el('span', 'accentRow');
    for (const [name, colors] of Object.entries(ACCENTS)) {
      const dot = shellBtn('accentDot' + (sh.accent === name ? ' active' : ''), '', () => {
        settingsChanged.add('appearance');
        accentRow.classList.add('changed');
        saveShell({ accent: name });
      });
      dot.style.background = colors[0];
      dot.dataset.accent = name;
      dot.dataset.tip = name;
      dot.setAttribute('aria-label', name);
      dots.appendChild(dot);
    }
    accentRow.appendChild(dots);
    card.appendChild(accentRow);
    const densitySelect = shellSelect(
      [['comfortable', st('comfortable')], ['compact', st('compact')]], sh.density || 'comfortable');
    densitySelect.id = 'densitySelect';
    densitySelect.addEventListener('change', () => saveShell({ density: densitySelect.value }));
    const densityRow = el('div', 'settingRow');
    densityRow.append(el('span', 'settingLabel', st('density')), densitySelect);
    card.appendChild(densityRow);
    const zoomSelect = shellSelect(
      [70, 80, 90, 100, 110, 125, 150].map((z) => [String(z), z + '%']), String(set.uiScale || 100));
    zoomSelect.addEventListener('change', () => setSettings({ uiScale: Number(zoomSelect.value) }));
    const zoomRow = el('div', 'settingRow');
    zoomRow.append(el('span', 'settingLabel', st('uiZoom')), zoomSelect);
    card.appendChild(zoomRow);
    card.appendChild(switchRow(st('frosted'), sh.frosted !== false, (v) => saveShell({ frosted: v })));
    card.appendChild(switchRow(st('reduceMotion'), !!sh.reduceMotion, (v) => saveShell({ reduceMotion: v })));
    card.appendChild(switchRow(st('performance'), !!sh.performance, (v) => saveShell({ performance: v })));
  }
  { // ai & sync
    const card = cards.aisync;
    const syncOut = el('div', 'shellResult'); syncOut.id = 'syncSettingsResult';
    const syncExportBtn = shellBtn('btn', st('syncExport'), async () => {
      syncOut.textContent = (await window.__exportSync()) || '';
    });
    syncExportBtn.id = 'syncExportBtn';
    const syncImportBtn = shellBtn('btn', st('syncImport'), async () => {
      syncOut.textContent = (await window.__importSync()) || '';
    });
    syncImportBtn.id = 'syncImportBtn';
    const row1 = el('div', 'presetRow');
    row1.append(syncExportBtn, syncImportBtn);
    card.append(row1, syncOut);
    card.appendChild(el('h3', null, st('backup')));
    const passInput = shellInput('password', '', st('backupPass'));
    const backupOut = el('div', 'shellResult');
    card.append(shellField(st('backupPass'), passInput));
    const row2 = el('div', 'presetRow');
    row2.append(
      shellBtn('btn primary backupExportBtn', st('backupExport'), async () => {
        const res = await window.api.exportBackup(passInput.value);
        backupOut.textContent = res && res.ok ? (res.path || st('saved')) : st('failed', { error: (res && (res.error || res.code)) || '?' });
        toast(res && res.ok ? 'success' : 'error', backupOut.textContent);
      }),
      shellBtn('btn backupImportBtn', st('backupImport'), async () => {
        const res = await window.api.importBackup(passInput.value);
        backupOut.textContent = res && res.ok ? st('saved') : st('failed', { error: (res && (res.error || res.code)) || '?' });
        toast(res && res.ok ? 'success' : 'error', backupOut.textContent);
      }));
    card.append(row2, backupOut);
  }
  { // notifications
    const card = cards.notifications;
    card.appendChild(switchRow(st('notifDone'), set.notifyDownload !== false,
      (v) => setSettings({ notifyDownload: v })));
    card.appendChild(switchRow(st('notifSound'), !!set.notifySound,
      (v) => setSettings({ notifySound: v })));
  }
  { // integrations
    const card = cards.integrations;
    card.appendChild(el('p', 'hint', st('cookieHint')));
    const gw = sh.gateway || {};
    const gwRow = el('div', 'settingRow');
    gwRow.append(el('span', 'settingLabel', st('gatewaySummary') + ' · '
      + (gw.running ? st('gwRunning') : st('gwStopped')) + ' · 127.0.0.1:' + (gw.port || 19735)),
      el('span'));
    card.appendChild(gwRow);
  }
  { // network
    const card = cards.network;
    const proxyRow = el('div', 'settingRow');
    proxyRow.append(el('span', 'settingLabel', st('proxyStatus') + ': '
      + (state.proxy.activeName || st('poolNone'))),
      el('span'));
    card.appendChild(proxyRow);
    card.appendChild(el('h3', null, st('appLog')));
    card.appendChild(el('div', 'logBox', (state.appLog || []).join('\n') || '—'));
    const row = el('div', 'presetRow'); row.style.marginTop = '14px';
    row.appendChild(shellBtn('btn', st('openData'), () => window.api.openDataFolder && window.api.openDataFolder()));
    card.appendChild(row);
  }

  const emptyMsg = el('p', 'settingsSearchEmpty');
  emptyMsg.hidden = true;
  body.appendChild(emptyMsg);
  const applyFilter = () => {
    const q = settingsQuery.trim().toLowerCase();
    let anyVisible = false;
    for (const [id, label] of sections) {
      const { wrap, card } = sectionEls[id];
      if (!q) {
        wrap.hidden = id !== settingsSection;
        card.querySelectorAll('.settingRow, .shellField, .presetRow, h3, p.hint, .logBox')
          .forEach((row) => { row.hidden = false; });
        if (!wrap.hidden) anyVisible = true;
        continue;
      }
      const labelMatches = label.toLowerCase().includes(q);
      let sectionMatches = labelMatches;
      const rows = card.querySelectorAll('.settingRow, .shellField, .presetRow');
      rows.forEach((row) => {
        const match = labelMatches || row.textContent.toLowerCase().includes(q);
        row.hidden = !match;
        if (match) sectionMatches = true;
      });
      card.querySelectorAll('h3, p.hint, .logBox').forEach((row) => {
        row.hidden = !(sectionMatches && row.textContent.toLowerCase().includes(q));
      });
      wrap.hidden = !sectionMatches;
      if (sectionMatches) anyVisible = true;
    }
    emptyMsg.hidden = anyVisible;
    if (!anyVisible) emptyMsg.textContent = st('setNoMatch', { q: settingsQuery.trim() });
    for (const [id] of sections) {
      navButtons[id].classList.toggle('active', !q && id === settingsSection);
    }
  };
  search.addEventListener('input', () => {
    settingsQuery = search.value;
    applyFilter();
  });
  applyFilter();
}


/* ---------- Command palette ---------- */
const paletteOverlay = makeOverlay('paletteOverlay');
let paletteItems = [];
let paletteIndex = 0;
function fuzzyScore(query, text) {
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (!q) return 1;
  if (t.includes(q)) return 100 - t.indexOf(q);
  let qi = 0; let score = 0; let streak = 0;
  for (let i = 0; i < t.length && qi < q.length; i += 1) {
    if (t[i] === q[qi]) { qi += 1; streak += 1; score += 2 + streak; }
    else streak = 0;
  }
  return qi === q.length ? score : -1;
}
function paletteActions() {
  const items = [];
  const order = [];
  order.push(...sortAccounts(state.accounts.filter((a) => a.favorite)));
  for (const service of state.services) {
    order.push(...sortAccounts(state.accounts.filter(
      (a) => a.serviceId === service.id && !a.favorite)));
  }
  order.forEach((account, idx) => {
    items.push({
      id: 'account:' + account.id,
      label: account.name, kind: st('kindAccount'), cat: st('kindAccount'),
      hint: idx < 9 ? st('paletteHintAccount', { n: idx + 1 }) : '',
      run: async () => { await window.api.switchAccount(account.id); goTab('accounts'); },
    });
  });
  items.push({
    id: 'tab:accounts',
    label: st('actAccounts'), kind: st('kindTab'), cat: st('kindTab'),
    hint: 'Ctrl+Tab', run: () => goTab('accounts'),
  });
  for (const tab of SHELL_TABS) {
    items.push({
      id: 'tab:' + tab.id,
      label: st('goTab', { name: st(tab.id) }), kind: st('kindTab'), cat: st('kindTab'),
      hint: 'Ctrl+Tab', run: () => goTab(tab.id),
    });
  }
  items.push(
    { id: 'action:add', label: st('actAddAccount'), kind: st('kindAction'), cat: st('kindAction'), hint: 'Ctrl+N', run: () => openNameModal('add') },
    { id: 'action:overview', label: st('actOverview'), kind: st('kindAction'), cat: st('kindAction'), hint: '', run: () => window.api.setMainView('overview') },
    { id: 'action:brain', label: st('actBrain'), kind: st('kindAction'), cat: st('kindAction'), hint: '', run: () => openBrainModal('model') },
    { id: 'action:theme', label: st('actTheme'), kind: st('kindAction'), cat: st('kindAction'), hint: '', run: () => window.api.setTheme(state.theme === 'light' ? 'dark' : 'light') },
    { id: 'action:shortcuts', label: st('actShortcuts'), kind: st('kindAction'), cat: st('kindAction'), hint: 'Ctrl+/', run: () => openShortcutsModal() });
  for (const [section, label] of [
    ['general', st('setGeneral')], ['appearance', st('setAppearance')],
    ['aisync', st('setAiSync')], ['notifications', st('setNotif')],
    ['integrations', st('setIntegrations')], ['network', st('setNetwork')],
  ]) {
    items.push({
      id: 'settings:' + section,
      label: st('settings') + ' · ' + label, kind: st('kindSettings'), cat: st('kindSettings'),
      hint: 'Ctrl+,', run: () => openSettingsModal(section),
    });
  }
  return items;
}
async function recordPaletteRecent(id) {
  const recent = [id, ...(shellData().paletteRecent || []).filter((x) => x !== id)].slice(0, 8);
  if (window.api.saveShell) await window.api.saveShell({ paletteRecent: recent });
}
function openPalette() {
  paletteOverlay.innerHTML = '';
  const box = el('div'); box.id = 'paletteBox';
  const input = document.createElement('input');
  input.id = 'paletteInput'; input.placeholder = st('palettePlaceholder'); input.autocomplete = 'off';
  const list = el('div'); list.id = 'paletteList';
  box.append(input, list);
  paletteOverlay.appendChild(box);
  const all = paletteActions();
  const draw = () => {
    const q = input.value.trim();
    let groups;
    if (!q) {
      const recentIds = shellData().paletteRecent || [];
      const recent = recentIds.map((id) => all.find((i) => i.id === id)).filter(Boolean);
      groups = [];
      if (recent.length) groups.push([st('kindRecent'), recent]);
      for (const cat of [st('kindAccount'), st('kindTab'), st('kindAction'), st('kindSettings')]) {
        const items = all.filter((i) => i.cat === cat);
        if (items.length) groups.push([cat, items]);
      }
    } else {
      const scored = all
        .map((item) => ({ item, score: fuzzyScore(q, item.label + ' ' + item.cat) }))
        .filter((x) => x.score >= 0)
        .sort((a, b) => b.score - a.score);
      groups = [];
      for (const cat of [st('kindAccount'), st('kindTab'), st('kindAction'), st('kindSettings')]) {
        const items = scored.filter((x) => x.item.cat === cat).map((x) => x.item);
        if (items.length) groups.push([cat, items]);
      }
    }
    paletteItems = groups.flatMap(([, items]) => items);
    paletteIndex = Math.min(paletteIndex, Math.max(0, paletteItems.length - 1));
    list.innerHTML = '';
    if (!paletteItems.length) {
      list.appendChild(emptyState(
        '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.6-4.6"/>',
        st('paletteEmpty'), st('palettePlaceholder')));
    }
    let flatIdx = -1;
    for (const [cat, items] of groups) {
      list.appendChild(el('div', 'paletteCat', cat));
      for (const item of items) {
        flatIdx += 1;
        const idx = flatIdx;
        const b = shellBtn('paletteItem' + (idx === paletteIndex ? ' sel' : ''), null, () => {
          closeShellOverlay(paletteOverlay);
          recordPaletteRecent(item.id);
          item.run();
        });
        b.dataset.paletteId = item.id;
        b.append(el('span', 'palLabel', item.label));
        if (item.hint) b.appendChild(el('span', 'palHint', item.hint));
        b.appendChild(el('span', 'kind', item.kind));
        b.addEventListener('mouseenter', () => {
          if (paletteIndex !== idx) { paletteIndex = idx; draw(); }
        });
        list.appendChild(b);
      }
    }
    const sel = list.querySelector('.paletteItem.sel');
    if (sel) sel.scrollIntoView({ block: 'nearest' });
  };
  input.addEventListener('input', () => { paletteIndex = 0; draw(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); paletteIndex = Math.min(paletteIndex + 1, paletteItems.length - 1); draw(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); paletteIndex = Math.max(paletteIndex - 1, 0); draw(); }
    else if (e.key === 'Enter') {
      const item = paletteItems[paletteIndex];
      if (item) {
        closeShellOverlay(paletteOverlay);
        recordPaletteRecent(item.id);
        item.run();
      }
    }
  });
  paletteIndex = 0;
  draw();
  openShellOverlay(paletteOverlay);
  input.focus();
}

/* ---------- Shortcut help + global shortcuts ---------- */
const shortcutsOverlay = makeOverlay('shortcutsOverlay');
function openShortcutsModal() {
  shortcutsOverlay.innerHTML = '';
  const modal = el('div', 'modal');
  modal.style.width = '520px';
  modal.append(el('h2', null, st('shortcutsTitle')), el('p', null, st('shortcutsSub')));
  const grid = el('div', 'shortcutGrid');
  for (const [label, keys] of [
    [st('scPalette'), 'Ctrl+K / Ctrl+Shift+P'],
    [st('scTabs'), 'Ctrl+Tab / Ctrl+Shift+Tab'],
    [st('scAccounts'), 'Ctrl+1 … Ctrl+9'],
    [st('scSettings'), 'Ctrl+,'],
    [st('scNew'), 'Ctrl+N'],
    [st('scSplit'), 'Ctrl+Shift+S'],
    [st('scHelp'), '? / Ctrl+/'],
    [st('scZoom'), 'Ctrl++ / Ctrl+- / Ctrl+0'],
    [st('scEsc'), 'Esc'],
  ]) {
    grid.append(el('span', null, label), el('kbd', null, keys));
  }
  modal.appendChild(grid);
  const row = el('div', 'row');
  row.style.marginTop = '18px';
  row.appendChild(shellBtn('btn primary', st('close'), () => closeShellOverlay(shortcutsOverlay)));
  modal.appendChild(row);
  shortcutsOverlay.appendChild(modal);
  openShellOverlay(shortcutsOverlay);
}
function cycleShellTab(dir) {
  const hidden = new Set(shellData().hiddenTabs || []);
  const tabs = ['accounts', ...SHELL_TABS.map((t) => t.id).filter((id) => !hidden.has(id))];
  const idx = tabs.indexOf(shellCurrentTab);
  const next = tabs[(idx + dir + tabs.length) % tabs.length];
  goTab(next);
}
function runShellShortcut(action) {
  if (action === 'palette') openPalette();
  else if (action === 'next-tab') cycleShellTab(1);
  else if (action === 'prev-tab') cycleShellTab(-1);
  else if (action === 'settings') openSettingsModal('general');
  else if (action === 'new-account') openNameModal('add');
  else if (action === 'split') goTab('split');
  else if (action === 'help') openShortcutsModal();
  else if (action === 'escape') closeTopOverlay();
}
function closeTopOverlay() {
  closeContextMenu();
  hideTooltip();
  for (const overlay of [paletteOverlay, shortcutsOverlay, brainOverlay, settingsOverlay,
    customizeOverlay, poolOverlay]) {
    if (overlay.classList.contains('show')) { closeShellOverlay(overlay); return; }
  }
}
if (window.api.onShellShortcut) {
  window.api.onShellShortcut((data) => runShellShortcut(data && data.action));
}
document.addEventListener('keydown', (e) => {
  const target = e.target;
  const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA'
    || target.tagName === 'SELECT' || target.isContentEditable);
  if (e.key === 'Escape') { closeTopOverlay(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key === 'Tab') {
    e.preventDefault();
    cycleShellTab(e.shiftKey ? -1 : 1);
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    const key = e.key.toLowerCase();
    if (key === 'k' || (key === 'p' && e.shiftKey)) { e.preventDefault(); openPalette(); }
    else if (key === ',') { e.preventDefault(); openSettingsModal('general'); }
    else if (key === 'n' && !e.shiftKey) { e.preventDefault(); openNameModal('add'); }
    else if (key === 's' && e.shiftKey) { e.preventDefault(); goTab('split'); }
    else if (key === '/') { e.preventDefault(); openShortcutsModal(); }
    else if (key === 'z' && shellCurrentTab === 'creative' && !typing) {
      e.preventDefault();
      const project = creativeProjects().find((p) => p.id === creativeProjectId);
      if (project) { if (e.shiftKey) creativeRedo(project); else creativeUndo(project); }
    } else if (key === 'y' && shellCurrentTab === 'creative' && !typing) {
      e.preventDefault();
      const project = creativeProjects().find((p) => p.id === creativeProjectId);
      if (project) creativeRedo(project);
    }
    return;
  }
  if (e.key === '?' && !typing) {
    e.preventDefault();
    openShortcutsModal();
  }
});


/* ---------- Public proxies (built-ins + active finder) ---------- */
const PUB_COUNTRIES = ['us', 'jp', 'sg', 'de', 'nl', 'gb', 'fr', 'ca', 'au', 'kr', 'hk', 'id'];
let pubSearch = {
  running: false, phase: '', country: 'us', tested: 0, total: 0,
  found: [], error: '', poolId: '',
};
let pubTestAllRunning = false;
if (window.api.onPublicProxyProgress) {
  window.api.onPublicProxyProgress((data) => {
    if (!data) return;
    if (data.phase === 'testing-builtins' || data.phase === 'done-builtins') {
      pubTestAllRunning = data.phase === 'testing-builtins';
      if (shellCurrentTab === 'proxies') renderProxiesMain();
      return;
    }
    pubSearch.tested = data.tested || 0;
    pubSearch.total = data.total || 0;
    if (Array.isArray(data.found)) pubSearch.found = data.found;
    if (data.phase === 'error') {
      pubSearch.running = false;
      pubSearch.phase = 'error';
      pubSearch.error = data.error || '?';
    } else if (data.phase === 'done' || data.phase === 'cancelled') {
      pubSearch.running = false;
      pubSearch.phase = data.phase;
    } else {
      pubSearch.running = true;
      pubSearch.phase = data.phase;
    }
    if (shellCurrentTab === 'proxies') renderProxiesMain();
  });
}
function pubStatusPill(preset) {
  if (!preset.lastTestedAt) return el('span', 'statusPill', st('pubUntested'));
  if (!preset.lastTestOk) return el('span', 'statusPill pubDead', st('pubDead'));
  return el('span', 'statusPill on',
    st('pubActive') + (Number.isFinite(preset.lastLatencyMs) ? ' · ' + preset.lastLatencyMs + ' ms' : ''));
}
async function pubUseGlobal(payload, btn) {
  if (btn) btn.disabled = true;
  const res = window.api.publicProxyUse
    ? await window.api.publicProxyUse({ ...payload, mode: 'global' }) : null;
  if (btn) btn.disabled = false;
  if (res && res.ok) toast('success', st('pubUsed', { name: res.preset.name }));
  else toast('error', st('failed', { error: (res && (res.error || res.code)) || '?' }));
  if (shellCurrentTab === 'proxies') renderProxiesMain();
}
async function pubAddToPool(payload, poolId, btn) {
  if (!poolId) return;
  if (btn) btn.disabled = true;
  const res = window.api.publicProxyUse
    ? await window.api.publicProxyUse({ ...payload, mode: 'pool', poolId }) : null;
  if (btn) btn.disabled = false;
  if (res && res.ok) toast('success', st('pubAddedPool', { name: res.preset.name }));
  else toast('error', st('failed', { error: (res && (res.error || res.code)) || '?' }));
  if (shellCurrentTab === 'proxies') renderProxiesMain();
}
function renderPublicProxies() {
  const section = el('section', 'pubSection');
  section.id = 'publicProxySection';
  section.append(el('h3', 'pubTitle', st('pubTitle')),
    el('p', 'pubWarn', st('pubWarn')));

  // Built-in presets (seeded in main, deletable = hidden for good).
  const builtins = (state.proxy.presets || []).filter((p) => p.builtin);
  const builtinCard = el('div', 'creativeCard pubCard');
  const head = el('div', 'pubHead');
  head.append(el('h3', null, st('pubBuiltin')));
  const testAllBtn = shellBtn('btn', pubTestAllRunning
    ? st('testingNodes') : st('pubTestAll'), async () => {
    pubTestAllRunning = true;
    renderProxiesMain();
    const res = window.api.publicProxyTestAll
      ? await window.api.publicProxyTestAll() : null;
    pubTestAllRunning = false;
    if (res && res.ok) {
      const okCount = res.results.filter((r) => r.ok).length;
      toast(okCount ? 'success' : 'error',
        st('pubBuiltin') + ': ' + okCount + '/' + res.results.length + ' ' + st('pubActive'));
    } else if (res) {
      toast('error', st('failed', { error: res.error || res.code || '?' }));
    }
    renderProxiesMain();
  });
  testAllBtn.id = 'pubTestAllBtn';
  testAllBtn.disabled = pubTestAllRunning || pubSearch.running || !builtins.length;
  head.appendChild(testAllBtn);
  builtinCard.appendChild(head);
  if (!builtins.length) {
    builtinCard.appendChild(el('p', 'poolMeta', st('poolNone')));
  }
  for (const preset of builtins) {
    const row = el('div', 'poolNodeRow pubRow');
    row.dataset.presetId = preset.id;
    const grow = el('span', 'grow');
    grow.append(el('div', 'nodeName', preset.name),
      el('div', 'nodeMeta', 'socks5://' + preset.host + ':' + preset.port
        + (preset.lastExitIp ? ' · ' + st('pubExitIp') + ' ' + preset.lastExitIp : '')));
    row.append(grow, pubStatusPill(preset));
    if (preset.id === state.proxy.activeId) {
      row.appendChild(el('span', 'statusPill on', st('activeNode')));
    }
    const testBtn = shellBtn('btn pubBtn', st('pubTest'), async () => {
      testBtn.disabled = true;
      testBtn.textContent = st('testingNodes');
      const res = await window.api.testProxy({
        id: preset.id, name: preset.name, type: 'socks5',
        host: preset.host, port: preset.port, username: '', password: '',
      });
      toast(res && res.ok ? 'success' : 'error', res && res.ok
        ? preset.name + ' · ' + res.latencyMs + ' ms · ' + res.ip
        : preset.name + ' · ' + st('pubDead'));
      renderProxiesMain();
    });
    testBtn.dataset.pubTest = preset.id;
    const useBtn = shellBtn('btn primary pubBtn', st('pubUse'), () => pubUseGlobal({
      country: preset.country, host: preset.host, port: preset.port,
      latencyMs: preset.lastLatencyMs, exitIp: preset.lastExitIp,
    }, useBtn));
    useBtn.dataset.pubUse = preset.id;
    row.append(testBtn, useBtn);
    builtinCard.appendChild(row);
  }
  section.appendChild(builtinCard);

  // Active-proxy finder (ProxyScrape list, sequential real tests).
  const findCard = el('div', 'creativeCard pubCard');
  findCard.appendChild(el('h3', null, st('pubFind')));
  const controls = el('div', 'pubControls');
  const countrySelect = shellSelect(
    PUB_COUNTRIES.map((code) => [code, code.toUpperCase()]), pubSearch.country);
  countrySelect.id = 'pubCountrySelect';
  countrySelect.setAttribute('aria-label', st('pubCountry'));
  countrySelect.disabled = pubSearch.running;
  countrySelect.addEventListener('change', () => { pubSearch.country = countrySelect.value; });
  const findBtn = shellBtn('btn primary', st('pubFind'), async () => {
    pubSearch = {
      ...pubSearch, running: true, phase: 'fetching',
      country: countrySelect.value, tested: 0, total: 0, found: [], error: '',
    };
    renderProxiesMain();
    const res = window.api.publicProxySearch
      ? await window.api.publicProxySearch(countrySelect.value) : null;
    pubSearch.running = false;
    if (res && res.ok) {
      pubSearch.phase = res.cancelled ? 'cancelled' : 'done';
      pubSearch.tested = res.tested;
      pubSearch.total = res.total;
      pubSearch.found = res.results;
    } else if (res) {
      pubSearch.phase = 'error';
      pubSearch.error = res.error || res.code || '?';
      if (Array.isArray(res.results)) pubSearch.found = res.results;
    }
    renderProxiesMain();
  });
  findBtn.id = 'pubFindBtn';
  findBtn.disabled = pubSearch.running || pubTestAllRunning;
  controls.append(countrySelect, findBtn);
  if (pubSearch.running) {
    const cancelBtn = shellBtn('btn', st('pubCancel'), async () => {
      if (window.api.publicProxyCancel) await window.api.publicProxyCancel();
    });
    cancelBtn.id = 'pubCancelBtn';
    controls.appendChild(cancelBtn);
  }
  findCard.appendChild(controls);

  const status = el('p', 'pubStatus');
  status.id = 'pubSearchStatus';
  status.setAttribute('aria-live', 'polite');
  if (pubSearch.phase === 'fetching') {
    status.textContent = st('pubFetching', { country: pubSearch.country.toUpperCase() });
  } else if (pubSearch.running || pubSearch.phase === 'testing') {
    status.textContent = st('pubProgress', {
      x: pubSearch.tested, y: pubSearch.total, n: pubSearch.found.length,
    });
  } else if (pubSearch.phase === 'done') {
    status.textContent = pubSearch.found.length
      ? st('pubFound', { n: pubSearch.found.length })
      : st('pubNone', { y: pubSearch.total });
  } else if (pubSearch.phase === 'cancelled') {
    status.textContent = st('pubCancelled') + ' '
      + st('pubProgress', { x: pubSearch.tested, y: pubSearch.total, n: pubSearch.found.length });
  } else if (pubSearch.phase === 'error') {
    status.textContent = st('pubSearchFail', { error: pubSearch.error });
  }
  if (status.textContent) findCard.appendChild(status);

  const pools = state.proxyPools || [];
  if (pubSearch.found.length && pools.length) {
    const poolRow = el('div', 'pubControls');
    const poolSelect = shellSelect(
      pools.map((p) => [p.id, p.name]),
      pools.some((p) => p.id === pubSearch.poolId) ? pubSearch.poolId : pools[0].id);
    poolSelect.id = 'pubPoolSelect';
    poolSelect.setAttribute('aria-label', st('pubPoolPick'));
    pubSearch.poolId = poolSelect.value;
    poolSelect.addEventListener('change', () => { pubSearch.poolId = poolSelect.value; });
    poolRow.append(el('span', 'poolMeta', st('pubPoolPick')), poolSelect);
    findCard.appendChild(poolRow);
  }
  for (const found of pubSearch.found) {
    const row = el('div', 'poolNodeRow pubRow pubFoundRow');
    row.dataset.host = found.host;
    row.dataset.port = String(found.port);
    const grow = el('span', 'grow');
    grow.append(el('div', 'nodeName', found.country + ' · ' + found.host + ':' + found.port),
      el('div', 'nodeMeta', (Number.isFinite(found.latencyMs) ? found.latencyMs + ' ms' : '')
        + (found.exitIp ? ' · ' + st('pubExitIp') + ' ' + found.exitIp : '')));
    row.append(grow, el('span', 'statusPill on', st('pubActive')));
    const useBtn = shellBtn('btn primary pubBtn', st('pubUse'),
      () => pubUseGlobal(found, useBtn));
    useBtn.dataset.pubUseFound = found.host + ':' + found.port;
    row.appendChild(useBtn);
    if (pools.length) {
      const poolBtn = shellBtn('btn pubBtn', st('pubAddPool'),
        () => pubAddToPool(found, pubSearch.poolId, poolBtn));
      poolBtn.dataset.pubPoolFound = found.host + ':' + found.port;
      row.appendChild(poolBtn);
    }
    findCard.appendChild(row);
  }
  section.appendChild(findCard);
  return section;
}

/* ---------- Shell render hook ---------- */
function renderProxiesMain() {
  proxiesMain.innerHTML = '';
  proxiesMain.append(el('h2', 'pageTitle', st('proxies')),
    el('p', 'pageSub', st('poolsSub')));
  const pools = state.proxyPools || [];
  if (!pools.length) {
    const empty = emptyState(
      '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.6 3.8 5.7 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/>',
      st('poolEmptyTitle'), st('poolEmptyBody'),
      '+ ' + st('newPool'), () => openPoolEditor(null));
    empty.classList.add('creativeEmpty');
    proxiesMain.appendChild(empty);
    proxiesMain.appendChild(renderPublicProxies());
    return;
  }
  const grid = el('div', 'proxySummaryGrid');
  for (const pool of pools) {
    const nodeIds = pool.nodePresetIds && pool.nodePresetIds.length
      ? pool.nodePresetIds : (pool.nodePresetId ? [pool.nodePresetId] : []);
    const fastestId = fastestPresetId(nodeIds);
    const card = el('div', 'creativeCard');
    card.append(el('h3', null, pool.name),
      el('p', null, nodeIds.length + ' ' + st('nodes') + ' · '
        + (pool.accountIds || []).length + ' ' + st('linked')
        + (pool.autoFastest ? ' · ' + st('autoFastest') : '')));
    for (const pid of nodeIds) {
      const node = presetById(pid);
      if (!node) continue;
      const row = el('div', 'poolNodeRow');
      const grow = el('span', 'grow');
      grow.append(el('div', 'nodeName', node.name), el('div', 'nodeMeta', nodeMetaText(node)));
      row.appendChild(grow);
      if (pid === fastestId) row.appendChild(el('span', 'fastestTag', st('fastest')));
      if (pid === pool.nodePresetId) row.appendChild(el('span', 'statusPill on', st('activeNode')));
      row.appendChild(latencyPill(node));
      card.appendChild(row);
    }
    const actions = el('div', 'presetRow');
    actions.style.marginTop = '12px';
    const testBtn = shellBtn('btn', st('testAllNodes'), () => testPoolNodes(pool, testBtn));
    actions.append(shellBtn('btn primary', st('ctxEditPool'), () => openPoolEditor(pool)), testBtn);
    card.appendChild(actions);
    grid.appendChild(card);
  }
  proxiesMain.appendChild(grid);
  proxiesMain.appendChild(renderPublicProxies());
}
function renderShell() {
  shellCurrentTab = shellTabOfView(state.mainView || 'account');
  document.body.className = document.body.className
    .replace(/\btab-\w+\b/g, '').trim();
  document.body.classList.add('tab-' + shellCurrentTab);
  applyShellAppearance();
  renderTopbar();
  renderRailExtras();
  const listHead = document.getElementById('listHead');
  const accountList = document.getElementById('accountList');
  const showPools = shellCurrentTab === 'proxies';
  poolPanel.hidden = !showPools;
  listHead.hidden = showPools;
  accountList.hidden = showPools;
  if (showPools) { renderPools(); renderProxiesMain(); }
  proxiesMain.hidden = !showPools;
  if (shellCurrentTab === 'split') renderSplit();
  if (shellCurrentTab === 'creative') renderCreative();
  creativeView.hidden = shellCurrentTab !== 'creative';
  // Rail active states follow tabs.
  document.getElementById('accountsNavBtn').classList.toggle('active', shellCurrentTab === 'accounts');
  if (typeof applyColumnVisibility === 'function') applyColumnVisibility();
  const convertTitles = () => {
    document.querySelectorAll('#rail [title], #toolbar [title], #topbar [title]').forEach((node) => {
      if (node.title) { node.dataset.tip = node.title; node.removeAttribute('title'); }
    });
  };
  convertTitles();
  setTimeout(convertTitles, 0);
}
window.__shellRender = renderShell;
renderShell();

/* ================= Polish: toast / tooltip / context menu ================= */
const toastStack = el('div'); toastStack.id = 'toastStack';
toastStack.setAttribute('aria-live', 'polite');
document.body.appendChild(toastStack);
function toast(kind, text) {
  const item = el('div', 'toast ' + (kind || 'info'));
  const icon = el('span', 'toastIcon');
  icon.innerHTML = svgIcon(kind === 'success'
    ? '<path d="m5 12.5 4.5 4.5L19 7.5"/>'
    : kind === 'error' ? '<path d="M7 7l10 10M17 7L7 17"/>'
      : '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.8h.01"/>', 13);
  const body = el('span', 'toastText', String(text || ''));
  const close = shellBtn('toastClose', null, () => dismiss());
  close.innerHTML = svgIcon('<path d="M7 7l10 10M17 7L7 17"/>', 13);
  close.setAttribute('aria-label', st('close'));
  item.append(icon, body, close);
  toastStack.appendChild(item);
  while (toastStack.children.length > 4) toastStack.firstChild.remove();
  let gone = false;
  const dismiss = () => {
    if (gone) return; gone = true;
    item.classList.add('leaving');
    setTimeout(() => item.remove(), 180);
  };
  setTimeout(dismiss, kind === 'error' ? 6500 : 4200);
  return item;
}
window.__toast = toast;

const shellTooltip = el('div'); shellTooltip.id = 'shellTooltip';
document.body.appendChild(shellTooltip);
let tooltipTimer = null;
function hideTooltip() { clearTimeout(tooltipTimer); shellTooltip.classList.remove('on'); }
document.addEventListener('mouseover', (e) => {
  const target = e.target.closest('[data-tip]');
  if (!target) { hideTooltip(); return; }
  const text = target.dataset.tip;
  if (!text) return;
  clearTimeout(tooltipTimer);
  tooltipTimer = setTimeout(() => {
    shellTooltip.textContent = text;
    shellTooltip.classList.add('on');
    const r = target.getBoundingClientRect();
    const tw = shellTooltip.offsetWidth;
    const th = shellTooltip.offsetHeight;
    let x; let y;
    if (target.closest('#rail')) { x = r.right + 10; y = r.top + r.height / 2 - th / 2; }
    else if (r.top < 140) { x = r.left + r.width / 2 - tw / 2; y = r.top - th - 8; }
    else { x = r.left + r.width / 2 - tw / 2; y = r.bottom + 8; }
    x = Math.max(8, Math.min(x, window.innerWidth - tw - 8));
    y = Math.max(8, Math.min(y, window.innerHeight - th - 8));
    shellTooltip.style.left = x + 'px';
    shellTooltip.style.top = y + 'px';
  }, 320);
});
document.addEventListener('mouseout', (e) => {
  if (e.target.closest && e.target.closest('[data-tip]')) hideTooltip();
});
document.addEventListener('click', hideTooltip, true);

let contextMenuEl = null;
function closeContextMenu() {
  if (contextMenuEl) { contextMenuEl.remove(); contextMenuEl = null; }
}
function openContextMenu(x, y, items) {
  closeContextMenu();
  hideTooltip();
  const menu = el('div'); menu.id = 'contextMenu';
  menu.setAttribute('role', 'menu');
  for (const item of items) {
    if (item.sep) { menu.appendChild(el('div', 'ctxSep')); continue; }
    const b = shellBtn('ctxItem' + (item.danger ? ' danger' : ''), null, () => {
      closeContextMenu();
      item.run();
    });
    if (item.icon) b.innerHTML = svgIcon(item.icon, 16);
    b.appendChild(el('span', null, item.label));
    if (item.hint) b.appendChild(el('span', 'ctxHint', item.hint));
    menu.appendChild(b);
  }
  document.body.appendChild(menu);
  contextMenuEl = menu;
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(x, window.innerWidth - r.width - 8)) + 'px';
  menu.style.top = Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) + 'px';
  const first = menu.querySelector('.ctxItem');
  if (first) first.focus();
  return menu;
}
document.addEventListener('mousedown', (e) => {
  if (contextMenuEl && !contextMenuEl.contains(e.target)) closeContextMenu();
});
window.__openContextMenu = openContextMenu;
window.__closeContextMenu = closeContextMenu;

const CTX_ICON = {
  open: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M19 13.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5.5"/>',
  split: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M12 4.5v15"/>',
  gear: '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/><circle cx="12" cy="12" r="3"/>',
  star: '<path d="m12 3.6 2.7 5.5 6 .9-4.4 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6L3.3 10l6-.9z"/>',
  trash: '<path d="M4 7h16"/><path d="M9.5 7V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2"/><path d="M6.5 7l.9 12.2A2 2 0 0 0 9.4 21h5.2a2 2 0 0 0 2-1.8L17.5 7"/><path d="M10 11v6M14 11v6"/>',
  bolt: '<path d="M13 2.5 4.8 13.5H11L9.8 21.5 19 10h-6.2z"/>',
  pencil: '<path d="M17 3.5a2.1 2.1 0 0 1 3 3L8.5 18 4 19.5 5.5 15z"/><path d="m14.5 6 3.5 3.5"/>',
  pin: '<path d="M10 3h4"/><path d="M11 3v6.5L7.5 14h9L13 9.5V3"/><path d="M12 14v7"/>',
  download: '<path d="M12 3v11"/><path d="m7 10 5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
};
async function splitWithAccount(accountId) {
  const ids = state.accounts.map((a) => a.id);
  const leftId = state.activeAccountId && state.activeAccountId !== accountId
    ? state.activeAccountId : (ids.find((id) => id !== accountId) || accountId);
  await window.api.setSplit({ leftId, rightId: accountId, ratio: (shellData().split || {}).ratio || 0.5 });
  shellCurrentTab = 'split';
  renderShell();
}
window.__splitWithAccount = splitWithAccount;
/* Manual account avatar: default mascot, user picks an image file,
   center-cropped square (max 256px) in the renderer, stored locally
   by main. No automatic capture from any page. */
const accountAvatarFile = document.createElement('input');
accountAvatarFile.type = 'file';
accountAvatarFile.id = 'accountAvatarFile';
accountAvatarFile.accept = 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp';
accountAvatarFile.hidden = true;
document.body.appendChild(accountAvatarFile);
let avatarPickAccount = null;
window.__pickAccountAvatar = (account) => {
  avatarPickAccount = account;
  accountAvatarFile.value = '';
  accountAvatarFile.click();
};
accountAvatarFile.addEventListener('change', async () => {
  const account = avatarPickAccount;
  const file = accountAvatarFile.files && accountAvatarFile.files[0];
  accountAvatarFile.value = '';
  avatarPickAccount = null;
  if (!account || !file) return;
  const notImage = () => toast('error', t('account.avatarNotImage'));
  if (!/^image\/(png|jpeg|webp)$/.test(file.type || '')) { notImage(); return; }
  let bitmap = null;
  try {
    bitmap = await createImageBitmap(file);
  } catch { notImage(); return; }
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    if (side < 16) { notImage(); return; }
    const out = Math.min(256, side);
    const canvas = document.createElement('canvas');
    canvas.width = out; canvas.height = out;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap,
      (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side,
      0, 0, out, out);
    const dataUrl = canvas.toDataURL('image/png');
    const res = await window.api.setAccountAvatar(account.id, dataUrl);
    if (res && res.ok) {
      toast('success', t('account.avatarSaved'));
      // Refresh the account dialog preview if it is open for this account.
      if (typeof accountDialogTarget !== 'undefined' && accountDialogTarget
        && accountDialogTarget.id === account.id
        && document.getElementById('accountOverlay').classList.contains('show')) {
        openAccountDialog({ ...account, avatar: dataUrl });
      }
    } else {
      notImage();
    }
  } catch {
    notImage();
  } finally {
    if (bitmap && bitmap.close) bitmap.close();
  }
});
async function removeAccountAvatar(account) {
  const res = await window.api.removeAccountAvatar(account.id);
  if (res && res.ok) toast('success', t('account.avatarRemoved'));
}
window.__removeAccountAvatar = removeAccountAvatar;
window.__accountContextMenu = (account, x, y) => {
  openContextMenu(x, y, [
    { label: st('ctxOpen'), icon: CTX_ICON.open, run: async () => { await window.api.switchAccount(account.id); goTab('accounts'); } },
    { label: st('ctxSplit'), icon: CTX_ICON.split, hint: 'Ctrl+Shift+S', run: () => splitWithAccount(account.id) },
    { label: st('ctxSettings'), icon: CTX_ICON.gear, run: () => openAccountDialog(account) },
    { label: st('ctxAvatarChange'), icon: CTX_ICON.pencil, run: () => window.__pickAccountAvatar(account) },
    ...(account.avatar
      ? [{ label: st('ctxAvatarRemove'), icon: CTX_ICON.trash, run: () => removeAccountAvatar(account) }]
      : []),
    { sep: true },
    { label: account.favorite ? st('ctxUnfavorite') : st('ctxFavorite'), icon: CTX_ICON.star,
      run: () => window.api.toggleFavorite(account.id) },
    { label: st('ctxDelete'), icon: CTX_ICON.trash, danger: true, run: () => openDeleteModal(account) },
  ]);
};
window.__noteContextMenu = (note, x, y) => {
  openContextMenu(x, y, [
    { label: st('ctxOpenNote'), icon: CTX_ICON.open, run: () => {
      selectedNoteId = note.id; renderNotebook();
    } },
    { label: note.pinned ? st('ctxUnpinNote') : st('ctxPinNote'), icon: CTX_ICON.pin,
      run: () => window.api.saveNote({ id: note.id, pinned: !note.pinned }) },
    { label: st('ctxExportNote'), icon: CTX_ICON.download, run: async () => {
      const res = await window.api.exportNote(note.id);
      if (res && res.ok) toast('success', st('toastNoteExported'));
    } },
    { sep: true },
    { label: st('ctxDeleteNote'), icon: CTX_ICON.trash, danger: true, run: async () => {
      if (selectedNoteId === note.id) selectedNoteId = null;
      await window.api.deleteNote(note.id);
      toast('info', st('toastDeleted'));
    } },
  ]);
};

/* View loading bar + live account status */
const viewLoading = el('div'); viewLoading.id = 'viewLoading';
viewLoading.setAttribute('aria-label', st('loadingView'));
shellMain.appendChild(viewLoading);
window.__viewLoading = (loading, has) => {
  viewLoading.classList.toggle('on', !!(loading && has));
};
if (window.api.onAccountStatus) {
  window.api.onAccountStatus((data) => {
    const account = state.accounts.find((a) => a.id === data.accountId);
    if (account) account.runtime = { status: data.status, title: data.title, url: data.url };
    const row = document.querySelector('.account[data-account-id="' + data.accountId + '"]');
    if (row) {
      row.dataset.status = data.status;
      const dot = row.querySelector('.avatarDot');
      if (dot) dot.className = 'avatarDot status-' + data.status;
      const sub = row.querySelector('.sub');
      if (sub && account) {
        const proxyName = effectiveProxyName(account);
        sub.textContent = (account.favorite ? '★ · ' : '')
          + (proxyName ? t('account.proxyEffective', { name: proxyName }) : t('account.proxyEffectiveDirect'))
          + ' · ' + t('status.' + data.status);
      }
      row.title = (data.title ? data.title + ' · ' : '') + row.title.replace(/^.*Ctrl\+/, 'Ctrl+');
    }
    if (state.mainView === 'overview') renderOverview();
    if (shellCurrentTab === 'split') renderSplit();
    if (data.accountId === state.activeAccountId) {
      window.__viewLoading(data.status === 'loading', true);
    }
  });
}

/* Notebook extras: word count, reading time, outline, find+highlight */
let noteFindQuery = '';
function notebookExtrasEl() {
  let extras = document.getElementById('noteExtras');
  if (extras) return extras;
  extras = el('div'); extras.id = 'noteExtras';
  const stats = el('span'); stats.id = 'noteStats';
  const find = document.createElement('input');
  find.id = 'noteFind'; find.type = 'text'; find.autocomplete = 'off'; find.spellcheck = false;
  const count = el('span'); count.id = 'noteFindCount';
  const outline = el('div'); outline.id = 'noteOutline';
  extras.append(stats, find, count, outline);
  const toolbar = document.getElementById('noteToolbar');
  toolbar.after(extras);
  find.addEventListener('input', () => {
    noteFindQuery = find.value;
    updateNotebookExtras();
    highlightNoteFind();
  });
  find.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); jumpNoteFind(); }
  });
  return extras;
}
function noteHeadings(body) {
  const out = [];
  let offset = 0;
  for (const line of String(body || '').split('\n')) {
    const m = line.match(/^(#{1,3})\s+(.*)$/);
    if (m) out.push({ level: m[1].length, text: m[2].trim(), offset });
    offset += line.length + 1;
  }
  return out;
}
function updateNotebookExtras() {
  const extras = notebookExtrasEl();
  const body = noteBodyEl.value || '';
  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  const readMin = Math.max(1, Math.ceil(words / 200));
  extras.querySelector('#noteStats').textContent =
    st('words', { n: words }) + ' · ' + st('chars', { n: body.length })
    + ' · ' + st('readMin', { n: readMin });
  const find = extras.querySelector('#noteFind');
  find.placeholder = st('findInNote');
  if (document.activeElement !== find && find.value !== noteFindQuery) find.value = noteFindQuery;
  const q = noteFindQuery.trim().toLowerCase();
  const matches = q ? body.toLowerCase().split(q).length - 1 : 0;
  extras.querySelector('#noteFindCount').textContent = q ? st('findCount', { n: matches }) : '';
  const outline = extras.querySelector('#noteOutline');
  outline.innerHTML = '';
  for (const heading of noteHeadings(body)) {
    const chip = shellBtn('outlineChip lvl' + heading.level, heading.text, () => {
      if (notePreviewOn) {
        const heads = notePreviewEl.querySelectorAll('h1,h2,h3');
        for (const h of heads) {
          if (h.textContent.trim() === heading.text) { h.scrollIntoView({ block: 'start' }); break; }
        }
      } else {
        noteBodyEl.focus();
        noteBodyEl.setSelectionRange(heading.offset, heading.offset + heading.text.length + heading.level + 1);
        const lineHeight = 23;
        const lineNo = body.slice(0, heading.offset).split('\n').length - 1;
        noteBodyEl.scrollTop = Math.max(0, lineNo * lineHeight - 40);
      }
    });
    chip.title = st('outline') + ': ' + heading.text;
    outline.appendChild(chip);
  }
}
function highlightNoteFind() {
  if (!notePreviewOn) return;
  notePreviewEl.innerHTML = renderMarkdown(noteBodyEl.value);
  const q = noteFindQuery.trim();
  if (!q) return;
  const walker = document.createTreeWalker(notePreviewEl, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    let current = node;
    for (;;) {
      const idx = current.textContent.toLowerCase().indexOf(q.toLowerCase());
      if (idx === -1) break;
      const mark = el('mark', 'noteMark', current.textContent.slice(idx, idx + q.length));
      const after = document.createTextNode(current.textContent.slice(idx + q.length));
      current.textContent = current.textContent.slice(0, idx);
      current.after(mark, after);
      current = after;
    }
  }
}
let noteFindJump = 0;
function jumpNoteFind() {
  const q = noteFindQuery.trim().toLowerCase();
  if (!q) return;
  const body = noteBodyEl.value.toLowerCase();
  let idx = body.indexOf(q, noteFindJump);
  if (idx === -1) idx = body.indexOf(q);
  if (idx === -1) return;
  noteFindJump = idx + q.length;
  if (!notePreviewOn) {
    noteBodyEl.focus();
    noteBodyEl.setSelectionRange(idx, idx + q.length);
  }
}
window.__notebookEnhance = () => {
  updateNotebookExtras();
  if (notePreviewOn && noteFindQuery.trim()) highlightNoteFind();
};
noteBodyEl.addEventListener('input', () => updateNotebookExtras());

/* Empty-state helper */
function emptyState(iconPaths, title, body, actionLabel, onAction) {
  const wrap = el('div', 'emptyState');
  const icon = el('div', 'emptyIcon');
  icon.innerHTML = svgIcon(iconPaths, 30);
  wrap.append(icon, el('div', 'emptyTitle', title), el('div', 'emptyBody', body));
  if (actionLabel) {
    const btn = shellBtn('btn primary emptyAction', actionLabel, onAction);
    wrap.appendChild(btn);
  }
  return wrap;
}
