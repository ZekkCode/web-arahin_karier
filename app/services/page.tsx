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
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Jasa Pembuatan CV ATS & LinkedIn · Arahin Karier",
  description:
    "Pesan Jasa CV ATS PDF, bundel Surat Lamaran + Email HRD, Review CV, dan Rebranding LinkedIn lewat WhatsApp atau Form A-N mulai Rp10.000.",
  alternates: { canonical: `${siteUrl}/services` },
};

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

  return (
    <ServicesPageClient
      initialLang={lang}
      initialSignedIn={signedIn}
      setupMode={setupMode}
      initialServices={cms.services}
      serviceConfig={serviceConfig}
      testimonials={cms.testimonials}
      faqs={cms.faqs.filter((f) => f.published)}
    />
  );
}
