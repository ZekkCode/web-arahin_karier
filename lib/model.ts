import { z } from "zod";
import type { ImpactMetrics, ImpactRecord } from "./impact";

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
  "organizations",
  "projects",
  "certificates",
  "awards",
  "skills",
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
  links: ["Tautan", "Links"],
  summary: ["Tentang Saya", "Summary"],
  experience: ["Pengalaman", "Experience"],
  education: ["Pendidikan", "Education"],
  organizations: ["Organisasi", "Organizations"],
  projects: ["Proyek", "Projects"],
  certificates: ["Sertifikat", "Certifications"],
  awards: ["Penghargaan", "Awards"],
  skills: ["Kemampuan", "Skills"],
  languages: ["Bahasa", "Languages"],
};
const item = z.object({
  title: short,
  detail: short,
  body: long,
  visible: z.boolean(),
});
export type Item = z.infer<typeof item>;
export const emptyItem: Item = {
  title: "",
  detail: "",
  body: "",
  visible: true,
};
export const profile = z.object({
  name: short,
  email: short,
  phone: short,
  location: short,
  items: z.partialRecord(z.enum(entries), z.array(item).max(40)),
  order: z
    .array(z.enum(entries))
    .max(entries.length)
    .refine((x) => new Set(x).size === x.length),
});
export type Profile = z.infer<typeof profile>;
export const blankProfile: Profile = {
  name: "",
  email: "",
  phone: "",
  location: "",
  items: {},
  order: [...entries],
};
export const cvFontIds = [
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
};
export const cvFonts: readonly CvFontEntry[] = [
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
    name: "Classic ATS",
    description: "",
    published: true,
    premium: false,
    settings: {},
  },
  {
    slug: "starter",
    version: 1,
    name: "Starter ATS",
    description: "",
    published: true,
    premium: false,
    settings: {},
  },
  {
    slug: "modern",
    version: 1,
    name: "Modern ATS",
    description: "",
    published: true,
    premium: false,
    settings: {},
  },
];
export const letterFields = [
  "recipient",
  "company",
  "opening",
  "body",
  "closing",
  "signature",
] as const;
export const letterLabels = {
  recipient: ["Penerima", "Recipient"],
  company: ["Perusahaan", "Company"],
  opening: ["Pembuka", "Opening"],
  body: ["Isi surat", "Body"],
  closing: ["Penutup", "Closing"],
  signature: ["Tanda tangan", "Signature"],
} as const;
export const documentData = z.object({
  title: short.min(1),
  target: short,
  kind: z.enum(["cv", "letter"]),
  language: locale,
  needsTranslation: z.boolean(),
  font: safeDraftFont,
  fontSize: z.number().int().min(9).max(12).optional(),
  template,
  profile,
  letter: z.object({
    recipient: short,
    company: short,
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
  if (tplFont === "sans" || !tplFont) return "arial";
  return (cvFontIds as readonly string[]).includes(tplFont)
    ? (tplFont as CvFontId)
    : "arial";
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
    template: defaultTemplates[0],
    profile: structuredClone(source),
    letter: {
      recipient: "",
      company: "",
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
  email: "nadia@example.com",
  location: "Surabaya, Indonesia",
  items: {
    summary: [
      {
        ...emptyItem,
        body: "Desainer produk yang merancang antarmuka untuk layanan pendidikan dan usaha kecil.",
      },
    ],
    experience: [
      {
        ...emptyItem,
        title: "Product Design Intern",
        detail: "Studio Reka · 2025-2026",
        body: "Merancang alur pendaftaran dan menguji prototipe bersama enam pengguna.",
      },
    ],
    education: [
      {
        ...emptyItem,
        title: "S1 Desain Komunikasi Visual",
        detail: "Universitas Contoh · 2022-2026",
      },
    ],
    projects: [
      {
        ...emptyItem,
        title: "Kelas Sore",
        detail: "Studi kasus desain",
        body: "Membuat prototipe pemesanan kelas dengan Figma.",
      },
    ],
    skills: [{ ...emptyItem, title: "Figma · Riset pengguna · Prototyping" }],
  },
});
sample.target = "Product Designer";
