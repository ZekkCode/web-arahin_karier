import { z } from "zod";
import {
  CAREER_SERVICE_PACKAGES,
  DEFAULT_WHATSAPP_NUMBER,
  normalizeWhatsAppNumber,
  type CareerServiceId,
  type ServiceCatalogConfig,
} from "./service-config";

export type AdminRole = "owner" | "editor" | "staff";

export type AdminRoleRecord = {
  user_id: string;
  email: string;
  role: AdminRole;
  invited_by: string | null;
  created_at: string;
};

export type CmsTestimonial = {
  id: string;
  initials: string;
  name: string;
  role_id: string;
  role_en: string;
  service_id: string;
  service_en: string;
  quote_id: string;
  quote_en: string;
  channel: "wa" | "editor";
  sort_order: number;
  published: boolean;
  updated_at?: string;
};

export type CmsFaq = {
  id: string;
  question_id: string;
  question_en: string;
  answer_id: string;
  answer_en: string;
  sort_order: number;
  published: boolean;
  updated_at?: string;
};

export type CmsService = {
  product: CareerServiceId;
  name_id: string;
  name_en: string;
  price: number;
  compare_at_price?: number | null;
  is_starting_price: boolean;
  badge_id?: string;
  badge_en?: string;
  highlight?: boolean;
  deliverable_id: string;
  deliverable_en: string;
  languages_id: string;
  languages_en: string;
  cta_id: string;
  cta_en: string;
  preview_image: string;
  sort_order: number;
  published: boolean;
  updated_at?: string;
};

export type CmsCompany = {
  id: string;
  name: string;
  logo_url: string;
  row_group: "top" | "bottom";
  width: number;
  height: number;
  is_tall: boolean;
  sort_order: number;
  published: boolean;
  updated_at?: string;
};

export type CmsSiteSettings = {
  whatsapp_number: string;
  service_estimate: string;
  hero_title_id: string;
  hero_title_en: string;
  closing_title_id: string;
  closing_title_en: string;
  closing_lead_id: string;
  closing_lead_en: string;
  footer_desc_id: string;
  footer_desc_en: string;
  footer_tagline_id: string;
  footer_tagline_en: string;
  updated_at?: string;
};

export type CmsPromoPopup = {
  id: string;
  badge_id: string;
  badge_en: string;
  title_id: string;
  title_en: string;
  description_id: string;
  description_en: string;
  cta_label_id: string;
  cta_label_en: string;
  cta_href: string;
  image_url: string;
  interval_minutes: number;
  open_in_new_tab: boolean;
  sort_order: number;
  published: boolean;
  updated_at?: string;
};

export type PublicCmsData = {
  testimonials: CmsTestimonial[];
  faqs: CmsFaq[];
  services: CmsService[];
  companies: CmsCompany[];
  promoPopups: CmsPromoPopup[];
  settings: CmsSiteSettings;
};

export const safeAssetUrl = z
  .string()
  .trim()
  .min(4)
  .max(320)
  .refine(
    (value) => {
      if (value.startsWith("/assets/")) {
        return !value.includes("..") && !value.includes("\\");
      }
      try {
        const parsed = new URL(value);
        return parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Asset path must start with /assets/ or https://" },
  );

export const safeTargetHref = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine(
    (value) => {
      if (value.startsWith("#")) return value.length > 1 && !/\s/.test(value);
      if (value.startsWith("/")) {
        return !value.startsWith("//") && !value.includes("\\");
      }
      try {
        const parsed = new URL(value);
        return (
          parsed.protocol === "https:" ||
          parsed.protocol === "mailto:" ||
          parsed.protocol === "tel:"
        );
      } catch {
        return false;
      }
    },
    {
      message:
        "Link tujuan harus berupa https://, mailto:, tel:, path internal (/...), atau anchor (#...)",
    },
  );

export const optionalSafeAssetUrl = z
  .string()
  .trim()
  .max(320)
  .refine(
    (value) => {
      if (!value) return true;
      return safeAssetUrl.safeParse(value).success;
    },
    { message: "Asset path must be empty, /assets/..., or https://..." },
  );

export const promoPopupInput = z.object({
  badge_id: z.string().trim().min(2).max(60),
  badge_en: z.string().trim().min(2).max(60),
  title_id: z.string().trim().min(4).max(140),
  title_en: z.string().trim().min(4).max(140),
  description_id: z.string().trim().min(8).max(420),
  description_en: z.string().trim().min(8).max(420),
  cta_label_id: z.string().trim().min(2).max(80),
  cta_label_en: z.string().trim().min(2).max(80),
  cta_href: safeTargetHref,
  image_url: optionalSafeAssetUrl.default("/assets/promo-poster-cv.webp"),
  interval_minutes: z.number().int().min(1).max(1440).default(5),
  open_in_new_tab: z.boolean().default(true),
  sort_order: z.number().int().min(0).max(1000).default(0),
  published: z.boolean().default(true),
});

export const adminRoleSchema = z.enum(["owner", "editor", "staff"]);

export const testimonialInput = z.object({
  initials: z.string().trim().min(1).max(4),
  name: z.string().trim().min(2).max(80),
  role_id: z.string().trim().min(2).max(120),
  role_en: z.string().trim().min(2).max(120),
  service_id: z.string().trim().min(2).max(80),
  service_en: z.string().trim().min(2).max(80),
  quote_id: z.string().trim().min(10).max(600),
  quote_en: z.string().trim().min(10).max(600),
  channel: z.enum(["wa", "editor"]),
  sort_order: z.number().int().min(0).max(1000).default(0),
  published: z.boolean().default(true),
});

export const faqInput = z.object({
  question_id: z.string().trim().min(5).max(240),
  question_en: z.string().trim().min(5).max(240),
  answer_id: z.string().trim().min(5).max(1200),
  answer_en: z.string().trim().min(5).max(1200),
  sort_order: z.number().int().min(0).max(1000).default(0),
  published: z.boolean().default(true),
});

export const serviceUpdateInput = z.object({
  product: z.enum(["cv", "bundle", "review", "linkedin"]),
  name_id: z.string().trim().min(2).max(120),
  name_en: z.string().trim().min(2).max(120),
  price: z.number().int().min(0).max(10_000_000),
  compare_at_price: z.number().int().min(0).max(10_000_000).nullable().optional(),
  is_starting_price: z.boolean(),
  badge_id: z.string().trim().max(48).optional().default(""),
  badge_en: z.string().trim().max(48).optional().default(""),
  highlight: z.boolean().optional().default(false),
  deliverable_id: z.string().trim().min(4).max(320),
  deliverable_en: z.string().trim().min(4).max(320),
  languages_id: z.string().trim().min(2).max(160),
  languages_en: z.string().trim().min(2).max(160),
  cta_id: z.string().trim().min(2).max(80),
  cta_en: z.string().trim().min(2).max(80),
  preview_image: safeAssetUrl,
  sort_order: z.number().int().min(0).max(100),
  published: z.boolean(),
});

export const companyInput = z.object({
  name: z.string().trim().min(2).max(120),
  logo_url: safeAssetUrl,
  row_group: z.enum(["top", "bottom"]),
  width: z.number().int().min(24).max(320).default(110),
  height: z.number().int().min(16).max(120).default(32),
  is_tall: z.boolean().default(false),
  sort_order: z.number().int().min(0).max(1000).default(0),
  published: z.boolean().default(true),
});

export const siteSettingsInput = z.object({
  whatsapp_number: z
    .string()
    .trim()
    .min(8)
    .max(24)
    .transform((v) => normalizeWhatsAppNumber(v)),
  service_estimate: z.string().trim().max(120),
  hero_title_id: z.string().trim().min(4).max(160),
  hero_title_en: z.string().trim().min(4).max(160),
  closing_title_id: z.string().trim().min(4).max(160),
  closing_title_en: z.string().trim().min(4).max(160),
  closing_lead_id: z.string().trim().min(4).max(260),
  closing_lead_en: z.string().trim().min(4).max(260),
  footer_desc_id: z.string().trim().min(8).max(320),
  footer_desc_en: z.string().trim().min(8).max(320),
  footer_tagline_id: z.string().trim().min(2).max(120),
  footer_tagline_en: z.string().trim().min(2).max(120),
});

export const siteCopyInput = siteSettingsInput.omit({
  whatsapp_number: true,
  service_estimate: true,
});

export const reorderInput = z.object({
  items: z
    .array(
      z.object({
        id: z.string().uuid(),
        sort_order: z.number().int().min(0).max(1000),
      }),
    )
    .min(1)
    .max(100),
});

export const adminRoleUpsertInput = z.object({
  email: z.string().trim().email().max(254),
  role: adminRoleSchema,
});

export const DEFAULT_CMS_TESTIMONIALS: CmsTestimonial[] = [
  {
    id: "00000000-0000-4000-8000-100000000001",
    initials: "PK",
    name: "Put**** K***",
    role_id: "Fresh Graduate Manajemen",
    role_en: "Management Fresh Graduate",
    service_id: "Jasa CV + Surat Lamaran",
    service_en: "CV + Cover Letter",
    quote_id:
      "Kemarin sempat bingung mau masukin pengalaman organisasi dari mana. Kirim catatan seadanya lewat WA, hasilnya langsung rapi satu halaman dan enak dibaca. Minggu depannya alhamdulillah dapat panggilan psikotes.",
    quote_en:
      "I had no idea how to organize my campus activities. Sent rough notes over WhatsApp, got a crisp one-page ATS CV back, and received a screening test invite the next week.",
    channel: "wa",
    sort_order: 1,
    published: true,
  },
  {
    id: "00000000-0000-4000-8000-100000000002",
    initials: "RA",
    name: "Riz** A******",
    role_id: "Staff Administrasi, Surabaya",
    role_en: "Admin Staff, Surabaya",
    service_id: "Jasa CV PDF",
    service_en: "CV PDF Service",
    quote_id:
      "Sebelumnya pakai desain banyak kolom, kirim ke puluhan loker jarang ada balasan. Setelah dirapikan jadi format ATS di sini, minggu ini dua perusahaan langsung kontak buat interview HR.",
    quote_en:
      "My old multi-column layout barely got replies. After switching to a clean ATS format here, two companies reached out for HR interviews in the same week.",
    channel: "wa",
    sort_order: 2,
    published: true,
  },
  {
    id: "00000000-0000-4000-8000-100000000003",
    initials: "NP",
    name: "Nad** P******",
    role_id: "Mahasiswa Semester 7",
    role_en: "Final-Year Student",
    service_id: "Editor CV Gratis",
    service_en: "Free CV Editor",
    quote_id:
      "Enaknya bikin sendiri di editornya nggak perlu pusing ngatur margin Word yang suka geser. Pakai Starter ATS, 20 menit beres buat daftar magang, ekspor PDF-nya juga bersih tanpa watermark.",
    quote_en:
      "Building my CV in the editor saved me from fighting broken Word margins. Used Starter ATS, finished my internship CV in 20 minutes, and exported a clean watermark-free PDF.",
    channel: "editor",
    sort_order: 3,
    published: true,
  },
  {
    id: "00000000-0000-4000-8000-100000000004",
    initials: "DW",
    name: "Dim** W******",
    role_id: "Junior Web Developer, Sidoarjo",
    role_en: "Junior Web Developer, Sidoarjo",
    service_id: "Review & Bedah CV",
    service_en: "ATS CV Review",
    quote_id:
      "Baru sadar dari hasil bedah CV kalau deskripsi proyek saya sebelumnya terlalu panjang tapi belum kelihatan hasilnya. Setelah direvisi poin-poinnya sesuai catatan, HR jadi lebih gampang nangkep kontribusinya.",
    quote_en:
      "The review showed that my project bullets were wordy without clear outcomes. Tightening them made my contributions much easier for recruiters to scan.",
    channel: "wa",
    sort_order: 4,
    published: true,
  },
  {
    id: "00000000-0000-4000-8000-100000000005",
    initials: "AR",
    name: "Aul** R******",
    role_id: "Kandidat MT BUMN, Malang",
    role_en: "MT Candidate, Malang",
    service_id: "Jasa CV + Surat Lamaran",
    service_en: "CV + Cover Letter",
    quote_id:
      "Pesan sepaket sama surat lamaran dan draf email HRD biar nggak salah bahasa pas kirim berkas. Cepat responnya, formatnya rapi, tinggal ganti nama posisi saja tiap melamar.",
    quote_en:
      "Ordered the CV, cover letter, and HR email bundle so my tone stayed professional. Fast turnaround, neat formatting, and simple to adapt for each opening.",
    channel: "wa",
    sort_order: 5,
    published: true,
  },
  {
    id: "00000000-0000-4000-8000-100000000006",
    initials: "BS",
    name: "Bag** S******",
    role_id: "Quality Control, Gresik",
    role_en: "Quality Control, Gresik",
    service_id: "Rebranding LinkedIn",
    service_en: "LinkedIn Makeover",
    quote_id:
      "Headline dan bagian Tentang di LinkedIn sebelumnya masih kosong banget. Setelah dirapikan pakai kata kunci bidang manufaktur, beberapa rekruter mulai lihat profil dan ada yang chat nawarin posisi.",
    quote_en:
      "My LinkedIn headline and About section were practically empty before. After updating them with manufacturing keywords, recruiters started viewing my profile and messaging about roles.",
    channel: "wa",
    sort_order: 6,
    published: true,
  },
];

export const DEFAULT_CMS_FAQS: CmsFaq[] = [
  {
    id: "00000000-0000-4000-8000-200000000001",
    question_id: "Semua template aman dibaca sistem ATS?",
    question_en: "Are all templates ATS-safe?",
    answer_id:
      "Ya. Satu kolom A4 dengan font tersemat agar teks terbaca urut oleh mesin ATS.",
    answer_en:
      "Yes. Single-column A4 with embedded fonts parses cleanly in order.",
    sort_order: 1,
    published: true,
  },
  {
    id: "00000000-0000-4000-8000-200000000002",
    question_id: "Layanan karier apa saja yang tersedia?",
    question_en: "What career services are available?",
    answer_id:
      "CV PDF, bundel CV + surat & email lamaran HRD, Review CV ATS tertulis, dan Rebranding LinkedIn.",
    answer_en:
      "ATS CV PDF, CV + Cover Letter & HR Email bundle, written CV Review, and LinkedIn Makeover.",
    sort_order: 2,
    published: true,
  },
  {
    id: "00000000-0000-4000-8000-200000000003",
    question_id: "Bagaimana cara kerja 2 ekspor PDF gratis?",
    question_en: "How do the 2 free PDF exports work?",
    answer_id:
      "Tiap akun dapat 2 ekspor A4 bebas watermark tanpa kartu kredit; edit sepuasnya sebelum ekspor.",
    answer_en:
      "Every account gets 2 watermark-free A4 exports; edit freely before exporting.",
    sort_order: 3,
    published: true,
  },
  {
    id: "00000000-0000-4000-8000-200000000004",
    question_id: "Pesan jasa perlu akun?",
    question_en: "Do I need an account to order?",
    answer_id:
      "Tidak. Pilih paket, isi formnya, lalu kamu langsung dapat kode lacak. Pembayaran dikonfirmasi lewat WhatsApp.",
    answer_en:
      "No. Pick a package, fill in the form, and you get a tracking code right away. Payment is confirmed on WhatsApp.",
    sort_order: 4,
    published: true,
  },
  {
    id: "00000000-0000-4000-8000-200000000005",
    question_id: "Apa maksud satu kali pengerjaan, tanpa revisi?",
    question_en: "What does one-time service with no revisions mean?",
    answer_id:
      "Dokumen dirapikan satu kali berdasarkan data yang kamu kirim di awal.",
    answer_en:
      "Your document is finalized in a single pass from the notes you provide.",
    sort_order: 5,
    published: true,
  },
];

const SERVICE_PREVIEW_BY_PRODUCT: Record<CareerServiceId, string> = {
  cv: "/assets/service-preview-cv.webp",
  bundle: "/assets/service-preview-bundle.webp",
  review: "/assets/service-preview-review.webp",
  linkedin: "/assets/service-preview-linkedin.webp",
};

const SERVICE_PROMO_DEFAULTS: Record<
  CareerServiceId,
  { compare_at_price: number; badge_id: string; badge_en: string; highlight: boolean }
> = {
  cv: { compare_at_price: 20000, badge_id: "Hemat 50%", badge_en: "Save 50%", highlight: false },
  bundle: { compare_at_price: 30000, badge_id: "Paling Laris", badge_en: "Best Seller", highlight: true },
  review: { compare_at_price: 20000, badge_id: "Audit Cepat", badge_en: "Fast Audit", highlight: false },
  linkedin: { compare_at_price: 35000, badge_id: "Profil HRD", badge_en: "Recruiter Ready", highlight: false },
};

export const DEFAULT_CMS_SERVICES: CmsService[] = CAREER_SERVICE_PACKAGES.map(
  (pkg, index) => ({
    product: pkg.product,
    name_id: pkg.name[0],
    name_en: pkg.name[1],
    price: pkg.defaultPrice,
    compare_at_price: SERVICE_PROMO_DEFAULTS[pkg.product].compare_at_price,
    is_starting_price: Boolean(pkg.isStartingPrice),
    badge_id: SERVICE_PROMO_DEFAULTS[pkg.product].badge_id,
    badge_en: SERVICE_PROMO_DEFAULTS[pkg.product].badge_en,
    highlight: SERVICE_PROMO_DEFAULTS[pkg.product].highlight,
    deliverable_id: pkg.deliverable[0],
    deliverable_en: pkg.deliverable[1],
    languages_id: pkg.languages[0],
    languages_en: pkg.languages[1],
    cta_id: pkg.cta[0],
    cta_en: pkg.cta[1],
    preview_image: SERVICE_PREVIEW_BY_PRODUCT[pkg.product],
    sort_order: index + 1,
    published: true,
  }),
);

export const DEFAULT_CMS_COMPANIES: CmsCompany[] = [
  { id: "00000000-0000-4000-8000-300000000001", name: "Pertamina", logo_url: "/assets/logos/pertamina.svg", row_group: "top", width: 136, height: 32, is_tall: false, sort_order: 1, published: true },
  { id: "00000000-0000-4000-8000-300000000002", name: "Bank Mandiri", logo_url: "/assets/logos/mandiri.svg", row_group: "top", width: 112, height: 32, is_tall: false, sort_order: 2, published: true },
  { id: "00000000-0000-4000-8000-300000000003", name: "Telkom Indonesia", logo_url: "/assets/logos/telkom.svg", row_group: "top", width: 76, height: 42, is_tall: true, sort_order: 3, published: true },
  { id: "00000000-0000-4000-8000-300000000004", name: "BCA", logo_url: "/assets/logos/bca.svg", row_group: "top", width: 98, height: 31, is_tall: false, sort_order: 4, published: true },
  { id: "00000000-0000-4000-8000-300000000005", name: "BRI", logo_url: "/assets/logos/bri.svg", row_group: "top", width: 88, height: 33, is_tall: false, sort_order: 5, published: true },
  { id: "00000000-0000-4000-8000-300000000006", name: "Astra International", logo_url: "/assets/logos/astra.svg", row_group: "top", width: 164, height: 25, is_tall: false, sort_order: 6, published: true },
  { id: "00000000-0000-4000-8000-300000000007", name: "Bank BNI", logo_url: "/assets/logos/bni.svg", row_group: "top", width: 102, height: 30, is_tall: false, sort_order: 7, published: true },
  { id: "00000000-0000-4000-8000-300000000008", name: "PLN", logo_url: "/assets/logos/pln.svg", row_group: "top", width: 92, height: 33, is_tall: false, sort_order: 8, published: true },
  { id: "00000000-0000-4000-8000-300000000009", name: "Shopee", logo_url: "/assets/logos/shopee.svg", row_group: "bottom", width: 104, height: 33, is_tall: false, sort_order: 1, published: true },
  { id: "00000000-0000-4000-8000-300000000010", name: "Gojek", logo_url: "/assets/logos/gojek.svg", row_group: "bottom", width: 116, height: 27, is_tall: false, sort_order: 2, published: true },
  { id: "00000000-0000-4000-8000-300000000011", name: "Tokopedia", logo_url: "/assets/logos/tokopedia.svg", row_group: "bottom", width: 132, height: 29, is_tall: false, sort_order: 3, published: true },
  { id: "00000000-0000-4000-8000-300000000012", name: "Traveloka", logo_url: "/assets/logos/traveloka.webp", row_group: "bottom", width: 136, height: 30, is_tall: false, sort_order: 4, published: true },
  { id: "00000000-0000-4000-8000-300000000013", name: "Unilever Indonesia", logo_url: "/assets/logos/unilever.svg", row_group: "bottom", width: 38, height: 42, is_tall: true, sort_order: 5, published: true },
  { id: "00000000-0000-4000-8000-300000000014", name: "Grab Indonesia", logo_url: "/assets/logos/grab.svg", row_group: "bottom", width: 86, height: 31, is_tall: false, sort_order: 6, published: true },
  { id: "00000000-0000-4000-8000-300000000015", name: "Garuda Indonesia", logo_url: "/assets/logos/garuda.svg", row_group: "bottom", width: 162, height: 30, is_tall: false, sort_order: 7, published: true },
  { id: "00000000-0000-4000-8000-300000000016", name: "Bank BSI", logo_url: "/assets/logos/bsi.svg", row_group: "bottom", width: 118, height: 33, is_tall: false, sort_order: 8, published: true },
];

export const DEFAULT_CMS_SITE_SETTINGS: CmsSiteSettings = {
  whatsapp_number: DEFAULT_WHATSAPP_NUMBER,
  service_estimate: "",
  hero_title_id: "Siapkan CV, surat lamaran, dan langkah kariermu.",
  hero_title_en: "Prepare your CV, cover letter, and next career step.",
  closing_title_id: "Siap kirim lamaran berikutnya?",
  closing_title_en: "Ready to send your next application?",
  closing_lead_id:
    "Mulai gratis 2 ekspor PDF di editor, atau isi form dan biarkan tim kami yang menulis.",
  closing_lead_en:
    "Start with 2 free PDF exports, or fill in the form and let our team write it.",
  footer_desc_id:
    "Editor CV ATS, surat lamaran, dan jasa penulisan karier siap kirim. Bagian dari ekosistem ZekkTech di Mojokerto, Indonesia.",
  footer_desc_en:
    "ATS CV editor, cover letters, and ready-to-send career services. Part of the ZekkTech ecosystem in Mojokerto, Indonesia.",
  footer_tagline_id: "Arahkan Langkah Kariermu.",
  footer_tagline_en: "Direct Your Career Forward.",
};

export function buildDefaultPromoWhatsAppHref(
  whatsappNumber = DEFAULT_WHATSAPP_NUMBER,
  customMessage = "Halo Kak, saya mau pesan jasa pembuatan CV ATS Arahin Karier.",
): string {
  const num = normalizeWhatsAppNumber(whatsappNumber);
  return `https://wa.me/${num}?text=${encodeURIComponent(customMessage)}`;
}

export const DEFAULT_CMS_PROMO_POPUPS: CmsPromoPopup[] = [
  {
    id: "00000000-0000-4000-8000-400000000001",
    badge_id: "Jasa CV ATS Siap Kirim",
    badge_en: "Ready-to-Send ATS CV",
    title_id: "Poster Promo 1: Jasa Pembuatan CV ATS & Surat Lamaran",
    title_en: "Promo Poster 1: ATS CV & Cover Letter Service",
    description_id:
      "Isi form pesanan, kami rapikan jadi CV ATS A4 mulai Rp10.000 atau CV + Surat Lamaran mulai Rp15.000.",
    description_en:
      "Fill in the order form and we will craft an A4 ATS CV from Rp10.000 or a CV + Cover Letter from Rp15.000.",
    cta_label_id: "Pesan Jasa CV",
    cta_label_en: "Order CV Service",
    cta_href: "/order-form?product=cv",
    image_url: "/assets/promo-poster-cv.webp?v=2",
    interval_minutes: 5,
    open_in_new_tab: true,
    sort_order: 1,
    published: true,
  },
  {
    id: "00000000-0000-4000-8000-400000000002",
    badge_id: "Personal Branding & LinkedIn",
    badge_en: "Personal Branding & LinkedIn",
    title_id: "Poster Promo 2: Jasa Personal Branding & Rebranding LinkedIn",
    title_en: "Promo Poster 2: Personal Branding & LinkedIn Rebranding",
    description_id:
      "Optimasi Headline, About, Experience LinkedIn mulai Rp20.000 & Review Bedah CV mulai Rp10.000 agar profilmu makin dilirik rekruter.",
    description_en:
      "Optimize your LinkedIn Headline, About, and Experience from Rp20.000 plus ATS CV Review from Rp10.000 to stand out to recruiters.",
    cta_label_id: "Pesan Rebranding LinkedIn",
    cta_label_en: "Order LinkedIn Makeover",
    cta_href: "/order-form?product=linkedin",
    image_url: "/assets/promo-poster-branding.webp?v=2",
    interval_minutes: 5,
    open_in_new_tab: true,
    sort_order: 2,
    published: true,
  },
];

export const DEFAULT_PUBLIC_CMS: PublicCmsData = {
  testimonials: DEFAULT_CMS_TESTIMONIALS,
  faqs: DEFAULT_CMS_FAQS,
  services: DEFAULT_CMS_SERVICES,
  companies: DEFAULT_CMS_COMPANIES,
  promoPopups: DEFAULT_CMS_PROMO_POPUPS,
  settings: DEFAULT_CMS_SITE_SETTINGS,
};

/**
 * Teks bawaan lama yang masih tersimpan di database dari masa pemesanan lewat
 * WhatsApp. Hanya teks yang sama persis yang diganti, jadi suntingan admin aman.
 */
const LEGACY_ORDER_COPY = new Map<string, string>([
  ["Pesan lewat WhatsApp perlu akun?", "Pesan jasa perlu akun?"],
  ["Do WhatsApp orders require an account?", "Do I need an account to order?"],
  ["Tidak. Pilih paket dan bahasa langsung di popup WhatsApp tanpa login.", "Tidak. Pilih paket, isi formnya, lalu kamu langsung dapat kode lacak. Pembayaran dikonfirmasi lewat WhatsApp."],
  ["No. Pick your package and language in the WhatsApp popup without signing in.", "No. Pick a package, fill in the form, and you get a tracking code right away. Payment is confirmed on WhatsApp."],
  ["Mulai gratis 2 ekspor PDF di editor atau pesan langsung via WhatsApp.", "Mulai gratis 2 ekspor PDF di editor, atau isi form dan biarkan tim kami yang menulis."],
  ["Start with 2 free PDF exports or order directly via WhatsApp.", "Start with 2 free PDF exports, or fill in the form and let our team write it."],
  ["Kirim data pengalamanmu lewat WhatsApp, kami rapikan jadi CV ATS A4 mulai Rp10.000 atau Bundel CV + Surat Lamaran Rp15.000.", "Isi form pesanan, kami rapikan jadi CV ATS A4 mulai Rp10.000 atau CV + Surat Lamaran mulai Rp15.000."],
  ["Send your experience notes on WhatsApp and we will craft an A4 ATS CV from Rp10.000 or CV + Cover Letter Bundle for Rp15.000.", "Fill in the order form and we will craft an A4 ATS CV from Rp10.000 or a CV + Cover Letter from Rp15.000."],
  ["Pesan Jasa CV via WhatsApp", "Pesan Jasa CV"],
  ["Order CV Service on WhatsApp", "Order CV Service"],
  ["Upgrade Personal Branding via WhatsApp", "Pesan Rebranding LinkedIn"],
  ["Upgrade Personal Branding on WhatsApp", "Order LinkedIn Makeover"],
  [buildDefaultPromoWhatsAppHref(), "/order-form?product=cv"],
  ["Optimasi Headline, About, Experience LinkedIn mulai Rp25.000 & Review Bedah CV Rp15.000 agar profilmu makin dilirik rekruter.", "Optimasi Headline, About, Experience LinkedIn mulai Rp20.000 & Review Bedah CV mulai Rp10.000 agar profilmu makin dilirik rekruter."],
  ["Optimize your LinkedIn Headline, About, and Experience from Rp25.000 plus ATS CV Review for Rp15.000 to stand out to recruiters.", "Optimize your LinkedIn Headline, About, and Experience from Rp20.000 plus ATS CV Review from Rp10.000 to stand out to recruiters."],
  // Aset disimpan browser setahun, jadi poster yang dibetulkan memakai penanda versi
  ["/assets/promo-poster-cv.webp", "/assets/promo-poster-cv.webp?v=2"],
  ["/assets/promo-poster-branding.webp", "/assets/promo-poster-branding.webp?v=2"],
  [
    buildDefaultPromoWhatsAppHref(
      DEFAULT_WHATSAPP_NUMBER,
      "Halo Kak, saya tertarik pesan jasa Personal Branding & Rebranding LinkedIn di Arahin Karier.",
    ),
    "/order-form?product=linkedin",
  ],
]);

function refreshFields<T extends object>(row: T): T {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      typeof value === "string" ? (LEGACY_ORDER_COPY.get(value) ?? value) : value,
    ]),
  ) as T;
}

export function refreshLegacyOrderCopy(cms: PublicCmsData): PublicCmsData {
  return {
    ...cms,
    faqs: cms.faqs.map(refreshFields),
    promoPopups: cms.promoPopups.map(refreshFields),
    settings: refreshFields(cms.settings),
  };
}

export function mergeServiceConfigFromCms(
  base: ServiceCatalogConfig,
  cms: PublicCmsData,
): ServiceCatalogConfig {
  const cvSvc = cms.services.find((s) => s.product === "cv");
  const bundleSvc = cms.services.find((s) => s.product === "bundle");
  return {
    whatsappNumber: normalizeWhatsAppNumber(
      cms.settings.whatsapp_number || base.whatsappNumber,
    ),
    prices: {
      cv: cvSvc ? cvSvc.price : base.prices.cv,
      bundle: bundleSvc ? bundleSvc.price : base.prices.bundle,
    },
    estimate: cms.settings.service_estimate || base.estimate,
  };
}
