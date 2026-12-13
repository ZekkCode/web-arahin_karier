# Alur Operasional Admin (Admin Flow) — Arahin Karier

Dokumen ini menjadi panduan kerja harian untuk **Owner**, **Editor Konten**, dan **Staf Operasional** di portal `/admin-ak`.

---

## 1. Alur Masuk & Otorisasi Portal Admin

```mermaid
flowchart TD
  AdminLogin["Buka /admin-ak/login"] --> Cred["Input Email & Kata Sandi"]
  Cred --> AuthAPI["POST /api/auth (mode: admin-login)"]
  AuthAPI --> CheckRole{"Punya Role Admin?"}
  CheckRole -->|"Tidak"| Deny["Auto Sign-Out + 403 ADMIN_REQUIRED"]
  CheckRole -->|"Ya (editor / staff)"| Dash["Masuk Portal /admin-ak"]
  CheckRole -->|"Ya (owner)"| Origin{"Origin Production Non-Loopback?"}
  Origin -->|"Ya (HTTPS Prod)"| MFA["Enroll / Verifikasi TOTP 6 Digit (aal2)"]
  Origin -->|"Tidak (127.0.0.1 Dev)"| Dash
  MFA -->|"Valid"| Dash
```

### Matriks Akses Modul Admin
| Halaman Admin | Owner | Editor | Staff |
|---|:---:|:---:|:---:|
| `/admin-ak` (Ringkasan & Audit Log) | Ya | Ya | Ya |
| `/admin-ak/content` (CMS & Promo Pop-up) | Baca & Edit | Baca & Edit | Baca saja |
| `/admin-ak/orders` — Tab Pesanan, Form Data CV, Lacak Publik, Dampak | Penuh (+ Verifikasi Bayar) | Tidak | Kelola Status (tanpa verifikasi bayar) |
| `/admin-ak/orders` — Tab Voucher Promo & Paket/Template | Penuh | Tidak | Tidak |
| `/admin-ak/team` (Manajemen Peran Tim) | Penuh | Tidak | Tidak |
| `/admin-ak/cv` (Studio CV Pribadi Owner) | Penuh | Tidak | Tidak |

---

## 2. SOP Harian Memproses Order Jasa CV (Form Data CV → Lacak Publik)

Alur ini digunakan setiap kali ada klien baru mengisi `/order-form`:

```mermaid
flowchart LR
  NewIntake["Klien Submit /order-form"] --> DB[("Supabase: cv_intake_submissions")]
  DB --> TabIntake["Admin: /admin-ak/orders -> Tab Form Data CV (A-N)"]
  TabIntake --> Review["Buka Detail A-N & Salin Format WA"]
  Review --> TabTrack["Admin: Tab Lacak Publik"]
  TabTrack --> Stage1["1. Antrean (queued)"]
  Stage1 --> Stage2["2. Penyusunan (drafting)"]
  Stage2 --> Stage3["3. QA ATS (qa)"]
  Stage3 --> Stage4["4. Selesai & Siap Kirim (ready)"]
  Stage4 --> ClientView["Klien Refresh /track?code=AK-2026-XXXX"]
```

### Langkah Praktis di `/admin-ak/orders`
1. **Cek Kiriman Baru:** Buka tab **Form Data CV (A–N)**. Setiap kiriman dari `/order-form` langsung tampil dari database Supabase lengkap dengan kode lacak, paket layanan, target posisi, nomor HP, dan tombol **Salin Format WA** serta pratinjau lengkap Bagian A–N.
2. **Update Progres di Tracker:** Pindah ke tab **Lacak Publik**, cari kode `AK-2026-XXXX` yang sama, ubah dropdown **Tahap** (`queued` → `drafting` → `qa` → `ready`), perbarui **Estimasi Selesai** serta **Catatan Progres Publik**, lalu klik **Simpan**.
   - Mutasi memanggil `POST /api/admin-ak/orders` (`op: "tracking-upsert"`) yang hanya memperbarui kolom progres publik di `cv_intake_submissions` **tanpa menghapus** payload A–N klien.
   - Klien langsung melihat perubahan secara real-time di `/track?code=AK-2026-XXXX`.
3. **Menambah Kode Lacak Manual (Order via WA Langsung):** Jika klien memesan langsung lewat chat WhatsApp tanpa mengisi `/order-form`, admin cukup membuat kode baru lewat form **Tambah Kode Lacak Pesanan Jasa CV** di tab **Lacak Publik**. Nama klien otomatis disamarkan (`maskClientName`).

---

## 3. Alur Operasional Modul Lain

### A. Verifikasi Pembayaran Manual & Ekspor CSV (`/admin-ak/orders` → Tab Pesanan)
- Filter berdasarkan status (`received`, `working`, `done`) atau cari referensi transfer.
- **Owner** memeriksa dana masuk di rekening/QRIS, lalu klik **Konfirmasi Bayar** (`op: "order-confirm"` → menjalankan RPC `confirm_payment` yang mencatat `paid_at`, membuat periode langganan, dan menulis `audit_events` dalam satu transaksi).
- Tersedia tombol unduh CSV (`GET /api/admin-ak/orders?format=csv`) yang sudah aman dari *CSV Formula Injection*.

### B. Kelola Harga, Voucher, & Catatan Dampak (`/admin-ak/orders`)
- **Voucher Promo:** Tambah/nonaktifkan/hapus kode voucher (`percent` atau `fixed`, batas minimal transaksi, kuota pakai, cakupan `all`/`plans`/`services`). Mutasi otomatis meng-invalidate cache `/pricing`.
- **Paket & Template:** Ubah harga aktif, harga coret (`compare_at_price`), badge promo, kuota ekspor/AI, serta publikasi template. Mutasi otomatis menyegarkan `/pricing` dan `/billing`.
- **Catatan Dampak:** Catat klien yang terbantu (tanpa nama asli) untuk menggerakkan angka dampak transparan di Landing Page.

### C. Kelola Konten CMS & Promo Pop-up (`/admin-ak/content`)
- CRUD penuh untuk Testimoni, FAQ, 4 Layanan Jasa CV, Logo Perusahaan, Pengaturan Situs (WhatsApp, tagline footer, hero), dan **Promo Pop-up 4:5** (rotasi otomatis per N menit).
- Unggah gambar lewat `/api/admin-ak/upload` (validasi magic bytes + bucket `cms-assets`). Setiap simpan otomatis memanggil `invalidatePublicCmsCache()`.

### D. Manajemen Tim (`/admin-ak/team`) & CV Saya (`/admin-ak/cv`)
- **Owner** menambah/mencabut peran `editor` atau `staff` berdasarkan email akun yang sudah terdaftar di Supabase Auth (`/api/admin-ak/roles`).
- **Owner** mengelola CV pribadinya sendiri di `/admin-ak/cv` tanpa menyentuh kuota pelanggan maupun data publik.
