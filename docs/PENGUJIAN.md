# Pengujian & Quality Gates — Arahin Karier

| Pemeriksaan | Perintah | Cakupan & Target |
|---|---|---|
| TypeScript | `npm run typecheck` | `tsc --noEmit` — wajib **0 error** |
| ESLint | `npm run lint` | `eslint .` — wajib **0 error, 0 warning** |
| Unit, DB PGlite, Integrasi & Privasi | `npm test` | **18/18 PASS** across 6 file test (`tests/*.test.ts`) |
| Render & Inspeksi PDF A4 Nyata | `$env:TEST_PDF="1"; npm test` | Chromium + Poppler (`pdfinfo`, `pdftotext`, `pdffonts`) |
| Uji RLS pgTAP Lokal | `npx supabase test db` | Peran `anon`, `authenticated`, `service_role` (butuh Docker) |
| Smoke Test UI | `npm run test:browser` | Kontrak UI dasar terhadap server berjalan |
| E2E Playwright + Axe A11y | `npm run test:e2e` | `390px`, `768px`, `1440px` + WCAG Axe audit |
| Build Produksi | `npm run build` | Kompilasi Next.js 16 standalone (34 route + `Proxy`) |

---

## 1. Cakupan 6 File Uji Otomatis (`tests/*.test.ts`)
1. **`tests/database.test.ts` (PGlite):** Menjalankan migrasi inti untuk memverifikasi RLS pemilik data, isolasi antar pelanggan, penolakan `anon`, impor CV owner idempoten, salinan EN independen, kuota 2 ekspor gratis gabungan (termasuk retry `requestId` & balapan paralel), batas AI harian, dan perpanjangan manual mingguan/bulanan.
2. **`tests/cms-admin.test.ts` (PGlite + RBAC):** Memverifikasi matriks izin 3 role (`owner`, `editor`, `staff`), validasi Zod aset CMS & redirect `/admin`, serta RLS dan CRUD `service_role` pada seluruh tabel CMS & `admin_roles`.
3. **`tests/ats-voucher-track.test.ts` (PGlite + Logic):** Menguji mesin skor ATS (`0–100` + keyword matcher), evaluator voucher (diskon persen/tetap, minimal transaksi, kuota, kedaluwarsa, cakupan), `maskClientName()`, serta menjalankan **seluruh 8 migrasi SQL berurutan** termasuk verifikasi tabel `promo_vouchers`, `cv_intake_submissions`, RLS aktif, dan `has_table_privilege('service_role', ...)`.
4. **`tests/cv-intake.test.ts`:** Memverifikasi skema Zod Form Data CV A–N (mode `quick` & `full`), format ringkasan WhatsApp bebas em-dash, dan payload 27 kolom Spreadsheet.
5. **`tests/integrations.test.ts`:** Memastikan seluruh source publik bebas dari kontak pribadi owner, em-dash, & file font Office; menguji `ownerCvId`, redaksi PII AI, validasi host/nominal Midtrans, guard `Origin`, Turnstile, `safeInternalPath`, dan `computePublicImpactSummary`.
6. **`tests/paper.test.ts`:** Memverifikasi layout satu kolom ATS, 8 ID font CV, sanitasi link, pemisahan halaman, dan (dengan `TEST_PDF=1`) verifikasi PDF Chromium + Poppler.

---

## 2. Benchmark & Audit Terverifikasi
- **Lighthouse (Desktop & Mobile):** `100` Accessibility, `100` Best Practices, `100` SEO pada `/`, `/pricing`, `/login`, `/services`, `/templates`, `/track`; 14/14 rute publik bersih dengan tepat 1 `<h1>` dan 0 error konsol.
- **Security Pentest:** 24/24 skenario PASS (CSRF Origin, RBAC, IDOR, XSS SVG upload, Midtrans signature tampering, Rate Limit, Open Redirect, CSV Injection, PII leakage di `/api/track`).
- **Load Balancer & Chaos Failover:** Single node `35 req/s (p50 1,867ms)` → 3-node Nginx `least_conn` **`82 req/s (+134%, p50 704ms)`**, failover mematikan `app-2` di tengah beban **`400/400 OK (0% error)`**.

---

## 3. Verifikasi Live Supabase Cloud (Form → Tracker)
Untuk memastikan jalur produksi berjalan nyata terhadap database cloud:
1. Kirim payload uji ke `POST /api/orders/intake` → pastikan respons `200 OK` dengan `dbSaved: true` dan `trackingCode`.
2. Cek baris tersimpan di `public.cv_intake_submissions`.
3. Panggil `GET /api/track?code=<trackingCode>` → pastikan hanya kolom tersamarkan yang kembali (tanpa nomor WA/email).
4. Uji update progres (`drafting` → `ready`) lalu cek ulang `/api/track`, kemudian hapus baris uji agar database produksi bersih.
