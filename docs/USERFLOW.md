# Alur Pengguna (User Flow) — Arahin Karier

Dokumen ini memetakan seluruh perjalanan pengguna akhir di **Arahin Karier**, mencakup **3 jalur utama**: (1) Pemesanan Jasa CV + Tracker tanpa login, (2) Editor CV Mandiri + ATS Score + Export PDF, dan (3) Langganan & Voucher Promo di `/billing`.

---

## 1. Alur Jasa CV Tamu (`/order-form` → Supabase → `/track`)

Pengguna tidak wajib membuat akun untuk memesan Jasa CV atau melacak progres pesanan.

```mermaid
flowchart TD
  Start["Pengunjung di / atau /services"] --> Choice{"Cara Pesan Jasa CV"}
  Choice -->|"Klik Pesan Jasa CV"| WaModal["Modal WhatsApp (Pilih 4 Paket)"]
  Choice -->|"Klik Form Data CV"| FormPage["Halaman /order-form"]
  WaModal -->|"Isi Form Online A-N"| FormPage
  WaModal -->|"Langsung Chat WA"| WaDirect["Chat Admin WhatsApp"]

  FormPage --> Mode{"Pilih Mode Pengisian"}
  Mode -->|"Cepat (2 menit)"| QuickFill["Form Ringkas + Link CV Lama/LinkedIn"]
  Mode -->|"Lengkap (A-N)"| Wizard["Wizard 5 Tahap (Identitas s/d Lampiran)"]

  QuickFill --> Submit["POST /api/orders/intake"]
  Wizard --> Submit
  Submit --> Validate["Validasi Zod + Rate Limit"]
  Validate --> SaveDB[("Upsert Supabase: cv_intake_submissions")]
  SaveDB --> CodeGen["Terbit Kode Lacak AK-2026-XXXX"]
  CodeGen --> Success["Layar Sukses /order-form"]

  Success --> CopyLink["Salin Link Lacak /track?code=..."]
  Success --> ConfirmWA["Klik Konfirmasi & Kirim Lampiran ke WA"]
  Success --> OpenTrack["Buka /track?code=AK-2026-XXXX"]

  OpenTrack --> TrackAPI["GET /api/track (Kolom Tersamarkan)"]
  TrackAPI --> Progress["Tampil 4 Tahap: Antrean -> Penyusunan -> QA ATS -> Selesai"]
```

### Detail Pengalaman Pengguna di `/order-form` & `/track`
1. **Auto-Save Draf Lokal:** Saat mengisi `/order-form`, isian otomatis tersimpan di browser agar tidak hilang jika halaman tertutup, dan bisa di-reset lewat tombol **Reset Draf**.
2. **Privasi di `/track`:** Pencarian kode tidak memerlukan login, tetapi halaman hanya menampilkan inisial nama yang disamarkan (contoh: `R***a P.`), nama paket layanan, tahap progres (`queued`, `drafting`, `qa`, `ready`), estimasi selesai, dan catatan publik dari admin.
3. **Jalur Lanjut di `/track`:** Jika kode tidak ditemukan atau pengguna belum memesan, tersedia tombol langsung menuju `/order-form` dan tombol tanya admin via WhatsApp.

---

## 2. Alur Editor CV Mandiri (Gratis → Pro)

```mermaid
flowchart TD
  Landing["Landing / (Preview 3 Template ATS)"] --> Auth{"Sudah Login?"}
  Auth -->|"Belum"| LoginReg["/register atau /login (Email / Google OAuth)"]
  Auth -->|"Sudah"| Workspace["Workspace Editor CV (/)"]
  LoginReg -->|"Callback /auth/callback"| Workspace

  Workspace --> Profile["Isi / Perbarui Bank Profil"]
  Workspace --> Draft["Buat / Edit Draf CV atau Surat Lamaran"]
  Draft --> Style["Pilih 3 Template ATS & 8 Font Resmi"]
  Draft --> ATS["Cek Live ATS Score (0-100) + Job Matcher"]
  Draft --> AI["Opsional: Saran AI (PII Diredaksi Server)"]
  Draft --> Tracker["Catat di Pelacak Lamaran"]

  Draft --> Export{"Klik Ekspor PDF A4"}
  Export -->|"Kuota Tersedia (2 Gratis / Paket Aktif)"| PDF["Render Chromium A4 -> Storage documents -> Unduh"]
  Export -->|"Kuota Habis"| Upgrade["Arahkan ke /pricing & /billing"]
```

---

## 3. Alur Harga, Voucher Promo, & Billing (`/pricing` → `/billing`)

```mermaid
sequenceDiagram
  actor U as Pengguna
  participant P as /pricing
  participant B as /billing
  participant V as /api/vouchers/validate
  participant W as /api/workspace
  participant DB as Supabase Cloud
  participant M as Midtrans Snap

  U->>P: Bandingkan Paket Mingguan/Bulanan & Salin Kode Voucher
  U->>B: Klik Pilih Paket (/billing?plan=monthly&voucher=LAUNCH20)
  B->>V: POST cek validitas voucher & potongan harga
  V->>DB: Query public.promo_vouchers
  V-->>B: Diskon valid + nominal akhir
  U->>B: Pilih metode bayar (Midtrans / Transfer Manual) & Submit
  B->>W: POST op "order" + voucherCode
  W->>DB: Validasi ulang voucher server-side, insert orders, increment used_count
  alt Metode Gateway (Midtrans)
    W->>M: Buat transaksi Snap sesuai nominal setelah diskon
    M-->>W: Redirect URL Snap
    W-->>B: { url, orderId, order }
    B-->>U: Arahkan ke halaman pembayaran Midtrans
  else Metode Transfer Manual
    W-->>B: { ok: true, orderId, order }
    B-->>U: Tampilkan di Riwayat Tagihan (Menunggu Verifikasi Admin)
  end
```

---

## 4. Alur Pemulihan Kata Sandi
1. Pengguna membuka `/forgot-password` dan memasukkan email akun.
2. `POST /api/auth` (`mode: "forgot"`) mengirim tautan reset via Supabase Auth dengan tujuan `/auth/callback?next=%2Freset-password`.
3. Setelah tautan diklik, sesi pemulihan aktif dan pengguna menetapkan kata sandi baru di `/reset-password`.
