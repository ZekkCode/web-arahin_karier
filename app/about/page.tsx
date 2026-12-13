import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, FileCheck2, Shield, Sparkles } from "lucide-react";
import { PublicPageShell } from "@/components/public-page-shell";
import { tr } from "@/lib/model";
import { configured, sessionClient } from "@/lib/server";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Tentang Arahin Karier · Career Guidance & Personal Branding",
  description:
    "Mengenal Arahin Karier: platform editor CV ATS mandiri dan jasa penulisan berkas karier oleh ekosistem ZekkTech di Mojokerto, Indonesia.",
  alternates: { canonical: `${siteUrl}/about` },
};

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

  return (
    <PublicPageShell initialLang={lang} signedIn={signedIn} activeNav="about">
      <section className="subpage-hero">
        <div className="landing-inner">
          <span className="subpage-eyebrow">
            {t("TENTANG ARAHIN KARIER", "ABOUT ARAHIN KARIER")}
          </span>
          <h1>
            {t(
              "Membantu pelamar kerja di Indonesia mengirim berkas lamaran yang rapi dan terbaca HRD",
              "Helping job seekers in Indonesia send crisp, recruiter-ready applications",
            )}
          </h1>
          <p className="subpage-lead">
            {t(
              "Arahin Karier adalah layanan karier digital yang dikembangkan oleh ZekkTech di Mojokerto, Indonesia. Kami menggabungkan editor CV ATS gratis dengan layanan penulisan karier personal agar setiap pelamar bisa tampil profesional tanpa biaya mahal.",
              "Arahin Karier is a digital career platform built by ZekkTech in Mojokerto, Indonesia. We pair a free ATS CV editor with personal career writing services so every applicant can stand out affordably.",
            )}
          </p>
        </div>
      </section>

      <section className="subpage-section">
        <div className="landing-inner">
          <div className="about-pillars-grid">
            <article className="about-pillar-card">
              <FileCheck2 size={22} strokeWidth={2} aria-hidden="true" />
              <h2>{t("Standar ATS Satu Kolom", "Single-Column ATS Standard")}</h2>
              <p className="muted">
                {t(
                  "Semua template dan hasil jasa dirancang berformat A4 satu kolom dengan font standar agar 100% mudah dipindai sistem rekrutmen maupun dibaca cepat oleh HRD.",
                  "All templates and done-for-you outputs use clean single-column A4 formatting with standard fonts for effortless ATS parsing and human scanning.",
                )}
              </p>
            </article>

            <article className="about-pillar-card">
              <Sparkles size={22} strokeWidth={2} aria-hidden="true" />
              <h2>{t("Tanpa Mengarang Fakta", "Zero Fabricated Facts")}</h2>
              <p className="muted">
                {t(
                  "Baik fitur AI Sesuaikan Lowongan maupun Jasa CV kami fokus mempertajam kata kerja aksi dan keterbacaan pengalaman asli Anda, bukan mengarang pencapaian palsu.",
                  "Both our AI Job Tailor and CV Service sharpen your real achievements and keywords without inventing fake credentials.",
                )}
              </p>
            </article>

            <article className="about-pillar-card">
              <Shield size={22} strokeWidth={2} aria-hidden="true" />
              <h2>{t("Privasi & Harga Transparan", "Privacy & Transparent Pricing")}</h2>
              <p className="muted">
                {t(
                  "Data pribadi akun dilindungi akses terisolasi, harga paket tertera jelas tanpa biaya tersembunyi, dan pembayaran mendukung Midtrans maupun transfer manual.",
                  "Account data is strictly isolated, pricing is upfront with zero hidden fees, and payments support Midtrans or manual transfer.",
                )}
              </p>
            </article>
          </div>

          <div className="about-identity-box">
            <div>
              <h2>{t("Identitas & Operasional", "Business & Operations")}</h2>
              <ul className="pricing-feature-list">
                <li>
                  <CheckCircle2 size={16} strokeWidth={2.2} aria-hidden="true" />
                  <span>
                    <strong>{t("Brand & Produk:", "Brand & Product:")}</strong>{" "}
                    Arahin Karier (bagian dari ekosistem ZekkTech)
                  </span>
                </li>
                <li>
                  <CheckCircle2 size={16} strokeWidth={2.2} aria-hidden="true" />
                  <span>
                    <strong>{t("Basis Operasional:", "Operations Base:")}</strong>{" "}
                    Mojokerto, Jawa Timur, Indonesia
                  </span>
                </li>
                <li>
                  <CheckCircle2 size={16} strokeWidth={2.2} aria-hidden="true" />
                  <span>
                    <strong>{t("Layanan Utama:", "Core Services:")}</strong>{" "}
                    {t(
                      "Editor CV ATS & Surat Lamaran (Gratis & Pro) serta Jasa Penulisan CV, Review CV, dan Rebranding LinkedIn.",
                      "Self-serve ATS CV & Cover Letter Editor (Free & Pro) plus CV Writing, ATS Review, and LinkedIn Makeover Services.",
                    )}
                  </span>
                </li>
              </ul>
            </div>
            <div className="subpage-callout-actions">
              <Link href="/contact" className="button">
                {t("Hubungi Kami", "Contact Us")}
                <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
              </Link>
              <Link href="/pricing" className="button outline">
                {t("Lihat Paket & Harga", "View Pricing")}
              </Link>
            </div>
          </div>

          <section className="about-brand-section" aria-label={t("Identitas Brand Arahin Karier", "Arahin Karier Brand Identity")}>
            <div className="about-brand-head">
              <div>
                <span className="subpage-eyebrow">
                  {t("IDENTITAS BRAND RESMI", "OFFICIAL BRAND IDENTITY")}
                </span>
                <h2>{t("Arahin Karier · Career Guidance & Personal Branding", "Arahin Karier · Career Guidance & Personal Branding")}</h2>
                <p className="muted">
                  {t(
                    "Monogram AK menggabungkan panah arah karier ke atas dan siluet langkah tumbuh, dipadukan dengan tiga warna resmi brand kami.",
                    "The AK monogram combines an upward career arrow and a forward-stepping growth mark, anchored by our three official brand colors.",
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
