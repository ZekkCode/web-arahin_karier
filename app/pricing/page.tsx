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
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildPageMetadata,
  serializeJsonLd,
} from "@/lib/seo";
import { siteName, siteUrl } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Harga Paket Editor & Jasa CV",
  description:
    "Bandingkan paket gratis 2 ekspor PDF, Editor Pro Mingguan dan Bulanan, serta 4 paket Jasa CV mulai Rp10.000 dengan kode voucher.",
  path: "/pricing",
  keywords: [
    "harga jasa cv ats",
    "buat cv ats gratis",
    "jasa pembuatan cv murah",
    "paket cv surat lamaran",
    "arahin karier",
  ],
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

  const publishedFaqs = cms.faqs.filter((f) => f.published);
  const faqNode = buildFaqJsonLd(
    publishedFaqs.slice(0, 6).map((f) => ({
      question: lang === "en" ? f.question_en : f.question_id,
      answer: lang === "en" ? f.answer_en : f.answer_id,
    })),
  );

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      buildBreadcrumbJsonLd([
        { name: siteName, path: "/" },
        { name: lang === "en" ? "Pricing" : "Harga", path: "/pricing" },
      ]),
      {
        "@type": "SoftwareApplication",
        name: `${siteName} CV Builder`,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        url: `${siteUrl}/pricing`,
        offers: [
          {
            "@type": "Offer",
            name: lang === "en" ? "Free Tier" : "Gratis",
            priceCurrency: "IDR",
            price: "0",
          },
          ...plans
            .filter((p) => p.price !== null)
            .map((p) => ({
              "@type": "Offer",
              name: p.code === "weekly" ? "Pro Mingguan" : "Pro Bulanan",
              priceCurrency: "IDR",
              price: String(p.price),
            })),
        ],
      },
      ...(faqNode ? [faqNode] : []),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
      />
      <PricingPageClient
        initialLang={lang}
        initialSignedIn={signedIn}
        setupMode={setupMode}
        initialPlans={plans}
        initialServices={cms.services}
        initialVouchers={vouchers}
        serviceConfig={serviceConfig}
        faqs={publishedFaqs}
      />
    </>
  );
}
