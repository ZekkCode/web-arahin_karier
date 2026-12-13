"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, ExternalLink, X } from "lucide-react";
import { tr, word, type Locale } from "@/lib/model";
import { WhatsAppIcon } from "./common";
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppOrderUrl,
  CAREER_SERVICE_PACKAGES,
  formatCareerServicePrice,
  getCareerServiceSpec,
  type CareerServiceId,
  type ServiceCatalogConfig,
} from "@/lib/service-config";

export function WhatsAppOrderModal({
  open,
  initialProduct,
  lang,
  serviceConfig,
  onClose,
}: {
  open: boolean;
  initialProduct: CareerServiceId;
  lang: Locale;
  serviceConfig: ServiceCatalogConfig;
  onClose: () => void;
}) {
  const [selectedProduct, setSelectedProduct] =
    useState<CareerServiceId>(initialProduct);
  const [docLang, setDocLang] = useState<Locale>(lang);
  const [chatOpened, setChatOpened] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const t = (id: string, en: string) => tr(lang, id, en);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const activeSpec = getCareerServiceSpec(selectedProduct);
  const activePrice = formatCareerServicePrice(
    selectedProduct,
    serviceConfig,
    lang,
  );
  const draftMessage = buildWhatsAppOrderMessage(
    selectedProduct,
    docLang,
    lang,
  );
  const whatsappUrl = buildWhatsAppOrderUrl(
    serviceConfig,
    selectedProduct,
    docLang,
    lang,
  );
  const useGreenPortfolio =
    selectedProduct === "bundle" || selectedProduct === "linkedin";

  return (
    <div
      className="modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="wa-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wa-modal-title"
      >
        <div className="modal-head">
          <div>
            <h2 id="wa-modal-title">
              {t("Pesan jasa CV lewat WhatsApp", "Order CV service via WhatsApp")}
            </h2>
            <p className="muted">
              {t(
                "Pilih layanan Arahin Karier dan bahasa dokumen tanpa perlu login. Pesan disiapkan otomatis agar bisa kamu tinjau dulu di WhatsApp.",
                "Choose a Arahin Karier service and language with no login needed. Your draft opens in WhatsApp for review before sending.",
              )}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="outline modal-close-btn"
            onClick={onClose}
          >
            <X className="line-icon" size={16} strokeWidth={2} aria-hidden="true" />
            {t("Tutup", "Close")}
          </button>
        </div>

        <div className="modal-body" data-lenis-prevent>
          <div className="wa-presenter-card">
            <div className="wa-presenter-thumb">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  useGreenPortfolio
                    ? "/assets/zakaria-service-green.webp"
                    : "/assets/person-siap-kerja-half.webp"
                }
                alt={
                  useGreenPortfolio
                    ? t(
                        "Zakaria memegang map hijau berisi CV dan surat lamaran A4",
                        "Zakaria holding an emerald folder with A4 CV and cover letter sheets",
                      )
                    : t(
                        "Zakaria memegang berkas CV ATS siap kirim",
                        "Zakaria holding a ready-to-send ATS CV folder",
                      )
                }
                className={
                  useGreenPortfolio
                    ? "wa-presenter-img is-bundle"
                    : "wa-presenter-img is-cv"
                }
              />
            </div>
            <div className="wa-presenter-copy">
              <span className="wa-presenter-kicker">
                {t("Disusun oleh Zakaria", "Prepared by Zakaria")}
              </span>
              <strong>{word(lang, activeSpec.name)}</strong>
              <p className="muted">{word(lang, activeSpec.deliverable)}</p>
            </div>
          </div>

          <div className="wa-section">
            <p className="wa-label">{t("1. Pilih paket", "1. Choose package")}</p>
            <div
              className="wa-pkg-grid"
              role="group"
              aria-label={t("Pilihan layanan Arahin Karier", "Career service packages")}
            >
              {CAREER_SERVICE_PACKAGES.map((pkg) => {
                const active = selectedProduct === pkg.product;
                const priceText = formatCareerServicePrice(
                  pkg.product,
                  serviceConfig,
                  lang,
                );
                return (
                  <button
                    key={pkg.product}
                    type="button"
                    className={
                      active ? "pkg-choice-card active" : "pkg-choice-card"
                    }
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedProduct(pkg.product);
                      setChatOpened(false);
                    }}
                  >
                    <span className="pkg-choice-top">
                      <strong>{word(lang, pkg.name)}</strong>
                      <span className="pkg-choice-price">{priceText}</span>
                    </span>
                    <span className="pkg-choice-desc">
                      <Check
                        className="line-icon"
                        size={14}
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                      <span>{word(lang, pkg.deliverable)}</span>
                    </span>
                    <span className="pkg-choice-term">
                      {t(
                        "Satu kali pengerjaan, tanpa revisi.",
                        "One-time service, no revisions.",
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
            {serviceConfig.estimate && (
              <p className="service-estimate">
                {t("Estimasi pengerjaan:", "Estimated turnaround:")}{" "}
                {serviceConfig.estimate}
              </p>
            )}
          </div>

          <div className="wa-section">
            <p className="wa-label">
              {t("2. Bahasa dokumen", "2. Document language")}
            </p>
            <div
              className="wa-lang-row"
              role="group"
              aria-label={t("Pilihan bahasa dokumen", "Document language choice")}
            >
              <button
                type="button"
                className={
                  docLang === "id" ? "wa-lang-btn active" : "wa-lang-btn"
                }
                aria-pressed={docLang === "id"}
                onClick={() => {
                  setDocLang("id");
                  setChatOpened(false);
                }}
              >
                Indonesia
              </button>
              <button
                type="button"
                className={
                  docLang === "en" ? "wa-lang-btn active" : "wa-lang-btn"
                }
                aria-pressed={docLang === "en"}
                onClick={() => {
                  setDocLang("en");
                  setChatOpened(false);
                }}
              >
                English
              </button>
            </div>
          </div>

          <div className="wa-summary-card">
            <p className="summary-brief-label">
              {t("Ringkasan pilihan", "Order summary")}
            </p>
            <dl className="wa-summary-rows">
              <div>
                <dt>{t("Paket", "Package")}</dt>
                <dd>{word(lang, activeSpec.name)}</dd>
              </div>
              <div>
                <dt>{t("Harga", "Price")}</dt>
                <dd>{activePrice}</dd>
              </div>
              <div>
                <dt>{t("Bahasa dokumen", "Document language")}</dt>
                <dd>{docLang === "id" ? "Indonesia" : "English"}</dd>
              </div>
              <div>
                <dt>{t("Ketentuan", "Terms")}</dt>
                <dd>
                  {t(
                    "Satu kali pengerjaan, tanpa revisi",
                    "One-time service, no revisions",
                  )}
                </dd>
              </div>
            </dl>
            <div className="wa-draft-preview">
              <p className="wa-draft-label">
                {t("Draf pesan WhatsApp", "WhatsApp message draft")}
              </p>
              <p className="plain-text">{draftMessage}</p>
            </div>
            <p className="muted wa-review-note">
              {t(
                "Kamu bisa meninjau, mengedit, dan mengirim sendiri pesan tersebut di WhatsApp.",
                "You can review, edit, and send the message yourself inside WhatsApp.",
              )}
            </p>
          </div>

          {chatOpened && (
            <p className="notice" role="status">
              {t(
                "Tab WhatsApp sudah dibuka. Kirim pesan langsung di WhatsApp agar admin bisa membalas detail data dan pengerjaan.",
                "WhatsApp opened in a new tab. Send the message directly in WhatsApp so the admin can reply with next steps.",
              )}
            </p>
          )}
        </div>

        <div className="modal-foot">
          <div className="modal-foot-meta">
            <strong className="price-figure">{activePrice}</strong>
            <span className="sample-modal-term">
              {t(
                "Satu kali pengerjaan, tanpa revisi.",
                "One-time service, no revisions.",
              )}
            </span>
          </div>
          <div className="wa-modal-foot-actions">
            <Link
              href={`/order-form?product=${selectedProduct}`}
              className="button outline"
              onClick={onClose}
            >
              {t("Isi Form Lengkap (A-N)", "Fill Full Form (A-N)")}
            </Link>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="button btn-tactile wa-launch-btn"
              onClick={() => setChatOpened(true)}
            >
              <WhatsAppIcon size={18} brand={false} />
              {t("Lanjut ke WhatsApp", "Continue to WhatsApp")}
              <ExternalLink
                className="line-icon"
                size={15}
                strokeWidth={1.85}
                aria-hidden="true"
              />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
