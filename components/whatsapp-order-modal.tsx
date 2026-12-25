"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { tr, word, type Locale } from "@/lib/model";
import { WhatsAppIcon } from "./common";
import {
  buildWhatsAppAskUrl,
  CAREER_SERVICE_PACKAGES,
  formatCareerServicePrice,
  getCareerServiceSpec,
  orderFormHref,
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
              {t("Mau pesan apa?", "What would you like to order?")}
            </h2>
            <p className="muted">
              {t(
                "Pilih satu, lalu isi formnya. Tidak perlu buat akun.",
                "Pick one, then fill in the form. No account needed.",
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
            <a
              href={buildWhatsAppAskUrl(serviceConfig, selectedProduct, lang)}
              target="_blank"
              rel="noopener noreferrer"
              className="button outline"
            >
              <WhatsAppIcon size={16} brand />
              {t("Tanya dulu", "Ask first")}
            </a>
            <Link
              href={orderFormHref(selectedProduct)}
              className="button btn-tactile wa-launch-btn"
              onClick={onClose}
            >
              {t("Isi form pesanan", "Fill in the order form")}
              <ArrowRight className="line-icon" size={15} strokeWidth={2.1} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
