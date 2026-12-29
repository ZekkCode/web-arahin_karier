"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { hasAdminPermission } from "@/lib/admin-auth";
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
    completedOrders?: number;
    intakeTotal?: number;
    intakeActive?: number;
    intakeReady?: number;
    paidRevenue: number;
    totalExports: number;
    publishedTestimonials: number;
    publishedFaqs: number;
    publishedCompanies: number;
    adminCount: number;
  };
  syncHealth?: {
    unsyncedSheets: number;
    readyMissingImpact: number;
    impactRecordsCount: number;
  };
  recentAudit: AuditRow[];
  slo?: SloSnapshot;
  featureFlags?: FeatureFlag[];
};

type OverviewTab = "activity" | "flags" | "system";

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
  const [tab, setTab] = useState<OverviewTab>("activity");
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [busy, setBusy] = useState(true);
  const [savingFlag, setSavingFlag] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [error, setError] = useState("");
  const canEditFlags = hasAdminPermission(role, "integrations:write");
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
                "Gagal: jalankan Migrasi SQL #12 (feature_flags) di Supabase dulu.",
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
          `"${flag.label_id}" tersimpan (${flag.enabled ? `Aktif ${flag.rollout_percent}%` : "Nonaktif"}).`,
          `"${flag.label_en}" saved (${flag.enabled ? `On ${flag.rollout_percent}%` : "Off"}).`,
        ),
      );
    } catch {
      setToastMsg(t("Gagal terhubung ke server.", "Failed to reach server."));
    } finally {
      setSavingFlag(false);
    }
  }

  const activeFlagsCount = (data?.featureFlags ?? []).filter((f) => f.enabled).length;

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <h1>{t("Ringkasan", "Overview")}</h1>
          <p className="admin-page-sub">
            {t(
              "Pesanan aktif, performa server, dan saklar fitur dalam satu tampilan ringkas.",
              "Active orders, server health, and feature controls in one compact view.",
            )}
          </p>
        </div>
        <button
          type="button"
          className="admin-mini-btn"
          onClick={() => void refresh()}
          disabled={busy}
        >
          <RefreshCw size={13} aria-hidden="true" />
          <span>{t("Muat ulang", "Refresh")}</span>
        </button>
      </div>

      {error && (
        <div className="admin-setup-banner" role="alert">
          {error}
        </div>
      )}

      {data?.syncHealth &&
        (data.syncHealth.unsyncedSheets > 0 ||
          data.syncHealth.readyMissingImpact > 0) && (
          <div className="admin-setup-banner" role="status">
            <strong>{t("Perlu sinkronisasi:", "Sync needed:")}</strong>{" "}
            {data.syncHealth.unsyncedSheets > 0 && (
              <span>
                {data.syncHealth.unsyncedSheets}{" "}
                {t("order belum tersinkron ke Google Sheet.", "orders pending Google Sheet sync.")}{" "}
              </span>
            )}
            {data.syncHealth.readyMissingImpact > 0 && (
              <span>
                {data.syncHealth.readyMissingImpact}{" "}
                {t("order selesai belum masuk Catatan Dampak.", "completed orders missing from Impact Log.")}{" "}
              </span>
            )}
            <Link href="/admin-ak/orders" className="admin-inline-link">
              {t("Buka Pesanan & Sinkronkan ->", "Open Orders & Sync ->")}
            </Link>
          </div>
        )}

      {/* Single flat 4-column metric strip (synced with Form Data CV + Workspace Orders) */}
      <div className="admin-kpi-strip">
        <Link href="/admin-ak/orders" className="admin-kpi-cell admin-kpi-link">
          <span className="admin-kpi-label">{t("Pesanan Aktif", "Active Orders")}</span>
          <strong className="admin-kpi-value">{data?.kpis.pendingOrders ?? 0}</strong>
          <span className="admin-kpi-meta">
            {data?.kpis.completedOrders ?? 0} {t("selesai", "done")} ·{" "}
            {data?.kpis.totalOrders ?? 0} {t("total masuk", "total")}
          </span>
        </Link>
        <div className="admin-kpi-cell">
          <span className="admin-kpi-label">{t("Omzet Masuk", "Confirmed Revenue")}</span>
          <strong className="admin-kpi-value">
            {formatRupiahCompact(data?.kpis.paidRevenue ?? 0, lang)}
          </strong>
          <span className="admin-kpi-meta">
            {t("terkonfirmasi & selesai", "paid & delivered")}
          </span>
        </div>
        <div className="admin-kpi-cell">
          <span className="admin-kpi-label">{t("Ekspor PDF", "PDF Exports")}</span>
          <strong className="admin-kpi-value">{data?.kpis.totalExports ?? 0}</strong>
          <span className="admin-kpi-meta">
            {data?.kpis.adminCount ?? 1} {t("admin aktif", "admins")}
          </span>
        </div>
        <div className="admin-kpi-cell">
          <span className="admin-kpi-label">{t("Status Server", "Server Health")}</span>
          <strong className="admin-kpi-value">
            {data?.slo ? `${data.slo.availabilityPercent}%` : "100%"}
          </strong>
          <span className="admin-kpi-meta">
            {data?.slo
              ? `${data.slo.region} · ${data.slo.circuits.googleAppsScript}`
              : "sin1 · ready"}
          </span>
        </div>
      </div>

      {/* Focused 3-tab switcher so every view fits calmly in 1 screen */}
      <div className="admin-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "activity"}
          className={tab === "activity" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => setTab("activity")}
        >
          {t("Aktivitas", "Activity")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "flags"}
          className={tab === "flags" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => setTab("flags")}
        >
          {t("Kontrol Fitur", "Feature Flags")} ({activeFlagsCount}/
          {data?.featureFlags?.length ?? 5})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "system"}
          className={tab === "system" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => setTab("system")}
        >
          {t("Sistem & Link Sheet", "System & Links")}
        </button>
      </div>

      {tab === "activity" && (
        <>
          <div className="admin-quick-bar">
            {recapLinks.spreadsheetUrl && (
              <a
                href={recapLinks.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="admin-mini-btn is-primary"
              >
                <span>{t("Buka Google Sheet", "Open Google Sheet")}</span>
                <ExternalLink size={12} aria-hidden="true" />
              </a>
            )}
            {recapLinks.formPublicUrl && (
              <a
                href={recapLinks.formPublicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="admin-mini-btn"
              >
                <span>{t("Buka Form Pembeli", "Open Buyer Form")}</span>
                <ExternalLink size={12} aria-hidden="true" />
              </a>
            )}
            {hasAdminPermission(role, "orders:read") && (
              <Link href="/admin-ak/orders" className="admin-mini-btn">
                {t("Kelola Pesanan & /track", "Manage Orders & /track")}
              </Link>
            )}
          </div>

          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Aktivitas Terbaru", "Recent Activity")}</h2>
              <span className="admin-kpi-meta">
                {t("10 catatan terakhir", "Latest 10 events")}
              </span>
            </div>
            {!data || data.recentAudit.length === 0 ? (
              <p className="admin-page-sub">
                {t("Belum ada aktivitas terekam.", "No activity logged yet.")}
              </p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{t("Waktu", "Time")}</th>
                      <th>{t("Aksi", "Action")}</th>
                      <th>{t("Entitas", "Entity")}</th>
                      <th>{t("Referensi", "Ref")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentAudit.slice(0, 10).map((row) => (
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
        </>
      )}

      {tab === "flags" && (
        <section className="admin-card">
          <div className="admin-card-head">
            <div>
              <h2>{t("Saklar Fitur & Canary Rollout", "Feature Flags & Canary")}</h2>
              <p className="admin-page-sub" style={{ margin: "0.15rem 0 0" }}>
                {t(
                  "Matikan atau atur persentase rilis fitur secara langsung tanpa deploy ulang.",
                  "Toggle features or adjust Canary rollout % live without redeploying.",
                )}
              </p>
            </div>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t("Fitur", "Feature")}</th>
                  <th>{t("Canary", "Canary")}</th>
                  <th>{t("Status", "Status")}</th>
                </tr>
              </thead>
              <tbody>
                {(data?.featureFlags ?? []).map((flag) => (
                  <tr key={flag.key}>
                    <td>
                      <strong>{lang === "en" ? flag.label_en : flag.label_id}</strong>
                      <div className="admin-kpi-meta">
                        <code>{flag.key}</code> · {flag.description_id}
                      </div>
                    </td>
                    <td>
                      <select
                        className="admin-compact-select"
                        disabled={!canEditFlags || savingFlag}
                        value={flag.rollout_percent}
                        onChange={(e) =>
                          void saveFeatureFlag({
                            ...flag,
                            rollout_percent: Number(e.target.value),
                          })
                        }
                      >
                        <option value={0}>0%</option>
                        <option value={10}>10%</option>
                        <option value={25}>25%</option>
                        <option value={50}>50%</option>
                        <option value={100}>100%</option>
                      </select>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`admin-mini-btn ${flag.enabled ? "is-primary" : ""}`}
                        disabled={!canEditFlags || savingFlag}
                        onClick={() =>
                          void saveFeatureFlag({ ...flag, enabled: !flag.enabled })
                        }
                      >
                        {flag.enabled ? "ON" : "OFF"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "system" && (
        <>
          {data?.slo && (
            <div className="admin-kpi-strip" style={{ marginBottom: "1rem" }}>
              <div className="admin-kpi-cell">
                <span className="admin-kpi-label">{t("Target SLA", "SLA Target")}</span>
                <strong className="admin-kpi-value">{data.slo.sloTargetPercent}%</strong>
                <span className="admin-kpi-meta">
                  {data.slo.monthlyErrorBudgetMinutes} {t("mnt/bln", "min/mo")}
                </span>
              </div>
              <div className="admin-kpi-cell">
                <span className="admin-kpi-label">{t("Sisa Error Budget", "Budget Left")}</span>
                <strong className="admin-kpi-value">
                  {data.slo.errorBudgetRemainingPercent}%
                </strong>
                <span className="admin-kpi-meta">{data.slo.poolerMode}</span>
              </div>
              <div className="admin-kpi-cell">
                <span className="admin-kpi-label">{t("Latensi p50 / p95", "Latency p50 / p95")}</span>
                <strong className="admin-kpi-value">
                  {data.slo.latencyP50Ms} / {data.slo.latencyP95Ms}ms
                </strong>
                <span className="admin-kpi-meta">{data.slo.coldStartStatus}</span>
              </div>
              <div className="admin-kpi-cell">
                <span className="admin-kpi-label">{t("Circuit Breaker", "Circuit Breaker")}</span>
                <strong className="admin-kpi-value">
                  {data.slo.circuits.googleAppsScript}
                </strong>
                <span className="admin-kpi-meta">
                  AI: {data.slo.circuits.aiGateway}
                </span>
              </div>
            </div>
          )}

          <OrderRecapLinksCard
            lang={lang}
            role={role}
            setupMode={setupMode}
            links={recapLinks}
          />
        </>
      )}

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
