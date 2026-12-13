# Arahin Karier

Arahin Karier adalah aplikasi untuk menyusun CV, menulis surat lamaran, melacak lamaran, dan menerima pesanan dokumen. Bahasa antarmuka dan bahasa dokumen bisa dipilih terpisah.

## Jalankan di Windows

### 1. Pasang prasyarat

- Node.js 22 atau lebih baru beserta npm.
- Docker Desktop dengan backend WSL 2 untuk menjalankan stack Supabase lokal (`supabase start` dan `supabase test db`). Jika WSL belum aktif, jalankan `wsl --install` dari PowerShell sebagai administrator dan restart Windows bila diminta. Buka Docker Desktop sampai engine aktif dan gunakan Linux containers.
- Opsional untuk inspeksi PDF otomatis via CLI: Poppler (`winget install oschwartz10612.Poppler`) agar `pdfinfo` dan `pdftotext` tersedia.
- Ekstrak ZIP dan buka PowerShell di folder `arahincv`.

### 2. Siapkan aplikasi dan Supabase lokal

```powershell
npm ci
npx playwright install chromium
docker info
npm run db:start
Copy-Item .env.example .env.local
npx supabase status
```

Isi `.env.local` dengan API URL lokal dan publishable (atau anon) key serta service role key dari status Supabase. Nilai awal URL API adalah `http://127.0.0.1:54321`. Gunakan `http://127.0.0.1:3000` sebagai `NEXT_PUBLIC_APP_URL` dan buka alamat tersebut di browser. Jalankan `npm run db:reset` bila perlu membangun ulang database lokal dari migrasi. Reset menghapus data lokal.

### 3. Buat admin dan jalankan

Tentukan `OWNER_EMAIL` dan `OWNER_PASSWORD` (minimal 12 karakter) di `.env.local`. Buat admin di Supabase lokal. Paket personal ini otomatis mengisi Bank profil dan membuat draf CV pertama dari data CV milikmu.

```powershell
npm run owner
npm run dev
```

Buka [Arahin Karier di localhost](http://127.0.0.1:3000) dan masuk dengan akun admin yang barusan dibuat. Hapus nilai `OWNER_PASSWORD` dari file env setelah akun dibuat. Pada mode lokal, cek email akun pelanggan lewat **Mailpit** menggunakan URL dari `npx supabase status`. Akun pelanggan terpisah dari akun admin.

Draf personal ada di **Admin → CV Saya** (`http://127.0.0.1:3000/admin/cv`) maupun di **Dokumen → Draf → CV ATS — Zakaria Mujur Prasetyo**. Halaman `/admin/cv` dilindungi sesi Supabase dan `app_metadata.role === "owner"` di sisi server, menampilkan nama owner dari profil/konfigurasi, serta selalu menemukan draf CV awal menggunakan ID deterministik (`ownerCvId`) meskipun judulnya diganti. Untuk akun admin lokal yang sudah ada, isi kredensialnya seperti biasa lalu jalankan `npm run owner -- --import-cv`. Impor mengisi Bank profil jika masih belum dibuat dan mempertahankan draf serta profil yang sudah diedit. Gunakan `--sample` saat membuat akun admin demo fiktif.

Editor dokumen menyediakan pilihan font per draf yang direkomendasikan untuk keterbacaan CV (Sans serif: `Arial`, `Calibri`, `Helvetica`, `Aptos`; Serif: `Times New Roman`, `Cambria`, `Georgia`, `Garamond`; rekomendasi ukuran isi `10–12 pt` dengan `Arial` sebagai default draf baru). Bila font pilihan belum tersedia pada mesin render, aplikasi otomatis memakai font fallback berlisensi terbuka (`SIL OFL 1.1` di `public/fonts/`) secara konsisten pada pratinjau dan PDF serta menampilkan nama font yang aktif.

`private/owner-cv.json` berisi kontak dan data CV personal. Simpan ZIP personal ini untuk penggunaan pribadi. Folder `private/` diabaikan oleh Git dan hanya dibaca oleh script setup lokal. Preview publik dan pengujian otomatis memakai data fiktif.

Jika Chromium default belum terpasang, ulangi `npx playwright install chromium`. Di Linux, `npx playwright install --with-deps chromium` juga menginstal dependensi sistem. Untuk browser yang sudah tersedia, isi `PLAYWRIGHT_CHROMIUM_EXECUTABLE` dengan path absolut executable yang kompatibel.

## Mulai dari admin

1. **Bank profil** → isi data → simpan.
2. **Dokumen** → buat CV. Coba Classic ATS, Starter ATS, dan Modern ATS. Buat salinan ID/EN, lihat preview, lalu ekspor PDF. Buat surat lamaran dari data profil.
3. **Pengaturan** → atur versi template dan harga/jatah paket mingguan atau bulanan. Jika harga belum diisi, paket belum bisa dipesan.
4. Masuk sebagai pelanggan untuk membuat dokumen, menguji dua ekspor gratis gabungan, mencatat lamaran beserta tautan draf, dan mencoba alur pesanan manual.

## Integrasi

Instruksi Google OAuth, pilihan Gemini/OpenAI, pembayaran manual transfer atau QRIS, Midtrans sandbox/produksi, serta MFA dan Turnstile tersedia di [INTEGRASI.md](docs/INTEGRASI.md). Seluruh fitur dasar editor dapat digunakan dengan Supabase lokal. Provider opsional diaktifkan melalui konfigurasi server.

## Pemeriksaan

```powershell
npm run lint
npm run typecheck
$env:TEST_PDF = "1"
npm test
npm run build
npm run test:e2e
```

- Saat server berjalan di terminal lain (`npm run dev` atau `npm start`), `npm run test:browser` menjalankan smoke test kontrak API, sedangkan `npm run test:e2e` (`npx playwright test`) menjalankan E2E terisolasi beserta audit aksesibilitas `@axe-core/playwright` (otomatis menyalakan `npm run start` bila server belum aktif).
- Saat Docker dan Supabase lokal berjalan, jalankan `npx supabase test db` untuk mengeksekusi rangkaian uji pgTAP di `supabase/tests/database/`. Lihat [PENGUJIAN.md](docs/PENGUJIAN.md) untuk rincian cakupan uji fixture vs integrasi nyata.

## Dokumentasi dan skill proyek

- [PRODUK.md](docs/PRODUK.md) memuat fitur, fase, aturan kuota, dan harga.
- [ARSITEKTUR.md](docs/ARSITEKTUR.md) memuat struktur, data, dan otorisasi.
- [LIBRARY.md](docs/LIBRARY.md) menjelaskan tiap dependensi yang terpasang serta opsi operasional tahap lanjut.
- [DESAIN.md](docs/DESAIN.md) memuat aturan visual dan aksesibilitas.
- Skill Antigravity proyek tersedia di `.agents/skills/`:
  - [arahincv-backend-supabase](.agents/skills/arahincv-backend-supabase/SKILL.md)
  - [arahincv-editor-ux](.agents/skills/arahincv-editor-ux/SKILL.md)
  - [arahincv-pdf-ats](.agents/skills/arahincv-pdf-ats/SKILL.md)
  - [arahincv-integrations](.agents/skills/arahincv-integrations/SKILL.md)
  - [arahincv-qa-release](.agents/skills/arahincv-qa-release/SKILL.md)
