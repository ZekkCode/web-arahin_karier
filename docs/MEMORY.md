# Project Memory & Context — Arahin Karier

> **Single Source of Truth Anti-Halusinasi AI.**
> Bacalah file ini **sebelum** mengubah kode, skema database, atau alur UI. Perbarui bagian **Log Memori & Perubahan Terakhir** (serta tabel terkait bila ada perubahan struktural) **setiap selesai sesi edit/fitur**.

---

## 1. Identitas & Stack Aktual

| Item | Nilai Factual |
|---|---|
| Nama Produk | **Arahin Karier** (paket npm: `arahincv`, dwi-bahasa `id` & `en`) |
| Root Aplikasi | `e:\ProjectZekk\ArahinKarier\arahinkarier` |
| Framework | Next.js `16.4.6` (App Router, Turbopack, `output: "standalone"`, `proxy.ts`) |
| Runtime & UI | Node `>= 22`, React `19.3.1`, TypeScript `6.0.3`, Tailwind CSS `4.3.5`, Lucide React |
| Motion & Landing | GSAP `3.15` + ScrollTrigger + `@gsap/react`, Lenis `1.3.28` (`autoRaf: false`), AOS `2.3.4` (scoped ke `/`) |
| Validasi | Zod `4.6.7` (**WAJIB `z.config({ jitless: true })`** agar lolos CSP tanpa `unsafe-eval`) |
| Backend & DB | Supabase Cloud (`@supabase/supabase-js` `2.119.2`, `@supabase/ssr` `0.12.7`) — **21 tabel**, **8 migrasi SQL**, **2 bucket Storage** |
| PDF Engine | Playwright Chromium (`lib/pdf.ts`) + print A4 fallback di mode lokal |
| Pembayaran | Midtrans Snap + Webhook SHA-512 & Transfer Manual (verifikasi Owner) |
| Load Balancer | 3-node Nginx `least_conn` (`nginx/load-balancer.conf`, `docker-compose.lb.yml`, `/api/health?mode=live`) |

---

## 2. Peta Lengkap Route (34 Route)

### Halaman Publik & Auth
- `/` — Landing Page Cutting-Mat Studio (guest) / Workspace Editor CV (signed-in)
- `/templates` — Galeri 3 Template ATS (`Classic ATS`, `Starter ATS`, `Modern ATS`)
- `/pricing` — Perbandingan paket Editor Pro (Mingguan/Bulanan) + 4 Jasa CV + Strip Voucher Promo live dari DB
- `/services` — Katalog 4 layanan Jasa CV (CV PDF, CV + Surat Lamaran, Review & Bedah CV, Rebranding LinkedIn)
- `/order-form` — Form Data Pembuatan CV (Bagian A–N), 2 mode (**Cepat** & **Wizard 5 Tahap**), simpan ke DB Supabase + Kode Lacak otomatis + tombol WA & salin link lacak
- `/track` — Pelacakan Progres Pesanan Jasa CV publik tanpa login (`?code=AK-2026-XXXX`, privasi nama disamarkan)
- `/billing` — Kelola kuota, langganan Pro, kode voucher server-side, checkout Midtrans/manual, riwayat tagihan
- `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback` — Alur autentikasi pengguna
- `/about`, `/contact`, `/privacy`, `/refund`, `/terms` — Halaman profil, kontak, dan legalitas

### Portal Admin (RBAC 3 Role: `owner`, `editor`, `staff` — Route Rahasia `/admin-ak`)
- `/admin-ak/login` — Login khusus portal admin + verifikasi MFA TOTP `aal2` (wajib pada origin non-loopback)
- `/admin-ak` — Ringkasan metrik operasional & audit terbaru
- `/admin-ak/content` — CMS CRUD (Testimoni, FAQ, Layanan, Logo Perusahaan, Promo Pop-up 4:5, Pengaturan Situs, Upload Aset)
- `/admin-ak/orders` — 6 tab: **Pesanan**, **Form Data CV (A–N)**, **Lacak Publik**, **Voucher Promo**, **Catatan Dampak**, **Paket & Template**
- `/admin-ak/team` — Manajemen peran tim (`owner` only)
- `/admin-ak/cv` — Studio CV pribadi Owner (`owner` only, ID deterministik `ownerCvId`)

### API Route Handlers
- Auth & Health: `/api/auth`, `/api/health` (`?mode=live` untuk liveness LB, default readiness DB)
- Publik: `/api/cms`, `/api/impact`, `/api/track`, `/api/vouchers/validate`, `/api/orders/intake`
- Workspace & Transaksi: `/api/workspace`, `/api/exports/[id]`, `/api/payments/notification`
- Admin: `/api/admin/overview`, `/api/admin/cms`, `/api/admin/orders`, `/api/admin/roles`, `/api/admin/upload`, `/api/admin/cv`

---

## 3. Peta Database Production (21 Tabel, 8 Migrasi, 2 Bucket)

### Daftar 8 Migrasi SQL (`supabase/migrations/`)
1. `202611240001_init.sql` — Tabel inti (`plans`, `templates`, `profile_entries`, `documents`, `applications`, `exports`, `orders`, `subscriptions`, `audit_events`), RLS, RPC kuota (`finalize_export`, `reserve_ai`, `confirm_payment`), bucket `documents` (privat).
2. `202611250001_order_drafts_and_idempotency.sql` — `order_drafts`, `orders.request_id` idempotensi.
3. `202611290001_impact_records.sql` — `impact_records`, `impact_metrics`.
4. `202612050001_cms_and_admin_roles.sql` — `admin_roles`, `cms_testimonials`, `cms_faqs`, `cms_services`, `cms_companies`, `cms_site_settings`, bucket `cms-assets` (publik, 2 MB max).
5. `202612050002_cms_promo_popups.sql` — `cms_promo_popups` (seed 2 poster promo 4:5).
6. `202612050003_pricing_promos.sql` — Kolom harga coret (`compare_at_price`) & badge promo pada `plans` dan `cms_services`.
7. `202612050004_vouchers_and_tracking.sql` — `promo_vouchers` (seed `LAUNCH20`, `FRESHGRAD`), kolom tracking & voucher pada `orders`, + `GRANT ALL ... TO service_role`.
8. `202612100001_cv_intake_and_public_tracking.sql` — `cv_intake_submissions` (RLS ketat, no public SELECT, `GRANT ALL ... TO service_role`).

> Bundle gabungan sekali jalan tersedia di `panduan-setup-sebelum-production/ALL-MIGRATIONS-RUN-ONCE.sql` (gitignored).

### Storage Buckets
- `documents` (privat) — PDF hasil ekspor & pengiriman pesanan, diunduh hanya via `/api/exports/[id]` setelah cek kepemilikan.
- `cms-assets` (publik, max 2 MB) — gambar layanan, logo perusahaan, poster promo pop-up, diupload via `/api/admin/upload` dengan validasi magic-byte & blokir SVG XSS.

---

## 4. Env Variables Utama (Nama Kunci Saja — Jangan Pernah Tulis Nilainya!)

- Wajib Supabase Production: `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (dan/atau `NEXT_PUBLIC_SUPABASE_KEY`), `SUPABASE_SERVICE_ROLE_KEY`.
- Setup Owner Sekali Jalan: `OWNER_EMAIL`, `OWNER_PASSWORD` (min 12 karakter; hapus setelah akun terbuat).
- Opsional Layanan & Integrasi: `SERVICE_WHATSAPP_NUMBER`, `SERVICE_CV_PRICE`, `SERVICE_BUNDLE_PRICE`, `SERVICE_ESTIMATE`, `MANUAL_PAYMENT_INSTRUCTIONS`, `MIDTRANS_SERVER_KEY`, `MIDTRANS_PRODUCTION`, `AI_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `GOOGLE_LOGIN_ENABLED`, `GOOGLE_SHEETS_WEBHOOK_URL`, `GOOGLE_SHEETS_WEBHOOK_SECRET`, `NEXT_PUBLIC_GOOGLE_FORM_URL`.

---

## 5. Larangan Keras & Known Gotchas (Wajib Dicek Sebelum Edit)

1. **Dilarang hardcode data pribadi atau em-dash di UI publik:** Jangan pernah menulis nomor WhatsApp pribadi, email pribadi owner, atau karakter em-dash (`\u2014`) di `components/landing.tsx`, `components/whatsapp-order-modal.tsx`, atau salinan publik (`tests/integrations.test.ts` otomatis gagal jika dilanggar).
2. **Dilarang print/log/commit nilai secret:** Jangan pernah menampilkan isi `SUPABASE_SERVICE_ROLE_KEY`, `OWNER_PASSWORD`, `MIDTRANS_SERVER_KEY`, atau API key lain di terminal, kode, maupun dokumentasi.
3. **Setiap migrasi tabel baru WAJIB menyertakan GRANT eksplisit:** Selalu tulis `alter table ... enable row level security;`, `revoke all on ... from anon, authenticated;`, dan `grant all on ... to service_role;` (Supabase Cloud akan membalas `permission denied` tanpa `grant all` ke `service_role`).
4. **Jangan rusak generic type `serviceClient()`:** Pertahankan pola helper `makeServiceClient()` di `lib/server.ts` agar inferensi tipe Supabase tetap kuat.
5. **Single `<h1>` & aksesibilitas:** Preview CV di landing wajib memakai `preview: true` pada `renderPaper` agar tidak menggandakan `<h1>`.
6. **CSP & Zod v4:** Jangan hapus `z.config({ jitless: true })` atau menambahkan `unsafe-eval`.
7. **Mode Lokal (`setupMode`) vs Production (`!setupMode`):** `setupMode = !configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY`. Di production (`!setupMode`), seluruh data wajib baca/tulis Supabase (jangan pernah fallback diam-diam menimpa data production dengan `localStorage`, dan jangan tampilkan instruksi `.env.local` ke pengguna akhir).
8. **Cache Invalidation:** Setiap mutasi admin terhadap `cms_*`, `plans`, `promo_vouchers`, atau `impact_*` wajib memanggil `invalidatePublicCmsCache()`.
9. **Pembuatan Akun Owner:** `npm run owner` memakai `node --import tsx --env-file=.env.local scripts/create-owner.ts` — pastikan `.env.local` sudah tersimpan di disk sebelum dieksekusi.

---

## 6. Log Memori & Perubahan Terakhir

> **Instruksi Pembaruan:** Tambahkan entri ringkas baru di paling atas daftar setiap selesai sesi coding/edit.

### 2026-12-24: Entitas Pendiri & Pembersihan Tautan Domain Lama
- JSON-LD `Organization` di `/` dan `/about` kini memuat `founder` (`https://www.zakariamp.my.id/#person`) dari konstanta `founder` di `lib/site.ts`. `parentOrganization` dan `sameAs` ke `arahin.biz.id` dihapus karena domain itu belum punya halaman; pasang lagi setelah domainnya aktif.
- `/about` menampilkan nama pendiri dengan tautan ke portofolio. `llms.txt`, README, dan `.env.example` memakai `karier.arahin.biz.id`.
- `tests/integrations.test.ts`: nama pendiri kini boleh ada di `lib/site.ts` (sebelumnya hanya `landing.tsx`/`app.tsx`). Larangan email dan nomor WA pribadi tetap berlaku.
- Testimoni dan logo perusahaan disembunyikan lewat `socialProof` di `lib/site.ts` sampai ada bukti dan izin. Data CMS tetap ada.
- Tautan footer AKV diganti dari `akv.zakariamp.id` ke `karyavisual.arahin.biz.id`.

### 2026-12-12 (Batch 7) — Dua Poster Promo Murni PNG→WebP (Tanpa Tombol UI) untuk Pop-Up CRUD
- Membuat dua poster promo 4:5 (`1080x1350`) murni tanpa tombol UI di dalam gambar, dengan aktor hero laki-laki & perempuan asli, logo resmi `AK Arahin Karier`, dan palet `#0B4626` / `#1EB963` / `#F9C80E`:
  - Master PNG: `public/assets/promo-poster-cv.png` & `public/assets/promo-poster-branding.png` (siap pakai/upload di CRUD Pop-Up `/admin-ak/content`).
  - Produksi WebP ringan: `public/assets/promo-poster-cv.webp` & `public/assets/promo-poster-branding.webp` (<115 KB) terpasang di `lib/cms.ts`, `components/promo-popup.tsx`, dan tabel `cms_promo_popups` Supabase Cloud.

### 2026-12-12 (Batch 6) — Optimasi Performa Lanjay, Anti-Excess-Fetch & Lazy Loading Penuh
- **Lazy `/api/workspace` di Landing (`components/app.tsx`):** User yang sudah punya session cookie dan membuka `/` polos kini langsung me-render Landing Page dengan **0 request ke `/api/workspace`** (`signedInHint`) — data workspace baru di-fetch on-demand saat user klik `Ruang kerja` atau intent editor. Menghapus pemanggilan `/api/impact` berulang saat `navigate("home")` / `logout()`.
- **Eliminasi RSC Prefetch Spam (`components/app.tsx`, `components/landing.tsx`, `components/public-page-shell.tsx`):** Menambahkan `prefetch={false}` pada seluruh `<Link>` sekunder (navbar, mobile drawer, footer, sidebar, section `#services`) agar browser tidak menembakkan 15+ background fetch saat scroll.
- **Lazy Loading Aset, Modal & Offscreen Sections (`components/landing.tsx`, `components/promo-popup.tsx`, `pricing-page-client.tsx`, `services-page-client.tsx`, `app/globals.css`):** Menunda download chunk `PromoPopup` hingga `4.5s` + `requestIdleCallback`, mengubah `WhatsAppOrderModal` di `/pricing` & `/services` ke `next/dynamic({ ssr: false })`, menambahkan `loading="lazy"` + `decoding="async"` pada logo perusahaan marquee, poster promo, dan logo footer, menunda kalkulasi sample CV/surat hingga modal dibuka, serta memasang CSS `content-visibility: auto; contain-intrinsic-size: auto 520px;` pada section bawah lipatan.

### 2026-12-12 (Batch 5) — Migrasi Portal Admin `/admin-ak`, Perampingan Landing, Mobile Menu, & Technical SEO
- **Migrasi Route Admin (`/admin` → `/admin-ak`):** Memindahkan seluruh `app/admin/*` ke `app/admin-ak/*`, memperbarui `lib/intent.ts`, `lib/admin-page.ts`, `app/robots.ts`, semua komponen admin, dan unit test (`/admin` kini 404). Menghapus total tombol Admin dari Header Landing Page publik.
- **Perampingan Landing Page & Visual Fix:** Menghapus seksi duplikat `#features` (Bento Mockup Dashboard) & `#compare` (Tabel panjang), merampingkan navbar desktop ke 5 link inti, merapikan footer menjadi 4 kolom seimbang (maks 5 link/kolom) dengan logo terang `logo-main.webp`, menyelaraskan CSS token ke palet resmi `#0B4626` / `#1EB963` / `#F9C80E`, memperbaiki crop portrait Closing Banner & kartu `/about`.
- **Mobile UX & Technical SEO:** Menambah drawer navigasi mobile 2 kolom (`.mobile-nav-toggle` / `.mobile-nav-drawer`) pada Landing & `PublicPageShell`, memperbesar tap target voucher & link mobile (`>= 38px`), melengkapi `alternates.canonical` pada seluruh 8 halaman publik, memperkaya `<title>` & `<meta description>` homepage, serta menambah schema `Organization` di JSON-LD.

### 2026-12-12 (Batch 4) — Konversi WebP & Penguatan Identitas Brand Resmi (AK Arahin Karier)
- Mengonversi 5 PNG brand resmi ke WebP teroptimasi: `public/branding/{logo-main.webp, logo-main-dark.webp, logo-mark.webp, logo-mark-badge.webp, logo-profile.webp, logo-profile-2.webp, brand-profile.webp}` serta `public/assets/{laptop-papers-v2.webp, kertas-laptop.webp}` (cutout transparan dari `kertas-&-laptop.png`).
- Mengganti favicon lama `app/icon.svg` dengan `app/icon.png` resmi (AK gradasi hijau-emas di atas squircle `#0B4626`) dan memperbarui `app/opengraph-image.tsx` dengan palet resmi `#0B4626` / `#1EB963` / `#F9C80E` + tagline *Career Guidance & Personal Branding*.
- Memasang logo horizontal WebP resmi di seluruh navbar (`components/app.tsx`, `components/public-page-shell.tsx`), footer gelap (`components/landing.tsx`), panel Auth (`components/auth-page-client.tsx`), Admin Portal (`admin-shell.tsx`, `admin-login-client.tsx`), dan menambah seksi *Identitas Brand Resmi* di `app/about/page.tsx`.

### 2026-12-12 (Batch 3) — Perbaikan Root `/` Routing & Redesign Workspace Anti-Slop
- **Root `/` Routing (`app/page.tsx`, `components/app.tsx`, `auth-page-client.tsx`, `public-page-shell.tsx`, `billing-page-client.tsx`):** Membuka `/` polos (termasuk saat sudah login sebagai Owner/User) sekarang selalu menampilkan **Landing Page** dengan tombol header `Panel Admin` (untuk Owner) + `Ruang kerja` (`/?view=docs`), bukan otomatis melompat ke Workspace.
- **Fix `workspace.css` & Anti-Slop Studio UI (`components/app.tsx`, `app/workspace.css`):** Mengimpor `@/app/workspace.css` langsung di `components/app.tsx` (sebelumnya hanya di-import di chunk lazy `editor.tsx`/`operations.tsx` sehingga tampilan awal `Dokumen` sempat tidak ter-style dan tab mobile muncul di desktop). Mengganti 4 kartu KPI generik dengan strip ledger arsitektural datar (`.ws-ledger`), sidebar warm-stone dengan indikator aktif halus, dan panel daftar dokumen datar (`.ws-sheet-section`).

### 2026-12-12 (Batch 2) — High-Scale Anti-DDoS, PDF Worker Pool, Redis Rate Limit, & Edge Microcaching
- **PDF Engine (`lib/pdf.ts`, `scripts/pdf-worker-server.ts`, `Dockerfile.pdf-worker`):** Browser pooling + `PdfConcurrencyLimiter` (`PDF_MAX_CONCURRENCY`/`PDF_MAX_QUEUE` → `503 PDF_BUSY` anti-OOM) + offload opsional ke dedicated worker via `PDF_WORKER_URL` & `PDF_WORKER_SECRET`.
- **Distributed Rate Limiter (`lib/rate-limit.ts`):** `checkRateLimitAsync()` mendukung Upstash Redis REST (`UPSTASH_REDIS_REST_URL`/`TOKEN`) dengan *fail-safe* ke in-memory LRU; terpasang di `/api/auth`, `/api/orders/intake`, `/api/track`, dan `/api/vouchers/validate`.
- **Read Replica & Cloudflare Purge (`lib/server.ts`, `app/api/impact/route.ts`):** `readReplicaClient()` (`SUPABASE_READ_REPLICA_URL` fallback ke `serviceClient()`), `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` pada `/api/cms` & `/api/impact`, serta `purgeCloudflareEdgeCache()` di `invalidatePublicCmsCache()`.
- **Anti-DDoS Nginx LB & Scale Stack (`nginx/load-balancer.conf`, `docker-compose.scale.yml`, `docs/SCALING-AND-LOAD-BALANCER.md`):** `limit_conn perip_conn 40`, anti-Slowloris timeout, drop scanner `444`, zona rate-limit per endpoint (`/api/orders/intake`, `/api/track`, `/api/vouchers/validate`), edge microcache `proxy_cache_lock on` dengan bypass cookie `sb-*`, serta unit test `tests/scaling-and-ddos.test.ts`.

### 2026-12-12 — Dokumentasi Lengkap `docs/`, Sistem AI Memory, & Kesiapan Live Form + Tracker
- Membuat sistem AI Memory: `docs/MEMORY.md`, `AGENTS.md`, dan `.agents/rules/project-memory-and-guardrails.md`.
- Membuat dokumentasi baru: `docs/SECURITY.md`, `docs/USERFLOW.md`, `docs/ADMINFLOW.md`, `docs/SKILLS.md`, serta menyinkronkan seluruh 6 dokumen lama (`ARSITEKTUR.md`, `PRODUK.md`, `INTEGRASI.md`, `DESAIN.md`, `PENGUJIAN.md`, `LIBRARY.md`).
- Polishing produksi `/order-form` & `/track` + tautan langsung di Landing Navbar (`components/app.tsx`) & section Jasa CV / Footer (`components/landing.tsx`), menghilangkan teks teknis `.env.local` dari badge sukses klien, serta verifikasi live end-to-end Form → Supabase Cloud → `/track`.

### 2026-12-10 — Koneksi Penuh Supabase Cloud Production & Migrasi #8
- Menyambungkan `.env.local` ke Supabase Cloud (`https://rhnefxitgvcijyaiscih.supabase.co`), menambah `utils/supabase/{server,client,middleware}.ts` dan `proxy.ts`.
- Menambah migrasi #8 (`202612100001_cv_intake_and_public_tracking.sql`) dan menambahkan `GRANT ALL ... TO service_role` pada migrasi #7 & #8.
- Menghubungkan penuh `/api/orders/intake`, `/api/track`, `/api/admin/orders` (`op: "tracking-upsert"` + `intakeSubmissions`), validasi voucher server-side di `/api/workspace`, dan `getPublicVouchers()` di `/pricing`.
- Memverifikasi 21/21 tabel aktif di Supabase Cloud dan membuat akun Owner pertama (`npm run owner`).
