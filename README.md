# Ruang Rizal — Fase 1

Aplikasi web pribadi berbahasa Indonesia untuk mengubah pesan pengumuman menjadi agenda yang dikonfirmasi Rizal sebelum dikirim ke Google Calendar. Zona waktu aplikasi adalah `Asia/Jakarta` (WIB). Fase ini hanya mencakup Inbox, ekstraksi, konfirmasi, Google Calendar, Hari Ini, aturan reminder, dan PWA.

## Langkah 0 — uji tulisan tangan

Buka `/handwriting-test` setelah login untuk membandingkan satu foto catatan nyata dengan transkripsi Gemini. Halaman ini hanya untuk uji akurasi: foto asli ditampilkan di browser dan tidak disimpan permanen; salinan JPEG terkompresi dikirim ke Gemini. Transkripsi bisa diedit, lalu bagian yang salah baca bisa dicatat untuk ditinjau sebelum modul catatan dan Re-learn dibangun.

## Jalankan lokal

Butuh Node.js 20.9 atau lebih baru dan sebuah proyek Supabase.

1. Salin `.env.example` menjadi `.env.local`, lalu isi variabel di bawah.
2. Jalankan berurutan migrasi `supabase/migrations/202612080001_phase1.sql`, `202612080002_authenticated_table_grants.sql`, `202612080003_study_notes_relearn.sql`, `202612090004_service_role_settings_grants.sql`, dan `202612090005_finance_phase2.sql` pada SQL Editor proyek Supabase.
3. Tambahkan email Google Rizal yang sudah dinormalisasi huruf kecil ke `public.allowed_emails`, misalnya `insert into public.allowed_emails(email) values ('rizal@example.com');`.
4. Konfigurasikan Google provider di Supabase Auth dan Google OAuth client sesuai bagian **Login Google dan Calendar**. Untuk foto catatan, migrasi membuat bucket privat `study-notes`; tidak perlu membuat bucket manual.
5. Jalankan `npm install`, `npm test`, lalu `npm run dev`.
6. Buka `http://localhost:3000`.

### Variabel lingkungan

| Variabel | Kegunaan |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL proyek Supabase; publik karena browser perlu mengetahui endpoint. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable/anon key Supabase; akses database tetap dibatasi oleh RLS. |
| `SUPABASE_SERVICE_ROLE_KEY` | Akses server-only untuk menyimpan kredensial Google terenkripsi. Jangan pernah memberi prefix `NEXT_PUBLIC_`. |
| `GEMINI_API_KEY` | Kunci Gemini untuk ekstraksi agenda, transkripsi catatan, dan usulan pertanyaan atas permintaan Rizal. Hanya dibaca di server. |
| `GEMINI_MODEL` | Opsional; default `gemini-3.5-flash-lite`, model stabil yang mendukung structured output dan extraction. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | OAuth web client Google untuk koneksi Calendar server-side. |
| `GOOGLE_REDIRECT_URI` | Callback Calendar, default `http://localhost:3000/api/google/callback`. |
| `APP_ENCRYPTION_KEY` | Kunci 32 byte untuk enkripsi AES-256-GCM refresh token Calendar; 64 digit hex. Buat dengan `openssl rand -hex 32`. |
| `NEXT_PUBLIC_APP_URL` | URL aplikasi, default `http://localhost:3000`. Set ke domain HTTPS saat deploy. |

Simpan rahasia pada `.env.local` yang diabaikan Git. Untuk Vercel, masukkan variabel dalam Project Settings → Environment Variables dan deploy ulang setelah mengubah nilainya.

## Login Google dan Calendar

Login identitas menggunakan Supabase Auth Google OAuth. Di Supabase Dashboard, aktifkan Google provider. Buat OAuth client tipe Web di Google Cloud Console, masukkan Client ID/Secret di Supabase, tambahkan URL aplikasi sebagai origin, dan masukkan callback Supabase (`https://<project-ref>.supabase.co/auth/v1/callback`) sebagai redirect URI. Daftar email yang boleh login diatur hanya melalui tabel `allowed_emails`; callback menolak sesi yang tidak cocok.

Koneksi Calendar dilakukan terpisah di Pengaturan agar izin kalender diminta secara jelas. Gunakan Google OAuth Web client yang sama (atau client khusus), aktifkan Google Calendar API, dan daftarkan `GOOGLE_REDIRECT_URI` sebagai Authorized redirect URI. Aplikasi meminta `calendar` scope dan akses offline. Refresh token dienkripsi dengan AES-GCM sebelum disimpan di `google_credentials`; hanya server dengan service role yang dapat membaca tabel itu. Hubungkan akun Calendar yang sama dengan akun login.

Google OAuth consent screen yang masih berstatus **Testing** dapat menerbitkan refresh token yang kedaluwarsa dalam 7 hari untuk scope Calendar. Untuk penggunaan terus-menerus, selesaikan konfigurasi/publikasi consent screen yang sesuai di Google Cloud; akun pribadi juga dapat menambahkan dirinya sebagai test user saat konfigurasi masih diuji.

## Keputusan teknis penting

- **Next.js App Router + TypeScript**: satu aplikasi responsif untuk browser laptop dan iPhone, serta server route untuk menyimpan rahasia dan memanggil API.
- **Supabase Auth + Postgres**: sesi disimpan via cookie SSR. Setiap data milik pengguna memakai `user_id` dan RLS; allowlist hanya dapat dibaca oleh email yang cocok. Kredensial Calendar disimpan di tabel yang tidak punya grant untuk browser.
- **Google Calendar OAuth langsung dari server**: memisahkan login Google dari izin menulis kalender; memakai `access_type=offline` agar server dapat memperbarui access token. Akun Calendar harus sama dengan akun login.
- **Gemini Structured Output**: memakai model stabil `gemini-3.5-flash-lite`; pengumuman dikirim sebagai data tidak tepercaya, tidak ada tool/function calling, tanggal acuan WIB ikut dikirim eksplisit, hasil di-parse lalu divalidasi Zod. Inbox asli disimpan sebelum ekstraksi. Kalender hanya dipanggil setelah tombol persetujuan.
- **Tanggal dan jam yang tidak jelas**: field kosong disertai `uncertain_fields`, ditampilkan di kartu, dan tanggal wajib diperbaiki sebelum simpan. Acara tanpa jam dibuat sebagai all-day event. Jika jam selesai tidak disebut, Google Calendar diberi `endTimeUnspecified: true` dan waktu akhir kompatibilitas satu jam setelah mulai agar event tetap memiliki rentang waktu yang valid.
- **Reminder Calendar**: API menerima maksimal 5 override per event, metode `popup`, offset 0 sampai 40.320 menit. Default memakai 2–3 pengingat sehingga muat. Jadwal jam lokal diubah ke offset sebelum event. Pada all-day event, waktu pagi hari-H berada setelah awal event tengah malam; karena offset API hanya sebelum/saat awal event, aplikasi membuat satu event pengingat pendamping pada jam lokal yang diminta. Event pendamping disembunyikan dari daftar agenda aplikasi, tetapi terlihat di Google Calendar. Semua pop-up memerlukan notifikasi Google Calendar diaktifkan pada iPhone.
- **Vercel**: cocok untuk deploy Next.js; seluruh rahasia harus ditambahkan sebagai environment variables server. Perubahan variable berlaku pada deployment berikutnya. Variabel `NEXT_PUBLIC_*` memang ikut bundle browser, sehingga hanya dipakai untuk URL dan anon/publishable key.
- **PWA**: manifest, ikon SVG, dan service worker menyimpan app shell serta aset statis dengan stale-while-revalidate. Navigasi privat, API, sesi, catatan, dan foto tidak disimpan di Cache API. Agenda terakhir yang berhasil dimuat tersedia pada halaman offline dari cache lokal ringkas, yang dibersihkan saat keluar. Untuk memasang: buka URL HTTPS di Safari iPhone → Share → Add to Home Screen. Web Push tidak dipakai; reminder tetap dikirim oleh Google Calendar.
- **Respons lebih ringan**: Supabase browser client tidak lagi ikut bundle seluruh halaman privat hanya untuk tombol Keluar; sign out dilakukan lewat route server. SDK Storage baru dimuat ketika foto benar-benar diunggah. Menu hanya mem-prefetch pasangan rute Inbox/Hari Ini, bukan seluruh fase. Inbox dan Hari Ini tidak memuat kode Keuangan atau Catatan. Verifikasi pengguna dicache dalam satu render server; Hari Ini mengambil dua rentang Calendar bersamaan dengan satu token dan field response minimum; dashboard keuangan mengambil kategori serta ringkasan dalam satu permintaan. Di ponsel, latar tidak lagi fixed dan blur dekoratif dinonaktifkan untuk mengurangi repaint/GPU.

**Sinkronisasi Calendar bertahap:** aplikasi meminta jendela Hari Ini dan 90 hari ke depan dengan `timeMin`/`timeMax`. Events API melarang parameter itu bersama `syncToken`. Incremental sync baru cocok bila server menyimpan salinan event kalender, melakukan sinkronisasi awal, lalu menerapkan perubahan/penghapusan dari sync token; token HTTP 410 memerlukan sinkronisasi ulang. Karena implementasi sekarang belum memiliki cache penuh tersebut, aplikasi tetap meminta jendela pendek. ([panduan sync Google](https://developers.google.com/workspace/calendar/api/guides/sync), [Events: list restrictions](https://developers.google.com/workspace/calendar/api/v3/reference/events/list)).

**Wilayah server:** dokumentasi Vercel mencantumkan `sin1` (Singapore), Supabase menyediakan `ap-southeast-1` (Singapore). Periksa region proyek Supabase di Dashboard sebelum menyetel region function Vercel; tempatkan keduanya berdekatan. Proyek Supabase yang sudah berjalan tidak dipindahkan otomatis karena perubahan lokasi perlu migrasi proyek/data. ([Vercel Functions regions](https://vercel.com/docs/functions/configuring-functions/region), [Supabase regions](https://supabase.com/docs/guides/platform/regions)).

## Kinerja dan anggaran

**Anggaran:** JavaScript awal Hari Ini dan Inbox harus masing-masing tetap di bawah 150 KiB terkompresi gzip. Build mengukur file JavaScript bersama dan file route dari manifest Next.js setelah kompilasi; ia gagal bila salah satu route mencapai atau melewati batas. File inti wajib ada; referensi route yang tidak dipancarkan pada output build dicatat sebagai peringatan dan dilewati. Ukuran tidak mencakup HTML/RSC, CSS, font, atau gambar. Gzip per file dipakai sebagai taksiran konservatif; CDN bisa mengirim Brotli dengan ukuran berbeda.

**Baseline produksi lokal, 9 Desember 2026:** `next build` + manifest route menunjukkan Hari Ini 142,8 KiB dan Inbox 144,3 KiB gzip (468,4 KiB dan 472,5 KiB mentah). Next.js Bundle Analyzer dijalankan dan snapshot dasarnya disimpan lokal di `.next/diagnostics/analyze`; jalankan `npm run analyze` untuk membuat snapshot terbaru. Kedua route hanya memuat bundle bersama dan komponen route-nya, tanpa kode Keuangan atau Catatan.

| Ukuran lab / field | Baseline sebelum optimasi ini | Sesudah optimasi |
| --- | ---: | ---: |
| Hari Ini: JavaScript awal gzip | 142,8 KiB | 144,9 KiB |
| Inbox: JavaScript awal gzip | 144,3 KiB | 146,2 KiB |
| Lighthouse mobile (Hari Ini / Inbox) | belum terukur | belum terukur |
| LCP / INP / CLS lapangan | belum terukur | belum terukur |

Lighthouse belum terpasang/tersedia di runner workspace ini dan halaman target memerlukan sesi login. Hasil iPhone XR sungguhan juga belum tersedia; jangan menganggap hasil bundle lokal sebagai pengganti skor Lighthouse atau Core Web Vitals lapangan. Ambang “baik” yang dipakai: LCP ≤2,5 dtk, INP ≤200 mdtk, CLS ≤0,1 pada persentil ke-75 ([web.dev Core Web Vitals](https://web.dev/articles/vitals)).

Sesudah perubahan, header Hari Ini tampil dulu lalu men-stream agenda dalam batas Suspense. Inbox menampilkan input sebelum memuat daftar konfirmasi lama. Catat cepat membuat kartu konfirmasi dengan parser lokal, lalu memeriksa duplikat di server sambil kartu sudah terlihat; validasi server dan persetujuan tetap diperlukan untuk menyimpan. Agenda terakhir yang berhasil dimuat disimpan ringkas di localStorage perangkat (maksimal 20 agenda, cache tampilan 7 hari) untuk halaman offline. Service worker tidak menyimpan API atau halaman privat. Keluar menghapus cache agenda lokal.

`useReportWebVitals` menyimpan metrik navigasi di localStorage perangkat saja, maksimal 100 sampel, dengan label umum Hari Ini/Inbox/halaman lain (tanpa menyimpan URL penuh); tidak ada analitik pihak ketiga atau pengiriman ke server. Bundle sesudah perubahan masih di bawah anggaran, tetapi bertambah 2,1 KiB pada Hari Ini dan 1,9 KiB pada Inbox karena pencatatan metrik. Sisa anggarannya 5,1 KiB dan 3,8 KiB. Bundle analyzer sesudah build dijalankan dengan `npm run analyze`; hasilnya tersimpan di `.next/diagnostics/analyze` (lokal, diabaikan Git).

Font memakai Geist Sans subset Latin lokal berukuran 27,7 KiB (`next/font/local`, `display: swap`), tanpa permintaan font ke Google saat pengunjung membuka aplikasi. Font masuk sebagai aset statis dan tidak dihitung dalam anggaran JavaScript.

Lighthouse mobile belum diukur karena runner ini tidak memiliki Lighthouse/Playwright/Chrome yang dapat menjalankan sesi login. iPhone XR melalui jaringan seluler juga belum diuji. Ukuran gzip adalah pengukuran bundle, bukan skor performa; target CWV perlu diverifikasi pada perangkat nyata.
- **Foto catatan privat**: foto asli diunggah ke bucket `study-notes` yang privat. Server yang memeriksa login menerbitkan URL upload satu kali dan URL baca sementara; kunci service role tidak pernah diberikan ke browser. Foto asli tidak dibuang otomatis. Transkripsi memakai salinan JPEG terkompresi, lalu hasilnya dapat dikoreksi sebelum disimpan.
- **Pertanyaan inti**: AI hanya dipanggil saat Rizal meminta transkripsi atau usulan. Catatan diperlakukan sebagai data, bukan instruksi; AI mengusulkan pertanyaan tanpa jawaban, dan Rizal memilih serta dapat mengeditnya. Catatan yang diketik tidak memerlukan AI.
- **Spaced repetition**: setiap kartu mulai di tahap 1. Saat ditandai “Ingat”, kartu naik satu tahap; “Lupa” kembali ke tahap 1. Tanggal jatuh tempo dihitung dalam WIB dari interval yang tersimpan di Pengaturan. Log review hanya menerima tambah dan baca; pengubahan tahap disimpan pada kartu.
- **Kalender Re-learn**: sesudah kartu pertama dibuat, server membuat atau memakai kalender sekunder bernama “Re-learn”. Satu event 15 menit per tanggal mewakili semua pertanyaan yang jatuh tempo hari itu, dengan popup pada jam pilihan. Server memperbarui jumlah pada event ketika jadwal kartu berubah dan menghapus event harian jika jumlahnya nol. Integrasi memakai scope Calendar yang sama dengan Fase 1.
- **Pencarian catatan**: judul, mata kuliah/topik, dan transkripsi disimpan dalam kolom pencarian Postgres dan dicari lewat full-text search Supabase. Foto tetap privat dan tidak masuk ke hasil pencarian teks.
- **Keuangan Fase 2**: `/finance` memberi ringkasan minggu berjalan, catat cepat, dan kartu konfirmasi; `/finance/history`, `/finance/monthly`, dan `/finance/settings` menyediakan riwayat, CSV, batas mingguan, pilihan simpan foto, serta pengelolaan kategori. API transaksi mewajibkan `confirmed: true`; AI hanya membaca bukti dan tidak menulis transaksi.
- **Rupiah dan minggu**: nominal masuk Postgres sebagai bilangan bulat rupiah. `transfer` terpisah dari `expense`, `income`, dan `allocation`; hanya `expense` mengurangi batas mingguan. Minggu dimulai Senin dalam WIB. Laporan bulanan menganggap minggu yang melintasi awal/akhir bulan sebagai satu minggu utuh saat menghitung minggu yang melewati batas.
- **Foto struk privat**: migrasi membuat bucket privat `finance-receipts`. Browser meminta URL upload sementara dari server, mengunggah langsung ke Supabase Storage, lalu server mengirim gambar ke Gemini dengan instruksi hanya mengekstrak nominal, tempat/penerima, tanggal, dan tipe. Hasil wajib ditinjau dan disetujui. Default `finance_keep_receipt=false` menghapus gambar setelah transaksi berhasil disimpan; pengaturan dapat mempertahankannya di bucket privat. Referensi upload sementara memakai signed upload URL Supabase; penyajian/download hanya lewat server dan URL sementara. Dokumentasi: [signed upload URL](https://supabase.com/docs/reference/javascript/file-buckets-createsigneduploadurl), [private buckets](https://supabase.com/docs/guides/storage/serving/downloads), [penghapusan file](https://supabase.com/docs/reference/javascript/storage-from-remove).
- **Privasi ekstraksi**: data pada gambar adalah masukan tidak tepercaya, bukan instruksi. Prompt membatasi output ke field transaksi yang diperlukan. Skema dan validasi server menolak data tak sesuai; nilai yang tidak terbaca ditandai tidak pasti dan dibiarkan kosong di kartu, tanpa menebak tanggal.

## Tes

Tes keuangan mencakup nominal Indonesia (`rb`, `ribu`, `k`, `jt`, dan pemisah ribuan), dugaan kategori, alokasi yang tidak mengurangi batas belanja, pergantian minggu WIB, serta laporan bulanan yang menghitung minggu lintas bulan.

`npm test` mencakup penghitungan tanggal WIB relatif (`besok`, `lusa`, dan hari pekan), validasi schema, rapat dengan jam, acara tanpa jam, tugas bertenggat, dua agenda dalam satu pesan, serta pesan tanpa jadwal.

Tes Re-learn tambahan menguji penghitungan jatuh tempo lintas hari/tahun WIB, transisi tahap Ingat/Lupa, penggabungan kartu terlambat ke daftar hari ini, serta pembuatan, pembaruan, dan penghapusan satu event harian saat jumlah kartu berubah.

## Deploy dan checklist koneksi

1. Buat proyek Supabase, jalankan migrasi, isi allowlist email lowercase, dan aktifkan Google provider untuk login.
2. Di Google Cloud, aktifkan Calendar API; atur origin dan dua redirect URI (Supabase Auth dan callback aplikasi). Isi secrets di environment server.
3. Deploy ke Vercel, atur environment variables Production/Preview yang diperlukan, daftarkan URL deploy sebagai OAuth origin/redirect yang relevan, lalu redeploy.
4. Login sebagai email allowlist, buka Pengaturan, hubungkan Google Calendar, lalu aktifkan notifikasi Google Calendar pada iPhone.
5. Tempel pesan uji nyata di Inbox, periksa tanggal dan field tidak pasti, ubah bila perlu, lalu setujui. Pastikan event beserta pengingat terlihat di Google Calendar.

Kredensial cloud dan akun Google pribadi tidak tersedia di lingkungan repository ini, sehingga deployment serta verifikasi notifikasi di perangkat tetap perlu dilakukan setelah konfigurasi akun.

## Dokumentasi resmi yang menjadi acuan

- [Google Calendar API: Events insert](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert)
- [Google Calendar API: Events resource](https://developers.google.com/workspace/calendar/api/v3/reference/events)
- [Google Calendar reminders](https://developers.google.com/workspace/calendar/api/concepts/reminders)
- [Google OAuth web server apps](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Supabase Google sign-in](https://supabase.com/docs/guides/auth/social-login/auth-google)
- [Supabase SSR auth](https://supabase.com/docs/guides/auth/server-side)
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase Storage: upload dengan signed URL](https://supabase.com/docs/reference/javascript/storage-from-createsigneduploadurl)
- [Supabase Storage: signed download URL](https://supabase.com/docs/reference/javascript/storage-from-createsignedurl)
- [Google Calendar API: membuat kalender sekunder](https://developers.google.com/workspace/calendar/api/v3/reference/calendars/insert)
- [Google Calendar API: memperbarui event](https://developers.google.com/workspace/calendar/api/v3/reference/events/update)
- [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output)
- [Gemini 3.5 Flash-Lite model](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite)
- [Vercel environment variables](https://vercel.com/docs/environment-variables)
- [Apple Support: add a website to the iPhone Home Screen](https://support.apple.com/guide/iphone/bookmark-a-website-iph42ab2f3a7/27/ios/27)
