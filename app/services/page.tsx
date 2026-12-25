import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ServicesPageClient } from "@/components/services-page-client";
import { mergeServiceConfigFromCms } from "@/lib/cms";
import {
  configured,
  getPublicCmsData,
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
  title: "Jasa CV ATS, Review & LinkedIn",
  description:
    "Jasa CV ATS dan Review CV mulai Rp10.000, CV + Surat Lamaran Rp15.000, Rebranding LinkedIn Rp20.000. Estimasi 1-2 hari kerja, ada kode lacak.",
  path: "/services",
  keywords: [
    "jasa buat cv ats",
    "jasa bikin cv dan surat lamaran",
    "jasa review cv",
    "jasa rebranding linkedin",
    "arahin karier",
  ],
});

export default async function ServicesPage() {
  const lang =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";
  const setupMode = !configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY;
  const cms = await getPublicCmsData();
  const serviceConfig = mergeServiceConfigFromCms(publicServiceConfig(), cms);

  let signedIn = false;
  if (!setupMode) {
    const db = await sessionClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    signedIn = Boolean(user);
  }

  const publishedServices = cms.services.filter((s) => s.published);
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
        { name: lang === "en" ? "CV Services" : "Jasa CV", path: "/services" },
      ]),
      {
        "@type": "Service",
        name: lang === "en" ? "ATS CV & LinkedIn Career Services" : "Jasa CV ATS & LinkedIn Arahin Karier",
        provider: { "@id": `${siteUrl}/#organization`, "@type": "Organization", name: siteName, url: siteUrl },
        areaServed: "ID",
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: lang === "en" ? "Career Service Packages" : "Paket Jasa CV Arahin Karier",
          itemListElement: publishedServices.map((svc) => ({
            "@type": "Offer",
            priceCurrency: "IDR",
            price: String(svc.price),
            itemOffered: {
              "@type": "Service",
              name: lang === "en" ? svc.name_en : svc.name_id,
              description: lang === "en" ? svc.deliverable_en : svc.deliverable_id,
            },
          })),
        },
      },
      ...(faqNode ? [faqNode] : []),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(structuredData),
        }}
      />
      <ServicesPageClient
        initialLang={lang}
        initialSignedIn={signedIn}
        setupMode={setupMode}
        initialServices={cms.services}
        serviceConfig={serviceConfig}
        testimonials={cms.testimonials}
        faqs={publishedFaqs}
      />
    </>
  );
}
