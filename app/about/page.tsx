import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowUpRight, FileCheck2, Shield, Sparkles } from "lucide-react";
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
          <h1>
            {t(
              "Tentang Arahin Karier",
              "About Arahin Karier",
            )}
          </h1>
          <p className="subpage-lead">
            {t(
              "Dibangun oleh ZekkTech di Mojokerto, Jawa Timur. Kami menyediakan editor CV ATS gratis dan jasa penulisan berkas lamaran agar pelamar kerja bisa mengirim CV yang rapi tanpa biaya mahal.",
              "Built by ZekkTech in Mojokerto, East Java. We pair a free ATS CV editor with personal career writing services so job seekers can send crisp applications without overpaying.",
            )}
          </p>
        </div>
      </section>

      <section className="subpage-section">
        <div className="landing-inner">
          <div className="about-pillars-flat">
            <div className="about-pillar-item">
              <FileCheck2 size={20} strokeWidth={2} aria-hidden="true" />
              <h2>{t("Satu Kolom, Ramah ATS", "Single-Column ATS Format")}</h2>
              <p className="muted">
                {t(
                  "Semua template memakai format A4 satu kolom dengan font standar supaya teks mudah dibaca mesin seleksi maupun HRD.",
                  "Every template uses a clean single-column A4 grid and standard fonts so ATS scanners and recruiters read your CV effortlessly.",
                )}
              </p>
            </div>

            <div className="about-pillar-item">
              <Sparkles size={20} strokeWidth={2} aria-hidden="true" />
              <h2>{t("Berbasis Pengalaman Asli", "Grounded in Real Facts")}</h2>
              <p className="muted">
                {t(
                  "Baik AI penyesuai lowongan maupun Jasa CV kami fokus mempertajam pengalaman nyatamu, bukan mengarang pencapaian fiktif.",
                  "Both our AI tailoring tool and CV writers sharpen your real experience rather than inventing fake credentials.",
                )}
              </p>
            </div>

            <div className="about-pillar-item">
              <Shield size={20} strokeWidth={2} aria-hidden="true" />
              <h2>{t("Harga Jelas & Data Terjaga", "Upfront Pricing & Privacy")}</h2>
              <p className="muted">
                {t(
                  "Data akunmu terpisah aman, harga paket tampil sejak awal tanpa biaya tersembunyi, dan mendukung Midtrans maupun transfer manual.",
                  "Account data stays strictly isolated, pricing is upfront with zero hidden fees, and payments work via Midtrans or bank transfer.",
                )}
              </p>
            </div>
          </div>

          <div className="about-ops-strip">
            <dl className="about-ops-dl">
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
                <h2>{t("Identitas Brand Arahin Karier", "Arahin Karier Brand Identity")}</h2>
                <p className="muted">
                  {t(
                    "Monogram AK menggabungkan panah arah ke atas dan siluet langkah tumbuh dengan tiga warna utama brand kami.",
                    "The AK monogram combines an upward arrow and forward stride, anchored by our three brand colors.",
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
