# Library & Dependensi — Arahin Karier

Versi terkunci berada di `package-lock.json`. Instalasi bersih menggunakan `npm ci` pada Node.js `>= 22`.

---

## 1. Dependensi Produksi (`package.json`)

| Library | Versi | Pemakaian |
|---|---|---|
| `next` | `^16.4.6` | App Router, Turbopack, Route Handler, `proxy.ts`, `unstable_cache`, build `standalone` |
| `react` & `react-dom` | `^19.3.1` | UI Landing, Workspace Editor, Form A–N, Tracker, dan Portal Admin |
| `@supabase/supabase-js` | `^2.119.2` | Klien DB PostgreSQL ber-RLS, Auth, Storage, dan singleton `serviceClient()` |
| `@supabase/ssr` | `^0.12.7` | Pengelolaan cookie sesi SSR (`utils/supabase/{server,client,middleware}.ts`, `lib/server.ts`) |
| `zod` | `^4.6.7` | Validasi input API, form A–N, CMS, voucher (`z.config({ jitless: true })` untuk CSP ketat) |
| `react-hook-form` | `^7.92.0` | Formulir autentikasi email & kata sandi |
| `lucide-react` | `^1.80.0` | Ikon vektor garis seragam (`1.85px` stroke) |
| `gsap` & `@gsap/react` | `^3.15.1` / `^2.1.2` | Parallax `ScrollTrigger` ter-scope per seksi pada Landing Page |
| `lenis` | `^1.3.28` | Smooth scroll tunggal landing (`autoRaf: false`), nonaktif saat `prefers-reduced-motion: reduce` |
| `aos` | `^2.3.4` | Animasi reveal scroll (CSS di-scope khusus untuk `/`) |
| `playwright` | `^1.65.1` | Render PDF A4 via Chromium (`lib/pdf.ts`, di-externalize lewat `serverExternalPackages`) |
| `server-only` | `^0.0.1` | Penjaga agar helper server (`lib/server.ts`) tidak pernah terbawa ke bundle klien |

---

## 2. Dependensi Pengembang & QA (`devDependencies`)

| Library | Versi | Pemakaian |
|---|---|---|
| `typescript` | `^6.0.3` | Typechecking statis (`npm run typecheck`) |
| `tailwindcss` & `@tailwindcss/postcss` | `^4.3.5` | Styling v4 & pemrosesan CSS |
| `eslint` & `eslint-config-next` | `^9.39.5` / `^16.4.6` | Pemeriksaan statis kode React/Next.js (`npm run lint`) |
| `@electric-sql/pglite` | `^0.6.0` | Pengujian 8 migrasi SQL, RLS, `GRANT`, kuota, & voucher tanpa Docker |
| `@playwright/test` & `@axe-core/playwright` | `^1.65.1` / `^4.14.1` | E2E browser multi-viewport (`390`, `768`, `1440` px) & audit aksesibilitas WCAG |
| `supabase` | `^3.3.0` | CLI Supabase lokal & uji pgTAP (`npx supabase test db`) |
| `tsx` | `^4.23.15` | Runner TypeScript untuk `tests/*.test.ts` & `scripts/*.ts` |

---

## 3. Aset Lokal & Font Berlisensi Terbuka
- **Font (`public/fonts/`):** Variable font UI `Plus Jakarta Sans` + fallback dokumen berlisensi **SIL Open Font License 1.1** (`Arimo`, `Carlito`, `Tinos`, `Caladea`, `Gelasio`, `EB Garamond`) — bebas menyalin font komersial Windows/Office.
- **Aset Visual WebP (`public/assets/`):** Latar cutting-mat (`bg-web-wide.webp`, `bg-web.webp`), kursor (`cursor-idle.webp`, `cursor-click.webp`), potret kandidat (`person-1.webp`, `person-siap-kerja-half.webp`, `person-woman-1-v7.webp`, `person-woman-2-v7.webp`, `talent-*.webp`, `zakaria-service-green.webp`), prop 3D (`laptop-papers-v2.webp`, `folder-3d.webp`), dan preview layanan (`service-preview-{cv,bundle,review,linkedin}.webp`, `saas-workspace-bento.webp`).
- **Provider Eksternal Tanpa SDK Berat:** Gemini, OpenAI, Midtrans, Turnstile, dan Google Sheets Webhook dipanggil langsung menggunakan `fetch` bawaan Node.js di sisi server.

---

## 4. Opsi Operasional Staging/Produksi (Belum Dipasang)
1. **`@sentry/nextjs`:** Opsional saat staging/produksi untuk pelacakan galat; wajib menyaring seluruh isi CV, email, nomor HP, token sesi, dan payload pembayaran di `beforeSend` serta menonaktifkan Session Replay pada editor/order.
2. **`@upstash/ratelimit` + `@upstash/redis`:** Opsional untuk pembatas laju HTTP lintas instance serverless/multi-node (kuota bisnis PDF & AI tetap dijaga di PostgreSQL).
