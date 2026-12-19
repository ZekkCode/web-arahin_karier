"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ExternalLink, X } from "lucide-react";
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
              {t("Pesan jasa lewat WhatsApp", "Order via WhatsApp")}
            </h2>
            <p className="muted">
              {t(
                "Tanpa login. Pesan otomatis disiapkan untuk kamu tinjau dulu di WhatsApp.",
                "No login needed. Your draft opens in WhatsApp to review before sending.",
              )}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="outline modal-close-btn"
            onClick={onClose}
            aria-label={t("Tutup", "Close")}
          >
            <X className="line-icon" size={15} strokeWidth={2} aria-hidden="true" />
            <span>{t("Tutup", "Close")}</span>
          </button>
        </div>

        <div className="modal-body" data-lenis-prevent>
          <div className="wa-section">
            <p className="wa-label">{t("Pilih paket", "Choose package")}</p>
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
                      {word(lang, pkg.deliverable)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="wa-inline-bar">
            <span className="wa-label">
              {t("Bahasa dokumen", "Document language")}
            </span>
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

          <details className="wa-draft-details">
            <summary>
              {t("Pratinjau pesan WhatsApp", "Preview WhatsApp message")}
              {serviceConfig.estimate ? ` · ${serviceConfig.estimate}` : ""}
            </summary>
            <div className="wa-draft-preview">
              <p className="plain-text">{draftMessage}</p>
            </div>
          </details>

          {chatOpened && (
            <p className="notice" role="status">
              {t(
                "Tab WhatsApp sudah dibuka. Kirim pesan langsung agar admin bisa membalas detail pengerjaan.",
                "WhatsApp opened in a new tab. Send the message so the admin can confirm details.",
              )}
            </p>
          )}
        </div>

        <div className="modal-foot">
          <div className="modal-foot-meta">
            <strong className="price-figure">
              {word(lang, activeSpec.name)} · {activePrice}
            </strong>
            <span className="sample-modal-term">
              {t(
                "Harga final dikonfirmasi di WhatsApp · Satu kali pengerjaan.",
                "Final rate confirmed on WhatsApp · One-time service.",
              )}
            </span>
          </div>
          <div className="wa-modal-foot-actions">
            <Link
              href={`/order-form?product=${selectedProduct}`}
              className="button outline"
              onClick={onClose}
            >
              {t("Isi Form (A-N)", "Fill Form (A-N)")}
            </Link>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="button btn-tactile wa-launch-btn"
              onClick={() => setChatOpened(true)}
            >
              <WhatsAppIcon size={16} brand={false} />
              {t("Lanjut ke WhatsApp", "Open WhatsApp")}
              <ExternalLink
                className="line-icon"
                size={14}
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
