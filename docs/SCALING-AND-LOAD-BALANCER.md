# Arsitektur Anti-DDoS, Caching, & High-Scale Load Balancer (10.000+ User)

Dokumen ini menjelaskan 4 lapisan proteksi beban tinggi yang sudah diterapkan langsung di codebase **Arahin Karier** agar situs tetap cepat, tidak lag, dan tahan DDoS saat diakses 10.000+ pengguna serentak.

---

## 1. Isolasi & Antrean Render PDF Chromium (`lib/pdf.ts` + `scripts/pdf-worker-server.ts`)
- **Browser Pooling:** Menggunakan kembali 1 instance Chromium aktif per worker (dengan *isolated `BrowserContext`* per ekspor dan *idle auto-close* 2 menit) — memangkas RAM & waktu render secara drastis dibanding meluncurkan browser baru tiap klik.
- **Concurrency Semaphore + Backpressure:** Dibatasi oleh `PDF_MAX_CONCURRENCY` (default `2`) dan `PDF_MAX_QUEUE` (default `12`). Jika antrean penuh saat lonjakan trafik, server langsung membalas `503 PDF_BUSY` + header `Retry-After: 5` sebelum RAM membengkak (zero OOM crash).
- **Offload ke Dedicated PDF Worker (`PDF_WORKER_URL`):** Saat `PDF_WORKER_URL` diisi (misal `http://pdf-worker:4100/render` di `docker-compose.scale.yml`), Next.js hanya merakit HTML aman lalu mengirimkannya ke container Chromium terpisah dengan header rahasia `x-pdf-worker-secret` (`timingSafeEqual`).

---

## 2. Rate Limiter Terdistribusi Redis + Edge Anti-DDoS (`lib/rate-limit.ts` + `nginx/load-balancer.conf`)
- **Shared Redis Rate Limiter (`checkRateLimitAsync`):** Jika `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` terisi, seluruh replica Next.js berbagi hitungan rate-limit secara atomik lewat pipeline `INCR` + `EXPIRE`. Jika Redis belum diisi atau mengalami gangguan jaringan, otomatis *fail-safe* ke LRU in-memory (`Map`) tanpa menjatuhkan aplikasi.
- **Hardening Nginx Load Balancer (`nginx/load-balancer.conf`):**
  - `worker_connections 4096` + `limit_conn perip_conn 40` (menahan *connection flood* & Slowloris).
  - Timeout ketat anti-Slowloris (`client_body_timeout 10s`, `client_header_timeout 10s`, `send_timeout 15s`, `reset_timedout_connection on`).
  - Drop instan (`return 444`) untuk probe bot/scanner (`/.env`, `/.git`, `/wp-admin`, `/xmlrpc.php`).
  - Zona rate-limit terpisah lintas cluster: `/api/auth` (`10r/m`), `/api/orders/intake` (`6r/m`), `/api/track` (`30r/m`), `/api/vouchers/validate` (`20r/m`), `/api/payments/notification` (`60r/m`), dan umum (`30r/s`).

---

## 3. Edge Microcaching + CDN Headers + Cloudflare Purge (`nginx/load-balancer.conf`, `lib/server.ts`)
- **Stampede Lock (`proxy_cache_lock on`):** Halaman publik tanpa sesi (`/`, `/pricing`, `/services`, `/templates`, `/about`, `/contact`) di-microcache `10s` (dipisah per cookie bahasa `id`/`en`), sedangkan `/api/cms` & `/api/impact` di-cache `30s–60s` (`Cache-Control: public, s-maxage=60, stale-while-revalidate=300`). Jika 10.000 user masuk di detik yang sama, **hanya 1 request** menyentuh Next.js sementara 9.999 sisanya dilayani dari RAM Nginx dalam ~1–2 ms!
- **Auto-Bypass Sesi Login:** Pengunjung yang membawa cookie `sb-*` otomatis melewati microcache (`proxy_cache_bypass $bypass_public_cache`) agar Workspace & Admin selalu menampilkan data pribadi terbaru.
- **Cloudflare Cache Purge Otomatis:** Saat `CLOUDFLARE_ZONE_ID` & `CLOUDFLARE_API_TOKEN` diset, setiap mutasi Admin (`invalidatePublicCmsCache()`) otomatis mem-purge URL publik di Cloudflare Edge secara non-blocking.

---

## 4. Supabase Read Replica & Pooler Routing (`lib/server.ts`)
- Helper `readReplicaClient()` otomatis memakai `SUPABASE_READ_REPLICA_URL` (bila diaktifkan pada Supabase Pro/Team+) untuk seluruh pembacaan publik bertrafik tinggi (`/api/track`, `/api/cms`, `/api/impact`, `/api/vouchers/validate`, `plans`, `promo_vouchers`), dan *fallback* otomatis ke `serviceClient()` jika belum diset.
- Untuk menjalankan stack skala penuh secara lokal/VPS (Nginx Anti-DDoS LB + 3 replica web + dedicated Chromium PDF Worker):
  ```powershell
  docker compose -f docker-compose.scale.yml up --build -d
  ```
