import { z } from "zod";
import type { ImpactMetrics, ImpactRecord } from "./impact";
import type { StoredCvIntake } from "./cv-intake";

// Disable Zod v4 JIT `new Function()` probe so strict CSP (without 'unsafe-eval') emits zero violations.
z.config({ jitless: true });

export const locale = z.enum(["id", "en"]);
export type Locale = z.infer<typeof locale>;
export function tr(lang: Locale, id: string, en: string) {
  return lang === "id" ? id : en;
}
export function word(lang: Locale, pair: readonly [string, string]) {
  return pair[lang === "id" ? 0 : 1];
}

const short = z.string().trim().max(250);
const long = z.string().trim().max(5000);
export const uuid = z.string().uuid();
export const sections = [
  "name",
  "email",
  "phone",
  "location",
  "links",
  "summary",
  "experience",
  "education",
  "projects",
  "organizations",
  "ambassador",
  "awards",
  "publications",
  "skills",
  "certificates",
  "languages",
] as const;
export const entries = sections.slice(4) as Exclude<
  (typeof sections)[number],
  "name" | "email" | "phone" | "location"
>[];
export type Section = (typeof sections)[number];
export const labels: Record<Section, [string, string]> = {
  name: ["Nama lengkap", "Full name"],
  email: ["Email", "Email"],
  phone: ["Telepon", "Phone"],
  location: ["Lokasi", "Location"],
  links: ["Tautan & Info", "Links & Badges"],
  summary: ["Tentang Saya", "About Me"],
  experience: ["Pengalaman Kerja", "Work Experience"],
  education: ["Pendidikan", "Education"],
  projects: ["Proyek Unggulan", "Featured Projects"],
  organizations: ["Pengalaman Organisasi", "Organizational Experience"],
  ambassador: ["Program Duta", "Ambassador Programs"],
  awards: ["Prestasi", "Awards"],
  publications: ["Publikasi", "Publications"],
  skills: ["Kemampuan", "Skills"],
  certificates: ["Sertifikasi", "Certifications"],
  languages: ["Bahasa", "Languages"],
};
const safeOptionalUrl = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() : undefined),
  z.string().max(400).optional(),
);
const item = z.object({
  title: short,
  organization: short.optional(),
  detail: short,
  linkLabel: short.optional(),
  linkUrl: safeOptionalUrl,
  body: long,
  visible: z.boolean(),
});
export type Item = z.infer<typeof item>;
export const emptyItem: Item = {
  title: "",
  organization: "",
  detail: "",
  linkLabel: "",
  linkUrl: "",
  body: "",
  visible: true,
};
const safePhoto = z.preprocess(
  (value) => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    if (!trimmed) return "";
    if (/^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
      return trimmed;
    }
    return "";
  },
  z.string().max(260_000).optional(),
);
export const profile = z.object({
  name: short,
  headline: short.optional(),
  email: short,
  phone: short,
  location: short,
  photo: safePhoto,
  showPhoto: z.boolean().optional(),
  items: z.partialRecord(z.enum(entries), z.array(item).max(40)),
  order: z
    .array(z.enum(entries))
    .max(entries.length)
    .refine((x) => new Set(x).size === x.length),
});
export type Profile = z.infer<typeof profile>;
export const blankProfile: Profile = {
  name: "",
  headline: "",
  email: "",
  phone: "",
  location: "",
  photo: "",
  showPhoto: false,
  items: {},
  order: [...entries],
};
export const cvFontIds = [
  "inter",
  "arial",
  "calibri",
  "helvetica",
  "aptos",
  "times-new-roman",
  "cambria",
  "georgia",
  "garamond",
] as const;
export type CvFontId = (typeof cvFontIds)[number];
export type FontAvailability = Partial<Record<CvFontId, boolean>>;
export type CvFontEntry = {
  id: CvFontId;
  label: string;
  group: "sans" | "serif";
  primaryCss: string;
  fallbackName: string;
  fallbackSlug: string;
  generic: "sans-serif" | "serif";
  bundled?: boolean;
};
export const cvFonts: readonly CvFontEntry[] = [
  {
    id: "inter",
    label: "Inter",
    group: "sans",
    primaryCss: '"Inter"',
    fallbackName: "Inter",
    fallbackSlug: "inter",
    generic: "sans-serif",
    bundled: true,
  },
  {
    id: "arial",
    label: "Arial",
    group: "sans",
    primaryCss: "Arial",
    fallbackName: "Arimo",
    fallbackSlug: "arimo",
    generic: "sans-serif",
  },
  {
    id: "calibri",
    label: "Calibri",
    group: "sans",
    primaryCss: "Calibri",
    fallbackName: "Carlito",
    fallbackSlug: "carlito",
    generic: "sans-serif",
  },
  {
    id: "helvetica",
    label: "Helvetica",
    group: "sans",
    primaryCss: "Helvetica",
    fallbackName: "Arimo",
    fallbackSlug: "arimo",
    generic: "sans-serif",
  },
  {
    id: "aptos",
    label: "Aptos",
    group: "sans",
    primaryCss: "Aptos",
    fallbackName: "Carlito",
    fallbackSlug: "carlito",
    generic: "sans-serif",
  },
  {
    id: "times-new-roman",
    label: "Times New Roman",
    group: "serif",
    primaryCss: '"Times New Roman"',
    fallbackName: "Tinos",
    fallbackSlug: "tinos",
    generic: "serif",
  },
  {
    id: "cambria",
    label: "Cambria",
    group: "serif",
    primaryCss: "Cambria",
    fallbackName: "Caladea",
    fallbackSlug: "caladea",
    generic: "serif",
  },
  {
    id: "georgia",
    label: "Georgia",
    group: "serif",
    primaryCss: "Georgia",
    fallbackName: "Gelasio",
    fallbackSlug: "gelasio",
    generic: "serif",
  },
  {
    id: "garamond",
    label: "Garamond",
    group: "serif",
    primaryCss: "Garamond",
    fallbackName: "EB Garamond",
    fallbackSlug: "eb-garamond",
    generic: "serif",
  },
];
export const cvFontEnum = z.enum(cvFontIds);
const safeDraftFont = z.preprocess(
  (value) => (cvFontEnum.safeParse(value).success ? value : undefined),
  cvFontEnum.optional(),
);
const safeTemplateFont = z.preprocess(
  (value) =>
    z.enum(["sans", "serif", ...cvFontIds]).safeParse(value).success
      ? value
      : undefined,
  z.enum(["sans", "serif", ...cvFontIds]).optional(),
);
export function getCvFont(id: CvFontId): CvFontEntry {
  return cvFonts.find((entry) => entry.id === id) ?? cvFonts[0];
}
export const templateSettings = z.object({
  font: safeTemplateFont,
  size: z.number().int().min(9).max(12).optional(),
  accent: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
  order: z
    .array(z.enum(entries))
    .max(entries.length)
    .refine((x) => new Set(x).size === x.length)
    .optional(),
});
export const template = z.object({
  slug: z.enum(["classic", "starter", "modern"]),
  version: z.number().int().positive(),
  name: short,
  description: short,
  published: z.boolean(),
  premium: z.boolean(),
  settings: templateSettings,
});
export type Template = z.infer<typeof template>;
export const defaultTemplates: Template[] = [
  {
    slug: "classic",
    version: 1,
    name: "Arahin Signature ATS",
    description: "",
    published: true,
    premium: false,
    settings: {},
  },
  {
    slug: "starter",
    version: 1,
    name: "Starter ATS (Pendidikan Dulu)",
    description: "",
    published: true,
    premium: false,
    settings: {},
  },
  {
    slug: "modern",
    version: 1,
    name: "Modern ATS (Aksen Garis)",
    description: "",
    published: true,
    premium: false,
    settings: {},
  },
];
export const cvDensities = ["airy", "normal", "tight"] as const;
export type CvDensity = (typeof cvDensities)[number];
export const letterFields = [
  "subject",
  "attachmentCount",
  "cityDate",
  "recipient",
  "company",
  "opening",
  "biodata",
  "body",
  "highlights",
  "attachments",
  "closing",
  "signature",
] as const;
export const letterLabels = {
  subject: ["Perihal", "Subject"],
  attachmentCount: ["Lampiran", "Attachments count"],
  cityDate: ["Kota & tanggal", "City & date"],
  recipient: ["Kepada / Penerima", "Recipient"],
  company: ["Perusahaan & alamat", "Company & address"],
  opening: ["Paragraf pembuka", "Opening paragraph"],
  biodata: ["Ringkasan biodata (opsional, 1 baris = Label: Isi)", "Brief biodata (optional, 1 line = Label: Value)"],
  body: ["Paragraf inti / motivasi", "Main body"],
  highlights: ["Poin keunggulan (opsional, 1 baris = 1 poin)", "Key highlights (optional, 1 line = 1 bullet)"],
  attachments: ["Daftar berkas lampiran (opsional, 1 baris = 1 berkas)", "Attachment checklist (optional, 1 per line)"],
  closing: ["Paragraf penutup", "Closing paragraph"],
  signature: ["Nama tanda tangan", "Signature name"],
} as const;
export const documentData = z.object({
  title: short.min(1),
  target: short,
  kind: z.enum(["cv", "letter"]),
  language: locale,
  needsTranslation: z.boolean(),
  font: safeDraftFont,
  fontSize: z.number().int().min(8).max(12).optional(),
  density: z.enum(cvDensities).optional(),
  template,
  profile,
  letter: z.object({
    recipient: short,
    company: short,
    subject: short.optional(),
    attachmentCount: short.optional(),
    cityDate: short.optional(),
    biodata: long.optional(),
    highlights: long.optional(),
    attachments: long.optional(),
    opening: long,
    body: long,
    closing: long,
    signature: short,
  }),
});
export type DocumentData = z.infer<typeof documentData>;
export function resolveDocumentFontId(
  data: Pick<DocumentData, "font" | "template">,
): CvFontId {
  if (data.font && (cvFontIds as readonly string[]).includes(data.font)) {
    return data.font;
  }
  const tplFont = data.template?.settings?.font;
  if (tplFont === "serif") return "georgia";
  if (tplFont === "sans" || !tplFont) return "inter";
  return (cvFontIds as readonly string[]).includes(tplFont)
    ? (tplFont as CvFontId)
    : "inter";
}
export function resolveDocumentFontSize(
  data: Pick<DocumentData, "fontSize" | "template">,
): number | undefined {
  return data.fontSize ?? data.template?.settings?.size;
}
export type Draft = {
  id: string;
  data: DocumentData;
  revision: number;
  updated_at: string;
};
export function newDraft(
  kind: DocumentData["kind"],
  language: Locale,
  source = blankProfile,
): DocumentData {
  return {
    title:
      kind === "cv"
        ? tr(language, "CV baru", "New CV")
        : tr(language, "Surat lamaran baru", "New cover letter"),
    target: "",
    kind,
    language,
    needsTranslation: false,
    density: "normal",
    template: defaultTemplates[0],
    profile: structuredClone(source),
    letter: {
      recipient: "",
      company: "",
      subject: "",
      attachmentCount: "",
      cityDate: "",
      biodata: "",
      highlights: "",
      attachments: "",
      opening: "",
      body: "",
      closing: "",
      signature: "",
    },
  };
}

const date = z.union([z.literal(""), z.iso.date()]);
const url = short.refine(
  (value) => !value || /^https?:\/\//i.test(value),
  "Gunakan URL http:// atau https://",
);
export const application = z.object({
  company: short.min(1),
  role: short.min(1),
  url,
  applied: date,
  followup: date,
  notes: long,
  status: z.enum(["saved", "sent", "interview", "offer", "closed"]),
  cv: uuid.nullable(),
  letter: uuid.nullable(),
});
export type Application = z.infer<typeof application>;
export type ApplicationRow = { id: string; data: Application };
export const blankApplication: Application = {
  company: "",
  role: "",
  url: "",
  applied: "",
  followup: "",
  notes: "",
  status: "saved",
  cv: null,
  letter: null,
};
export const product = z.enum(["cv", "bundle", "weekly", "monthly"]);
export const plan = z.object({
  code: z.enum(["weekly", "monthly"]),
  price: z.number().int().positive().nullable(),
  compare_at_price: z.number().int().positive().nullable().optional(),
  exports: z.number().int().min(0).max(1000),
  ai: z.number().int().min(0).max(1000),
  description: short,
  badge_id: z.string().trim().max(48).optional(),
  badge_en: z.string().trim().max(48).optional(),
});
export type Plan = z.infer<typeof plan>;

export const DEFAULT_EDITOR_PLANS: Plan[] = [
  {
    code: "weekly",
    price: 15000,
    compare_at_price: 25000,
    exports: 10,
    ai: 20,
    description: "Cocok untuk sprint melamar kerja 7 hari penuh.",
    badge_id: "Hemat 40%",
    badge_en: "Save 40%",
  },
  {
    code: "monthly",
    price: 39000,
    compare_at_price: 69000,
    exports: 35,
    ai: 80,
    description: "Akses 30 hari penuh untuk lamar banyak lowongan.",
    badge_id: "Paling Populer",
    badge_en: "Most Popular",
  },
];
export const orderDraftData = z.object({
  fullName: z.string().trim().max(150).default(""),
  targetRole: z.string().trim().max(160).default(""),
  contact: z.string().trim().max(160).default(""),
  experienceNotes: z.string().max(9000).default(""),
  letterNotes: z.string().max(2500).default(""),
  payment: z.enum(["manual", "gateway"]).optional(),
  reference: z.string().trim().max(150).default(""),
  requestId: uuid.optional(),
});
export type OrderDraftData = z.infer<typeof orderDraftData>;
export type OrderDraft = {
  id: string;
  product: "cv" | "bundle";
  language: Locale;
  data: OrderDraftData;
  updated_at: string;
};
export type Order = {
  id: string;
  product: z.infer<typeof product>;
  payment: "manual" | "gateway";
  status: "received" | "working" | "done";
  paid_at: string | null;
  amount: number;
  brief: string;
  language: Locale;
  payment_reference: string;
  delivery: string[];
  checkout_url: string | null;
  checkout_expires_at?: string | null;
  created_at?: string;
};
export type ExportRow = {
  id: string;
  snapshot: DocumentData;
  created_at: string;
  is_free: boolean;
  credit_order?: string | null;
};
export type Subscription = {
  order_id: string;
  starts_at: string;
  expires_at: string;
  exports: number;
  ai: number;
};
export type WorkspaceData = {
  email: string;
  owner: boolean;
  documents: Draft[];
  profile: Profile;
  templates: Template[];
  applications: ApplicationRow[];
  orders: Order[];
  orderDrafts?: OrderDraft[];
  plans: Plan[];
  subscriptions: Subscription[];
  exports: ExportRow[];
  freeLimit: number;
  freeSeparate: boolean;
  manualInstructions: string;
  gateway: boolean;
  servicePrices?: {
    cv: number | null;
    bundle: number | null;
  };
  serviceEstimate?: string;
  ai: boolean;
  fonts?: FontAvailability;
  impactRecords?: ImpactRecord[];
  impactMetrics?: ImpactMetrics;
  clientIntakes?: StoredCvIntake[];
};
export type OwnerCvData = {
  email: string;
  ownerName: string;
  primaryCvId: string;
  documents: Draft[];
  profile: Profile;
  templates: Template[];
  exports: ExportRow[];
  ai: boolean;
  fonts: FontAvailability;
};

export const sample = newDraft("cv", "id", {
  ...blankProfile,
  name: "Nadia Pratama",
  headline: "PRODUCT DESIGNER | UI/UX RESEARCHER",
  email: "nadia@example.com",
  phone: "081234567890",
  location: "Surabaya, Jawa Timur",
  items: {
    summary: [
      {
        ...emptyItem,
        body: "Desainer produk yang merancang antarmuka untuk **layanan pendidikan** dan **UMKM**, berpengalaman melakukan riset pengguna dan membangun sistem desain modular.",
      },
    ],
    experience: [
      {
        ...emptyItem,
        title: "Product Design Intern",
        organization: "Studio Reka",
        detail: "2025 - 2026",
        body: "Merancang ulang alur pendaftaran bagi **1.200+ pengguna** baru dan memangkas waktu onboarding sebesar **28%**.\nMenguji prototipe interaktif bersama **6 pengguna** dan menyusun **18 komponen** UI standar di Figma.",
      },
    ],
    education: [
      {
        ...emptyItem,
        title: "Universitas Contoh",
        organization: "S1 Desain Komunikasi Visual | **IPK 3.78/4.00**",
        detail: "2022 - 2026",
      },
    ],
    projects: [
      {
        ...emptyItem,
        title: "Kelas Sore",
        organization: "Studi Kasus Aplikasi Pemesanan Kelas",
        detail: "2025",
        body: "Membuat prototipe pemesanan kelas mencakup **8 alur layar** utama dengan Figma.",
      },
    ],
    skills: [
      {
        ...emptyItem,
        title: "Desain & Riset",
        body: "Figma, Design System, Wireframing, Riset Pengguna, Usability Testing, Prototyping",
      },
      {
        ...emptyItem,
        title: "Tools & Bahasa",
        body: "Notion, Maze, Miro | Bahasa Indonesia (Aktif), Bahasa Inggris (Menengah)",
      },
    ],
  },
});
sample.target = "Product Designer";
