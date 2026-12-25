"use client";

import { socialProof } from "@/lib/site";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Check, ClipboardList } from "lucide-react";
import type { CmsFaq, CmsService, CmsTestimonial } from "@/lib/cms";
import {
  calcDiscountPercent,
  loadLocalServices,
  loadLocalSession,
} from "@/lib/local-demo-store";
import { tr, type Locale } from "@/lib/model";
import {
  buildWhatsAppAskUrl,
  orderFormHref,
  formatRupiahCompact,
  type CareerServiceId,
  type ServiceCatalogConfig,
} from "@/lib/service-config";
import { WhatsAppIcon } from "./common";
import { PublicPageShell } from "./public-page-shell";

const WhatsAppOrderModal = dynamic(
  () =>
    import("./whatsapp-order-modal").then((mod) => ({
      default: mod.WhatsAppOrderModal,
    })),
  { ssr: false },
);

export function ServicesPageClient({
  initialLang,
  initialSignedIn,
  setupMode,
  initialServices,
  serviceConfig,
  testimonials,
  faqs,
}: {
  initialLang: Locale;
  initialSignedIn: boolean;
  setupMode: boolean;
  initialServices: CmsService[];
  serviceConfig: ServiceCatalogConfig;
  testimonials: CmsTestimonial[];
  faqs: CmsFaq[];
}) {
  const [lang, setLang] = useState<Locale>(initialLang);
  const [signedIn, setSignedIn] = useState(initialSignedIn);
  const [services, setServices] = useState<CmsService[]>(initialServices);
  const [waProduct, setWaProduct] = useState<CareerServiceId | null>(null);
  const [waSeq, setWaSeq] = useState(0);

  const t = (id: string, en: string) => tr(lang, id, en);

  useEffect(() => {
    if (!setupMode) return;
    const raf = window.requestAnimationFrame(() => {
      setServices(loadLocalServices(initialServices));
      if (loadLocalSession()) setSignedIn(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [setupMode, initialServices]);

  const published = services.filter((s) => s.published);
  const effectiveServiceConfig: ServiceCatalogConfig = {
    ...serviceConfig,
    prices: {
      cv: published.find((s) => s.product === "cv")?.price ?? serviceConfig.prices.cv,
      bundle:
        published.find((s) => s.product === "bundle")?.price ??
        serviceConfig.prices.bundle,
    },
  };

  const serviceTestimonials = testimonials.filter(
    (item) => item.published && item.channel === "wa",
  );

  return (
    <PublicPageShell
      initialLang={lang}
      signedIn={signedIn}
      activeNav="services"
      onLangChange={setLang}
    >
      <section className="subpage-hero is-emerald has-standing-talent">
        <div className="landing-inner services-hero-grid">
          <div className="services-hero-copy">
            <h1>
              {t("Jasa CV ATS siap kirim.", "Recruiter-ready ATS CV service.")}
            </h1>
            <p className="subpage-lead is-on-dark">
              {t(
                "Kirim CV lama atau catatan singkat. Selesai dalam 1-2 hari kerja.",
                "Send your old CV or quick notes. Delivered in 1-2 business days.",
              )}
            </p>
            <div className="services-hero-actions">
              <button
                type="button"
                className="services-cta-primary"
                onClick={() => {
                  setWaProduct("bundle");
                  setWaSeq((n) => n + 1);
                }}
              >
                <ClipboardList size={17} strokeWidth={2} aria-hidden="true" />
                <span>{t("Pilih paket & pesan", "Choose a package & order")}</span>
              </button>
              <a
                href={buildWhatsAppAskUrl(effectiveServiceConfig, null, lang)}
                target="_blank"
                rel="noopener noreferrer"
                className="services-cta-secondary"
              >
                <WhatsAppIcon size={17} brand={true} />
                <span>{t("Tanya dulu", "Ask first")}</span>
              </a>
            </div>
            <div className="services-hero-sublink">
              <Link href="/pricing">
                <span>{t("Mau susun sendiri? Lihat paket Editor CV", "Prefer DIY? View CV Editor plans")}</span>
                <ArrowUpRight size={14} strokeWidth={2.2} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className="services-hero-visual">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/talent-workflow-woman-v2.webp"
              width={523}
              height={960}
              alt={t(
                "Kandidat memegang ponsel dan map CV hijau siap pesan jasa CV",
                "Candidate holding a smartphone and emerald CV folder ready to order",
              )}
            />
          </div>
        </div>
      </section>

      <section className="subpage-section">
        <div className="landing-inner">
          <div className="subpage-section-head">
            <div>
              <h2>{t("Pilih paket jasa dibuatkan tim", "Choose a done-for-you package")}</h2>
              <p className="muted">
                {t(
                  "Harga di bawah adalah tarif mulai dari (disesuaikan halaman & kebutuhan saat chat WhatsApp). Mau bikin sendiri gratis (2 ekspor A4)? Masuk ke Editor CV.",
                  "Prices below are starting rates (final quote confirmed on WhatsApp). Prefer building it yourself for free (2 A4 exports)? Use the CV Editor.",
                )}
              </p>
            </div>
            <Link href="/refund" className="quiet">
              {t("Baca ketentuan pengerjaan", "Read service policy")}
              <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>

          <div className="pricing-service-grid">
            {published.map((svc) => {
              const savePct = calcDiscountPercent(svc.price, svc.compare_at_price);
              return (
                <article
                  key={svc.product}
                  className={
                    svc.highlight ? "pricing-col is-featured" : "pricing-col"
                  }
                >
                  <div className="services-card-thumb">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={svc.preview_image}
                      width={320}
                      height={220}
                      decoding="async"
                      alt=""
                      aria-hidden="true"
                    />
                  </div>
                  {svc.highlight && (
                    <span className="pricing-featured-tag">
                      {t("Paling banyak dipesan", "Most ordered")}
                    </span>
                  )}
                  <h3 className="pricing-col-title">{t(svc.name_id, svc.name_en)}</h3>
                  {svc.compare_at_price && svc.compare_at_price > svc.price && (
                    <p className="pricing-compare-row">
                      <span className="price-compare">
                        {formatRupiahCompact(svc.compare_at_price, lang)}
                      </span>
                      {savePct && (
                        <span className="voucher-stub">-{savePct}%</span>
                      )}
                    </p>
                  )}
                  <p className="pricing-price-line">
                    <strong className="pricing-amount">
                      {t("Mulai ", "From ")}
                      {formatRupiahCompact(svc.price, lang)}
                    </strong>
                  </p>
                  <ul className="pricing-feature-list">
                    <li>
                      <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                      <span>{t(svc.deliverable_id, svc.deliverable_en)}</span>
                    </li>
                    <li>
                      <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                      <span>{t(svc.languages_id, svc.languages_en)}</span>
                    </li>
                  </ul>
                  <Link
                    href={orderFormHref(svc.product)}
                    prefetch={false}
                    className={
                      svc.highlight
                        ? "button btn-tactile pricing-cta-btn"
                        : "button outline pricing-cta-btn"
                    }
                  >
                    <span>{t(svc.cta_id, svc.cta_en)}</span>
                  </Link>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="subpage-section is-surface">
        <div className="landing-inner">
          <h2 className="subpage-section-title">
            {t("Alur pemesanan", "How ordering works")}
          </h2>
          <ol className="services-steps-flat">
            <li>
              <span className="services-step-index">01</span>
              <h3>{t("Pilih paket", "Pick a package")}</h3>
              <p className="muted">
                {t(
                  "Tentukan CV PDF, paket CV + Surat Lamaran, Review CV, atau Rebranding LinkedIn.",
                  "Choose CV PDF, Cover Letter Bundle, CV Review, or LinkedIn Makeover.",
                )}
              </p>
            </li>
            <li>
              <span className="services-step-index">02</span>
              <h3>{t("Isi form, lalu konfirmasi", "Fill in the form, then confirm")}</h3>
              <p className="muted">
                {t(
                  "Isiannya menyesuaikan paket. Setelah terkirim kamu dapat kode lacak, lalu konfirmasi dan bayar lewat WhatsApp.",
                  "The form adapts to your package. You get a tracking code, then confirm and pay on WhatsApp.",
                )}
              </p>
            </li>
            <li>
              <span className="services-step-index">03</span>
              <h3>{t("Terima hasilnya", "Receive the result")}</h3>
              <p className="muted">
                {t(
                  "Pantau progres di Lacak Order, lalu terima hasilnya lewat WhatsApp.",
                  "Follow progress on Track Order, then receive the result on WhatsApp.",
                )}
              </p>
            </li>
          </ol>
        </div>
      </section>

      {socialProof.testimonials && serviceTestimonials.length > 0 && (
        <section className="subpage-section">
          <div className="landing-inner">
            <h2 className="subpage-center-title">
              {t("Cerita pengguna Jasa CV", "Stories from CV Service clients")}
            </h2>
            <div className="testimonials-grid">
              {serviceTestimonials.slice(0, 3).map((item) => (
                <article className="testimonial-card" key={item.id}>
                  <span className="testimonial-service-tag">
                    <WhatsAppIcon size={13} brand />
                    {t(item.service_id, item.service_en)}
                  </span>
                  <blockquote className="testimonial-quote">
                    &ldquo;{t(item.quote_id, item.quote_en)}&rdquo;
                  </blockquote>
                  <div className="testimonial-author">
                    <span className="testimonial-avatar" aria-hidden="true">
                      {item.initials}
                    </span>
                    <div>
                      <strong>{item.name}</strong>
                      <p className="muted">{t(item.role_id, item.role_en)}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {faqs.length > 0 && (
        <section className="subpage-section is-surface">
          <div className="landing-inner subpage-narrow">
            <h2 className="subpage-center-title">
              {t("Pertanyaan umum Jasa CV", "CV Service FAQ")}
            </h2>
            <div className="faq-list">
              {faqs.slice(0, 5).map((item) => (
                <details className="faq-item" key={item.id}>
                  <summary>{t(item.question_id, item.question_en)}</summary>
                  <p className="muted">{t(item.answer_id, item.answer_en)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}

      {waProduct && (
        <WhatsAppOrderModal
          key={`${waProduct}-${waSeq}-${lang}`}
          open
          initialProduct={waProduct}
          lang={lang}
          serviceConfig={effectiveServiceConfig}
          onClose={() => setWaProduct(null)}
        />
      )}
    </PublicPageShell>
  );
}
