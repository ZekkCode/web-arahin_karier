import { createHash } from "node:crypto";
import { z } from "zod";

export const featureFlagKeySchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9_]{3,48}$/);

export const featureFlagUpdateSchema = z.object({
  key: featureFlagKeySchema,
  enabled: z.boolean(),
  rollout_percent: z.number().int().min(0).max(100),
});

export type FeatureFlag = {
  key: string;
  label_id: string;
  label_en: string;
  description_id: string;
  enabled: boolean;
  rollout_percent: number;
  updated_at?: string;
};

export const DEFAULT_FEATURE_FLAGS: readonly FeatureFlag[] = [
  {
    key: "order_form_open",
    label_id: "Terima Pesanan Jasa CV (/order-form)",
    label_en: "Accept CV Service Orders (/order-form)",
    description_id:
      "Kill switch darurat untuk menunda sementara order baru tanpa redeploy bila antrean penuh.",
    enabled: true,
    rollout_percent: 100,
  },
  {
    key: "ai_polish_enabled",
    label_id: "Fitur AI Poles & Sesuaikan CV",
    label_en: "AI Polish & Tailor Feature",
    description_id:
      "Saklar on/off atau canary % untuk fitur bantuan AI di Workspace Editor.",
    enabled: true,
    rollout_percent: 100,
  },
  {
    key: "pdf_export_enabled",
    label_id: "Ekspor PDF A4 Workspace",
    label_en: "Workspace A4 PDF Export",
    description_id:
      "Saklar on/off ekspor PDF A4 saat sedang maintenance worker.",
    enabled: true,
    rollout_percent: 100,
  },
  {
    key: "promo_popup_enabled",
    label_id: "Pop-up Promo Beranda",
    label_en: "Homepage Promo Popup",
    description_id:
      "Saklar cepat mematikan sementara pop-up promo tanpa menghapus konten CMS.",
    enabled: true,
    rollout_percent: 100,
  },
  {
    key: "canary_new_checkout",
    label_id: "Canary Eksperimen Checkout Baru",
    label_en: "Canary New Checkout Experiment",
    description_id:
      "Contoh flag Canary Deployment bertahap (10% -> 50% -> 100%) berdasarkan hash deterministik.",
    enabled: false,
    rollout_percent: 10,
  },
];

/**
 * Deterministic Canary Rollout bucket (0..99) from `key:seed`.
 * Guarantees the same user or IP always lands in the same cohort with zero flicker.
 */
export function canaryBucket(flagKey: string, seed: string): number {
  const digest = createHash("sha256")
    .update(`${flagKey}:${seed}`)
    .digest();
  return digest.readUInt32BE(0) % 100;
}

export function isFeatureFlagActive(
  flags: readonly FeatureFlag[],
  key: string,
  seed = "global",
): boolean {
  const flag =
    flags.find((item) => item.key === key) ??
    DEFAULT_FEATURE_FLAGS.find((item) => item.key === key);
  if (!flag) return true;
  if (!flag.enabled || flag.rollout_percent <= 0) return false;
  if (flag.rollout_percent >= 100) return true;
  return canaryBucket(key, seed) < flag.rollout_percent;
}
