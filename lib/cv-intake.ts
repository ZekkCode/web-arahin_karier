import { z } from "zod";
import {
  blankProfile,
  defaultTemplates,
  entries,
  type DocumentData,
  type Item,
  type Template,
} from "./model";
import { maskClientName, type PublicOrderTracking, type TrackingStage } from "./vouchers";

const GIBBERISH_WORDS = new Set([
  "asdf",
  "asdfg",
  "asdfgh",
  "qwerty",
  "zxcv",
  "zxcvb",
  "hjkl",
  "test",
  "testing",
  "tes",
  "tess",
  "coba",
  "cobaa",
  "blabla",
  "bla",
  "asal",
  "ngasal",
  "random",
  "apaaja",
  "terserah",
  "bebas",
  "abc",
  "abcd",
  "abcde",
  "xyz",
  "xxx",
  "yyy",
  "zzz",
]);

export function looksLikeGibberish(raw: string): boolean {
  const clean = raw.trim().toLowerCase();
  if (!clean) return false;
  // 5+ identical consecutive characters (e.g. "aaaaa", "11111", "-----")
  if (/(.)\1{4,}/.test(clean)) return true;
  const compact = clean.replace(/[^a-z0-9]/g, "");
  if (!compact) return true;
  if (GIBBERISH_WORDS.has(compact)) return true;
  // Repeated 2-char pattern like "abababab" or "hahahaha"
  if (compact.length >= 6 && /^(.{1,2})\1{3,}$/.test(compact)) return true;
  return false;
}

export function isValidWhatsAppPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return false;
  // Reject all identical digits (e.g. 0000000000 or 8888888888) or repeated tail (08111111111)
  if (/^(\d)\1+$/.test(digits)) return false;
  if (/^(?:08|628)(\d)\1{6,}$/.test(digits)) return false;
  // Indonesian mobile (08 / 628) or international E.164 with '+'
  if (/^(08|628)\d{8,13}$/.test(digits)) return true;
  if (raw.trim().startsWith("+") && digits.length >= 10) return true;
  return false;
}

export function isValidOptionalUrl(raw: string, requiredHost?: string): boolean {
  const val = raw.trim();
  if (!val) return true;
  const candidate = /^https?:\/\//i.test(val) ? val : `https://${val}`;
  try {
    const parsed = new URL(candidate);
    if (!parsed.hostname.includes(".")) return false;
    if (requiredHost && !parsed.hostname.toLowerCase().includes(requiredHost)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function isValidPersonName(raw: string): boolean {
  const clean = raw.trim();
  if (clean.length < 3) return false;
  // Reject digits inside a person's name or gibberish strings
  if (/\d/.test(clean)) return false;
  if (!/[a-zA-Z]/.test(clean)) return false;
  if (looksLikeGibberish(clean)) return false;
  return true;
}

export function isValidGpaOrScore(raw: string): boolean {
  const clean = raw.trim();
  if (!clean) return true;
  const match = clean.match(/(\d+(?:[.,]\d+)?)/);
  if (!match) return false;
  const num = Number(match[1].replace(",", "."));
  return Number.isFinite(num) && num > 0 && num <= 100;
}

export const intakeEducationSchema = z.object({
  institution: z.string().trim().max(180).default(""),
  major: z.string().trim().max(180).default(""),
  period: z.string().trim().max(80).default(""),
  gpa: z.string().trim().max(60).default(""),
  focus: z.string().trim().max(400).default(""),
  achievements: z.string().trim().max(400).default(""),
});

export const intakeExperienceSchema = z.object({
  kind: z.string().trim().max(60).default("Full-time"),
  role: z.string().trim().max(160).default(""),
  company: z.string().trim().max(180).default(""),
  location: z.string().trim().max(120).default(""),
  period: z.string().trim().max(80).default(""),
  point1: z.string().trim().max(500).default(""),
  point2: z.string().trim().max(500).default(""),
  pointOptional: z.string().trim().max(500).default(""),
  duties: z.string().trim().max(1200).default(""),
  metrics: z.string().trim().max(1000).default(""),
  tools: z.string().trim().max(300).default(""),
});

export const intakeProjectSchema = z.object({
  name: z.string().trim().max(180).default(""),
  role: z.string().trim().max(140).default(""),
  period: z.string().trim().max(80).default(""),
  link: z.string().trim().max(300).default(""),
  description: z.string().trim().max(1200).default(""),
  tools: z.string().trim().max(300).default(""),
  impact: z.string().trim().max(800).default(""),
});

export const intakeOrganizationSchema = z.object({
  role: z.string().trim().max(160).default(""),
  organization: z.string().trim().max(180).default(""),
  period: z.string().trim().max(80).default(""),
  duties: z.string().trim().max(1000).default(""),
  impact: z.string().trim().max(800).default(""),
});

export const LINKEDIN_STATUS_OPTIONS = [
  "Sudah punya akun",
  "Belum punya akun",
] as const;

export const LINKEDIN_GOAL_OPTIONS = [
  "Cari kerja",
  "Cari klien / proyek",
  "Personal branding",
] as const;

export const LINKEDIN_SECTION_OPTIONS = [
  "Headline",
  "Tentang (About)",
  "Pengalaman",
  "Keahlian (Skills)",
] as const;

export const cvIntakeSchema = z.object({
  mode: z.enum(["quick", "full"]).default("full"),
  serviceProduct: z.enum(["cv", "bundle", "review", "linkedin"]).default("bundle"),
  // A. Target Karier & Konfigurasi CV
  purpose: z.string().trim().min(1).max(120),
  targetRole: z.string().trim().min(2).max(180),
  altRole: z.string().trim().max(180).default(""),
  industry: z.string().trim().max(180).default(""),
  jobDescription: z.string().trim().max(5000).default(""),
  cvLanguage: z.enum(["Indonesia", "Inggris", "Keduanya (ID + EN)"]).default("Indonesia"),
  targetPages: z.string().trim().max(80).default("Serahkan ke tim"),
  includePhoto: z.enum(["Ya, saya kirim fotonya", "Tanpa foto"]).default("Tanpa foto"),

  // B. Identitas & Tautan Profesional
  fullName: z.string().trim().min(2).max(160),
  headline: z.string().trim().max(200).default(""),
  phone: z.string().trim().min(8).max(40),
  email: z.string().trim().email().max(160),
  // Wajib untuk CV dan surat lamaran saja (lihat superRefine).
  domicile: z.string().trim().max(160).default(""),
  linkedinUrl: z.string().trim().max(300).default(""),
  portfolioUrl: z.string().trim().max(300).default(""),
  oldCvLink: z.string().trim().max(500).default(""),

  // C. Profil Singkat
  currentStatus: z.string().trim().max(500).default(""),
  topStrengths: z.string().trim().max(500).default(""),
  careerFocus: z.string().trim().max(500).default(""),
  summaryStyle: z
    .enum(["Naratif bersih tanpa angka", "Padat dengan highlight pencapaian"])
    .default("Padat dengan highlight pencapaian"),

  // D. Pendidikan
  educations: z.array(intakeEducationSchema).max(5).default([]),

  // E. Pengalaman
  experiences: z.array(intakeExperienceSchema).max(8).default([]),

  // F. Proyek Unggulan
  projects: z.array(intakeProjectSchema).max(8).default([]),

  // G. Organisasi, Kepanitiaan & Volunteer
  organizations: z.array(intakeOrganizationSchema).max(8).default([]),

  // H. Program Duta / Ambassador / Asisten / Mentoring
  ambassadorProgram: z.string().trim().max(240).default(""),
  ambassadorYearLink: z.string().trim().max(240).default(""),
  ambassadorImpact: z.string().trim().max(800).default(""),

  // I. Prestasi & Penghargaan
  achievements: z.string().trim().max(2000).default(""),

  // J. Publikasi / Karya Ilmiah / HKI
  publicationRole: z.string().trim().max(120).default(""),
  publicationTitle: z.string().trim().max(300).default(""),
  publicationVenue: z.string().trim().max(300).default(""),
  publicationDate: z.string().trim().max(80).default(""),
  publicationLink: z.string().trim().max(300).default(""),

  // K. Kemampuan & Bahasa
  hardSkills: z.string().trim().max(1000).default(""),
  softwareTools: z.string().trim().max(1000).default(""),
  softSkills: z.string().trim().max(600).default(""),
  languages: z.string().trim().max(600).default(""),

  // L. Sertifikasi, Lisensi & Pelatihan
  certifications: z.string().trim().max(2000).default(""),

  // M. Referensi
  references: z.string().trim().max(800).default(""),

  // N. Catatan Khusus & Checklist Lampiran
  specialNotes: z.string().trim().max(1500).default(""),
  deadline: z.string().trim().max(100).default(""),
  attachments: z.array(z.string().trim().max(120)).max(10).default([]),

  // Khusus Rebranding LinkedIn
  linkedinStatus: z.enum(LINKEDIN_STATUS_OPTIONS).default("Sudah punya akun"),
  linkedinGoal: z.string().trim().max(120).default("Cari kerja"),
  linkedinSections: z.array(z.string().trim().max(80)).max(8).default([]),
  linkedinAbout: z.string().trim().max(3000).default(""),

  // Khusus paket yang memuat surat lamaran
  letterCompany: z.string().trim().max(180).default(""),
  letterRecipient: z.string().trim().max(180).default(""),
  letterJobSource: z.string().trim().max(300).default(""),
  letterReason: z.string().trim().max(1500).default(""),
  letterStartDate: z.string().trim().max(120).default(""),

  // Khusus Review & Bedah CV
  reviewFocus: z.string().trim().max(1500).default(""),

  // Voucher Promo & Estimasi Total (diverifikasi ulang di server)
  voucherCode: z.string().trim().max(32).default(""),
  estimatedTotalIdr: z.number().int().min(0).max(10_000_000).optional(),
}).superRefine((data, ctx) => {
  if (!isValidPersonName(data.fullName)) {
    ctx.addIssue({
      code: "custom",
      path: ["fullName"],
      message: "Nama lengkap harus valid tanpa angka atau ketikan acak.",
    });
  }
  if (
    data.targetRole.trim().length < 3 ||
    !/[a-zA-Z]/.test(data.targetRole) ||
    looksLikeGibberish(data.targetRole)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["targetRole"],
      message: "Target posisi harus jelas dan bukan ketikan acak.",
    });
  }
  if (!isValidWhatsAppPhone(data.phone)) {
    ctx.addIssue({
      code: "custom",
      path: ["phone"],
      message: "Nomor WhatsApp harus valid (10-15 digit, diawali 08 atau 628).",
    });
  }
  if (
    !isSinglePageService(data.serviceProduct) &&
    (data.domicile.trim().length < 3 ||
      !/[a-zA-Z]/.test(data.domicile) ||
      looksLikeGibberish(data.domicile))
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["domicile"],
      message: "Domisili harus berupa nama kota yang jelas.",
    });
  }
  if (!isValidOptionalUrl(data.linkedinUrl, "linkedin.com")) {
    ctx.addIssue({
      code: "custom",
      path: ["linkedinUrl"],
      message: "Format link LinkedIn tidak valid.",
    });
  }
  if (!isValidOptionalUrl(data.portfolioUrl)) {
    ctx.addIssue({
      code: "custom",
      path: ["portfolioUrl"],
      message: "Format link portofolio tidak valid.",
    });
  }
  if (!isValidOptionalUrl(data.oldCvLink)) {
    ctx.addIssue({
      code: "custom",
      path: ["oldCvLink"],
      message: "Format link CV lama / Drive tidak valid.",
    });
  }
});

export type CvIntakeData = z.infer<typeof cvIntakeSchema>;

/** Layanan yang cukup satu halaman, tanpa riwayat pendidikan sampai organisasi. */
export function isSinglePageService(product: string): boolean {
  return product === "linkedin" || product === "review";
}

export function includesCoverLetter(product: string): boolean {
  return product === "bundle";
}

export type ServiceFieldIssue = {
  field: "linkedinUrl" | "oldCvLink" | "letterCompany";
  id: string;
  en: string;
};

/**
 * Isian wajib per layanan. Dipakai form dan API pesanan web. Kiriman Google
 * Form tidak melewati ini karena pertanyaannya belum memuat kolom khusus.
 */
export function getServiceFieldIssues(
  data: Pick<
    CvIntakeData,
    | "serviceProduct"
    | "linkedinStatus"
    | "linkedinUrl"
    | "oldCvLink"
    | "attachments"
    | "letterCompany"
  >,
): ServiceFieldIssue[] {
  if (data.serviceProduct === "linkedin") {
    return data.linkedinStatus === "Sudah punya akun" && !data.linkedinUrl.trim()
      ? [
          {
            field: "linkedinUrl",
            id: "Tempel tautan profil LinkedIn kamu, atau pilih 'Belum punya akun'.",
            en: "Paste your LinkedIn profile link, or choose 'No account yet'.",
          },
        ]
      : [];
  }
  if (data.serviceProduct === "review") {
    return !data.oldCvLink.trim() && !data.attachments.includes(ATTACHMENT_OPTIONS[0])
      ? [
          {
            field: "oldCvLink",
            id: "Tempel tautan CV kamu, atau centang bahwa filenya akan kamu kirim lewat WhatsApp.",
            en: "Paste your CV link, or tick that you will send the file on WhatsApp.",
          },
        ]
      : [];
  }
  if (includesCoverLetter(data.serviceProduct)) {
    const company = data.letterCompany.trim();
    return company.length < 2 || looksLikeGibberish(company)
      ? [
          {
            field: "letterCompany",
            id: "Tulis nama perusahaan atau instansi yang dituju surat lamaran.",
            en: "Enter the company or institution the cover letter is for.",
          },
        ]
      : [];
  }
  return [];
}

export type StoredCvIntake = {
  tracking_code: string;
  source: "web" | "google_form";
  created_at: string;
  updated_at?: string;
  stage?: TrackingStage;
  estimated_done_at?: string;
  note_id?: string;
  sheetSynced: boolean;
  data: CvIntakeData;
  waSummary: string;
};

export const EMPTY_EDUCATION: z.infer<typeof intakeEducationSchema> = {
  institution: "",
  major: "",
  period: "",
  gpa: "",
  focus: "",
  achievements: "",
};

export const EMPTY_EXPERIENCE: z.infer<typeof intakeExperienceSchema> = {
  kind: "Full-time",
  role: "",
  company: "",
  location: "",
  period: "",
  point1: "",
  point2: "",
  pointOptional: "",
  duties: "",
  metrics: "",
  tools: "",
};

export type IntakeExperience = z.infer<typeof intakeExperienceSchema>;

export function collectExperiencePoints(
  exp: Partial<IntakeExperience> | null | undefined,
): string[] {
  if (!exp) return [];
  const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const structured = [exp.point1, exp.point2, exp.pointOptional]
    .map(clean)
    .filter(Boolean);
  if (structured.length > 0) return structured;
  return [exp.duties, exp.metrics].map(clean).filter(Boolean);
}

export const EXPERIENCE_POINT_EXAMPLES = [
  {
    id: "admin",
    labelId: "Admin / Operasional",
    labelEn: "Admin / Operations",
    role: "Staff Administrasi & Keuangan",
    company: "PT Karya Mandiri Sejahtera",
    period: "Surabaya, Jan 2025 - Sekarang",
    point1:
      "Mengelola pencatatan 40+ invoice bulanan, arsip dokumen klien, dan rekap kas harian memakai Microsoft Excel.",
    point2:
      "Mempercepat proses rekonsiliasi laporan bulanan 30% lebih cepat dengan template rumus otomatis.",
    pointOptional:
      "Berkoordinasi dengan 4 divisi operasional untuk memastikan ketepatan jadwal pengiriman dokumen.",
    tools: "Microsoft Excel (Pivot, VLOOKUP), Google Sheets, Accurate",
  },
  {
    id: "marketing",
    labelId: "Marketing / Konten",
    labelEn: "Marketing / Content",
    role: "Social Media Specialist Intern",
    company: "Studio Rasa Digital",
    period: "Jakarta (Remote), Jul 2025 - Des 2025",
    point1:
      "Menyusun kalender konten dan memproduksi 20+ konten Reels & carousel per bulan untuk Instagram dan TikTok.",
    point2:
      "Meningkatkan jangkauan organik 42% dan menambah 1.800+ pengikut baru dalam 3 bulan kampanye.",
    pointOptional:
      "Membuat laporan evaluasi performa mingguan dari Meta Business Suite untuk tim brand.",
    tools: "Canva, CapCut, Meta Business Suite, Notion",
  },
  {
    id: "tech",
    labelId: "IT / Desain",
    labelEn: "Tech / Design",
    role: "Frontend Developer Intern",
    company: "Nusantara Cloud Labs",
    period: "Bandung (Hybrid), Feb 2025 - Jul 2025",
    point1:
      "Membangun 12 halaman dashboard responsif memakai React, TypeScript, dan REST API bersama tim produk.",
    point2:
      "Mengurangi waktu muat halaman utama sebesar 35% lewat optimasi gambar dan lazy loading komponen.",
    pointOptional:
      "Menulis dokumentasi komponen UI agar mempermudah serah terima ke tim QA.",
    tools: "React, Next.js, TypeScript, Figma, Git",
  },
] as const;

export const EMPTY_PROJECT: z.infer<typeof intakeProjectSchema> = {
  name: "",
  role: "",
  period: "",
  link: "",
  description: "",
  tools: "",
  impact: "",
};

export const EMPTY_ORGANIZATION: z.infer<typeof intakeOrganizationSchema> = {
  role: "",
  organization: "",
  period: "",
  duties: "",
  impact: "",
};

export const DEFAULT_CV_INTAKE: CvIntakeData = {
  mode: "full",
  serviceProduct: "bundle",
  purpose: "Kerja Full-time",
  targetRole: "",
  altRole: "",
  industry: "",
  jobDescription: "",
  cvLanguage: "Indonesia",
  targetPages: "Serahkan ke tim",
  includePhoto: "Tanpa foto",
  fullName: "",
  headline: "",
  phone: "",
  email: "",
  domicile: "",
  linkedinUrl: "",
  portfolioUrl: "",
  oldCvLink: "",
  currentStatus: "",
  topStrengths: "",
  careerFocus: "",
  summaryStyle: "Padat dengan highlight pencapaian",
  educations: [{ ...EMPTY_EDUCATION }],
  experiences: [{ ...EMPTY_EXPERIENCE }],
  projects: [{ ...EMPTY_PROJECT }],
  organizations: [{ ...EMPTY_ORGANIZATION }],
  ambassadorProgram: "",
  ambassadorYearLink: "",
  ambassadorImpact: "",
  achievements: "",
  publicationRole: "",
  publicationTitle: "",
  publicationVenue: "",
  publicationDate: "",
  publicationLink: "",
  hardSkills: "",
  softwareTools: "",
  softSkills: "",
  languages: "",
  certifications: "",
  references: "",
  specialNotes: "",
  deadline: "",
  attachments: [],
  linkedinStatus: "Sudah punya akun",
  linkedinGoal: "Cari kerja",
  linkedinSections: [],
  linkedinAbout: "",
  letterCompany: "",
  letterRecipient: "",
  letterJobSource: "",
  letterReason: "",
  letterStartDate: "",
  reviewFocus: "",
  voucherCode: "",
};

export const ATTACHMENT_OPTIONS = [
  "File CV lama (PDF/Word)",
  "Foto formal latar polos (jika pakai foto)",
  "Screenshot / link sertifikat & portofolio",
  "Info / link lowongan yang dilamar",
] as const;

export const SERVICE_PRODUCT_LABELS: Record<
  CvIntakeData["serviceProduct"],
  { id: string; en: string }
> = {
  cv: { id: "Jasa CV PDF ATS", en: "ATS CV PDF Service" },
  bundle: { id: "Paket CV + Surat Lamaran", en: "CV + Cover Letter Bundle" },
  review: { id: "Review & Bedah CV", en: "CV Review & Audit" },
  linkedin: { id: "Rebranding Profil LinkedIn", en: "LinkedIn Profile Makeover" },
};

export function generateTrackingCode(): string {
  const year = new Date().getFullYear();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `AK-${year}-${suffix}`;
}

const dash = (v?: string) => (v && v.trim() ? v.trim() : "-");
const formatIdrPlain = (amount: number) =>
  `Rp${new Intl.NumberFormat("id-ID").format(Math.max(0, Math.round(amount)))}`;

function describeFillMode(data: CvIntakeData): string {
  if (data.serviceProduct === "linkedin") return "Form LinkedIn";
  if (data.serviceProduct === "review") return "Form Review CV";
  return data.mode === "quick" ? "Mode CV Lama" : "Mode Form Lengkap";
}

function coverLetterLines(data: CvIntakeData): string[] {
  if (!includesCoverLetter(data.serviceProduct)) return [];
  return [
    "",
    "*SURAT LAMARAN*",
    `- Perusahaan / instansi tujuan: ${dash(data.letterCompany)}`,
    `- Ditujukan kepada: ${dash(data.letterRecipient)}`,
    `- Sumber info lowongan: ${dash(data.letterJobSource)}`,
    `- Alasan melamar: ${dash(data.letterReason)}`,
    `- Bisa mulai kerja: ${dash(data.letterStartDate)}`,
  ];
}

function singlePageLines(data: CvIntakeData): string[] {
  const contact = [
    "*KONTAK*",
    `- Nama lengkap: ${dash(data.fullName)}`,
    `- Nomor WhatsApp: ${dash(data.phone)}`,
    `- Email: ${dash(data.email)}`,
  ];
  const closing = [
    "",
    "*CATATAN*",
    `- Catatan khusus: ${dash(data.specialNotes)}`,
    `- Dibutuhkan kapan: ${dash(data.deadline)}`,
  ];
  if (data.serviceProduct === "linkedin") {
    return [
      "*FORM REBRANDING LINKEDIN | ARAHIN KARIER*",
      "",
      "*PROFIL LINKEDIN*",
      `- Akun: ${data.linkedinStatus}`,
      `- Tautan profil: ${data.linkedinStatus === "Belum punya akun" ? "-" : dash(data.linkedinUrl)}`,
      `- Posisi yang dituju: ${dash(data.targetRole)}`,
      `- Tujuan: ${dash(data.linkedinGoal)}`,
      `- Bagian yang dirombak: ${data.linkedinSections.join(", ") || "Serahkan ke tim"}`,
      `- Bahasa profil: ${data.cvLanguage}`,
      "",
      "*BAHAN PENULISAN*",
      `- Teks Tentang (About) sekarang: ${dash(data.linkedinAbout)}`,
      `- Pencapaian: ${dash(data.achievements)}`,
      "",
      ...contact,
      ...closing,
      "",
      "Hasil dikirim sebagai teks siap tempel. Kami tidak pernah meminta kata sandi.",
    ];
  }
  return [
    "*FORM REVIEW CV | ARAHIN KARIER*",
    "",
    "*CV YANG DIREVIEW*",
    `- Tautan CV: ${dash(data.oldCvLink)}`,
    `- File CV dikirim lewat WhatsApp: ${data.attachments.includes(ATTACHMENT_OPTIONS[0]) ? "Ya" : "Tidak"}`,
    `- Posisi yang dituju: ${dash(data.targetRole)}`,
    `- Link / syarat lowongan: ${dash(data.jobDescription)}`,
    `- Yang ingin dinilai: ${dash(data.reviewFocus)}`,
    "",
    ...contact,
    ...closing,
  ];
}

export function formatCvIntakeAsWhatsApp(
  data: CvIntakeData,
  trackingCode: string,
): string {
  const pkgLabel = SERVICE_PRODUCT_LABELS[data.serviceProduct].id;
  const voucherLine = data.voucherCode.trim()
    ? `Voucher Promo: *${data.voucherCode.trim().toUpperCase()}*`
    : null;
  const estimateLine =
    typeof data.estimatedTotalIdr === "number" && data.estimatedTotalIdr >= 0
      ? `Estimasi Total: *${formatIdrPlain(data.estimatedTotalIdr)}*`
      : null;
  const intro: string[] = [
    `Halo Tim *Arahin Karier*! Saya sudah mengisi form pesanan di website.`,
    `Kode Order: *${trackingCode}*`,
    `Paket: *${pkgLabel}* (${describeFillMode(data)})`,
    ...(voucherLine ? [voucherLine] : []),
    ...(estimateLine ? [estimateLine] : []),
    "",
  ];
  if (isSinglePageService(data.serviceProduct)) {
    return [...intro, ...singlePageLines(data)].join("\n").replace(/\u2014/g, "-");
  }
  const lines: string[] = [
    ...intro,
    "====================================",
    "*FORM DATA PEMBUATAN CV | ARAHIN KARIER*",
    "====================================",
    "",
    "*A. TARGET KARIER & KONFIGURASI CV*",
    `- Tujuan penggunaan CV: ${dash(data.purpose)}`,
    `- Target posisi / role utama: ${dash(data.targetRole)}`,
    `- Target posisi alternatif: ${dash(data.altRole)}`,
    `- Bidang industri / perusahaan incaran: ${dash(data.industry)}`,
    `- Job Description / link lowongan: ${dash(data.jobDescription)}`,
    `- Bahasa CV: ${data.cvLanguage}`,
    `- Target jumlah halaman: ${dash(data.targetPages)}`,
    `- Foto formal: ${data.includePhoto}`,
    ...coverLetterLines(data),
    "",
    "*B. IDENTITAS & TAUTAN PROFESIONAL*",
    `- Nama lengkap: ${dash(data.fullName)}`,
    `- Headline: ${dash(data.headline)}`,
    `- Nomor HP / WhatsApp: ${dash(data.phone)}`,
    `- Email profesional: ${dash(data.email)}`,
    `- Domisili: ${dash(data.domicile)}`,
    `- Link LinkedIn: ${dash(data.linkedinUrl)}`,
    `- Link Portofolio / Website / GitHub: ${dash(data.portfolioUrl)}`,
  ];

  if (data.oldCvLink.trim()) {
    lines.push(`- Link CV lama / Google Drive: ${data.oldCvLink.trim()}`);
  }

  if (data.mode === "full") {
    lines.push(
      "",
      "*C. PROFIL SINGKAT (TENTANG SAYA)*",
      `- Status & latar belakang: ${dash(data.currentStatus)}`,
      `- 3 keahlian utama: ${dash(data.topStrengths)}`,
      `- Fokus karier / kontribusi: ${dash(data.careerFocus)}`,
      `- Gaya ringkasan: ${data.summaryStyle}`,
      "",
      "*D. RIWAYAT PENDIDIKAN*",
    );

    const edus = data.educations.filter((e) => e.institution || e.major);
    if (edus.length === 0) {
      lines.push("- -");
    } else {
      edus.forEach((e, idx) => {
        lines.push(
          `*Pendidikan ${idx + 1}*`,
          `- Kampus / Sekolah & Kota: ${dash(e.institution)}`,
          `- Jenjang & Jurusan: ${dash(e.major)}`,
          `- Periode: ${dash(e.period)}`,
          `- IPK / Nilai: ${dash(e.gpa)}`,
          `- Fokus studi / Tugas Akhir: ${dash(e.focus)}`,
          `- Pencapaian / Beasiswa: ${dash(e.achievements)}`,
        );
      });
    }

    lines.push("", "*E. PENGALAMAN KERJA / MAGANG / FREELANCE*");
    const exps = data.experiences.filter(
      (e) =>
        e.role ||
        e.company ||
        e.duties ||
        e.point1 ||
        e.point2 ||
        e.pointOptional,
    );
    if (exps.length === 0) {
      lines.push("- -");
    } else {
      exps.forEach((e, idx) => {
        const points = collectExperiencePoints(e);
        lines.push(
          `*Pengalaman ${idx + 1}*`,
          `- Jenis: ${dash(e.kind)}`,
          `- Jabatan / Posisi: ${dash(e.role)}`,
          `- Perusahaan / Brand: ${dash(e.company)}`,
          `- Lokasi: ${dash(e.location)}`,
          `- Periode: ${dash(e.period)}`,
        );
        if (points.length > 0) {
          lines.push("- Poin penjelasan:");
          points.forEach((pt, pIdx) => {
            lines.push(`  ${pIdx + 1}. ${pt}`);
          });
        } else {
          lines.push(`- Tugas utama: ${dash(e.duties)}`);
          lines.push(`- Hasil / angka terukur: ${dash(e.metrics)}`);
        }
        lines.push(`- Software / tools: ${dash(e.tools)}`);
      });
    }

    lines.push("", "*F. PROYEK UNGGULAN / PORTOFOLIO*");
    const projs = data.projects.filter((p) => p.name || p.description);
    if (projs.length === 0) {
      lines.push("- -");
    } else {
      projs.forEach((p, idx) => {
        lines.push(
          `*Proyek ${idx + 1}*`,
          `- Nama proyek: ${dash(p.name)}`,
          `- Peran: ${dash(p.role)}`,
          `- Bulan & Tahun: ${dash(p.period)}`,
          `- Link proyek: ${dash(p.link)}`,
          `- Masalah & pengerjaan: ${dash(p.description)}`,
          `- Tools / teknologi: ${dash(p.tools)}`,
          `- Hasil / skala proyek: ${dash(p.impact)}`,
        );
      });
    }

    lines.push("", "*G. ORGANISASI, KEPANITIAAN & VOLUNTEER*");
    const orgs = data.organizations.filter((o) => o.organization || o.role);
    if (orgs.length === 0) {
      lines.push("- -");
    } else {
      orgs.forEach((o, idx) => {
        lines.push(
          `*Organisasi ${idx + 1}*`,
          `- Jabatan / Divisi: ${dash(o.role)}`,
          `- Organisasi / Acara: ${dash(o.organization)}`,
          `- Periode: ${dash(o.period)}`,
          `- Tanggung jawab: ${dash(o.duties)}`,
          `- Skala & hasil nyata: ${dash(o.impact)}`,
        );
      });
    }

    lines.push(
      "",
      "*H. PROGRAM DUTA / AMBASSADOR / ASISTEN*",
      `- Program & penyelenggara: ${dash(data.ambassadorProgram)}`,
      `- Tahun & link bukti: ${dash(data.ambassadorYearLink)}`,
      `- Selektivitas & kontribusi: ${dash(data.ambassadorImpact)}`,
      "",
      "*I. PRESTASI & PENGHARGAAN*",
      dash(data.achievements),
      "",
      "*J. PUBLIKASI / KARYA ILMIAH / HKI*",
      `- Peran: ${dash(data.publicationRole)}`,
      `- Judul: ${dash(data.publicationTitle)}`,
      `- Jurnal / Penerbit: ${dash(data.publicationVenue)}`,
      `- Tanggal terbit: ${dash(data.publicationDate)}`,
      `- Link DOI / URL: ${dash(data.publicationLink)}`,
      "",
      "*K. KEMAMPUAN (SKILLS) & BAHASA*",
      `- Hard skills: ${dash(data.hardSkills)}`,
      `- Software / tools: ${dash(data.softwareTools)}`,
      `- Soft skills: ${dash(data.softSkills)}`,
      `- Bahasa & skor tes: ${dash(data.languages)}`,
      "",
      "*L. SERTIFIKASI, LISENSI & PELATIHAN*",
      dash(data.certifications),
      "",
      "*M. REFERENSI*",
      dash(data.references),
    );
  }

  lines.push(
    "",
    "*N. CATATAN KHUSUS & CHECKLIST LAMPIRAN*",
    `- Catatan khusus: ${dash(data.specialNotes)}`,
    `- Target deadline pakai CV: ${dash(data.deadline)}`,
    "- Lampiran:",
    ...ATTACHMENT_OPTIONS.map(
      (opt) => `  [${data.attachments.includes(opt) ? "x" : " "}] ${opt}`,
    ),
  );

  // Enforce zero em-dash policy
  return lines.join("\n").replace(/\u2014/g, "-");
}

export const SHEET_COLUMN_HEADERS = [
  "Timestamp",
  "Kode Order",
  "Sumber",
  "Mode Isi",
  "Paket Layanan",
  "Nama Lengkap",
  "No WA",
  "Email",
  "Domisili",
  "Target Role & Tujuan",
  "Bahasa & Halaman",
  "Job Description / Link Lowongan",
  "LinkedIn / Portofolio / CV Lama",
  "C. Profil Singkat",
  "D. Pendidikan",
  "E. Pengalaman Kerja",
  "F. Proyek Unggulan",
  "G. Organisasi & Volunteer",
  "H. Program Duta & Mentor",
  "I. Prestasi & Penghargaan",
  "J. Publikasi / HKI",
  "K. Skills & Bahasa",
  "L. Sertifikasi & Pelatihan",
  "M. Referensi",
  "N. Catatan, Deadline & Lampiran",
  "Format WA Siap Copas",
  "Status Pengerjaan",
] as const;

export function formatCvIntakeAsSheetPayload(
  data: CvIntakeData,
  trackingCode: string,
  source: "web" | "google_form" = "web",
) {
  const waSummary = formatCvIntakeAsWhatsApp(data, trackingCode);
  const eduText = data.educations
    .filter((e) => e.institution || e.major)
    .map(
      (e, i) =>
        `${i + 1}. ${e.institution} | ${e.major} (${e.period}) | IPK: ${dash(e.gpa)} | ${dash(e.focus)} | ${dash(e.achievements)}`,
    )
    .join("\n");
  const expText = data.experiences
    .filter(
      (e) =>
        e.role ||
        e.company ||
        e.duties ||
        e.point1 ||
        e.point2 ||
        e.pointOptional,
    )
    .map((e, i) => {
      const points = collectExperiencePoints(e);
      const bulletBlock =
        points.length > 0
          ? points.map((pt, pIdx) => `Poin ${pIdx + 1}: ${pt}`).join("\n")
          : `Tugas: ${dash(e.duties)}\nHasil: ${dash(e.metrics)}`;
      return `${i + 1}. [${e.kind}] ${e.role} @ ${e.company} (${e.location}, ${e.period})\n${bulletBlock}\nTools: ${dash(e.tools)}`;
    })
    .join("\n\n");
  const projText = data.projects
    .filter((p) => p.name || p.description)
    .map(
      (p, i) =>
        `${i + 1}. ${p.name} (${p.role}, ${p.period}) ${p.link}\n${dash(p.description)}\nTools: ${dash(p.tools)} | Hasil: ${dash(p.impact)}`,
    )
    .join("\n\n");
  const orgText = data.organizations
    .filter((o) => o.organization || o.role)
    .map(
      (o, i) =>
        `${i + 1}. ${o.role} @ ${o.organization} (${o.period})\nTugas: ${dash(o.duties)}\nHasil: ${dash(o.impact)}`,
    )
    .join("\n\n");

  const single = isSinglePageService(data.serviceProduct);
  const isLinkedIn = data.serviceProduct === "linkedin";
  const letterText = coverLetterLines(data).join("\n").trim();
  const profileText = isLinkedIn
    ? `Akun: ${data.linkedinStatus} | Tujuan: ${dash(data.linkedinGoal)} | Bagian: ${data.linkedinSections.join(", ") || "Serahkan ke tim"}\nTentang (About) sekarang: ${dash(data.linkedinAbout)}`
    : data.serviceProduct === "review"
      ? `Yang ingin dinilai: ${dash(data.reviewFocus)}`
      : `Status: ${dash(data.currentStatus)} | Keahlian: ${dash(data.topStrengths)} | Fokus: ${dash(data.careerFocus)} | Gaya: ${data.summaryStyle}`;

  const rowValues = [
    new Date().toISOString(),
    trackingCode,
    source === "google_form" ? "Google Form" : "Website (/order-form)",
    describeFillMode(data),
    SERVICE_PRODUCT_LABELS[data.serviceProduct].id,
    data.fullName,
    /^0\d+$/.test(data.phone.replace(/[\s-]/g, "")) ? `'${data.phone}` : data.phone,
    data.email,
    dash(data.domicile),
    `${data.targetRole}${data.altRole ? ` / Alt: ${data.altRole}` : ""} (${isLinkedIn ? data.linkedinGoal : data.purpose}${data.industry ? `, ${data.industry}` : ""})`,
    single
      ? data.cvLanguage
      : `${data.cvLanguage} | ${data.targetPages} | ${data.includePhoto}`,
    [data.jobDescription.trim(), letterText].filter(Boolean).join("\n\n") || "-",
    [data.linkedinUrl, data.portfolioUrl, data.oldCvLink]
      .filter(Boolean)
      .join(" | ") || "-",
    profileText,
    eduText || "-",
    expText || "-",
    projText || "-",
    orgText || "-",
    data.ambassadorProgram
      ? `${data.ambassadorProgram} (${dash(data.ambassadorYearLink)}) - ${dash(data.ambassadorImpact)}`
      : "-",
    dash(data.achievements),
    data.publicationTitle
      ? `${dash(data.publicationRole)} | ${data.publicationTitle} | ${dash(data.publicationVenue)} (${dash(data.publicationDate)}) ${data.publicationLink}`
      : "-",
    `Hard: ${dash(data.hardSkills)} | Tools: ${dash(data.softwareTools)} | Soft: ${dash(data.softSkills)} | Bahasa: ${dash(data.languages)}`,
    dash(data.certifications),
    dash(data.references),
    `Deadline: ${dash(data.deadline)} | Catatan: ${dash(data.specialNotes)} | Lampiran: ${data.attachments.join(", ") || "-"}${data.voucherCode.trim() ? ` | Voucher: ${data.voucherCode.trim().toUpperCase()}` : ""}${typeof data.estimatedTotalIdr === "number" ? ` | Estimasi: ${formatIdrPlain(data.estimatedTotalIdr)}` : ""}`,
    waSummary,
    "Menunggu Data",
  ];

  return {
    trackingCode,
    source,
    headers: [...SHEET_COLUMN_HEADERS],
    rowValues,
    waSummary,
  };
}

export function buildTrackingRecordFromIntake(
  data: CvIntakeData,
  trackingCode: string,
): PublicOrderTracking {
  const pkg = SERVICE_PRODUCT_LABELS[data.serviceProduct];
  return {
    tracking_code: trackingCode,
    client_alias: maskClientName(data.fullName),
    product_name_id: pkg.id,
    product_name_en: pkg.en,
    stage: "queued",
    estimated_done_at: data.deadline.trim() || "1-2 hari kerja",
    note_id:
      "Data pesanan sudah diterima melalui website. Tim sedang memeriksa kelengkapan data & lampiran WhatsApp.",
    note_en:
      "Order details received from the website. Our team is reviewing your details and WhatsApp attachments.",
    updated_at: new Date().toISOString(),
  };
}

function splitNonEmptyLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d+[.)]\s*|[-*•]\s*)/, "").trim())
    .filter(Boolean);
}

function normalizeUrlHref(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) return `https://${trimmed}`;
  return "";
}

/**
 * Converts a client's submitted Form Data CV (A-N) directly into an editable
 * Arahin Signature DocumentData draft for the admin/owner CV Editor.
 */
export function cvIntakeToDocumentData(
  intake: StoredCvIntake,
  template?: Template,
): DocumentData {
  const d = (intake.data ?? {}) as Partial<CvIntakeData>;
  const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const lang = d.cvLanguage === "Inggris" ? "en" : "id";
  const chosenTemplate = template ?? defaultTemplates[0];
  const links: Item[] = [];
  if (s(d.linkedinUrl)) {
    links.push({
      title: "LinkedIn",
      organization: "",
      detail: "",
      linkLabel: s(d.linkedinUrl).replace(/^https?:\/\/(www\.)?/i, "").slice(0, 60),
      linkUrl: normalizeUrlHref(s(d.linkedinUrl)),
      body: "",
      visible: true,
    });
  }
  if (s(d.portfolioUrl)) {
    links.push({
      title: "Portfolio",
      organization: "",
      detail: "",
      linkLabel: s(d.portfolioUrl).replace(/^https?:\/\/(www\.)?/i, "").slice(0, 60),
      linkUrl: normalizeUrlHref(s(d.portfolioUrl)),
      body: "",
      visible: true,
    });
  }

  const summaryParts = [
    s(d.currentStatus),
    s(d.topStrengths)
      ? lang === "en"
        ? `Core strengths: ${s(d.topStrengths)}.`
        : `Keahlian utama: ${s(d.topStrengths)}.`
      : "",
    s(d.careerFocus),
  ].filter(Boolean);

  const summaryItems: Item[] = summaryParts.length
    ? [
        {
          title: s(d.targetRole) || (lang === "en" ? "Profile Summary" : "Ringkasan Profil"),
          organization: "",
          detail: "",
          linkLabel: "",
          linkUrl: "",
          body: summaryParts.join(" ").slice(0, 4800),
          visible: true,
        },
      ]
    : [];

  const experienceItems: Item[] = (Array.isArray(d.experiences) ? d.experiences : [])
    .filter((exp) => s(exp?.role) || s(exp?.company) || collectExperiencePoints(exp).length > 0)
    .map((exp) => {
      const pts = collectExperiencePoints(exp);
      const bodyLines = pts.map((p) => `- ${p}`);
      if (s(exp?.tools)) {
        bodyLines.push(`- Tools: ${s(exp?.tools)}`);
      }
      return {
        title: (s(exp?.role) || s(exp?.kind) || "Pengalaman").slice(0, 240),
        organization: [s(exp?.company), s(exp?.location)].filter(Boolean).join(", ").slice(0, 240),
        detail: s(exp?.period).slice(0, 240),
        linkLabel: "",
        linkUrl: "",
        body: bodyLines.join("\n").slice(0, 4800),
        visible: true,
      };
    });

  const educationItems: Item[] = (Array.isArray(d.educations) ? d.educations : [])
    .filter((edu) => s(edu?.institution) || s(edu?.major))
    .map((edu) => {
      const bodyLines: string[] = [];
      if (s(edu?.gpa)) bodyLines.push(`IPK / Nilai: ${s(edu?.gpa)}`);
      if (s(edu?.focus)) bodyLines.push(s(edu?.focus));
      if (s(edu?.achievements)) bodyLines.push(s(edu?.achievements));
      return {
        title: (s(edu?.major) || s(edu?.institution)).slice(0, 240),
        organization: s(edu?.institution).slice(0, 240),
        detail: s(edu?.period).slice(0, 240),
        linkLabel: "",
        linkUrl: "",
        body: bodyLines.join("\n").slice(0, 4800),
        visible: true,
      };
    });

  const projectItems: Item[] = (Array.isArray(d.projects) ? d.projects : [])
    .filter((proj) => s(proj?.name) || s(proj?.description))
    .map((proj) => {
      const bodyLines = [s(proj?.description), s(proj?.impact)].filter(Boolean);
      if (s(proj?.tools)) bodyLines.push(`Tools: ${s(proj?.tools)}`);
      return {
        title: (s(proj?.name) || "Proyek").slice(0, 240),
        organization: s(proj?.role).slice(0, 240),
        detail: s(proj?.period).slice(0, 240),
        linkLabel: s(proj?.link) ? "Link Proyek" : "",
        linkUrl: normalizeUrlHref(s(proj?.link)),
        body: bodyLines.map((l) => `- ${l}`).join("\n").slice(0, 4800),
        visible: true,
      };
    });

  const organizationItems: Item[] = (Array.isArray(d.organizations) ? d.organizations : [])
    .filter((org) => s(org?.role) || s(org?.organization))
    .map((org) => {
      const bodyLines = [s(org?.duties), s(org?.impact)].filter(Boolean);
      return {
        title: (s(org?.role) || "Anggota").slice(0, 240),
        organization: s(org?.organization).slice(0, 240),
        detail: s(org?.period).slice(0, 240),
        linkLabel: "",
        linkUrl: "",
        body: bodyLines.map((l) => `- ${l}`).join("\n").slice(0, 4800),
        visible: true,
      };
    });

  const ambassadorItems: Item[] = s(d.ambassadorProgram)
    ? [
        {
          title: s(d.ambassadorProgram).slice(0, 240),
          organization: "",
          detail: s(d.ambassadorYearLink).slice(0, 240),
          linkLabel: "",
          linkUrl: "",
          body: s(d.ambassadorImpact).slice(0, 4800),
          visible: true,
        },
      ]
    : [];

  const awardItems: Item[] = splitNonEmptyLines(s(d.achievements)).map((line) => {
    const parts = line.split("|").map((x) => x.trim());
    return {
      title: (parts[0] || line).slice(0, 240),
      organization: (parts[1] || "").slice(0, 240),
      detail: parts.slice(2).join(" - ").slice(0, 240),
      linkLabel: "",
      linkUrl: "",
      body: "",
      visible: true,
    };
  });

  const publicationItems: Item[] = s(d.publicationTitle)
    ? [
        {
          title: s(d.publicationTitle).slice(0, 240),
          organization: [s(d.publicationRole), s(d.publicationVenue)]
            .filter(Boolean)
            .join(" - ")
            .slice(0, 240),
          detail: s(d.publicationDate).slice(0, 240),
          linkLabel: s(d.publicationLink) ? "DOI / Link" : "",
          linkUrl: normalizeUrlHref(s(d.publicationLink)),
          body: "",
          visible: true,
        },
      ]
    : [];

  const skillItems: Item[] = [];
  if (s(d.hardSkills)) {
    skillItems.push({
      title: lang === "en" ? "Hard Skills" : "Keahlian Teknis",
      organization: "",
      detail: "",
      linkLabel: "",
      linkUrl: "",
      body: s(d.hardSkills).slice(0, 4800),
      visible: true,
    });
  }
  if (s(d.softwareTools)) {
    skillItems.push({
      title: lang === "en" ? "Tools & Software" : "Tools & Software",
      organization: "",
      detail: "",
      linkLabel: "",
      linkUrl: "",
      body: s(d.softwareTools).slice(0, 4800),
      visible: true,
    });
  }
  if (s(d.softSkills)) {
    skillItems.push({
      title: "Soft Skills",
      organization: "",
      detail: "",
      linkLabel: "",
      linkUrl: "",
      body: s(d.softSkills).slice(0, 4800),
      visible: true,
    });
  }

  const certItems: Item[] = splitNonEmptyLines(s(d.certifications)).map((line) => {
    const parts = line.split("|").map((x) => x.trim());
    const maybeUrl = parts.find((p) => /^https?:\/\//i.test(p)) || "";
    const textParts = parts.filter((p) => p !== maybeUrl);
    return {
      title: (textParts[0] || line).slice(0, 240),
      organization: (textParts[1] || "").slice(0, 240),
      detail: textParts.slice(2).join(" - ").slice(0, 240),
      linkLabel: maybeUrl ? "Kredensial" : "",
      linkUrl: normalizeUrlHref(maybeUrl),
      body: "",
      visible: true,
    };
  });

  const languageItems: Item[] = s(d.languages)
    ? [
        {
          title: lang === "en" ? "Languages" : "Bahasa",
          organization: "",
          detail: "",
          linkLabel: "",
          linkUrl: "",
          body: s(d.languages).slice(0, 4800),
          visible: true,
        },
      ]
    : [];

  const fullName = s(d.fullName) || "Klien";
  const targetRole = s(d.targetRole);
  const titlePrefix = `${fullName} - ${targetRole || "CV ATS"} (${intake.tracking_code})`;
  return {
    kind: "cv",
    title: titlePrefix.slice(0, 240),
    language: lang,
    needsTranslation: false,
    target: targetRole.slice(0, 240),
    template: chosenTemplate,
    font: "inter",
    fontSize: 10,
    density: "normal",
    profile: {
      ...blankProfile,
      name: fullName.slice(0, 240),
      headline: (s(d.headline) || targetRole).slice(0, 240),
      email: s(d.email).slice(0, 240),
      phone: s(d.phone).slice(0, 240),
      location: s(d.domicile).slice(0, 240),
      photo: "",
      showPhoto: false,
      items: {
        links,
        summary: summaryItems,
        experience: experienceItems,
        education: educationItems,
        projects: projectItems,
        organizations: organizationItems,
        ambassador: ambassadorItems,
        awards: awardItems,
        publications: publicationItems,
        skills: skillItems,
        certificates: certItems,
        languages: languageItems,
      },
      order: [...entries],
    },
    letter: {
      recipient: "",
      company: "",
      subject: "",
      attachmentCount: "",
      cityDate: s(d.domicile).slice(0, 240),
      biodata: "",
      opening: "",
      body: "",
      highlights: "",
      attachments: "",
      closing: "",
      signature: fullName.slice(0, 240),
    },
  };
}

export function normalizeClientPhoneForWa(rawPhone: string | null | undefined): string {
  const digits = typeof rawPhone === "string" ? rawPhone.replace(/\D/g, "") : "";
  if (!digits) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

export function buildClientDeliveryMessage(input: {
  clientName: string;
  trackingCode: string;
  productName: string;
  stage: TrackingStage;
  note?: string;
  trackUrl: string;
}): string {
  const name = input.clientName.trim() || "Kak";
  const readyLine =
    input.stage === "ready"
      ? `Pesanan *${input.productName}* kamu (*${input.trackingCode}*) sudah *SELESAI & SIAP DIKIRIM*!`
      : `Update progres pesanan *${input.productName}* kamu (*${input.trackingCode}*): sedang tahap *Quality Check / Hampir Selesai*.`;
  const lines = [
    `Halo ${name},`,
    "",
    readyLine,
    input.note?.trim() ? `Catatan tim: ${input.note.trim()}` : "",
    "",
    `Cek status & detail di: ${input.trackUrl}`,
    "",
    input.stage === "ready"
      ? "Dokumen PDF final akan saya kirim tepat di bawah pesan ini. Silakan dicek dulu, kalau ada revisi ringan langsung kabari ya!"
      : "Sebentar lagi dokumen final siap dikirim. Terima kasih sudah menunggu!",
    "",
    "Salam hangat,",
    "Tim Arahin Karier",
  ].filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""));
  return lines.join("\n").trim();
}
