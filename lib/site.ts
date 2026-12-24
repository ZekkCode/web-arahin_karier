export const siteName = "Arahin Karier";
export const siteTitle = "Arahin Karier · Editor CV ATS Gratis & Jasa CV Rp10.000";
export const brandRootUrl = "https://arahin.biz.id";
export const siteUrl = "https://karier.arahin.biz.id";
export const legacySiteUrls = [
  "https://arahin-karier.zakariamp.id",
] as const;
/** Pendiri. `@id` sama dengan node Person di situs portofolio agar mesin pencari mengenali satu orang. */
export const founder = {
  name: "Zakaria Mujur Prasetyo",
  url: "https://www.zakariamp.my.id",
  jsonLd: {
    "@type": "Person",
    "@id": "https://www.zakariamp.my.id/#person",
    name: "Zakaria Mujur Prasetyo",
    jobTitle: "Founder & CEO",
    url: "https://www.zakariamp.my.id",
  },
} as const;
export const siteDescription =
  "Buat CV ATS dan surat lamaran sendiri dengan 2 ekspor PDF A4 gratis, atau pesan Jasa CV, review CV, dan LinkedIn mulai Rp10.000 dengan kode lacak.";

/**
 * Bukti sosial di halaman publik. Biarkan `false` sampai ada chat asli dan izin klien.
 * Data di CMS tidak dihapus, hanya tidak ditampilkan.
 */
export const socialProof = {
  testimonials: false,
  companyLogos: false,
} as const;
