# Desain, Responsivitas HP, & Aksesibilitas — Arahin Karier

## 1. Arah Visual: Cutting-Mat Craft Studio
- Estetika studio kerja berbasis tekstur alas potong hijau (`bg-web-wide.webp` / `bg-web.webp`), kursor piksel kustom WebP di desktop (`cursor-idle.webp` & `cursor-click.webp` via `components/custom-cursor.tsx`), serta kombinasi satu instance `lenis` (`autoRaf: false` terhubung ke ticker `gsap`), `ScrollTrigger` (`scrub: true`), dan `aos` (scoped hanya ke `/`) via `components/landing-motion.tsx`.
- Alur seksi Landing Page (`/`):
  1. **Hero Cutting-Mat** (komposisi 4 potret kandidat seimbang: `person-woman-1-v7.webp`, `person-siap-kerja-half.webp`, `person-1.webp`, `person-woman-2-v7.webp` + prop 3D `laptop-papers-v2.webp` & `folder-3d.webp`)
  2. **Galeri 3 Template A4 Berdampingan** (`#template`: `Classic ATS`, `Starter ATS`, `Modern ATS` dengan `preview: true` agar single `<h1>`)
  3. **Alur 3 Langkah & Bento Workspace** (`#workflow`, `#features`, `saas-workspace-bento.webp`, `talent-workflow-*.webp`)
  4. **Bukti Kuantitatif Transparan** (`#impact`) & **Marquee Perusahaan** (`#companies`)
  5. **Perbandingan Jalur** (`#compare`)
  6. **Banner 4 Paket Jasa CV** (`#services` + preview `service-preview-{cv,bundle,review,linkedin}.webp` + akses langsung `/order-form` & `/track`)
  7. **FAQ** (`#faq`, `talent-faq-woman-v2.webp`) & **Penutup Cutting-Mat** (`talent-closing-*.webp`)
- Nonaktifkan `user-select` pada elemen dekoratif/UI publik sambil tetap membiarkan input form, textarea, dan pratinjau teks dapat dipilih/disalin dengan nyaman.

---

## 2. Standar Responsivitas HP (`390px`), Tablet (`768px`), & Desktop (`1440px`)
- **Prioritas HP (`390px`):** Sembunyikan elemen dekoratif berat & nav link padat yang tidak esensial pada layar kecil agar zero horizontal overflow, tap target nyaman, dan akses 1 ketukan ke CTA utama (**Buat CV sendiri**, **Pesan jasa CV**, **Form Data CV**, **Lacak Pesanan**).
- **Scroll & Reduced Motion:** Scroll sentuh native tetap berjalan mulus di HP dengan amplitudo parallax kecil (`6–12px`). Pada `prefers-reduced-motion: reduce`, seluruh parallax GSAP dan Lenis otomatis nonaktif.
- **Editor Dwi-Tampilan:** Di desktop, editor dan pratinjau A4 tampil berdampingan; di HP, tab **Edit** dan **Pratinjau** memberi ruang penuh untuk tiap mode.
- **Form Data CV (`/order-form`) & Tracker (`/track`):** Stepper tab 5 tahap & tombol mode menggunakan aturan kontras tinggi (WCAG AA) dengan tombol aksi terpisah agar tidak terjadi submit tak sengaja saat berpindah langkah.

---

## 3. Prinsip Aksesibilitas & Copywriting
- **Target Audit:** **100 Accessibility / 100 Best Practices / 100 SEO** di Lighthouse dan **0 pelanggaran Axe WCAG** pada seluruh 14 rute publik.
- Setiap halaman wajib memiliki tepat **1 elemen `<h1>`**, label form eksplisit, indikator fokus keyboard yang jelas, serta pesan error/sukses dekat tindakan terkait.
- **Aturan Copy Publik:** Tanpa karakter em-dash (`—`), tanpa nomor/email pribadi hardcoded, dan mendukung pergantian bahasa ID/EN secara instan.
- **Hindari:** Gradient dekoratif berlebihan, efek neon, statistik rekaan, dan pesan teknis developer (seperti nama file `.env.local`) pada antarmuka klien.
