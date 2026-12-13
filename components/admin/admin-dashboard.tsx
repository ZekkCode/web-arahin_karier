"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { canManageRoles, hasAdminPermission } from "@/lib/admin-auth";
import type { AdminRole } from "@/lib/cms";
import { tr, type Locale } from "@/lib/model";
import { formatRupiahCompact } from "@/lib/service-config";
import {
  OrderRecapLinksCard,
  type AdminOrderRecapLinks,
} from "./order-recap-links-card";

type AuditRow = {
  id: number;
  actor_id: string | null;
  order_id: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  created_at: string;
};

type OverviewPayload = {
  setupMode: boolean;
  kpis: {
    totalOrders: number;
    pendingOrders: number;
    paidRevenue: number;
    totalExports: number;
    publishedTestimonials: number;
    publishedFaqs: number;
    publishedCompanies: number;
    adminCount: number;
  };
  recentAudit: AuditRow[];
};

export function AdminDashboard({
  lang,
  role,
  setupMode = false,
  recapLinks,
}: {
  lang: Locale;
  role: AdminRole;
  setupMode?: boolean;
  recapLinks: AdminOrderRecapLinks;
}) {
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const t = (id: string, en: string) => tr(lang, id, en);

  const fetchOverview = useCallback(async () => {
    const res = await fetch("/api/admin/overview", { cache: "no-store" });
    if (!res.ok) throw new Error("LOAD_FAILED");
    return (await res.json()) as OverviewPayload;
  }, []);

  const refresh = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const payload = await fetchOverview();
      setData(payload);
    } catch {
      setError(
        tr(lang, "Gagal memuat ringkasan admin.", "Failed to load admin overview."),
      );
    } finally {
      setBusy(false);
    }
  }, [fetchOverview, lang]);

  useEffect(() => {
    let active = true;
    fetchOverview()
      .then((payload) => {
        if (!active) return;
        setData(payload);
        setError("");
      })
      .catch(() => {
        if (!active) return;
        setError(
          tr(lang, "Gagal memuat ringkasan admin.", "Failed to load admin overview."),
        );
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [fetchOverview, lang]);

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <h1>{t("Ringkasan Admin", "Admin Overview")}</h1>
          <p className="admin-page-sub">
            {t(
              "Pantau pesanan masuk, konten CMS live, dan riwayat aktivitas tim.",
              "Track incoming orders, live CMS content, and team audit logs.",
            )}
          </p>
        </div>
        <button
          type="button"
          className="admin-mini-btn"
          onClick={() => void refresh()}
          disabled={busy}
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span>{t("Muat ulang", "Refresh")}</span>
        </button>
      </div>

      {error && (
        <div className="admin-setup-banner" role="alert">
          {error}
        </div>
      )}

      <div className="admin-kpi-grid">
        <article className="admin-kpi-card">
          <span className="admin-kpi-label">
            {t("Total Pesanan", "Total Orders")}
          </span>
          <strong className="admin-kpi-value">
            {data?.kpis.totalOrders ?? 0}
          </strong>
        </article>
        <article className="admin-kpi-card">
          <span className="admin-kpi-label">
            {t("Pesanan Aktif", "Pending Orders")}
          </span>
          <strong className="admin-kpi-value">
            {data?.kpis.pendingOrders ?? 0}
          </strong>
        </article>
        <article className="admin-kpi-card">
          <span className="admin-kpi-label">
            {t("Omzet Terkonfirmasi", "Confirmed Revenue")}
          </span>
          <strong className="admin-kpi-value">
            {formatRupiahCompact(data?.kpis.paidRevenue ?? 0, lang)}
          </strong>
        </article>
        <article className="admin-kpi-card">
          <span className="admin-kpi-label">
            {t("Total Ekspor PDF", "Total PDF Exports")}
          </span>
          <strong className="admin-kpi-value">
            {data?.kpis.totalExports ?? 0}
          </strong>
        </article>
        <article className="admin-kpi-card">
          <span className="admin-kpi-label">
            {t("Testimoni Tayang", "Live Testimonials")}
          </span>
          <strong className="admin-kpi-value">
            {data?.kpis.publishedTestimonials ?? 0}
          </strong>
        </article>
        <article className="admin-kpi-card">
          <span className="admin-kpi-label">{t("FAQ Tayang", "Live FAQs")}</span>
          <strong className="admin-kpi-value">
            {data?.kpis.publishedFaqs ?? 0}
          </strong>
        </article>
        <article className="admin-kpi-card">
          <span className="admin-kpi-label">
            {t("Logo Perusahaan", "Company Logos")}
          </span>
          <strong className="admin-kpi-value">
            {data?.kpis.publishedCompanies ?? 0}
          </strong>
        </article>
        <article className="admin-kpi-card">
          <span className="admin-kpi-label">{t("Tim Admin", "Admin Team")}</span>
          <strong className="admin-kpi-value">
            {data?.kpis.adminCount ?? 1}
          </strong>
        </article>
      </div>

      <section className="admin-card">
        <div className="admin-card-head">
          <h2>{t("Pintasan Modul CRUD", "CRUD Module Shortcuts")}</h2>
        </div>
        <div className="admin-actions-row" style={{ marginTop: 0 }}>
          {hasAdminPermission(role, "content:read") && (
            <Link href="/admin-ak/content" className="admin-mini-btn is-primary">
              {t("Kelola Konten & CMS", "Manage Content & CMS")}
            </Link>
          )}
          {hasAdminPermission(role, "orders:read") && (
            <Link href="/admin-ak/orders" className="admin-mini-btn">
              {t("Kelola Pesanan & Dampak", "Manage Orders & Impact")}
            </Link>
          )}
          {canManageRoles(role) && (
            <Link href="/admin-ak/team" className="admin-mini-btn">
              {t("Kelola Tim & Role", "Manage Team & Roles")}
            </Link>
          )}
        </div>
      </section>

      <OrderRecapLinksCard
        lang={lang}
        role={role}
        setupMode={setupMode}
        links={recapLinks}
      />

      <section className="admin-card">
        <div className="admin-card-head">
          <h2>{t("Riwayat Audit Terbaru", "Recent Audit Events")}</h2>
        </div>
        {!data || data.recentAudit.length === 0 ? (
          <p className="admin-page-sub">
            {t(
              "Belum ada catatan aktivitas admin yang terekam.",
              "No admin activity logged yet.",
            )}
          </p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t("Waktu", "Time")}</th>
                  <th>{t("Aksi", "Action")}</th>
                  <th>{t("Entitas", "Entity")}</th>
                  <th>{t("Referensi", "Reference")}</th>
                </tr>
              </thead>
              <tbody>
                {data.recentAudit.map((row) => (
                  <tr key={row.id}>
                    <td>{new Date(row.created_at).toLocaleString("id-ID")}</td>
                    <td>
                      <span className="admin-status-badge">{row.action}</span>
                    </td>
                    <td>{row.entity_type || (row.order_id ? "order" : "-")}</td>
                    <td>{row.entity_id || row.order_id || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
