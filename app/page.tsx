import { cookies } from "next/headers";
import type { Metadata } from "next";
import { App } from "@/components/app";
import { mergeServiceConfigFromCms } from "@/lib/cms";
import { buildPageMetadata } from "@/lib/seo";
import {
  brandRootUrl,
  siteDescription,
  siteName,
  siteTitle,
  siteUrl,
} from "@/lib/site";
import {
  configured,
  getPublicCmsData,
  getPublicImpactSummary,
  publicServiceConfig,
  publicTurnstileSiteKey,
} from "@/lib/server";

export const metadata: Metadata = buildPageMetadata({
  title: siteTitle,
  description: siteDescription,
  path: "/",
});

export const dynamic = "force-dynamic";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; draft?: string; intent?: string }>;
}) {
  const params = await searchParams;
  const cookieStore = await cookies();
  const language = cookieStore.get("arahin_locale")?.value;
  const setupMode = !configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY;
  const hasSessionHint =
    !setupMode &&
    cookieStore
      .getAll()
      .some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));
  const wantsWorkspace = Boolean(params.view || params.draft || params.intent);
  const baseServiceConfig = publicServiceConfig();
  const [initialImpact, initialCms] = await Promise.all([
    getPublicImpactSummary(),
    getPublicCmsData(),
  ]);
  const serviceConfig = mergeServiceConfigFromCms(baseServiceConfig, initialCms);
  const lang = language === "en" ? "en" : "id";
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${siteUrl}/#organization`,
        name: siteName,
        url: siteUrl,
        logo: {
          "@type": "ImageObject",
          url: `${siteUrl}/branding/logo-mark-badge.png`,
          width: 256,
          height: 256,
        },
        slogan: "Career Guidance & Personal Branding",
        sameAs: [brandRootUrl, "https://instagram.com/arahin.karir"],
        parentOrganization: {
          "@type": "Organization",
          name: "Arahin",
          url: brandRootUrl,
        },
      },
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        name: siteName,
        url: siteUrl,
        description: siteDescription,
        inLanguage: ["id-ID", "en-US"],
        publisher: { "@id": `${siteUrl}/#organization` },
      },
      {
        "@type": "WebApplication",
        name: siteName,
        url: siteUrl,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        description: siteDescription,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "IDR",
        },
      },
      ...(initialCms.faqs.length > 0
        ? [
            {
              "@type": "FAQPage",
              mainEntity: initialCms.faqs.map((faq) => ({
                "@type": "Question",
                name: lang === "en" ? faq.question_en : faq.question_id,
                acceptedAnswer: {
                  "@type": "Answer",
                  text: lang === "en" ? faq.answer_en : faq.answer_id,
                },
              })),
            },
          ]
        : []),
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
      <App
        initialLang={lang}
        google={process.env.GOOGLE_LOGIN_ENABLED === "true"}
        turnstile={publicTurnstileSiteKey()}
        hasSessionHint={hasSessionHint}
        wantsWorkspace={wantsWorkspace}
        setupMode={setupMode}
        serviceConfig={serviceConfig}
        initialImpact={initialImpact}
        initialCms={initialCms}
      />
    </>
  );
}
