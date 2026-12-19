import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ContactPageClient } from "@/components/contact-page-client";
import { mergeServiceConfigFromCms } from "@/lib/cms";
import {
  configured,
  getPublicCmsData,
  publicServiceConfig,
  publicTurnstileSiteKey,
  sessionClient,
} from "@/lib/server";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  serializeJsonLd,
} from "@/lib/seo";
import { siteName, siteUrl } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Kontak & Bantuan",
  description:
    "Hubungi tim Arahin Karier untuk pemesanan Jasa CV, konsultasi WhatsApp, pembayaran, dan bantuan akun.",
  path: "/contact",
});

export default async function ContactPage() {
  const lang =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";
  const cms = await getPublicCmsData();
  const serviceConfig = mergeServiceConfigFromCms(publicServiceConfig(), cms);

  let signedIn = false;
  if (configured()) {
    const db = await sessionClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    signedIn = Boolean(user);
  }

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      buildBreadcrumbJsonLd([
        { name: siteName, path: "/" },
        { name: lang === "en" ? "Contact" : "Kontak", path: "/contact" },
      ]),
      {
        "@type": "ContactPage",
        name: `${lang === "en" ? "Contact" : "Kontak"} ${siteName}`,
        url: `${siteUrl}/contact`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
      />
      <ContactPageClient
        initialLang={lang}
        signedIn={signedIn}
        whatsappNumber={serviceConfig.whatsappNumber}
        turnstileSiteKey={publicTurnstileSiteKey()}
      />
    </>
  );
}
