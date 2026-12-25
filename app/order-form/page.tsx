import type { Metadata } from "next";
import { cookies } from "next/headers";
import { OrderFormClient } from "@/components/order-form-client";
import { mergeServiceConfigFromCms } from "@/lib/cms";
import type { CvIntakeData } from "@/lib/cv-intake";
import {
  configured,
  getPublicCmsData,
  publicServiceConfig,
  publicTurnstileSiteKey,
  sessionClient,
} from "@/lib/server";
import { resolveCareerServicePrices } from "@/lib/service-config";
import { buildPageMetadata } from "@/lib/seo";
import { siteName, siteUrl } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Form Pesan Jasa CV & LinkedIn",
  description:
    "Pesan CV ATS, surat lamaran, review CV, atau rebranding LinkedIn. Isiannya menyesuaikan layanan dan kamu langsung dapat kode lacak pesanan.",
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

  const cms = await getPublicCmsData();
  const svcCfg = mergeServiceConfigFromCms(publicServiceConfig(), cms);
  const validProducts = new Set<CvIntakeData["serviceProduct"]>([
    "cv",
    "bundle",
    "review",
    "linkedin",
  ]);
  const productChosen = validProducts.has(
    params.product as CvIntakeData["serviceProduct"],
  );
  const initialProduct = productChosen
    ? (params.product as CvIntakeData["serviceProduct"])
    : "bundle";
  const initialMode = params.mode === "quick" ? "quick" : "full";
  const initialVoucher =
    typeof params.voucher === "string"
      ? params.voucher.trim().toUpperCase().slice(0, 32)
      : "";

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: siteName, item: siteUrl },
      {
        "@type": "ListItem",
        position: 2,
        name: lang === "en" ? "Order Form" : "Form Pesanan",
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
        productChosen={productChosen}
        initialMode={initialMode}
        initialVoucher={initialVoucher}
        servicePrices={resolveCareerServicePrices(svcCfg)}
        serviceEstimate={svcCfg.estimate || "1-2 hari kerja"}
        whatsappNumber={svcCfg.whatsappNumber}
        turnstileSiteKey={publicTurnstileSiteKey()}
      />
    </>
  );
}
