import type { Metadata } from "next";
import { cookies } from "next/headers";
import { TemplatesPageClient } from "@/components/templates-page-client";
import { configured, sessionClient } from "@/lib/server";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Template CV ATS & Surat Lamaran",
  description:
    "Lihat contoh template CV ATS satu kolom Classic, Starter, Modern, dan Surat Lamaran A4 gratis siap ekspor PDF.",
  path: "/templates",
});

export default async function TemplatesPage() {
  const lang =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";
  let signedIn = false;
  if (configured()) {
    const db = await sessionClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    signedIn = Boolean(user);
  }
  return <TemplatesPageClient initialLang={lang} signedIn={signedIn} />;
}
