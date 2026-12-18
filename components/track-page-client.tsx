"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileSearch,
  PackageCheck,
  Search,
  ShieldCheck,
} from "lucide-react";
import { loadLocalSession, loadLocalTrackingOrders } from "@/lib/local-demo-store";
import { tr, type Locale } from "@/lib/model";
import {
  TRACKING_STAGES,
  type PublicOrderTracking,
} from "@/lib/vouchers";
import { WhatsAppIcon } from "./common";
import { PublicPageShell } from "./public-page-shell";
import { TurnstileWidget } from "./turnstile-widget";

export function TrackPageClient({
  initialLang,
  initialSignedIn,
  setupMode,
  initialCode,
  whatsappNumber,
  turnstileSiteKey = "",
}: {
  initialLang: Locale;
  initialSignedIn: boolean;
  setupMode: boolean;
  initialCode: string;
  whatsappNumber: string;
  turnstileSiteKey?: string;
}) {
  const [lang, setLang] = useState<Locale>(initialLang);
  const [signedIn, setSignedIn] = useState(initialSignedIn);
  const [code, setCode] = useState(initialCode);
  const [order, setOrder] = useState<PublicOrderTracking | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [widgetKey, setWidgetKey] = useState(0);
  const [demoCodes, setDemoCodes] = useState<string[]>([
    "AK-2026-001",
    "AK-2026-002",
    "AK-2026-003",
  ]);

  const t = (id: string, en: string) => tr(lang, id, en);

  const lookupCode = useCallback(
    async (rawCode: string) => {
      const normalized = rawCode.trim().toUpperCase();
      setErrorMsg("");
      if (!/^[A-Z0-9-]{4,24}$/.test(normalized)) {
        setOrder(null);
        setErrorMsg(
          t(
            "Masukkan kode pesanan yang valid (contoh: AK-2026-001).",
            "Enter a valid order code (e.g. AK-2026-001).",
          ),
        );
        return;
      }

      if (setupMode) {
        const localOrders = loadLocalTrackingOrders();
        const found = localOrders.find(
          (item) => item.tracking_code.toUpperCase() === normalized,
        );
        if (found) {
          setOrder(found);
          return;
        }
        setOrder(null);
        setErrorMsg(
          t(
            `Kode pesanan "${normalized}" belum ditemukan. Pastikan kode sesuai pesan WhatsApp admin.`,
            `Order code "${normalized}" was not found. Double-check the code from our WhatsApp message.`,
          ),
        );
        return;
      }

      setBusy(true);
      try {
        const res = await fetch(
          `/api/track?code=${encodeURIComponent(normalized)}`,
          { cache: "no-store" },
        );
        const payload = (await res.json()) as {
          found?: boolean;
          order?: PublicOrderTracking;
          error?: string;
        };
        if (res.status === 429) {
          setOrder(null);
          setErrorMsg(
            t(
              "Terlalu banyak pencarian dalam 1 menit. Tunggu sebentar lalu coba lagi.",
              "Too many lookup requests. Please wait a minute and try again.",
            ),
          );
          return;
        }
        if (!res.ok || !payload.found || !payload.order) {
          setOrder(null);
          setErrorMsg(
            t(
              `Kode pesanan "${normalized}" tidak ditemukan.`,
              `Order code "${normalized}" was not found.`,
            ),
          );
          return;
        }
        setOrder(payload.order);
      } catch {
        setOrder(null);
        setErrorMsg(
          t(
            "Gagal terhubung ke server pelacakan. Coba lagi sebentar.",
            "Could not reach tracking service. Please try again.",
          ),
        );
      } finally {
        setBusy(false);
      }
    },
    [setupMode, lang], // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      if (setupMode) {
        const local = loadLocalTrackingOrders();
        setDemoCodes(local.slice(0, 4).map((o) => o.tracking_code));
        if (loadLocalSession()) setSignedIn(true);
      }
      if (initialCode) {
        void lookupCode(initialCode);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [setupMode, initialCode, lookupCode]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!setupMode && turnstileSiteKey) {
      if (!turnstileToken) {
        setErrorMsg(
          t(
            "Tunggu verifikasi keamanan selesai sebelum mengecek pesanan.",
            "Wait for the security verification check before searching.",
          ),
        );
        return;
      }
      setBusy(true);
      try {
        const res = await fetch("/api/turnstile/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: turnstileToken }),
        });
        setTurnstileToken("");
        setWidgetKey((k) => k + 1);
        if (!res.ok) {
          setBusy(false);
          setErrorMsg(
            t(
              "Verifikasi keamanan kedaluwarsa. Ulangi verifikasi lalu cek lagi.",
              "Security check expired. Please verify again and retry.",
            ),
          );
          return;
        }
      } catch {
        setBusy(false);
        setErrorMsg(
          t(
            "Koneksi terganggu saat verifikasi keamanan. Coba lagi.",
            "Connection dropped during security check. Try again.",
          ),
        );
        return;
      }
    }
    void lookupCode(code);
  }

  const activeStageIndex = order
    ? TRACKING_STAGES.findIndex((s) => s.key === order.stage)
    : -1;

  const waHref = order
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
        t(
          `Halo Arahin Karier, saya ingin menanyakan progres pesanan dengan kode ${order.tracking_code}.`,
          `Hi Arahin Karier, I would like to check on my order ${order.tracking_code}.`,
        ),
      )}`
    : `https://wa.me/${whatsappNumber}`;

  return (
    <PublicPageShell
      initialLang={lang}
      signedIn={signedIn}
      activeNav="track"
      onLangChange={setLang}
    >
      <section className="subpage-hero track-hero-light">
        <div className="landing-inner">
          <h1>{t("Lacak Pesanan", "Track Order")}</h1>
          <p className="subpage-lead">
            {t(
              "Masukkan kode order (contoh: AK-2026-001). Hanya inisial nama yang tampil.",
              "Enter your order code (e.g. AK-2026-001). Only initials appear here.",
            )}
          </p>

          <form onSubmit={handleSubmit} className="track-search-form">
            <label htmlFor="track-code-input" className="sr-only">
              {t("Kode pesanan", "Order code")}
            </label>
            <div className="track-input-wrap">
              <Search size={18} strokeWidth={2} aria-hidden="true" />
              <input
                id="track-code-input"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder={t("Contoh: AK-2026-001", "Example: AK-2026-001")}
                maxLength={24}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <button
              type="submit"
              className="btn-tactile track-submit-btn"
              disabled={busy || (!setupMode && Boolean(turnstileSiteKey) && !turnstileToken)}
            >
              <FileSearch size={17} strokeWidth={2} aria-hidden="true" />
              <span>
                {busy
                  ? t("Mencari...", "Checking...")
                  : t("Cek Status", "Check Status")}
              </span>
            </button>
          </form>

          {!setupMode && turnstileSiteKey && (
            <div className="track-turnstile-row">
              <TurnstileWidget
                siteKey={turnstileSiteKey}
                onToken={setTurnstileToken}
                resetKey={widgetKey}
                size="normal"
              />
            </div>
          )}

          {setupMode && demoCodes.length > 0 && (
            <div className="track-demo-chips">
              <span className="track-demo-label">
                {t("Contoh kode demo:", "Try demo codes:")}
              </span>
              {demoCodes.map((sampleCode) => (
                <button
                  key={sampleCode}
                  type="button"
                  className="track-demo-chip"
                  onClick={() => {
                    setCode(sampleCode);
                    void lookupCode(sampleCode);
                  }}
                >
                  {sampleCode}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="subpage-section">
        <div className="landing-inner">
          {errorMsg && (
            <div className="track-alert" role="alert">
              <p>{errorMsg}</p>
            </div>
          )}

          {order ? (
            <article className="track-result-card">
              <div className="track-result-head">
                <div>
                  <span className="track-code-badge">{order.tracking_code}</span>
                  <h2>{t(order.product_name_id, order.product_name_en)}</h2>
                  <p className="muted">
                    {t("Pemesan:", "Client:")}{" "}
                    <strong>{order.client_alias}</strong> ·{" "}
                    {t("Estimasi selesai:", "Estimated completion:")}{" "}
                    <strong>
                      {order.estimated_done_at || t("1-2 hari kerja", "1-2 business days")}
                    </strong>
                  </p>
                </div>
                <span
                  className={
                    order.stage === "ready"
                      ? "track-stage-pill is-ready"
                      : "track-stage-pill"
                  }
                >
                  {order.stage === "ready" ? (
                    <PackageCheck size={15} strokeWidth={2.2} aria-hidden="true" />
                  ) : (
                    <Clock size={15} strokeWidth={2.2} aria-hidden="true" />
                  )}
                  {TRACKING_STAGES[activeStageIndex]
                    ? t(
                        TRACKING_STAGES[activeStageIndex].label_id,
                        TRACKING_STAGES[activeStageIndex].label_en,
                      )
                    : order.stage}
                </span>
              </div>

              <ol
                className="track-timeline"
                aria-label={t("Tahapan pengerjaan pesanan", "Order progress stages")}
              >
                {TRACKING_STAGES.map((stage, idx) => {
                  const done = idx < activeStageIndex || order.stage === "ready";
                  const current = idx === activeStageIndex && order.stage !== "ready";
                  return (
                    <li
                      key={stage.key}
                      className={`track-step${done ? " is-done" : ""}${current ? " is-current" : ""}`}
                    >
                      <div className="track-step-dot" aria-hidden="true">
                        {done ? (
                          <CheckCircle2 size={18} strokeWidth={2.2} />
                        ) : (
                          <span>{stage.step}</span>
                        )}
                      </div>
                      <div className="track-step-body">
                        <strong>{t(stage.label_id, stage.label_en)}</strong>
                        <p className="muted">{t(stage.desc_id, stage.desc_en)}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>

              {(order.note_id || order.note_en) && (
                <div className="track-note-box">
                  <strong>{t("Catatan terbaru tim:", "Latest team note:")}</strong>
                  <p>{t(order.note_id || order.note_en, order.note_en || order.note_id)}</p>
                </div>
              )}

              <div className="track-result-footer">
                <div className="track-privacy-note">
                  <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />
                  <span>
                    {t(
                      "Email, nomor telepon, dan file CV tidak ditampilkan di halaman publik demi keamanan datamu.",
                      "Email, phone number, and CV files are never exposed on this public page.",
                    )}
                  </span>
                </div>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="button outline"
                >
                  <WhatsAppIcon size={16} brand />
                  <span>{t("Tanya Admin di WhatsApp", "Message Admin on WhatsApp")}</span>
                  <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
                </a>
              </div>
            </article>
          ) : (
            <div className="track-empty-flat">
              <h2>{t("Belum punya kode pesanan?", "Do not have an order code yet?")}</h2>
              <p className="muted">
                {t(
                  "Isi Form Data CV secara online untuk langsung menerima kode pesanan, atau lihat pilihan paket Jasa CV kami.",
                  "Submit our online CV intake form to receive an order code right away, or browse our CV service packages.",
                )}
              </p>
              <div className="track-empty-actions">
                <Link href="/order-form" className="button">
                  {t("Isi Form Data CV", "Fill CV Intake Form")}
                </Link>
                <Link href="/services" className="quiet">
                  {t("Lihat Paket Jasa CV", "Browse CV Services")}
                  <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>
    </PublicPageShell>
  );
}
