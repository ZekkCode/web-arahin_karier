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
}: {
  title: string;
  target: string;
  templateSlug: "classic" | "starter" | "modern";
  font: DocumentData["font"];
  profile: Omit<Profile, "order">;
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
      order: [...entries],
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
    role: "Magang BUMN & MBKM",
    category: "Magang & Mahasiswa",
    templateSlug: "classic",
    seoTitle: "Contoh CV ATS Magang BUMN & MBKM",
    seoDescription:
      "Contoh CV ATS mahasiswa untuk seleksi Magang BUMN (FHCI/MAGENTA) dan MSIB MBKM lengkap dengan prestasi akademik, organisasi, dan proyek kampus.",
    headline: "Contoh CV ATS Magang BUMN & MBKM",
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
        body: "Untuk seleksi mahasiswa magang BUMN dan MBKM, tim seleksi memverifikasi semester aktif, jurusan, dan IPK sebagai syarat utama pertama.",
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
        q: "Semester berapa mahasiswa biasanya mulai melamar Magang BUMN atau MBKM?",
        a: "Mayoritas program membuka seleksi mulai semester 5 hingga semester 7. Pastikan mencantumkan semester aktif atau perkiraan tahun lulus di bagian Pendidikan.",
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
      title: "CV ATS Magang BUMN & MBKM",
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
      "Contoh CV akademik untuk pendaftaran Beasiswa LPDP, IISMA, dan studi lanjut lengkap dengan publikasi ilmiah, riset, kontribusi sosial, dan skor IELTS.",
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
        body: "Tulis skor IELTS, TOEFL iBT, atau TOEFL ITP beserta tahun berlaku agar reviewer langsung memastikan kelayakan syarat bahasa.",
      },
    ],
    faqs: [
      {
        q: "Apakah CV Beasiswa LPDP boleh lebih dari 1 halaman?",
        a: "Boleh. Untuk CV akademik yang memuat publikasi, pengalaman riset, pengabdian, dan prestasi, panjang 1 sampai 2 halaman A4 masih sangat ideal.",
      },
      {
        q: "Apakah CV LPDP harus dalam Bahasa Inggris?",
        a: "Untuk tujuan kampus luar negeri, wajib Bahasa Inggris. Untuk tujuan dalam negeri, Bahasa Indonesia formal atau Inggris sama-sama diterima selama konsisten.",
      },
      {
        q: "Apakah pengalaman kerja tetap dimasukkan di CV Beasiswa?",
        a: "Ya, masukkan pengalaman kerja profesional yang relevan dengan jurusan tujuan studi untuk memperkuat argumen rencana kontribusi setelah lulus.",
      },
    ],
    document: makeDoc({
      title: "CV Akademik Beasiswa LPDP",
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
];

export function getCvRoleExample(slug: string): CvRoleExample | undefined {
  return CV_ROLE_EXAMPLES.find((item) => item.slug === slug);
}
