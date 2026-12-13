"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Check, Copy, FileText, Sparkles, Tag } from "lucide-react";
import type { CmsFaq, CmsService } from "@/lib/cms";
import {
  calcDiscountPercent,
  loadLocalPlans,
  loadLocalServices,
  loadLocalSession,
  loadLocalVouchers,
} from "@/lib/local-demo-store";
import { tr, type Locale, type Plan } from "@/lib/model";
import {
  formatRupiahCompact,
  type CareerServiceId,
  type ServiceCatalogConfig,
} from "@/lib/service-config";
import { DEFAULT_PROMO_VOUCHERS, type PromoVoucher } from "@/lib/vouchers";
import { WhatsAppIcon } from "./common";
import { PublicPageShell } from "./public-page-shell";

const WhatsAppOrderModal = dynamic(
  () =>
    import("./whatsapp-order-modal").then((mod) => ({
      default: mod.WhatsAppOrderModal,
    })),
  { ssr: false },
);

type PricingFilter = "all" | "editor" | "service";

export function PricingPageClient({
  initialLang,
  initialSignedIn,
  setupMode,
  initialPlans,
  initialServices,
  initialVouchers = DEFAULT_PROMO_VOUCHERS,
  serviceConfig,
  faqs,
}: {
  initialLang: Locale;
  initialSignedIn: boolean;
  setupMode: boolean;
  initialPlans: Plan[];
  initialServices: CmsService[];
  initialVouchers?: PromoVoucher[];
  serviceConfig: ServiceCatalogConfig;
  faqs: CmsFaq[];
}) {
  const [lang, setLang] = useState<Locale>(initialLang);
  const [signedIn, setSignedIn] = useState(initialSignedIn);
  const [filter, setFilter] = useState<PricingFilter>("all");
  const [plans, setPlans] = useState<Plan[]>(initialPlans);
  const [services, setServices] = useState<CmsService[]>(initialServices);
  const [vouchers, setVouchers] = useState<PromoVoucher[]>(initialVouchers);
  const [copiedCode, setCopiedCode] = useState("");
  const [waProduct, setWaProduct] = useState<CareerServiceId | null>(null);
  const [waSeq, setWaSeq] = useState(0);

  const t = (id: string, en: string) => tr(lang, id, en);

  useEffect(() => {
    if (!setupMode) return;
    const raf = window.requestAnimationFrame(() => {
      setPlans(loadLocalPlans(initialPlans));
      setServices(loadLocalServices(initialServices));
      setVouchers(loadLocalVouchers(initialVouchers));
      if (loadLocalSession()) setSignedIn(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [setupMode, initialPlans, initialServices, initialVouchers]);

  const activeVouchers = vouchers.filter((v) => v.active);

  const weekly = plans.find((p) => p.code === "weekly") ?? initialPlans[0];
  const monthly = plans.find((p) => p.code === "monthly") ?? initialPlans[1];
  const publishedServices = services.filter((s) => s.published);

  const effectiveServiceConfig: ServiceCatalogConfig = {
    ...serviceConfig,
    prices: {
      cv: publishedServices.find((s) => s.product === "cv")?.price ?? serviceConfig.prices.cv,
      bundle:
        publishedServices.find((s) => s.product === "bundle")?.price ??
        serviceConfig.prices.bundle,
    },
  };

  const weeklySave = calcDiscountPercent(weekly?.price, weekly?.compare_at_price);
  const monthlySave = calcDiscountPercent(monthly?.price, monthly?.compare_at_price);

  return (
    <PublicPageShell
      initialLang={lang}
      signedIn={signedIn}
      activeNav="pricing"
      onLangChange={setLang}
    >
      <section className="subpage-hero">
        <div className="landing-inner">
          <span className="subpage-eyebrow">
            {t("TRANSPARAN & FLEKSIBEL", "TRANSPARENT & FLEXIBLE")}
          </span>
          <h1>
            {t(
              "Pilih paket editor mandiri atau serahkan ke Jasa CV",
              "Choose self-serve editor plans or book our CV Service",
            )}
          </h1>
          <p className="subpage-lead">
            {t(
              "Mulai gratis 2 ekspor PDF bebas watermark, upgrade kapan saja saat butuh kirim banyak lamaran, atau langsung pesan Jasa CV mulai Rp10.000.",
              "Start free with 2 watermark-free PDF exports, upgrade when applying in volume, or book our CV Service from Rp10,000.",
            )}
          </p>

          <div
            className="pricing-filter-bar"
            role="group"
            aria-label={t("Filter kategori harga", "Filter pricing category")}
          >
            {(
              [
                ["all", t("Semua Paket", "All Plans")],
                ["editor", t("Langganan Editor ATS", "ATS Editor Plans")],
                ["service", t("Jasa CV & Karier", "CV & Career Service")],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={filter === key ? "filter-pill active" : "filter-pill"}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          {activeVouchers.length > 0 && (
            <div className="pricing-promo-strip" aria-label={t("Kode promo aktif", "Active promo codes")}>
              <div className="pricing-promo-strip-head">
                <Tag size={15} strokeWidth={2.2} aria-hidden="true" />
                <strong>{t("Kode Voucher Aktif", "Active Promo Codes")}</strong>
              </div>
              <div className="pricing-promo-chips">
                {activeVouchers.slice(0, 3).map((v) => (
                  <div key={v.code} className="pricing-promo-chip">
                    <span className="pricing-promo-code">{v.code}</span>
                    <span className="muted">
                      {v.discount_type === "percent"
                        ? t(`Diskon ${v.discount_value}%`, `${v.discount_value}% off`)
                        : t(
                            `Potong Rp${v.discount_value.toLocaleString("id-ID")}`,
                            `Rp${v.discount_value.toLocaleString("id-ID")} off`,
                          )}
                    </span>
                    <button
                      type="button"
                      className="quiet pricing-copy-btn"
                      onClick={() => {
                        void navigator.clipboard?.writeText(v.code).catch(() => {});
                        setCopiedCode(v.code);
                        window.setTimeout(() => setCopiedCode(""), 1800);
                      }}
                    >
                      <Copy size={13} strokeWidth={2} aria-hidden="true" />
                      <span>
                        {copiedCode === v.code
                          ? t("Disalin", "Copied")
                          : t("Salin", "Copy")}
                      </span>
                    </button>
                    <Link
                      href={
                        v.applies_to === "services"
                          ? `/order-form?voucher=${encodeURIComponent(v.code)}`
                          : `/billing?plan=monthly&voucher=${encodeURIComponent(v.code)}`
                      }
                      className="pricing-apply-link"
                    >
                      {t("Pakai", "Use")}
                      <ArrowUpRight size={13} strokeWidth={2} aria-hidden="true" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {(filter === "all" || filter === "editor") && (
        <section className="subpage-section" id="editor-plans">
          <div className="landing-inner">
            <div className="subpage-section-head">
              <div>
                <h2>{t("Langganan Editor CV ATS", "ATS CV Editor Subscriptions")}</h2>
                <p className="muted">
                  {t(
                    "Susun sendiri sepuasnya dengan pratinjau A4 langsung, Bank Profil, Pelacak Lamaran, dan AI Tailor.",
                    "Build yourself with live A4 preview, Profile Bank, Application Tracker, and AI Tailor.",
                  )}
                </p>
              </div>
              <Link href="/billing" className="quiet">
                {t("Kelola tagihan & kuota", "Manage billing & quota")}
                <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>

            <div className="pricing-editor-grid">
              {/* Free Tier */}
              <article className="pricing-card">
                <div className="pricing-card-top">
                  <div className="pricing-title-row">
                    <h3>{t("Gratis", "Free")}</h3>
                    <span className="pricing-badge is-soft">
                      {t("Selamanya", "Forever")}
                    </span>
                  </div>
                  <p className="muted">
                    {t(
                      "Cukup untuk mulai merapikan CV pertama tanpa kartu kredit.",
                      "Everything to build and export your first ATS CV.",
                    )}
                  </p>
                </div>

                <div className="pricing-price-block">
                  <div className="pricing-price-line">
                    <strong className="pricing-amount">Rp0</strong>
                    <span className="muted">/ {t("akun", "account")}</span>
                  </div>
                </div>

                <ul className="pricing-feature-list">
                  <li>
                    <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                    <span>{t("2 ekspor PDF A4 bebas watermark", "2 watermark-free A4 PDF exports")}</span>
                  </li>
                  <li>
                    <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                    <span>{t("3 template ATS (Classic, Starter, Modern)", "3 ATS templates (Classic, Starter, Modern)")}</span>
                  </li>
                  <li>
                    <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                    <span>{t("Bank Profil & Pelacak Lamaran", "Profile Bank & Application Tracker")}</span>
                  </li>
                  <li>
                    <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                    <span>{t("Editor surat lamaran ID/EN", "Bilingual ID/EN cover letter editor")}</span>
                  </li>
                </ul>

                <Link
                  href={signedIn ? "/" : "/register"}
                  className="button outline pricing-cta-btn"
                >
                  <FileText size={16} strokeWidth={1.9} aria-hidden="true" />
                  <span>
                    {signedIn
                      ? t("Buka Workspace", "Open Workspace")
                      : t("Mulai Gratis", "Start Free")}
                  </span>
                </Link>
              </article>

              {/* Weekly Plan */}
              {weekly && (
                <article className="pricing-card">
                  <div className="pricing-card-top">
                    <div className="pricing-title-row">
                      <h3>{t("Pro Mingguan", "Pro Weekly")}</h3>
                      {(weekly.badge_id || weeklySave) && (
                        <span className="pricing-badge">
                          {t(
                            weekly.badge_id || `Hemat ${weeklySave}%`,
                            weekly.badge_en || `Save ${weeklySave}%`,
                          )}
                        </span>
                      )}
                    </div>
                    <p className="muted">
                      {weekly.description ||
                        t(
                          "Cocok untuk sprint melamar kerja 7 hari penuh.",
                          "Built for an intensive 7-day job application sprint.",
                        )}
                    </p>
                  </div>

                  <div className="pricing-price-block">
                    {weekly.compare_at_price &&
                      weekly.price &&
                      weekly.compare_at_price > weekly.price && (
                        <div className="pricing-compare-row">
                          <span className="price-compare">
                            {formatRupiahCompact(weekly.compare_at_price, lang)}
                          </span>
                          {weeklySave && (
                            <span className="price-save-pill">
                              {t(`Hemat ${weeklySave}%`, `Save ${weeklySave}%`)}
                            </span>
                          )}
                        </div>
                      )}
                    <div className="pricing-price-line">
                      <strong className="pricing-amount">
                        {weekly.price
                          ? formatRupiahCompact(weekly.price, lang)
                          : t("Hubungi admin", "Contact admin")}
                      </strong>
                      <span className="muted">/ {t("7 hari", "7 days")}</span>
                    </div>
                  </div>

                  <ul className="pricing-feature-list">
                    <li>
                      <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                      <span>
                        {t(
                          `${weekly.exports} ekspor PDF A4 bebas watermark`,
                          `${weekly.exports} watermark-free A4 PDF exports`,
                        )}
                      </span>
                    </li>
                    <li>
                      <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                      <span>
                        {t(
                          `${weekly.ai} kredit AI Sesuaikan Lowongan`,
                          `${weekly.ai} AI Job Tailor credits`,
                        )}
                      </span>
                    </li>
                    <li>
                      <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                      <span>{t("Semua template & 8 font standar ATS", "All templates & 8 ATS fonts")}</span>
                    </li>
                    <li>
                      <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                      <span>{t("Bayar instan via Midtrans / Transfer", "Instant checkout via Midtrans / Bank")}</span>
                    </li>
                  </ul>

                  <Link
                    href={
                      signedIn
                        ? "/billing?plan=weekly"
                        : "/login?next=%2Fbilling%3Fplan%3Dweekly"
                    }
                    className="button outline pricing-cta-btn"
                  >
                    <span>{t("Pilih Pro Mingguan", "Choose Pro Weekly")}</span>
                    <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
                  </Link>
                </article>
              )}

              {/* Monthly Plan */}
              {monthly && (
                <article className="pricing-card is-featured">
                  <div className="pricing-card-top">
                    <div className="pricing-title-row">
                      <h3>{t("Pro Bulanan", "Pro Monthly")}</h3>
                      <span className="pricing-badge is-primary">
                        <Sparkles size={12} strokeWidth={2.3} aria-hidden="true" />
                        {t(
                          monthly.badge_id || "Paling Populer",
                          monthly.badge_en || "Most Popular",
                        )}
                      </span>
                    </div>
                    <p className="muted">
                      {monthly.description ||
                        t(
                          "Akses 30 hari penuh untuk lamar banyak posisi & perusahaan.",
                          "Full 30-day access for high-volume applications.",
                        )}
                    </p>
                  </div>

                  <div className="pricing-price-block">
                    {monthly.compare_at_price &&
                      monthly.price &&
                      monthly.compare_at_price > monthly.price && (
                        <div className="pricing-compare-row">
                          <span className="price-compare">
                            {formatRupiahCompact(monthly.compare_at_price, lang)}
                          </span>
                          {monthlySave && (
                            <span className="price-save-pill">
                              {t(`Hemat ${monthlySave}%`, `Save ${monthlySave}%`)}
                            </span>
                          )}
                        </div>
                      )}
                    <div className="pricing-price-line">
                      <strong className="pricing-amount">
                        {monthly.price
                          ? formatRupiahCompact(monthly.price, lang)
                          : t("Hubungi admin", "Contact admin")}
                      </strong>
                      <span className="muted">/ {t("30 hari", "30 days")}</span>
                    </div>
                  </div>

                  <ul className="pricing-feature-list">
                    <li>
                      <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                      <span>
                        {t(
                          `${monthly.exports} ekspor PDF A4 bebas watermark`,
                          `${monthly.exports} watermark-free A4 PDF exports`,
                        )}
                      </span>
                    </li>
                    <li>
                      <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                      <span>
                        {t(
                          `${monthly.ai} kredit AI Sesuaikan Lowongan`,
                          `${monthly.ai} AI Job Tailor credits`,
                        )}
                      </span>
                    </li>
                    <li>
                      <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                      <span>{t("Duplikat draf tak terbatas per lowongan", "Unlimited draft copies per role")}</span>
                    </li>
                    <li>
                      <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                      <span>{t("Prioritas akses template terbaru", "Priority access to new templates")}</span>
                    </li>
                  </ul>

                  <Link
                    href={
                      signedIn
                        ? "/billing?plan=monthly"
                        : "/login?next=%2Fbilling%3Fplan%3Dmonthly"
                    }
                    className="button pricing-cta-btn"
                  >
                    <span>{t("Pilih Pro Bulanan", "Choose Pro Monthly")}</span>
                    <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
                  </Link>
                </article>
              )}
            </div>
          </div>
        </section>
      )}

      {(filter === "all" || filter === "service") && (
        <section className="subpage-section is-surface" id="jasa-cv">
          <div className="landing-inner">
            <div className="subpage-section-head">
              <div>
                <h2>{t("Paket Jasa CV & Karier (Tanpa Login)", "Done-for-You CV & Career Services")}</h2>
                <p className="muted">
                  {t(
                    "Kirim catatan singkat lewat WhatsApp, langsung dirapikan menjadi berkas siap kirim. Satu kali pengerjaan, tanpa revisi.",
                    "Send your notes on WhatsApp and receive clean ready-to-send files. One-time service, no revisions.",
                  )}
                </p>
              </div>
              <Link href="/services" className="quiet">
                {t("Lihat detail & contoh hasil", "View details & samples")}
                <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>

            <div className="pricing-service-grid">
              {publishedServices.map((svc) => {
                const savePct = calcDiscountPercent(svc.price, svc.compare_at_price);
                const badgeText = t(svc.badge_id || "", svc.badge_en || "");
                return (
                  <article
                    key={svc.product}
                    className={
                      svc.highlight
                        ? "pricing-card is-featured"
                        : "pricing-card"
                    }
                  >
                    <div className="pricing-card-top">
                      <div className="pricing-title-row">
                        <h3>{t(svc.name_id, svc.name_en)}</h3>
                        {badgeText && (
                          <span
                            className={
                              svc.highlight
                                ? "pricing-badge is-primary"
                                : "pricing-badge"
                            }
                          >
                            {badgeText}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pricing-price-block">
                      {svc.compare_at_price && svc.compare_at_price > svc.price && (
                        <div className="pricing-compare-row">
                          <span className="price-compare">
                            {formatRupiahCompact(svc.compare_at_price, lang)}
                          </span>
                          {savePct && (
                            <span className="price-save-pill">
                              {t(`Hemat ${savePct}%`, `Save ${savePct}%`)}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="pricing-price-line">
                        <strong className="pricing-amount">
                          {svc.is_starting_price ? t("mulai ", "from ") : ""}
                          {formatRupiahCompact(svc.price, lang)}
                        </strong>
                      </div>
                    </div>

                    <ul className="pricing-feature-list">
                      <li>
                        <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                        <span>{t(svc.deliverable_id, svc.deliverable_en)}</span>
                      </li>
                      <li>
                        <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                        <span>{t(svc.languages_id, svc.languages_en)}</span>
                      </li>
                      <li>
                        <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                        <span>
                          {t(
                            "Satu kali pengerjaan, tanpa revisi.",
                            "One-time service, no revisions.",
                          )}
                        </span>
                      </li>
                    </ul>

                    <button
                      type="button"
                      className={
                        svc.highlight
                          ? "btn-tactile pricing-cta-btn"
                          : "outline pricing-cta-btn"
                      }
                      onClick={() => {
                        setWaProduct(svc.product);
                        setWaSeq((n) => n + 1);
                      }}
                    >
                      <WhatsAppIcon size={16} brand={!svc.highlight} />
                      <span>{t(svc.cta_id, svc.cta_en)}</span>
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {faqs.length > 0 && (
        <section className="subpage-section">
          <div className="landing-inner subpage-narrow">
            <h2 className="subpage-center-title">
              {t("Pertanyaan seputar harga & pembayaran", "Pricing & payment FAQ")}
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
