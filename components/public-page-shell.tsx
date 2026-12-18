"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";
import { tr, type Locale } from "@/lib/model";
import { LanguageToggle } from "./common";

export type PublicActiveNav =
  | "templates"
  | "pricing"
  | "services"
  | "order-form"
  | "track"
  | "billing"
  | "about"
  | "contact"
  | "refund"
  | "";

export function PublicPageShell({
  initialLang,
  signedIn = false,
  activeNav = "",
  onLangChange,
  children,
}: {
  initialLang: Locale;
  signedIn?: boolean;
  activeNav?: PublicActiveNav;
  onLangChange?: (next: Locale) => void;
  children: ReactNode;
}) {
  const [lang, setLang] = useState<Locale>(initialLang);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const t = (id: string, en: string) => tr(lang, id, en);

  function switchLang(next: Locale) {
    setLang(next);
    document.cookie = `arahin_locale=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = next;
    onLangChange?.(next);
  }

  return (
    <div className="public-subpage">
      <header className="site-header">
        <Link href="/" className="wordmark has-logo" aria-label="Arahin Karier">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/branding/logo-main.webp"
            alt="Arahin Karier"
            width={120}
            height={31}
            className="brand-wordmark-img"
          />
        </Link>
        <nav
          className="public-nav"
          aria-label={t("Navigasi utama", "Primary navigation")}
        >
          <Link
            href="/templates"
            prefetch={false}
            className={activeNav === "templates" ? "is-current" : undefined}
          >
            {t("Template", "Templates")}
          </Link>
          <Link
            href="/pricing"
            prefetch={false}
            className={activeNav === "pricing" ? "is-current" : undefined}
          >
            {t("Harga", "Pricing")}
          </Link>
          <Link
            href="/services"
            prefetch={false}
            className={activeNav === "services" ? "is-current" : undefined}
          >
            {t("Jasa CV", "CV Service")}
          </Link>
          <Link
            href="/order-form"
            prefetch={false}
            className={activeNav === "order-form" ? "is-current" : undefined}
          >
            {t("Form CV", "CV Form")}
          </Link>
          <Link
            href="/track"
            prefetch={false}
            className={activeNav === "track" ? "is-current" : undefined}
          >
            {t("Lacak Order", "Track Order")}
          </Link>
          <Link
            href="/about"
            prefetch={false}
            className={activeNav === "about" ? "is-current" : undefined}
          >
            {t("Tentang", "About")}
          </Link>
          <Link
            href="/contact"
            prefetch={false}
            className={activeNav === "contact" ? "is-current" : undefined}
          >
            {t("Kontak", "Contact")}
          </Link>
        </nav>
        <div className="header-actions">
          <LanguageToggle lang={lang} onChange={switchLang} />
          {signedIn ? (
            <>
              <Link href="/billing" prefetch={false} className="button outline">
                {t("Billing", "Billing")}
              </Link>
              <Link href="/?view=docs" prefetch={false} className="button">
                {t("Workspace", "Workspace")}
              </Link>
            </>
          ) : (
            <>
              <Link href="/login" prefetch={false} className="button outline">
                {t("Masuk", "Sign in")}
              </Link>
              <Link href="/register" prefetch={false} className="button">
                {t("Daftar", "Sign up")}
              </Link>
            </>
          )}
          <button
            type="button"
            className="mobile-nav-toggle"
            aria-expanded={mobileMenuOpen}
            aria-label={
              mobileMenuOpen
                ? t("Tutup menu", "Close menu")
                : t("Buka menu", "Open menu")
            }
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            {mobileMenuOpen ? (
              <X size={20} strokeWidth={2.2} aria-hidden="true" />
            ) : (
              <Menu size={20} strokeWidth={2.2} aria-hidden="true" />
            )}
          </button>
        </div>
      </header>
      {mobileMenuOpen && (
        <nav
          className="mobile-nav-drawer"
          aria-label={t("Menu navigasi mobile", "Mobile navigation menu")}
        >
          <Link href="/templates" prefetch={false} onClick={() => setMobileMenuOpen(false)}>
            {t("Template ATS", "ATS Templates")}
          </Link>
          <Link href="/contoh-cv" prefetch={false} onClick={() => setMobileMenuOpen(false)}>
            {t("Contoh CV ATS", "ATS CV Examples")}
          </Link>
          <Link href="/pricing" prefetch={false} onClick={() => setMobileMenuOpen(false)}>
            {t("Harga & Paket", "Pricing & Plans")}
          </Link>
          <Link href="/services" prefetch={false} onClick={() => setMobileMenuOpen(false)}>
            {t("Jasa CV & LinkedIn", "CV & LinkedIn Services")}
          </Link>
          <Link href="/order-form" prefetch={false} onClick={() => setMobileMenuOpen(false)}>
            {t("Form Data CV (A-N)", "CV Intake Form (A-N)")}
          </Link>
          <Link href="/track" prefetch={false} onClick={() => setMobileMenuOpen(false)}>
            {t("Lacak Pesanan", "Track Order")}
          </Link>
          <Link href="/about" prefetch={false} onClick={() => setMobileMenuOpen(false)}>
            {t("Tentang", "About")}
          </Link>
          <Link href="/contact" prefetch={false} onClick={() => setMobileMenuOpen(false)}>
            {t("Kontak", "Contact")}
          </Link>
        </nav>
      )}

      <main className="subpage-main">{children}</main>

      <footer className="subpage-footer">
        <div className="subpage-footer-inner">
          <div className="subpage-footer-grid">
            <div className="subpage-footer-brand">
              <Link href="/" className="wordmark has-logo" aria-label="Arahin Karier">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/branding/logo-main.webp"
                  alt="Arahin Karier"
                  width={122}
                  height={31}
                  loading="lazy"
                  decoding="async"
                  className="brand-wordmark-img"
                />
              </Link>
              <p>
                {t(
                  "Editor CV ATS, surat lamaran, dan jasa penulisan karier siap kirim untuk pencari kerja Indonesia.",
                  "ATS CV editor, cover letters, and ready-to-send career writing services.",
                )}
              </p>
            </div>

            <nav
              className="subpage-footer-col"
              aria-label={t("Navigasi produk", "Product navigation")}
            >
              <h3>{t("Produk", "Product")}</h3>
              <Link href="/templates" prefetch={false}>{t("Template ATS", "ATS Templates")}</Link>
              <Link href="/contoh-cv" prefetch={false}>{t("Contoh CV ATS", "CV Examples")}</Link>
              <Link href="/pricing" prefetch={false}>{t("Harga & Paket", "Pricing & Plans")}</Link>
              <Link href="/billing" prefetch={false}>{t("Tagihan & Kuota", "Billing & Quota")}</Link>
            </nav>

            <nav
              className="subpage-footer-col"
              aria-label={t("Navigasi layanan", "Services navigation")}
            >
              <h3>{t("Layanan", "Services")}</h3>
              <Link href="/services" prefetch={false}>{t("Jasa CV & LinkedIn", "CV & LinkedIn Service")}</Link>
              <Link href="/order-form" prefetch={false}>{t("Form Data CV", "CV Intake Form")}</Link>
              <Link href="/track" prefetch={false}>{t("Lacak Pesanan", "Track Order")}</Link>
            </nav>

            <nav
              className="subpage-footer-col"
              aria-label={t("Informasi & legal", "Company & legal")}
            >
              <h3>{t("Informasi", "Company")}</h3>
              <Link href="/about" prefetch={false}>{t("Tentang Kami", "About Us")}</Link>
              <Link href="/contact" prefetch={false}>{t("Kontak", "Contact")}</Link>
              <Link href="/refund" prefetch={false}>{t("Kebijakan Refund", "Refund Policy")}</Link>
              <div className="subpage-footer-legal-pair">
                <Link href="/privacy" prefetch={false}>{t("Privasi", "Privacy")}</Link>
                <span aria-hidden="true">·</span>
                <Link href="/terms" prefetch={false}>{t("Ketentuan", "Terms")}</Link>
              </div>
            </nav>
          </div>

          <div className="subpage-footer-bottom">
            <span>
              © {new Date().getFullYear()} Arahin Karier · ZekkTech, Mojokerto.
            </span>
            <span>
              {t("Career Guidance & Personal Branding", "Career Guidance & Personal Branding")}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
