"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  Check,
  CreditCard,
  FileText,
  Printer,
  Receipt,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import {
  calcDiscountPercent,
  incrementLocalVoucherUsage,
  loadLocalBilling,
  loadLocalPlans,
  loadLocalSession,
  loadLocalVouchers,
  saveLocalBilling,
  type LocalDemoBillingState,
} from "@/lib/local-demo-store";
import {
  tr,
  type Locale,
  type Order,
  type Plan,
  type Subscription,
  type WorkspaceData,
} from "@/lib/model";
import { formatRupiahCompact } from "@/lib/service-config";
import {
  evaluateVoucher,
  voucherErrorMessage,
  type VoucherEvaluation,
} from "@/lib/vouchers";
import { message, Notice, workspace } from "./common";
import { PublicPageShell } from "./public-page-shell";

const PRODUCT_LABELS: Record<Order["product"], [string, string]> = {
  weekly: ["Paket Pro Mingguan (7 hari)", "Pro Weekly Plan (7 days)"],
  monthly: ["Paket Pro Bulanan (30 hari)", "Pro Monthly Plan (30 days)"],
  cv: ["Jasa CV PDF", "CV PDF Service"],
  bundle: ["Jasa CV + Surat Lamaran", "CV + Cover Letter Service"],
};

export function BillingPageClient({
  initialLang,
  setupMode,
  initialPlanCode,
  initialVoucherCode = "",
  initialPlans,
  userEmail,
}: {
  initialLang: Locale;
  setupMode: boolean;
  initialPlanCode: "weekly" | "monthly";
  initialVoucherCode?: string;
  initialPlans: Plan[];
  userEmail: string;
}) {
  const [lang, setLang] = useState<Locale>(initialLang);
  const [plans, setPlans] = useState<Plan[]>(initialPlans);
  const [selectedPlan, setSelectedPlan] = useState<"weekly" | "monthly">(
    initialPlanCode,
  );
  const [paymentMethod, setPaymentMethod] = useState<"gateway" | "manual">(
    "gateway",
  );
  const [manualRef, setManualRef] = useState("");
  const [manualInstructions, setManualInstructions] = useState(
    "Transfer BCA / QRIS Arahin Karier (konfirmasi manual oleh admin).",
  );
  const [gatewayEnabled, setGatewayEnabled] = useState(true);
  const [email, setEmail] = useState(userEmail);
  const [freeUsed, setFreeUsed] = useState(0);
  const [freeLimit, setFreeLimit] = useState(2);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(!setupMode);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [voucherInput, setVoucherInput] = useState(initialVoucherCode);
  const [voucherBusy, setVoucherBusy] = useState(false);
  const [voucherError, setVoucherError] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<Extract<
    VoucherEvaluation,
    { valid: true }
  > | null>(null);

  const t = (id: string, en: string) => tr(lang, id, en);

  useEffect(() => {
    if (setupMode) {
      const raf = window.requestAnimationFrame(() => {
        setPlans(loadLocalPlans(initialPlans));
        const billing = loadLocalBilling();
        setFreeUsed(billing.freeUsed);
        setFreeLimit(billing.freeLimit);
        setSubscriptions(billing.subscriptions);
        setOrders(billing.orders);
        const sess = loadLocalSession();
        if (sess?.email) setEmail(sess.email);
      });
      return () => window.cancelAnimationFrame(raf);
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/workspace", { cache: "no-store" });
        if (!res.ok) throw new Error("LOAD_FAILED");
        const data = (await res.json()) as WorkspaceData;
        if (cancelled) return;
        setEmail(data.email || userEmail);
        setPlans(
          initialPlans.map((base) => {
            const live = data.plans.find((p) => p.code === base.code);
            return live ? { ...base, ...live, price: live.price ?? base.price } : base;
          }),
        );
        setSubscriptions(data.subscriptions ?? []);
        setOrders(data.orders ?? []);
        setFreeLimit(data.freeLimit ?? 2);
        setFreeUsed((data.exports ?? []).filter((e) => e.is_free).length);
        setGatewayEnabled(Boolean(data.gateway));
        if (!data.gateway) setPaymentMethod("manual");
        if (data.manualInstructions) setManualInstructions(data.manualInstructions);
      } catch {
        if (!cancelled) {
          setErrorMsg(
            t(
              "Gagal memuat data tagihan dari server.",
              "Could not load billing data from server.",
            ),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setupMode, initialPlans, userEmail]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeSubs = useMemo(() => {
    const nowIso = new Date().toISOString();
    return subscriptions.filter((s) => s.expires_at > nowIso);
  }, [subscriptions]);

  const remainingFree = Math.max(0, freeLimit - freeUsed);
  const paidExports = activeSubs.reduce((sum, s) => sum + (s.exports || 0), 0);
  const paidAi = activeSubs.reduce((sum, s) => sum + (s.ai || 0), 0);
  const latestExpiry = activeSubs
    .map((s) => s.expires_at)
    .sort()
    .at(-1);

  const chosenPlan =
    plans.find((p) => p.code === selectedPlan) ?? plans[0] ?? initialPlans[0];

  const basePrice = chosenPlan?.price ?? 0;
  const activeDiscount =
    appliedVoucher && appliedVoucher.originalAmount === basePrice
      ? appliedVoucher.discountAmount
      : 0;
  const netPrice = Math.max(0, basePrice - activeDiscount);

  async function applyVoucherCode(rawCode = voucherInput, targetAmount = basePrice) {
    const code = rawCode.trim().toUpperCase();
    setVoucherError("");
    if (!code) {
      setAppliedVoucher(null);
      return;
    }
    if (!targetAmount) return;

    if (setupMode) {
      const localVouchers = loadLocalVouchers();
      const result = evaluateVoucher({
        code,
        amount: targetAmount,
        scope: "plans",
        vouchers: localVouchers,
      });
      if (!result.valid) {
        setAppliedVoucher(null);
        setVoucherError(voucherErrorMessage(result, lang));
        return;
      }
      setAppliedVoucher(result);
      return;
    }

    setVoucherBusy(true);
    try {
      const res = await fetch("/api/vouchers/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, amount: targetAmount, scope: "plans" }),
      });
      const result = (await res.json()) as VoucherEvaluation;
      if (!res.ok || !result.valid) {
        setAppliedVoucher(null);
        setVoucherError(
          result && !result.valid
            ? voucherErrorMessage(result, lang)
            : t("Kode promo tidak valid.", "Invalid promo code."),
        );
        return;
      }
      setAppliedVoucher(result);
    } catch {
      setAppliedVoucher(null);
      setVoucherError(
        t("Gagal memeriksa kode promo.", "Could not validate promo code."),
      );
    } finally {
      setVoucherBusy(false);
    }
  }

  useEffect(() => {
    if (!initialVoucherCode || !basePrice) return;
    const raf = window.requestAnimationFrame(() => {
      void applyVoucherCode(initialVoucherCode, basePrice);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [initialVoucherCode, basePrice]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submitUpgrade(event: FormEvent) {
    event.preventDefault();
    setNotice("");
    setErrorMsg("");

    if (!chosenPlan || !chosenPlan.price) {
      setErrorMsg(
        t("Harga paket belum dikonfigurasi.", "Plan price is not configured yet."),
      );
      return;
    }

    if (paymentMethod === "manual" && !manualRef.trim()) {
      setErrorMsg(
        t(
          "Masukkan referensi atau nama pengirim transfer manual.",
          "Enter your bank transfer reference or sender name.",
        ),
      );
      return;
    }

    setBusy(true);
    try {
      if (setupMode) {
        const now = new Date();
        const days = chosenPlan.code === "weekly" ? 7 : 30;
        const expires = new Date(now.getTime() + days * 86_400_000);
        const orderId = `local-${Date.now()}`;
        const isInstant = paymentMethod === "gateway";
        const voucherTag = appliedVoucher
          ? ` · Voucher ${appliedVoucher.voucher.code} (-${formatRupiahCompact(activeDiscount, lang)})`
          : "";
        const newOrder: Order = {
          id: orderId,
          product: chosenPlan.code,
          payment: paymentMethod,
          status: isInstant ? "done" : "received",
          paid_at: isInstant ? now.toISOString() : null,
          amount: netPrice,
          brief: `${t(
            `Aktivasi ${chosenPlan.code === "weekly" ? "Pro Mingguan" : "Pro Bulanan"} (mode lokal)`,
            `Activated ${chosenPlan.code} plan (local mode)`,
          )}${voucherTag}`,
          language: lang,
          payment_reference:
            paymentMethod === "manual"
              ? manualRef.trim()
              : `MIDTRANS-SIM-${String(Date.now()).slice(-6)}`,
          delivery: [],
          checkout_url: null,
          checkout_expires_at: null,
          created_at: now.toISOString(),
        };

        const nextOrders = [newOrder, ...orders];
        const nextSubs = isInstant
          ? [
              {
                order_id: orderId,
                starts_at: now.toISOString(),
                expires_at: expires.toISOString(),
                exports: chosenPlan.exports,
                ai: chosenPlan.ai,
              },
              ...subscriptions,
            ]
          : subscriptions;

        const nextState: LocalDemoBillingState = {
          freeUsed,
          freeLimit,
          subscriptions: nextSubs,
          orders: nextOrders,
        };
        saveLocalBilling(nextState);
        if (appliedVoucher) {
          incrementLocalVoucherUsage(appliedVoucher.voucher.code);
        }
        setOrders(nextOrders);
        setSubscriptions(nextSubs);
        setManualRef("");
        setAppliedVoucher(null);
        setVoucherInput("");
        setNotice(
          isInstant
            ? t(
                `Simulasi Midtrans berhasil! Kuota +${chosenPlan.exports} ekspor PDF & +${chosenPlan.ai} kredit AI langsung aktif.`,
                `Midtrans simulation succeeded! +${chosenPlan.exports} PDF exports & +${chosenPlan.ai} AI credits are now active.`,
              )
            : t(
                "Konfirmasi transfer manual dicatat (menunggu verifikasi admin).",
                "Manual transfer recorded (waiting for admin verification).",
              ),
        );
        return;
      }

      const res = await workspace<{
        order?: Order;
        url?: string | null;
        checkoutUrl?: string | null;
      }>({
        op: "order",
        product: chosenPlan.code,
        payment: paymentMethod,
        language: lang,
        reference: paymentMethod === "manual" ? manualRef.trim() : "",
        voucherCode: appliedVoucher?.voucher.code,
        brief: appliedVoucher
          ? `Upgrade plan ${chosenPlan.code} · Voucher ${appliedVoucher.voucher.code}`
          : `Upgrade plan ${chosenPlan.code}`,
      });

      const redirectUrl = res.url || res.checkoutUrl;
      if (redirectUrl) {
        window.location.assign(redirectUrl);
        return;
      }

      if (res.order) {
        setOrders((prev) => [res.order!, ...prev]);
      }
      setManualRef("");
      setAppliedVoucher(null);
      setVoucherInput("");
      setNotice(
        t(
          "Pesanan upgrade berhasil dibuat. Cek statusnya pada riwayat tagihan di bawah.",
          "Upgrade order created. Check its status in your billing history below.",
        ),
      );
    } catch (error) {
      setErrorMsg(message(error, lang));
    } finally {
      setBusy(false);
    }
  }

  function statusBadge(item: Order): { label: string; tone: string } {
    if (item.paid_at) {
      return { label: t("Lunas", "Paid"), tone: "is-paid" };
    }
    if (item.payment === "manual") {
      return {
        label: t("Menunggu Verifikasi", "Pending Verification"),
        tone: "is-pending",
      };
    }
    if (
      item.checkout_expires_at &&
      item.checkout_expires_at <= new Date().toISOString()
    ) {
      return { label: t("Kedaluwarsa", "Expired"), tone: "is-expired" };
    }
    return { label: t("Belum Dibayar", "Unpaid"), tone: "is-pending" };
  }

  return (
    <PublicPageShell
      initialLang={lang}
      signedIn
      activeNav="billing"
      onLangChange={setLang}
    >
      <section className="subpage-section">
        <div className="landing-inner">
          <div className="billing-header-row">
            <div>
              <span className="subpage-eyebrow">
                {t("LANGGANAN & TAGIHAN", "SUBSCRIPTION & BILLING")}
              </span>
              <h1>{t("Kelola paket & riwayat tagihan", "Manage plan & billing history")}</h1>
              <p className="muted">
                {t("Akun aktif:", "Active account:")}{" "}
                <strong>{email || "demo.user@arahinkarier.local"}</strong>
              </p>
            </div>
            <div className="billing-header-actions">
              <Link href="/pricing" className="button outline">
                {t("Bandingkan Harga", "Compare Pricing")}
              </Link>
              <Link href="/?view=docs" className="button">
                <FileText size={15} strokeWidth={2} aria-hidden="true" />
                <span>{t("Buka Workspace", "Open Workspace")}</span>
              </Link>
            </div>
          </div>

          {setupMode && (
            <div className="auth-local-banner billing-local-banner" role="status">
              {t(
                "Mode lokal aktif (useState + localStorage): upgrade paket di halaman ini langsung memperbarui kuota dan membuat invoice secara real-time.",
                "Local mode active (useState + localStorage): plan upgrades immediately update quotas and create live invoices.",
              )}
            </div>
          )}

          {errorMsg && <Notice>{errorMsg}</Notice>}
          {notice && (
            <div className="notice auth-success-notice" role="status">
              {notice}
            </div>
          )}

          {/* Quota Summary */}
          <div className="billing-kpi-grid">
            <article className="billing-kpi-card">
              <span className="muted">{t("Status Paket", "Current Plan")}</span>
              <strong>
                {activeSubs.length > 0
                  ? t("Pro Aktif", "Active Pro")
                  : t("Gratis (Starter)", "Free (Starter)")}
              </strong>
              <span className="muted billing-kpi-sub">
                {latestExpiry
                  ? t(
                      `Aktif hingga ${new Date(latestExpiry).toLocaleDateString("id-ID")}`,
                      `Active until ${new Date(latestExpiry).toLocaleDateString("en-US")}`,
                    )
                  : t("Tanpa batas waktu", "No expiration")}
              </span>
            </article>

            <article className="billing-kpi-card">
              <span className="muted">{t("Sisa Ekspor PDF Gratis", "Free PDF Exports Left")}</span>
              <strong>
                {remainingFree} / {freeLimit}
              </strong>
              <span className="muted billing-kpi-sub">
                {t("Bebas watermark A4", "Watermark-free A4")}
              </span>
            </article>

            <article className="billing-kpi-card">
              <span className="muted">{t("Kuota Ekspor Pro", "Pro Export Credits")}</span>
              <strong>{paidExports}</strong>
              <span className="muted billing-kpi-sub">
                {t("Akumulasi paket aktif", "From active plans")}
              </span>
            </article>

            <article className="billing-kpi-card">
              <span className="muted">{t("Kredit AI Tailor", "AI Tailor Credits")}</span>
              <strong>{paidAi}</strong>
              <span className="muted billing-kpi-sub">
                {t("Saran penyesuaian lowongan", "Role tailoring suggestions")}
              </span>
            </article>
          </div>

          {/* Upgrade / Checkout Panel */}
          <div className="billing-main-grid">
            <section className="billing-panel">
              <h2>{t("Upgrade atau Perpanjang Paket Editor", "Upgrade or Renew Editor Plan")}</h2>
              <p className="muted">
                {t(
                  "Pilih durasi yang sesuai target melamarmu. Kuota langsung ditambahkan setelah pembayaran berhasil.",
                  "Pick the duration matching your job search. Credits activate immediately after payment.",
                )}
              </p>

              <div className="billing-plan-picker">
                {plans.map((p) => {
                  const active = selectedPlan === p.code;
                  const savePct = calcDiscountPercent(p.price, p.compare_at_price);
                  return (
                    <button
                      key={p.code}
                      type="button"
                      className={
                        active
                          ? "billing-plan-option is-selected"
                          : "billing-plan-option"
                      }
                      aria-pressed={active}
                      onClick={() => {
                        setSelectedPlan(p.code);
                        if (appliedVoucher && p.price) {
                          void applyVoucherCode(appliedVoucher.voucher.code, p.price);
                        }
                      }}
                    >
                      <div className="billing-plan-option-head">
                        <strong>
                          {p.code === "weekly"
                            ? t("Pro Mingguan", "Pro Weekly")
                            : t("Pro Bulanan", "Pro Monthly")}
                        </strong>
                        {(p.badge_id || savePct) && (
                          <span className="pricing-badge is-primary">
                            <Sparkles size={11} strokeWidth={2.2} aria-hidden="true" />
                            {t(
                              p.badge_id || `Hemat ${savePct}%`,
                              p.badge_en || `Save ${savePct}%`,
                            )}
                          </span>
                        )}
                      </div>
                      <div className="billing-plan-price-row">
                        {p.compare_at_price && p.price && p.compare_at_price > p.price && (
                          <span className="price-compare">
                            {formatRupiahCompact(p.compare_at_price, lang)}
                          </span>
                        )}
                        <strong className="billing-plan-price">
                          {p.price ? formatRupiahCompact(p.price, lang) : "-"}
                        </strong>
                      </div>
                      <span className="muted billing-plan-meta">
                        {p.exports} {t("ekspor PDF", "PDF exports")} · {p.ai} AI ·{" "}
                        {p.code === "weekly" ? t("7 hari", "7 days") : t("30 hari", "30 days")}
                      </span>
                    </button>
                  );
                })}
              </div>

              <form onSubmit={submitUpgrade} className="billing-checkout-form">
                <fieldset className="billing-method-group">
                  <legend>{t("Metode Pembayaran", "Payment Method")}</legend>
                  <div className="billing-method-row">
                    {(gatewayEnabled || setupMode) && (
                      <label
                        className={
                          paymentMethod === "gateway"
                            ? "billing-method-card is-selected"
                            : "billing-method-card"
                        }
                      >
                        <input
                          type="radio"
                          name="paymentMethod"
                          value="gateway"
                          checked={paymentMethod === "gateway"}
                          onChange={() => setPaymentMethod("gateway")}
                        />
                        <CreditCard size={16} strokeWidth={2} aria-hidden="true" />
                        <span>
                          {setupMode
                            ? t("Midtrans (Simulasi Instan)", "Midtrans (Instant Simulation)")
                            : t("Midtrans (QRIS / VA / E-Wallet)", "Midtrans (QRIS / VA / E-Wallet)")}
                        </span>
                      </label>
                    )}
                    <label
                      className={
                        paymentMethod === "manual"
                          ? "billing-method-card is-selected"
                          : "billing-method-card"
                      }
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="manual"
                        checked={paymentMethod === "manual"}
                        onChange={() => setPaymentMethod("manual")}
                      />
                      <Receipt size={16} strokeWidth={2} aria-hidden="true" />
                      <span>{t("Transfer Manual", "Manual Bank Transfer")}</span>
                    </label>
                  </div>
                </fieldset>

                {paymentMethod === "manual" && (
                  <div className="billing-manual-box">
                    <p className="muted">{manualInstructions}</p>
                    <label className="auth-field">
                      <span>
                        {t("Nama Pengirim / Nomor Referensi Transfer", "Sender Name / Transfer Reference")}
                      </span>
                      <input
                        type="text"
                        required
                        value={manualRef}
                        onChange={(e) => setManualRef(e.target.value)}
                        placeholder={t("Contoh: BCA a.n. Budi - 18:10", "e.g. BCA John - 18:10")}
                      />
                    </label>
                  </div>
                )}

                {/* Promo Voucher Code Input */}
                <div className="billing-voucher-box">
                  <label htmlFor="billing-voucher-input" className="billing-voucher-label">
                    <Tag size={14} strokeWidth={2} aria-hidden="true" />
                    <span>{t("Punya kode promo / voucher?", "Have a promo / voucher code?")}</span>
                  </label>
                  <div className="billing-voucher-row">
                    <input
                      id="billing-voucher-input"
                      type="text"
                      value={voucherInput}
                      onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
                      placeholder={t("Contoh: LAUNCH20 atau FRESHGRAD", "e.g. LAUNCH20 or FRESHGRAD")}
                      maxLength={32}
                      autoComplete="off"
                    />
                    {appliedVoucher ? (
                      <button
                        type="button"
                        className="outline"
                        onClick={() => {
                          setAppliedVoucher(null);
                          setVoucherInput("");
                          setVoucherError("");
                        }}
                      >
                        {t("Hapus", "Remove")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="outline"
                        disabled={voucherBusy || !voucherInput.trim()}
                        onClick={() => void applyVoucherCode()}
                      >
                        {voucherBusy ? t("Cek…", "Checking…") : t("Pakai", "Apply")}
                      </button>
                    )}
                  </div>
                  {voucherError && (
                    <p className="field-error" role="alert">
                      {voucherError}
                    </p>
                  )}
                  {appliedVoucher && (
                    <p className="billing-voucher-applied">
                      <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                      <span>
                        <strong>{appliedVoucher.voucher.code}</strong> ·{" "}
                        {t(appliedVoucher.label_id, appliedVoucher.label_en)} (
                        -{formatRupiahCompact(activeDiscount, lang)})
                      </span>
                    </p>
                  )}
                </div>

                <div className="billing-summary-bar">
                  <div>
                    <span className="muted">{t("Total bayar", "Total due")}</span>
                    <div className="billing-total-stack">
                      {activeDiscount > 0 && basePrice > 0 && (
                        <span className="price-compare">
                          {formatRupiahCompact(basePrice, lang)}
                        </span>
                      )}
                      <strong>
                        {basePrice > 0 ? formatRupiahCompact(netPrice, lang) : "-"}
                      </strong>
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="btn-tactile"
                    disabled={busy || loading}
                  >
                    <Check size={16} strokeWidth={2.3} aria-hidden="true" />
                    <span>
                      {busy
                        ? t("Memproses...", "Processing...")
                        : paymentMethod === "gateway"
                          ? t("Bayar & Aktifkan Paket", "Pay & Activate Plan")
                          : t("Kirim Konfirmasi Transfer", "Submit Transfer Confirmation")}
                    </span>
                  </button>
                </div>
              </form>
            </section>

            {/* Transaction & Invoice History */}
            <section className="billing-panel">
              <div className="billing-panel-head">
                <h2>{t("Riwayat Transaksi & Invoice", "Transactions & Invoices")}</h2>
                <span className="muted">
                  {orders.length} {t("catatan", "records")}
                </span>
              </div>

              {loading ? (
                <p className="muted">{t("Memuat riwayat...", "Loading history...")}</p>
              ) : orders.length === 0 ? (
                <p className="muted">
                  {t(
                    "Belum ada transaksi. Pilih paket di sebelah kiri untuk mulai.",
                    "No transactions yet. Select a plan on the left to start.",
                  )}
                </p>
              ) : (
                <div className="billing-order-list">
                  {orders.map((item) => {
                    const badge = statusBadge(item);
                    const canResume = Boolean(
                      !item.paid_at &&
                        item.checkout_url &&
                        (!item.checkout_expires_at ||
                          item.checkout_expires_at > new Date().toISOString()),
                    );
                    return (
                      <article className="billing-order-row" key={item.id}>
                        <div className="billing-order-info">
                          <div className="billing-order-title-row">
                            <strong>
                              {t(
                                PRODUCT_LABELS[item.product][0],
                                PRODUCT_LABELS[item.product][1],
                              )}
                            </strong>
                            <span className={`billing-status-pill ${badge.tone}`}>
                              {badge.label}
                            </span>
                          </div>
                          <p className="muted billing-order-meta">
                            {formatRupiahCompact(item.amount, lang)} ·{" "}
                            {item.payment === "gateway" ? "Midtrans" : t("Transfer Manual", "Manual")}
                            {item.payment_reference ? ` · ${item.payment_reference}` : ""}
                            {item.created_at
                              ? ` · ${new Date(item.created_at).toLocaleDateString("id-ID")}`
                              : ""}
                          </p>
                        </div>
                        <div className="billing-order-actions">
                          {canResume && item.checkout_url && (
                            <a
                              href={item.checkout_url}
                              className="button"
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {t("Lanjut Bayar", "Pay Now")}
                              <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
                            </a>
                          )}
                          <button
                            type="button"
                            className="outline billing-inv-btn"
                            onClick={() => setInvoiceOrder(item)}
                          >
                            <Receipt size={14} strokeWidth={2} aria-hidden="true" />
                            <span>{t("Invoice", "Invoice")}</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </section>

      {invoiceOrder && (
        <div
          className="sample-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInvoiceOrder(null);
          }}
        >
          <div
            className="billing-invoice-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="billing-invoice-title"
          >
            <div className="sample-modal-head">
              <div>
                <h2 id="billing-invoice-title">
                  {t("Ringkasan Invoice", "Invoice Summary")}
                </h2>
                <p className="muted">{invoiceOrder.id}</p>
              </div>
              <button
                type="button"
                className="outline sample-close-btn"
                onClick={() => setInvoiceOrder(null)}
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
                {t("Tutup", "Close")}
              </button>
            </div>
            <dl className="billing-invoice-dl">
              <div>
                <dt>{t("Produk", "Product")}</dt>
                <dd>
                  {t(
                    PRODUCT_LABELS[invoiceOrder.product][0],
                    PRODUCT_LABELS[invoiceOrder.product][1],
                  )}
                </dd>
              </div>
              <div>
                <dt>{t("Nominal", "Amount")}</dt>
                <dd>
                  <strong>{formatRupiahCompact(invoiceOrder.amount, lang)}</strong>
                </dd>
              </div>
              <div>
                <dt>{t("Metode", "Method")}</dt>
                <dd>
                  {invoiceOrder.payment === "gateway"
                    ? "Midtrans"
                    : t("Transfer Manual", "Manual Transfer")}
                </dd>
              </div>
              <div>
                <dt>{t("Referensi", "Reference")}</dt>
                <dd>{invoiceOrder.payment_reference || "-"}</dd>
              </div>
              <div>
                <dt>{t("Status", "Status")}</dt>
                <dd>{statusBadge(invoiceOrder).label}</dd>
              </div>
            </dl>
            <div className="billing-invoice-foot">
              <button
                type="button"
                className="btn-tactile"
                onClick={() => window.print()}
              >
                <Printer size={15} strokeWidth={2} aria-hidden="true" />
                <span>{t("Cetak / Simpan PDF", "Print / Save PDF")}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </PublicPageShell>
  );
}
