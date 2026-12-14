"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminToast } from "./admin-toast";
import { canConfirmPayment, canManagePricing } from "@/lib/admin-auth";
import type { AdminRole } from "@/lib/cms";
import type { ImpactMetrics, ImpactRecord } from "@/lib/impact";
import {
  loadLocalBilling,
  loadLocalImpact,
  loadLocalIntakeSubmissions,
  loadLocalPlans,
  loadLocalTemplates,
  loadLocalTrackingOrders,
  loadLocalVouchers,
  saveLocalBilling,
  saveLocalImpact,
  saveLocalPlans,
  saveLocalTemplates,
  saveLocalTrackingOrders,
  saveLocalVouchers,
} from "@/lib/local-demo-store";
import { SERVICE_PRODUCT_LABELS, type StoredCvIntake } from "@/lib/cv-intake";
import {
  DEFAULT_EDITOR_PLANS,
  defaultTemplates,
  tr,
  type Locale,
  type Plan,
  type Template,
} from "@/lib/model";
import { formatRupiahCompact } from "@/lib/service-config";
import {
  DEFAULT_PROMO_VOUCHERS,
  DEFAULT_PUBLIC_TRACKING_ORDERS,
  maskClientName,
  TRACKING_STAGES,
  type PromoVoucher,
  type PublicOrderTracking,
  type TrackingStage,
} from "@/lib/vouchers";
import {
  OrderRecapLinksCard,
  type AdminOrderRecapLinks,
} from "./order-recap-links-card";

type AdminOrderRow = {
  id: string;
  product: string;
  payment: string;
  status: "received" | "working" | "done";
  paid_at: string | null;
  amount: number;
  language: string;
  created_at: string;
  payment_reference: string;
  brief: string;
};

function makeLocalId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

type OrdersTab = "orders" | "intake" | "tracking" | "vouchers" | "impact" | "plans";

export function OrdersManager({
  lang,
  role,
  setupMode,
  recapLinks,
}: {
  lang: Locale;
  role: AdminRole;
  setupMode: boolean;
  recapLinks: AdminOrderRecapLinks;
}) {
  const [tab, setTab] = useState<OrdersTab>("orders");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [impactRecords, setImpactRecords] = useState<ImpactRecord[]>([]);
  const [impactMetrics, setImpactMetrics] = useState<ImpactMetrics>({
    extra_helped_clients: 0,
    extra_documents: 0,
    interview_rate_note: "",
  });
  const [plans, setPlans] = useState<Plan[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [vouchers, setVouchers] = useState<PromoVoucher[]>(DEFAULT_PROMO_VOUCHERS);
  const [newVoucher, setNewVoucher] = useState({
    code: "",
    discount_type: "percent" as "percent" | "fixed",
    discount_value: 15,
    min_amount: 10000,
    max_uses: 100,
    applies_to: "all" as "all" | "plans" | "services",
    note_id: "",
  });
  const [trackingOrders, setTrackingOrders] = useState<PublicOrderTracking[]>(
    DEFAULT_PUBLIC_TRACKING_ORDERS,
  );
  const [intakeList, setIntakeList] = useState<StoredCvIntake[]>([]);
  const [newTracking, setNewTracking] = useState({
    tracking_code: "",
    client_name: "",
    product_name_id: "Paket CV + Surat Lamaran",
    stage: "queued" as TrackingStage,
    estimated_done_at: "1-2 hari kerja",
    note_id: "",
  });
  const [newImpact, setNewImpact] = useState({
    role_title: "",
    service_type: "cv" as "cv" | "bundle" | "review",
    docs_count: 1,
    outcome: "",
    helped_at: new Date().toISOString().slice(0, 10),
    published: true,
  });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const limit = 20;
  const t = (id: string, en: string) => tr(lang, id, en);

  const applyOrdersData = useCallback(
    (body: {
      orders?: AdminOrderRow[];
      ordersTotal?: number;
      impactRecords?: ImpactRecord[];
      impactMetrics?: ImpactMetrics;
      plans?: Plan[];
      templates?: Template[];
      vouchers?: PromoVoucher[];
      trackingOrders?: PublicOrderTracking[];
      intakeSubmissions?: StoredCvIntake[];
    }) => {
      if (setupMode) {
        const localBilling = loadLocalBilling();
        const mappedOrders: AdminOrderRow[] = localBilling.orders.map((o) => ({
          id: o.id,
          product: o.product,
          payment: o.payment,
          status: o.status,
          paid_at: o.paid_at,
          amount: o.amount,
          language: o.language,
          created_at: o.created_at ?? new Date().toISOString(),
          payment_reference: o.payment_reference,
          brief: o.brief,
        }));
        const filteredOrders = mappedOrders.filter((row) => {
          if (statusFilter !== "all" && row.status !== statusFilter) return false;
          if (searchQuery.trim()) {
            const q = searchQuery.trim().toLowerCase();
            return (
              row.id.toLowerCase().includes(q) ||
              row.product.toLowerCase().includes(q) ||
              row.payment_reference.toLowerCase().includes(q) ||
              row.brief.toLowerCase().includes(q)
            );
          }
          return true;
        });
        setOrders(filteredOrders);
        setOrdersTotal(filteredOrders.length);
        const localImpact = loadLocalImpact();
        setImpactRecords(localImpact.records);
        setImpactMetrics(localImpact.metrics);
        setPlans(
          loadLocalPlans(
            body.plans && body.plans.length > 0 ? body.plans : DEFAULT_EDITOR_PLANS,
          ),
        );
        setTemplates(
          loadLocalTemplates(
            body.templates && body.templates.length > 0
              ? body.templates
              : defaultTemplates,
          ),
        );
      } else {
        setOrders(body.orders ?? []);
        setOrdersTotal(body.ordersTotal ?? 0);
        setImpactRecords(body.impactRecords ?? []);
        if (body.impactMetrics) setImpactMetrics(body.impactMetrics);
        setPlans(body.plans ?? []);
        setTemplates(body.templates ?? []);
      }
      setVouchers(
        setupMode
          ? loadLocalVouchers(
              body.vouchers && body.vouchers.length > 0
                ? body.vouchers
                : DEFAULT_PROMO_VOUCHERS,
            )
          : (body.vouchers ?? DEFAULT_PROMO_VOUCHERS),
      );
      setTrackingOrders(
        setupMode
          ? loadLocalTrackingOrders(
              body.trackingOrders && body.trackingOrders.length > 0
                ? body.trackingOrders
                : DEFAULT_PUBLIC_TRACKING_ORDERS,
            )
          : (body.trackingOrders ?? []),
      );
      setIntakeList(
        setupMode
          ? loadLocalIntakeSubmissions()
          : (body.intakeSubmissions ?? []),
      );
    },
    [setupMode, statusFilter, searchQuery],
  );

  const buildOrdersUrl = useCallback(
    (extra?: Record<string, string>) => {
      const qs = new URLSearchParams({
        limit: String(limit),
        offset: String(offset),
      });
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (searchQuery.trim()) qs.set("q", searchQuery.trim());
      if (extra) {
        for (const [k, v] of Object.entries(extra)) qs.set(k, v);
      }
      return `/api/admin/orders?${qs.toString()}`;
    },
    [offset, searchQuery, statusFilter],
  );

  const load = useCallback(async () => {
    const res = await fetch(buildOrdersUrl(), { cache: "no-store" });
    if (!res.ok) return;
    applyOrdersData(await res.json());
  }, [applyOrdersData, buildOrdersUrl]);

  useEffect(() => {
    let active = true;
    fetch(buildOrdersUrl(), { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (active && body) applyOrdersData(body);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [applyOrdersData, buildOrdersUrl]);

  async function runOp(payload: Record<string, unknown>, okMessage: string) {
    if (setupMode) {
      const op = String(payload.op || "");
      const targetId = typeof payload.id === "string" ? payload.id : "";
      if (op === "order-confirm" || op === "order-start" || op === "order-done") {
        const billing = loadLocalBilling();
        const now = new Date().toISOString();
        const nextOrders = billing.orders.map((row) => {
          if (row.id !== targetId) return row;
          if (op === "order-confirm") return { ...row, paid_at: row.paid_at ?? now };
          if (op === "order-start") return { ...row, status: "working" as const };
          return { ...row, status: "done" as const };
        });
        saveLocalBilling({ ...billing, orders: nextOrders });
        setOrders(
          nextOrders.map((o) => ({
            id: o.id,
            product: o.product,
            payment: o.payment,
            status: o.status,
            paid_at: o.paid_at,
            amount: o.amount,
            language: o.language,
            created_at: o.created_at ?? now,
            payment_reference: o.payment_reference,
            brief: o.brief,
          })),
        );
        setOrdersTotal(nextOrders.length);
        setStatus(`${okMessage} (Mode lokal)`);
        return;
      }
      if (op === "impact-metrics") {
        const nextMetrics = payload.data as ImpactMetrics;
        const current = loadLocalImpact();
        saveLocalImpact({ ...current, metrics: nextMetrics });
        setImpactMetrics(nextMetrics);
        setStatus(`${okMessage} (Mode lokal)`);
        return;
      }
      if (op === "impact-create") {
        const raw = payload.data as Omit<ImpactRecord, "id">;
        const created: ImpactRecord = {
          ...raw,
          id: makeLocalId("imp"),
        };
        const current = loadLocalImpact();
        const nextRecords = [created, ...current.records];
        saveLocalImpact({ ...current, records: nextRecords });
        setImpactRecords(nextRecords);
        setStatus(`${okMessage} (Mode lokal)`);
        return;
      }
      if (op === "impact-delete") {
        const current = loadLocalImpact();
        const nextRecords = current.records.filter((r) => r.id !== targetId);
        saveLocalImpact({ ...current, records: nextRecords });
        setImpactRecords(nextRecords);
        setStatus(`${okMessage} (Mode lokal)`);
        return;
      }
      if (op === "template-save") {
        const tpl = payload.data as Template;
        const next = templates.map((row) =>
          row.slug === tpl.slug && row.version === tpl.version ? tpl : row,
        );
        setTemplates(next);
        saveLocalTemplates(next);
        setStatus(`${okMessage} (Mode lokal)`);
        return;
      }
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        setStatus(
          `${t("Gagal menyimpan perubahan.", "Failed to save changes.")}${errBody.error ? ` (${errBody.error})` : ""}`,
        );
      } else {
        setStatus(okMessage);
        await load();
      }
    } catch {
      setStatus(
        t(
          "Gagal terhubung ke server. Periksa internet lalu coba lagi.",
          "Failed to reach server. Check your connection and retry.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <h1>{t("Pesanan & Catatan Dampak", "Orders & Impact")}</h1>
          <p className="admin-page-sub">
            {t(
              "Kelola antrean jasa CV, konfirmasi pembayaran, catatan dampak publik, dan paket langganan.",
              "Manage CV service queue, payment confirmation, public impact logs, and plans.",
            )}
          </p>
        </div>
      </div>

      {status && (
        <div className="admin-setup-banner" role="status">
          {status}
        </div>
      )}

      <div className="admin-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "orders"}
          className={tab === "orders" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => setTab("orders")}
        >
          {t("Pesanan", "Orders")} ({ordersTotal})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "intake"}
          className={tab === "intake" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => {
            if (setupMode) {
              setIntakeList(loadLocalIntakeSubmissions());
            } else {
              void load();
            }
            setTab("intake");
          }}
        >
          {t("Form Data CV (A-N)", "CV Intake Forms")} ({intakeList.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "tracking"}
          className={tab === "tracking" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => setTab("tracking")}
        >
          {t("Lacak Publik (/track)", "Public Tracking")} ({trackingOrders.length})
        </button>
        {canManagePricing(role) && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "vouchers"}
            className={tab === "vouchers" ? "admin-tab-btn is-active" : "admin-tab-btn"}
            onClick={() => setTab("vouchers")}
          >
            {t("Voucher Promo", "Promo Vouchers")} ({vouchers.length})
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={tab === "impact"}
          className={tab === "impact" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => setTab("impact")}
        >
          {t("Catatan Dampak", "Impact Log")} ({impactRecords.length})
        </button>
        {canManagePricing(role) && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "plans"}
            className={tab === "plans" ? "admin-tab-btn is-active" : "admin-tab-btn"}
            onClick={() => setTab("plans")}
          >
            {t("Template & Paket Langganan", "Templates & Plans")}
          </button>
        )}
      </div>

      {tab === "orders" && (
        <>
          <section className="admin-card">
          <div className="admin-card-head">
            <h2>{t("Daftar Pesanan", "Order Queue")}</h2>
            <div className="admin-row-actions">
              <input
                type="search"
                aria-label={t("Cari pesanan", "Search orders")}
                placeholder={t("Cari ref / produk…", "Search ref / product…")}
                value={searchQuery}
                onChange={(e) => {
                  setOffset(0);
                  setSearchQuery(e.target.value);
                }}
                style={{
                  width: 190,
                  minHeight: 30,
                  padding: "0.25rem 0.55rem",
                  fontSize: "0.78rem",
                }}
              />
              {["all", "received", "working", "done"].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={
                    statusFilter === st
                      ? "admin-mini-btn is-primary"
                      : "admin-mini-btn"
                  }
                  onClick={() => {
                    setOffset(0);
                    setStatusFilter(st);
                  }}
                >
                  {st === "all" ? t("Semua", "All") : st}
                </button>
              ))}
              <a
                href={buildOrdersUrl({ format: "csv" })}
                className="admin-mini-btn"
                download="arahin-orders.csv"
              >
                {t("Export CSV", "Export CSV")}
              </a>
            </div>
          </div>

          {orders.length === 0 ? (
            <p className="admin-page-sub">
              {t("Belum ada pesanan pada filter ini.", "No orders in this filter.")}
            </p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t("Tanggal", "Date")}</th>
                    <th>{t("Produk", "Product")}</th>
                    <th>{t("Nominal", "Amount")}</th>
                    <th>{t("Bayar", "Payment")}</th>
                    <th>Status</th>
                    <th>{t("Aksi", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id}>
                      <td>{new Date(order.created_at).toLocaleDateString("id-ID")}</td>
                      <td>
                        <strong>{order.product.toUpperCase()}</strong> ({order.language})
                      </td>
                      <td>{formatRupiahCompact(order.amount, lang)}</td>
                      <td>
                        <span
                          className={
                            order.paid_at
                              ? "admin-status-badge is-live"
                              : "admin-status-badge is-warn"
                          }
                        >
                          {order.paid_at
                            ? t("Lunas", "Paid")
                            : `${order.payment} · ${t("Menunggu", "Pending")}`}
                        </span>
                      </td>
                      <td>
                        <span className={`admin-status-badge is-${order.status}`}>
                          {order.status}
                        </span>
                      </td>
                      <td>
                        <div className="admin-row-actions">
                          {!order.paid_at &&
                            order.payment === "manual" &&
                            canConfirmPayment(role) && (
                              <button
                                type="button"
                                className="admin-mini-btn is-primary"
                                disabled={busy}
                                onClick={() =>
                                  void runOp(
                                    { op: "order-confirm", id: order.id },
                                    t("Pembayaran dikonfirmasi.", "Payment confirmed."),
                                  )
                                }
                              >
                                {t("Konfirmasi bayar", "Confirm payment")}
                              </button>
                            )}
                          {order.status === "received" && (
                            <button
                              type="button"
                              className="admin-mini-btn"
                              disabled={busy}
                              onClick={() =>
                                void runOp(
                                  { op: "order-start", id: order.id },
                                  t("Status diubah ke working.", "Marked as working."),
                                )
                              }
                            >
                              {t("Kerjakan", "Start")}
                            </button>
                          )}
                          {order.status !== "done" && (
                            <button
                              type="button"
                              className="admin-mini-btn"
                              disabled={busy}
                              onClick={() =>
                                void runOp(
                                  { op: "order-done", id: order.id },
                                  t("Pesanan selesai.", "Marked as done."),
                                )
                              }
                            >
                              {t("Selesai", "Done")}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {ordersTotal > limit && (
            <div className="admin-actions-row">
              <button
                type="button"
                className="admin-mini-btn"
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - limit))}
              >
                {t("Sebelumnya", "Previous")}
              </button>
              <button
                type="button"
                className="admin-mini-btn"
                disabled={offset + limit >= ordersTotal}
                onClick={() => setOffset(offset + limit)}
              >
                {t("Berikutnya", "Next")}
              </button>
            </div>
          )}
          </section>
          <OrderRecapLinksCard
            lang={lang}
            role={role}
            setupMode={setupMode}
            links={recapLinks}
          />
        </>
      )}

      {tab === "impact" && (
        <>
          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Angka Tambahan Publik", "Public Impact Counters")}</h2>
            </div>
            <div className="admin-form-grid">
              <div className="admin-field">
                <label htmlFor="imp-clients">
                  {t("Tambahan Kandidat Dibantu", "Extra Helped Clients")}
                </label>
                <input
                  id="imp-clients"
                  type="number"
                  min={0}
                  disabled={busy}
                  value={impactMetrics.extra_helped_clients}
                  onChange={(e) =>
                    setImpactMetrics((prev) => ({
                      ...prev,
                      extra_helped_clients: Number(e.target.value) || 0,
                    }))
                  }
                />
              </div>
              <div className="admin-field">
                <label htmlFor="imp-docs">
                  {t("Tambahan Dokumen Disiapkan", "Extra Documents Prepared")}
                </label>
                <input
                  id="imp-docs"
                  type="number"
                  min={0}
                  disabled={busy}
                  value={impactMetrics.extra_documents}
                  onChange={(e) =>
                    setImpactMetrics((prev) => ({
                      ...prev,
                      extra_documents: Number(e.target.value) || 0,
                    }))
                  }
                />
              </div>
              <div className="admin-field is-full">
                <label htmlFor="imp-note">
                  {t("Catatan Hasil Wawancara", "Interview Rate Note")}
                </label>
                <input
                  id="imp-note"
                  type="text"
                  disabled={busy}
                  value={impactMetrics.interview_rate_note}
                  onChange={(e) =>
                    setImpactMetrics((prev) => ({
                      ...prev,
                      interview_rate_note: e.target.value,
                    }))
                  }
                />
              </div>
            </div>
            <div className="admin-actions-row">
              <button
                type="button"
                className="admin-mini-btn is-primary"
                disabled={busy}
                onClick={() =>
                  void runOp(
                    { op: "impact-metrics", data: impactMetrics },
                    t("Metrik dampak tersimpan.", "Impact metrics saved."),
                  )
                }
              >
                {t("Simpan metrik", "Save metrics")}
              </button>
            </div>
          </section>

          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Tambah Catatan Bantuan", "Add Impact Record")}</h2>
            </div>
            <div className="admin-form-grid">
              <div className="admin-field">
                <label htmlFor="rec-role">{t("Posisi Target", "Target Role")}</label>
                <input
                  id="rec-role"
                  type="text"
                  disabled={busy}
                  placeholder="Staff Administrasi"
                  value={newImpact.role_title}
                  onChange={(e) =>
                    setNewImpact((p) => ({ ...p, role_title: e.target.value }))
                  }
                />
              </div>
              <div className="admin-field">
                <label htmlFor="rec-svc">{t("Jenis Jasa", "Service Type")}</label>
                <select
                  id="rec-svc"
                  disabled={busy}
                  value={newImpact.service_type}
                  onChange={(e) =>
                    setNewImpact((p) => ({
                      ...p,
                      service_type: e.target.value as "cv" | "bundle" | "review",
                    }))
                  }
                >
                  <option value="cv">CV PDF</option>
                  <option value="bundle">CV + Surat</option>
                  <option value="review">Review CV</option>
                </select>
              </div>
              <div className="admin-field">
                <label htmlFor="rec-outcome">{t("Hasil", "Outcome")}</label>
                <input
                  id="rec-outcome"
                  type="text"
                  disabled={busy}
                  placeholder="Dipanggil interview HR"
                  value={newImpact.outcome}
                  onChange={(e) =>
                    setNewImpact((p) => ({ ...p, outcome: e.target.value }))
                  }
                />
              </div>
              <div className="admin-field">
                <label htmlFor="rec-date">{t("Tanggal", "Date")}</label>
                <input
                  id="rec-date"
                  type="date"
                  disabled={busy}
                  value={newImpact.helped_at}
                  onChange={(e) =>
                    setNewImpact((p) => ({ ...p, helped_at: e.target.value }))
                  }
                />
              </div>
            </div>
            <div className="admin-actions-row">
              <button
                type="button"
                className="admin-mini-btn is-primary"
                disabled={busy || newImpact.role_title.trim().length < 2}
                onClick={async () => {
                  await runOp(
                    { op: "impact-create", data: newImpact },
                    t("Catatan bantuan ditambahkan.", "Impact record added."),
                  );
                  setNewImpact((p) => ({ ...p, role_title: "", outcome: "" }));
                }}
              >
                {t("Tambah catatan", "Add record")}
              </button>
            </div>
          </section>

          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Daftar Catatan Bantuan", "Impact Records")}</h2>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t("Posisi", "Role")}</th>
                    <th>{t("Layanan", "Service")}</th>
                    <th>{t("Hasil", "Outcome")}</th>
                    <th>{t("Tanggal", "Date")}</th>
                    <th>{t("Aksi", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {impactRecords.map((rec) => (
                    <tr key={rec.id}>
                      <td>{rec.role_title}</td>
                      <td>{rec.service_type}</td>
                      <td>{rec.outcome || "-"}</td>
                      <td>{rec.helped_at}</td>
                      <td>
                        <button
                          type="button"
                          className="admin-mini-btn is-danger"
                          disabled={busy}
                          onClick={() =>
                            void runOp(
                              { op: "impact-delete", id: rec.id },
                              t("Catatan dihapus.", "Record deleted."),
                            )
                          }
                        >
                          {t("Hapus", "Delete")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === "plans" && canManagePricing(role) && (
        <>
          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Paket Langganan Editor", "Editor Subscription Plans")}</h2>
              {setupMode && (
                <span className="admin-muted">
                  {t(
                    "Mode lokal aktif: perubahan harga langsung tersimpan & tampil di /pricing dan /billing.",
                    "Local mode active: price changes save immediately and appear on /pricing and /billing.",
                  )}
                </span>
              )}
            </div>
            {plans.map((p, idx) => (
              <div
                key={p.code}
                style={{
                  paddingBottom: "1rem",
                  marginBottom: "1rem",
                  borderBottom: idx < plans.length - 1 ? "1px solid #e2e8e4" : "none",
                }}
              >
                <div className="admin-form-grid">
                  <div className="admin-field">
                    <label>{p.code.toUpperCase()} · {t("Harga Aktif (Rp)", "Active Price (Rp)")}</label>
                    <input
                      type="number"
                      min={0}
                      disabled={busy}
                      value={p.price ?? 0}
                      onChange={(e) => {
                        const next = [...plans];
                        next[idx] = { ...p, price: Number(e.target.value) || null };
                        setPlans(next);
                      }}
                    />
                  </div>
                  <div className="admin-field">
                    <label>{t("Harga Coret / Promo (Rp)", "Strikethrough Price (Rp)")}</label>
                    <input
                      type="number"
                      min={0}
                      disabled={busy}
                      value={p.compare_at_price ?? 0}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        const next = [...plans];
                        next[idx] = { ...p, compare_at_price: val > 0 ? val : null };
                        setPlans(next);
                      }}
                    />
                  </div>
                  <div className="admin-field">
                    <label>{t("Badge Promo (ID)", "Promo Badge (ID)")}</label>
                    <input
                      disabled={busy}
                      value={p.badge_id ?? ""}
                      placeholder={t("Contoh: Paling Populer", "e.g. Most Popular")}
                      onChange={(e) => {
                        const next = [...plans];
                        next[idx] = { ...p, badge_id: e.target.value };
                        setPlans(next);
                      }}
                    />
                  </div>
                  <div className="admin-field">
                    <label>{t("Kuota Ekspor / AI", "Exports / AI Quota")}</label>
                    <div className="admin-row-actions">
                      <input
                        type="number"
                        aria-label={`${p.code} exports`}
                        disabled={busy}
                        value={p.exports}
                        onChange={(e) => {
                          const next = [...plans];
                          next[idx] = { ...p, exports: Number(e.target.value) || 0 };
                          setPlans(next);
                        }}
                      />
                      <input
                        type="number"
                        aria-label={`${p.code} ai`}
                        disabled={busy}
                        value={p.ai}
                        onChange={(e) => {
                          const next = [...plans];
                          next[idx] = { ...p, ai: Number(e.target.value) || 0 };
                          setPlans(next);
                        }}
                      />
                      <button
                        type="button"
                        className="admin-mini-btn is-primary"
                        disabled={busy}
                        onClick={() => {
                          if (setupMode) {
                            saveLocalPlans(plans);
                            setStatus(
                              t(
                                `Paket ${p.code.toUpperCase()} tersimpan (mode lokal) dan langsung aktif di /pricing & /billing.`,
                                `Plan ${p.code.toUpperCase()} saved locally and active on /pricing & /billing.`,
                              ),
                            );
                            return;
                          }
                          void runOp(
                            { op: "plan-save", data: plans[idx] },
                            t("Paket tersimpan.", "Plan saved."),
                          );
                        }}
                      >
                        {t("Simpan", "Save")}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </section>

          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Katalog Template CV", "CV Template Catalog")}</h2>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Slug</th>
                    <th>{t("Nama", "Name")}</th>
                    <th>Status</th>
                    <th>{t("Aksi", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {templates.map((tpl) => (
                    <tr key={`${tpl.slug}-${tpl.version}`}>
                      <td>{tpl.slug} v{tpl.version}</td>
                      <td>{tpl.name}</td>
                      <td>
                        <span
                          className={
                            tpl.published
                              ? "admin-status-badge is-live"
                              : "admin-status-badge"
                          }
                        >
                          {tpl.published ? "Published" : "Draft"}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="admin-mini-btn"
                          disabled={busy}
                          onClick={() =>
                            void runOp(
                              {
                                op: "template-save",
                                data: { ...tpl, published: !tpl.published },
                              },
                              t("Template diperbarui.", "Template updated."),
                            )
                          }
                        >
                          {tpl.published
                            ? t("Sembunyikan", "Unpublish")
                            : t("Tayangkan", "Publish")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === "vouchers" && canManagePricing(role) && (
        <>
          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Buat Kode Voucher Promo Baru", "Create Promo Voucher Code")}</h2>
            </div>
            <div className="admin-form-grid">
              <div className="admin-field">
                <label>{t("Kode Voucher (A-Z, 0-9)", "Voucher Code (A-Z, 0-9)")}</label>
                <input
                  value={newVoucher.code}
                  placeholder="PROMO25"
                  maxLength={32}
                  onChange={(e) =>
                    setNewVoucher({
                      ...newVoucher,
                      code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""),
                    })
                  }
                />
              </div>
              <div className="admin-field">
                <label>{t("Jenis Potongan", "Discount Type")}</label>
                <select
                  value={newVoucher.discount_type}
                  onChange={(e) =>
                    setNewVoucher({
                      ...newVoucher,
                      discount_type: e.target.value as "percent" | "fixed",
                    })
                  }
                >
                  <option value="percent">{t("Persentase (%)", "Percentage (%)")}</option>
                  <option value="fixed">{t("Nominal Tetap (Rp)", "Fixed Amount (Rp)")}</option>
                </select>
              </div>
              <div className="admin-field">
                <label>
                  {newVoucher.discount_type === "percent"
                    ? t("Nilai Diskon (%)", "Discount Value (%)")
                    : t("Nilai Potongan (Rp)", "Discount Amount (Rp)")}
                </label>
                <input
                  type="number"
                  min={1}
                  value={newVoucher.discount_value}
                  onChange={(e) =>
                    setNewVoucher({
                      ...newVoucher,
                      discount_value: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                />
              </div>
              <div className="admin-field">
                <label>{t("Minimum Transaksi (Rp)", "Minimum Spend (Rp)")}</label>
                <input
                  type="number"
                  min={0}
                  value={newVoucher.min_amount}
                  onChange={(e) =>
                    setNewVoucher({
                      ...newVoucher,
                      min_amount: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </div>
              <div className="admin-field">
                <label>{t("Kuota Pemakaian", "Usage Cap")}</label>
                <input
                  type="number"
                  min={1}
                  value={newVoucher.max_uses}
                  onChange={(e) =>
                    setNewVoucher({
                      ...newVoucher,
                      max_uses: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                />
              </div>
              <div className="admin-field">
                <label>{t("Berlaku Untuk", "Applies To")}</label>
                <select
                  value={newVoucher.applies_to}
                  onChange={(e) =>
                    setNewVoucher({
                      ...newVoucher,
                      applies_to: e.target.value as "all" | "plans" | "services",
                    })
                  }
                >
                  <option value="all">{t("Semua Paket", "All Packages")}</option>
                  <option value="plans">{t("Langganan Editor", "Editor Plans")}</option>
                  <option value="services">{t("Jasa CV", "CV Services")}</option>
                </select>
              </div>
              <div className="admin-field">
                <label>{t("Catatan Promo", "Promo Note")}</label>
                <input
                  value={newVoucher.note_id}
                  placeholder={t("Misal: Promo akhir bulan", "e.g. Month-end promo")}
                  onChange={(e) =>
                    setNewVoucher({ ...newVoucher, note_id: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="admin-actions-row">
              <button
                type="button"
                className="admin-mini-btn is-primary"
                disabled={busy || newVoucher.code.trim().length < 3}
                onClick={() => {
                  const item: PromoVoucher = {
                    code: newVoucher.code.trim().toUpperCase(),
                    discount_type: newVoucher.discount_type,
                    discount_value: newVoucher.discount_value,
                    min_amount: newVoucher.min_amount,
                    max_uses: newVoucher.max_uses,
                    used_count: 0,
                    applies_to: newVoucher.applies_to,
                    active: true,
                    expires_at: null,
                    note_id: newVoucher.note_id.trim(),
                    note_en: newVoucher.note_id.trim(),
                  };
                  if (setupMode) {
                    const next = [
                      item,
                      ...vouchers.filter((v) => v.code !== item.code),
                    ];
                    setVouchers(next);
                    saveLocalVouchers(next);
                    setNewVoucher({ ...newVoucher, code: "", note_id: "" });
                    setStatus(
                      t(
                        `Voucher ${item.code} disimpan (mode lokal) & langsung bisa dipakai di /billing dan /pricing.`,
                        `Voucher ${item.code} saved locally and active on /billing & /pricing.`,
                      ),
                    );
                    return;
                  }
                  void runOp(
                    { op: "voucher-save", data: item },
                    t("Voucher promo tersimpan.", "Promo voucher saved."),
                  );
                  setNewVoucher({ ...newVoucher, code: "", note_id: "" });
                }}
              >
                {t("Tambah Voucher", "Add Voucher")}
              </button>
            </div>
          </section>

          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Daftar Voucher Aktif & Riwayat", "Promo Voucher List")}</h2>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t("Kode", "Code")}</th>
                    <th>{t("Potongan", "Discount")}</th>
                    <th>{t("Min. Belanja", "Min. Spend")}</th>
                    <th>{t("Terpakai", "Used")}</th>
                    <th>Status</th>
                    <th>{t("Aksi", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {vouchers.map((v) => (
                    <tr key={v.code}>
                      <td>
                        <strong>{v.code}</strong>
                      </td>
                      <td>
                        {v.discount_type === "percent"
                          ? `${v.discount_value}%`
                          : formatRupiahCompact(v.discount_value, lang)}
                      </td>
                      <td>{formatRupiahCompact(v.min_amount, lang)}</td>
                      <td>
                        {v.used_count} / {v.max_uses ?? "∞"}
                      </td>
                      <td>
                        <span
                          className={
                            v.active
                              ? "admin-status-badge is-live"
                              : "admin-status-badge"
                          }
                        >
                          {v.active ? t("Aktif", "Active") : t("Nonaktif", "Paused")}
                        </span>
                      </td>
                      <td>
                        <div className="admin-row-actions">
                          <button
                            type="button"
                            className="admin-mini-btn"
                            disabled={busy}
                            onClick={() => {
                              const updated = { ...v, active: !v.active };
                              if (setupMode) {
                                const next = vouchers.map((row) =>
                                  row.code === v.code ? updated : row,
                                );
                                setVouchers(next);
                                saveLocalVouchers(next);
                                setStatus(
                                  t(
                                    `Status voucher ${v.code} diperbarui.`,
                                    `Voucher ${v.code} status updated.`,
                                  ),
                                );
                                return;
                              }
                              void runOp(
                                { op: "voucher-save", data: updated },
                                t("Status voucher diperbarui.", "Voucher updated."),
                              );
                            }}
                          >
                            {v.active ? t("Nonaktifkan", "Pause") : t("Aktifkan", "Enable")}
                          </button>
                          <button
                            type="button"
                            className="admin-mini-btn"
                            disabled={busy}
                            onClick={() => {
                              if (setupMode) {
                                const next = vouchers.filter((row) => row.code !== v.code);
                                setVouchers(next);
                                saveLocalVouchers(next);
                                setStatus(t(`Voucher ${v.code} dihapus.`, `Voucher ${v.code} deleted.`));
                                return;
                              }
                              void runOp(
                                { op: "voucher-delete", code: v.code },
                                t("Voucher dihapus.", "Voucher deleted."),
                              );
                            }}
                          >
                            {t("Hapus", "Delete")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === "intake" && (
        <>
          <OrderRecapLinksCard
            lang={lang}
            role={role}
            setupMode={setupMode}
            links={recapLinks}
          />
          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Respon Masuk dari Form Data CV (/order-form)", "Submitted CV Intake Forms (/order-form)")}</h2>
              <div className="admin-row-actions">
                {!setupMode && intakeList.some((entry) => !entry.sheetSynced) && (
                  <button
                    type="button"
                    className="admin-mini-btn is-primary"
                    disabled={busy}
                    onClick={() =>
                      void runOp(
                        { op: "intake-resync" },
                        t(
                          "Sinkronisasi ulang antrean Google Sheet selesai dijalankan.",
                          "Pending Google Sheet outbox retry completed.",
                        ),
                      )
                    }
                  >
                    {t("Sync Ulang Sheet Tertunda", "Retry Pending Sheet Sync")}
                  </button>
                )}
                <a href="/order-form" className="admin-mini-btn">
                  {t("Buka Form /order-form", "Open /order-form")}
                </a>
              </div>
            </div>
          {intakeList.length === 0 ? (
            <p className="admin-page-sub">
              {t(
                "Belum ada kiriman Form Data CV di browser ini. Coba isi /order-form atau sambungkan Google Spreadsheet melalui GOOGLE_SHEETS_WEBHOOK_URL.",
                "No CV intake submissions yet in this browser. Submit /order-form or connect Google Spreadsheet via GOOGLE_SHEETS_WEBHOOK_URL.",
              )}
            </p>
          ) : (
            intakeList.map((entry) => (
              <div key={entry.tracking_code} className="admin-list-card">
                <div className="admin-card-head" style={{ marginBottom: "0.5rem" }}>
                  <div>
                    <strong>
                      {entry.tracking_code} · {entry.data.fullName}
                    </strong>
                    <p className="admin-muted" style={{ margin: "0.15rem 0 0" }}>
                      {SERVICE_PRODUCT_LABELS[entry.data.serviceProduct].id} ·{" "}
                      {entry.data.targetRole} · {entry.data.phone} ·{" "}
                      {entry.sheetSynced
                        ? t("Tersinkron ke Google Sheet", "Synced to Google Sheet")
                        : setupMode
                          ? t("Tersimpan lokal", "Saved locally")
                          : t("Tersimpan di Database", "Saved in Database")}
                    </p>
                  </div>
                  <div className="admin-row-actions">
                    <button
                      type="button"
                      className="admin-mini-btn is-primary"
                      onClick={() => {
                        void navigator.clipboard
                          ?.writeText(entry.waSummary)
                          .catch(() => {});
                        setStatus(
                          t(
                            `Ringkasan WA untuk ${entry.tracking_code} disalin.`,
                            `WhatsApp summary for ${entry.tracking_code} copied.`,
                          ),
                        );
                      }}
                    >
                      {t("Salin Format WA", "Copy WA Format")}
                    </button>
                    {!setupMode && !entry.sheetSynced && (
                      <button
                        type="button"
                        className="admin-mini-btn"
                        disabled={busy}
                        onClick={() =>
                          void runOp(
                            { op: "intake-resync", tracking_code: entry.tracking_code },
                            t(
                              `Sync ulang Google Sheet untuk ${entry.tracking_code} dijalankan.`,
                              `Retried Google Sheet sync for ${entry.tracking_code}.`,
                            ),
                          )
                        }
                      >
                        {t("Sync Sheet", "Sync Sheet")}
                      </button>
                    )}
                    {!setupMode && (
                      <button
                        type="button"
                        className="admin-mini-btn is-danger"
                        disabled={busy}
                        onClick={() => {
                          if (
                            !window.confirm(
                              t(
                                `Hapus data form ${entry.tracking_code} (${entry.data.fullName}) secara permanen?`,
                                `Permanently delete intake ${entry.tracking_code} (${entry.data.fullName})?`,
                              ),
                            )
                          ) {
                            return;
                          }
                          void runOp(
                            { op: "intake-delete", tracking_code: entry.tracking_code },
                            t(
                              `Data form ${entry.tracking_code} dihapus dari database.`,
                              `Intake ${entry.tracking_code} deleted from database.`,
                            ),
                          );
                        }}
                      >
                        {t("Hapus", "Delete")}
                      </button>
                    )}
                  </div>
                </div>
                <details className="intake-wa-preview">
                  <summary>{t("Lihat isian lengkap A-N", "View full A-N submission")}</summary>
                  <pre>{entry.waSummary}</pre>
                </details>
              </div>
            ))
          )}
          </section>
        </>
      )}

      {tab === "tracking" && (
        <>
          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Tambah Kode Lacak Pesanan Jasa CV", "Add Public Order Tracking Entry")}</h2>
            </div>
            <div className="admin-form-grid">
              <div className="admin-field">
                <label>{t("Kode Order Publik", "Public Order Code")}</label>
                <input
                  value={newTracking.tracking_code}
                  placeholder="AK-2026-004"
                  maxLength={24}
                  onChange={(e) =>
                    setNewTracking({
                      ...newTracking,
                      tracking_code: e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9-]/g, ""),
                    })
                  }
                />
              </div>
              <div className="admin-field">
                <label>{t("Nama Klien (Otomatis Disamarkan)", "Client Name (Auto-Masked)")}</label>
                <input
                  value={newTracking.client_name}
                  placeholder={t("Contoh: Budi Santoso", "e.g. Budi Santoso")}
                  onChange={(e) =>
                    setNewTracking({ ...newTracking, client_name: e.target.value })
                  }
                />
              </div>
              <div className="admin-field">
                <label>{t("Paket Layanan", "Service Package")}</label>
                <input
                  value={newTracking.product_name_id}
                  onChange={(e) =>
                    setNewTracking({ ...newTracking, product_name_id: e.target.value })
                  }
                />
              </div>
              <div className="admin-field">
                <label>{t("Tahap Progres", "Progress Stage")}</label>
                <select
                  value={newTracking.stage}
                  onChange={(e) =>
                    setNewTracking({
                      ...newTracking,
                      stage: e.target.value as TrackingStage,
                    })
                  }
                >
                  {TRACKING_STAGES.map((st) => (
                    <option key={st.key} value={st.key}>
                      {st.step}. {t(st.label_id, st.label_en)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="admin-field">
                <label>{t("Estimasi Selesai", "Estimated Completion")}</label>
                <input
                  value={newTracking.estimated_done_at}
                  onChange={(e) =>
                    setNewTracking({
                      ...newTracking,
                      estimated_done_at: e.target.value,
                    })
                  }
                />
              </div>
              <div className="admin-field">
                <label>{t("Catatan Progres Publik", "Public Progress Note")}</label>
                <input
                  value={newTracking.note_id}
                  placeholder={t("Misal: Sedang penyusunan kata kunci ATS", "e.g. Drafting ATS keywords")}
                  onChange={(e) =>
                    setNewTracking({ ...newTracking, note_id: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="admin-actions-row">
              <button
                type="button"
                className="admin-mini-btn is-primary"
                disabled={busy || newTracking.tracking_code.trim().length < 4}
                onClick={() => {
                  const trackingCode = newTracking.tracking_code.trim().toUpperCase();
                  const productName =
                    newTracking.product_name_id.trim() || "Jasa CV ATS";
                  const note = newTracking.note_id.trim();
                  const est = newTracking.estimated_done_at.trim() || "1-2 hari kerja";
                  if (setupMode) {
                    const record: PublicOrderTracking = {
                      tracking_code: trackingCode,
                      client_alias: maskClientName(newTracking.client_name || "Klien"),
                      product_name_id: productName,
                      product_name_en: productName,
                      stage: newTracking.stage,
                      estimated_done_at: est,
                      note_id: note,
                      note_en: note,
                      updated_at: new Date().toISOString(),
                    };
                    const next = [
                      record,
                      ...trackingOrders.filter(
                        (row) => row.tracking_code !== record.tracking_code,
                      ),
                    ];
                    setTrackingOrders(next);
                    saveLocalTrackingOrders(next);
                    setNewTracking({
                      ...newTracking,
                      tracking_code: "",
                      client_name: "",
                      note_id: "",
                    });
                    setStatus(
                      t(
                        `Kode lacak ${record.tracking_code} aktif & bisa dicek di /track.`,
                        `Tracking code ${record.tracking_code} saved and live on /track.`,
                      ),
                    );
                    return;
                  }
                  void runOp(
                    {
                      op: "tracking-upsert",
                      tracking_code: trackingCode,
                      client_name: newTracking.client_name.trim(),
                      product_name_id: productName,
                      product_name_en: productName,
                      stage: newTracking.stage,
                      estimated_done_at: est,
                      note_id: note,
                      note_en: note,
                    },
                    t(
                      `Kode lacak ${trackingCode} tersimpan ke database & live di /track.`,
                      `Tracking code ${trackingCode} saved to database & live on /track.`,
                    ),
                  );
                  setNewTracking({
                    ...newTracking,
                    tracking_code: "",
                    client_name: "",
                    note_id: "",
                  });
                }}
              >
                {t("Simpan Kode Lacak", "Save Tracking Code")}
              </button>
            </div>
          </section>

          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Daftar Progres Pesanan di /track", "Active Public Tracking Entries")}</h2>
            </div>
            {trackingOrders.map((row, idx) => (
              <div key={row.tracking_code} className="admin-list-card">
                <div className="admin-form-grid">
                  <div className="admin-field">
                    <label>
                      {row.tracking_code} · {row.client_alias}
                    </label>
                    <input
                      value={row.product_name_id}
                      onChange={(e) => {
                        const next = [...trackingOrders];
                        next[idx] = {
                          ...row,
                          product_name_id: e.target.value,
                          product_name_en: e.target.value,
                        };
                        setTrackingOrders(next);
                      }}
                    />
                  </div>
                  <div className="admin-field">
                    <label>{t("Tahap", "Stage")}</label>
                    <select
                      value={row.stage}
                      onChange={(e) => {
                        const next = [...trackingOrders];
                        next[idx] = {
                          ...row,
                          stage: e.target.value as TrackingStage,
                        };
                        setTrackingOrders(next);
                      }}
                    >
                      {TRACKING_STAGES.map((st) => (
                        <option key={st.key} value={st.key}>
                          {st.step}. {t(st.label_id, st.label_en)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="admin-field">
                    <label>{t("Estimasi Selesai", "Est. Done")}</label>
                    <input
                      value={row.estimated_done_at}
                      onChange={(e) => {
                        const next = [...trackingOrders];
                        next[idx] = { ...row, estimated_done_at: e.target.value };
                        setTrackingOrders(next);
                      }}
                    />
                  </div>
                  <div className="admin-field">
                    <label>{t("Catatan & Simpan", "Note & Save")}</label>
                    <div className="admin-row-actions">
                      <input
                        value={row.note_id}
                        onChange={(e) => {
                          const next = [...trackingOrders];
                          next[idx] = {
                            ...row,
                            note_id: e.target.value,
                            note_en: e.target.value,
                          };
                          setTrackingOrders(next);
                        }}
                      />
                      <button
                        type="button"
                        className="admin-mini-btn is-primary"
                        disabled={busy}
                        onClick={() => {
                          if (setupMode) {
                            const updated = trackingOrders.map((item, i) =>
                              i === idx
                                ? { ...item, updated_at: new Date().toISOString() }
                                : item,
                            );
                            setTrackingOrders(updated);
                            saveLocalTrackingOrders(updated);
                            setStatus(
                              t(
                                `Progres ${row.tracking_code} diperbarui & langsung tampil di /track.`,
                                `Progress for ${row.tracking_code} updated and live on /track.`,
                              ),
                            );
                            return;
                          }
                          void runOp(
                            {
                              op: "tracking-upsert",
                              tracking_code: row.tracking_code,
                              client_alias: row.client_alias,
                              product_name_id: row.product_name_id,
                              product_name_en: row.product_name_en || row.product_name_id,
                              stage: row.stage,
                              estimated_done_at: row.estimated_done_at,
                              note_id: row.note_id,
                              note_en: row.note_en || row.note_id,
                            },
                            t(
                              `Progres ${row.tracking_code} tersimpan ke database & live di /track.`,
                              `Progress for ${row.tracking_code} saved to database & live on /track.`,
                            ),
                          );
                        }}
                      >
                        {busy ? t("Menyimpan...", "Saving...") : t("Simpan", "Save")}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </section>
        </>
      )}

      <AdminToast
        lang={lang}
        busy={busy}
        message={status}
        onDismiss={() => setStatus("")}
      />
    </div>
  );
}
