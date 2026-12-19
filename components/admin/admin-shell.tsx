"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  ArrowLeft,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Layers,
  ShieldCheck,
} from "lucide-react";
import {
  canAccessOwnerCv,
  canManageRoles,
  getRoleLabel,
  hasAdminPermission,
} from "@/lib/admin-auth";
import type { AdminRole } from "@/lib/cms";
import { tr, type Locale } from "@/lib/model";

export function AdminShell({
  lang,
  role,
  email,
  setupMode,
  denied,
  mfaRequired,
  children,
}: {
  lang: Locale;
  role: AdminRole;
  email: string;
  setupMode: boolean;
  denied?: boolean;
  mfaRequired?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const t = (id: string, en: string) => tr(lang, id, en);

  if (denied) {
    return (
      <main className="admin-denied-box">
        <h1>
          {mfaRequired
            ? t("Verifikasi MFA diperlukan", "MFA verification required")
            : t("Akses dibatasi", "Access restricted")}
        </h1>
        <p className="admin-page-sub">
          {mfaRequired
            ? t(
                "Selesaikan verifikasi 2 langkah (MFA) pada akun owner terlebih dahulu untuk membuka Panel Admin.",
                "Complete 2-step MFA verification on your owner account to open the Admin Panel.",
              )
            : t(
                `Akun ${email || "ini"} tidak memiliki izin role untuk halaman ini.`,
                `Account ${email || "this account"} does not have role permissions for this page.`,
              )}
        </p>
        <div className="admin-actions-row">
          <Link href="/" className="button">
            {t("Kembali ke beranda", "Back to home")}
          </Link>
        </div>
      </main>
    );
  }

  const navItems = [
    {
      href: "/admin-ak",
      label: t("Ringkasan", "Overview"),
      icon: LayoutDashboard,
      visible: true,
    },
    {
      href: "/admin-ak/content",
      label: t("Konten & CMS", "Content & CMS"),
      icon: Layers,
      visible: hasAdminPermission(role, "content:read"),
    },
    {
      href: "/admin-ak/orders",
      label: t("Pesanan & Dampak", "Orders & Impact"),
      icon: ClipboardList,
      visible: hasAdminPermission(role, "orders:read"),
    },
    {
      href: "/admin-ak/team",
      label: t("Tim & Role", "Team & Roles"),
      icon: ShieldCheck,
      visible: canManageRoles(role),
    },
    {
      href: "/admin-ak/cv",
      label: t("CV Saya", "My CV"),
      icon: FileText,
      visible: canAccessOwnerCv(role),
    },
  ].filter((item) => item.visible);

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div>
          <div className="admin-brand-row">
            <Link href="/admin-ak" className="admin-brand-link">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/branding/logo-mark-badge.webp"
                alt=""
                width={26}
                height={26}
                aria-hidden="true"
                style={{ borderRadius: 6, display: "block" }}
              />
              <span>Arahin Admin</span>
            </Link>
            <span className="admin-role-pill">{getRoleLabel(role, lang)}</span>
          </div>

          <nav
            className="admin-nav"
            aria-label={t("Navigasi admin", "Admin navigation")}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={
                    active ? "admin-nav-link is-active" : "admin-nav-link"
                  }
                  aria-current={active ? "page" : undefined}
                >
                  <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="admin-sidebar-foot">
          {email && (
            <p className="admin-account-email" title={email}>
              {email}
            </p>
          )}
          <Link href="/" className="admin-nav-link">
            <ArrowLeft size={15} strokeWidth={1.9} aria-hidden="true" />
            <span>{t("Kembali ke web", "Back to site")}</span>
          </Link>
        </div>
      </aside>

      <main className="admin-main">
        {setupMode && (
          <div className="admin-setup-banner" role="status">
            <strong>
              {t("Mode Pratinjau Lokal (Read-Only): ", "Local Preview Mode (Read-Only): ")}
            </strong>
            {t(
              "Variabel env Supabase belum diatur di .env.local. Jalankan migrasi SQL dan isi NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_KEY, serta SUPABASE_SERVICE_ROLE_KEY untuk menyimpan perubahan CRUD ke database.",
              "Supabase env vars are not set in .env.local. Run SQL migrations and configure NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_KEY, and SUPABASE_SERVICE_ROLE_KEY to persist CRUD changes.",
            )}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
