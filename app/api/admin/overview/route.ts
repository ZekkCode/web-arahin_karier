import { NextResponse } from "next/server";
import {
  answer,
  configured,
  getFeatureFlags,
  requireAdmin,
  serviceClient,
} from "@/lib/server";
import { DEFAULT_PUBLIC_CMS } from "@/lib/cms";
import { DEFAULT_FEATURE_FLAGS } from "@/lib/feature-flags";
import { getSloSnapshot } from "@/lib/slo";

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
          paidRevenue: 0,
          totalExports: 0,
          publishedTestimonials: DEFAULT_PUBLIC_CMS.testimonials.length,
          publishedFaqs: DEFAULT_PUBLIC_CMS.faqs.length,
          publishedCompanies: DEFAULT_PUBLIC_CMS.companies.length,
          adminCount: 1,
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
      exportsRes,
      testRes,
      faqRes,
      compRes,
      rolesRes,
      auditRes,
      featureFlags,
    ] = await Promise.all([
      server.from("orders").select("status,paid_at,amount"),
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
    ]);

    const orders = (ordersRes.data ?? []) as {
      status: string;
      paid_at: string | null;
      amount: number;
    }[];
    const totalOrders = orders.length;
    const pendingOrders = orders.filter((o) => o.status !== "done").length;
    const paidRevenue = orders.reduce(
      (sum, o) => sum + (o.paid_at ? Number(o.amount || 0) : 0),
      0,
    );

    return NextResponse.json(
      {
        setupMode: false,
        role,
        email: user.email ?? "",
        kpis: {
          totalOrders,
          pendingOrders,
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
