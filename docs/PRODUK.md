# Produk — Arahin Karier

> Lihat [USERFLOW.md](USERFLOW.md) untuk diagram perjalanan pengguna dan [ADMINFLOW.md](ADMINFLOW.md) untuk operasional harian admin.

| Keputusan | Implementasi Aktual |
|---|---|
| Nama & Bahasa | **Arahin Karier** — dwi-bahasa Indonesia (`id`) dan English (`en`) |
| Dua Jalur Utama | (1) **Editor CV Mandiri** (Gratis & Pro) dan (2) **Jasa Penyusunan CV & Karier** (tanpa wajib login) |
| Template ATS | `Classic ATS`, `Starter ATS`, `Modern ATS` dengan 8 pilihan font resmi CV ATS |
| ATS Score Checker | Penilaian otomatis skor `0–100` + **Job Keyword Matcher** langsung di dalam editor (`lib/ats-score.ts`) |
| Kuota Gratis | 2 ekspor PDF A4 gratis per akun (unduh ulang dari arsip PDF tidak memotong kuota; dapat diubah ke `per-kind` via `FREE_EXPORT_SCOPE`) |
| Paket Editor Pro | **Pro Mingguan** (7 hari) & **Pro Bulanan** (30 hari) dengan harga aktif, harga coret, badge promo, kuota ekspor/AI yang dikelola lewat Admin (`/admin/orders`) |
| 4 Paket Jasa CV | **CV PDF** (`Rp10.000`), **CV + Surat Lamaran** (`mulai Rp15.000`), **Review & Bedah CV ATS** (`Rp10.000`), **Rebranding LinkedIn** (`mulai Rp20.000`) — satu kali pengerjaan, tanpa revisi |
| Form Data CV Online | `/order-form` — 2 mode (**Cepat** & **Wizard 5 Tahap A–N**), auto-save draf browser, langsung tersimpan ke Supabase + kode lacak otomatis + format WA rapi (tanpa em-dash) |
| Lacak Order Publik | `/track` — pemantauan 4 tahap (**Antrean → Penyusunan → QA ATS → Selesai**) tanpa perlu login dengan nama tersamarkan |
| Voucher Promo | Diskon persentase atau nominal tetap (`LAUNCH20`, `FRESHGRAD`, dst.) yang berlaku di `/pricing`, `/billing`, dan divalidasi ulang di server |
| AI Assistant | Perbaiki teks, terjemahkan ID/EN, dan sesuaikan dengan lowongan (dengan redaksi PII otomatis sebelum dikirim ke provider) |

---

## Ringkasan Alur Utama
1. **Jalur Jasa CV (Tanpa Login):** Pengunjung membuka `/`, `/services`, atau `/order-form` → isi Form Data CV (Mode Cepat atau A–N) → terima kode lacak `AK-2026-XXXX` → konfirmasi & kirim lampiran via WhatsApp → pantau progres pengerjaan secara mandiri di `/track?code=AK-2026-XXXX`.
2. **Jalur Editor Mandiri:** Pengguna daftar/masuk (`/register`, `/login`) → isi Bank Profil → pilih template & font → cek **Live ATS Score** → ekspor PDF A4 → kelola status lamaran di Pelacak Lamaran → upgrade paket di `/pricing` & `/billing` (dengan kode voucher) jika kuota habis.
3. **Jalur Pengelolaan Admin:** Owner, Editor, dan Staff masuk lewat `/admin/login` untuk mengelola konten CMS, Promo Pop-up 4:5, pesanan, kiriman Form Data CV, progres Lacak Publik, voucher, catatan dampak, dan peran tim.
