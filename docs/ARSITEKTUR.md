# Arsitektur - Arahin Karier

> Lihat juga [MEMORY.md](MEMORY.md) untuk daftar lengkap 34 route, 21 tabel, dan *known gotchas*, serta [SECURITY.md](SECURITY.md) untuk detail kontrol keamanan.

| Bagian | Lokasi |
|---|---|
| Middleware sesi (Next.js 16) | `proxy.ts`, `utils/supabase/{server,client,middleware}.ts` |
| Server helpers & cache publik | `lib/server.ts` (`serviceClient`, `sessionClient`, `requireAdmin`, `getPublicCmsData`, `getPublicPlans`, `getPublicVouchers`, `getPublicImpactSummary`), `lib/owner.ts`, `lib/admin-auth.ts`, `lib/rate-limit.ts` |
| UI publik, form, & tracker | `components/landing.tsx`, `components/public-page-shell.tsx`, `components/order-form-client.tsx`, `components/track-page-client.tsx`, `components/pricing-page-client.tsx`, `components/billing-page-client.tsx`, `components/services-page-client.tsx`, `components/templates-page-client.tsx`, `components/promo-popup.tsx`, `components/whatsapp-order-modal.tsx` |
| Workspace editor & ATS Score | `components/app.tsx`, `components/editor.tsx`, `components/operations.tsx`, `components/ats-score-panel.tsx`, `components/owner-cv.tsx`, `lib/ats-score.ts` |
| Portal Admin (RBAC 3 role) | `app/admin-ak/*`, `components/admin/*` (CMS, Orders/Intake/Track/Vouchers/Impact/Plans, Team, Owner CV) |
| Observability, Circuit Breaker, & Idempotency | `lib/observability.ts`, `lib/circuit-breaker.ts`, `lib/idempotency.ts`, `lib/sheet-sync.ts` |
| Model, validasi, & layanan | `lib/model.ts`, `lib/fonts.ts`, `lib/cv-intake.ts`, `lib/vouchers.ts`, `lib/cms.ts`, `lib/impact.ts`, `lib/service-config.ts` |
| Renderer A4 & PDF | `lib/paper.ts`, `lib/pdf.ts`, `lib/exports.ts` |
| Integrasi provider | `lib/integrations.ts` (Midtrans, Vercel AI Gateway/Gemini/OpenAI), `scripts/google-apps-script/arahin-form-and-sheet.gs` |
| Database & migrasi | `supabase/migrations/` (10 migrasi, 21 tabel, 2 bucket Storage), `supabase/tests/database/` |
| CI/CD & Scheduled Cron | `.github/workflows/ci.yml`, `vercel.json` (`/api/cron/retry-sheet-sync`) |
| Load balancer multi-node | `Dockerfile`, `docker-compose.lb.yml`, `nginx/load-balancer.conf` |

---

## 1. Data, Sesi, & Caching
- **Proxy Sesi (`proxy.ts`):** Menyegarkan token sesi Supabase SSR hanya bila cookie `sb-*` terdeteksi sehingga halaman publik (`/` / `/pricing` / `/order-form` / `/track`) tetap cepat tanpa round-trip auth yang tidak perlu.
- **Isolasi Data & RLS:** Seluruh 21 tabel mengaktifkan RLS. Pelanggan hanya mengakses data miliknya (`auth.uid() = user_id`), dengan *optimistic locking* nomor revisi pada `documents`. Tabel admin & intake (`cv_intake_submissions`, `cms_*`, `admin_roles`, `audit_events`) hanya diakses oleh server via singleton `serviceClient()` (`service_role`).
- **Caching Publik (`unstable_cache`):** `getPublicCmsData()`, `getPublicPlans()`, `getPublicVouchers()`, dan `getPublicImpactSummary()` di-cache 60 detik dengan tag masing-masing. Setiap mutasi admin memanggil `invalidatePublicCmsCache()` agar perubahan langsung tampil di `/`, `/pricing`, `/billing`, dan `/services`.

---

## 2. Ekspor PDF, Kuota, & Pembayaran
- **Single Renderer A4:** Preview HTML dan PDF Chromium berbagi satu renderer (`lib/paper.ts`) dengan escaping teks ketat, sanitasi tautan, dan 8 pilihan font ATS. Di landing page, preview menggunakan `preview: true` agar halaman tetap memiliki tepat satu `<h1>`.
- **Kuota Transaksional:** Ekspor PDF dan kredit AI dikunci per akun lewat fungsi SQL (`finalize_export`, `reserve_ai`) dan idempoten per `request_id`.
- **Pembayaran & Voucher Server-Side:** `POST /api/workspace` (`op: "order"`) memvalidasi `voucherCode` ulang terhadap `public.promo_vouchers`, menghitung potongan di server, mencatat `voucher_code` & `discount_amount` di `orders`, menaikkan `used_count`, lalu membuat sesi Midtrans Snap atau order transfer manual. Webhook `/api/payments/notification` memverifikasi `SHA-512` (`timingSafeEqual`) dan merekonsiliasi nominal sebelum memanggil RPC `confirm_payment`.

---

## 3. Permukaan API Lengkap

| Route | Fungsi |
|---|---|
| `POST /api/auth` | Signup, login, admin-login, Google OAuth, forgot/reset password, logout, MFA TOTP |
| `GET /auth/callback` | Pertukaran kode OAuth / konfirmasi email / reset password |
| `GET /api/health` | Readiness DB (`default`) atau liveness cepat (`?mode=live`) + `instanceId` untuk Load Balancer |
| `GET /api/cms` & `GET /api/impact` | Data CMS publik & ringkasan dampak ter-cache |
| `POST /api/orders/intake` | Submit Form Data CV (Web & Webhook Google Form) dengan `Idempotency-Key`, simpan Supabase dulu + sync non-blocking `after()` di balik Circuit Breaker |
| `GET /api/cron/retry-sheet-sync` | Outbox retry worker terjadwal (dilindungi `CRON_SECRET`) untuk menyinkronkan ulang baris `sheet_synced = false` |
| `POST /api/client-error` | Beacon error ringan dari `app/error.tsx` ke structured log & ops alert webhook |
| `GET /api/track` | Cek progres pesanan publik (`?code=AK-...`) dari `cv_intake_submissions` (kolom tersamarkan) lalu fallback `orders` |
| `POST /api/vouchers/validate` | Validasi kode voucher terhadap `public.promo_vouchers` |
| `GET/POST/PATCH /api/workspace` | Profil, draf CV/surat, pelacak lamaran, ekspor PDF, AI, pesanan + voucher, rekonsiliasi pembayaran |
| `GET /api/exports/[id]` | Unduh PDF privat dari Storage `documents` setelah verifikasi kepemilikan |
| `POST /api/payments/notification` | Webhook Midtrans terverifikasi SHA-512 |
| `/api/admin/{overview,cms,orders,roles,upload,cv}` | Portal admin terproteksi RBAC (`requireAdmin`) + AAL2 untuk Owner di produksi |

---

## 4. Skalabilitas & Load Balancer
Aplikasi dibangun dengan `output: "standalone"` dan mendukung skema **3-node Nginx `least_conn`** (`docker-compose.lb.yml` + `nginx/load-balancer.conf`) dengan *healthcheck* `/api/health?mode=live`. Pada simulasi beban tinggi dan chaos failover (mematikan 1 node di tengah request), throughput meningkat dari 35 req/s (1 node) menjadi **82 req/s (+134%)** dengan **0% error (400/400 OK)**.
