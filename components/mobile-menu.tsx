"use client";

import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import {
  ClipboardList,
  FileText,
  LayoutTemplate,
  PackageSearch,
  PenLine,
  Rows3,
} from "lucide-react";
import { tr, type Locale } from "@/lib/model";
import { LanguageToggle } from "./common";

type MenuItem = {
  href: string;
  icon: typeof FileText;
  label: string;
  hint: string;
  onClick?: () => void;
};

/**
 * Menu layar kecil. Dirender di dalam <header className="site-header has-mobile-menu">
 * supaya selalu menempel tepat di bawah header.
 */
export function MobileMenu({
  lang,
  onLangChange,
  onClose,
  onStartEditor,
  account,
  showLinks = true,
}: {
  lang: Locale;
  onLangChange: (next: Locale) => void;
  onClose: () => void;
  /** Beranda membuka editor tanpa memuat ulang halaman; halaman lain memakai tautan. */
  onStartEditor?: () => void;
  /** Tombol Masuk, Ruang kerja, atau Keluar, sesuai status pengguna. */
  account?: ReactNode;
  /** Ruang kerja punya navigasi bawah sendiri, jadi daftar halaman disembunyikan. */
  showLinks?: boolean;
}) {
  const t = (id: string, en: string) => tr(lang, id, en);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const groups: { title: string; items: MenuItem[] }[] = [
    {
      title: t("Buat CV sendiri", "Make your own CV"),
      items: [
        {
          href: "/?intent=template:classic",
          icon: PenLine,
          label: t("Mulai di editor", "Start in the editor"),
          hint: t("Gratis 2 kali unduh PDF", "2 free PDF downloads"),
          onClick: onStartEditor,
        },
        {
          href: "/templates",
          icon: LayoutTemplate,
          label: t("Pilih template", "Choose a template"),
          hint: t("CV dan surat lamaran", "CV and cover letter"),
        },
        {
          href: "/contoh-cv",
          icon: Rows3,
          label: t("Lihat contoh CV", "See CV examples"),
          hint: t("Dikelompokkan per posisi kerja", "Grouped by job role"),
        },
      ],
    },
    {
      title: t("Dibuatkan tim kami", "Have our team write it"),
      items: [
        {
          href: "/services",
          icon: FileText,
          label: t("Pilih paket jasa", "Choose a service"),
          hint: t("CV, surat lamaran, dan LinkedIn", "CV, cover letter, and LinkedIn"),
        },
        {
          href: "/order-form",
          icon: ClipboardList,
          label: t("Isi form pesanan", "Fill in the order form"),
          hint: t("Tanpa perlu buat akun", "No account needed"),
        },
        {
          href: "/track",
          icon: PackageSearch,
          label: t("Lacak pesanan", "Track an order"),
          hint: t("Pakai kode pesanan", "Use your order code"),
        },
      ],
    },
  ];

  return (
    <>
      <div className="mobile-menu-backdrop" aria-hidden="true" onClick={onClose} />
      <nav
        className="mobile-menu"
        aria-label={t("Menu navigasi mobile", "Mobile navigation menu")}
      >
        {showLinks &&
          groups.map((group) => (
            <section key={group.title} className="mobile-menu-group">
              <h2>{group.title}</h2>
              <ul>
                {group.items.map(({ href, icon: Icon, label, hint, onClick }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      prefetch={false}
                      onClick={(event) => {
                        onClose();
                        if (onClick) {
                          event.preventDefault();
                          onClick();
                        }
                      }}
                    >
                      <Icon size={20} strokeWidth={1.9} aria-hidden="true" />
                      <span>
                        <strong>{label}</strong>
                        <small>{hint}</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        {showLinks && (
          <div className="mobile-menu-more">
            <Link href="/pricing" prefetch={false} onClick={onClose}>
              {t("Harga", "Pricing")}
            </Link>
            <Link href="/about" prefetch={false} onClick={onClose}>
              {t("Tentang", "About")}
            </Link>
            <Link href="/contact" prefetch={false} onClick={onClose}>
              {t("Kontak", "Contact")}
            </Link>
          </div>
        )}
        <div className="mobile-menu-foot">
          <LanguageToggle lang={lang} onChange={onLangChange} />
          {account}
        </div>
      </nav>
    </>
  );
}
