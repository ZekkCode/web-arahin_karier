import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, FileText } from "lucide-react";
import { PublicPageShell } from "@/components/public-page-shell";
import { CV_ROLE_EXAMPLES } from "@/lib/cv-examples";
import { tr } from "@/lib/model";
import { buildPageMetadata } from "@/lib/seo";
import { configured, sessionClient } from "@/lib/server";
import { siteName, siteUrl } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "12 Contoh CV ATS Siap Pakai per Posisi",
  description:
    "Kumpulan 12 contoh CV ATS satu kolom untuk Admin, Frontend Developer, Magang BUMN, Driver, Accounting, Data Analyst, Kasir, Operator Produksi, UI/UX, Marketing, CS, dan LPDP.",
  path: "/contoh-cv",
  keywords: [
    "contoh cv ats",
    "contoh cv fresh graduate",
    "contoh cv driver sim b1",
    "contoh cv operator produksi",
    "contoh cv accounting finance",
    "contoh cv data analyst",
  ],
});

export default async function CvExamplesIndexPage() {
  const lang =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";
  const t = (id: string, en: string) => tr(lang, id, en);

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
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: siteName, item: siteUrl },
          {
            "@type": "ListItem",
            position: 2,
            name: "Contoh CV ATS",
            item: `${siteUrl}/contoh-cv`,
          },
        ],
      },
      {
        "@type": "CollectionPage",
        name: "Contoh CV ATS per Posisi",
        url: `${siteUrl}/contoh-cv`,
        mainEntity: {
          "@type": "ItemList",
          itemListElement: CV_ROLE_EXAMPLES.map((item, idx) => ({
            "@type": "ListItem",
            position: idx + 1,
            name: item.headline,
            url: `${siteUrl}/contoh-cv/${item.slug}`,
          })),
        },
      },
    ],
  };

  return (
    <PublicPageShell initialLang={lang} signedIn={signedIn} activeNav="templates">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />

      <section className="subpage-hero">
        <div className="landing-inner">
          <h1>{t("Contoh CV ATS per Posisi", "ATS CV Examples by Role")}</h1>
          <p className="subpage-lead">
            {t(
              "Lihat contoh struktur CV satu kolom A4 lengkap dengan angka dampak dan keyword HRD, lalu edit gratis atau serahkan ke tim kami.",
              "Browse single-column A4 CV examples with quantified impact and recruiter keywords, ready to customize free or hand off to our team.",
            )}
          </p>
          <div className="subpage-hero-actions">
            <Link href="/?intent=template:classic" className="button btn-tactile">
              <FileText size={16} strokeWidth={2.2} aria-hidden="true" />
              <span>{t("Buka Editor CV Gratis", "Open Free CV Editor")}</span>
            </Link>
            <Link href="/order-form?product=cv" className="button outline">
              <span>{t("Pesan Jasa CV Mulai Rp10.000", "Order CV Service from Rp10k")}</span>
              <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="subpage-section">
        <div className="landing-inner">
          <div className="cv-examples-grid">
            {CV_ROLE_EXAMPLES.map((item) => (
              <article key={item.slug} className="cv-example-row">
                <div className="cv-example-row-meta">
                  <span className="cv-example-cat">{item.category}</span>
                  <span className="cv-example-tpl">Template {item.templateSlug}</span>
                </div>
                <h2>
                  <Link href={`/contoh-cv/${item.slug}`}>{item.role}</Link>
                </h2>
                <p className="muted">{item.lead}</p>
                <p className="cv-example-kw-line">
                  <strong>{t("Keyword utama:", "Key terms:")}</strong>{" "}
                  {item.targetKeywords.slice(0, 4).join(" · ")}
                </p>
                <div className="cv-example-row-actions">
                  <Link
                    href={`/contoh-cv/${item.slug}`}
                    className="cv-example-read-link"
                  >
                    <span>{t("Lihat Contoh A4 & Panduan", "View A4 Example & Guide")}</span>
                    <ArrowRight size={15} strokeWidth={2.2} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>

          <div className="cv-examples-bottom-strip">
            <div>
              <h2>{t("Posisimu belum ada di daftar?", "Need a different role?")}</h2>
              <p className="muted">
                {t(
                  "Susun sendiri di Editor CV ATS dengan 2 ekspor PDF gratis, atau kirim data singkatmu lewat Form CV agar tim kami merapikan sesuai lowongan incaran.",
                  "Build yours free in the ATS CV Editor with 2 PDF exports, or submit your details so our team tailors it to your target job.",
                )}
              </p>
            </div>
            <div className="subpage-callout-actions">
              <Link href="/templates" className="button outline">
                {t("Lihat Semua Template", "Browse All Templates")}
              </Link>
              <Link href="/order-form?product=cv" className="button">
                {t("Pesan Jasa CV", "Order a CV")}
                <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PublicPageShell>
  );
}
