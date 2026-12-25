import {
  defaultTemplates,
  entries,
  type DocumentData,
  type Profile,
} from "./model";

export type CvExampleTip = {
  title: string;
  body: string;
};

export type CvExampleFaq = {
  q: string;
  a: string;
};

export type CvRoleExample = {
  slug: string;
  role: string;
  category: string;
  templateSlug: "classic" | "starter" | "modern";
  seoTitle: string;
  seoDescription: string;
  headline: string;
  lead: string;
  targetKeywords: string[];
  recruiterTips: CvExampleTip[];
  faqs: CvExampleFaq[];
  document: DocumentData;
};

const EMPTY_LETTER = {
  recipient: "",
  company: "",
  opening: "",
  body: "",
  closing: "",
  signature: "",
};

function makeDoc({
  title,
  target,
  templateSlug,
  font,
  profile,
  first = [],
}: {
  title: string;
  target: string;
  templateSlug: "classic" | "starter" | "modern";
  font: DocumentData["font"];
  profile: Omit<Profile, "order">;
  /** Bagian yang harus tampil lebih dulu, misalnya pendidikan di CV akademik. */
  first?: Profile["order"];
}): DocumentData {
  const tpl =
    defaultTemplates.find((t) => t.slug === templateSlug) ?? defaultTemplates[0];
  return {
    title,
    target,
    kind: "cv",
    language: "id",
    needsTranslation: false,
    font,
    fontSize: 10,
    template: tpl,
    profile: {
      ...profile,
      order: [...new Set([...first, ...entries])],
    },
    letter: EMPTY_LETTER,
  };
}

export const CV_ROLE_EXAMPLES: readonly CvRoleExample[] = [
  {
    slug: "fresh-graduate-admin",
    role: "Fresh Graduate Staff Administrasi",
    category: "Fresh Graduate",
    templateSlug: "starter",
    seoTitle: "Contoh CV ATS Fresh Graduate Admin",
    seoDescription:
      "Contoh CV ATS satu kolom untuk fresh graduate Staff Administrasi lengkap dengan angka hasil, keyword Excel & pengarsipan, dan siap edit gratis.",
    headline: "Contoh CV ATS Fresh Graduate Staff Administrasi",
    lead: "Struktur satu kolom A4 yang menonjolkan magang, kemampuan Excel, dan ketelitian pengarsipan agar cepat lolos screening HRD.",
    targetKeywords: [
      "Microsoft Excel (VLOOKUP, PivotTable)",
      "Administrasi Perkantoran",
      "Pengarsipan Dokumen",
      "Data Entry",
      "Korespondensi",
      "Google Workspace",
      "Invoice & Rekap Kas",
      "SOP Operasional",
    ],
    recruiterTips: [
      {
        title: "Tulis volume dokumen yang pernah ditangani",
        body: "Ubah kalimat umum seperti membantu arsip menjadi mengarsipkan 120+ dokumen surat masuk dan invoice per minggu dengan tingkat kesalahan 0%.",
      },
      {
        title: "Sebutkan rumus Excel secara spesifik",
        body: "HRD admin mencari kandidat yang sudah paham VLOOKUP, XLOOKUP, PivotTable, dan IF, bukan sekadar menulis Ms. Office.",
      },
      {
        title: "Cukup 1 halaman padat untuk fresh graduate",
        body: "Fokus pada pendidikan, pengalaman magang, organisasi kampus, dan sertifikasi relevan tanpa menambah hobi yang tidak berkaitan.",
      },
    ],
    faqs: [
      {
        q: "Apakah fresh graduate tanpa pengalaman kerja tetap bisa melamar Staff Admin?",
        a: "Bisa. Ganti bagian pengalaman kerja dengan magang kampus, proyek administrasi himpunan, atau asisten laboratorium yang tetap mencantumkan angka hasil.",
      },
      {
        q: "Apakah CV ATS untuk Staff Administrasi perlu foto?",
        a: "Untuk portal kerja modern dan perusahaan multinasional, tanpa foto lebih aman. Tambahkan foto formal hanya jika lowongan memintanya secara tertulis.",
      },
      {
        q: "Font apa yang paling aman dipakai untuk CV Administrasi?",
        a: "Arial, Calibri, atau Cambria ukuran 10-11 pt dengan margin 15 mm agar mudah dibaca sistem ATS dan tetap rapi saat dicetak HRD.",
      },
    ],
    document: makeDoc({
      title: "CV ATS Fresh Graduate Staff Administrasi",
      target: "Staff Administrasi & Operasional Kantor",
      templateSlug: "starter",
      font: "calibri",
      profile: {
        name: "Nadia Putri Lestari",
        email: "nadia.lestari@contoh.id",
        phone: "0812-0000-1122",
        location: "Surabaya, Jawa Timur",
        items: {
          links: [
            {
              title: "LinkedIn",
              detail: "",
              body: "https://linkedin.com/in/nadia-lestari-contoh",
              visible: true,
            },
          ],
          summary: [
            {
              title: "",
              detail: "",
              body: "Lulusan S1 Administrasi Bisnis (IPK 3.74/4.00) dengan pengalaman magang 6 bulan di bidang administrasi operasional dan rekap invoice. Terbiasa mengelola database dokumen menggunakan Excel (VLOOKUP, PivotTable) serta menjaga akurasi laporan harian tepat waktu.",
              visible: true,
            },
          ],
          experience: [
            {
              title: "Staff Administrasi Magang",
              detail: "PT Karya Nusantara Logistik · Surabaya · Jan 2026 - Jun 2026",
              body: "- Mengelola input dan verifikasi 140+ dokumen surat jalan serta invoice vendor per minggu menggunakan Microsoft Excel.\n- Menyusun indeks arsip digital di Google Drive yang mempercepat pencarian berkas audit tim keuangan dari 15 menit menjadi 3 menit.\n- Membantu rekap kehadiran 45 karyawan operasional dan menyiapkan laporan bulanan untuk manajer HR.",
              visible: true,
            },
          ],
          education: [
            {
              title: "S1 Administrasi Bisnis",
              detail: "Universitas Airlangga · 2022 - 2026 · IPK 3.74/4.00",
              body: "Fokus studi: Manajemen Operasional, Sistem Informasi Manajemen, dan Korespondensi Bisnis.",
              visible: true,
            },
          ],
          organizations: [
            {
              title: "Sekretaris Umum",
              detail: "Himpunan Mahasiswa Administrasi · 2024 - 2025",
              body: "- Menyusun 60+ surat resmi, proposal sponsor, dan notulensi rapat untuk 8 program kerja tahunan dengan tingkat ketepatan jadwal 100%.",
              visible: true,
            },
          ],
          skills: [
            {
              title: "Administrasi & Perangkat Lunak",
              detail: "",
              body: "Microsoft Excel (VLOOKUP, PivotTable, IF), Microsoft Word, Google Workspace, Pengarsipan Digital, Data Entry, Korespondensi Surat, Rekap Invoice.",
              visible: true,
            },
          ],
          certificates: [
            {
              title: "Sertifikasi Kompetensi Administrasi Perkantoran",
              detail: "BNSP · 2025",
              body: "",
              visible: true,
            },
          ],
        },
      },
    }),
  },
  {
    slug: "frontend-developer",
    role: "Frontend Developer",
    category: "Teknologi & IT",
    templateSlug: "modern",
    seoTitle: "Contoh CV ATS Frontend Developer",
    seoDescription:
      "Contoh CV ATS Frontend Developer fokus React, Next.js, TypeScript, metrik performa Lighthouse, dan tautan GitHub/portofolio yang disukai tech recruiter.",
    headline: "Contoh CV ATS Frontend Developer",
    lead: "Format satu kolom bersih untuk menonjolkan tech stack, proyek produksi dengan link live demo, serta dampak performa terukur.",
    targetKeywords: [
      "React & Next.js",
      "TypeScript",
      "Tailwind CSS",
      "REST API & GraphQL",
      "Core Web Vitals / Lighthouse",
      "Git & CI/CD",
      "Unit Testing / Playwright",
      "Responsive UI",
    ],
    recruiterTips: [
      {
        title: "Cantumkan link GitHub dan live demo di header",
        body: "Engineering manager selalu mengecek kualitas kode dan hasil proyek nyata. Pastikan link dapat diklik dan rapi tanpa URL panjang berantakan.",
      },
      {
        title: "Tulis metrik teknis, bukan daftar fitur saja",
        body: "Sertakan hasil nyata seperti mempercepat LCP dari 3,8 detik ke 1,4 detik, menekan ukuran bundle 32%, atau membangun 24 komponen reusable.",
      },
      {
        title: "Kelompokkan skill berdasarkan kategori",
        body: "Pisahkan Bahasa Pemrograman, Framework, Styling, dan Testing agar parser ATS dan HRD IT langsung menangkap kecocokan stack dalam 5 detik.",
      },
    ],
    faqs: [
      {
        q: "Apakah proyek kuliah atau pribadi boleh masuk ke CV Frontend Developer?",
        a: "Sangat boleh. Letakkan di bagian Proyek Unggulan lengkap dengan peran, stack yang dipakai, tautan live demo, dan masalah yang diselesaikan.",
      },
      {
        q: "Haruskah CV IT ditulis dalam Bahasa Inggris?",
        a: "Disarankan Bahasa Inggris untuk startup teknologi dan perusahaan remote, atau siapkan dua versi (ID dan EN) sesuai bahasa iklan lowongan.",
      },
      {
        q: "Apakah perlu mencantumkan progress bar skill (misal React 80%)?",
        a: "Jangan pakai progress bar atau bintang. Sistem ATS tidak bisa membaca grafik bar dan rekruter menganggap persentase keahlian terlalu subjektif.",
      },
    ],
    document: makeDoc({
      title: "CV ATS Frontend Developer",
      target: "Frontend Developer (React / Next.js / TypeScript)",
      templateSlug: "modern",
      font: "arial",
      profile: {
        name: "Raka Pratama Wijaya",
        email: "raka.wijaya@contoh.id",
        phone: "0813-0000-4455",
        location: "Bandung, Jawa Barat",
        items: {
          links: [
            {
              title: "GitHub",
              detail: "",
              body: "https://github.com/raka-wijaya-contoh",
              visible: true,
            },
            {
              title: "Portofolio",
              detail: "",
              body: "https://rakawijaya.contoh.id",
              visible: true,
            },
          ],
          summary: [
            {
              title: "",
              detail: "",
              body: "Frontend Developer dengan pengalaman 2 tahun membangun aplikasi web produksi berbasis React, Next.js App Router, dan TypeScript. Fokus pada antarmuka cepat, aksesibel, dan mudah dipelihara dengan skor Core Web Vitals di atas 95.",
              visible: true,
            },
          ],
          experience: [
            {
              title: "Frontend Developer",
              detail: "PT Ruang Digital Kreatif · Bandung (Hybrid) · Jul 2024 - Sekarang",
              body: "- Membangun ulang 14 halaman utama dashboard SaaS menggunakan Next.js dan TypeScript, meningkatkan kecepatan muat halaman (LCP) sebesar 41%.\n- Merancang pustaka 28 komponen UI terstandar dengan Tailwind CSS yang memangkas waktu pengerjaan fitur tim frontend hingga 30%.\n- Mengintegrasikan pengujian E2E Playwright pada alur checkout dan login sehingga bug regresi produksi turun 60%.",
              visible: true,
            },
          ],
          projects: [
            {
              title: "Aplikasi Pelacak Lamaran & Builder CV",
              detail: "Next.js, TypeScript, Supabase · 2025",
              body: "- Merancang editor dokumen real-time dengan pratinjau A4 langsung dan ekspor PDF otomatis; dipakai 1.200+ pengguna aktif bulanan.",
              visible: true,
            },
          ],
          education: [
            {
              title: "S1 Teknik Informatika",
              detail: "Institut Teknologi Bandung · 2020 - 2024 · IPK 3.68/4.00",
              body: "",
              visible: true,
            },
          ],
          skills: [
            {
              title: "Teknologi & Alat",
              detail: "",
              body: "TypeScript, JavaScript (ES6+), React, Next.js, Tailwind CSS, HTML5, CSS3, REST API, Git, Playwright, Jest, Figma.",
              visible: true,
            },
          ],
        },
      },
    }),
  },
  {
    slug: "magang-bumn",
    role: "Magang BUMN & Magang Berdampak",
    category: "Magang & Mahasiswa",
    templateSlug: "classic",
    seoTitle: "Contoh CV ATS Magang BUMN & Magang Berdampak",
    seoDescription:
      "Contoh CV ATS mahasiswa untuk Magang BUMN (MAGENTA) dan Magang Berdampak, penerus MSIB, lengkap dengan prestasi, organisasi, dan proyek kampus.",
    headline: "Contoh CV ATS Magang BUMN & Magang Berdampak",
    lead: "Format formal klasik satu kolom yang menonjolkan IPK, keaktifan organisasi, dan proyek perkuliahan untuk lolos seleksi berkas BUMN.",
    targetKeywords: [
      "Analisis Data & Pelaporan",
      "Manajemen Proyek",
      "Koordinasi Lintas Divisi",
      "Microsoft Excel & PowerPoint",
      "Kepemimpinan Organisasi",
      "Public Speaking",
      "Riset & Dokumentasi",
      "Pelayanan Publik",
    ],
    recruiterTips: [
      {
        title: "Letakkan Pendidikan dan IPK di bagian atas",
        body: "Tulis jurusan, semester aktif, dan IPK dengan jelas agar panitia cepat mencocokkannya dengan syarat lowongan. Pastikan angkanya sama dengan transkrip nilai.",
      },
      {
        title: "Tonjolkan skala kepanitiaan dan organisasi",
        body: "Tuliskan jumlah anggota tim yang dipimpin, jumlah peserta acara, serta dana/mitra yang berhasil dikelola agar pengalaman kampus terasa setara kerja nyata.",
      },
      {
        title: "Hindari desain infografis ramai",
        body: "Instansi BUMN dan korporasi besar lebih menghargai tata letak klasik hitam-putih yang rapi, formal, dan konsisten dari atas sampai bawah.",
      },
    ],
    faqs: [
      {
        q: "Semester berapa mahasiswa bisa melamar Magang BUMN?",
        a: "Tidak ada satu angka yang berlaku untuk semua. Syarat semester, jurusan, dan IPK ditentukan tiap lowongan, jadi baca syaratnya sebelum mendaftar. Cantumkan semester aktif atau perkiraan tahun lulus di bagian Pendidikan.",
      },
      {
        q: "Apakah MSIB masih ada?",
        a: "Sejak 2025, program Magang dan Studi Independen Bersertifikat (MSIB) diteruskan dengan nama Magang Berdampak oleh Kemdiktisaintek. Untuk jadwal dan syarat terbaru, cek pengumuman resmi Kemdiktisaintek atau tanyakan ke kampusmu.",
      },
      {
        q: "Apa yang ditulis jika belum pernah magang sebelumnya?",
        a: "Fokus pada proyek mata kuliah unggulan, asisten praktikum, kepanitiaan skala fakultas/nasional, serta perlombaan karya tulis atau business case.",
      },
      {
        q: "Apakah CV Magang BUMN wajib 1 halaman?",
        a: "Ya, sangat disarankan 1 halaman A4 penuh yang rapi agar panitia seleksi bisa membaca seluruh kualifikasi dalam sekali lihat.",
      },
    ],
    document: makeDoc({
      title: "CV ATS Magang BUMN & Magang Berdampak",
      target: "Mahasiswa Aktif · Kandidat Magang Operasional & Bisnis",
      templateSlug: "classic",
      font: "times-new-roman",
      profile: {
        name: "Dimas Arya Saputra",
        email: "dimas.saputra@contoh.id",
        phone: "0815-0000-7788",
        location: "Yogyakarta, DI Yogyakarta",
        items: {
          links: [
            {
              title: "LinkedIn",
              detail: "",
              body: "https://linkedin.com/in/dimas-saputra-contoh",
              visible: true,
            },
          ],
          summary: [
            {
              title: "",
              detail: "",
              body: "Mahasiswa semester 6 S1 Manajemen (IPK 3.82/4.00) dengan pengalaman kepemimpinan di organisasi kampus dan analisis studi kasus bisnis. Terbiasa menyusun laporan presentasi, mengolah data survei di Excel, serta berkoordinasi dengan mitra eksternal.",
              visible: true,
            },
          ],
          education: [
            {
              title: "S1 Manajemen (Semester 6)",
              detail: "Universitas Gadjah Mada · 2023 - Sekarang · IPK 3.82/4.00",
              body: "Mata kuliah relevan: Manajemen Operasional, Analisis Laporan Keuangan, Manajemen Risiko, dan Riset Pemasaran.",
              visible: true,
            },
          ],
          organizations: [
            {
              title: "Ketua Divisi Acara",
              detail: "National Business Case Competition · 2025",
              body: "- Memimpin 18 panitia lintas jurusan untuk menyelenggarakan kompetisi bisnis nasional dengan 320 peserta dari 28 universitas.\n- Menyusun lini masa, skenario teknis, dan laporan evaluasi akhir dengan tingkat kepuasan peserta 4,8/5,0.",
              visible: true,
            },
            {
              title: "Asisten Dosen Mata Kuliah Statistika Bisnis",
              detail: "Fakultas Ekonomika dan Bisnis · 2025",
              body: "- Membimbing 65 mahasiswa dalam praktikum pengolahan data menggunakan Excel dan SPSS setiap minggu.",
              visible: true,
            },
          ],
          awards: [
            {
              title: "Juara 2 National Business Plan Competition",
              detail: "Tingkat Nasional · 2025",
              body: "Merancang model efisiensi rantai pasok UMKM pangan dengan proyeksi penghematan biaya distribusi 18%.",
              visible: true,
            },
          ],
          skills: [
            {
              title: "Keahlian & Bahasa",
              detail: "",
              body: "Microsoft Excel, PowerPoint, SPSS, Riset Pasar, Penyusunan Proposal, Komunikasi Publik, Bahasa Indonesia (Aktif), Bahasa Inggris (TOEFL ITP 560).",
              visible: true,
            },
          ],
        },
      },
    }),
  },
  {
    slug: "customer-service",
    role: "Customer Service & CS Online",
    category: "Operasional & Layanan",
    templateSlug: "classic",
    seoTitle: "Contoh CV ATS Customer Service",
    seoDescription:
      "Contoh CV ATS Customer Service, Admin Marketplace, dan CS Online dengan metrik SLA respon cepat, tingkat kepuasan pelanggan (CSAT), dan CRM.",
    headline: "Contoh CV ATS Customer Service & CS Online",
    lead: "Menonjolkan kecepatan respon (SLA), penanganan komplain, tingkat kepuasan pelanggan, serta penguasaan sistem CRM dan marketplace.",
    targetKeywords: [
      "Customer Service & Handling Complaint",
      "SLA & Response Time",
      "CRM (Zendesk, Qontak, Freshdesk)",
      "Admin Marketplace (Shopee, Tokopedia)",
      "CSAT / Customer Satisfaction",
      "Komunikasi Persuasif",
      "Retensi Pelanggan",
      "Rekap Tiket Harian",
    ],
    recruiterTips: [
      {
        title: "Sebutkan angka volume chat atau tiket harian",
        body: "HRD layanan pelanggan menyukai angka konkret seperti menangani 85+ chat pelanggan per shift dengan rata-rata respon di bawah 2 menit.",
      },
      {
        title: "Cantumkan rating kepuasan atau konversi closing",
        body: "Jika kamu juga membantu penjualan di WhatsApp/Shopee, sebutkan persentase closing atau rating toko yang berhasil kamu jaga tetap di atas 4,9.",
      },
      {
        title: "Tulis nama tools CRM atau omnichannel yang dikuasai",
        body: "Nama perangkat seperti Mekari Qontak, Zendesk, WhatsApp Business API, dan Shopee Seller Centre menjadi keyword kunci pada filter ATS.",
      },
    ],
    faqs: [
      {
        q: "Apakah pengalaman jaga toko atau admin online shop pribadi bisa dicantumkan?",
        a: "Sangat bisa. Tuliskan sebagai Admin Penjualan Online atau Customer Service Freelance lengkap dengan jumlah pesanan, kecepatan balas chat, dan cara menyelesaikan komplain.",
      },
      {
        q: "Keahlian apa yang wajib ada di CV Customer Service?",
        a: "Penanganan komplain, komunikasi lisan dan tulisan, CRM/ticketing, manajemen waktu, serta rekap laporan harian di Excel atau Google Sheets.",
      },
      {
        q: "Berapa panjang ideal CV Customer Service?",
        a: "Satu halaman A4 sudah ideal. Pastikan riwayat pengalaman terbaru berada paling atas (kronologis terbalik).",
      },
    ],
    document: makeDoc({
      title: "CV ATS Customer Service",
      target: "Customer Service & Omnichannel Support",
      templateSlug: "classic",
      font: "arial",
      profile: {
        name: "Siti Rahmawati",
        email: "siti.rahmawati@contoh.id",
        phone: "0819-0000-3344",
        location: "Tangerang, Banten",
        items: {
          summary: [
            {
              title: "",
              detail: "",
              body: "Customer Service berpengalaman 2 tahun mengelola layanan pelanggan omnichannel (WhatsApp Business, Shopee, Tokopedia, dan email). Terbukti menjaga SLA respon di bawah 3 menit serta mempertahankan rating kepuasan pelanggan 4,9/5,0.",
              visible: true,
            },
          ],
          experience: [
            {
              title: "Customer Service Specialist",
              detail: "PT Sinar Niaga Retail · Tangerang · Feb 2024 - Sekarang",
              body: "- Menangani 90-110 pertanyaan dan komplain pelanggan per shift melalui Qontak CRM, WhatsApp Business, dan chat marketplace.\n- Menjaga tingkat penyelesaian masalah di kontak pertama (First Contact Resolution) sebesar 88% dengan rating kepuasan 4,9/5,0.\n- Berkoordinasi dengan tim gudang dan ekspedisi untuk menurunkan kasus keterlambatan pengiriman hingga 25% dalam 4 bulan.",
              visible: true,
            },
          ],
          education: [
            {
              title: "D3 Ilmu Komunikasi",
              detail: "Politeknik Negeri Jakarta · 2020 - 2023 · IPK 3.65/4.00",
              body: "",
              visible: true,
            },
          ],
          skills: [
            {
              title: "Layanan Pelanggan & Sistem",
              detail: "",
              body: "Mekari Qontak, Zendesk, WhatsApp Business, Shopee Seller Centre, Tokopedia Seller, Handling Complaint, SLA Monitoring, Google Sheets, Microsoft Excel.",
              visible: true,
            },
          ],
        },
      },
    }),
  },
  {
    slug: "digital-marketing",
    role: "Digital Marketing & Social Media",
    category: "Pemasaran & Konten",
    templateSlug: "modern",
    seoTitle: "Contoh CV ATS Digital Marketing",
    seoDescription:
      "Contoh CV ATS Digital Marketing & Social Media Specialist lengkap dengan metrik ROAS, engagement rate, pertumbuhan followers, dan tools kampanye.",
    headline: "Contoh CV ATS Digital Marketing & Social Media",
    lead: "Format ATS modern yang memamerkan angka pertumbuhan trafik, ROAS iklan, engagement rate, dan link portofolio kampanye tanpa bikin parser bingung.",
    targetKeywords: [
      "Meta Ads & TikTok Ads",
      "Google Analytics (GA4)",
      "SEO & Copywriting",
      "Content Calendar",
      "ROAS & Conversion Rate",
      "Engagement Rate",
      "KOL / Influencer Management",
      "Social Media Analytics",
    ],
    recruiterTips: [
      {
        title: "Tunjukkan hasil kampanye dalam persentase dan nominal",
        body: "Sebutkan pertumbuhan organik, budget iklan yang dikelola, biaya per prospek (CPL), atau ROAS agar HRD langsung melihat dampak bisnismu.",
      },
      {
        title: "Tetap pakai format ATS satu kolom walau bidang kreatif",
        body: "Banyak pelamar marketing gagal di tahap awal karena mengirim CV Canva penuh ikon. Simpan karya visualmu di link portofolio Google Drive/Notion, biarkan CV tetap bersih dan mudah dipindai ATS.",
      },
      {
        title: "Sebutkan kanal dan alat ukur secara eksplisit",
        body: "Tulis Meta Ads Manager, TikTok Ads, Google Analytics 4, Google Search Console, dan CapCut/Canva sesuai kebutuhan lowongan.",
      },
    ],
    faqs: [
      {
        q: "Apakah CV Digital Marketing perlu dilampirkan portofolio terpisah?",
        a: "Ya. Cantumkan link portofolio di header CV (berisi tangkapan layar insight konten, studi kasus kampanye, dan hasil copywriting).",
      },
      {
        q: "Bagaimana jika pengalaman marketing baru dari akun bisnis sendiri atau freelance?",
        a: "Tuliskan sebagai Social Media Freelance atau Pengelola Brand Pribadi lengkap dengan jumlah konten per bulan, total views, dan peningkatan pesanan.",
      },
      {
        q: "Apa kesalahan paling umum di CV Social Media Specialist?",
        a: "Hanya menulis tugas harian seperti membuat konten Instagram tanpa menyertakan hasil capaian views, engagement rate, atau pertumbuhan pengikut.",
      },
    ],
    document: makeDoc({
      title: "CV ATS Digital Marketing",
      target: "Digital Marketing & Social Media Specialist",
      templateSlug: "modern",
      font: "calibri",
      profile: {
        name: "Aulia Rahma Kusuma",
        email: "aulia.kusuma@contoh.id",
        phone: "0817-0000-5566",
        location: "Jakarta Selatan, DKI Jakarta",
        items: {
          links: [
            {
              title: "Portofolio",
              detail: "",
              body: "https://notion.so/aulia-marketing-contoh",
              visible: true,
            },
            {
              title: "LinkedIn",
              detail: "",
              body: "https://linkedin.com/in/aulia-kusuma-contoh",
              visible: true,
            },
          ],
          summary: [
            {
              title: "",
              detail: "",
              body: "Digital Marketing Specialist dengan pengalaman 2,5 tahun mengelola strategi konten organik dan iklan berbayar (Meta Ads & TikTok Ads) untuk brand FMCG dan edukasi. Berhasil menumbuhkan jangkauan organik 210% dan menjaga ROAS rata-rata 4,2x.",
              visible: true,
            },
          ],
          experience: [
            {
              title: "Digital Marketing & Social Media Specialist",
              detail: "PT Kreasi Kuliner Indonesia · Jakarta · Mar 2024 - Sekarang",
              body: "- Merancang kalender konten bulanan (24 Reels/TikTok + 16 carousel) yang meningkatkan pengikut Instagram dari 12.000 menjadi 41.500 dalam 10 bulan.\n- Mengelola anggaran Meta Ads sebesar Rp35 juta/bulan dengan ROAS rata-rata 4,2x dan menurunkan Cost per Lead (CPL) sebesar 27%.\n- Berkolaborasi dengan 35+ micro-KOL untuk peluncuran produk baru yang menghasilkan 1,8 juta tayangan organik.",
              visible: true,
            },
          ],
          education: [
            {
              title: "S1 Ilmu Komunikasi (Peminatan Pemasaran)",
              detail: "Universitas Padjadjaran · 2019 - 2023 · IPK 3.76/4.00",
              body: "",
              visible: true,
            },
          ],
          skills: [
            {
              title: "Pemasaran Digital & Analitik",
              detail: "",
              body: "Meta Ads Manager, TikTok Ads, Google Analytics (GA4), SEO On-Page, Copywriting, Content Strategy, KOL Management, Canva, CapCut, Looker Studio.",
              visible: true,
            },
          ],
        },
      },
    }),
  },
  {
    slug: "beasiswa-lpdp",
    role: "Beasiswa LPDP & Pertukaran Pelajar",
    category: "Akademik & Beasiswa",
    templateSlug: "classic",
    seoTitle: "Contoh CV ATS Beasiswa LPDP",
    seoDescription:
      "Contoh CV akademik untuk persiapan Beasiswa LPDP dan studi lanjut, lengkap dengan publikasi ilmiah, riset, kontribusi sosial, dan skor IELTS.",
    headline: "Contoh CV Akademik Beasiswa LPDP & Studi Lanjut",
    lead: "Struktur CV akademik formal yang menonjolkan rekam jejak riset, publikasi ilmiah, kepemimpinan sosial, dan sertifikasi bahasa.",
    targetKeywords: [
      "Publikasi Ilmiah & Riset",
      "IPK & Predikat Cumlaude",
      "Pengabdian Masyarakat",
      "Kepemimpinan & Dampak Sosial",
      "IELTS / TOEFL iBT",
      "Asisten Peneliti",
      "Konferensi Nasional & Internasional",
      "Prestasi Akademik",
    ],
    recruiterTips: [
      {
        title: "Prioritaskan Pendidikan, Riset, dan Publikasi",
        body: "Berbeda dari CV kerja biasa, panel seleksi beasiswa melihat potensi akademik terlebih dahulu: tulis judul skripsi/riset, peran penulis, dan link DOI publikasi.",
      },
      {
        title: "Tunjukkan kontribusi nyata untuk masyarakat",
        body: "Beasiswa seperti LPDP menilai rekam jejak kontribusi. Sertakan program pengabdian, mentoring, atau komunitas beserta jumlah penerima manfaatnya.",
      },
      {
        title: "Cantumkan skor bahasa resmi beserta tahun tes",
        body: "Tulis nama tes, skor, dan tahunnya. Pada ketentuan LPDP 2026, TOEFL ITP hanya tercantum untuk tujuan dalam negeri, sedangkan tujuan luar negeri memakai tes seperti IELTS atau TOEFL iBT. Cek lagi syarat di periode pendaftaranmu.",
      },
    ],
    faqs: [
      {
        q: "Apakah pendaftaran LPDP meminta unggah CV?",
        a: "Pada daftar dokumen resmi LPDP 2026 yang kami periksa (Beasiswa SHARE dan LPDP-UCD), CV tidak tercantum sebagai berkas unggahan. Profil diri diisi di formulir online. CV akademik tetap berguna sebagai bahan mengisi formulir, melamar ke kampus tujuan, dan meminta surat rekomendasi.",
      },
      {
        q: "Apakah CV Beasiswa LPDP boleh lebih dari 1 halaman?",
        a: "Boleh. Untuk CV akademik yang memuat publikasi, pengalaman riset, pengabdian, dan prestasi, panjang 1 sampai 2 halaman A4 masih sangat ideal.",
      },
      {
        q: "Apakah CV akademik harus dalam Bahasa Inggris?",
        a: "Ikuti permintaan kampus atau program yang kamu tuju. Untuk melamar ke kampus luar negeri, siapkan versi Bahasa Inggris. Untuk kampus dalam negeri, Bahasa Indonesia formal biasanya cukup. Jangan mencampur dua bahasa dalam satu CV.",
      },
      {
        q: "Apakah pengalaman kerja tetap dimasukkan di CV Beasiswa?",
        a: "Ya, masukkan pengalaman kerja profesional yang relevan dengan jurusan tujuan studi untuk memperkuat argumen rencana kontribusi setelah lulus.",
      },
    ],
    document: makeDoc({
      title: "CV Akademik Beasiswa LPDP",
      first: ["summary", "education", "projects"],
      target: "Kandidat Magister Kebijakan Publik · Peneliti Muda",
      templateSlug: "classic",
      font: "georgia",
      profile: {
        name: "Fajar Nugroho, S.Sos.",
        email: "fajar.nugroho@contoh.id",
        phone: "0811-0000-8899",
        location: "Semarang, Jawa Tengah",
        items: {
          links: [
            {
              title: "Google Scholar",
              detail: "",
              body: "https://scholar.google.com/citations?user=contoh",
              visible: true,
            },
            {
              title: "LinkedIn",
              detail: "",
              body: "https://linkedin.com/in/fajar-nugroho-contoh",
              visible: true,
            },
          ],
          summary: [
            {
              title: "",
              detail: "",
              body: "Lulusan S1 Administrasi Publik (Cumlaude, IPK 3.88/4.00) dan Asisten Peneliti kebijakan daerah dengan 2 publikasi jurnal terakreditasi Sinta 2. Aktif menginisiasi program literasi digital desa yang menjangkau 450+ pelaku UMKM.",
              visible: true,
            },
          ],
          education: [
            {
              title: "S1 Administrasi Publik (Cumlaude)",
              detail: "Universitas Diponegoro · 2020 - 2024 · IPK 3.88/4.00",
              body: "Skripsi: Evaluasi Digitalisasi Layanan Perizinan UMKM di Tingkat Kabupaten Jawa Tengah.",
              visible: true,
            },
          ],
          experience: [
            {
              title: "Asisten Peneliti Kebijakan Daerah",
              detail: "Pusat Studi Tata Kelola Publik · Semarang · Agu 2024 - Sekarang",
              body: "- Mengolah data survei dari 600 responden pemerintah daerah dan menyusun 3 policy brief rekomendasi layanan publik digital.\n- Mempresentasikan temuan riset pada forum diskusi bersama 4 dinas kabupaten di Jawa Tengah.",
              visible: true,
            },
          ],
          projects: [
            {
              title: "Publikasi Ilmiah (Penulis Utama)",
              detail: "Jurnal Kebijakan & Administrasi Publik (Sinta 2) · 2025",
              body: "Transformasi Layanan Perizinan Berbasis Risiko pada UMKM Daerah: Studi Empiris 2024.",
              visible: true,
            },
          ],
          organizations: [
            {
              title: "Inisiator & Koordinator Program",
              detail: "Gerakan Literasi Digital UMKM Desa · 2023 - Sekarang",
              body: "- Melatih 450+ pelaku usaha mikro di 6 desa dalam pendaftaran NIB online dan pencatatan keuangan sederhana.",
              visible: true,
            },
          ],
          languages: [
            {
              title: "Bahasa & Skor Tes",
              detail: "",
              body: "Bahasa Indonesia (Penutur Asli), Bahasa Inggris (IELTS Academic 7.0 - 2026).",
              visible: true,
            },
          ],
        },
      },
    }),
  },
  {
    slug: "driver-operasional-logistik",
    role: "Driver Operasional & Logistik (SIM B1/A)",
    category: "Operasional & Logistik",
    templateSlug: "classic",
    seoTitle: "Contoh CV ATS Driver & Logistik",
    seoDescription:
      "Contoh CV ATS rapi untuk Driver Operasional, Kurir Distribusi, dan Driver Truk SIM A/B1 lengkap dengan jenis armada, rute, surat jalan, dan K3.",
    headline: "Contoh CV ATS Driver Operasional & Logistik (SIM A / B1)",
    lead: "Format satu kolom tegas yang langsung menyorot jenis SIM aktif, penguasaan armada, ketepatan rute pengiriman, serta perawatan harian kendaraan.",
    targetKeywords: [
      "SIM A / SIM B1 Aktif",
      "Distribusi & Logistik",
      "Surat Jalan & Bongkar Muat",
      "Penguasaan Rute",
      "Perawatan Harian Armada",
      "Keselamatan Berkendara (K3)",
      "Armada Box / Niaga",
      "Ketepatan Ritase",
    ],
    recruiterTips: [
      {
        title: "Tulis jenis SIM aktif tepat di header CV",
        body: "HRD logistik langsung menyaring kepemilikan SIM A, B1, atau B2 Umum dalam 3 detik pertama. Taruh status SIM di baris kontak atas dan headline.",
      },
      {
        title: "Sebutkan jenis kendaraan yang biasa dikemudikan",
        body: "Jelaskan secara konkret apakah kamu terbiasa membawa mobil niaga, blind van, mobil box berpendingin, atau truk engkel/armroll.",
      },
      {
        title: "Tonjolkan ketertiban surat jalan & zero accident",
        body: "Cantumkan pengalaman bongkar muat, pengecekan oli/rem/ban harian, serta catatan pengiriman tepat waktu tanpa kendala keselamatan.",
      },
    ],
    faqs: [
      {
        q: "Apakah lulusan SMA/SMK atau Paket C bisa memakai format CV ATS ini?",
        a: "Sangat bisa. Cukup cantumkan pendidikan terakhir, pengalaman mengemudi di tiap perusahaan, dan bagian Kemampuan & Lisensi yang rapi.",
      },
      {
        q: "Perlukah mencantumkan foto formal pada CV Driver?",
        a: "Untuk lamaran operasional dan perusahaan lokal di Indonesia, foto formal 3:4 latar polos sangat disarankan agar HRD cepat mengenali kandidat saat panggilan tes mengemudi.",
      },
      {
        q: "Bagaimana jika pengalaman sebelumnya kerja serabutan atau kurir lepas?",
        a: "Tetap cantumkan sebagai Kurir Pengantaran / Driver Freelance dengan menuliskan wilayah rute, rata-rata paket per hari, dan ketepatan waktu antar.",
      },
    ],
    document: makeDoc({
      title: "Contoh CV Driver Operasional & Logistik",
      target: "Driver Operasional & Logistik (SIM B1)",
      templateSlug: "classic",
      font: "inter",
      profile: {
        name: "Budi Santoso",
        headline: "DRIVER OPERASIONAL & LOGISTIK (SIM B1)",
        email: "budi.driver@contoh.id",
        phone: "0812-3300-4455",
        location: "Sidoarjo, Jawa Timur",
        items: {
          links: [
            { title: "SIM B1 Aktif", detail: "", body: "", visible: true },
          ],
          summary: [
            {
              title: "",
              detail: "",
              body: "Pengemudi operasional pemegang **SIM B1** dengan **4 tahun pengalaman** di distribusi ritel dan logistik gudang area Jawa Timur. Terbiasa mengemudikan kendaraan niaga dan truk box secara aman, tertib surat jalan, serta teliti memeriksa kondisi harian armada.",
              visible: true,
            },
          ],
          experience: [
            {
              title: "Driver Distribusi",
              organization: "PT Sentosa Logistik Nusantara",
              detail: "Sidoarjo · 2023 - Sekarang",
              body: "Mengantarkan muatan ritel ke **18-25 titik toko** per hari lintas Surabaya, Sidoarjo, dan Gresik dengan ketepatan jadwal **98%**.\nMemastikan kesesuaian jumlah barang sesuai surat jalan serta melaksanakan pengecekan harian oli, rem, dan tekanan ban.",
              visible: true,
            },
            {
              title: "Driver Operasional",
              organization: "CV Maju Bersama",
              detail: "Surabaya · 2021 - 2023",
              body: "Menangani pengantaran unit barang konsumen dan dokumen perusahaan secara aman dengan catatan **nol kecelakaan kerja**.",
              visible: true,
            },
          ],
          education: [
            {
              title: "SMK Negeri 2 Sidoarjo",
              organization: "Teknik Kendaraan Ringan Otomotif",
              detail: "2018 - 2021",
              body: "",
              visible: true,
            },
          ],
          skills: [
            {
              title: "Lisensi & Armada",
              detail: "",
              body: "**SIM B1 (Aktif)**, Kendaraan Niaga Ringan, Mobil Box, Truk Engkel",
              visible: true,
            },
            {
              title: "Operasional & K3",
              detail: "",
              body: "Navigasi Rute Jawa Timur, Google Maps, Surat Jalan, Bongkar Muat, Perawatan Harian Armada, K3 Berkendara",
              visible: true,
            },
          ],
        },
      },
    }),
  },
  {
    slug: "accounting-finance-staff",
    role: "Staff Accounting & Finance",
    category: "Keuangan & Akuntansi",
    templateSlug: "classic",
    seoTitle: "Contoh CV ATS Staff Accounting & Finance",
    seoDescription:
      "Contoh CV ATS untuk Staff Accounting, Finance, dan Tax lengkap dengan keyword Accurate, jurnal akuntansi, rekonsiliasi bank, dan pelaporan pajak.",
    headline: "Contoh CV ATS Staff Accounting & Finance",
    lead: "Menonjolkan akurasi jurnal harian, rekonsiliasi bank, penguasaan software akuntansi (Accurate, Zahir, SAP), dan kepatuhan pelaporan pajak.",
    targetKeywords: [
      "Jurnal Umum & Buku Besar",
      "Rekonsiliasi Bank",
      "Laporan Keuangan (Neraca, Laba Rugi)",
      "Accurate / Zahir / Jurnal.id",
      "PPh 21 / PPh 23 / PPN (e-Faktur)",
      "Account Payable & Receivable",
      "Microsoft Excel (PivotTable, XLOOKUP)",
      "Brevet Pajak A & B",
    ],
    recruiterTips: [
      {
        title: "Cantumkan volume transaksi dan ketepatan closing",
        body: "HRD finance sangat menghargai bukti seperti menutup buku bulanan tepat H+3 atau mengelola rekonsiliasi 4 rekening bank operasional.",
      },
      {
        title: "Sebutkan software akuntansi & modul pajak",
        body: "Tulis jelas Accurate Online, SAP FI, e-Faktur, e-Bupot, serta sertifikasi Brevet A & B bila sudah dimiliki.",
      },
      {
        title: "Gunakan struktur 2 kolom pada Kemampuan",
        body: "Pisahkan Akuntansi & Pajak, Software Keuangan, dan Bahasa agar mudah dipindai mesin ATS perusahaan.",
      },
    ],
    faqs: [
      {
        q: "Apakah lulusan baru Akuntansi wajib punya Brevet Pajak di CV?",
        a: "Tidak wajib, namun mencantumkan Brevet A & B atau proyek penyusunan laporan keuangan UMKM saat kuliah menjadi nilai tambah besar.",
      },
      {
        q: "Bagaimana menulis pencapaian untuk posisi Finance yang pekerjaannya rutin?",
        a: "Fokus pada kecepatan closing laporan bulanan, jumlah invoice/vendor yang dikelola, penurunan selisih kas, dan ketepatan pelaporan pajak.",
      },
    ],
    document: makeDoc({
      title: "Contoh CV Staff Accounting & Finance",
      target: "Staff Accounting & Finance",
      templateSlug: "classic",
      font: "inter",
      profile: {
        name: "Siti Rahmawati, S.Ak.",
        headline: "ACCOUNTING & FINANCE STAFF",
        email: "siti.akuntansi@contoh.id",
        phone: "0813-4411-8899",
        location: "Bekasi, Jawa Barat",
        items: {
          summary: [
            {
              title: "",
              detail: "",
              body: "Lulusan S1 Akuntansi dengan **2 tahun pengalaman** mengelola jurnal transaksi harian, rekonsiliasi bank, account payable/receivable, serta pelaporan **PPN & PPh 21/23**. Mahir mengoperasikan **Accurate Online** dan Microsoft Excel untuk closing laporan bulanan tepat waktu.",
              visible: true,
            },
          ],
          experience: [
            {
              title: "Accounting & Finance Staff",
              organization: "PT Prima Distribusi Sejahtera",
              detail: "Bekasi · Jan 2024 - Sekarang",
              body: "Mencatat **300+ transaksi jurnal** bulanan dan melakukan rekonsiliasi **4 rekening bank** dengan tingkat selisih **0%**.\nMenyusun laporan laba rugi bulanan tepat **H+3** serta menyiapkan pelaporan **e-Faktur PPN** dan **e-Bupot PPh 23** tanpa keterlambatan.",
              visible: true,
            },
          ],
          education: [
            {
              title: "Universitas Negeri Jakarta",
              organization: "S1 Akuntansi | **IPK 3.76/4.00**",
              detail: "2019 - 2023",
              body: "",
              visible: true,
            },
          ],
          certificates: [
            {
              title: "Brevet Pajak A & B Terpadu",
              organization: "Ikatan Akuntan Indonesia (IAI)",
              detail: "2024",
              body: "",
              visible: true,
            },
          ],
          skills: [
            {
              title: "Akuntansi & Pajak",
              detail: "",
              body: "Jurnal Umum, Rekonsiliasi Bank, AP/AR, Laporan Keuangan PSAK, PPh 21/23, PPN",
              visible: true,
            },
            {
              title: "Software & Tools",
              detail: "",
              body: "Accurate Online, Jurnal.id, e-Faktur, e-Bupot, Microsoft Excel (PivotTable, VLOOKUP, XLOOKUP)",
              visible: true,
            },
          ],
        },
      },
    }),
  },
  {
    slug: "data-analyst-python-sql",
    role: "Data Analyst & Business Intelligence",
    category: "Teknologi & Data",
    templateSlug: "modern",
    seoTitle: "Contoh CV ATS Data Analyst SQL & Python",
    seoDescription:
      "Contoh CV ATS Data Analyst & BI lengkap dengan proyek portofolio GitHub, query SQL, Python Pandas, Power BI/Tableau, dan dampak bisnis terukur.",
    headline: "Contoh CV ATS Data Analyst & Business Intelligence",
    lead: "Format ringkas berbasis proyek dan dampak bisnis yang menonjolkan penguasaan SQL, Python, Excel, serta visualisasi dashboard Power BI atau Tableau.",
    targetKeywords: [
      "SQL (PostgreSQL, MySQL, BigQuery)",
      "Python (Pandas, NumPy, Scikit-Learn)",
      "Power BI / Tableau / Looker Studio",
      "Data Cleaning & Exploratory Analysis",
      "KPI Dashboard & Reporting",
      "A/B Testing & Cohort Analysis",
      "Microsoft Excel",
      "GitHub Portfolio",
    ],
    recruiterTips: [
      {
        title: "Hubungkan analisis data dengan keputusan bisnis",
        body: "Jangan berhenti di membuat dashboard. Tulis siapa penggunanya dan dampak yang muncul, misalnya menghemat 5 jam rekap mingguan tim sales.",
      },
      {
        title: "Sertakan link GitHub atau Tableau Public",
        body: "Perekrut data ingin melihat langsung query SQL, notebook Python, dan desain dashboard yang pernah kamu buat.",
      },
      {
        title: "Tulis alat bersama kegunaannya",
        body: "Daftar seperti SQL, Python, Power BI belum menunjukkan kemampuan. Tambahkan pemakaiannya, misalnya SQL untuk menggabungkan tabel transaksi dan pelanggan, atau Pandas untuk membersihkan data ganda.",
      },
    ],
    faqs: [
      {
        q: "Apakah proyek kuliah atau Kaggle boleh masuk ke CV Data Analyst?",
        a: "Boleh sekali, terutama bagi mahasiswa magang atau career switcher. Pastikan proyek memakai dataset nyata, pertanyaan bisnis jelas, dan link repositori aktif.",
      },
      {
        q: "Bagaimana menulis CV Data Analyst jika belum punya pengalaman kerja?",
        a: "Dahulukan bagian proyek. Untuk tiap proyek, tulis pertanyaan yang ingin dijawab, sumber dan jumlah data, alat yang dipakai, lalu temuan utamanya. Dua proyek yang bisa kamu jelaskan saat wawancara lebih berguna daripada banyak proyek hasil menyalin tutorial.",
      },
      {
        q: "Apakah boleh mencantumkan angka dari data perusahaan lama?",
        a: "Hati-hati dengan data rahasia. Pakai persentase atau kisaran yang memang boleh dibagikan, dan jangan menampilkan nama klien, data pelanggan, atau tangkapan layar dashboard internal tanpa izin.",
      },
    ],
    document: makeDoc({
      title: "Contoh CV Data Analyst & BI",
      target: "Data Analyst",
      templateSlug: "modern",
      font: "inter",
      profile: {
        name: "Raka Mahendra",
        headline: "DATA ANALYST | SQL, PYTHON & BUSINESS INTELLIGENCE",
        email: "raka.data@contoh.id",
        phone: "0857-2200-3344",
        location: "Yogyakarta, Indonesia",
        items: {
          links: [
            { title: "GitHub", detail: "", body: "https://github.com/rakadata", visible: true },
            { title: "LinkedIn", detail: "", body: "https://linkedin.com/in/rakamahendra", visible: true },
          ],
          summary: [
            {
              title: "",
              detail: "",
              body: "Data Analyst berpengalaman mengolah dataset operasional dan penjualan menggunakan **SQL**, **Python (Pandas)**, serta membangun dashboard interaktif di **Power BI** dan **Looker Studio** untuk membantu tim manajemen mengambil keputusan berbasis data.",
              visible: true,
            },
          ],
          experience: [
            {
              title: "Junior Data Analyst",
              organization: "PT Cakra Niaga Digital",
              detail: "Yogyakarta · Jul 2024 - Sekarang",
              body: "Membangun **6 dashboard KPI** penjualan dan stok di **Power BI** yang memangkas waktu pelaporan mingguan tim operasional sebesar **65%**.\nMenganalisis pola retensi **120.000+ transaksi** pelanggan dengan SQL & Python untuk mendukung kampanye promo yang menaikkan repeat order **14%**.",
              visible: true,
            },
          ],
          projects: [
            {
              title: "Lead Analyst",
              organization: "Analisis Churn Pelanggan E-Commerce",
              detail: "2025",
              linkLabel: "GitHub",
              linkUrl: "https://github.com/rakadata/churn-analysis",
              body: "Membersihkan **50.000 baris data** transaksi memakai Python Pandas dan menyusun segmentasi RFM untuk memprioritaskan 3 segmen pelanggan utama.",
              visible: true,
            },
          ],
          education: [
            {
              title: "Universitas Gadjah Mada",
              organization: "S1 Statistika | **IPK 3.71/4.00**",
              detail: "2020 - 2024",
              body: "",
              visible: true,
            },
          ],
          skills: [
            {
              title: "Data & Pemrograman",
              detail: "",
              body: "SQL (PostgreSQL, BigQuery), Python (Pandas, NumPy, Matplotlib), Microsoft Excel",
              visible: true,
            },
            {
              title: "Visualisasi & BI",
              detail: "",
              body: "Power BI, Tableau, Looker Studio, Cohort & RFM Analysis, Data Storytelling",
              visible: true,
            },
          ],
        },
      },
    }),
  },
  {
    slug: "kasir-pramuniaga-ritel",
    role: "Kasir, Pramuniaga & Crew Store Ritel",
    category: "Ritel & F&B",
    templateSlug: "starter",
    seoTitle: "Contoh CV ATS Kasir & Pramuniaga",
    seoDescription:
      "Contoh CV ATS 1 halaman untuk Kasir, Pramuniaga, Barista, dan Crew Store minimarket/ritel lengkap dengan mesin POS, stock opname, dan pelayanan pelanggan.",
    headline: "Contoh CV ATS Kasir, Pramuniaga & Crew Store",
    lead: "Struktur 1 halaman ramah lulusan SMA/SMK yang menonjolkan ketelitian transaksi mesin POS, stock opname, pencapaian target penjualan, dan kesiapan kerja shift.",
    targetKeywords: [
      "Mesin Kasir / POS",
      "Transaksi Tunai, QRIS & EDC",
      "Stock Opname & FIFO/FEFO",
      "Pelayanan Pelanggan (Service Excellence)",
      "Upselling & Target Penjualan",
      "Display & Kebersihan Toko",
      "Kerja Shift & Akhir Pekan",
    ],
    recruiterTips: [
      {
        title: "Tegaskan ketelitian tutup kasir (zero selisih)",
        body: "Pemilik gerai dan HRD ritel mencari kasir yang jujur dan teliti. Sebutkan pengalaman menangani tunai, QRIS, dan EDC tanpa selisih kas.",
      },
      {
        title: "Cantumkan kesiapan sistem kerja shift",
        body: "Menyebutkan siap bekerja shift dan akhir pekan secara eksplisit di bagian Tentang Saya mempercepat panggilan wawancara.",
      },
      {
        title: "Tulis jenis toko dan tugas harianmu",
        body: "Minimarket, toko pakaian, dan kedai kopi punya tugas yang berbeda. Sebutkan jenis tokonya, perkiraan jumlah transaksi per shift, dan tugas lain seperti menata display, menerima barang, atau stock opname.",
      },
    ],
    faqs: [
      {
        q: "Bagaimana jika baru lulus SMA/SMK dan belum pernah jadi kasir?",
        a: "Masukkan pengalaman PKL/magang sekolah, membantu usaha keluarga, atau panitia bazar yang melibatkan pencatatan uang dan pelayanan pembeli.",
      },
      {
        q: "Apakah CV kasir perlu mencantumkan foto?",
        a: "Ikuti permintaan di lowongan. Jika foto diminta, pakai foto formal terbaru dengan latar polos. Jika tidak disebutkan, CV tanpa foto tetap boleh dan memberi ruang lebih untuk pengalaman.",
      },
      {
        q: "Bagaimana jika pernah ada selisih kas?",
        a: "Jangan menulis tanpa selisih kalau kenyataannya tidak begitu, karena perusahaan bisa mengecek ke tempat kerja lama. Tulis hal yang benar, misalnya terbiasa menghitung ulang kas dan membuat laporan tutup kasir setiap akhir shift.",
      },
    ],
    document: makeDoc({
      title: "Contoh CV Kasir & Pramuniaga Ritel",
      target: "Kasir & Pramuniaga Store",
      templateSlug: "starter",
      font: "inter",
      profile: {
        name: "Dewi Lestari",
        headline: "KASIR & PRAMUNIAGA RITEL",
        email: "dewi.ritel@contoh.id",
        phone: "0821-7788-1122",
        location: "Malang, Jawa Timur",
        items: {
          summary: [
            {
              title: "",
              detail: "",
              body: "Lulusan SMK Pemasaran yang ramah, jujur, dan teliti dengan pengalaman mengoperasikan **mesin kasir POS**, transaksi tunai/QRIS/EDC, serta **stock opname** barang ritel. Siap bekerja dengan sistem shift dan target pelayanan toko.",
              visible: true,
            },
          ],
          education: [
            {
              title: "SMK Negeri 1 Malang",
              organization: "Bisnis Daring & Pemasaran | Nilai Rata-Rata 88/100",
              detail: "2021 - 2024",
              body: "",
              visible: true,
            },
          ],
          experience: [
            {
              title: "Kasir & Pramuniaga",
              organization: "Toko Swalayan Harapan Baru",
              detail: "Malang · Jul 2024 - Sekarang",
              body: "Melayani **150+ transaksi pelanggan** per shift menggunakan mesin POS (tunai, QRIS, debit) dengan akurasi tutup kas **100% tanpa selisih**.\nMelakukan penataan rak display metode **FEFO** dan pengecekan stok harian untuk menekan barang kedaluwarsa sebesar **40%**.",
              visible: true,
            },
          ],
          skills: [
            {
              title: "Operasional Toko",
              detail: "",
              body: "Mesin Kasir POS, Transaksi QRIS/EDC, Stock Opname, Display FIFO/FEFO, Rekap Penjualan Harian",
              visible: true,
            },
            {
              title: "Pelayanan & Sikap",
              detail: "",
              body: "Komunikasi Ramah, Upselling Produk, Kejujuran Tinggi, Siap Kerja Shift & Tim",
              visible: true,
            },
          ],
        },
      },
    }),
  },
  {
    slug: "operator-produksi-pabrik",
    role: "Operator Produksi & Quality Control (SMK/SMA)",
    category: "Manufaktur & Pabrik",
    templateSlug: "classic",
    seoTitle: "Contoh CV ATS Operator Produksi & QC",
    seoDescription:
      "Contoh CV ATS 1 halaman untuk Operator Produksi, Gudang, dan QC Pabrik lulusan SMK/SMA lengkap dengan standar 5R, K3, SOP mesin, dan target output.",
    headline: "Contoh CV ATS Operator Produksi & Quality Control",
    lead: "Dirancang khusus untuk lamaran manufaktur dan kawasan industri: menonjolkan ketepatan target output, kepatuhan K3 & 5R, serta ketelitian inspeksi QC.",
    targetKeywords: [
      "Pengoperasian Mesin Produksi",
      "Quality Control (QC) & Inspeksi",
      "Standar 5R (Ringkas, Rapi, Resik, Rawat, Rajin)",
      "Keselamatan Kerja (K3)",
      "SOP Manufaktur & Target Output",
      "Packing & Pengecekan Defect",
      "Kerja Shift",
    ],
    recruiterTips: [
      {
        title: "Sebutkan target harian dan penurunan defect",
        body: "HRD pabrik menyukai kandidat yang terbiasa bekerja dengan target unit per shift dan paham pentingnya menekan produk cacat (NG).",
      },
      {
        title: "Tulis pemahaman 5R dan K3 secara jelas",
        body: "Dua kata kunci ini hampir selalu muncul di sistem penyaringan pelamar manufaktur otomotif, makanan, dan elektronik.",
      },
      {
        title: "Sebutkan mesin dan alat ukur yang pernah dipakai",
        body: "Tulis nama atau jenis mesinnya, misalnya mesin bubut, injection molding, atau conveyor, beserta alat ukur seperti jangka sorong dan mikrometer. Bedakan yang sudah bisa dioperasikan sendiri dan yang baru dipelajari saat PKL.",
      },
    ],
    faqs: [
      {
        q: "Apakah tinggi badan dan status kesehatan perlu ditulis di CV Operator Produksi?",
        a: "Hanya jika lowongan pabrik secara eksplisit memintanya. Jika tidak diminta, cukup fokus pada pengalaman mesin, PKL SMK, K3, dan kesiapan shift.",
      },
      {
        q: "Bagaimana menulis CV operator produksi untuk lulusan SMK tanpa pengalaman kerja?",
        a: "Pakai pengalaman PKL dan praktik bengkel. Tulis nama perusahaan atau bengkelnya, lama PKL, mesin yang dipakai, dan tugas harianmu, misalnya memeriksa ukuran benda kerja atau mengemas produk.",
      },
      {
        q: "Apakah sertifikat pelatihan perlu dicantumkan?",
        a: "Cantumkan yang relevan dengan posisinya, misalnya pelatihan K3, forklift, atau pengelasan, lengkap dengan penyelenggara dan tahunnya. Jika sertifikat atau lisensi punya masa berlaku, pastikan masih aktif.",
      },
    ],
    document: makeDoc({
      title: "Contoh CV Operator Produksi & QC",
      target: "Operator Produksi & Quality Control",
      templateSlug: "classic",
      font: "inter",
      profile: {
        name: "Agus Pratama",
        headline: "OPERATOR PRODUKSI & QUALITY CONTROL",
        email: "agus.produksi@contoh.id",
        phone: "0852-9900-1188",
        location: "Karawang, Jawa Barat",
        items: {
          summary: [
            {
              title: "",
              detail: "",
              body: "Lulusan SMK Teknik Pemesinan dengan pengalaman **2 tahun** di lini produksi dan inspeksi **Quality Control**. Disiplin menerapkan **SOP, K3, dan budaya 5R**, terbiasa mencapai target output shift, serta teliti memeriksa standar kualitas produk.",
              visible: true,
            },
          ],
          experience: [
            {
              title: "Operator Produksi & QC Inline",
              organization: "PT Karya Komponen Industri",
              detail: "Karawang · 2024 - Sekarang",
              body: "Mengoperasikan mesin perakitan komponen sesuai SOP dengan pencapaian rata-rata **1.200 unit/shift** (target 100% tercapai).\nMelaksanakan pengecekan kualitas visual dan dimensi alat ukur jangka sorong untuk menjaga rasio produk cacat (NG) di bawah **0.5%**.",
              visible: true,
            },
          ],
          education: [
            {
              title: "SMK Negeri 1 Karawang",
              organization: "Teknik Pemesinan",
              detail: "2020 - 2023",
              body: "",
              visible: true,
            },
          ],
          skills: [
            {
              title: "Produksi & QC",
              detail: "",
              body: "Pengoperasian Mesin Produksi, Inspeksi Visual & Jangka Sorong, Pemilahan OK/NG, Packing",
              visible: true,
            },
            {
              title: "Standar Kerja",
              detail: "",
              body: "Kepatuhan SOP, Budaya 5R/5S, Keselamatan Kerja (K3), Disiplin Waktu, Siap Kerja 3 Shift",
              visible: true,
            },
          ],
        },
      },
    }),
  },
  {
    slug: "ui-ux-product-designer",
    role: "UI/UX & Product Designer",
    category: "Desain & Produk",
    templateSlug: "modern",
    seoTitle: "Contoh CV ATS UI/UX & Product Designer",
    seoDescription:
      "Contoh CV ATS UI/UX & Product Designer lengkap dengan link portofolio Figma, design system, usability testing, dan metrik konversi.",
    headline: "Contoh CV ATS UI/UX & Product Designer",
    lead: "Buktinya CV desainer tidak harus penuh grafik rumit. Gunakan layout satu kolom ATS yang rapi dengan tautan portofolio aktif dan hasil riset pengguna yang terukur.",
    targetKeywords: [
      "Figma & Auto Layout",
      "Design System & Component Library",
      "User Research & Usability Testing",
      "Wireframing & Interactive Prototyping",
      "Information Architecture",
      "Design Handoff (Developer Collaboration)",
      "Conversion & Onboarding Optimization",
    ],
    recruiterTips: [
      {
        title: "Pisahkan CV ATS dari deck portofolio visual",
        body: "Biarkan CV tetap bersih satu kolom agar lolos screening ATS, lalu arahkan perekrut ke studi kasus visual melalui tautan Behance, Notion, atau website portofolio di header.",
      },
      {
        title: "Ukur dampak desain dengan angka produk",
        body: "Contoh kuat: menyederhanakan alur checkout dari 5 langkah menjadi 3 langkah dan menaikkan tingkat penyelesaian pesanan 22%.",
      },
      {
        title: "Jelaskan peranmu di setiap proyek",
        body: "Desain produk biasanya dikerjakan bersama. Tulis bagian yang benar-benar kamu pegang, misalnya riset pengguna, wireframe, atau design system, serta dengan siapa kamu bekerja.",
      },
    ],
    faqs: [
      {
        q: "Apakah UI/UX Designer lebih baik pakai CV kreatif 2 kolom atau CV ATS?",
        a: "Gunakan CV ATS 1 kolom saat melamar lewat portal lowongan (LinkedIn, Kalibrr, Glints, Workday) agar teks terbaca 100%, sambil melampirkan link portofolio studi kasus yang kuat.",
      },
      {
        q: "Berapa studi kasus yang sebaiknya ada di portofolio?",
        a: "Tidak ada jumlah wajib. Pilih beberapa yang paling dekat dengan posisi yang dilamar, lalu jelaskan masalah, proses, keputusan desain, dan hasilnya. Tautkan yang terkuat langsung dari CV.",
      },
      {
        q: "Bagaimana jika proyek desain belum punya angka hasil?",
        a: "Pakai bukti lain yang jujur, seperti jumlah peserta uji coba, masalah yang ditemukan, dan perubahan yang dibuat setelahnya. Untuk proyek latihan, tulis jelas bahwa itu studi kasus pribadi.",
      },
    ],
    document: makeDoc({
      title: "Contoh CV UI/UX & Product Designer",
      target: "UI/UX & Product Designer",
      templateSlug: "modern",
      font: "inter",
      profile: {
        name: "Alya Kusuma",
        headline: "UI/UX & PRODUCT DESIGNER",
        email: "alya.design@contoh.id",
        phone: "0812-6677-9900",
        location: "Bandung, Jawa Barat",
        items: {
          links: [
            { title: "Portofolio", detail: "", body: "https://alyadesign.example.com", visible: true },
            { title: "LinkedIn", detail: "", body: "https://linkedin.com/in/alyakusuma", visible: true },
          ],
          summary: [
            {
              title: "",
              detail: "",
              body: "Product & UI/UX Designer dengan pengalaman merancang aplikasi web dan mobile berbasis riset pengguna. Mahir menyusun **Design System di Figma**, melakukan **Usability Testing**, dan berkolaborasi erat dengan tim Frontend untuk meningkatkan kemudahan penggunaan produk.",
              visible: true,
            },
          ],
          experience: [
            {
              title: "UI/UX Designer",
              organization: "Studio Digital Nusantara",
              detail: "Bandung · Feb 2024 - Sekarang",
              body: "Merancang ulang alur onboarding aplikasi edukasi dan memangkas drop-off pendaftaran sebesar **26%** berdasarkan uji coba ke **14 pengguna**.\nMembangun pustaka **45+ komponen UI** terstandar di Figma (Auto Layout & Tokens) yang mempercepat handoff ke developer sebesar **35%**.",
              visible: true,
            },
          ],
          projects: [
            {
              title: "Lead Product Designer",
              organization: "KlinikGo (Studi Kasus Booking Antrean)",
              detail: "2025",
              linkLabel: "Studi Kasus",
              linkUrl: "https://alyadesign.example.com/klinikgo",
              body: "Merancang **18 layar** alur pemesanan antrean klinik yang menyelesaikan tugas booking pengguna rata-rata dalam **42 detik**.",
              visible: true,
            },
          ],
          education: [
            {
              title: "Institut Teknologi Bandung",
              organization: "S1 Desain Komunikasi Visual | **IPK 3.80/4.00**",
              detail: "2020 - 2024",
              body: "",
              visible: true,
            },
          ],
          skills: [
            {
              title: "UI/UX & Riset",
              detail: "",
              body: "Wireframing, Prototyping, User Flow, Usability Testing, Design System, Accessibility (WCAG)",
              visible: true,
            },
            {
              title: "Tools & Kolaborasi",
              detail: "",
              body: "Figma, FigJam, Maze, Notion, Jira, Dasar HTML/CSS untuk Developer Handoff",
              visible: true,
            },
          ],
        },
      },
    }),
  },
];

export function getCvRoleExample(slug: string): CvRoleExample | undefined {
  return CV_ROLE_EXAMPLES.find((item) => item.slug === slug);
}
