import type { Metadata } from "next";
import { cookies } from "next/headers";
import { PricingPageClient } from "@/components/pricing-page-client";
import { mergeServiceConfigFromCms } from "@/lib/cms";
import {
  configured,
  getPublicCmsData,
  getPublicPlans,
  getPublicVouchers,
  publicServiceConfig,
  sessionClient,
} from "@/lib/server";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Harga Paket Editor & Jasa CV · Arahin Karier",
  description:
    "Bandingkan paket gratis & langganan Editor CV ATS (Mingguan/Bulanan) serta 4 paket Jasa CV mulai Rp10.000 lengkap dengan voucher promo aktif.",
  alternates: { canonical: `${siteUrl}/pricing` },
};

export default async function PricingPage() {
  const lang =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";
  const setupMode = !configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY;

  const [cms, plans, vouchers] = await Promise.all([
    getPublicCmsData(),
    getPublicPlans(),
    getPublicVouchers(),
  ]);
  const serviceConfig = mergeServiceConfigFromCms(publicServiceConfig(), cms);

  let signedIn = false;
  if (!setupMode) {
    const db = await sessionClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    signedIn = Boolean(user);
  }

  return (
    <PricingPageClient
      initialLang={lang}
      initialSignedIn={signedIn}
      setupMode={setupMode}
      initialPlans={plans}
      initialServices={cms.services}
      initialVouchers={vouchers}
      serviceConfig={serviceConfig}
      faqs={cms.faqs.filter((f) => f.published)}
    />
  );
}
