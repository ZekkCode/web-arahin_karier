import { NextResponse } from "next/server";
import {
  answer,
  configured,
  getFeatureFlags,
  getPublicCmsData,
  publicServiceConfig,
  requireAdmin,
  serviceClient,
} from "@/lib/server";
import { DEFAULT_PUBLIC_CMS, mergeServiceConfigFromCms } from "@/lib/cms";
import { DEFAULT_FEATURE_FLAGS } from "@/lib/feature-flags";
import type { CvIntakeData } from "@/lib/cv-intake";
import {
  resolveCareerServicePrices,
  type CareerServiceId,
} from "@/lib/service-config";
import { getSloSnapshot } from "@/lib/slo";
import type { TrackingStage } from "@/lib/vouchers";

function estimateIntakeAmount(
  payload: CvIntakeData | null,
  prices: Record<CareerServiceId, number>,
): number {
  if (!payload) return prices.bundle;
  if (typeof payload.estimatedTotalIdr === "number" && payload.estimatedTotalIdr > 0) {
    return payload.estimatedTotalIdr;
  }
  const prod = payload.serviceProduct;
  if (prod === "cv") return prices.cv;
  if (prod === "review") return prices.review;
  if (prod === "linkedin") return prices.linkedin;
  return prices.bundle;
}

export async function GET() {
  try {
    if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({
        setupMode: true,
        role: "owner",
        email: "local-preview",
        kpis: {
          totalOrders: 0,
          pendingOrders: 0,
          completedOrders: 0,
          intakeTotal: 0,
          intakeActive: 0,
          intakeReady: 0,
          paidRevenue: 0,
          totalExports: 0,
          publishedTestimonials: DEFAULT_PUBLIC_CMS.testimonials.length,
          publishedFaqs: DEFAULT_PUBLIC_CMS.faqs.length,
          publishedCompanies: DEFAULT_PUBLIC_CMS.companies.length,
          adminCount: 1,
        },
        syncHealth: {
          unsyncedSheets: 0,
          readyMissingImpact: 0,
          impactRecordsCount: 0,
        },
        recentAudit: [],
        slo: getSloSnapshot(),
        featureFlags: [...DEFAULT_FEATURE_FLAGS],
      });
    }

    const { user, role } = await requireAdmin("dashboard:read");
    const server = serviceClient();

    const [
      ordersRes,
      intakeRes,
      impactRes,
      exportsRes,
      testRes,
      faqRes,
      compRes,
      rolesRes,
      auditRes,
      featureFlags,
      cms,
    ] = await Promise.all([
      server.from("orders").select("status,paid_at,amount"),
      server
        .from("cv_intake_submissions")
        .select("tracking_code,stage,sheet_synced,payload"),
      server.from("impact_records").select("id,outcome"),
      server.from("exports").select("id", { count: "exact", head: true }),
      server
        .from("cms_testimonials")
        .select("id", { count: "exact", head: true })
        .eq("published", true),
      server
        .from("cms_faqs")
        .select("id", { count: "exact", head: true })
        .eq("published", true),
      server
        .from("cms_companies")
        .select("id", { count: "exact", head: true })
        .eq("published", true),
      server.from("admin_roles").select("user_id", { count: "exact", head: true }),
      server
        .from("audit_events")
        .select("id,actor_id,order_id,action,entity_type,entity_id,metadata,created_at")
        .order("created_at", { ascending: false })
        .limit(20),
      getFeatureFlags(),
      getPublicCmsData(),
    ]);

    const livePrices = resolveCareerServicePrices(
      mergeServiceConfigFromCms(publicServiceConfig(), cms),
    );
    const orders = (ordersRes.data ?? []) as {
      status: string;
      paid_at: string | null;
      amount: number;
    }[];
    const intakes = (intakeRes.error ? [] : (intakeRes.data ?? [])) as {
      tracking_code: string;
      stage: TrackingStage;
      sheet_synced: boolean;
      payload: CvIntakeData | null;
    }[];
    const impacts = (impactRes.error ? [] : (impactRes.data ?? [])) as {
      id: string;
      outcome: string;
    }[];

    const workspacePending = orders.filter((o) => o.status !== "done").length;
    const workspaceDone = orders.filter((o) => o.status === "done").length;
    const intakeActive = intakes.filter((row) => row.stage !== "ready").length;
    const intakeReady = intakes.filter((row) => row.stage === "ready").length;

    const totalOrders = orders.length + intakes.length;
    const pendingOrders = workspacePending + intakeActive;
    const completedOrders = workspaceDone + intakeReady;

    const workspacePaidRevenue = orders.reduce(
      (sum, o) => sum + (o.paid_at ? Number(o.amount || 0) : 0),
      0,
    );
    const intakeReadyRevenue = intakes
      .filter((row) => row.stage === "ready")
      .reduce((sum, row) => sum + estimateIntakeAmount(row.payload, livePrices), 0);
    const paidRevenue = workspacePaidRevenue + intakeReadyRevenue;

    const unsyncedSheets = intakes.filter((row) => !row.sheet_synced).length;
    const impactOutcomes = impacts.map((r) => r.outcome || "");
    const readyMissingImpact = intakes.filter(
      (row) =>
        row.stage === "ready" &&
        !impactOutcomes.some((o) => o.includes(`[${row.tracking_code}]`)),
    ).length;

    return NextResponse.json(
      {
        setupMode: false,
        role,
        email: user.email ?? "",
        kpis: {
          totalOrders,
          pendingOrders,
          completedOrders,
          intakeTotal: intakes.length,
          intakeActive,
          intakeReady,
          paidRevenue,
          totalExports: exportsRes.count ?? 0,
          publishedTestimonials:
            testRes.error || (testRes.count ?? 0) === 0
              ? DEFAULT_PUBLIC_CMS.testimonials.length
              : (testRes.count ?? 0),
          publishedFaqs:
            faqRes.error || (faqRes.count ?? 0) === 0
              ? DEFAULT_PUBLIC_CMS.faqs.length
              : (faqRes.count ?? 0),
          publishedCompanies:
            compRes.error || (compRes.count ?? 0) === 0
              ? DEFAULT_PUBLIC_CMS.companies.length
              : (compRes.count ?? 0),
          adminCount: Math.max(1, rolesRes.count ?? 1),
        },
        syncHealth: {
          unsyncedSheets,
          readyMissingImpact,
          impactRecordsCount: impacts.length,
        },
        recentAudit: auditRes.error ? [] : (auditRes.data ?? []),
        slo: getSloSnapshot(),
        featureFlags,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return answer(error);
  }
}
