import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ContactPageClient } from "@/components/contact-page-client";
import { mergeServiceConfigFromCms } from "@/lib/cms";
import {
  configured,
  getPublicCmsData,
  publicServiceConfig,
  sessionClient,
} from "@/lib/server";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Kontak & Bantuan · Arahin Karier",
  description:
    "Hubungi tim Arahin Karier untuk pemesanan Jasa CV, konsultasi WhatsApp, dukungan tagihan Midtrans, dan bantuan akun.",
  alternates: { canonical: `${siteUrl}/contact` },
};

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
    />
  );
}
