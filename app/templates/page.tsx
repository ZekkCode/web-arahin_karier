import type { Metadata } from "next";
import { cookies } from "next/headers";
import { TemplatesPageClient } from "@/components/templates-page-client";
import { configured, sessionClient } from "@/lib/server";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Galeri Template CV ATS & Surat Lamaran · Arahin Karier",
  description:
    "Lihat pratinjau penuh template CV ATS Classic, Starter, Modern, dan Surat Lamaran A4 gratis siap ekspor PDF.",
  alternates: { canonical: `${siteUrl}/templates` },
};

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
