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

export function TrackPageClient({
  initialLang,
  initialSignedIn,
  setupMode,
  initialCode,
  whatsappNumber,
}: {
  initialLang: Locale;
  initialSignedIn: boolean;
  setupMode: boolean;
  initialCode: string;
  whatsappNumber: string;
}) {
  const [lang, setLang] = useState<Locale>(initialLang);
  const [signedIn, setSignedIn] = useState(initialSignedIn);
  const [code, setCode] = useState(initialCode);
  const [order, setOrder] = useState<PublicOrderTracking | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);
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

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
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
      <section className="subpage-hero is-emerald">
        <div className="landing-inner">
          <span className="subpage-eyebrow is-on-dark">
            {t("LACAK PROGRES JASA CV", "TRACK YOUR CV SERVICE ORDER")}
          </span>
          <h1>
            {t(
              "Pantau status pengerjaan CV tanpa perlu login",
              "Track your CV order progress without signing in",
            )}
          </h1>
          <p className="subpage-lead is-on-dark">
            {t(
              "Masukkan kode pesanan dari admin (contoh: AK-2026-001) untuk cek progres CV-mu secara real-time. Demi privasi, halaman ini hanya menampilkan inisial nama dan tahap pengerjaan.",
              "Enter the order code from our admin (e.g. AK-2026-001) to check your CV progress live. For your privacy, only masked initials and production stages are shown.",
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
              className="rb-glass-btn rb-glass-yellow track-submit-btn"
              disabled={busy}
            >
              <FileSearch size={17} strokeWidth={2} aria-hidden="true" />
              <span>
                {busy
                  ? t("Mencari…", "Searching…")
                  : t("Cek Status", "Check Status")}
              </span>
            </button>
          </form>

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
            <div className="track-empty-card">
              <h2>{t("Belum punya kode pesanan?", "Don't have an order code yet?")}</h2>
              <p className="muted">
                {t(
                  "Isi Form Data CV (A-N) secara online untuk langsung mendapatkan kode pesanan otomatis (contoh: AK-2026-XXXX), atau pesan lewat paket Jasa CV kami.",
                  "Fill in our online CV Intake Form (A-N) to get an automatic order code (e.g. AK-2026-XXXX), or browse our CV service packages.",
                )}
              </p>
              <div className="track-empty-actions">
                <Link href="/order-form" className="button">
                  {t("Isi Form Data CV (A-N)", "Fill CV Intake Form (A-N)")}
                </Link>
                <Link href="/services" className="button outline">
                  {t("Lihat Paket Jasa CV", "Browse CV Services")}
                </Link>
                <Link href="/pricing" className="button outline">
                  {t("Bandingkan Harga & Promo", "Compare Plans & Promos")}
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>
    </PublicPageShell>
  );
}
