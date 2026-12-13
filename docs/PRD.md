# PRD: Production Readiness Polish (Sprint 3) - Arahin Karier

- **Produk:** Arahin Karier (`https://arahin-karier.zakariamp.id`)
- **Status:** Siap Implementasi (Hasil `/grill-me`, seluruh keputusan sudah dikunci)
- **Target:** Menutup 4 celah produksi di Vercel Serverless agar seluruh alur pengguna (Daftar, Editor CV, Ekspor PDF, AI Poles CV, dan Checkout Manual `/billing`) berjalan 100% end-to-end tanpa error konfigurasi.

---

## 1. Ringkasan Ruang Lingkup (In-Scope & Out-of-Scope)

### In-Scope (4 Fitur / Perbaikan Terkunci)
1. **Auto-Fallback Ekspor PDF A4 di Vercel Serverless** (tetap patuh kuota, idempotensi, dan dukungan `PDF_WORKER_URL`).
2. **Cloudflare Turnstile Opsional Otomatis + Anti-Bot Honeypot pada `/register`**.
3. **Koneksi Vercel AI Gateway (`AI_GATEWAY_API_KEY`) untuk AI Poles / Translate / Tailor CV**.
4. **Instruksi Pembayaran Transfer Manual / QRIS Dapat Diatur Langsung dari Dashboard Admin** (tanpa edit `.env` atau redeploy Vercel).

### Out-of-Scope (Keputusan `/grill-me`)
- Notifikasi otomatis Telegram / Email saat order baru masuk (ditunda; tetap rekap ke Google Spreadsheet + Panel Admin + WhatsApp).
- Pemasangan `@sparticuz/chromium-min` di Vercel Serverless (tidak dipakai agar cold start tetap cepat dan ukuran bundle ringan).
- Migrasi DNS BiznetGio ke Cloudflare (tindakan manual di dashboard Cloudflare/BiznetGio, di luar perubahan kode).

---

## 2. Spesifikasi Detail per Fitur

### Fitur 1: Auto-Fallback Ekspor PDF A4 di Vercel Serverless

- **Masalah Saat Ini:**
  - Di `lib/pdf.ts` (`renderHtmlToPdfLocal`), server memanggil `playwright.chromium.launch()`. Di lingkungan Vercel Serverless (`VERCEL=1`), binary Chromium tidak tersedia secara bawaan sehingga jika `PDF_WORKER_URL` kosong, tombol **Ekspor PDF** akan gagal (`500 SERVER_ERROR`).
- **Solusi Teknis:**
  - Di `lib/exports.ts` (`exportDraft`):
    - Deteksi `const useClientPrint = process.env.VERCEL === "1" && !process.env.PDF_WORKER_URL?.trim();`.
    - Saat `useClientPrint === true`:
      - Tetap validasi dokumen via `load()` (`resolveDocument`) dan template premium.
      - Tetap eksekusi RPC atomik `finalize_export` di Supabase dengan `p_path: "client-print/${crypto.randomUUID()}"` agar kuota 2 ekspor gratis, pembatasan template Pro, idempotensi `requestId`, dan riwayat ekspor di database tetap 100% terjaga.
      - Kembalikan `{ id: committed.data.export_id, localPrint: true }`.
    - Saat `useClientPrint === false` (lokal, Docker, VPS, atau `PDF_WORKER_URL` terisi):
      - Jalankan alur existing (`generatePdf` -> upload ke Supabase Storage `documents` -> `finalize_export`) dan kembalikan `{ id, localPrint: false }`.
  - Di `app/api/workspace/route.ts` (`case "export"`) & `app/api/admin/cv/route.ts` (`case "export"`):
    - Kembalikan objek `{ id, localPrint }` langsung dari `exportDraft(...)`.
  - Di `app/api/exports/[id]/route.ts`:
    - Jika `object_path` berawalan `client-print/`, kembalikan status bersih `409 CLIENT_PRINT_EXPORT` (tidak memicu error Storage 500).
  - Di `components/editor.tsx`:
    - Sudah mendukung `if (response.localPrint) { openLocalA4Print(data, fonts); await refresh(); return; }`. Pastikan pesan sukses singkat menjelaskan bahwa dialog cetak A4 siap disimpan sebagai PDF ATS bebas watermark.
- **Kriteria Terima (Acceptance Criteria):**
  - User login di Vercel mengklik **Ekspor PDF** -> kuota berkurang 1 di DB, dialog Print-to-PDF A4 bersih terbuka, tanpa error 500.
  - Template Pro tetap ditolak `409 EXPORT_LIMIT` untuk akun gratis.
  - Uji lokal / `PDF_WORKER_URL` tetap menghasilkan PDF biner dari server seperti semula.

---

### Fitur 2: Cloudflare Turnstile Opsional Otomatis + Honeypot di `/register`

- **Masalah Saat Ini:**
  - Di `lib/server.ts` (`verifyTurnstile`), ketika `loopback()` bernilai `false` di Vercel dan `TURNSTILE_SECRET_KEY` belum diisi, setiap pendaftaran akun baru di `/register` ditolak dengan `503 TURNSTILE_SETUP`.
- **Solusi Teknis:**
  - Di `lib/server.ts` (`verifyTurnstile`):
    - Jika `loopback()` bernilai `true` -> `return`.
    - Jika `!process.env.TURNSTILE_SECRET_KEY` -> `return` (Turnstile nonaktif sementara, tidak memblokir pendaftaran dengan `503`).
    - Jika `process.env.TURNSTILE_SECRET_KEY` terisi -> wajib validasi token ke `https://challenges.cloudflare.com/turnstile/v0/siteverify` dan cocokkan `body.hostname === new URL(resolvedAppOrigin()).hostname` (tetap ketat 100% saat aktif!).
  - Di `app/api/auth/route.ts` (`mode: "signup"`):
    - Tambahkan validasi anti-bot field tersembunyi `hp: z.string().max(200).optional()`: jika terisi -> tolak `400 INVALID_INPUT`.
    - Tetap pertahankan rate limit per IP (`12` percobaan per 5 menit).
  - Di `components/auth-page-client.tsx`:
    - Tambahkan input honeypot tersembunyi (`aria-hidden="true"`, offscreen, `tabIndex={-1}`, `autoComplete="off"`) pada form daftar dan kirim sebagai `hp`.
- **Kriteria Terima (Acceptance Criteria):**
  - Pendaftaran akun baru di `https://arahin-karier.zakariamp.id/register` berhasil tanpa error `503 TURNSTILE_SETUP` meskipun Turnstile belum dikonfigurasi.
  - Bot yang mengisi field honeypot `hp` langsung ditolak `400 INVALID_INPUT`.
  - Unit test Turnstile di `tests/integrations.test.ts` (saat `TURNSTILE_SECRET_KEY` diisi) tetap 100% PASS.

---

### Fitur 3: Koneksi Vercel AI Gateway (`AI_GATEWAY_API_KEY`) untuk AI Poles CV

- **Masalah Saat Ini:**
  - User sudah memiliki `AI_GATEWAY_API_KEY`, tetapi `lib/server.ts` (`settings().ai`) dan `lib/integrations.ts` (`suggest()`) hanya membaca `GEMINI_API_KEY` atau `OPENAI_API_KEY`.
- **Solusi Teknis:**
  - Di `lib/server.ts` (`settings().ai`):
    - Aktif (`true`) jika salah satu terpenuhi:
      1. `Boolean(process.env.AI_GATEWAY_API_KEY?.trim())` (Vercel AI Gateway), atau
      2. `process.env.AI_PROVIDER === "openai"` dengan `OPENAI_API_KEY` & `OPENAI_MODEL`, atau
      3. `GEMINI_API_KEY` & `GEMINI_MODEL`.
  - Di `lib/integrations.ts` (`suggest()`):
    - Prioritas provider:
      1. Jika `process.env.AI_PROVIDER === "openai"` dan `OPENAI_API_KEY` ada -> OpenAI (`https://api.openai.com/v1/chat/completions`).
      2. Jika `process.env.AI_PROVIDER === "gemini"` dan `GEMINI_API_KEY` ada -> Gemini REST API.
      3. Jika `process.env.AI_GATEWAY_API_KEY` ada -> Vercel AI Gateway OpenAI-compatible endpoint:
         - URL: `https://ai-gateway.vercel.sh/v1/chat/completions`
         - Header: `Authorization: Bearer ${process.env.AI_GATEWAY_API_KEY}`
         - Model: `process.env.AI_GATEWAY_MODEL?.trim() || "google/gemini-2.5-flash-lite"`
      4. Fallback ke Gemini jika `GEMINI_API_KEY` & `GEMINI_MODEL` tersedia.
    - Tetap wajib melalui `redact()` (sensor email, nomor HP, URL sebelum dikirim ke LLM), timeout 25 detik, kuota `reserve_ai`, dan validasi panjang output `1..5000` karakter.
- **Kriteria Terima (Acceptance Criteria):**
  - Dengan `AI_GATEWAY_API_KEY` terisi di Vercel, `settings().ai === true` dan tombol **AI Poles / Terjemah / Sesuaikan Lowongan** di Editor CV langsung aktif.
  - Unit test baru di `tests/integrations.test.ts` memverifikasi `AI_GATEWAY_API_KEY` memanggil `https://ai-gateway.vercel.sh/v1/chat/completions` dengan PII sudah disensor, dan test lama (Gemini & OpenAI) tetap 100% PASS.

---

### Fitur 4: Instruksi Transfer Manual / QRIS Dapat Diatur dari Dashboard Admin

- **Masalah Saat Ini:**
  - Di `app/api/workspace/route.ts`, `manualInstructions` hanya membaca `process.env.MANUAL_PAYMENT_INSTRUCTIONS`. Jika kosong, user tidak bisa checkout transfer manual di `/billing` (`400 MANUAL_SETUP`).
- **Solusi Teknis:**
  - **Migrasi SQL #10:** `supabase/migrations/202612130002_manual_payment_setting.sql`
    - `alter table public.admin_integration_settings add column if not exists manual_payment_instructions text not null default '';`
    - Gabungkan ke `panduan-setup-sebelum-production/ALL-MIGRATIONS-RUN-ONCE.sql` (10 migrasi) dan verifikasi di PGlite (`tests/ats-voucher-track.test.ts`).
  - **Server Loader (`lib/server.ts`):**
    - Tambahkan `manualPaymentInstructions: string` pada `GoogleIntegrationConfig` / `getGoogleIntegrationConfig()`, prioritas: DB `admin_integration_settings.manual_payment_instructions` -> fallback `process.env.MANUAL_PAYMENT_INSTRUCTIONS`.
  - **Workspace & Billing (`app/api/workspace/route.ts`):**
    - Pada `GET /api/workspace` dan `POST op: "order"`, gunakan `manualInstructions = googleCfg.manualPaymentInstructions || cfg.manualInstructions`.
    - Pada `POST op: "order"`, jika `manualInstructions` terisi dan user memasukkan `reference` (nama pengirim / bukti transfer), order langsung tercatat di Supabase dan tampil di `/admin-ak/orders` untuk dikonfirmasi Owner (`confirm_payment` RPC).
  - **Admin API & UI (`app/api/admin/orders/route.ts` & `components/admin/order-recap-links-card.tsx`):**
    - Tambahkan field `manualPaymentInstructions` (textarea maks. 600 karakter) di form **Atur Link, Webhook & Pembayaran** (hanya untuk Owner `integrations:write`).
    - Simpan langsung ke `admin_integration_settings.manual_payment_instructions` dan panggil `invalidatePublicCmsCache()`.
- **Kriteria Terima (Acceptance Criteria):**
  - Owner mengisi rekening / QRIS di Dashboard Admin -> klik Simpan -> langsung tampil di `/billing` tanpa redeploy Vercel.
  - User login di `/billing` dapat membuat order transfer manual dengan voucher `LAUNCH20` dan order langsung muncul di `/admin-ak/orders`.

---

## 3. Rencana File yang Akan Diubah / Ditambah

| File | Perubahan |
| :--- | :--- |
| `supabase/migrations/202612130002_manual_payment_setting.sql` | Migrasi #10: tambah kolom `manual_payment_instructions` di `admin_integration_settings` |
| `lib/exports.ts` | Auto-fallback `localPrint: true` di Vercel saat `PDF_WORKER_URL` kosong (tetap jalankan `finalize_export`) |
| `app/api/exports/[id]/route.ts` | Handle aman jika `object_path` berawalan `client-print/` |
| `app/api/workspace/route.ts` & `app/api/admin/cv/route.ts` | Return `{ id, localPrint }` pada `op: "export"` + pakai `manualPaymentInstructions` dari DB |
| `lib/server.ts` | `verifyTurnstile` opsional jika key belum diset; `settings().ai` dukung `AI_GATEWAY_API_KEY`; `getGoogleIntegrationConfig()` muat `manualPaymentInstructions` |
| `app/api/auth/route.ts` & `components/auth-page-client.tsx` | Tambah honeypot anti-bot `hp` pada `/register` |
| `lib/integrations.ts` | Tambah dukungan Vercel AI Gateway (`AI_GATEWAY_API_KEY` + `AI_GATEWAY_MODEL`) di `suggest()` |
| `lib/admin-page.ts`, `app/api/admin/orders/route.ts`, `components/admin/order-recap-links-card.tsx` | Tambah input textarea `Instruksi Transfer Manual / QRIS` di Pengaturan Integrasi Admin |
| `tests/integrations.test.ts` & `tests/ats-voucher-track.test.ts` | Tambah test AI Gateway, PGlite migrasi #10, dan guard 0 em-dash/en-dash |

---

## 4. Gerbang Verifikasi (Quality Gates Wajib Sebelum Push)

1. `npm run typecheck` -> 0 error
2. `npm run lint` -> 0 error, 0 warning
3. `npm test` -> seluruh unit test & PGlite 10 migrasi SQL PASS (termasuk guard 0 em-dash & 0 en-dash)
4. `npm run build` -> 34/34 route PASS
5. Push ke GitHub (`main`) -> cek live audit 41/41 PASS di `https://arahin-karier.zakariamp.id/`
