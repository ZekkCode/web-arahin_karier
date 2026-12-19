import type { Metadata } from "next";
import { cookies } from "next/headers";
import { TemplatesPageClient } from "@/components/templates-page-client";
import { defaultTemplates } from "@/lib/model";
import { configured, sessionClient } from "@/lib/server";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  serializeJsonLd,
} from "@/lib/seo";
import { siteName, siteUrl } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Template CV ATS & Surat Lamaran",
  description:
    "Lihat contoh template CV ATS satu kolom Arahin Signature, Starter, Modern, dan Surat Lamaran A4 gratis siap ekspor PDF.",
  path: "/templates",
  keywords: [
    "template cv ats gratis",
    "template cv ats indonesia",
    "contoh surat lamaran kerja a4",
    "cv ats friendly pdf",
  ],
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

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      buildBreadcrumbJsonLd([
        { name: siteName, path: "/" },
        { name: lang === "en" ? "Templates" : "Template CV ATS", path: "/templates" },
      ]),
      {
        "@type": "ItemList",
        name: lang === "en" ? "ATS CV & Cover Letter Templates" : "Template CV ATS & Surat Lamaran",
        itemListElement: [
          ...defaultTemplates.map((tpl, idx) => ({
            "@type": "ListItem",
            position: idx + 1,
            name: tpl.name,
            url: `${siteUrl}/templates`,
          })),
          {
            "@type": "ListItem",
            position: defaultTemplates.length + 1,
            name: lang === "en" ? "Formal A4 Cover Letter" : "Surat Lamaran Formal A4",
            url: `${siteUrl}/templates`,
          },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
      />
      <TemplatesPageClient initialLang={lang} signedIn={signedIn} />
    </>
  );
}
