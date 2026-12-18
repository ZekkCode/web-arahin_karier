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
import { buildPageMetadata } from "@/lib/seo";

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

  return (
    <ContactPageClient
      initialLang={lang}
      signedIn={signedIn}
      whatsappNumber={serviceConfig.whatsappNumber}
      turnstileSiteKey={publicTurnstileSiteKey()}
    />
  );
}
