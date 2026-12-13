import { z } from "zod";
import type { Locale } from "./model";

export const voucherAppliesToSchema = z.enum(["all", "plans", "services"]);
export type VoucherAppliesTo = z.infer<typeof voucherAppliesToSchema>;

export const voucherDiscountTypeSchema = z.enum(["percent", "fixed"]);
export type VoucherDiscountType = z.infer<typeof voucherDiscountTypeSchema>;

export const promoVoucherSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,32}$/, "Kode promo harus 3-32 karakter (A-Z, 0-9, -, _)"),
  discount_type: voucherDiscountTypeSchema,
  discount_value: z.number().int().min(1).max(1_000_000),
  min_amount: z.number().int().min(0).max(10_000_000).default(0),
  max_uses: z.number().int().min(1).max(1_000_000).nullable().optional(),
  used_count: z.number().int().min(0).default(0),
  applies_to: voucherAppliesToSchema.default("all"),
  active: z.boolean().default(true),
  expires_at: z.string().trim().max(64).nullable().optional(),
  note_id: z.string().trim().max(240).default(""),
  note_en: z.string().trim().max(240).default(""),
});

export type PromoVoucher = z.infer<typeof promoVoucherSchema>;

export const DEFAULT_PROMO_VOUCHERS: PromoVoucher[] = [
  {
    code: "LAUNCH20",
    discount_type: "percent",
    discount_value: 20,
    min_amount: 10000,
    max_uses: 500,
    used_count: 14,
    applies_to: "all",
    active: true,
    expires_at: null,
    note_id: "Promo peluncuran: hemat 20% untuk semua paket Editor & Jasa CV.",
    note_en: "Launch promo: save 20% on all Editor plans and CV services.",
  },
  {
    code: "FRESHGRAD",
    discount_type: "fixed",
    discount_value: 5000,
    min_amount: 15000,
    max_uses: 300,
    used_count: 27,
    applies_to: "all",
    active: true,
    expires_at: null,
    note_id: "Khusus fresh graduate: potongan langsung Rp5.000 (min. transaksi Rp15.000).",
    note_en: "Fresh graduate special: instant Rp5,000 off (min. Rp15,000 spend).",
  },
];

export type VoucherEvaluation =
  | {
      valid: true;
      voucher: PromoVoucher;
      originalAmount: number;
      discountAmount: number;
      finalAmount: number;
      label_id: string;
      label_en: string;
    }
  | {
      valid: false;
      reason:
        | "NOT_FOUND"
        | "INACTIVE"
        | "EXPIRED"
        | "QUOTA_EXCEEDED"
        | "SCOPE_MISMATCH"
        | "MIN_AMOUNT";
      minAmount?: number;
    };

export function evaluateVoucher(input: {
  code: string;
  amount: number;
  scope: "plans" | "services";
  vouchers: PromoVoucher[];
  now?: Date;
}): VoucherEvaluation {
  const normalized = input.code.trim().toUpperCase();
  const voucher = input.vouchers.find((v) => v.code.toUpperCase() === normalized);
  if (!voucher) return { valid: false, reason: "NOT_FOUND" };
  if (!voucher.active) return { valid: false, reason: "INACTIVE" };

  const now = input.now ?? new Date();
  if (voucher.expires_at) {
    const exp = new Date(voucher.expires_at);
    if (!Number.isNaN(exp.getTime()) && exp.getTime() <= now.getTime()) {
      return { valid: false, reason: "EXPIRED" };
    }
  }
  if (voucher.max_uses !== null && voucher.max_uses !== undefined && voucher.used_count >= voucher.max_uses) {
    return { valid: false, reason: "QUOTA_EXCEEDED" };
  }
  if (voucher.applies_to !== "all" && voucher.applies_to !== input.scope) {
    return { valid: false, reason: "SCOPE_MISMATCH" };
  }
  if (input.amount < voucher.min_amount) {
    return { valid: false, reason: "MIN_AMOUNT", minAmount: voucher.min_amount };
  }

  const rawDiscount =
    voucher.discount_type === "percent"
      ? Math.round((input.amount * Math.min(90, voucher.discount_value)) / 100)
      : voucher.discount_value;
  const discountAmount = Math.max(0, Math.min(input.amount, rawDiscount));
  const finalAmount = Math.max(0, input.amount - discountAmount);

  const label_id =
    voucher.discount_type === "percent"
      ? `Diskon ${Math.min(90, voucher.discount_value)}%`
      : `Potongan Rp${voucher.discount_value.toLocaleString("id-ID")}`;
  const label_en =
    voucher.discount_type === "percent"
      ? `${Math.min(90, voucher.discount_value)}% off`
      : `Rp${voucher.discount_value.toLocaleString("id-ID")} off`;

  return {
    valid: true,
    voucher,
    originalAmount: input.amount,
    discountAmount,
    finalAmount,
    label_id,
    label_en,
  };
}

export function voucherErrorMessage(
  result: Extract<VoucherEvaluation, { valid: false }>,
  lang: Locale,
): string {
  const id = lang === "id";
  switch (result.reason) {
    case "NOT_FOUND":
      return id ? "Kode promo tidak ditemukan." : "Promo code not found.";
    case "INACTIVE":
      return id ? "Kode promo sedang tidak aktif." : "Promo code is currently inactive.";
    case "EXPIRED":
      return id ? "Masa berlaku kode promo sudah habis." : "Promo code has expired.";
    case "QUOTA_EXCEEDED":
      return id ? "Kuota pemakaian kode promo sudah penuh." : "Promo code usage limit reached.";
    case "SCOPE_MISMATCH":
      return id
        ? "Kode promo ini tidak berlaku untuk jenis paket yang dipilih."
        : "This promo code does not apply to the selected package type.";
    case "MIN_AMOUNT":
      return id
        ? `Minimum transaksi Rp${(result.minAmount ?? 0).toLocaleString("id-ID")} untuk memakai kode ini.`
        : `Minimum spend of Rp${(result.minAmount ?? 0).toLocaleString("id-ID")} required.`;
  }
}

export const trackingStageSchema = z.enum(["queued", "drafting", "qa", "ready"]);
export type TrackingStage = z.infer<typeof trackingStageSchema>;

export const TRACKING_STAGES: {
  key: TrackingStage;
  step: number;
  label_id: string;
  label_en: string;
  desc_id: string;
  desc_en: string;
}[] = [
  {
    key: "queued",
    step: 1,
    label_id: "Menunggu Data",
    label_en: "Data Received",
    desc_id: "Pesanan tercatat dan antrean pengerjaan sedang disiapkan oleh tim.",
    desc_en: "Your order is logged and queued for our writing team.",
  },
  {
    key: "drafting",
    step: 2,
    label_id: "Sedang Disusun",
    label_en: "In Drafting",
    desc_id: "Tim menata struktur pengalaman, kata kunci ATS, dan layout A4 rapi.",
    desc_en: "Our writer is structuring your experience, ATS keywords, and A4 layout.",
  },
  {
    key: "qa",
    step: 3,
    label_id: "Quality Check",
    label_en: "Quality Check",
    desc_id: "Pengecekan ejaan, konsistensi tanggal, margin, dan keterbacaan ATS.",
    desc_en: "Reviewing spelling, timeline consistency, margins, and ATS parsing.",
  },
  {
    key: "ready",
    step: 4,
    label_id: "Siap Dikirim",
    label_en: "Ready to Deliver",
    desc_id: "Dokumen PDF final selesai dan dikirim melalui WhatsApp / ruang kerja.",
    desc_en: "Final PDF files are complete and delivered via WhatsApp / workspace.",
  },
];

export const publicOrderTrackingSchema = z.object({
  tracking_code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{4,24}$/),
  client_alias: z.string().trim().min(1).max(40),
  product_name_id: z.string().trim().min(1).max(100),
  product_name_en: z.string().trim().min(1).max(100),
  stage: trackingStageSchema,
  estimated_done_at: z.string().trim().max(80).default(""),
  note_id: z.string().trim().max(260).default(""),
  note_en: z.string().trim().max(260).default(""),
  updated_at: z.string().trim().max(64),
});

export type PublicOrderTracking = z.infer<typeof publicOrderTrackingSchema>;

/** Masks personal names strictly for public tracking display (e.g. "Raka Pratama" -> "R***a P."). */
export function maskClientName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return "K***n";
  // Strip email domains if an email was accidentally supplied
  const base = cleaned.includes("@") ? cleaned.split("@")[0] : cleaned;
  const parts = base.split(/[\s._-]+/).filter(Boolean);
  const first = parts[0] || "K";
  const maskedFirst =
    first.length <= 2
      ? `${first[0]}***`
      : `${first[0]}***${first[first.length - 1]}`;
  if (parts.length > 1 && parts[1][0]) {
    return `${maskedFirst} ${parts[1][0].toUpperCase()}.`;
  }
  return maskedFirst;
}

export const DEFAULT_PUBLIC_TRACKING_ORDERS: PublicOrderTracking[] = [
  {
    tracking_code: "AK-2026-001",
    client_alias: "R***a P.",
    product_name_id: "Paket CV + Surat Lamaran",
    product_name_en: "CV + Cover Letter Bundle",
    stage: "qa",
    estimated_done_at: "Hari ini, 20.00 WIB",
    note_id: "Draf CV ATS & surat lamaran selesai disusun, sedang tahap pengecekan akhir ejaan & margin A4.",
    note_en: "ATS CV and cover letter drafts are done; currently in final proofreading and A4 margin QA.",
    updated_at: "2026-12-05T11:30:00.000Z",
  },
  {
    tracking_code: "AK-2026-002",
    client_alias: "D***i S.",
    product_name_id: "Jasa CV PDF ATS",
    product_name_en: "ATS CV PDF Service",
    stage: "ready",
    estimated_done_at: "Selesai",
    note_id: "Dokumen PDF final sudah siap dan dikirim ke nomor WhatsApp pemesan.",
    note_en: "Final PDF document is complete and has been delivered to your WhatsApp.",
    updated_at: "2026-12-05T09:15:00.000Z",
  },
  {
    tracking_code: "AK-2026-003",
    client_alias: "N***a K.",
    product_name_id: "Rebranding Profil LinkedIn",
    product_name_en: "LinkedIn Profile Makeover",
    stage: "drafting",
    estimated_done_at: "Besok, 14.00 WIB",
    note_id: "Headline, bagian About, dan penataan kata kunci pengalaman LinkedIn sedang dikerjakan.",
    note_en: "Crafting recruiter-friendly headline, About copy, and experience keywords.",
    updated_at: "2026-12-05T10:45:00.000Z",
  },
];
