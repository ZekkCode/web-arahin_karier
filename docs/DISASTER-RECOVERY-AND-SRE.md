# Playbook SRE, Disaster Recovery (RPO/RTO), Canary, & Email DNS - Arahin Karier

Panduan operasional standar startup untuk menjaga ketersediaan, pemulihan bencana, rilis aman, dan keamanan Zero-Trust pada `https://arahin-karier.zakariamp.id`.

---

## 1. Connection Pooler (Supavisor) & Mitigasi Cold Start
- **Region Pinning (`vercel.json`):** Seluruh Serverless Functions dipin ke **`sin1` (Singapore)** agar dekat dengan pengguna Indonesia dan region Supabase Asia Tenggara (memangkas latensi round-trip dan durasi Cold Start).
- **Supavisor HTTPS Pooling:** Seluruh akses database menggunakan singleton `serviceClient()` dan `readReplicaClient()` (`lib/server.ts`) melalui PostgREST HTTPS yang dikelola Supavisor Supabase (mencegah error *too many connections* saat ribuan request serverless datang bersamaan).
- **Pemantauan Live:** Cek status `region`, `coldStartStatus` (`warm`/`cold`), `poolerMode`, dan `latencyP95Ms` melalui `/api/health` atau kartu **Kesehatan Sistem, SLO & Error Budget** di `/admin-ak`.

---

## 2. SLO / SLA & Error Budget (`lib/slo.ts`)
- **Target Availability SLO:** **99,9%** (Error Budget bulanan = **43,2 menit** atau maksimal **0,1% error 5xx**).
- **Target Latensi SLO:** `p95 < 500 ms` untuk endpoint API inti (`/api/orders/intake`, `/api/track`, `/api/workspace`).
- **Kebijakan Error Budget:** Jika sisa Error Budget di `/admin-ak` turun di bawah **50%**, hentikan sementara rilis fitur baru dan prioritaskan stabilitas / rollback.

---

## 3. Blue-Green, Canary Deployment, & Feature Flags (`lib/feature-flags.ts`)
1. **Blue-Green (Atomic Deploy & Instant Rollback):** Setiap push ke `main` dibuild terpisah oleh Vercel (Green) dan baru menggantikan produksi (Blue) setelah build sukses. Jika terjadi gangguan pasca-rilis, lakukan **Instant Rollback** (< 10 detik) dari *Vercel Dashboard -> Deployments -> Promote previous deployment*.
2. **Canary Deployment & Kill Switch Tanpa Redeploy:**
   - Buka `/admin-ak` -> bagian **Feature Flags & Canary Rollout** (khusus Owner).
   - Gunakan `rollout_percent` (`10%` -> `25%` -> `50%` -> `100%`) untuk merilis fitur bertahap berbasis hash deterministik (`SHA-256(key:seed) % 100`).
   - Gunakan saklar **`order_form_open`** sebagai *Emergency Kill Switch* bila antrean order sedang penuh sementara tanpa perlu deploy ulang kode.

---

## 4. Disaster Recovery (RPO & RTO)
- **Target RPO (Maksimal Data Hilang):**
  - Supabase Free Tier + Backup Harian (`npm run backup`): **RPO <= 24 jam**.
  - Supabase Pro + PITR (*Point-in-Time Recovery*): **RPO < 60 detik**.
- **Target RTO (Waktu Pemulihan):** **< 15 menit** (kode web < 1 menit via Vercel Instant Rollback; database < 15 menit via restore snapshot).
- **Prosedur Backup Lokal / Terenkripsi:**
  ```powershell
  npm run backup
  ```
  Snapshot JSON beserta checksum **SHA-256** otomatis tersimpan di folder gitignored `private/backups/arahin-backup-<timestamp>.json`.

---

## 5. Autentikasi Email DNS (SPF, DKIM, & DMARC untuk `zakariamp.id`)
Agar email konfirmasi akun dan reset kata sandi dari Supabase Custom SMTP tidak masuk folder Spam Gmail, pasang 3 catatan TXT berikut di **Cloudflare DNS** untuk `zakariamp.id`:

| Tipe | Nama | Nilai Contoh (Sesuaikan Provider SMTP seperti Resend / Postmark) | Fungsi |
| :--- | :--- | :--- | :--- |
| `TXT` | `@` (atau subdomain pengirim) | `v=spf1 include:_spf.resend.com ~all` | **SPF:** Menentukan server mana yang sah mengirim email atas nama domain. |
| `TXT` / `CNAME` | `resend._domainkey` | *(Salin persis dari dashboard Resend/SMTP provider)* | **DKIM:** Tanda tangan kriptografi yang membuktikan isi email tidak diubah di tengah jalan. |
| `TXT` | `_dmarc` | `v=DMARC1; p=quarantine; rua=mailto:dmarc@zakariamp.id; pct=100` | **DMARC:** Instruksi ke Gmail/Yahoo agar menolak/mengkarantina email palsu (spoofing) yang mengatasnamakan domain kamu. |

---

## 6. Zero-Trust / Least Privilege Verification
- Seluruh **22 tabel** di skema `public` wajib mengaktifkan **Row Level Security (RLS)** dengan prinsip *deny-by-default*.
- Diverifikasi otomatis di setiap CI build oleh `tests/sre-and-flags.test.ts` menggunakan Postgres PGlite terhadap seluruh 12 migrasi SQL.
