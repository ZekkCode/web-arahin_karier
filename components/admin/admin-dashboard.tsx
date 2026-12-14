"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { canManageRoles, hasAdminPermission } from "@/lib/admin-auth";
import type { AdminRole } from "@/lib/cms";
import type { FeatureFlag } from "@/lib/feature-flags";
import { tr, type Locale } from "@/lib/model";
import { formatRupiahCompact } from "@/lib/service-config";
import type { SloSnapshot } from "@/lib/slo";
import { AdminToast } from "./admin-toast";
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
  slo?: SloSnapshot;
  featureFlags?: FeatureFlag[];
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
  const [savingFlag, setSavingFlag] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [error, setError] = useState("");
  const canEditFlags = hasAdminPermission(role, "integrations:write");
  const t = (id: string, en: string) => tr(lang, id, en);

  async function saveFeatureFlag(flag: FeatureFlag) {
    setSavingFlag(true);
    setToastMsg("");
    try {
      const res = await fetch("/api/admin/flags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: flag.key,
          enabled: flag.enabled,
          rollout_percent: flag.rollout_percent,
        }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        setToastMsg(
          errBody.error === "MIGRATION_12_REQUIRED"
            ? t(
                "Gagal: jalankan Migrasi SQL #12 (feature_flags) di Supabase terlebih dahulu.",
                "Failed: run SQL Migration #12 (feature_flags) in Supabase first.",
              )
            : t("Gagal menyimpan Feature Flag.", "Failed to save Feature Flag."),
        );
        return;
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              featureFlags: (prev.featureFlags ?? []).map((item) =>
                item.key === flag.key ? flag : item,
              ),
            }
          : prev,
      );
      setToastMsg(
        t(
          `Flag "${flag.label_id}" tersimpan (${flag.enabled ? `Aktif ${flag.rollout_percent}%` : "Nonaktif"}).`,
          `Flag "${flag.label_en}" saved (${flag.enabled ? `On ${flag.rollout_percent}%` : "Off"}).`,
        ),
      );
    } catch {
      setToastMsg(t("Gagal terhubung ke server.", "Failed to reach server."));
    } finally {
      setSavingFlag(false);
    }
  }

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

      {data?.slo && (
        <section className="admin-card">
          <div className="admin-card-head">
            <div>
              <h2>{t("Kesehatan Sistem, SLO & Error Budget", "System Health, SLO & Error Budget")}</h2>
              <p className="admin-page-sub" style={{ margin: "0.2rem 0 0" }}>
                {t(
                  `Target SLA ${data.slo.sloTargetPercent}% (budget ${data.slo.monthlyErrorBudgetMinutes} mnt/bln) · Region ${data.slo.region} · Pooler ${data.slo.poolerMode}`,
                  `SLA Target ${data.slo.sloTargetPercent}% (${data.slo.monthlyErrorBudgetMinutes} min/mo budget) · Region ${data.slo.region} · Pooler ${data.slo.poolerMode}`,
                )}
              </p>
            </div>
            <span
              className={`admin-status-badge ${
                data.slo.errorBudgetRemainingPercent >= 50 ? "is-done" : "is-warn"
              }`}
            >
              {data.slo.coldStartStatus === "warm"
                ? t("Instance Warm", "Warm Instance")
                : t("Baru Bangun (Cold)", "Cold Start")}
            </span>
          </div>
          <div className="admin-kpi-grid" style={{ marginBottom: 0 }}>
            <article className="admin-kpi-card">
              <span className="admin-kpi-label">{t("Availability Window", "Window Availability")}</span>
              <strong className="admin-kpi-value">{data.slo.availabilityPercent}%</strong>
            </article>
            <article className="admin-kpi-card">
              <span className="admin-kpi-label">{t("Sisa Error Budget", "Error Budget Left")}</span>
              <strong className="admin-kpi-value">{data.slo.errorBudgetRemainingPercent}%</strong>
            </article>
            <article className="admin-kpi-card">
              <span className="admin-kpi-label">{t("Latensi p50 / p95", "Latency p50 / p95")}</span>
              <strong className="admin-kpi-value">
                {data.slo.latencyP50Ms}ms / {data.slo.latencyP95Ms}ms
              </strong>
            </article>
            <article className="admin-kpi-card">
              <span className="admin-kpi-label">{t("Circuit Breaker Sheet", "Sheet Circuit Breaker")}</span>
              <strong className="admin-kpi-value">{data.slo.circuits.googleAppsScript}</strong>
            </article>
          </div>
        </section>
      )}

      {data?.featureFlags && data.featureFlags.length > 0 && (
        <section className="admin-card">
          <div className="admin-card-head">
            <div>
              <h2>{t("Feature Flags & Canary Rollout", "Feature Flags & Canary Rollout")}</h2>
              <p className="admin-page-sub" style={{ margin: "0.2rem 0 0" }}>
                {t(
                  "Saklar on/off fitur & persentase rilis bertahap (Canary 0-100%) tanpa redeploy kode.",
                  "Runtime feature kill-switches and staged Canary rollout (0-100%) without redeploying.",
                )}
              </p>
            </div>
          </div>
          <div className="admin-recap-list">
            {data.featureFlags.map((flag) => (
              <div key={flag.key} className="admin-recap-row">
                <div className="admin-recap-info">
                  <strong className="admin-recap-title">
                    {lang === "en" ? flag.label_en : flag.label_id}
                  </strong>
                  <p className="admin-recap-desc">
                    <code>{flag.key}</code> · {flag.description_id}
                  </p>
                </div>
                <div className="admin-row-actions">
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.35rem",
                      fontSize: "0.78rem",
                      fontWeight: 600,
                    }}
                  >
                    <span>Canary:</span>
                    <select
                      disabled={!canEditFlags || savingFlag}
                      value={flag.rollout_percent}
                      onChange={(e) => {
                        const nextPct = Number(e.target.value);
                        void saveFeatureFlag({ ...flag, rollout_percent: nextPct });
                      }}
                    >
                      <option value={0}>0%</option>
                      <option value={10}>10%</option>
                      <option value={25}>25%</option>
                      <option value={50}>50%</option>
                      <option value={100}>100%</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    className={`admin-mini-btn ${flag.enabled ? "is-primary" : ""}`}
                    disabled={!canEditFlags || savingFlag}
                    onClick={() =>
                      void saveFeatureFlag({ ...flag, enabled: !flag.enabled })
                    }
                  >
                    {flag.enabled ? t("Aktif (ON)", "Enabled (ON)") : t("Nonaktif (OFF)", "Disabled (OFF)")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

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

      <AdminToast
        lang={lang}
        busy={savingFlag}
        busyMessage={t("Menyimpan Feature Flag...", "Saving Feature Flag...")}
        message={toastMsg}
        onDismiss={() => setToastMsg("")}
      />
    </div>
  );
}
