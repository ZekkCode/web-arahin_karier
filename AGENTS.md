---
description: Panduan wajib AI & protokol memori anti-halusinasi untuk proyek Arahin Karier.
---

# AGENTS.md — Arahin Karier

File ini berlaku untuk seluruh pekerjaan coding, audit, refactor, dan dokumentasi di repository **Arahin Karier** (`arahinkarier/`).

## 1. Wajib Baca Sebelum Mengubah Kode
1. Baca [docs/MEMORY.md](docs/MEMORY.md) terlebih dahulu untuk mengetahui kondisi arsitektur aktual (34 route, 21 tabel Supabase, 8 migrasi SQL, daftar env, dan *known gotchas*).
2. Bila tugas menyentuh area khusus, baca dokumen & skill yang relevan:
   - Keamanan, RLS, RBAC, webhook, upload → [docs/SECURITY.md](docs/SECURITY.md) & `.agents/skills/arahincv-backend-supabase/SKILL.md`
   - Alur pengguna (`/order-form`, `/track`, editor, billing) → [docs/USERFLOW.md](docs/USERFLOW.md) & `.agents/skills/arahincv-editor-ux/SKILL.md`
   - Alur panel admin (`/admin/*`) → [docs/ADMINFLOW.md](docs/ADMINFLOW.md)
   - Integrasi Midtrans / AI / Google Sheet / OAuth → [docs/INTEGRASI.md](docs/INTEGRASI.md) & `.agents/skills/arahincv-integrations/SKILL.md`
   - Render PDF A4 / font ATS → `.agents/skills/arahincv-pdf-ats/SKILL.md`
   - QA, testing, & rilis → [docs/PENGUJIAN.md](docs/PENGUJIAN.md) & `.agents/skills/arahincv-qa-release/SKILL.md`
   - Peta seluruh skill → [docs/SKILLS.md](docs/SKILLS.md)

## 2. Protokol Anti-Halusinasi & Memori Wajib
- **Jangan pernah menebak** nama tabel, nama kolom SQL, kontrak API, atau nama variabel environment — selalu verifikasi dari file sumber atau `docs/MEMORY.md`.
- **Jangan pernah mencetak atau men-commit nilai rahasia** (`.env.local`, `SUPABASE_SERVICE_ROLE_KEY`, `OWNER_PASSWORD`, `MIDTRANS_SERVER_KEY`, dsb.).
- **Jangan pernah menulis** nomor WA/email pribadi owner secara hardcoded maupun tanda em-dash (`—`) pada teks publik (`tests/integrations.test.ts` mengunci ini).
- **Wajib `GRANT` eksplisit pada migrasi SQL baru:** Setiap tabel baru di `supabase/migrations/` harus memiliki `enable row level security`, `revoke all ... from anon, authenticated`, dan `grant all ... to service_role`.

## 3. Wajib Dilakukan Setelah Selesai Coding / Edit
1. Perbarui [docs/MEMORY.md](docs/MEMORY.md) (tambahkan entri singkat di bagian **Log Memori & Perubahan Terakhir**, dan perbarui tabel route/DB/env bila ada perubahan struktural).
2. Jika perubahan memengaruhi alur pengguna, alur admin, atau kontrol keamanan, sinkronkan juga `docs/USERFLOW.md`, `docs/ADMINFLOW.md`, atau `docs/SECURITY.md`.
3. Jalankan quality gates sebelum mengklaim selesai:
   ```powershell
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```
