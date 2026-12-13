# Peta Skills, Rules, & Panduan Operasional — Arahin Karier

Dokumen ini merangkum seluruh aturan otomatisasi AI (`.agents/rules/`), skill spesifik proyek (`.agents/skills/`), dan panduan setup infrastruktur agar tim maupun agent AI selalu bekerja mengikuti standar yang sama.

---

## 1. Workspace Rules & Memori Otomatis

| Lokasi | Sifat | Fungsi |
|---|---|---|
| [AGENTS.md](../AGENTS.md) | Otomatis dimuat (root proyek) | Instruksi inti proyek, peta dokumen, dan checklist wajib sebelum & sesudah edit |
| [.agents/rules/project-memory-and-guardrails.md](../.agents/rules/project-memory-and-guardrails.md) | `trigger: always_on` | Mewajibkan AI membaca `docs/MEMORY.md` sebelum bertindak dan memperbaruinya setiap selesai edit |
| [docs/MEMORY.md](MEMORY.md) | Single Source of Truth | Peta fakta aktual 34 route, 21 tabel DB, 8 migrasi, env keys, gotchas, & log memori perubahan |

---

## 2. Daftar 5 Workspace Skills (`.agents/skills/`)

| Nama Skill | Lokasi | Kapan Wajib Digunakan |
|---|---|---|
| `arahincv-backend-supabase` | `.agents/skills/arahincv-backend-supabase/SKILL.md` | Saat mengubah Route Handler (`app/api/*`), autentikasi, RBAC, RLS, migrasi SQL (`supabase/migrations/*`), kuota ekspor/AI, storage privat, atau `/admin/cv`. |
| `arahincv-editor-ux` | `.agents/skills/arahincv-editor-ux/SKILL.md` | Saat mengubah antarmuka Landing, Workspace Editor, Form Data CV, Tracker, responsivitas HP (`390px`), aksesibilitas WCAG, atau salinan dwi-bahasa ID/EN. |
| `arahincv-integrations` | `.agents/skills/arahincv-integrations/SKILL.md` | Saat mengonfigurasi atau mengubah Google OAuth, Gemini/OpenAI (dengan redaksi PII), Midtrans Snap/Webhook, Cloudflare Turnstile, atau Google Sheets Apps Script. |
| `arahincv-pdf-ats` | `.agents/skills/arahincv-pdf-ats/SKILL.md` | Saat mengubah renderer HTML/PDF A4 (`lib/paper.ts`, `lib/pdf.ts`), 3 template ATS, pemetaan 8 font CV, atau uji Poppler/Chromium. |
| `arahincv-qa-release` | `.agents/skills/arahincv-qa-release/SKILL.md` | Saat menjalankan audit pra-rilis, typecheck, lint, unit test PGlite, Playwright E2E, Axe a11y, Lighthouse, pentest, dan build standalone/Load Balancer. |

---

## 3. Peta Dokumentasi Teknis (`docs/`)

| Dokumen | Isi Utama |
|---|---|
| [docs/MEMORY.md](MEMORY.md) | Memori inti anti-halusinasi & log sesi perubahan |
| [docs/SECURITY.md](SECURITY.md) | RBAC, RLS 21 tabel, CSRF, rate limit, webhook SHA-512, upload guard, CSP |
| [docs/USERFLOW.md](USERFLOW.md) | Diagram & alur lengkap Jasa CV (`/order-form` → `/track`), Editor CV, dan Billing + Voucher |
| [docs/ADMINFLOW.md](ADMINFLOW.md) | SOP harian Admin, matriks RBAC, alur update progres tracker & CMS |
| [docs/ARSITEKTUR.md](ARSITEKTUR.md) | Peta arsitektur aplikasi, `proxy.ts`, caching, database, API, dan 3-node Nginx LB |
| [docs/PRODUK.md](PRODUK.md) | Spesifikasi fitur produk, 4 paket Jasa CV, paket Editor Pro, ATS Score, Voucher |
| [docs/INTEGRASI.md](INTEGRASI.md) | Panduan konfigurasi Supabase Cloud, OAuth, AI, Midtrans, Turnstile, Google Form/Sheet |
| [docs/DESAIN.md](DESAIN.md) | Sistem desain Cutting-Mat Craft Studio, motion, responsivitas HP, dan aksesibilitas |
| [docs/PENGUJIAN.md](PENGUJIAN.md) | Strategi QA: typecheck, lint, PGlite 8 migrasi, Playwright, Axe, Lighthouse, & LB benchmark |
| [docs/LIBRARY.md](LIBRARY.md) | Daftar dependensi terkunci (`package.json`), font OFL, aset WebP, dan opsi staging/prod |

---

## 4. Panduan Setup Lokal (Gitignored) & Infrastruktur

Untuk setup kredensial cloud secara bertahap (tidak di-commit ke Git), lihat folder `panduan-setup-sebelum-production/`:
1. `01-supabase-database-auth.md` & `ALL-MIGRATIONS-RUN-ONCE.sql` (8 migrasi gabungan sekali jalan)
2. `02-google-oauth.md`
3. `03-storage-supabase-dan-cloudflare-r2.md`
4. `04-keamanan-turnstile-ai-midtrans.md`
5. `05-deploy-checklist-go-live.md`
6. `06-google-form-dan-spreadsheet.md` + `scripts/google-apps-script/arahin-form-and-sheet.gs`

Untuk deployment high-concurrency (multi-instance):
- `Dockerfile`, `docker-compose.lb.yml`, dan `nginx/load-balancer.conf` (3 node Next.js standalone dengan `least_conn` + healthcheck `/api/health?mode=live`).
