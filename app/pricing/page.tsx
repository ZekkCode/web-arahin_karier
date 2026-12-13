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
import { buildPageMetadata } from "@/lib/seo";
import { siteName, siteUrl } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Harga Paket Editor & Jasa CV",
  description:
    "Bandingkan paket gratis 2 ekspor PDF, Editor Pro Mingguan dan Bulanan, serta 4 paket Jasa CV mulai Rp10.000 dengan kode voucher.",
  path: "/pricing",
});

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

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: siteName, item: siteUrl },
      {
        "@type": "ListItem",
        position: 2,
        name: lang === "en" ? "Pricing" : "Harga",
        item: `${siteUrl}/pricing`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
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
    </>
  );
}
