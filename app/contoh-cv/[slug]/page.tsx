import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ArrowUpRight, FileText } from "lucide-react";
import { PublicPageShell } from "@/components/public-page-shell";
import { CV_ROLE_EXAMPLES, getCvRoleExample } from "@/lib/cv-examples";
import { tr } from "@/lib/model";
import { paperCss, renderPaper } from "@/lib/paper";
import { buildPageMetadata } from "@/lib/seo";
import { configured, sessionClient } from "@/lib/server";
import { siteName, siteUrl } from "@/lib/site";

export function generateStaticParams() {
  return CV_ROLE_EXAMPLES.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const example = getCvRoleExample(slug);
  if (!example) {
    return buildPageMetadata({
      title: "Contoh CV ATS",
      description: "Kumpulan contoh CV ATS satu kolom A4 Arahin Karier.",
      path: "/contoh-cv",
      noIndex: true,
    });
  }
  return buildPageMetadata({
    title: example.seoTitle,
    description: example.seoDescription,
    path: `/contoh-cv/${example.slug}`,
  });
}

export default async function CvExampleDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const example = getCvRoleExample(slug);
  if (!example) notFound();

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

  const paperHtml = renderPaper(example.document, undefined, { preview: true });
  // Bergilir, supaya semua contoh mendapat tautan masuk yang sama banyak.
  const position = CV_ROLE_EXAMPLES.findIndex((item) => item.slug === example.slug);
  const roleCount = CV_ROLE_EXAMPLES.length;
  const related = [1, 2, 3].map(
    (step) => CV_ROLE_EXAMPLES[(position + step) % roleCount],
  );
  const tipCount = example.recruiterTips.length;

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
          {
            "@type": "ListItem",
            position: 3,
            name: example.role,
            item: `${siteUrl}/contoh-cv/${example.slug}`,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: example.faqs.map((faq) => ({
          "@type": "Question",
          name: faq.q,
          acceptedAnswer: {
            "@type": "Answer",
            text: faq.a,
          },
        })),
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
      <style dangerouslySetInnerHTML={{ __html: paperCss }} />

      <section className="subpage-hero">
        <div className="landing-inner">
          <nav className="cv-example-breadcrumb" aria-label="Breadcrumb">
            <Link href="/contoh-cv">
              <ArrowLeft size={14} strokeWidth={2} aria-hidden="true" />
              <span>{t("Semua Contoh CV ATS", "All ATS CV Examples")}</span>
            </Link>
            <span aria-hidden="true">/</span>
            <span>{example.category}</span>
          </nav>
          <h1>{example.headline}</h1>
          <p className="subpage-lead">{example.lead}</p>
          <div className="subpage-hero-actions">
            <Link
              href={`/?intent=template:${example.templateSlug}`}
              className="button btn-tactile"
            >
              <FileText size={16} strokeWidth={2.2} aria-hidden="true" />
              <span>
                {t(
                  `Pakai Template ${example.templateSlug} Gratis`,
                  `Use ${example.templateSlug} Template Free`,
                )}
              </span>
            </Link>
            <Link href="/order-form?product=bundle" className="button outline">
              <span>{t("Minta Dibuatkan Tim (Rp10.000+)", "Have Our Team Write It")}</span>
              <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="subpage-section">
        <div className="landing-inner cv-example-detail-grid">
          <div className="cv-example-paper-col">
            <div className="cv-example-paper-head">
              <h2>{t("Pratinjau Struktur A4 Satu Kolom", "Single-Column A4 Preview")}</h2>
              <span className="muted">
                {t("Template", "Template")}: {example.templateSlug} ·{" "}
                {example.document.font}
              </span>
            </div>
            <div
              className="cv-example-paper-frame"
              dangerouslySetInnerHTML={{ __html: paperHtml }}
            />
          </div>

          <aside className="cv-example-guide-col">
            <div className="cv-example-guide-block">
              <h2>{t("Keyword Wajib Lolos ATS", "Target ATS Keywords")}</h2>
              <p className="muted">
                {t(
                  "Sesuaikan istilah di bawah ini dengan iklan lowongan yang kamu lamar agar parser HRD langsung mengenali kecocokanmu.",
                  "Match these terms with your target job description so recruiter screening systems surface your CV.",
                )}
              </p>
              <ul className="cv-example-kw-list">
                {example.targetKeywords.map((kw) => (
                  <li key={kw}>{kw}</li>
                ))}
              </ul>
            </div>

            <div className="cv-example-guide-block">
              <h2>{t(`${tipCount} Hal yang Dicari HRD`, `${tipCount} Things Recruiters Check`)}</h2>
              <ol className="cv-example-tips-list">
                {example.recruiterTips.map((tip) => (
                  <li key={tip.title}>
                    <strong>{tip.title}</strong>
                    <p className="muted">{tip.body}</p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="cv-example-guide-block">
              <h2>{t("Pertanyaan Umum", "Common Questions")}</h2>
              <dl className="cv-example-faq-dl">
                {example.faqs.map((faq) => (
                  <div key={faq.q}>
                    <dt>{faq.q}</dt>
                    <dd className="muted">{faq.a}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </aside>
        </div>
      </section>

      <section className="subpage-section">
        <div className="landing-inner">
          <div className="cv-example-related-head">
            <h2>{t("Contoh CV Posisi Lainnya", "More Role Examples")}</h2>
            <Link href="/contoh-cv" className="cv-example-read-link">
              <span>{t(`Lihat semua ${roleCount} posisi`, `View all ${roleCount} roles`)}</span>
              <ArrowRight size={14} strokeWidth={2.2} aria-hidden="true" />
            </Link>
          </div>
          <div className="cv-examples-grid is-related">
            {related.map((item) => (
              <article key={item.slug} className="cv-example-row">
                <div className="cv-example-row-meta">
                  <span className="cv-example-cat">{item.category}</span>
                </div>
                <h3>
                  <Link href={`/contoh-cv/${item.slug}`}>{item.role}</Link>
                </h3>
                <p className="muted">{item.lead}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </PublicPageShell>
  );
}
