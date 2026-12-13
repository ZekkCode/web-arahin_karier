import type { Metadata } from "next";
import { cookies } from "next/headers";
import { TrackPageClient } from "@/components/track-page-client";
import { mergeServiceConfigFromCms } from "@/lib/cms";
import {
  configured,
  getPublicCmsData,
  publicServiceConfig,
  sessionClient,
} from "@/lib/server";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Lacak Pesanan Jasa CV · Arahin Karier",
  description:
    "Pantau progres pengerjaan Jasa CV ATS, surat lamaran, review CV, dan optimasi LinkedIn secara transparan menggunakan kode pesanan.",
  alternates: { canonical: `${siteUrl}/track` },
};

export default async function TrackPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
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

  return (
    <TrackPageClient
      initialLang={lang}
      initialSignedIn={signedIn}
      setupMode={setupMode}
      initialCode={(params.code || "").trim().toUpperCase().slice(0, 24)}
      whatsappNumber={svcCfg.whatsappNumber}
    />
  );
}
