# Ringkasan Blueprint Sistem Pembayaran, Owner Portal, JWT, Turnstile, & Load Balancer (Siap Porting ke `akv.zakariamp.id`)

Dokumen ini merangkum seluruh arsitektur backend, keamanan, sistem pembayaran, manajemen Owner/Admin, dan infrastruktur *high-concurrency* yang sudah teruji di **Arahin Karier** (`arahin-karier.zakariamp.id`) agar bisa langsung diterapkan ulang ke **`akv.zakariamp.id`** (maupun proyek startup berikutnya).

---

## 1. Peta Lapisan Arsitektur (Dari DNS ke Database)

```text
Pengunjung / Pembeli
  |
  v
[1] Cloudflare DNS + WAF + Turnstile Entry Gate (cookie HttpOnly 6 jam)
  |
  v
[2] Edge / Load Balancer
    - Cloud: Vercel Edge + Region Pinning sin1 (Singapore)
    - VPS / Docker: Nginx LB (nginx/load-balancer.conf + docker-compose.lb.yml)
      dengan Microcache, limit_req Anti-DDoS, & PDF Worker Offload
  |
  v
[3] Next.js Middleware (proxy.ts) + Request Correlation ID (x-request-id)
    - Refresh sesi JWT Supabase (HttpOnly + Secure + SameSite=Lax)
    - Skip refresh untuk guest anonim & aset statis/SEO agar TTFB < 50ms
  |
  v
[4] API Security & Concurrency Guard
    - CSRF Origin/Host check (checkOrigin)
    - Cloudflare Turnstile verifyTurnstile() + Honeypot
    - Distributed Rate Limit (Upstash Redis + LRU 25.000 IP fallback)
    - Per-User Rate Limit + Bulkhead Load Shedder (503 ORDER_BUSY)
    - Idempotency-Key Deduplication (15 menit anti dobel order)
  |
  v
[5] Business Engine (Order FSM, Atomic Voucher CAS/Saga, Non-Blocking after())
    - Simpan Supabase dulu (100% RLS aktif di seluruh tabel)
    - Sinkron Google Sheet, Audit Log, & Alert Order jalan di after()
    - Dilindungi Circuit Breaker + Exponential Backoff Full Jitter + Outbox Cron
```

---

## 2. Sistem Pembayaran & Live Order Engine

### 2.1 Jalur Pembayaran Ganda (Otomatis + Manual)
1. **Midtrans Online Checkout (QRIS / VA / E-Wallet):**
   - Server membuat transaksi Midtrans Snap/Core via `lib/integrations.ts` dengan nominal yang **100% dihitung ulang di server** (tidak pernah mempercayai angka dari browser).
   - Webhook verifikasi: `app/api/payments/notification/route.ts` memvalidasi tanda tangan **SHA-512** (`order_id + status_code + gross_amount + serverKey`), dilindungi `checkRateLimitAsync`, lalu memperbarui status lunas secara idempoten.
   - Link pembayaran memiliki masa berlaku (`checkout_expires_at`); jika belum selesai, user bisa klik *Lanjutkan pembayaran* atau *Buat pembayaran baru* dari data yang sama.
2. **Transfer Bank / QRIS Manual (Dinamis Tanpa Redeploy):**
   - Instruksi rekening/QRIS disimpan di tabel `public.admin_integration_settings.manual_payment_instructions` (Migrasi SQL #10).
   - Owner dapat mengubah nomor rekening/instruksi kapan saja langsung dari dashboard admin (`components/admin/order-recap-links-card.tsx`), dan perubahan langsung tampil di halaman `/billing` serta checkout member.
   - Pembeli mengisi nama pengirim / nomor referensi transfer -> order masuk status `Menunggu verifikasi` -> Owner verifikasi 1 klik di `/admin-ak/orders`.

### 2.2 Voucher Promo Anti Race-Condition (Atomic CAS + Saga Rollback)
- **Evaluasi Server-Side (`lib/vouchers.ts` & `app/api/vouchers/validate/route.ts`):** Mengecek jenis diskon (`percent` / `fixed`), minimal belanja, masa berlaku, kuota, dan cakupan produk (`services` / `plans` / `all`).
- **Atomic Voucher CAS (`claim_promo_voucher` di Migrasi SQL #11):** Menggunakan `UPDATE ... WHERE used_count < max_uses RETURNING *` agar saat ratusan pembeli berebut slot voucher terakhir pada milidetik yang sama, tidak pernah terjadi *overselling* (*TOCTOU race condition*).
- **Compensating Saga (`release_promo_voucher`):** Jika pembuatan order atau checkout Midtrans gagal setelah kuota voucher diklaim, server otomatis mengembalikan 1 slot kuota voucher tersebut.
- **Expired Order TTL Sweeper (`sweep_expired_orders`):** Dijalankan otomatis oleh Cron (`app/api/cron/retry-sheet-sync/route.ts`) menggunakan `FOR UPDATE SKIP LOCKED` untuk menandai order Midtrans >24 jam yang tidak dibayar sekaligus melepas kuota voucher-nya.

### 2.3 Anti-Dobel Order, Validasi Anti-Asal, & Ringkasan Transaksi
- **Idempotency Key (`lib/idempotency.ts`):** Setiap draf form mengirim header `Idempotency-Key`; klik ganda atau retry jaringan dalam 15 menit mengembalikan respons asli (`x-idempotent-replayed: true`) tanpa menciptakan order ganda.
- **Order Finite State Machine (`lib/order-fsm.ts`):** Menjaga alur progres `/track` (`queued -> in_review -> drafting -> ready -> delivered`) agar hanya bisa maju bertahap atau mundur maksimal 1 tahap (bila admin salah klik) dan menolak reset acak (`409 INVALID_STAGE_TRANSITION`).
- **Validasi Kondisional Anti-Asal (`lib/cv-intake.ts`):** Menolak ketikan acak (`asdf`, `aaaaa`), angka di nama, nomor WhatsApp palsu (`08000000000`), dan URL tidak valid baik di browser maupun di server (`superRefine`).
- **Halaman Tagihan & Invoice (`/billing`):** Menampilkan kuota akun, pilihan paket, input voucher, riwayat transaksi, dan modal cetak/simpan Invoice PDF (`window.print()`).

---

## 3. Sistem Owner & Portal Admin (`/admin-ak`)

### 3.1 Multi-Role RBAC & Wajib MFA (AAL2)
- **3 Peran Terpisah (`lib/admin-rbac.ts` & `lib/server.ts`):**
  - **`owner`:** Akses penuh (Order, CMS, Role Tim, Feature Flags/Canary, Pengaturan Pembayaran & Integrasi, CV Studio). Di production **wajib lolos 2FA TOTP (`aal2`)** melalui `requireAdmin()`.
  - **`editor`:** Dapat mengelola konten CMS (paket harga, testimoni, FAQ, pop-up promo) dan draf, tanpa akses ubah role tim atau saklar kritis.
  - **`staff`:** Fokus operasional pesanan (cek order masuk, update progres `/track`, sinkron sheet), tanpa akses hapus konfigurasi sistem.
- **Sumber Role Tidak Bisa Dipalsukan:** Dicek dari `user.app_metadata.role === "owner"` (hanya bisa ditulis `service_role`) + tabel `public.admin_roles` yang terkunci RLS.
- **Portal Login Terpisah (`/admin-ak/login`):** Rate limit ketat **6 percobaan / 5 menit per IP** + Cloudflare Turnstile + alur otomatis 2 tahap (Kredensial -> Verifikasi 6-digit TOTP Authenticator).

### 3.2 Fitur Manajemen Harian Owner di `/admin-ak`
1. **Dashboard Ringkas 1-Layar (`components/admin/admin-dashboard.tsx`):**
   - 4 metrik inti: `Pesanan Aktif`, `Omzet Masuk`, `Ekspor PDF`, dan `Status Server / SLO`.
   - 3 tab fokus: `Aktivitas` (order terbaru + audit log), `Kontrol Fitur` (Feature Flags & Canary), dan `Sistem & Link Sheet` (kesehatan SLO/Error Budget + link cepat Spreadsheet/Form/Apps Script + instruksi pembayaran manual).
2. **Manajemen Pesanan & Progres `/track` (`components/admin/orders-manager.tsx`):**
   - Verifikasi transfer manual, ubah status progres pelacakan publik `/track` (hanya menampilkan inisial nama untuk privasi), hapus kiriman spam/tes, dan tombol 1-klik **"Sync Ulang Sheet Tertunda"** (`op: "intake-resync"`).
   - Seluruh aksi simpan/hapus/sync menampilkan **Floating Toast 3-State** (`components/admin/admin-toast.tsx`: loading, success, error) agar admin selalu tahu status perubahan.
3. **CMS Tanpa Redeploy (`components/admin/cms-manager.tsx`):**
   - Ubah harga layanan, harga coret, voucher promo, testimoni, FAQ, logo perusahaan, dan pop-up promo langsung dari admin; otomatis memicu `invalidatePublicCmsCache()` + purge Cloudflare cache bila dikonfigurasi.
4. **Feature Flags, Canary Rollout & Kill Switch (`lib/feature-flags.ts`, `app/api/admin/flags/route.ts`):**
   - 5 saklar operasional di tabel `public.feature_flags` dengan persentase rollout Canary `0-100%` deterministik (`SHA-256(key:seed) % 100`).
   - `order_form_open` berfungsi sebagai **Emergency Kill Switch** (`503 ORDER_PAUSED`) bila antrean penuh tanpa perlu redeploy.
5. **Rekap 2-Arah Google Form & Spreadsheet (`lib/sheet-sync.ts`, `scripts/google-apps-script/`):**
   - Simpan ke Supabase dulu -> kirim ke Google Apps Script `/exec` secara non-blocking di `after()` -> bila Google Sheet sempat error/timeout, tercatat `sheet_synced = false` dan otomatis dicoba ulang oleh Vercel Cron harian (`/api/cron/retry-sheet-sync`) atau 1-klik resync di Admin.
6. **Observability, Dual Alerting, Audit Log & Disaster Recovery:**
   - **Structured JSON Log (`lib/observability.ts`):** Otomatis menyensor token/kunci rahasia/PII.
   - **Dual Webhook Alert:** `ORDER_ALERT_WEBHOOK_URL` khusus notifikasi order baru (Discord/Slack/Telegram), terpisah dari `ALERT_WEBHOOK_URL` khusus alert error `500` & crash client (`/api/client-error`).
   - **SLO & Error Budget (`lib/slo.ts`):** Pantau target ketersediaan 99,9% (budget 43,2 menit/bulan), p50/p95 latensi, status Circuit Breaker, dan mode pooler (`supavisor-https`) di `/api/health` & `/admin-ak`.
   - **Backup Snapshot (`npm run backup` -> `scripts/backup-export.ts`):** Ekspor JSON seluruh tabel bisnis + checksum SHA-256 ke `private/backups/`.

---

## 4. Keamanan JWT & Autentikasi Zero-Trust

| Komponen | Implementasi di Proyek Ini | File Referensi |
| :--- | :--- | :--- |
| **Signed JWT + Refresh Rotation** | Supabase Auth SSR (`@supabase/ssr`) menerbitkan Access Token JWT pendek + rotasi Refresh Token otomatis | `app/api/auth/route.ts`, `utils/supabase/middleware.ts` |
| **Cookie Hardening (`HttpOnly`)** | Seluruh cookie JWT dipaksa `httpOnly: true`, `sameSite: "lax"`, `secure: true` (HTTPS), sehingga JavaScript/XSS tidak bisa membaca `document.cookie` | `lib/server.ts`, `utils/supabase/server.ts`, `utils/supabase/middleware.ts` |
| **Strict Server Verification** | Setiap endpoint privat memanggil `db.auth.getUser()` ke server Auth (bukan hanya `getSession()`), menolak token palsu/dicabut | `lib/server.ts` (`session`, `requireAdmin`) |
| **Zero-Trust Database RLS** | **100% dari 22 tabel `public`** mengaktifkan Row Level Security; diuji otomatis lewat PGlite pada setiap `npm test` | `supabase/migrations/*`, `tests/sre-and-flags.test.ts` |
| **CSRF & Security Headers** | `checkOrigin()` mencocokkan `Origin`/`Host`; CSP ketat, HSTS, `X-Frame-Options: DENY`, `Referrer-Policy` di `next.config.ts` | `lib/server.ts`, `next.config.ts` |
| **Password Hashing** | Ditangani penuh oleh GoTrue/Supabase Auth (bcrypt), tidak pernah menyimpan plaintext | `app/api/auth/route.ts` |

---

## 5. Cloudflare Turnstile (Gate Awal + 100% Form Submit)

1. **Reusable Component (`components/turnstile-widget.tsx`):**
   - Script loader global anti-duplikat (`challenges.cloudflare.com/turnstile/v0/api.js?render=explicit`), mendukung `resetKey` setelah error, dan otomatis nonaktif di `localhost` (`loopback()`).
2. **Gate Awal Pengunjung (`components/turnstile-entry-gate.tsx` di `app/layout.tsx`):**
   - Muncul sekali pada kunjungan pertama saat `NEXT_PUBLIC_TURNSTILE_SITE_KEY` terpasang dan cookie `arahin_human_ok` belum ada.
   - Verifikasi ke `POST /api/turnstile/verify` -> set cookie `HttpOnly` `arahin_human_ok=1` berlaku **6 jam**.
   - HTML SSR tetap terender penuh di belakang overlay sehingga Googlebot/SEO tidak terganggu.
3. **Proteksi Setiap Form Submit (Client + Server):**
   - Terpasang di `/order-form`, `/login`, `/register`, `/forgot-password`, Modal Auth Beranda, `/admin-ak/login`, `/contact`, dan `/track`.
   - Server selalu memanggil `verifyTurnstile(token)` yang mengecek `siteverify` Cloudflare + mencocokkan `body.hostname === expectedHost`.

---

## 6. Load Balancer, Anti-DDoS, Rate Limiting, & High-Concurrency

| Pola Engineering | Fungsi & Konfigurasi | File Referensi |
| :--- | :--- | :--- |
| **Load Balancer & Microcache** | Nginx `least_conn` multi-instance (`app1`, `app2`) + microcache halaman publik + `limit_req` anti-DDoS + offload render PDF ke worker terpisah | `nginx/load-balancer.conf`, `docker-compose.lb.yml`, `docker-compose.scale.yml` |
| **Cloud Edge & Cold Start Pinning** | Cloudflare DNS/WAF + Vercel Region Pinning `"regions": ["sin1"]` (Singapore, latensi rendah untuk Indonesia) + `maxDuration` terkontrol | `vercel.json` |
| **Distributed Rate Limiting** | Upstash Redis REST (`UPSTASH_REDIS_REST_URL/TOKEN`) dengan fallback aman LRU in-memory `25.000` IP unik | `lib/rate-limit.ts` |
| **Per-User Rate Limit & Bulkhead** | Limit per `user.id` untuk order & AI + `liveOrderLoadShedder` (menolak kelebihan di atas `ORDER_MAX_INFLIGHT=150` dengan `503 ORDER_BUSY` + `Retry-After`) | `lib/order-fsm.ts`, `app/api/workspace/route.ts` |
| **Non-Blocking Save-First (`after()`)** | Order masuk disimpan ke Supabase dulu; Google Sheet sync, audit log, & webhook alert berjalan di latar belakang via Next.js `after()` (latensi p99 turun >2x) | `app/api/orders/intake/route.ts` |
| **Circuit Breaker + Backoff Jitter** | `googleAppsScriptBreaker` (`closed -> open -> half_open`) + `withExponentialBackoff` dengan Full Jitter agar layanan pihak ketiga yang lambat tidak menjatuhkan server utama | `lib/circuit-breaker.ts`, `lib/retry.ts`, `lib/sheet-sync.ts` |
| **Caching 60s + Read Replica** | `unstable_cache` (TTL 60 detik + `revalidateTag`) + dukungan `SUPABASE_READ_REPLICA_URL` untuk endpoint baca trafik tinggi (`/api/track`, `/api/cms`, `/api/vouchers/validate`) | `lib/server.ts` |

---

## 7. Checklist Porting Praktis ke `akv.zakariamp.id`

### A. Modul Inti yang Langsung Bisa Disalin ke Repo `akv.zakariamp.id`
- **Auth JWT & Security:** `proxy.ts`, `utils/supabase/server.ts`, `utils/supabase/middleware.ts`, fungsi `sessionClient`, `session`, `requireAdmin`, `checkOrigin`, `verifyTurnstile` dari `lib/server.ts`, plus `next.config.ts` (CSP & headers).
- **Turnstile:** `components/turnstile-widget.tsx`, `components/turnstile-entry-gate.tsx`, `app/api/turnstile/verify/route.ts`.
- **Reliability & Concurrency:** `lib/rate-limit.ts`, `lib/idempotency.ts`, `lib/circuit-breaker.ts`, `lib/retry.ts`, `lib/order-fsm.ts`, `lib/observability.ts`, `lib/slo.ts`, `lib/feature-flags.ts`, `lib/sheet-sync.ts`.
- **Admin & Payment:** `lib/admin-rbac.ts`, `lib/vouchers.ts`, `components/admin/admin-toast.tsx`, `app/api/payments/notification/route.ts`, `app/api/cron/retry-sheet-sync/route.ts`, `vercel.json`.
- **Load Balancer (jika deploy VPS/Docker):** `nginx/load-balancer.conf`, `docker-compose.lb.yml`, `docker-compose.scale.yml`, `Dockerfile`.
- **Database & Backup:** `supabase/migrations/` (sesuaikan nama tabel bisnis AKV, pertahankan pola RLS 100%, `admin_roles`, `feature_flags`, `promo_vouchers`, `claim_promo_voucher`, `release_promo_voucher`, `sweep_expired_orders`), `scripts/backup-export.ts`, `.github/workflows/ci.yml`.

### B. Environment Variables Wajib di Vercel Production (`akv.zakariamp.id`)
```env
# 1. Domain & Database (Supabase)
NEXT_PUBLIC_APP_URL=https://akv.zakariamp.id
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
# Opsional saat trafik besar:
SUPABASE_READ_REPLICA_URL=

# 2. Cloudflare Turnstile (daftarkan hostname akv.zakariamp.id di dashboard Cloudflare)
NEXT_PUBLIC_TURNSTILE_SITE_KEY=0x4AAAAAAA...
TURNSTILE_SECRET_KEY=0x4AAAAAAA...

# 3. Pembayaran (Midtrans Production)
MIDTRANS_SERVER_KEY=Mid-server-...
MIDTRANS_CLIENT_KEY=Mid-client-...
MIDTRANS_IS_PRODUCTION=true

# 4. Distributed Rate Limit (Upstash Redis)
UPSTASH_REDIS_REST_URL=https://...upstash.io
UPSTASH_REDIS_REST_TOKEN=...

# 5. Cron, Rekap Google Sheet, & Alerting
CRON_SECRET=<acak-minimal-32-karakter>
GOOGLE_SHEETS_WEBHOOK_URL=https://script.google.com/macros/s/.../exec
GOOGLE_SHEETS_WEBHOOK_SECRET=<acak-minimal-24-karakter>
ORDER_ALERT_WEBHOOK_URL=<Discord/Slack/Telegram webhook order baru>
ALERT_WEBHOOK_URL=<Discord/Slack/Telegram webhook error 500>
```

### C. Urutan Setup Manual 10 Menit untuk `akv.zakariamp.id`
1. **Cloudflare DNS:** Pastikan record `CNAME akv -> <target vercel-dns>` aktif (DNS Only saat verifikasi SSL Vercel, lalu boleh Proxy + pasang aturan WAF rate limit jika dibutuhkan) + tambah SPF/DKIM/DMARC di domain induk `zakariamp.id`.
2. **Cloudflare Turnstile:** Buat widget baru mode *Managed*, masukkan hostname `akv.zakariamp.id`, salin Site Key & Secret Key ke Vercel Env.
3. **Supabase Cloud:** Jalankan migrasi SQL (pastikan semua tabel `ENABLE ROW LEVEL SECURITY`), jalankan script pembuat akun Owner (`npm run owner`), lalu aktifkan MFA TOTP saat login pertama ke `/admin-ak/login`.
4. **Midtrans & Manual Transfer:** Isi `MIDTRANS_SERVER_KEY`, daftarkan Notification URL `https://akv.zakariamp.id/api/payments/notification` di Dashboard Midtrans, dan isi rekening transfer manual langsung dari panel Admin.
5. **Upstash Redis & Alert Webhook:** Buat 1 database Redis gratis di Upstash (region Singapore), salin REST URL & Token ke Vercel Env agar rate limiter terdistribusi aktif, lalu pasang webhook Discord/Telegram untuk notifikasi order real-time.
6. **Deploy & Verifikasi:** Push ke `main` -> pastikan `https://akv.zakariamp.id/api/health` mengembalikan `status: "ok"`, `region: "sin1"`, `db: "connected"`, dan `poolerMode: "supavisor-https"`.
