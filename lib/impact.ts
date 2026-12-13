import { z } from "zod";

export const impactServiceType = z.enum(["cv", "bundle", "review"]);
export type ImpactServiceType = z.infer<typeof impactServiceType>;

export const impactRecordInput = z.object({
  role_title: z.string().trim().min(2).max(120),
  service_type: impactServiceType,
  docs_count: z.number().int().min(1).max(10),
  outcome: z.string().trim().max(160).default(""),
  helped_at: z.iso.date(),
  published: z.boolean().default(true),
});
export type ImpactRecordInput = z.infer<typeof impactRecordInput>;

export type ImpactRecord = ImpactRecordInput & {
  id: string;
  created_at?: string;
};

export const impactMetricsInput = z.object({
  extra_helped_clients: z.number().int().min(0).max(100000),
  extra_documents: z.number().int().min(0).max(500000),
  interview_rate_note: z.string().trim().max(120).default(""),
});
export type ImpactMetrics = z.infer<typeof impactMetricsInput>;

export type PublicImpactSummary = {
  helpedApplicants: number;
  documentsPrepared: number;
  publishedCases: number;
  interviewRateNote: string;
  recentCases: ImpactRecord[];
};

export const EMPTY_PUBLIC_IMPACT: PublicImpactSummary = {
  helpedApplicants: 0,
  documentsPrepared: 0,
  publishedCases: 0,
  interviewRateNote: "",
  recentCases: [],
};

export function computePublicImpactSummary(input: {
  completedOrders: { product: string }[];
  exportsCount: number;
  publishedRecords: ImpactRecord[];
  metrics?: ImpactMetrics | null;
}): PublicImpactSummary {
  const doneOrderDocs = input.completedOrders.reduce(
    (sum, item) => sum + (item.product === "bundle" ? 2 : 1),
    0,
  );
  const recordDocs = input.publishedRecords.reduce(
    (sum, item) => sum + item.docs_count,
    0,
  );
  const extraHelped = input.metrics?.extra_helped_clients ?? 0;
  const extraDocs = input.metrics?.extra_documents ?? 0;

  return {
    helpedApplicants:
      input.completedOrders.length +
      input.publishedRecords.length +
      extraHelped,
    documentsPrepared:
      input.exportsCount + doneOrderDocs + recordDocs + extraDocs,
    publishedCases: input.publishedRecords.length,
    interviewRateNote: input.metrics?.interview_rate_note ?? "",
    recentCases: input.publishedRecords.slice(0, 3),
  };
}
