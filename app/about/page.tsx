import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PublicPageShell } from "@/components/public-page-shell";
import { tr } from "@/lib/model";
import { configured, sessionClient } from "@/lib/server";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  serializeJsonLd,
} from "@/lib/seo";
import { founder, siteName, siteUrl } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Tentang Arahin Karier",
  description:
    `Arahin Karier didirikan ${founder.name} di Mojokerto. Editor CV ATS gratis dan jasa penulisan lamaran dengan format A4 satu kolom.`,
  path: "/about",
});

export default async function AboutPage() {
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
      buildBreadcrumbJsonLd([
        { name: siteName, path: "/" },
        { name: lang === "en" ? "About" : "Tentang", path: "/about" },
      ]),
      {
        "@type": "AboutPage",
        name: `${lang === "en" ? "About" : "Tentang"} ${siteName}`,
        url: `${siteUrl}/about`,
        mainEntity: {
          "@id": `${siteUrl}/#organization`,
          "@type": "Organization",
          name: siteName,
          url: siteUrl,
          founder: founder.jsonLd,
        },
      },
    ],
  };

  return (
    <PublicPageShell initialLang={lang} signedIn={signedIn} activeNav="about">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
      />
      <section className="subpage-hero">
        <div className="landing-inner">
          <h1>{t("Tentang Arahin Karier", "About Arahin Karier")}</h1>
          <p className="subpage-lead">
            {t(
              `Editor CV ATS gratis dan jasa penulisan lamaran dari Mojokerto, didirikan oleh ${founder.name}.`,
              `Free ATS CV editor and career writing service from Mojokerto, founded by ${founder.name}.`,
            )}
          </p>
        </div>
      </section>

      <section className="subpage-section">
        <div className="landing-inner">
          <div className="about-pillars-flat">
            <div className="about-pillar-item">
              <span className="about-pillar-num">01</span>
              <h2>{t("Format satu kolom ATS", "Single-column ATS")}</h2>
              <p className="muted">
                {t(
                  "Tata letak A4 bersih dengan font standar agar sistem ATS dan HRD membaca isi CV dalam hitungan detik.",
                  "Clean single-column A4 layout with standard fonts that ATS and recruiters scan in seconds.",
                )}
              </p>
            </div>

            <div className="about-pillar-item">
              <span className="about-pillar-num">02</span>
              <h2>{t("Berbasis fakta asli", "Grounded in real work")}</h2>
              <p className="muted">
                {t(
                  "Semua poin disusun dari pengalaman nyatamu, tanpa mengarang jabatan atau angka palsu.",
                  "Every bullet reflects your real experience, with zero fabricated metrics or titles.",
                )}
              </p>
            </div>

            <div className="about-pillar-item">
              <span className="about-pillar-num">03</span>
              <h2>{t("Tarif transparan", "Clear pricing")}</h2>
              <p className="muted">
                {t(
                  "Editor CV gratis 2 ekspor PDF. Jasa pengerjaan mulai Rp10.000 dengan konfirmasi di awal.",
                  "Free CV editor with 2 PDF exports. Done-for-you service starts from Rp10,000 confirmed upfront.",
                )}
              </p>
            </div>
          </div>

          <div className="about-ops-strip">
            <dl className="about-ops-dl">
              <div>
                <dt>{t("Pendiri", "Founder")}</dt>
                <dd>
                  <a href={founder.url} target="_blank" rel="noopener">
                    {founder.name}
                  </a>
                  {", Founder & CEO"}
                </dd>
              </div>
              <div>
                <dt>{t("Pengelola", "Operator")}</dt>
                <dd>Arahin Karier (ZekkTech)</dd>
              </div>
              <div>
                <dt>{t("Lokasi", "Base")}</dt>
                <dd>Mojokerto, Jawa Timur, Indonesia</dd>
              </div>
              <div>
                <dt>{t("Layanan", "Services")}</dt>
                <dd>
                  {t(
                    "Editor CV ATS & Surat Lamaran, Jasa CV, Review CV, Rebranding LinkedIn",
                    "ATS CV & Cover Letter Editor, CV Writing, Review, LinkedIn Makeover",
                  )}
                </dd>
              </div>
            </dl>
            <div className="subpage-callout-actions">
              <Link href="/contact" className="button">
                {t("Hubungi Kami", "Contact Us")}
                <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
              </Link>
              <Link href="/pricing" className="button outline">
                {t("Lihat Harga", "View Pricing")}
              </Link>
            </div>
          </div>

          <section className="about-brand-section" aria-label={t("Identitas Brand Arahin Karier", "Arahin Karier Brand Identity")}>
            <div className="about-brand-head">
              <div>
                <h2>{t("Identitas Brand", "Brand Identity")}</h2>
                <p className="muted">
                  {t(
                    "Monogram AK dan tiga warna utama Arahin Karier.",
                    "The AK monogram and three core Arahin Karier colors.",
                  )}
                </p>
              </div>
              <div className="brand-swatch-row">
                <div className="brand-swatch">
                  <span className="brand-swatch-chip" style={{ background: "#0B4626" }} />
                  <div>
                    <strong>#0B4626</strong>
                    <span>{t("Hijau Hutan", "Forest Trust")}</span>
                  </div>
                </div>
                <div className="brand-swatch">
                  <span className="brand-swatch-chip" style={{ background: "#1EB963" }} />
                  <div>
                    <strong>#1EB963</strong>
                    <span>{t("Hijau Tumbuh", "Career Growth")}</span>
                  </div>
                </div>
                <div className="brand-swatch">
                  <span className="brand-swatch-chip" style={{ background: "#F9C80E" }} />
                  <div>
                    <strong>#F9C80E</strong>
                    <span>{t("Emas Optimis", "Career Gold")}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="about-brand-grid">
              <figure className="about-brand-card">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/branding/logo-profile.webp"
                  alt={t("Varian logo resmi Arahin Karier untuk latar terang, gradasi, dan gelap", "Official Arahin Karier logo variants for light, gradient, and dark backgrounds")}
                  width={1024}
                  height={1024}
                  loading="lazy"
                />
                <figcaption>
                  {t("Varian Logo Utama & Monogram AK (Terang, Gradasi, Gelap)", "Primary Logo & AK Monogram Variants (Light, Gradient, Dark)")}
                </figcaption>
              </figure>
              <figure className="about-brand-card">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/branding/brand-profile.webp"
                  alt={t("Panduan identitas brand Arahin Karier, palet warna, tipografi, dan aplikasi kartu", "Arahin Karier brand identity guide, color palette, typography, and collateral")}
                  width={933}
                  height={1400}
                  loading="lazy"
                />
                <figcaption>
                  {t("Brand System: Palet Warna Resmi, Grid Monogram, & Aplikasi Identitas", "Brand System: Official Palette, Monogram Grid, & Collateral")}
                </figcaption>
              </figure>
            </div>
          </section>
        </div>
      </section>
    </PublicPageShell>
  );
}
