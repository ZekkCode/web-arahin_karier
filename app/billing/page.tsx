import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BillingPageClient } from "@/components/billing-page-client";
import { buildPageMetadata } from "@/lib/seo";
import { configured, getPublicPlans, sessionClient } from "@/lib/server";

export const metadata: Metadata = buildPageMetadata({
  title: "Billing & Langganan",
  description:
    "Kelola paket Editor Pro, kuota ekspor PDF, dan riwayat pembayaran Arahin Karier.",
  path: "/billing",
  noIndex: true,
});

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; voucher?: string }>;
}) {
  const params = await searchParams;
  const initialPlanCode = params.plan === "weekly" ? "weekly" : "monthly";
  const initialVoucherCode = (params.voucher || "")
    .trim()
    .toUpperCase()
    .slice(0, 32);
  const lang =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";
  const setupMode = !configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY;

  let userEmail = "demo.user@arahinkarier.local";
  if (!setupMode) {
    const db = await sessionClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) {
      const qs = new URLSearchParams();
      if (params.plan) qs.set("plan", initialPlanCode);
      if (initialVoucherCode) qs.set("voucher", initialVoucherCode);
      const next = qs.toString() ? `/billing?${qs.toString()}` : "/billing";
      redirect(`/login?next=${encodeURIComponent(next)}`);
    }
    userEmail = user.email ?? "";
  }

  const plans = await getPublicPlans();

  return (
    <BillingPageClient
      initialLang={lang}
      setupMode={setupMode}
      initialPlanCode={initialPlanCode}
      initialVoucherCode={initialVoucherCode}
      initialPlans={plans}
      userEmail={userEmail}
    />
  );
}
