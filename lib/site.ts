export const siteName = "Arahin Karier";
export const siteTitle = "Arahin Karier · Editor CV ATS Gratis & Jasa CV Rp10.000";
export const brandRootUrl = "https://arahin.biz.id";
export const siteUrl = "https://karier.arahin.biz.id";
export const legacySiteUrls = [
  "https://arahin-karier.zakariamp.id",
] as const;
/** Pengelola. Jabatan pendiri sengaja tidak ditulis di teks publik. `@id` sama dengan node Person di situs portofolio agar mesin pencari mengenali satu orang. */
export const manager = {
  name: "Zakaria Mujur Prasetyo",
  url: "https://www.zakariamp.my.id",
  jsonLd: {
    "@type": "Person",
    "@id": "https://www.zakariamp.my.id/#person",
    name: "Zakaria Mujur Prasetyo",
    jobTitle: "UI/UX Designer & Frontend Developer",
    url: "https://www.zakariamp.my.id",
  },
} as const;
export const siteDescription =
  "Buat CV ATS dan surat lamaran sendiri dengan 2 ekspor PDF A4 gratis, atau pesan Jasa CV mulai Rp10.000 dan rebranding LinkedIn mulai Rp20.000.";

/**
 * Bukti sosial di halaman publik. Biarkan `false` sampai ada chat asli dan izin klien.
 * Data di CMS tidak dihapus, hanya tidak ditampilkan.
 */
export const socialProof = {
  testimonials: false,
  companyLogos: false,
} as const;
