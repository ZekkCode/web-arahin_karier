import type { Metadata } from "next";
import { cookies } from "next/headers";
import { TrackPageClient } from "@/components/track-page-client";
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
  title: "Lacak Pesanan Jasa CV",
  description:
    "Cek progres pengerjaan Jasa CV ATS, review CV, dan optimasi LinkedIn dengan kode pesanan Arahin Karier.",
  path: "/track",
});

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
      turnstileSiteKey={publicTurnstileSiteKey()}
    />
  );
}
