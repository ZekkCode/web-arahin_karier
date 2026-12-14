# Keamanan & Kepatuhan - Arahin Karier

Dokumen ini menjelaskan seluruh lapisan keamanan aplikasi **Arahin Karier** (Next.js 16 + Supabase Cloud + Midtrans) yang telah diaudit dan terverifikasi lewat uji otomatis (`npm test`) serta 24 skenario pentest.

---

## 1. Model Autentikasi & RBAC 3 Peran

| Peran | Sumber Otorisasi | Izin Utama (`lib/admin-auth.ts`) | Wajib MFA (`aal2`) |
|---|---|---|---|
| **Owner** | `auth.users.app_metadata.role === "owner"` | Semua 11 izin (`dashboard:read`, `content:*`, `pricing:write`, `orders:*`, `orders:confirm`, `impact:write`, `roles:manage`, `owner-cv:access`, `audit:read`) | **Ya** (otomatis wajib di origin non-loopback) |
| **Editor** | Tabel `public.admin_roles` (`role = 'editor'`) | `dashboard:read`, `content:read`, `content:write`, `audit:read` | Opsional |
| **Staff** | Tabel `public.admin_roles` (`role = 'staff'`) | `dashboard:read`, `content:read`, `orders:read`, `orders:write`, `impact:write`, `audit:read` | Opsional |
| **Pelanggan** | Supabase Auth (`authenticated`) | Hanya data miliknya sendiri (`auth.uid() = user_id`) | Tidak |
| **Publik** | `anon` | Hanya baca terbatas (`plans`, `templates`, `promo_vouchers` aktif via RLS) & endpoint publik tersaring | Tidak |

- **Anti Privilege Escalation:** Pelanggan tidak dapat mengubah `app_metadata.role` maupun menyisipkan baris ke `public.admin_roles`. Akun non-admin yang mencoba masuk di `/admin-ak/login` langsung di-`signOut()` dan mendapat `403 ADMIN_REQUIRED`.
- **Owner CV Isolation:** `/admin-ak/cv` & `/api/admin/cv` memanggil `session(true)` (`role === "owner"` + AAL2 pada produksi) dan memakai UUID deterministik `ownerCvId(user.id)` sehingga aman dari manipulasi judul draf.

---

## 2. Keamanan Database & Row Level Security (21 Tabel)

Seluruh **21 tabel** di skema `public` mengaktifkan **RLS (`enable row level security`)** dengan prinsip *deny-by-default*:

1. **Tabel Pribadi Pelanggan** (`profile_entries`, `documents`, `applications`, `exports`, `orders`, `subscriptions`, `order_drafts`):
   - Policy RLS membatasi `SELECT/INSERT/UPDATE/DELETE` hanya pada `auth.uid() = user_id`.
   - Mutasi draf membawa nomor revisi (`revision`) untuk mencegah timpa-menimpa (*optimistic locking*).
   - Pengurangan kuota ekspor & AI dilakukan lewat fungsi RPC SQL transaksional (`finalize_export`, `reserve_ai`, `confirm_payment`) dengan penguncian per akun dan idempotensi `request_id`.
2. **Tabel Khusus Server / Admin** (`admin_roles`, `audit_events`, `cms_*`, `impact_*`, `cv_intake_submissions`):
   - `revoke all on ... from anon, authenticated;`
   - `grant all on ... to service_role;`
   - Tidak ada akses `anon`/`authenticated` langsung lewat PostgREST; seluruh pembacaan publik melewati API/loader server yang sudah memfilter kolom & status `published`.
3. **Privasi `cv_intake_submissions` & `/api/track`:**
   - Tabel `cv_intake_submissions` menyimpan data sensitif (nomor WA, email, riwayat A-N).
   - `GET /api/track?code=...` **hanya memilih kolom publik non-PII** (`tracking_code`, `client_alias`, `product_name_id/en`, `stage`, `estimated_done_at`, `note_id/en`, `updated_at`) dan selalu menerapkan `maskClientName()` (contoh: `"Raka Pratama"` → `"R***a P."`, menolak pola email `@`).

---

## 3. Keamanan API, Validasi Input, & Webhook

| Lapisan | Implementasi | Lokasi |
|---|---|---|
| **CSRF / Origin Guard** | Membandingkan header `Origin` terhadap `NEXT_PUBLIC_APP_URL` pada seluruh mutasi `POST`/`PATCH` | `lib/server.ts` (`checkOrigin`) |
| **Input Validation** | Skema ketat **Zod v4** dengan `z.config({ jitless: true })` (bebas `eval`/`new Function` agar lolos CSP) | `lib/model.ts`, `lib/cv-intake.ts`, `lib/cms.ts`, `lib/vouchers.ts` |
| **Rate Limiting** | Distributed Upstash Redis + LRU in-memory (`25.000` bucket) per IP di seluruh endpoint termasuk `/api/payments/notification` & `/api/client-error` | `lib/rate-limit.ts` |
| **Idempotency & Circuit Breaker** | Deduplikasi `Idempotency-Key` pada `/api/orders/intake` + Circuit Breaker untuk Google Apps Script & AI Gateway | `lib/idempotency.ts`, `lib/circuit-breaker.ts` |
| **Observability & Alerting** | Structured JSON logs dengan `x-request-id`, auto-scrub PII/secret, serta ops alert webhook (`ALERT_WEBHOOK_URL`) | `lib/observability.ts`, `app/api/client-error/route.ts` |
| **Midtrans Webhook** | Verifikasi tanda tangan `SHA-512` menggunakan `crypto.timingSafeEqual`, lalu rekonsiliasi ulang ke API Midtrans & validasi nominal rupiah | `app/api/payments/notification/route.ts`, `lib/integrations.ts` |
| **Google Sheets Webhook** | Verifikasi `x-webhook-secret` via `crypto.timingSafeEqual` terhadap `GOOGLE_SHEETS_WEBHOOK_SECRET` | `app/api/orders/intake/route.ts` |
| **Bot Protection** | Verifikasi Cloudflare Turnstile di server saat pendaftaran akun pada origin non-loopback | `lib/server.ts` (`verifyTurnstile`) |
| **Safe Redirects** | Sanitasi parameter `?next=` memakai `safeInternalPath()` untuk mencegah Open Redirect | `lib/intent.ts` |
| **CSV Formula Injection** | Escaping awalan `=`, `+`, `-`, `@`, `\t`, `\r` saat ekspor CSV pesanan di Admin | `app/api/admin/orders/route.ts` (`escapeCsvCell`) |

---

## 4. Keamanan Upload, Render Dokumen, & HTTP Headers

- **Upload Aset CMS (`/api/admin/upload`):**
  - Membatasi ukuran file maks 2 MB dan memvalidasi **magic bytes** biner asli (WEBP, PNG, JPEG), bukan hanya ekstensi/MIME header.
  - File SVG difilter ketat dari elemen/atribut berbahaya (`<script>`, `on*`, `javascript:`, `<foreignObject>`) untuk mencegah Stored XSS.
- **Storage Privat (`documents`):**
  - PDF hasil ekspor tidak dapat diakses lewat URL publik; unduhan melalui `GET /api/exports/[id]` memverifikasi sesi & kepemilikan baris di database sebelum membaca objek.
- **Render CV & JSON-LD:**
  - `lib/paper.ts` melakukan HTML escaping pada seluruh teks CV & memvalidasi protokol tautan (`http://` / `https://` saja).
  - JSON-LD pada layout/landing men-escape `<` menjadi `\u003c` untuk mencegah breakout tag `<script>`.
- **Redaksi PII ke AI (`lib/integrations.ts`):**
  - Sebelum teks dikirim ke Gemini/OpenAI, alamat email, nomor HP, dan tautan pribadi diredaksi menjadi `[email]`, `[phone]`, `[link]`.
- **HTTP Security Headers (`next.config.ts`):**
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN` & `frame-ancestors 'self'`
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(self)`
  - `Cross-Origin-Opener-Policy: same-origin-allow-popups`
  - `Content-Security-Policy` ketat tanpa `unsafe-eval`, mengizinkan hanya `'self'`, `*.supabase.co`, `challenges.cloudflare.com`, dan `midtrans.com`.

---

## 5. Checklist Keamanan Sebelum Go-Live

- [ ] Rotasi `SUPABASE_SERVICE_ROLE_KEY` bila pernah dibagikan atau dipakai di mesin uji sementara.
- [ ] Hapus `OWNER_PASSWORD` dari `.env.local` dan environment server setelah akun Owner berhasil dibuat.
- [ ] Aktifkan MFA TOTP (`aal2`) pada login pertama Owner di domain production HTTPS.
- [ ] Isi `TURNSTILE_SITE_KEY` & `TURNSTILE_SECRET_KEY` dengan hostname production.
- [ ] Pastikan `NEXT_PUBLIC_APP_URL` menggunakan origin `https://` final (bukan `http://127.0.0.1:3000`).
- [ ] Pastikan `.env.local`, `private/owner-cv.json`, dan `panduan-setup-sebelum-production/` tetap berstatus gitignored.
