import type { ServiceProduct } from "./intent";
import { tr, word, type Locale } from "./model";

export const DEFAULT_WHATSAPP_NUMBER = "62881081772005";

export type CareerServiceId = ServiceProduct | "review" | "linkedin";

export type ServiceCatalogConfig = {
  whatsappNumber: string;
  prices: {
    cv: number | null;
    bundle: number | null;
  };
  estimate: string;
};

export type CareerServiceSpec = {
  product: CareerServiceId;
  name: readonly [string, string];
  defaultPrice: number;
  isStartingPrice?: boolean;
  deliverable: readonly [string, string];
  languages: readonly [string, string];
  cta: readonly [string, string];
  sampleProduct?: ServiceProduct;
};

export const CAREER_SERVICE_PACKAGES: readonly CareerServiceSpec[] = [
  {
    product: "cv",
    name: ["CV PDF", "CV PDF"],
    defaultPrice: 10000,
    isStartingPrice: true,
    deliverable: [
      "1 file CV ATS format PDF A4 siap kirim",
      "1 ATS-ready A4 CV PDF ready to send",
    ],
    languages: [
      "Pilihan bahasa Indonesia atau English",
      "Indonesian or English output",
    ],
    cta: ["Pesan CV PDF", "Order CV PDF"],
    sampleProduct: "cv",
  },
  {
    product: "bundle",
    name: ["CV + Surat Lamaran", "CV + Cover Letter"],
    defaultPrice: 15000,
    isStartingPrice: true,
    deliverable: [
      "CV ATS PDF + surat lamaran + draf email lamaran HRD sepaket",
      "ATS CV PDF + cover letter + ready-to-send HR application email",
    ],
    languages: [
      "Pilihan bahasa Indonesia atau English",
      "Indonesian or English output",
    ],
    cta: ["Pesan CV + Surat Lamaran", "Order CV + Cover Letter"],
    sampleProduct: "bundle",
  },
  {
    product: "review",
    name: ["Review & Bedah CV ATS", "ATS CV Review & Audit"],
    defaultPrice: 10000,
    isStartingPrice: true,
    deliverable: [
      "Audit tertulis poin lemah CV, struktur ATS, dan daftar perbaikan",
      "Written audit of weak bullet points, ATS layout, and action items",
    ],
    languages: [
      "Catatan review dalam bahasa ID atau EN",
      "Review feedback in ID or EN",
    ],
    cta: ["Pesan Review CV", "Order CV Review"],
  },
  {
    product: "linkedin",
    name: ["Rebranding LinkedIn", "LinkedIn Makeover"],
    defaultPrice: 20000,
    isStartingPrice: true,
    deliverable: [
      "Optimasi Headline, bagian About/Tentang, dan kata kunci perekrut",
      "Headline, About summary, and recruiter-searchable keywords rewrite",
    ],
    languages: [
      "Profil LinkedIn bahasa Indonesia atau English",
      "Indonesian or English LinkedIn copy",
    ],
    cta: ["Pesan Rebranding LinkedIn", "Order LinkedIn Makeover"],
  },
];

export const DEFAULT_SERVICE_CONFIG: ServiceCatalogConfig = {
  whatsappNumber: DEFAULT_WHATSAPP_NUMBER,
  prices: {
    cv: 10000,
    bundle: 15000,
  },
  estimate: "",
};

export function normalizeWhatsAppNumber(raw?: string | null): string {
  const digits = (raw ?? "").replace(/\D+/g, "");
  if (!digits) return DEFAULT_WHATSAPP_NUMBER;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("62")) return digits;
  return digits;
}

export function getCareerServiceSpec(
  serviceId: CareerServiceId,
): CareerServiceSpec {
  return (
    CAREER_SERVICE_PACKAGES.find((item) => item.product === serviceId) ??
    CAREER_SERVICE_PACKAGES[0]
  );
}

export function resolveCareerServicePrices(
  config: ServiceCatalogConfig,
): Record<CareerServiceId, number> {
  return {
    cv: config.prices.cv ?? getCareerServiceSpec("cv").defaultPrice,
    bundle: config.prices.bundle ?? getCareerServiceSpec("bundle").defaultPrice,
    review: getCareerServiceSpec("review").defaultPrice,
    linkedin: getCareerServiceSpec("linkedin").defaultPrice,
  };
}

export function formatRupiahCompact(amount: number, lang: Locale): string {
  const formatted = new Intl.NumberFormat(lang === "id" ? "id-ID" : "en-US", {
    maximumFractionDigits: 0,
  }).format(amount);
  return `Rp${formatted}`;
}

export function formatCareerServicePrice(
  serviceId: CareerServiceId,
  config: ServiceCatalogConfig,
  lang: Locale,
): string {
  const spec = getCareerServiceSpec(serviceId);
  const amount =
    serviceId === "cv" || serviceId === "bundle"
      ? config.prices[serviceId]
      : spec.defaultPrice;
  if (amount === null) {
    return tr(lang, "Harga belum diatur", "Price unavailable");
  }
  const base = formatRupiahCompact(amount, lang);
  if (spec.isStartingPrice) {
    return `${tr(lang, "mulai ", "from ")}${base}`;
  }
  return base;
}

export function formatServicePackagePrice(
  product: ServiceProduct,
  config: ServiceCatalogConfig,
  lang: Locale,
): string {
  return formatCareerServicePrice(product, config, lang);
}

export function formatHeroStartingPrice(
  config: ServiceCatalogConfig,
  lang: Locale,
): string {
  const amount = config.prices.cv ?? config.prices.bundle;
  if (amount === null) {
    return tr(lang, "Harga tersedia di detail paket.", "Check package details.");
  }
  return `${tr(lang, "Mulai ", "From ")}${formatRupiahCompact(amount, lang)}.`;
}

export function buildWhatsAppOrderMessage(
  product: CareerServiceId,
  documentLanguage: Locale,
  uiLang: Locale,
): string {
  const spec = getCareerServiceSpec(product);
  const packageName = word(uiLang, spec.name);
  const docLangLabel =
    documentLanguage === "id"
      ? tr(uiLang, "Indonesia", "Indonesian")
      : "English";

  if (uiLang === "en") {
    return `Hi Kak Zakaria, I would like to order ${packageName} on Arahin Karier. Document language: ${docLangLabel}. Could you let me know what details I need to prepare and the estimated turnaround time?`;
  }
  return `Halo Kak Zakaria, saya mau pesan ${packageName} Arahin Karier. Bahasa dokumen: ${docLangLabel}. Bisa info data yang perlu saya siapkan dan estimasi pengerjaannya?`;
}

export function buildWhatsAppOrderUrl(
  config: Pick<ServiceCatalogConfig, "whatsappNumber">,
  product: CareerServiceId,
  documentLanguage: Locale,
  uiLang: Locale,
): string {
  const phone = normalizeWhatsAppNumber(config.whatsappNumber);
  const text = buildWhatsAppOrderMessage(product, documentLanguage, uiLang);
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
