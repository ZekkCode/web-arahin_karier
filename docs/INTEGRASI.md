# Integrasi — Arahin Karier

Semua kunci server disimpan di `.env.local` (pengembangan) atau environment variables hosting (produksi). Jangan pernah men-commit atau mencetak nilai rahasia. Panduan langkah demi langkah lokal (gitignored) juga tersedia di `panduan-setup-sebelum-production/`.

---

## 1. Supabase Cloud (Database, Auth, & Storage)
1. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (dan/atau `NEXT_PUBLIC_SUPABASE_KEY`), serta `SUPABASE_SERVICE_ROLE_KEY`.
2. Jalankan seluruh **8 migrasi SQL** secara berurutan dari `supabase/migrations/` (atau gunakan bundle sekali jalan `panduan-setup-sebelum-production/ALL-MIGRATIONS-RUN-ONCE.sql` di Supabase SQL Editor).
3. Pastikan bucket Storage `documents` (privat) dan `cms-assets` (publik, maks 2 MB) sudah terbuat oleh migrasi.
4. Buat akun Owner pertama dengan mengisi `OWNER_EMAIL` dan `OWNER_PASSWORD` (min. 12 karakter) di `.env.local`, simpan file, lalu jalankan `npm run owner`. Setelah sukses (`Owner created.`), hapus `OWNER_PASSWORD` dari `.env.local`.

---

## 2. Google OAuth
1. Buat OAuth Client tipe Web di Google Cloud Console.
2. Daftarkan callback Supabase `https://<project-ref>.supabase.co/auth/v1/callback` pada Authorized redirect URIs.
3. Aktifkan provider Google di Supabase Dashboard → **Authentication → Providers**, lalu daftarkan `<NEXT_PUBLIC_APP_URL>/auth/callback` di **URL Configuration → Redirect URLs**.
4. Set `GOOGLE_LOGIN_ENABLED=true` di environment aplikasi dan restart.

---

## 3. Google Form & Google Spreadsheet 2 Arah (Opsional)
Form Data CV (`/order-form`) sudah tersimpan langsung ke tabel Supabase `cv_intake_submissions`. Jika ingin sinkronisasi otomatis 2 arah ke Google Spreadsheet dan Google Form:
1. Deploy script `scripts/google-apps-script/arahin-form-and-sheet.gs` sebagai Apps Script Web App (`Execute as: Me`, `Who has access: Anyone`).
2. Isi di `.env.local`:
   - `GOOGLE_SHEETS_WEBHOOK_URL=https://script.google.com/macros/s/.../exec`
   - `GOOGLE_SHEETS_WEBHOOK_SECRET=<rahasia-acak-min-32-karakter>`
   - `NEXT_PUBLIC_GOOGLE_FORM_URL=<url-google-form-opsional>`
3. Setiap submit di `/order-form` otomatis mendorong 27 kolom data ke Spreadsheet, dan kiriman dari Google Form otomatis mendorong balik ke `POST /api/orders/intake` dengan header `x-webhook-secret` yang diverifikasi memakai `timingSafeEqual`.

---

## 4. Gemini atau OpenAI (Asisten AI)
- Pilih `AI_PROVIDER=gemini` (`GEMINI_API_KEY`, `GEMINI_MODEL`) atau `AI_PROVIDER=openai` (`OPENAI_API_KEY`, `OPENAI_MODEL`).
- Seluruh panggilan dilakukan di server; data pribadi (email, nomor HP, tautan) otomatis diredaksi sebelum dikirim ke provider.
- Atur kuota gratis harian dengan `AI_FREE_DAILY_LIMIT` (default: 5 permintaan sukses per 24 jam).

---

## 5. Pembayaran Manual & Midtrans Snap
- **Manual:** Isi `MANUAL_PAYMENT_INSTRUCTIONS`. Pelanggan memasukkan referensi transfer; Owner memverifikasi lewat `/admin/orders` (**Konfirmasi Bayar** → RPC `confirm_payment`).
- **Midtrans:** Isi `MIDTRANS_SERVER_KEY` dan `MIDTRANS_PRODUCTION=false` (sandbox) atau `true` (live). Daftarkan `<NEXT_PUBLIC_APP_URL>/api/payments/notification` di dashboard Midtrans. Webhook memverifikasi tanda tangan `SHA-512` dan merekonsiliasi nominal transaksi sebelum mengaktifkan paket.
- Diskon voucher divalidasi ulang di server sebelum transaksi Midtrans dibuat.

---

## 6. Produksi, Turnstile, & MFA
- Tetapkan `NEXT_PUBLIC_APP_URL` ke origin HTTPS produksi final.
- Isi `TURNSTILE_SITE_KEY` & `TURNSTILE_SECRET_KEY` (Cloudflare Turnstile) untuk melindungi pendaftaran akun dari bot.
- Pada origin produksi (non-loopback), login Owner otomatis mewajibkan pendaftaran & verifikasi **MFA TOTP (`aal2`)**.
- Jalankan di runtime Node `>= 22` dengan Chromium tersedia untuk render PDF A4 (`lib/pdf.ts`).
