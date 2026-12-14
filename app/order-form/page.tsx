import type { Metadata } from "next";
import { cookies } from "next/headers";
import { OrderFormClient } from "@/components/order-form-client";
import { mergeServiceConfigFromCms } from "@/lib/cms";
import type { CvIntakeData } from "@/lib/cv-intake";
import {
  configured,
  getGoogleIntegrationConfig,
  getPublicCmsData,
  publicServiceConfig,
  publicTurnstileSiteKey,
  sessionClient,
} from "@/lib/server";
import { resolveCareerServicePrices } from "@/lib/service-config";
import { buildPageMetadata } from "@/lib/seo";
import { siteName, siteUrl } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Kirim Data CV ATS",
  description:
    "Isi data CV atau kirim CV lama untuk Jasa CV ATS, surat lamaran, review CV, dan LinkedIn. Langsung dapat kode lacak pesanan.",
  path: "/order-form",
});

export default async function OrderFormPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string; mode?: string; voucher?: string }>;
}) {
  const params = await searchParams;
  const cookieStore = await cookies();
  const lang = cookieStore.get("arahin_locale")?.value === "en" ? "en" : "id";
  const setupMode = !configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY;

  let signedIn = false;
  if (!setupMode) {
    try {
      const db = await sessionClient();
      const {
        data: { user },
      } = await db.auth.getUser();
      signedIn = Boolean(user);
    } catch {
      signedIn = false;
    }
  }

  const [cms, googleCfg] = await Promise.all([
    getPublicCmsData(),
    getGoogleIntegrationConfig(),
  ]);
  const svcCfg = mergeServiceConfigFromCms(publicServiceConfig(), cms);
  const validProducts = new Set<CvIntakeData["serviceProduct"]>([
    "cv",
    "bundle",
    "review",
    "linkedin",
  ]);
  const initialProduct = validProducts.has(
    params.product as CvIntakeData["serviceProduct"],
  )
    ? (params.product as CvIntakeData["serviceProduct"])
    : "bundle";
  const initialMode = params.mode === "quick" ? "quick" : "full";
  const initialVoucher =
    typeof params.voucher === "string"
      ? params.voucher.trim().toUpperCase().slice(0, 32)
      : "";
  const googleFormUrl = googleCfg.formPublicUrl;

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: siteName, item: siteUrl },
      {
        "@type": "ListItem",
        position: 2,
        name: lang === "en" ? "Order CV Form" : "Kirim Data CV",
        item: `${siteUrl}/order-form`,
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
      <OrderFormClient
        initialLang={lang}
        initialSignedIn={signedIn}
        setupMode={setupMode}
        initialProduct={initialProduct}
        initialMode={initialMode}
        initialVoucher={initialVoucher}
        servicePrices={resolveCareerServicePrices(svcCfg)}
        serviceEstimate={svcCfg.estimate || "1-2 hari kerja"}
        whatsappNumber={svcCfg.whatsappNumber}
        googleFormUrl={googleFormUrl}
        turnstileSiteKey={publicTurnstileSiteKey()}
      />
    </>
  );
}
