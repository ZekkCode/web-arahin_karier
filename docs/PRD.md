# Master PRD: Arahin Karier (Living Production Specification)

- **Produk:** Arahin Karier (`https://arahin-karier.zakariamp.id`)
- **Repositori:** `https://github.com/ZekkCode/web-arahin_karier` (`main`)
- **Stack:** Next.js 16.4.6 (App Router, Turbopack, `output: "standalone"`) + Tailwind CSS v4 + Supabase Cloud (`rhnefxitgvcijyaiscih.supabase.co`, 10 migrasi SQL aktif) + Cloudflare DNS + Vercel Production + Google Form & Spreadsheet 2-arah (`arahkaryavisual@gmail.com`)
- **Terakhir Diperbarui:** 2026-12-14 (Disinkronkan otomatis setiap ada penambahan fitur, revisi, atau perbaikan QC)

---

## 1. Status Sprint & Riwayat Rilis

| Sprint | Fokus Utama | Status | Commit Referensi |
| :--- | :--- | :--- | :--- |
| **Sprint 1-2** | Editor CV ATS + Skor ATS Real-Time + Admin RBAC + 2-Arah Google Form/Spreadsheet + Migrasi #1-#9 + Keamanan RLS + Global `user-select: none` + Cloudflare DNS | **LIVE (PASS)** | `23659cc` |
| **Sprint 3** | Vercel Serverless PDF A4 Fallback, Optional Turnstile + Honeypot `/register`, Vercel AI Gateway (`AI_GATEWAY_API_KEY`), Admin Manual Payment/QRIS (Migrasi #10) | **LIVE (PASS)** | `869ec9b` |
| **Sprint 4** | Anti-Slop Design & UX Writing menyeluruh di seluruh halaman dalam (`/order-form`, `/pricing`, `/services`, `/templates`, `/track`, `/billing`, `/contact`, `/about`, `/refund`, `/login`, `/register`, `/forgot-password`), Dashboard/Editor Guided Tour, QC Visual Hardening, & Proteksi Lock Landing + Close Pop-up | **LIVE (PASS)** | `3dae535` |
| **Sprint 5** | Brand Metadata & Technical SEO menyeluruh: Redesain WhatsApp-safe OG/Twitter image berpusat pada logo AK (`app/opengraph-image.tsx`, `app/twitter-image.tsx`), `app/apple-icon.png`, `app/manifest.ts`, `lib/seo.ts`, canonical + OG/Twitter + `noindex` seluruh route, `robots.ts`, `sitemap.ts` ber-`lastModified`, dan JSON-LD (`WebSite`, `Organization`, `Service`, `BreadcrumbList`) | **LIVE (PASS)** | `0fd1842` |
| **Sprint 6** | High-Concurrency Order Hardening (Prioritas 1 hasil load test `autocannon v9.0.0`): Simpan Supabase dulu + non-blocking Google Sheet sync & audit log via Next.js `after()`, cache 60s `getGoogleIntegrationConfig()` & `getPublicVouchers()` di `/api/orders/intake`, perluasan LRU rate limiter (`25.000` bucket), dan mapping `SyntaxError` JSON rusak ke HTTP `400 INVALID_INPUT` | **LIVE (PASS)** | `8e4deac` |
| **Sprint 7** | Startup Reliability, Observability, Outbox Retry, CI/CD & Analytics (P0 + P1): GitHub Actions CI (`.github/workflows/ci.yml`), Structured JSON Log + `x-request-id` + Ops Alert Webhook (`lib/observability.ts`, `/api/client-error`), Circuit Breaker (`lib/circuit-breaker.ts`), `Idempotency-Key` order deduplication (`lib/idempotency.ts`), Outbox Retry Cron (`/api/cron/retry-sheet-sync`, `vercel.json`) + tombol 1-klik Admin Resync, Redis limiter di Midtrans webhook, perbaikan `proxy.ts` SEO exclusions, `@vercel/analytics` + `@vercel/speed-insights` (+ CSP), & sinkronisasi docs | **LIVE (PASS)** | `c98c1ca` |
| **Sprint 8** | Cloudflare Turnstile Terpadu + Programmatic SEO (`/contoh-cv`) + Floating Admin Toast (`AdminToast` 3-state loading/success/error di seluruh halaman admin) | **LIVE (PASS)** | `20f480f` |
| **Sprint 9** | Live Order Backend Engine Hardening (Migrasi SQL #11 + Startup Concurrency Guards): Atomic Voucher CAS (`claim_promo_voucher`), Saga Rollback (`release_promo_voucher`), Expired Order TTL Sweeper (`sweep_expired_orders`), Partial Indexes Outbox & Expiry, Per-User Rate Limiting di `/api/workspace`, Order FSM (`canTransitionTrackingStage`), Bulkhead Load Shedder (`503 ORDER_BUSY`), Exponential Backoff + Full Jitter di Google Sheet sync, & Real-Time Order Alert (`ORDER_ALERT_WEBHOOK_URL`) | **LIVE (PASS)** | `850903f` |
| **Sprint 10** | Startup SRE, Feature Flags & Canary Rollout, SLO/Error Budget, Cold Start Pinning (`sin1`), Disaster Recovery Backup (`npm run backup`), Email DNS Auth Guide, & Zero-Trust RLS Audit 22 Tabel (Migrasi SQL #12) | **LIVE (PASS)** | current |

---

## 2. Aturan Desain, Keamanan, & UX Writing Wajib (Non-Negotiable)

1. **Strict Zero Em-Dash (`\u2014`) & Zero En-Dash (`\u2013`):** Dilarang keras di seluruh UI, copy, CSS, SQL, WhatsApp template, dan dokumentasi (dijaga otomatis oleh `tests/integrations.test.ts`).
2. **UX Style Writing Standard (Anti-AI-Slop Writing):**
   - **Singkat, langsung, & bebas filler:** Headline halaman dalam maksimal 2-5 kata (1 baris desktop); subjudul maksimal 1 kalimat padat (<= 14 kata) tanpa kalimat korporat klise.
   - **Empatik pada pesan error & validasi:** Jelaskan langkah perbaikan singkat dengan kalimat aktif.
   - **Bilingual Konsisten (ID & EN):** Seluruh copy, microcopy, validasi, dan panduan tour tersedia rapi dalam Bahasa Indonesia dan Inggris melalui `tr(lang, id, en)`.
3. **Proteksi Privasi & Keamanan:**
   - Dilarang menanamkan nomor kontak pribadi/email pribadi owner secara mentah di kode publik (`tests/integrations.test.ts`).
   - Dilarang mencetak atau meng-commit kunci rahasia (`SUPABASE_SERVICE_ROLE_KEY`, `AI_GATEWAY_API_KEY`, `GOOGLE_SHEETS_WEBHOOK_SECRET`, `OWNER_PASSWORD`).
   - Seluruh perhitungan harga dan diskon voucher wajib diverifikasi ulang di server (tidak pernah percaya kalkulasi angka dari browser).
   - Global `user-select: none` aktif di seluruh web, tetap mengizinkan seleksi di `input`/`textarea` dan `@media print`.
4. **Kebijakan Sinkronisasi PRD:** Setiap kali ada penambahan fitur, edit kode, atau revisi UI/UX, `docs/PRD.md` wajib diperbarui agar spesifikasi selalu sesuai kondisi produksi terbaru.
5. **Kunci Desain Tombol Close Pop-up Promo (`.promo-popup-close`):** DILARANG PERNAH mengubah ukuran, posisi, warna, atau opacity tombol close (`X`) pada `components/promo-popup.tsx` & `app/globals.css` (wajib tetap persis `<X size={5} strokeWidth={1.5} />`, `top: 5px; left: 5px; width: 8px; height: 8px; background: transparent; opacity: 0.34`).
6. **Kunci Landing Page (`components/landing.tsx`):** Landing page utama sudah final dan dijaga bersih tanpa floating tour maupun perubahan layout yang tidak diminta.

---

## 3. Spesifikasi Fitur Sprint 3 (Sudah Live di Production)

### 3.1 Auto-Fallback Ekspor PDF A4 di Vercel Serverless
- `lib/exports.ts` mendeteksi `process.env.VERCEL === "1" && !process.env.PDF_WORKER_URL?.trim()`.
- Tetap memvalidasi dokumen (`resolveDocument`), template Pro, kuota 2 ekspor gratis, dan RPC atomik `finalize_export` dengan `p_path: "client-print/<uuid>"`.
- Mengembalikan `{ id, localPrint: true }` agar client (`components/editor.tsx`) langsung membuka dialog cetak A4 bersih (`openLocalA4Print`).
- `app/api/exports/[id]/route.ts` merespons bersih `409 CLIENT_PRINT_EXPORT` untuk entri `client-print/`.

### 3.2 Cloudflare Turnstile Opsional + Anti-Bot Honeypot `/register`
- `lib/server.ts` (`verifyTurnstile`): otomatis bypass jika `loopback()` atau `TURNSTILE_SECRET_KEY` belum diisi; saat diisi, wajib validasi ketat ke `challenges.cloudflare.com` + pencocokan hostname.
- `app/api/auth/route.ts` & `components/auth-page-client.tsx`: field honeypot tersembunyi `hp` menolak bot otomatis dengan `400 INVALID_INPUT` + rate limit 12 percobaan / 5 menit.

### 3.3 Vercel AI Gateway (`AI_GATEWAY_API_KEY`)
- `lib/server.ts` & `lib/integrations.ts` mendukung endpoint `https://ai-gateway.vercel.sh/v1/chat/completions` (default model `google/gemini-2.5-flash-lite`) dengan sensor PII wajib (`redact()`) sebelum dikirim ke LLM.

### 3.4 Instruksi Transfer Manual / QRIS via Dashboard Admin (Migrasi #10)
- `supabase/migrations/202612130002_manual_payment_setting.sql` menambah kolom `manual_payment_instructions` di `public.admin_integration_settings`.
- Dapat diubah Owner langsung dari `components/admin/order-recap-links-card.tsx` tanpa redeploy Vercel dan langsung terbaca di `/billing`.

---

## 4. Spesifikasi Fitur Sprint 4 (Buyer UX Polish, QC Hardening, UX Writing & Dual Tour)

### 4.1 Redesign Anti-Slop `/order-form` (Editorial Flat Form + Sticky Summary Rail + Anti-Slop UX Writing)
- **File:** `app/order-form/page.tsx`, `components/order-form-client.tsx`, `lib/cv-intake.ts`, `lib/service-config.ts`, `app/api/orders/intake/route.ts`, `components/pricing-page-client.tsx`.
- **Arsitektur Anti-Slop (Zero Div-dalam-Div / Card-in-Card):**
  - Header editorial ringan (`#f7faf8`, tanpa eyebrow huruf besar, tanpa 5 kartu bertumpuk di hero) dengan 1 judul singkat (`Kirim Data CV Kamu`), 1 kalimat jelas, dan segmented tab `Isi dari Awal (5 Langkah)` / `Punya CV Lama / LinkedIn` + link opsional Google Form.
  - Layout 2 kolom ala checkout modern (`minmax(0, 1fr) 312px` desktop, 1 kolom di mobile):
    - **Kolom Kiri (Permukaan Datar Bersih):** Tab langkah garis bawah minimalis (`1. Target & Kontak`, `2. Pendidikan`, `3. Pengalaman`, `4. Organisasi`, `5. Keahlian`, kelima tab tampil penuh tanpa terpotong di desktop), bagian form dipisah garis tipis `1px` & spasi lega (bukan kotak dalam kotak), serta entri berulang (`Pendidikan`, `Pengalaman`, `Proyek`, `Organisasi`) cukup memakai aksen garis kiri `2px` tanpa kartu bertumpuk.
    - **Kolom Kanan (Sticky Summary Rail):** Satu permukaan ringkas berisi pemilih Paket Layanan (harga dinamis CMS `resolveCareerServicePrices`), Estimasi Total (`tabular-nums`), input Kode Voucher live (`POST /api/vouchers/validate`, `scope: "services"`), 3 baris teks polos alur setelah kirim, dan tombol `Kosongkan draf`.
- **Anti-Slop UX Writing:** Menghapus jargon internal (`Spreadsheet`, `Wizard`, `Konfigurasi CV`, `Bagian A-N`), menghilangkan pengulangan teks autosave, memakai bahasa langsung aktif yang mudah dipahami pencari kerja, dan tetap 0 em-dash/en-dash.
- **Validasi Ulang Server-Side & Deep-Link:** `app/api/orders/intake/route.ts` memvalidasi ulang `voucherCode` terhadap DB `promo_vouchers` sebelum menulis `waSummary`, `rowValues[24]` Google Spreadsheet, dan respons JSON; `/pricing` mendukung deep-link `/order-form?voucher=KODE`.

### 4.2 Konsistensi Navigasi & Hero Mobile 390px
- **Navbar Seragam (`components/public-page-shell.tsx`):** Menambahkan tautan `Form CV` (`/order-form`, `activeNav="order-form"`) di desktop navbar semua halaman dalam agar konsisten dengan Beranda.
- **Tombol Close Pop-up Promo (`components/promo-popup.tsx`, `app/globals.css`):** Dikunci sesuai desain asli owner (`size={5}`, `top: 5px; left: 5px; width: 8px; height: 8px; transparent; opacity: 0.34`), tidak boleh diubah.
- **Ruang Lega Hero Mobile 390px (`app/globals.css`):** Menambah ruang vertikal antara tautan `Lihat contoh template ATS` dan potongan rambut talent pria (`40px+` celah bersih, `0px` horizontal overflow).

### 4.3 Hardening Visual & Anti-Slop Menyeluruh di Seluruh Halaman Dalam (Non-Landing)
- **Penghapusan Eyebrow Huruf Besar & Div-dalam-Div:** Seluruh halaman dalam (`/order-form`, `/pricing`, `/services`, `/templates`, `/track`, `/billing`, `/contact`, `/about`, `/refund`, `/login`, `/register`, `/forgot-password`) dibersihkan dari label eyebrow uppercase yang berisik dan tumpukan kartu di dalam kartu.
- **`/pricing` (`components/pricing-page-client.tsx`):** Header editorial `#f7faf8` tanpa blob radial; promo voucher memakai format tiket kupon bergaris putus-putus (`.voucher-ticket`, satu level); seluruh paket Editor & Jasa CV menggunakan matriks datar bergaris pemisah tipis `1px` (`.pricing-col`, bukan 3 kotak kartu mengambang); semua pill badge bulat berulang dan ikon Sparkles dihapus, diganti 1 label teks polos `PALING BANYAK DIPILIH` dan 1 potongan kupon monospace `.voucher-stub` (`-40%`, `-43%`) di samping harga coret.
- **`/services` (`components/services-page-client.tsx`):** Scrim emerald gelap kontras tinggi, 1 Primary pil putih (`46px`) + 1 Secondary pil kaca emerald (`46px`) + sublink teks halus; 3 langkah pemesanan diratakan menjadi kolom bernomor bergaris atas (`services-steps-flat`) tanpa kotak kartu.
- **`/templates` (`components/templates-page-client.tsx`):** Header bersih tanpa eyebrow, bottom callout diratakan dengan garis pemisah atas `1px` (tanpa kotak hijau tambahan).
- **`/track` (`components/track-page-client.tsx`):** Header pencarian ringan `.track-hero-light` berlatar `#f7faf8` agar input kode dan tombol `Cek Status` super terbaca; empty state diratakan (`.track-empty-flat`) dengan 1 CTA utama + 1 tautan halus.
- **`/contact` (`components/contact-page-client.tsx`):** 3 kartu info kiri digabung menjadi 1 daftar editorial bergaris pemisah tipis (`.contact-info-list`) berdampingan dengan kolom pesan cepat (`.contact-form-col`).
- **`/about` & `/refund` (`app/about/page.tsx`, `app/refund/page.tsx`):** 3 prinsip diratakan menjadi kolom bergaris atas (`.about-pillars-flat`) + strip operasional `<dl>` (`.about-ops-strip`); copy kebijakan refund disederhanakan ke bahasa aktif langsung.
- **`/billing` & Auth (`components/billing-page-client.tsx`, `components/auth-page-client.tsx`):** 4 KPI kuota diratakan menjadi 1 strip berpemisah garis vertikal dengan `tabular-nums`; blok transfer manual & voucher menggunakan garis pemisah atas (tanpa kotak putus-putus di dalam kartu); mobile subpage header `390px` diberi padding aman agar tombol hamburger tidak terpotong di sisi kanan.

### 4.4 Spotlight Guided Tour Khusus Dashboard / Workspace Editor (`components/guided-tour.tsx`)
- **Keputusan Desain:** Landing page (`/`) dijaga 100% bersih tanpa tombol floating tour atau `scrollIntoView` (mencegah pergeseran scroll internal pada hero; `.hero-banner` & `.hero-media-frame` dikunci dengan `overflow: clip`). Guided Tour hanya aktif di dalam **Workspace / Dashboard Editor**.
- **Komponen Reusable Tanpa Dependensi Tambahan:**
  - Spotlight cutout ring emerald (`box-shadow: 0 0 0 9999px rgba(3, 22, 15, 0.68)` + border `#34d399`), auto-scroll halus, perhitungan posisi kartu pintar agar tidak pernah terpotong layar (desktop & mobile), navigasi keyboard (`Esc`, `ArrowLeft`, `ArrowRight`), dan proteksi anti-bentrok terhadap modal lain.
- **Workspace Editor Tour (`components/editor.tsx`, key `arahin_tour_editor_v1`):**
  - **Auto-start 1x** saat user pertama kali membuka Editor CV, ditambah tombol **`Panduan`** di toolbar editor untuk mengulang panduan kapan saja.
  - 4 langkah: (1) Panel Isian Kiri (`[data-tour="editor-form"]`), (2) Pratinjau Kertas A4 Real-Time (`[data-tour="editor-preview"]`), (3) Tab Skor ATS & Keyword (`[data-tour="editor-ats"]`), (4) Tombol Ekspor PDF A4 (`[data-tour="editor-export"]`).

### 4.5 Brand Metadata, WhatsApp-Safe OG Card, PWA Manifest, & Technical SEO
- **WhatsApp-Safe OpenGraph & Twitter Card (`app/opengraph-image.tsx`, `app/twitter-image.tsx`):**
  - Didesain dengan zona aman persegi terpusat (`560px` optical core di dalam kanvas `1200x630`), menampilkan ikon resmi AK (`public/branding/logo-mark-badge.png`, `240x240`, `borderRadius: 48`), judul `Arahin Karier`, dan subjudul `Editor CV ATS & Jasa CV` di atas gradien hijau brand (`#062a1b` -> `#0b4626`) beraksen garis atas `#1EB963` dan garis bawah `#F9C80E`.
  - Mencegah logo AK atau teks terpotong saat WhatsApp melakukan center-crop persegi maupun saat dibagikan lebar di X, LinkedIn, Telegram, dan Discord.
- **Ikon & Manifest PWA (`app/icon.png`, `app/apple-icon.png`, `app/manifest.ts`, `app/layout.tsx`):**
  - Menyediakan `apple-icon.png` (`256x256`), `manifest.webmanifest` (`theme_color: "#0B4626"`, `display: "standalone"`), serta `viewport.themeColor`, `icons`, `keywords`, `applicationName`, dan default `openGraph`/`twitter` di root layout.
- **Helper SEO Terpusat & Pembersihan Metadata Seluruh Route (`lib/seo.ts`, `app/**/page.tsx`):**
  - `buildPageMetadata({ title, description, path, noIndex? })` memastikan setiap route publik (`/`, `/pricing`, `/services`, `/templates`, `/order-form`, `/track`, `/about`, `/contact`, `/refund`, `/privacy`, `/terms`) memiliki `title` ringkas (<= 60 karakter), `description` jelas tanpa jargon internal (<= 155 karakter), `alternates.canonical`, tag `openGraph` (`1200x630`), dan `twitter` (`summary_large_image`).
  - Seluruh route privat & autentikasi (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/billing`, `/admin-ak`) diset `robots: { index: false, follow: false }` dan diblokir di `app/robots.ts` bersama `/api`, `/auth`, dan `/admin`.
  - `app/sitemap.ts` menyertakan `lastModified` untuk ke-11 URL kanonik publik.
  - **JSON-LD Terstruktur:** `Organization` + `WebSite` + `WebApplication` + `FAQPage` (kondisional) di `/`, `Service` + `OfferCatalog` + `BreadcrumbList` di `/services`, serta `BreadcrumbList` di `/pricing` dan `/order-form`.

### 4.6 High-Concurrency Order Pipeline Hardening (Hasil Audit Load Test `autocannon v9.0.0`)
- **Non-Blocking Save-First Order Intake (`app/api/orders/intake/route.ts`, `components/order-form-client.tsx`):**
  - Order selalu di-`upsert` ke Supabase (`cv_intake_submissions`) **terlebih dahulu** sebelum mengirim payload ke Google Apps Script.
  - Sinkronisasi ke Google Apps Script `/exec` (dan update `sheet_synced = true` saat `ok === true`) serta pencatatan `recordAuditEvent` dijalankan secara **non-blocking melalui Next.js `after()`** (terhubung ke Vercel `waitUntil` dan berjalan di latar belakang di Node standalone), sehingga lonjakan >30 order serentak (batas eksekusi paralel Google Apps Script) tidak lagi memblokir respons pembeli 9 detik atau menghilangkan data order.
  - Respons JSON mengembalikan `sheetQueued: true` agar halaman sukses `/order-form` menampilkan status jujur (`Tersimpan di sistem & antrean rekap tim`).
- **Cache 60 Detik Konfigurasi Google & Voucher (`lib/server.ts`, `app/api/orders/intake/route.ts`):**
  - `getGoogleIntegrationConfig()` kini dibungkus `unstable_cache` (TTL 60 detik, tag `GOOGLE_INTEGRATION_CACHE_TAG`, membaca via `readReplicaClient()`) dan otomatis ter-invalidate saat Admin menyimpan pengaturan.
  - Validasi voucher pada `POST /api/orders/intake` memakai `getPublicVouchers()` yang sudah ter-cache 60 detik, menghilangkan query mentah `promo_vouchers` per order.
- **Peningkatan Kapasitas Rate Limiter & Error Handling JSON (`lib/rate-limit.ts`, `lib/server.ts`):**
  - Kapasitas bucket in-memory `MAX_BUCKETS` ditingkatkan 5x (`5.000` -> `25.000` IP unik) sebagai fallback aman sebelum Upstash Redis dipasang.
  - `answer()` memetakan `SyntaxError` (payload JSON rusak/malformed) ke HTTP `400 INVALID_INPUT` alih-alih `500 SERVER_ERROR`.

### 4.7 Startup-Grade Reliability, Observability, Outbox Retry, CI/CD, & Analytics (Sprint 7)
- **CI/CD Automated Quality Gates (`.github/workflows/ci.yml`):** Menjalankan otomatis `npm run typecheck`, `npm run lint`, `npm test`, dan `npm run build` di Node 22 pada setiap push ke `main` dan setiap Pull Request.
- **Observability, Request Correlation ID, & Ops Alerting (`lib/observability.ts`, `lib/server.ts`, `proxy.ts`, `app/error.tsx`, `app/api/client-error/route.ts`):**
  - Setiap request membawa `x-request-id` lintas proxy dan API; seluruh error tercatat dalam format Structured JSON dengan penyensoran otomatis kunci rahasia/PII.
  - Error `500`, crash React client (`app/error.tsx`), dan kegagalan parsial Outbox mengirim alert non-blocking ke `ALERT_WEBHOOK_URL` (Discord/Slack/Telegram) dengan cooldown 60 detik anti-spam.
- **Idempotency Key Deduplication (`lib/idempotency.ts`, `app/api/orders/intake/route.ts`, `components/order-form-client.tsx`):**
  - Form `/order-form` mengirim header `Idempotency-Key` unik per draf; klik ganda atau retry jaringan dalam 15 menit mengembalikan respons asli (`x-idempotent-replayed: true`) tanpa menciptakan order ganda.
- **Circuit Breaker & Outbox Pattern / DLQ Retry (`lib/circuit-breaker.ts`, `lib/sheet-sync.ts`, `app/api/cron/retry-sheet-sync/route.ts`, `vercel.json`, `components/admin/orders-manager.tsx`):**
  - Panggilan Google Apps Script dilindungi `googleAppsScriptBreaker` (closed -> open -> half_open) agar layanan yang melambat tidak menahan worker.
  - Baris `sheet_synced = false` dapat disinkronkan ulang otomatis via Vercel Cron harian (`0 2 * * *`, dilindungi `CRON_SECRET`) maupun 1 klik tombol **"Sync Ulang Sheet Tertunda"** / **"Sync Sheet"** di Admin Panel (`op: "intake-resync"`).
- **Distributed Rate Limiting & Middleware SEO Hygiene (`app/api/payments/notification/route.ts`, `proxy.ts`):**
  - Webhook Midtrans kini memakai `checkRateLimitAsync` (Upstash Redis + LRU fallback).
  - `proxy.ts` mengecualikan `twitter-image`, `apple-icon.png`, `manifest.webmanifest`, dan `api/cron/` dari middleware refresh sesi.
- **Product Analytics & Real User Monitoring (`app/layout.tsx`, `next.config.ts`):**
  - Memasang `@vercel/analytics` dan `@vercel/speed-insights` untuk memantau funnel pengunjung dan Core Web Vitals (LCP, INP, CLS) pengguna asli, disertai pembaruan allowlist CSP (`va.vercel-scripts.com`, `vitals.vercel-insights.com`).

### 4.8 Cloudflare Turnstile Terpadu & Programmatic SEO (`/contoh-cv`) (Sprint 8)
- **Cloudflare Turnstile Terpadu (`lib/server.ts`, `app/order-form/page.tsx`, `components/order-form-client.tsx`, `app/api/orders/intake/route.ts`):**
  - Helper tunggal `publicTurnstileSiteKey()` membaca `NEXT_PUBLIC_TURNSTILE_SITE_KEY || TURNSTILE_SITE_KEY` secara konsisten di `/`, `/login`, `/register`, dan `/order-form` (otomatis nonaktif di `loopback()`).
  - `POST /api/orders/intake` memanggil `verifyTurnstile()` pada kiriman web publik (bukan webhook Google Form) untuk memblokir bot spam terdistribusi sebelum menyentuh database maupun Google Sheet.
- **Programmatic SEO Pusat Contoh CV ATS (`lib/cv-examples.ts`, `app/contoh-cv/page.tsx`, `app/contoh-cv/[slug]/page.tsx`, `app/sitemap.ts`):**
  - 1 halaman hub (`/contoh-cv`) + 6 halaman posisi pre-rendered (`generateStaticParams`): `fresh-graduate-admin`, `frontend-developer`, `magang-bumn`, `customer-service`, `digital-marketing`, dan `beasiswa-lpdp`.
  - Setiap halaman merender pratinjau A4 satu kolom asli menggunakan `renderPaper(..., { preview: true })`, daftar keyword ATS, 3 tips rekruter, FAQ terstruktur (`FAQPage` + `BreadcrumbList` JSON-LD), tautan internal antar posisi, serta CTA langsung ke Editor Gratis dan Form Jasa CV.
  - Seluruh 7 URL baru terdaftar di `app/sitemap.ts` (total **18 URL kanonik publik**) dan terhubung dari footer/mobile drawer (`components/public-page-shell.tsx`).
- **Pemberitahuan Toast Mengambang Seluruh Panel Admin (`components/admin/admin-toast.tsx`, `app/admin-ak/admin.css`):**
  - Komponen `AdminToast` menetap di pojok kanan bawah (`position: fixed; z-index: 95`) sehingga tetap terlihat di posisi scroll mana pun saat tombol Simpan, Hapus, Sync, atau Uji Koneksi ditekan di `OrdersManager`, `CmsManager`, `TeamManager`, dan `OrderRecapLinksCard`.
  - Mendukung 3 kondisi jelas: `loading` (*Menyimpan perubahan...* dengan spinner), `success` (aksen hijau + auto-tutup 4,5 detik), dan `error` (aksen merah + tahan 7 detik atau tutup manual), plus label tombol `Menyimpan...` pada baris progres `/track`.

### 4.9 Live Order Backend Engine Hardening & Migrasi SQL #11 (Sprint 9)
- **Migrasi SQL #11 (`supabase/migrations/202612140001_order_engine_hardening.sql`):**
  - **Partial Indexes:** `cv_intake_pending_sheet_idx` (`WHERE sheet_synced = false`) dan `orders_unpaid_expiry_idx` (`WHERE paid_at IS NULL AND checkout_expires_at IS NOT NULL`) menjaga query cron & sweeper tetap sub-milidetik pada jutaan baris.
  - **Atomic Voucher CAS (`claim_promo_voucher`) & Compensating Saga (`release_promo_voucher`):** Mengeliminasi *TOCTOU race condition* saat banyak pembeli berebut kuota voucher terakhir; otomatis mengembalikan kuota bila `INSERT` order gagal atau checkout kedaluwarsa.
  - **TTL Expired Order Sweeper (`sweep_expired_orders`):** Dipicu otomatis oleh `/api/cron/retry-sheet-sync` untuk menandai order Midtrans >24 jam yang belum dibayar (`FOR UPDATE SKIP LOCKED`) sekaligus melepas kuota voucher-nya.
- **Proteksi Concurrency & Resiliensi (`lib/order-fsm.ts`, `lib/retry.ts`, `app/api/workspace/route.ts`, `app/api/orders/intake/route.ts`, `app/api/admin/orders/route.ts`):**
  - **Per-User Rate Limiting:** `POST /api/workspace` membatasi `op: "order"` (10x/5 menit per `user.id`) dan `op: "ai"` (30x/menit per `user.id`) lewat `checkRateLimitAsync`.
  - **Bulkhead Load Shedder (`liveOrderLoadShedder`):** Menolak kelebihan beban di atas `ORDER_MAX_INFLIGHT` (default `150`) dengan `503 ORDER_BUSY` + `Retry-After: 3` sebelum DB pool kehabisan koneksi.
  - **Finite State Machine (`canTransitionTrackingStage`):** Mengizinkan maju bertahap & mundur maksimal 1 tahap (bila admin salah klik) dengan catatan `fromStage -> stage` di `audit_events`, sambil memblokir reset mundur >1 tahap (`409 INVALID_STAGE_TRANSITION`).
  - **Exponential Backoff + Full Jitter (`withExponentialBackoff`):** Retry cerdas untuk gangguan jaringan/HTTP 5xx sesaat pada sinkronisasi Google Sheet.
  - **Real-Time Live Order Alert (`notifyNewOrderEvent`):** Kanal terpisah `ORDER_ALERT_WEBHOOK_URL` (+ opsional `ORDER_ALERT_TELEGRAM_CHAT_ID`) mengirim ping order baru non-blocking di `after()` tanpa mencampuri alert error `500`.

### 4.10 Startup SRE, Feature Flags + Canary, SLO/Error Budget, DR Backup, & Zero-Trust Audit (Sprint 10)
- **Feature Flags & Canary Deployment (`supabase/migrations/202612140002_feature_flags_and_slo.sql`, `lib/feature-flags.ts`, `app/api/admin/flags/route.ts`, `components/admin/admin-dashboard.tsx`):**
  - Tabel `public.feature_flags` (Zero-Trust RLS khusus `service_role`) menyimpan 5 saklar operasional (`order_form_open`, `ai_polish_enabled`, `pdf_export_enabled`, `promo_popup_enabled`, `canary_new_checkout`) dengan `rollout_percent` `0-100%` (Canary deterministik via `SHA-256(key:seed) % 100`).
  - Owner dapat mematikan/menyalakan fitur atau mengatur persentase Canary langsung dari `/admin-ak` dengan toast instan tanpa redeploy; `order_form_open` berfungsi sebagai *Emergency Kill Switch* (`503 ORDER_PAUSED`) di `/api/orders/intake`, dan `ai_polish_enabled`/`pdf_export_enabled` di `/api/workspace`.
- **SLO / SLA 99,9% & Error Budget Telemetry (`lib/slo.ts`, `app/api/health/route.ts`, `app/api/admin/overview/route.ts`):**
  - Melacak ketersediaan real-time (target 99,9%, budget 43,2 menit/bulan), sisa Error Budget %, latensi `p50/p95`, status Circuit Breaker, `poolerMode: "supavisor-https"`, dan `coldStartStatus` (`warm`/`cold`) di `/api/health` dan kartu **Kesehatan Sistem, SLO & Error Budget** di `/admin-ak`.
- **Cold Start Mitigation & Pooler (`vercel.json`):** Memasang `"regions": ["sin1"]` (Singapore) dan `maxDuration` terkontrol untuk `/api/orders/intake` (15s) serta `/api/cron/retry-sheet-sync` (30s).
- **Disaster Recovery (RPO/RTO), Backup Otomatis, & Email DNS Playbook (`scripts/backup-export.ts`, `docs/DISASTER-RECOVERY-AND-SRE.md`):**
  - Perintah `npm run backup` mengekspor snapshot JSON seluruh tabel bisnis + checksum SHA-256 ke `private/backups/` (gitignored).
  - Runbook lengkap RPO/RTO, Blue-Green/Canary/Instant Rollback, serta catatan DNS **SPF, DKIM, dan DMARC** untuk `zakariamp.id`.
- **Zero-Trust / Least Privilege Guard (`tests/sre-and-flags.test.ts`):** Menguji langsung di PGlite bahwa **100% dari 22 tabel `public`** mengaktifkan RLS (`0` tabel terbuka) dan role `anon` ditolak membaca `feature_flags`.
- **Dashboard Admin Ringkas 1-Layar (`components/admin/admin-dashboard.tsx`, `app/admin-ak/admin.css`):** Merampingkan `/admin-ak` dari 6 blok besar bertumpuk menjadi 1 strip 4 metrik utama (`Pesanan Aktif`, `Omzet Masuk`, `Ekspor PDF`, `Status Server`) + 3 tab terfokus (`Aktivitas`, `Kontrol Fitur`, `Sistem & Link Sheet`) serta skala tipografi/padding admin yang jauh lebih padat dan nyaman dibaca.
- **Perampingan Workspace Member, Pemesanan, Billing, & Rangkai CV (`app/workspace.css`, `components/editor.tsx`, `components/operations.tsx`, `components/billing-page-client.tsx`, `app/globals.css`):**
  - Seluruh aturan kepadatan workspace dikunci ketat dalam scope `.workspace-shell` / `.workspace-main` sehingga Landing Page (`components/landing.tsx`) dan Pop-up Promo (`components/promo-popup.tsx`) 100% tidak tersentuh.
  - **Workspace Member (Dokumen, Bank Profil, Pelacak Lamaran):** Sidebar diperamping menjadi `196px`, padding konten turun dari `48px` menjadi `0.95rem 1.25rem`, strip ledger & statistik lamaran dibuat tipis dan padat, serta Bank Profil kini memiliki tombol Simpan langsung di header.
  - **Pemesanan Member & `/billing`:** Tab kategori Jasa CV vs Langganan menggunakan segmented pill ringkas, stepper 4-tahap + kartu paket + kartu riwayat order dipadatkan, dan halaman `/billing` memakai strip kuota 4-kolom compact serta panel checkout/riwayat yang muat nyaman dalam 1 layar laptop.
  - **Editor Rangkai CV:** Header sticky 1 baris menggabungkan judul, pill status simpan (`Tersimpan`/`Menyimpan...`), Skor ATS, dan tombol `Panduan`/`Simpan`/`Ekspor PDF`; kontrol `Template`, `Font`, `Ukuran`, dan `Bahasa` digabung dalam 1 baris 4-kolom rapi sehingga formulir Biodata & Pengalaman langsung terlihat di atas lipatan berdampingan dengan Pratinjau A4 dan Skor ATS yang lebih proporsional.
- **Friendly Form UX, Contoh Pengisian Interaktif, & Poin Pengalaman 2+1 Opsional (`lib/cv-intake.ts`, `components/order-form-client.tsx`, `components/editor.tsx`, `app/globals.css`, `app/workspace.css`):**
  - **Progress Strip & Contoh Pengisian per Langkah (`/order-form`):** Menambahkan progress bar 3px + estimasi waktu isi + indikator autosave di bawah tab langkah, tombol lipat **"Bingung? Lihat contoh pengisian"** di setiap langkah (Langkah 1-5), serta placeholder nyata di seluruh kolom input.
  - **Penjelasan Pengalaman Poin-Poin (Maks. 2 Utama + 1 Opsional):** Baik di `/order-form` (`point1`, `point2`, `pointOptional` yang tersinkron rapi ke WhatsApp & 27 kolom Google Sheet) maupun di **Editor Rangkai CV** (`ExperienceBulletEditor` yang tersinkron ke Pratinjau A4 & Skor ATS secara real-time), pengalaman kerja kini dibagi menjadi **Poin 1 (Tugas Utama)**, **Poin 2 (Hasil/Dampak)**, dan tombol **`+ Tambah 1 poin opsional (maks. 1)`**, dilengkapi 3 contoh siap salin (*Admin/Operasional*, *Marketing/Konten*, *IT/Desain*) agar pengguna pemula tidak bingung merangkai kalimat.
  - **Mobile & Responsive Form Ergonomics (`components/order-form-client.tsx`, `app/globals.css`, `app/workspace.css`):**
    - Di layar mobile (`<= 960px`), ringkasan paket & estimasi total `/order-form` ditampilkan dalam strip 1-baris ringkas di atas form (`.intake-mobile-pkg-bar`) sementara panel voucher/alur dipindah ke bawah form (`order: 2`) sehingga pengguna HP langsung masuk ke isian Langkah 1 tanpa scroll panjang.
    - Seluruh input/select/textarea pada mobile memakai `font-size: 16px` dan `min-height: 44px` (`42px` di workspace) untuk mencegah auto-zoom iOS Safari, dilengkapi `inputMode`/`autoComplete` (`tel`, `email`, `url`, `name`), auto-scroll ke pesan validasi, blok entri berulang berbingkai lega (`.intake-repeat-item`), badge poin inline agar textarea penuh 100% lebar HP, dan bar navigasi `Kembali`/`Lanjut` sticky sejajar di bawah layar (`safe-area-inset-bottom`).
  - **Skala Zoom-Out, Stroke Tegas Paket Layanan, & Redesign Footer Halaman Dalam (`components/public-page-shell.tsx`, `app/globals.css`):**
    - Mempertegas border kartu **Paket Layanan** (`.intake-summary-rail` & `.intake-mobile-pkg-bar` memakai `border: 1.5px solid #5ea380`), border input/select (`1.5px solid #9db4a8`), serta tombol `Pakai` voucher; mengubah tautan `Isi via Google Form` menjadi tombol outline bersih tanpa panah, menghapus garis ganda di bawah tab langkah (hanya 1 progress bar bersih + badge angka bulat aktif), serta memperjelas seluruh label harga paket layanan sebagai **Mulai dari** (bukan harga tetap) + catatan konfirmasi WhatsApp.
    - Merombak `.subpage-footer` di `components/public-page-shell.tsx` dari 12 tautan acak 1 baris menjadi footer 4-kolom terstruktur (`Brand`, `Produk`, `Layanan`, `Informasi` + baris hak cipta bawah) yang simetris di desktop dan 2-kolom rapi di mobile.
  - **Cloudflare Turnstile Gate Awal + Perlindungan 100% Form Submit (`components/turnstile-widget.tsx`, `components/turnstile-entry-gate.tsx`, `app/api/turnstile/verify/route.ts`, `app/layout.tsx`, `app/api/auth/route.ts`):**
    - **Gate Awal Pengunjung (`TurnstileEntryGate`):** Saat `NEXT_PUBLIC_TURNSTILE_SITE_KEY` aktif di production dan pengunjung belum memiliki cookie `HttpOnly` `arahin_human_ok=1` (berlaku 6 jam), tampil modal verifikasi singkat Cloudflare Turnstile sebelum berinteraksi (HTML SSR tetap utuh untuk SEO crawler, otomatis nonaktif di localhost).
    - **Setiap Form Submit Dilindungi Turnstile:** Komponen reusable `TurnstileWidget` kini aktif di seluruh form submit publik & autentikasi: `/order-form`, `/login`, `/register`, `/forgot-password`, `AuthModal` Beranda (`login`, `signup`, `forgot`), `/admin-ak/login`, `/contact`, dan `/track`, dengan verifikasi server-side `verifyTurnstile()` di `POST /api/orders/intake`, `POST /api/auth`, dan `POST /api/turnstile/verify`.
  - **Validasi Kondisional Anti-Asal Client + Server (`lib/cv-intake.ts`, `components/order-form-client.tsx`):**
    - Menolak ketikan acak/gibberish (`asdf`, `test`, `aaaaa`), angka di nama lengkap, nomor WA tidak valid (`08000000000`, `< 10` digit), URL LinkedIn/portofolio salah format, IPK di luar skala 0-100, mode CV Lama tanpa link/lampiran, serta pengalaman berjabatan yang Poin 1-nya kosong (<12 karakter), dengan sorotan merah dan pesan bantuan langsung di bawah tiap kolom.
  - **Hardening Cookie JWT `HttpOnly + Secure` & Onboarding Bikin CV Sendiri (`lib/server.ts`, `utils/supabase/server.ts`, `utils/supabase/middleware.ts`, `components/app.tsx`, `components/editor.tsx`, `components/services-page-client.tsx`):**
    - Seluruh cookie JWT Supabase Auth kini dipaksa `httpOnly: true`, `sameSite: "lax"`, dan `secure: true` (di HTTPS production) agar token tidak dapat diakses `document.cookie` oleh JavaScript/XSS.
    - **Dashboard User Bikin CV Sendiri:** Empty state `Dokumen saya` menampilkan panduan **3 Langkah Bikin CV Sendiri** + pilihan langsung `Buat CV Gratis Sekarang` vs `Atau Minta Dibuatkan Tim (Mulai Rp10rb)`; Editor Rangkai CV kini memiliki tombol `← Dokumen`, **Checklist Kelengkapan CV (5 bagian inti)** dengan 1-klik lompat ke bagian, auto-buka bagian Ringkasan & Pengalaman pada draf baru, tombol 1-klik **"Isi contoh CV dulu"** saat draf masih kosong, micro-hint di setiap bagian, dan tombol spesifik (`+ Tambah Pengalaman`, `+ Tambah Pendidikan`, dll.).
    - **Kejelasan Layanan vs DIY:** `/order-form` dan `/services` memperjelas perbedaan **Jasa CV dibuatkan tim (Mulai Rp10.000)** vs **Editor CV gratis (2 ekspor A4)** sehingga pengguna tidak pernah bingung memilih alur.
- **Blueprint Porting Pembayaran, Owner, JWT, Turnstile, & Load Balancer (`docs/RINGKASAN-PAYMENT-OWNER-INFRA-AKV.md`):** Dokumentasi ringkas siap pakai untuk mem-porting seluruh sistem pembayaran, portal Owner/RBAC/MFA, JWT `HttpOnly`, Cloudflare Turnstile, dan infrastruktur Load Balancer/Redis/SRE ke `akv.zakariamp.id`.
- **Rombak Total Editor CV & Surat Lamaran Arahin Signature (`public/fonts/inter-latin-*-normal.woff`, `lib/model.ts`, `lib/fonts.ts`, `lib/paper.ts`, `lib/pdf.ts`, `lib/local-demo-store.ts`, `lib/ats-score.ts`, `components/editor.tsx`, `components/owner-cv.tsx`, `app/workspace.css`, `app/globals.css`):**
  - **Font Default Inter (400/500/600/700) Ter-Bundle Penuh:** Meng-embed langsung 4 bobot font **Inter** ke `public/fonts/` dan menjadikannya font utama default (`Inter`) di Pratinjau A4 maupun ekspor PDF Playwright tanpa peringatan fallback sistem, sambil tetap mempertahankan 8 pilihan font ATS lain (`Arial`, `Calibri`, `Helvetica`, `Aptos`, `Times New Roman`, `Cambria`, `Georgia`, `Garamond`).
  - **Layout Arahin Signature ATS + 3 Kerapatan Halaman:** Merombak `lib/paper.ts` agar persis mengikuti standar CV buatan tim Arahin Karier: header dengan **foto formal 3:4 opsional** (auto-crop & kompres <=150KB + toggle tampil/sembunyi), nama & headline **ALL-CAPS**, garis pemisah tipis, baris kontak dipisah `|` (1-2 baris otomatis, mendukung URL dan teks badge seperti `SIM B1 Aktif`), header entri 2-kolom (`Jabatan | Instansi` kiri + `Periode · Link` kanan), bullet list asli (`<ul><li>`) dengan sorotan **`**teks tebal**`** untuk angka/metrik (+ tombol 1-klik **Tebalkan angka**), grid 2-kolom `Kemampuan`, baris 1-baris ringkas (`Program Duta`, `Prestasi`, `Sertifikasi`), seksi `Publikasi`, kontrol **Kerapatan Halaman (`Renggang / Normal / Padat`)**, dan footer cetak `@page` (`NAMA LENGKAP | 1 / 2`).
  - **Mode Ramah Pemula (5 Seksi Inti + Chip Seksi Opsional):** Menampilkan langsung 5 seksi inti (`Tautan & Info`, `Tentang Saya`, `Pengalaman Kerja`, `Pendidikan`, `Kemampuan`) dengan label input spesifik per seksi, sementara seksi lanjutan (`Proyek Unggulan`, `Pengalaman Organisasi`, `Program Duta`, `Prestasi`, `Publikasi`, `Sertifikasi`, `Bahasa`) muncul lewat tombol `+ Tambah seksi opsional` (otomatis terbuka bila sudah terisi).
  - **Kop & Format Surat Lamaran Eksekutif:** Menyelaraskan pratinjau dan form Surat Lamaran (`kind: "letter"`) dengan `template-lamaran.css` (Kop nama + headline + kontak `|`, blok `Perihal`/`Lampiran` & `Kota, Tanggal`, `Yth.`, tabel `Biodata`, paragraf inti, bullet `Poin Keunggulan`, daftar `Berkas Lampiran`, blok tanda tangan kanan, serta tombol 1-klik **Isi contoh surat lamaran**).
  - **Perbaikan Bug UI & Navigasi Admin:** Memperbaiki kontras tab `Pratinjau A4` / `Skor ATS` di panel kanan editor (menambahkan pengecualian `.preview-tab` di `app/globals.css`) serta memperbaiki tautan sidebar `Operasional` di `/admin-ak/cv` (`components/owner-cv.tsx`) yang sebelumnya mengarah ke `/` (Beranda) menjadi dua tautan eksplisit: **Panel Admin & Pesanan** (`/admin-ak`) dan **Ruang Kerja Dokumen** (`/?view=documents`).
- **Penyederhanaan UX Dashboard, 3-Tab Editor, & Custom Dropdown (`components/editor.tsx`, `components/owner-cv.tsx`, `components/app.tsx`, `app/workspace.css`, `app/admin-ak/admin.css`, `app/globals.css`):**
  - **Hapus Dinding 5 Dropdown & Deretan Tombol Berantakan di Editor:** Panel kiri Editor kini terbagi menjadi 3 tab tenang (`1. Isi CV` | `2. Desain & Gaya` | `3. Aksi & AI`). Di tab `2. Desain & Gaya`, pilihan `Template` tampil sebagai 3 kartu pilihan visual dengan penjelasan singkat, sementara `Kerapatan Halaman`, `Ukuran Teks`, dan `Bahasa` berubah menjadi tombol segmented pill yang langsung terlihat tanpa terpotong.
  - **Custom Dropdown & Accordion Kartu Modern:** Seluruh `<select>` di Workspace dan Panel Admin memakai custom SVG chevron (`min-height: 38px`, focus ring halus), tiap seksi `<details class="section-edit">` menjadi kartu putih bersih dengan ikon panah rotasi, dan panel `Foto formal` terlipat rapi menjadi tombol opsional hingga pengguna memilih mengunggah foto.
  - **Konsistensi Sidebar & Daftar Dokumen:** Menambahkan ikon Lucide pada seluruh menu sidebar `/admin-ak/cv` (`components/owner-cv.tsx`), menaikkan keterbacaan sidebar workspace (permukaan putih `#ffffff` dengan highlight emerald lembut), dan menambahkan tombol **Buka** eksplisit pada tiap kartu draf di `Dokumen saya` (`components/app.tsx`).
- **Skala Zoom-Out Subpages, Anti-AI Slop `/about` & Modal WA, Kartu `Paling Banyak Dipesan` Eye-Catching, & Pengelompokan Sidebar Dashboard (`app/about/page.tsx`, `components/whatsapp-order-modal.tsx`, `components/pricing-page-client.tsx`, `components/app.tsx`, `lib/service-config.ts`, `app/globals.css`, `app/workspace.css`, `app/admin-ak/admin.css`):**
  - **Skala Zoom-Out Terukur (`.public-subpage`) & Audit Anti-Kepotong Dropdown:** Merampingkan tipografi, tinggi tombol (`34px`), header 1-baris di `/pricing` & `/templates` (`.subpage-hero-row`, default font `Inter`, label font tanpa wrap), banner `/services` lebih ringkas (`max-height: 225px`), memindahkan pita **Voucher Promo Aktif** di `/pricing` ke bagian bawah setelah daftar paket, menyederhanakan Kebijakan Privasi (`/privacy`) menjadi 4 poin ringkas tanpa membocorkan nama vendor infrastruktur internal, serta mengaudit seluruh `<select>` (`text-overflow: ellipsis`, padding kanan `2.1rem`, opsi ringkas di `/order-form`, lebar rail `318px`) agar nol teks terpotong di balik panah dropdown (Landing Page `components/landing.tsx` & Pop-up Promo tetap 100% tidak tersentuh).
  - **Kartu Harga 4-Kolom & Badge `PALING BANYAK DIPESAN` High-Contrast:** Mengubah grid paket layanan di desktop menjadi 4-kolom sejajar agar seluruh 4 paket (`CV PDF`, `CV + Surat Lamaran`, `Review CV`, `LinkedIn`) terlihat sekaligus dalam 1 layar, menyeragamkan label **Mulai Rp...** pada semua paket, serta menonjolkan kartu unggulan dengan border `#0b4626` `2px` + badge pil **Career Gold `#f9c80e`** yang langsung menarik perhatian untuk menekan bounce rate.
  - **Modal Order WhatsApp 1-Layar & Anti-AI `/about`:** Menghapus kotak hijau presenter bertumpuk dan double-border di `WhatsAppOrderModal` (kini 4 paket + bahasa inline + draf WA lipat muat nyaman 1 layar), serta mengganti 3 ikon generik di `/about` dengan penomoran editorial bersih (`01`, `02`, `03`).
  - **Sidebar Dashboard Dikelompokkan Jelas, Navigasi Internal Penuh, & Truncate Email 1 Baris:** Memisahkan menu sidebar workspace ke 3 kelompok tegas (**CV & Lamaran**, **Layanan**, dan **Admin**) tanpa tautan keluar ke `/billing` atau `/order-form` (semua tetap di dalam tab dashboard SPA agar user tidak bingung), menormalkan `?view=documents` ke `?view=docs` di `components/app.tsx` (dan memperbarui link `Buka Workspace` di `/pricing` & `/admin-ak/cv` ke `/?view=docs` agar tidak mental ke Home), serta memotong email/nama panjang di sidebar menjadi 1 baris rapi (`text-overflow: ellipsis` + tooltip `title`) tanpa terpecah 2-3 baris.
- **Route Skeleton State & Dynamic Lazy Loading (`components/skeleton.tsx`, `app/loading.tsx`, `app/admin-ak/loading.tsx`, `components/app.tsx`, `components/editor.tsx`, `components/owner-cv.tsx`, `app/globals.css`):**
  - Menambahkan `app/loading.tsx` (`SubpageSkeleton`) untuk seluruh transisi halaman publik dan `app/admin-ak/loading.tsx` (`AdminPanelSkeleton`) untuk seluruh transisi panel admin agar perpindahan rute langsung menampilkan kerangka instan tanpa blank flash.
  - Memasang `loading` skeleton (`EditorSkeleton`, `TabSectionSkeleton`, `WorkspaceSkeleton`) pada seluruh chunk `next/dynamic` (`Editor`, `Bank`, `Tracker`, `Orders`, `ImpactManager`, `Settings`, `AtsScorePanel`, `GuidedTour`) di Workspace Member, Editor CV, dan `/admin-ak/cv` untuk mencegah render boros dan layout shift saat berpindah tab.
- **Migrasi Domain SEO `karier.arahin.biz.id` (Induk Brand `arahin.biz.id`), Sitemap Bercabang 4 Cabang, `/llms.txt` GEO, & Ekspansi 12 Halaman SEO `/contoh-cv` (`lib/site.ts`, `lib/server.ts`, `next.config.ts`, `lib/sitemaps.ts`, `app/sitemap.xml/route.ts`, `app/sitemaps/*/route.ts`, `app/llms.txt/route.ts`, `app/robots.ts`, `proxy.ts`, `lib/cv-examples.ts`, `lib/seo.ts`, `app/page.tsx`):**
  - **Domain Canonical SEO & 301 Redirect Aman:** Menetapkan `https://karier.arahin.biz.id` sebagai `siteUrl` canonical utama (terhubung ke induk brand `https://arahin.biz.id` lewat JSON-LD `parentOrganization` & `sameAs`), memasang 301 Permanent Redirect dari domain lama `arahin-karier.zakariamp.id` -> `karier.arahin.biz.id` di `next.config.ts` (dengan pengecualian `/api/*` agar webhook Apps Script & Midtrans tetap aktif selama transisi), serta mengizinkan multi-origin aman di `checkOrigin()`.
  - **Sitemap Bercabang (`https://karier.arahin.biz.id/sitemap.xml` -> 4 Child Sitemaps) + `/sitemap.xsl` + `/llms.txt`:** XML `<sitemapindex>` resmi tanpa header `X-Robots-Tag: noindex` dan tanpa tag `<image:title>` yang sudah deprecated Google (memakai `<image:loc>`, timestamp W3C ISO 8601 UTC, serta XSL stylesheet `public/sitemap.xsl` agar tampil rapi & bisa diklik di browser) yang memecah peta situs ke 4 cabang: `/sitemaps/pages.xml`, `/sitemaps/templates.xml`, `/sitemaps/contoh-cv.xml`, dan `/sitemaps/legal.xml`, ditambah direktori AI Search `/llms.txt`, seluruhnya dikecualikan dari middleware `proxy.ts` dan didaftarkan lewat 1 induk di `/robots.txt` dengan cache CDN `s-maxage=3600`.
  - **Ekspansi Programmatic SEO (6 -> 12 Profesi Indonesia):** Menambahkan 6 panduan CV ATS bervolume pencarian tinggi (`driver-operasional-logistik`, `accounting-finance-staff`, `data-analyst-python-sql`, `kasir-pramuniaga-ritel`, `operator-produksi-pabrik`, `ui-ux-product-designer`) lengkap dengan pratinjau A4 Inter dan FAQ.
  - **Metadata & JSON-LD Terstruktur:** Menambahkan `hreflang` (`id-ID`, `x-default`), `keywords`, serta JSON-LD `BreadcrumbList`, `SoftwareApplication`, `Service` + `OfferCatalog`, `ItemList`, `FAQPage`, `AboutPage`, dan `ContactPage` di halaman publik utama.
- **Perombakan Mobile Responsive Form UI/UX (`components/order-form-client.tsx`, `app/globals.css`):**
  - **Perbaikan Bug Grid Blowout & Cascade CSS:** Mengunci `min-width: 0; max-width: 100%;` pada `.intake-main-col`, `.intake-progress-shell`, dan `.intake-step-bar` (mencegah pelebaran kolom grid ke `623px` di HP `390px`/`360px`), memperbaiki selector `.public-subpage .intake-grid` yang keliru menjadi `.public-subpage .intake-layout` (mengembalikan grid 2-kolom seimbang di desktop dan 1-kolom penuh di `<= 720px`), menambahkan `overflow-x: clip` pada `.public-subpage`, serta memasang aturan mobile di bagian akhir cascade agar tombol CTA (`min-height: 46px`) dan seluruh input/select/textarea di `/order-form`, `/contact`, maupun `/login` (`font-size: 16px` anti auto-zoom iOS + custom SVG chevron) tidak pernah tertimpa.
  - **Mobile Package + Voucher Bar & Auto-Center Step Pills:** Menggabungkan pemilih paket ringkas (tanpa duplikasi harga terpotong), harga `Mulai dari`, dan toggle input voucher lipat langsung di `.intake-mobile-pkg-bar` (menyembunyikan blok paket/voucher duplikat di rail bawah pada `<= 960px`), melabeli tab mode secara ringkas (`Isi Form (5 Langkah)` / `Pakai CV Lama`), mengubah tab langkah menjadi pil horizontal yang otomatis terpusat saat berpindah langkah, serta menjadikan checkbox lampiran dan tombol tambah opsional sebagai kartu sentuh penuh (`>= 44-46px`).
  - **Sticky Footer Bar Full-Bleed, Turnstile Terpisah, Header 360px, & Modal WA Mobile:** Memindahkan `TurnstileWidget` keluar dari sticky footer bar ke blok `.intake-security-box` di atasnya agar sticky bar bawah mobile tetap ramping (`70px`, full-bleed tanpa celah kanan) lengkap dengan label dinamis `Lanjut: <Nama Langkah>`; merapikan header mobile `<= 400px` agar tombol menu tidak keluar batas layar `360px`; serta memperbaiki layout kartu `.pkg-choice-card` pada `WhatsAppOrderModal` menjadi grid rata kiri dalam tampilan bottom-sheet mobile.

---

## 5. Status Integrasi Eksternal & Verifikasi 2-Arah

1. **Google Apps Script <-> Production Web (`https://arahin-karier.zakariamp.id/api/orders/intake`):** **100% TERVERIFIKASI LIVE (2-Arah)**
   - **Arah A (Web -> Apps Script `/exec` -> Google Spreadsheet):** `200 OK`, secret cocok, sheet terbuka tanpa error (`ERR=none`).
   - **Arah B (Google Form `onFormSubmit` -> Production Web -> Supabase -> `/track`):** `200 OK`, `dbSaved=true`, `sheetSynced=true`, masking privasi di `/api/track` aktif, dan seluruh data uji coba sudah dibersihkan (`404`).
   - *(Catatan penting Google Apps Script: pastikan setelah mengedit `Kode.gs`, tekan **Simpan** dan jika mengubah `doPost`, lakukan **Deploy -> Kelola deployment -> Edit -> Versi baru -> Deploy** agar perubahan selalu aktif. Untuk `onFormSubmit`, cukup **Simpan** karena trigger membaca versi `HEAD`.)*
2. **Kebersihan Data Produksi:** Seluruh record tes (`AK-2026-1539`, `AK-TEST-GFORM`) sudah dihapus bersih dari Supabase Cloud (`0` data tes tersisa).

---

## 6. Gerbang Verifikasi Wajib (Quality Gates)

Setiap rilis ke `main` wajib memenuhi 5 gerbang berikut:
1. `npm run typecheck` -> 0 error
2. `npm run lint` -> 0 error, 0 warning
3. `npm test` -> 36/36 PASS (termasuk guard 0 em-dash/en-dash, proteksi PII, PGlite 12 migrasi SQL + Zero-Trust 100% RLS 22 tabel + Feature Flags/Canary + SLO/Error Budget + atomic voucher CAS/Saga/TTL sweeper + FSM + load shedder + backoff jitter + Turnstile gate awal & 100% form submit + 6 contoh CV SEO A4 + poin pengalaman 2+1 opsional & validasi anti-asal)
4. `npm run build` -> seluruh route statis, dinamis, & SEO (`/opengraph-image`, `/twitter-image`, `/manifest.webmanifest`, `/robots.txt`, `/sitemap.xml`) kompilasi sukses
5. Live Visual QA/QC & Audit Keamanan di `https://arahin-karier.zakariamp.id/` -> 0 console error, 0 overflow mobile `390px`, dan verifikasi visual langsung di browser
