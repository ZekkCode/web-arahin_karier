<div align="center">
  <a href="https://karier.arahin.biz.id" target="_blank" rel="noopener noreferrer">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./public/branding/logo-main-dark.webp" />
      <source media="(prefers-color-scheme: light)" srcset="./public/branding/logo-main.webp" />
      <img src="./public/branding/logo-main.webp" alt="Arahin Karier" height="64" />
    </picture>
  </a>

  <h3>Platform Editor CV ATS, Surat Lamaran & Layanan Karier Terintegrasi</h3>

  <p>
    Susun CV ATS A4 dan surat lamaran sendiri dengan 2 ekspor PDF gratis tanpa watermark,
    atau pesan Jasa CV, Review CV, dan Rebranding LinkedIn lengkap dengan Form Data CV A-N,
    sinkronisasi 2-arah Google Spreadsheet, dan pelacakan order real-time.
  </p>

  <p>
    <a href="https://karier.arahin.biz.id"><img src="https://img.shields.io/badge/Live-karier.arahin.biz.id-057A55?style=flat-square" alt="Live Production" /></a>
    <img src="https://img.shields.io/badge/Next.js-16.4-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ECF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/Security%20Audit-41%2F41%20PASS-046C4E?style=flat-square" alt="Security Audit 41/41" />
    <img src="https://img.shields.io/badge/License-All_Rights_Reserved-1F2937?style=flat-square" alt="License" />
  </p>

  <p>
    <a href="https://karier.arahin.biz.id"><strong>Buka Web Live</strong></a>
    &nbsp;&middot;&nbsp;
    <a href="https://karier.arahin.biz.id/pricing">Harga & Voucher</a>
    &nbsp;&middot;&nbsp;
    <a href="https://karier.arahin.biz.id/order-form">Form Data CV (A-N)</a>
    &nbsp;&middot;&nbsp;
    <a href="https://karier.arahin.biz.id/track">Lacak Order</a>
    &nbsp;&middot;&nbsp;
    <a href="./docs/ARSITEKTUR.md">Dokumentasi</a>
  </p>
</div>

<br />

## English Summary

Arahin Karier is a production career platform for job seekers, live at [karier.arahin.biz.id](https://karier.arahin.biz.id). It provides an ATS-friendly CV editor, a cover-letter builder, paid CV services with order tracking, and an admin CMS. The platform is built with Next.js, TypeScript, and Supabase (PostgreSQL), and was founded by [Zakaria Mujur Prasetyo](https://www.zakariamp.my.id).

## Tampilan Website

<div align="center">
  <img src="./docs/screenshots/home-desktop.png" alt="Tampilan Beranda Arahin Karier Desktop" width="100%" />
  <br />
  <sub><strong>Beranda Publik (Desktop)</strong> &middot; Canvas editorial hijau zamrud, perbandingan 3 template A4 ATS berdampingan, dan dual-CTA Editor Mandiri + Jasa CV.</sub>
</div>

<br />

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/pricing-desktop.png" alt="Halaman Harga & Voucher Promo Arahin Karier" width="100%" />
      <p align="center"><sub><strong>Harga, Paket & Voucher Promo Live</strong><br />Sinkron langsung ke database Supabase dengan validasi diskon server-side.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/order-form-desktop.png" alt="Form Data Pembuatan CV A-N Hybrid" width="100%" />
      <p align="center"><sub><strong>Form Data CV Hybrid (Bagian A-N)</strong><br />Mode Isi Cepat & Wizard 5 Langkah, auto-save draf, dan sinkron 2-arah Google Spreadsheet.</sub></p>
    </td>
  </tr>
</table>

<details>
  <summary><strong>Lihat Tampilan Mobile (390px Responsive)</strong></summary>
  <br />
  <div align="center">
    <img src="./docs/screenshots/home-mobile.png" alt="Tampilan Mobile Arahin Karier 390px" width="320" />
    <p><sub><strong>Mobile Responsive (390px)</strong> &middot; Pruning elemen dekoratif berat, tap target ramah jari, dan nol horizontal overflow.</sub></p>
  </div>
</details>

---

## Fitur Utama

| Modul | Ringkasan Kemampuan |
| :--- | :--- |
| **Editor CV ATS & Surat Lamaran** | 3 template A4 satu kolom (`Classic ATS`, `Starter ATS`, `Modern ATS`), 8 pilihan font ATS beserta fallback berlisensi SIL OFL 1.1, pratinjau A4 real-time, **ATS Score Checker (0-100 + Job Keyword Matcher)**, Bank Profil, Pelacak Lamaran, dan 2 ekspor PDF gratis tanpa watermark. |
| **Billing, Harga & Voucher Promo** | Paket `Gratis`, `Pro Mingguan`, `Pro Bulanan`, dan 4 layanan Jasa CV. Mendukung Midtrans & transfer manual, kode promo (`percent`/`fixed`, minimal transaksi, batas kuota, masa berlaku) yang divalidasi ulang di server, serta cetak invoice. |
| **Form Data CV (A-N) & Lacak Order** | Form publik `/order-form` dengan mode Isi Cepat & Wizard 5 Langkah, auto-save browser, anti-bot honeypot, kode lacak otomatis (`AK-YYYY-XXXX`) yang bisa dicek di `/track` (nama klien otomatis disamarkan), serta ringkasan siap salin untuk WhatsApp. |
| **Sinkron 2-Arah Google Form & Sheet** | Script Google Apps Script 1-klik yang membuat Google Form A-N + Google Spreadsheet 27 kolom + webhook 2-arah (`Web <-> Spreadsheet <-> Supabase`). Seluruh URL & webhook secret dapat diatur dan diuji langsung dari Dashboard Admin tanpa redeploy. |
| **Admin Portal Multi-Role & CMS** | RBAC 3 peran (`owner`, `editor`, `staff`) + kewajiban 2FA TOTP (`aal2`) untuk Owner di domain HTTPS. Dilengkapi CRUD testimoni, FAQ, katalog layanan, logo perusahaan, **Pop-up Promo Berulang**, voucher promo, progres lacak publik, dan kartu Keterangan Rekapan Orderan. |
| **Dual Mode (Lokal & Production)** | Tanpa kredensial cloud (`setupMode`), seluruh workspace, billing, dan tombol CRUD Admin tetap bisa dicoba secara interaktif lewat state lokal. Begitu env Supabase terisi, seluruh aplikasi otomatis berjalan penuh di database cloud. |

---

## Arsitektur Sistem

```mermaid
flowchart LR
  User["Pengunjung & Pelanggan"] --> Edge["Vercel Edge / Nginx 3-Node LB"]
  Edge --> App["Next.js 16 App Router (Standalone)"]
  App --> Cache["Next.js Cache + Tag Invalidation"]
  App --> DB["Supabase Cloud (Postgres + RLS + Auth + Storage)"]
  App <--> GAS["Google Apps Script Webhook (2-Arah)"]
  GAS <--> Sheet["Google Spreadsheet 27 Kolom & Google Form A-N"]
  App <--> Midtrans["Midtrans Payment Gateway (SHA-512)"]
```

---

## Stack Teknologi

| Lapisan | Teknologi |
| :--- | :--- |
| **Framework & Bahasa** | Next.js 16.4 (App Router, Turbopack, `output: "standalone"`), React 19, TypeScript strict |
| **Styling & Aksesibilitas** | Tailwind CSS v4, route-split CSS (`globals.css`, `workspace.css`, `admin.css`), Lucide Icons, global `user-select: none` selektif |
| **Backend & Database** | Supabase Cloud (PostgreSQL, Row Level Security ketat, Auth SSR `@supabase/ssr`, Storage, 9 migrasi SQL idempoten) |
| **Validasi & Keamanan** | Zod v4 (`jitless: true`), `crypto.timingSafeEqual`, Origin CSRF guard, magic-byte upload guard, honeypot anti-bot, rate limiter |
| **Skalabilitas & Load Balancer** | Nginx `least_conn` 3-node cluster (`nginx/load-balancer.conf`, `docker-compose.lb.yml`), passive failover, microcaching |
| **Pengujian & QA** | Node Test Runner, PGlite (verifikasi 9 migrasi SQL & RLS in-memory), Playwright E2E + `@axe-core/playwright` |

---

## Keamanan & Kesiapan Production

- **41/41 Live Production Audit PASS:** HSTS `preload`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, CSP ketat tanpa `'unsafe-eval'`, proteksi unauthenticated `401`/`307`, CSRF Origin `403`, honeypot anti-bot `400`, open-redirect guard, dan fail-closed payment webhook (`503` saat key belum diset).
- **Isolasi Database (RLS):** Seluruh tabel sensitif (`orders`, `documents`, `profile_entries`, `admin_roles`, `cv_intake_submissions`, `admin_integration_settings`, `audit_events`) memblokir akses langsung `anon` (`401 / 42501`) dan hanya diakses secara tervalidasi di sisi server.
- **High-Concurrency & Failover:** Diuji dengan stack 3-node Nginx `least_conn`, meningkatkan throughput hingga **+134%** dibanding single node dengan **0% error** pada uji *chaos failover* saat 1 node dimatikan di tengah trafik.

---

## Struktur Proyek

```text
.
├── app/                      # Halaman App Router (publik, auth, billing, order-form, track, admin-ak, api)
├── components/               # Komponen UI (landing, editor, billing, order-form, promo-popup, admin/*)
├── docs/                     # Dokumentasi arsitektur, desain, keamanan, scaling & screenshot README
├── e2e/                      # Uji End-to-End Playwright + aksesibilitas axe-core
├── lib/                      # Model data, ATS score engine, voucher, CV intake, RBAC, server helpers
├── nginx/                    # Konfigurasi Load Balancer 3-node & proteksi Anti-DDoS
├── public/                   # Aset WebP terkompresi, logo branding (light/dark), font SIL OFL 1.1
├── scripts/                  # Script buat Owner, PDF worker & Google Apps Script 2-arah (.gs)
├── supabase/migrations/      # 9 migrasi SQL idempoten (tabel, RLS, RPC kuota & pembayaran, seed)
├── tests/                    # Unit test & verifikasi SQL PGlite
└── utils/supabase/           # Helper Supabase SSR (server, client, middleware)
```

---

## Menjalankan Lokal

### 1. Instalasi & Konfigurasi Environment

```powershell
git clone https://github.com/ZekkCode/web-arahin_karier.git
cd web-arahin_karier
npm ci
Copy-Item .env.example .env.local
```

Isi variabel inti pada `.env.local`:

```env
NEXT_PUBLIC_APP_URL=http://127.0.0.1:3000
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
SUPABASE_SERVICE_ROLE_KEY=<secret-key>
SERVICE_WHATSAPP_NUMBER=628xxxxxxxxxx
```

### 2. Migrasi Database & Buat Akun Owner

Jalankan seluruh file di `supabase/migrations/` secara berurutan (1 sampai 9) pada **Supabase SQL Editor** (atau `npx supabase db push`), lalu buat akun Owner pertama:

```powershell
# Tambahkan sementara OWNER_EMAIL & OWNER_PASSWORD (min. 12 karakter) di .env.local
npm run owner
# Hapus OWNER_PASSWORD dari .env.local setelah akun Owner berhasil dibuat
```

### 3. Jalankan Server & Pengujian

```powershell
npm run dev          # Development server di http://127.0.0.1:3000
npm run typecheck    # Pemeriksaan TypeScript strict
npm run lint         # Pemeriksaan ESLint (0 warning)
npm test             # Seluruh unit test & validasi 9 migrasi SQL di PGlite
npm run build        # Build production (Next.js standalone)
```

### 4. Menjalankan Stack 3-Node Load Balancer (Opsional VPS / Docker)

```powershell
docker compose -f docker-compose.lb.yml up --build -d
```

---

## License

All Rights Reserved — see [LICENSE](./LICENSE). This repository is shared for portfolio viewing and evaluation only; copying, modification, distribution, sublicensing, selling, redeployment, or commercial use requires prior written permission from Zakaria Mujur Prasetyo.

## Dokumentasi Lanjutan

- [PRODUK.md](./docs/PRODUK.md) : Cakupan fitur, aturan kuota, dan katalog layanan.
- [ARSITEKTUR.md](./docs/ARSITEKTUR.md) : Struktur data, caching, dan alur otorisasi.
- [SECURITY.md](./docs/SECURITY.md) : Standar hardening, RLS, CSP, dan audit keamanan.
- [SCALING-AND-LOAD-BALANCER.md](./docs/SCALING-AND-LOAD-BALANCER.md) : Arsitektur 3-node Nginx LB dan hasil benchmark.
- [INTEGRASI.md](./docs/INTEGRASI.md) : Pengaturan Supabase, Midtrans, AI Assistant, Google OAuth, dan Turnstile.

---

<div align="center">
  <sub>Dibangun dengan fokus pada performa, keamanan, dan kejelasan dokumen karier &middot; <strong>Arahin Karier</strong> &middot; Didirikan oleh <a href="https://www.zakariamp.my.id">Zakaria Mujur Prasetyo</a> &middot; License: <a href="./LICENSE">All Rights Reserved</a></sub>
</div>
