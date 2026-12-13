"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileSpreadsheet,
  FileText,
  Link2,
  Plus,
  RotateCcw,
  Sparkles,
  Tag,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  ATTACHMENT_OPTIONS,
  DEFAULT_CV_INTAKE,
  EMPTY_EDUCATION,
  EMPTY_EXPERIENCE,
  EMPTY_ORGANIZATION,
  EMPTY_PROJECT,
  SERVICE_PRODUCT_LABELS,
  type CvIntakeData,
} from "@/lib/cv-intake";
import {
  clearLocalIntakeDraft,
  loadLocalIntakeDraft,
  loadLocalSession,
  loadLocalTrackingOrders,
  saveLocalIntakeDraft,
  saveLocalIntakeSubmission,
  saveLocalTrackingOrders,
} from "@/lib/local-demo-store";
import { tr, type Locale } from "@/lib/model";
import {
  formatRupiahCompact,
  type CareerServiceId,
} from "@/lib/service-config";
import type { PublicOrderTracking, VoucherEvaluation } from "@/lib/vouchers";
import { WhatsAppIcon } from "./common";
import { PublicPageShell } from "./public-page-shell";

const FULL_STEPS = [
  { num: 1, id: "A & B: Target & Identitas", en: "A & B: Target & Identity" },
  { num: 2, id: "C & D: Profil & Pendidikan", en: "C & D: Summary & Education" },
  { num: 3, id: "E & F: Pengalaman & Proyek", en: "E & F: Experience & Projects" },
  { num: 4, id: "G-J: Organisasi, Prestasi & Publikasi", en: "G-J: Orgs, Awards & Publications" },
  { num: 5, id: "K-N: Skills, Sertifikasi & Lampiran", en: "K-N: Skills, Certs & Attachments" },
] as const;

type SubmitResult = {
  trackingCode: string;
  trackingRecord: PublicOrderTracking;
  sheetSynced: boolean;
  dbSaved?: boolean;
  voucherCode?: string;
  estimatedTotalIdr?: number;
  waSummary: string;
};

type AppliedVoucher = {
  code: string;
  discountAmount: number;
  finalAmount: number;
  noteId: string;
  noteEn: string;
};

export function OrderFormClient({
  initialLang,
  initialSignedIn,
  setupMode,
  initialProduct,
  initialMode,
  initialVoucher = "",
  servicePrices,
  serviceEstimate,
  whatsappNumber,
  googleFormUrl,
}: {
  initialLang: Locale;
  initialSignedIn: boolean;
  setupMode: boolean;
  initialProduct: CvIntakeData["serviceProduct"];
  initialMode: "quick" | "full";
  initialVoucher?: string;
  servicePrices: Record<CareerServiceId, number>;
  serviceEstimate: string;
  whatsappNumber: string;
  googleFormUrl: string;
}) {
  const [lang, setLang] = useState<Locale>(initialLang);
  const [signedIn, setSignedIn] = useState(initialSignedIn);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<CvIntakeData>({
    ...DEFAULT_CV_INTAKE,
    mode: initialMode,
    serviceProduct: initialProduct,
    voucherCode: initialVoucher,
  });
  const [hydrated, setHydrated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [hp, setHp] = useState("");
  const [voucherInput, setVoucherInput] = useState(initialVoucher);
  const [voucherBusy, setVoucherBusy] = useState(false);
  const [voucherError, setVoucherError] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<AppliedVoucher | null>(
    null,
  );
  const [result, setResult] = useState<SubmitResult | null>(null);

  const t = (id: string, en: string) => tr(lang, id, en);
  const fmtRp = (amount: number) => formatRupiahCompact(amount, lang);
  const basePrice = servicePrices[form.serviceProduct] ?? 15000;
  const effectiveTotal = appliedVoucher
    ? appliedVoucher.finalAmount
    : basePrice;

  const applyVoucherCode = useCallback(
    async (rawCode?: string, productOverride?: CareerServiceId) => {
      const code = (rawCode ?? voucherInput).trim().toUpperCase();
      const targetProduct = productOverride ?? form.serviceProduct;
      const targetAmount = servicePrices[targetProduct] ?? 15000;
      if (!code) {
        setVoucherError(
          tr(lang, "Masukkan kode voucher terlebih dahulu.", "Enter a voucher code first."),
        );
        return;
      }
      setVoucherBusy(true);
      setVoucherError("");
      try {
        const res = await fetch("/api/vouchers/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code,
            amount: targetAmount,
            scope: "services",
          }),
        });
        const payload = (await res.json()) as VoucherEvaluation & {
          error?: string;
        };
        if (!res.ok || !payload.valid) {
          setAppliedVoucher(null);
          setForm((prev) => ({
            ...prev,
            voucherCode: "",
            estimatedTotalIdr: targetAmount,
          }));
          const reason = !payload.valid && "reason" in payload ? payload.reason : null;
          const minAmt = !payload.valid && "minAmount" in payload ? payload.minAmount : undefined;
          setVoucherError(
            payload.error === "RATE_LIMITED"
              ? tr(lang, "Terlalu banyak percobaan voucher. Tunggu sebentar.", "Too many voucher attempts. Please wait.")
              : reason === "MIN_AMOUNT" && typeof minAmt === "number"
                ? tr(
                    lang,
                    `Voucher ini membutuhkan minimal transaksi ${formatRupiahCompact(minAmt, lang)}.`,
                    `This voucher requires a minimum order of ${formatRupiahCompact(minAmt, lang)}.`,
                  )
                : reason === "EXPIRED"
                  ? tr(lang, "Kode voucher sudah kedaluwarsa.", "This voucher code has expired.")
                  : reason === "QUOTA_EXCEEDED"
                    ? tr(lang, "Kuota pemakaian kode voucher sudah habis.", "Voucher usage quota has been reached.")
                    : reason === "SCOPE_MISMATCH"
                      ? tr(lang, "Kode voucher ini khusus paket Editor, bukan Jasa CV.", "This voucher applies to Editor plans only, not CV services.")
                      : tr(
                          lang,
                          "Kode voucher tidak ditemukan atau tidak aktif.",
                          "Voucher code not found or inactive.",
                        ),
          );
          return;
        }
        const nextFinal = payload.finalAmount;
        setAppliedVoucher({
          code: payload.voucher.code,
          discountAmount: payload.discountAmount,
          finalAmount: nextFinal,
          noteId: payload.voucher.note_id || payload.label_id,
          noteEn: payload.voucher.note_en || payload.label_en,
        });
        setVoucherInput(payload.voucher.code);
        setForm((prev) => ({
          ...prev,
          voucherCode: payload.voucher.code,
          estimatedTotalIdr: nextFinal,
        }));
      } catch {
        setVoucherError(
          tr(lang, "Gagal memeriksa kode voucher. Coba ulangi.", "Failed to validate voucher code. Try again."),
        );
      } finally {
        setVoucherBusy(false);
      }
    },
    [form.serviceProduct, lang, servicePrices, voucherInput],
  );

  function clearVoucher() {
    setAppliedVoucher(null);
    setVoucherInput("");
    setVoucherError("");
    setForm((prev) => ({
      ...prev,
      voucherCode: "",
      estimatedTotalIdr: servicePrices[prev.serviceProduct] ?? 15000,
    }));
  }

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      const saved = loadLocalIntakeDraft({
        ...DEFAULT_CV_INTAKE,
        mode: initialMode,
        serviceProduct: initialProduct,
        voucherCode: initialVoucher,
      });
      setForm(saved);
      if (initialVoucher) {
        setVoucherInput(initialVoucher);
      } else if (saved.voucherCode) {
        setVoucherInput(saved.voucherCode);
      }
      if (setupMode && loadLocalSession()) setSignedIn(true);
      setHydrated(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [initialMode, initialProduct, initialVoucher, setupMode]);

  useEffect(() => {
    if (!hydrated || !initialVoucher) return;
    let cancelled = false;
    const targetAmount = servicePrices[initialProduct] ?? 15000;
    void fetch("/api/vouchers/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: initialVoucher,
        amount: targetAmount,
        scope: "services",
      }),
    })
      .then((res) => res.json().then((payload) => ({ ok: res.ok, payload })))
      .then(({ ok, payload }: { ok: boolean; payload: VoucherEvaluation }) => {
        if (cancelled || !ok || !payload.valid) return;
        setAppliedVoucher({
          code: payload.voucher.code,
          discountAmount: payload.discountAmount,
          finalAmount: payload.finalAmount,
          noteId: payload.voucher.note_id || payload.label_id,
          noteEn: payload.voucher.note_en || payload.label_en,
        });
        setVoucherInput(payload.voucher.code);
        setForm((prev) => ({
          ...prev,
          voucherCode: payload.voucher.code,
          estimatedTotalIdr: payload.finalAmount,
        }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [hydrated, initialProduct, initialVoucher, servicePrices]);

  useEffect(() => {
    if (!hydrated || result) return;
    const timer = window.setTimeout(() => {
      saveLocalIntakeDraft(form);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [form, hydrated, result]);

  const patch = <K extends keyof CvIntakeData>(key: K, value: CvIntakeData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrorMsg("");
  };

  function toggleAttachment(label: string) {
    setForm((prev) => {
      const exists = prev.attachments.includes(label);
      return {
        ...prev,
        attachments: exists
          ? prev.attachments.filter((x) => x !== label)
          : [...prev.attachments, label],
      };
    });
  }

  function validateCoreFields(): string | null {
    if (form.targetRole.trim().length < 2) {
      return t(
        "Yuk isi Target posisi utama di Bagian A dulu agar tim bisa menyesuaikan keyword CV-mu.",
        "Please add your primary target role in Section A so we can tailor your CV keywords.",
      );
    }
    if (form.fullName.trim().length < 2) {
      return t(
        "Isi Nama lengkap di Bagian B dulu ya.",
        "Please enter your full name in Section B first.",
      );
    }
    if (form.phone.replace(/\D/g, "").length < 8) {
      return t(
        "Masukkan Nomor WhatsApp aktif (minimal 8 digit) supaya tim mudah mengirim draf CV.",
        "Enter an active WhatsApp number (min. 8 digits) so we can send your CV draft.",
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      return t(
        "Format email belum valid. Cek kembali alamat email profesionalmu ya.",
        "That email looks incomplete. Please double-check your professional email address.",
      );
    }
    if (form.domicile.trim().length < 2) {
      return t(
        "Isi Domisili (Kota, Provinsi) di Bagian B dulu ya.",
        "Please fill in your city and province in Section B.",
      );
    }
    return null;
  }

  function goNextStep() {
    if (step === 1) {
      const err = validateCoreFields();
      if (err) {
        setErrorMsg(err);
        return;
      }
    }
    setErrorMsg("");
    setStep((s) => Math.min(5, s + 1));
    window.scrollTo({ top: 180, behavior: "smooth" });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const err = validateCoreFields();
    if (err) {
      setErrorMsg(err);
      if (form.mode === "full") setStep(1);
      return;
    }

    setBusy(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/orders/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: {
            ...form,
            voucherCode: appliedVoucher?.code || "",
            estimatedTotalIdr: effectiveTotal,
          },
          hp,
        }),
      });
      const payload = (await res.json()) as SubmitResult & { error?: string };
      if (!res.ok || !payload.trackingCode) {
        setErrorMsg(
          payload.error === "RATE_LIMITED"
            ? t(
                "Terlalu banyak pengiriman dalam 5 menit. Tunggu sebentar lalu coba lagi.",
                "Too many submissions. Please wait a few minutes and try again.",
              )
            : payload.error === "DB_SAVE_FAILED"
              ? t(
                  "Server database sedang sibuk. Drafmu aman tersimpan, silakan klik kirim ulang sesaat lagi.",
                  "Database server is busy. Your draft is safe, please try submitting again shortly.",
                )
              : t(
                  "Gagal mengirim formulir. Periksa kembali isian wajib di Bagian A & B.",
                  "Submission failed. Please verify required fields in Sections A & B.",
                ),
        );
        return;
      }

      // Persist tracking code & full intake record locally so /track & /admin/orders reflect immediately
      const existingTrack = loadLocalTrackingOrders();
      saveLocalTrackingOrders([
        payload.trackingRecord,
        ...existingTrack.filter(
          (row) => row.tracking_code !== payload.trackingCode,
        ),
      ]);
      saveLocalIntakeSubmission({
        tracking_code: payload.trackingCode,
        source: "web",
        created_at: new Date().toISOString(),
        sheetSynced: payload.sheetSynced,
        data: form,
        waSummary: payload.waSummary,
      });
      clearLocalIntakeDraft();
      setResult(payload);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setErrorMsg(
        t(
          "Koneksi terputus saat mengirim data. Drafmu tetap aman tersimpan di browser.",
          "Network error while submitting. Your draft is safely saved in your browser.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  const waConfirmHref = result
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
        result.waSummary.length <= 1800
          ? result.waSummary
          : `Halo Tim *Arahin Karier*! Saya sudah kirim Form Data CV di website.\nKode Order: *${result.trackingCode}*\nNama: ${form.fullName}\nPaket: ${SERVICE_PRODUCT_LABELS[form.serviceProduct].id}${result.voucherCode ? `\nVoucher Promo: *${result.voucherCode}*` : ""}${typeof result.estimatedTotalIdr === "number" ? `\nEstimasi Total: *${fmtRp(result.estimatedTotalIdr)}*` : ""}\nTarget Posisi: ${form.targetRole}\n\n(Ringkasan lengkap sudah masuk ke sistem/spreadsheet, berikut lampiran CV lama / foto saya.)`,
      )}`
    : `https://wa.me/${whatsappNumber}`;

  return (
    <PublicPageShell
      initialLang={lang}
      signedIn={signedIn}
      activeNav="order-form"
      onLangChange={setLang}
    >
      <section className="subpage-hero is-emerald intake-hero">
        <div className="landing-inner">
          <span className="subpage-eyebrow is-on-dark">
            {t("FORM DATA PEMBUATAN CV | ARAHIN KARIER", "CV INTAKE FORM | ARAHIN KARIER")}
          </span>
          <h1>
            {t("Isi data CV ATS terstruktur ", "Complete your ATS CV intake ")}
            <span className="nowrap">{t("(Bagian A-N)", "(Sections A-N)")}</span>
            {t(
              ", langsung terhubung ke Spreadsheet & Lacak Order",
              ", synced directly to Spreadsheet & Order Tracker",
            )}
          </h1>
          <p className="subpage-lead is-on-dark">
            {t(
              "Santai, drafmu tersimpan otomatis di browser. Bagian yang belum relevan boleh dikosongkan. Setelah dikirim, Kode Lacak (/track) dan format WhatsApp langsung aktif.",
              "Relax, your draft auto-saves as you type. Leave optional sections blank. Submitting instantly generates your Tracking Code (/track) and WhatsApp confirmation.",
            )}
          </p>

          {!result && (
            <ol
              className="intake-flow-strip"
              aria-label={t("Alur pemesanan jasa CV", "CV service order flow")}
            >
              <li>
                <span className="intake-flow-num">1</span>
                <div>
                  <strong>{t("Isi Data CV", "Fill CV Details")}</strong>
                  <span>{t("Pilih paket, cek voucher, isi bagian relevan", "Choose package, check voucher, fill relevant fields")}</span>
                </div>
              </li>
              <li>
                <span className="intake-flow-num">2</span>
                <div>
                  <strong>{t("Konfirmasi & Bayar via WA", "Confirm & Pay on WhatsApp")}</strong>
                  <span>{t("Kirim kode order, lampiran foto/CV lama & pembayaran", "Send order code, attachments & payment confirmation")}</span>
                </div>
              </li>
              <li>
                <span className="intake-flow-num">3</span>
                <div>
                  <strong>{t("Pantau di /track", "Track Live on /track")}</strong>
                  <span>
                    {t(
                      `Estimasi pengerjaan ${serviceEstimate}, progres real-time`,
                      `Est. turnaround ${serviceEstimate}, live progress updates`,
                    )}
                  </span>
                </div>
              </li>
            </ol>
          )}

          {!result && (
            <div className="intake-mode-bar">
              <button
                type="button"
                className={
                  form.mode === "quick"
                    ? "intake-mode-btn is-active"
                    : "intake-mode-btn"
                }
                aria-pressed={form.mode === "quick"}
                onClick={() => patch("mode", "quick")}
              >
                <Zap size={16} strokeWidth={2.2} aria-hidden="true" />
                <div>
                  <strong>{t("Isi Cepat (Punya CV Lama / LinkedIn)", "Quick Fill (Have Old CV / LinkedIn)")}</strong>
                  <span>{t("Cukup isi Target, Kontak, Link CV/LinkedIn & Catatan", "Only Target, Contact, Old CV/LinkedIn link & Notes")}</span>
                </div>
              </button>
              <button
                type="button"
                className={
                  form.mode === "full"
                    ? "intake-mode-btn is-active"
                    : "intake-mode-btn"
                }
                aria-pressed={form.mode === "full"}
                onClick={() => patch("mode", "full")}
              >
                <FileText size={16} strokeWidth={2.2} aria-hidden="true" />
                <div>
                  <strong>{t("Wizard Lengkap 5 Langkah (Bagian A-N)", "Full 5-Step Wizard (Sections A-N)")}</strong>
                  <span>{t("Lengkap dengan pancingan angka dampak, proyek, publikasi & sertifikasi", "Full prompts for metrics, projects, publications & certs")}</span>
                </div>
              </button>
            </div>
          )}

          {googleFormUrl && !result && (
            <p className="intake-alt-link">
              {t("Lebih nyaman pakai Google Form asli?", "Prefer the standalone Google Form?")}{" "}
              <a href={googleFormUrl} target="_blank" rel="noopener noreferrer">
                {t("Buka Google Form A-N", "Open Google Form A-N")}
                <ArrowUpRight size={13} strokeWidth={2.2} aria-hidden="true" />
              </a>
            </p>
          )}
        </div>
      </section>

      <section className="subpage-section">
        <div className="landing-inner">
          {result ? (
            <article className="intake-success-card">
              <div className="intake-success-head">
                <div className="intake-success-icon" aria-hidden="true">
                  <CheckCircle2 size={28} strokeWidth={2.2} />
                </div>
                <div>
                  <span className="track-code-badge">{result.trackingCode}</span>
                  <h2>
                    {t(
                      "Data CV Berhasil Dikirim & Kode Lacak Aktif!",
                      "CV Intake Submitted & Tracking Code Activated!",
                    )}
                  </h2>
                  <p className="muted">
                    {t(
                      "Simpan kode pesananmu untuk memantau progres pengerjaan di halaman Lacak Order. Klik tombol WhatsApp di bawah untuk konfirmasi pembayaran & kirim lampiran foto/CV lama.",
                      "Save your order code to track progress anytime. Click WhatsApp below to confirm payment and attach your photo or old CV.",
                    )}
                  </p>
                </div>
              </div>

              <div className="intake-sync-badges">
                <span className="intake-sync-pill is-ok">
                  <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                  {setupMode
                    ? t(
                        "Tersimpan di Lacak Order (/track) & Panel Admin (Mode Lokal)",
                        "Saved in Order Tracker (/track) & Admin (Local Mode)",
                      )
                    : t(
                        "Tersimpan Aman di Database Arahin Karier & Lacak Order (/track)",
                        "Securely Saved in Arahin Karier Database & Order Tracker (/track)",
                      )}
                </span>
                {result.sheetSynced && (
                  <span className="intake-sync-pill is-ok">
                    <FileSpreadsheet size={14} strokeWidth={2.2} aria-hidden="true" />
                    {t(
                      "Tersinkron Otomatis ke Google Spreadsheet",
                      "Synced Automatically to Google Spreadsheet",
                    )}
                  </span>
                )}
                {typeof result.estimatedTotalIdr === "number" && (
                  <span className="intake-sync-pill">
                    <Tag size={14} strokeWidth={2.2} aria-hidden="true" />
                    {t("Estimasi Total: ", "Est. Total: ")}
                    <strong>{fmtRp(result.estimatedTotalIdr)}</strong>
                    {result.voucherCode ? ` (${result.voucherCode})` : ""}
                  </span>
                )}
              </div>

              <div className="intake-success-actions">
                <a
                  href={waConfirmHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="button btn-tactile"
                >
                  <WhatsAppIcon size={17} brand={false} />
                  <span>
                    {t("Konfirmasi & Kirim Lampiran ke WhatsApp", "Confirm & Send Attachments on WhatsApp")}
                  </span>
                  <ArrowUpRight size={15} strokeWidth={2.2} aria-hidden="true" />
                </a>
                <button
                  type="button"
                  className="outline"
                  onClick={() => {
                    void navigator.clipboard?.writeText(result.waSummary).catch(() => {});
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? (
                    <ClipboardCheck size={16} strokeWidth={2.2} aria-hidden="true" />
                  ) : (
                    <Copy size={16} strokeWidth={2.2} aria-hidden="true" />
                  )}
                  <span>
                    {copied
                      ? t("Format WA Disalin!", "WhatsApp Text Copied!")
                      : t("Salin Format WA Lengkap (A-N)", "Copy Full WhatsApp Text (A-N)")}
                  </span>
                </button>
                <button
                  type="button"
                  className="outline"
                  onClick={() => {
                    const trackUrl = `${window.location.origin}/track?code=${encodeURIComponent(result.trackingCode)}`;
                    void navigator.clipboard?.writeText(trackUrl).catch(() => {});
                    setCopiedLink(true);
                    window.setTimeout(() => setCopiedLink(false), 2000);
                  }}
                >
                  {copiedLink ? (
                    <ClipboardCheck size={16} strokeWidth={2.2} aria-hidden="true" />
                  ) : (
                    <Link2 size={16} strokeWidth={2.2} aria-hidden="true" />
                  )}
                  <span>
                    {copiedLink
                      ? t("Link Lacak Disalin!", "Tracking Link Copied!")
                      : t("Salin Link Lacak", "Copy Tracking Link")}
                  </span>
                </button>
                <Link
                  href={`/track?code=${encodeURIComponent(result.trackingCode)}`}
                  className="button outline"
                >
                  {t("Buka Halaman Lacak Order ->", "Open Tracking Page ->")}
                </Link>
              </div>

              <details className="intake-wa-preview">
                <summary>
                  {t("Lihat pratinjau ringkasan format WhatsApp (A-N)", "Preview formatted WhatsApp summary (A-N)")}
                </summary>
                <pre>{result.waSummary}</pre>
              </details>
            </article>
          ) : (
            <form onSubmit={handleSubmit} className="intake-form-shell" noValidate>
              {/* Invisible anti-bot honeypot field */}
              <div
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: "-9999px",
                  width: "1px",
                  height: "1px",
                  overflow: "hidden",
                }}
              >
                <label htmlFor="intake-hp-field">Website</label>
                <input
                  id="intake-hp-field"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={hp}
                  onChange={(e) => setHp(e.target.value)}
                />
              </div>
              {/* Top Utility Bar: Auto-save status & Reset */}
              <div className="intake-util-bar">
                <span className="intake-autosave-note">
                  <Sparkles size={14} strokeWidth={2.2} aria-hidden="true" />
                  {t(
                    "Draf aman tersimpan otomatis. Kosongkan saja bagian yang belum relevan.",
                    "Draft auto-saved safely. Skip any section that does not apply.",
                  )}
                </span>
                <button
                  type="button"
                  className="quiet intake-reset-btn"
                  onClick={() => {
                    clearLocalIntakeDraft();
                    setForm({
                      ...DEFAULT_CV_INTAKE,
                      mode: form.mode,
                      serviceProduct: form.serviceProduct,
                    });
                    setAppliedVoucher(null);
                    setVoucherInput("");
                    setVoucherError("");
                    setStep(1);
                    setErrorMsg("");
                  }}
                >
                  <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
                  <span>{t("Reset Draf", "Reset Draft")}</span>
                </button>
              </div>

              {form.mode === "full" && (
                <nav
                  className="intake-stepper"
                  aria-label={t("Langkah pengisian form CV", "CV intake form steps")}
                >
                  {FULL_STEPS.map((st) => (
                    <button
                      key={st.num}
                      type="button"
                      className={`intake-step-tab${step === st.num ? " is-active" : ""}${st.num < step ? " is-done" : ""}`}
                      aria-current={step === st.num ? "step" : undefined}
                      onClick={() => {
                        if (st.num > 1 && step === 1) {
                          const err = validateCoreFields();
                          if (err) {
                            setErrorMsg(err);
                            return;
                          }
                        }
                        setErrorMsg("");
                        setStep(st.num);
                      }}
                    >
                      <span className="intake-step-num">{st.num}</span>
                      <span className="intake-step-label">{t(st.id, st.en)}</span>
                    </button>
                  ))}
                </nav>
              )}

              {errorMsg && (
                <div className="track-alert" role="alert">
                  <p>{errorMsg}</p>
                </div>
              )}

              {/* STEP 1 (or Quick Mode): A. Target Karier & B. Identitas */}
              {(form.mode === "quick" || step === 1) && (
                <div className="intake-section-stack">
                  <fieldset className="intake-card">
                    <legend>{t("A. Target Karier & Konfigurasi CV", "A. Career Target & CV Setup")}</legend>
                    <div className="intake-grid">
                      <label className="intake-field">
                        <span>{t("Paket Layanan *", "Service Package *")}</span>
                        <select
                          value={form.serviceProduct}
                          onChange={(e) => {
                            const nextProd = e.target
                              .value as CvIntakeData["serviceProduct"];
                            patch("serviceProduct", nextProd);
                            if (appliedVoucher) {
                              void applyVoucherCode(appliedVoucher.code, nextProd);
                            }
                          }}
                        >
                          <option value="cv">
                            {t("Jasa CV PDF ATS", "ATS CV PDF Service")} ({fmtRp(servicePrices.cv)})
                          </option>
                          <option value="bundle">
                            {t("Paket CV + Surat Lamaran", "CV + Cover Letter Bundle")} ({fmtRp(servicePrices.bundle)} · {t("Paling Laris", "Best Seller")})
                          </option>
                          <option value="review">
                            {t("Review & Bedah CV", "CV Review & Audit")} ({fmtRp(servicePrices.review)})
                          </option>
                          <option value="linkedin">
                            {t("Rebranding Profil LinkedIn", "LinkedIn Profile Makeover")} ({fmtRp(servicePrices.linkedin)})
                          </option>
                        </select>
                      </label>
                      <div className="intake-field is-full intake-price-box">
                        <div className="intake-price-summary">
                          <div>
                            <span className="intake-price-kicker">
                              {t("Ringkasan Estimasi Biaya", "Estimated Service Total")}
                            </span>
                            <div className="intake-price-values">
                              {appliedVoucher && appliedVoucher.discountAmount > 0 && (
                                <span className="intake-price-strike">
                                  {fmtRp(basePrice)}
                                </span>
                              )}
                              <strong className="intake-price-total">
                                {fmtRp(effectiveTotal)}
                              </strong>
                              {appliedVoucher && appliedVoucher.discountAmount > 0 && (
                                <span className="intake-price-saved">
                                  {t("Hemat", "Save")} {fmtRp(appliedVoucher.discountAmount)}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="intake-price-meta">
                            {t(
                              "Pembayaran dikonfirmasi lewat WhatsApp setelah submit (QRIS / Transfer).",
                              "Payment confirmed via WhatsApp after submitting (QRIS / Transfer).",
                            )}
                          </span>
                        </div>
                        <div className="intake-voucher-row">
                          <label className="intake-voucher-input-wrap">
                            <Tag size={15} strokeWidth={2.2} aria-hidden="true" />
                            <input
                              type="text"
                              value={voucherInput}
                              onChange={(e) => {
                                setVoucherInput(e.target.value.toUpperCase());
                                setVoucherError("");
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void applyVoucherCode();
                                }
                              }}
                              placeholder={t(
                                "Punya kode voucher? (misal: ARAHIN5K)",
                                "Have a voucher code? (e.g. ARAHIN5K)",
                              )}
                              aria-label={t("Kode voucher promo", "Promo voucher code")}
                            />
                          </label>
                          <button
                            type="button"
                            className="outline intake-voucher-apply-btn"
                            disabled={voucherBusy || !voucherInput.trim()}
                            onClick={() => void applyVoucherCode()}
                          >
                            {voucherBusy
                              ? t("Memeriksa...", "Checking...")
                              : t("Terapkan", "Apply")}
                          </button>
                          {appliedVoucher && (
                            <button
                              type="button"
                              className="quiet intake-voucher-clear-btn"
                              onClick={clearVoucher}
                              aria-label={t("Hapus voucher", "Remove voucher")}
                            >
                              <X size={14} strokeWidth={2.2} aria-hidden="true" />
                              <span>{t("Hapus", "Remove")}</span>
                            </button>
                          )}
                        </div>
                        {appliedVoucher && (
                          <p className="intake-voucher-ok" role="status">
                            <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                            <span>
                              {t("Voucher", "Voucher")} <strong>{appliedVoucher.code}</strong>{" "}
                              {t("aktif!", "applied!")}{" "}
                              {t(appliedVoucher.noteId, appliedVoucher.noteEn)}
                            </span>
                          </p>
                        )}
                        {voucherError && (
                          <p className="intake-voucher-err" role="alert">
                            {voucherError}
                          </p>
                        )}
                      </div>
                      <label className="intake-field">
                        <span>{t("Tujuan penggunaan CV *", "CV Purpose *")}</span>
                        <select
                          value={form.purpose}
                          onChange={(e) => patch("purpose", e.target.value)}
                        >
                          <option value="Kerja Full-time">Kerja Full-time</option>
                          <option value="Magang / MBKM">Magang / MBKM</option>
                          <option value="Beasiswa">Beasiswa</option>
                          <option value="Pertukaran Pelajar / Mahasiswa">Pertukaran Pelajar / Mahasiswa</option>
                          <option value="Freelance / Proyek Klien">Freelance / Proyek Klien</option>
                        </select>
                      </label>
                      <label className="intake-field">
                        <span>{t("Target posisi / role utama *", "Primary target role *")}</span>
                        <input
                          required
                          value={form.targetRole}
                          onChange={(e) => patch("targetRole", e.target.value)}
                          placeholder={t("Contoh: Frontend Developer / Staff Administrasi", "e.g. Frontend Developer / Admin Staff")}
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Target posisi alternatif (opsional)", "Alternative role (optional)")}</span>
                        <input
                          value={form.altRole}
                          onChange={(e) => patch("altRole", e.target.value)}
                          placeholder={t("Contoh: UI/UX Designer", "e.g. UI/UX Designer")}
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Bidang industri / perusahaan incaran", "Target industry / company")}</span>
                        <input
                          value={form.industry}
                          onChange={(e) => patch("industry", e.target.value)}
                          placeholder={t("Contoh: Perbankan BUMN, Teknologi/SaaS, FMCG", "e.g. Banking, Tech/SaaS, FMCG")}
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Bahasa CV", "CV Language")}</span>
                        <select
                          value={form.cvLanguage}
                          onChange={(e) =>
                            patch(
                              "cvLanguage",
                              e.target.value as CvIntakeData["cvLanguage"],
                            )
                          }
                        >
                          <option value="Indonesia">Bahasa Indonesia</option>
                          <option value="Inggris">Bahasa Inggris (English)</option>
                          <option value="Keduanya (ID + EN)">Keduanya (ID + EN)</option>
                        </select>
                      </label>
                      <label className="intake-field">
                        <span>{t("Target jumlah halaman", "Target page length")}</span>
                        <select
                          value={form.targetPages}
                          onChange={(e) => patch("targetPages", e.target.value)}
                        >
                          <option value="Serahkan ke tim">Serahkan ke tim (Rekomendasi)</option>
                          <option value="1 halaman ringkas">1 halaman ringkas</option>
                          <option value="2 halaman ideal">2 halaman ideal</option>
                          <option value="3 halaman lengkap">3 halaman lengkap</option>
                        </select>
                      </label>
                      <label className="intake-field">
                        <span>{t("Foto formal di CV", "Formal photo")}</span>
                        <select
                          value={form.includePhoto}
                          onChange={(e) =>
                            patch(
                              "includePhoto",
                              e.target.value as CvIntakeData["includePhoto"],
                            )
                          }
                        >
                          <option value="Tanpa foto">Tanpa foto (Standar ATS murni)</option>
                          <option value="Ya, saya kirim fotonya">Ya, saya kirim fotonya lewat WA</option>
                        </select>
                      </label>
                      <label className="intake-field is-full">
                        <span>
                          {t(
                            "Link / teks Job Description lowongan yang dilamar (opsional, untuk optimasi keyword ATS)",
                            "Job description link or text (optional, for ATS keyword matching)",
                          )}
                        </span>
                        <textarea
                          rows={3}
                          value={form.jobDescription}
                          onChange={(e) => patch("jobDescription", e.target.value)}
                          placeholder={t(
                            "Tempel link lowongan atau persyaratan utama dari lowongan incaranmu...",
                            "Paste job posting link or key qualifications...",
                          )}
                        />
                      </label>
                    </div>
                  </fieldset>

                  <fieldset className="intake-card">
                    <legend>{t("B. Identitas & Tautan Profesional", "B. Identity & Professional Links")}</legend>
                    <div className="intake-grid">
                      <label className="intake-field">
                        <span>{t("Nama lengkap (+ gelar jika diinginkan) *", "Full name *")}</span>
                        <input
                          required
                          value={form.fullName}
                          onChange={(e) => patch("fullName", e.target.value)}
                          placeholder="Contoh: Raka Pratama, S.Kom."
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Headline di bawah nama", "Headline under name")}</span>
                        <input
                          value={form.headline}
                          onChange={(e) => patch("headline", e.target.value)}
                          placeholder="Contoh: Frontend Developer | UI/UX Designer"
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Nomor HP / WhatsApp aktif *", "Active Phone / WhatsApp *")}</span>
                        <input
                          required
                          type="tel"
                          value={form.phone}
                          onChange={(e) => patch("phone", e.target.value)}
                          placeholder="08xxxxxxxxxx"
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Email profesional *", "Professional Email *")}</span>
                        <input
                          required
                          type="email"
                          value={form.email}
                          onChange={(e) => patch("email", e.target.value)}
                          placeholder="nama@email.com"
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Domisili (Kota, Provinsi) *", "Domicile (City, Province) *")}</span>
                        <input
                          required
                          value={form.domicile}
                          onChange={(e) => patch("domicile", e.target.value)}
                          placeholder="Contoh: Surabaya, Jawa Timur"
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Link LinkedIn", "LinkedIn URL")}</span>
                        <input
                          value={form.linkedinUrl}
                          onChange={(e) => patch("linkedinUrl", e.target.value)}
                          placeholder="https://linkedin.com/in/..."
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Link Portofolio / Website / GitHub / Behance", "Portfolio / GitHub / Website URL")}</span>
                        <input
                          value={form.portfolioUrl}
                          onChange={(e) => patch("portfolioUrl", e.target.value)}
                          placeholder="https://..."
                        />
                      </label>
                      <label className="intake-field">
                        <span>
                          {t(
                            "Link CV lama / folder Google Drive lampiran (opsional)",
                            "Old CV / Google Drive folder link (optional)",
                          )}
                        </span>
                        <input
                          value={form.oldCvLink}
                          onChange={(e) => patch("oldCvLink", e.target.value)}
                          placeholder="https://drive.google.com/..."
                        />
                      </label>
                    </div>
                  </fieldset>
                </div>
              )}

              {/* STEP 2 (Full Mode): C. Profil Singkat & D. Pendidikan */}
              {form.mode === "full" && step === 2 && (
                <div className="intake-section-stack">
                  <fieldset className="intake-card">
                    <legend>{t("C. Profil Singkat (Tentang Saya / About Me)", "C. Professional Summary")}</legend>
                    <div className="intake-grid">
                      <label className="intake-field is-full">
                        <span>{t("Status saat ini & latar belakang singkat", "Current status & brief background")}</span>
                        <textarea
                          rows={2}
                          value={form.currentStatus}
                          onChange={(e) => patch("currentStatus", e.target.value)}
                          placeholder={t(
                            "Misal: Mahasiswa semester 7 Teknik Informatika / Fresh graduate Akuntansi / 2 tahun pengalaman admin operasional",
                            "e.g. Final-year CS student / Accounting fresh graduate / 2 years operations experience",
                          )}
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("3 keahlian atau keunggulan utama", "Top 3 core strengths / skills")}</span>
                        <input
                          value={form.topStrengths}
                          onChange={(e) => patch("topStrengths", e.target.value)}
                          placeholder="Contoh: Analisis data Excel, laporan keuangan, komunikasi klien"
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Gaya penulisan ringkasan", "Summary writing style")}</span>
                        <select
                          value={form.summaryStyle}
                          onChange={(e) =>
                            patch(
                              "summaryStyle",
                              e.target.value as CvIntakeData["summaryStyle"],
                            )
                          }
                        >
                          <option value="Padat dengan highlight pencapaian">
                            Padat dengan highlight pencapaian
                          </option>
                          <option value="Naratif bersih tanpa angka">
                            Naratif bersih tanpa angka
                          </option>
                        </select>
                      </label>
                      <label className="intake-field is-full">
                        <span>{t("Fokus karier / kontribusi yang ingin diberikan", "Career focus / value you want to bring")}</span>
                        <textarea
                          rows={2}
                          value={form.careerFocus}
                          onChange={(e) => patch("careerFocus", e.target.value)}
                          placeholder={t(
                            "Ceritakan kontribusi apa yang ingin kamu bawa di posisi target...",
                            "Share the value you aim to deliver in your target role...",
                          )}
                        />
                      </label>
                    </div>
                  </fieldset>

                  <fieldset className="intake-card">
                    <div className="intake-card-head">
                      <legend>{t("D. Riwayat Pendidikan (urut dari terbaru)", "D. Education History (newest first)")}</legend>
                      {form.educations.length < 5 && (
                        <button
                          type="button"
                          className="outline intake-add-btn"
                          onClick={() =>
                            patch("educations", [...form.educations, { ...EMPTY_EDUCATION }])
                          }
                        >
                          <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
                          <span>{t("Tambah Pendidikan", "Add Education")}</span>
                        </button>
                      )}
                    </div>
                    {form.educations.map((edu, idx) => (
                      <div key={idx} className="intake-repeat-block">
                        <div className="intake-repeat-head">
                          <strong>{t(`Pendidikan ${idx + 1}`, `Education ${idx + 1}`)}</strong>
                          {form.educations.length > 1 && (
                            <button
                              type="button"
                              className="quiet intake-del-btn"
                              onClick={() =>
                                patch(
                                  "educations",
                                  form.educations.filter((_, i) => i !== idx),
                                )
                              }
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              <span>{t("Hapus", "Remove")}</span>
                            </button>
                          )}
                        </div>
                        <div className="intake-grid">
                          <label className="intake-field">
                            <span>{t("Nama Universitas / Sekolah & Kota", "University / School & City")}</span>
                            <input
                              value={edu.institution}
                              onChange={(e) => {
                                const next = [...form.educations];
                                next[idx] = { ...edu, institution: e.target.value };
                                patch("educations", next);
                              }}
                              placeholder="Contoh: Universitas Airlangga, Surabaya"
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Jenjang & Jurusan / Program Studi", "Degree & Major")}</span>
                            <input
                              value={edu.major}
                              onChange={(e) => {
                                const next = [...form.educations];
                                next[idx] = { ...edu, major: e.target.value };
                                patch("educations", next);
                              }}
                              placeholder="Contoh: S1 Manajemen"
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Tahun masuk - lulus (atau Sekarang)", "Start - End Year")}</span>
                            <input
                              value={edu.period}
                              onChange={(e) => {
                                const next = [...form.educations];
                                next[idx] = { ...edu, period: e.target.value };
                                patch("educations", next);
                              }}
                              placeholder="2022 - 2026"
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("IPK / Nilai rata-rata", "GPA / Average Score")}</span>
                            <input
                              value={edu.gpa}
                              onChange={(e) => {
                                const next = [...form.educations];
                                next[idx] = { ...edu, gpa: e.target.value };
                                patch("educations", next);
                              }}
                              placeholder="3.75 / 4.00"
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Fokus studi / mata kuliah relevan / Tugas Akhir", "Relevant coursework / Thesis")}</span>
                            <input
                              value={edu.focus}
                              onChange={(e) => {
                                const next = [...form.educations];
                                next[idx] = { ...edu, focus: e.target.value };
                                patch("educations", next);
                              }}
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Pencapaian akademik / beasiswa / predikat", "Academic honors / scholarship")}</span>
                            <input
                              value={edu.achievements}
                              onChange={(e) => {
                                const next = [...form.educations];
                                next[idx] = { ...edu, achievements: e.target.value };
                                patch("educations", next);
                              }}
                              placeholder="Cumlaude / Penerima Beasiswa ..."
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </fieldset>
                </div>
              )}

              {/* STEP 3 (Full Mode): E. Pengalaman & F. Proyek */}
              {form.mode === "full" && step === 3 && (
                <div className="intake-section-stack">
                  <fieldset className="intake-card">
                    <div className="intake-card-head">
                      <legend>{t("E. Pengalaman Kerja / Magang / Freelance / Usaha", "E. Work / Internship / Freelance Experience")}</legend>
                      {form.experiences.length < 8 && (
                        <button
                          type="button"
                          className="outline intake-add-btn"
                          onClick={() =>
                            patch("experiences", [...form.experiences, { ...EMPTY_EXPERIENCE }])
                          }
                        >
                          <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
                          <span>{t("Tambah Pengalaman", "Add Experience")}</span>
                        </button>
                      )}
                    </div>
                    {form.experiences.map((exp, idx) => (
                      <div key={idx} className="intake-repeat-block">
                        <div className="intake-repeat-head">
                          <strong>{t(`Pengalaman ${idx + 1}`, `Experience ${idx + 1}`)}</strong>
                          {form.experiences.length > 1 && (
                            <button
                              type="button"
                              className="quiet intake-del-btn"
                              onClick={() =>
                                patch(
                                  "experiences",
                                  form.experiences.filter((_, i) => i !== idx),
                                )
                              }
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              <span>{t("Hapus", "Remove")}</span>
                            </button>
                          )}
                        </div>
                        <div className="intake-grid">
                          <label className="intake-field">
                            <span>{t("Jenis", "Type")}</span>
                            <select
                              value={exp.kind}
                              onChange={(e) => {
                                const next = [...form.experiences];
                                next[idx] = { ...exp, kind: e.target.value };
                                patch("experiences", next);
                              }}
                            >
                              <option value="Full-time">Full-time</option>
                              <option value="Part-time">Part-time</option>
                              <option value="Magang">Magang / Internship</option>
                              <option value="Freelance">Freelance</option>
                              <option value="Usaha Sendiri">Usaha Sendiri</option>
                            </select>
                          </label>
                          <label className="intake-field">
                            <span>{t("Jabatan / Posisi", "Job Title / Role")}</span>
                            <input
                              value={exp.role}
                              onChange={(e) => {
                                const next = [...form.experiences];
                                next[idx] = { ...exp, role: e.target.value };
                                patch("experiences", next);
                              }}
                              placeholder="Contoh: Social Media Specialist Intern"
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Nama Perusahaan / Instansi / Brand", "Company / Brand")}</span>
                            <input
                              value={exp.company}
                              onChange={(e) => {
                                const next = [...form.experiences];
                                next[idx] = { ...exp, company: e.target.value };
                                patch("experiences", next);
                              }}
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Lokasi & Periode (Bulan Tahun - selesai)", "Location & Period")}</span>
                            <input
                              value={exp.period}
                              onChange={(e) => {
                                const next = [...form.experiences];
                                next[idx] = { ...exp, period: e.target.value };
                                patch("experiences", next);
                              }}
                              placeholder="Jakarta (Remote) · Jan 2025 - Des 2025"
                            />
                          </label>
                          <label className="intake-field is-full">
                            <span>{t("Tugas utama sehari-hari", "Key daily responsibilities")}</span>
                            <textarea
                              rows={2}
                              value={exp.duties}
                              onChange={(e) => {
                                const next = [...form.experiences];
                                next[idx] = { ...exp, duties: e.target.value };
                                patch("experiences", next);
                              }}
                            />
                          </label>
                          <label className="intake-field is-full">
                            <span>
                              {t(
                                "Hasil / angka terukur (jumlah proyek, klien, naikkan omzet/trafik %, hemat waktu %, ukuran tim)",
                                "Quantified results (projects, clients, % growth, time saved, team size)",
                              )}
                            </span>
                            <textarea
                              rows={2}
                              value={exp.metrics}
                              onChange={(e) => {
                                const next = [...form.experiences];
                                next[idx] = { ...exp, metrics: e.target.value };
                                patch("experiences", next);
                              }}
                              placeholder="Contoh: Menangani 12 klien/bulan, menaikkan engagement Instagram 35% dalam 3 bulan"
                            />
                          </label>
                          <label className="intake-field is-full">
                            <span>{t("Software / tools utama yang dipakai", "Main software / tools used")}</span>
                            <input
                              value={exp.tools}
                              onChange={(e) => {
                                const next = [...form.experiences];
                                next[idx] = { ...exp, tools: e.target.value };
                                patch("experiences", next);
                              }}
                              placeholder="Figma, Excel, Notion, Meta Business Suite"
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </fieldset>

                  <fieldset className="intake-card">
                    <div className="intake-card-head">
                      <legend>{t("F. Proyek Unggulan / Portofolio (opsional)", "F. Featured Projects / Portfolio (optional)")}</legend>
                      {form.projects.length < 8 && (
                        <button
                          type="button"
                          className="outline intake-add-btn"
                          onClick={() =>
                            patch("projects", [...form.projects, { ...EMPTY_PROJECT }])
                          }
                        >
                          <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
                          <span>{t("Tambah Proyek", "Add Project")}</span>
                        </button>
                      )}
                    </div>
                    {form.projects.map((proj, idx) => (
                      <div key={idx} className="intake-repeat-block">
                        <div className="intake-repeat-head">
                          <strong>{t(`Proyek ${idx + 1}`, `Project ${idx + 1}`)}</strong>
                          {form.projects.length > 1 && (
                            <button
                              type="button"
                              className="quiet intake-del-btn"
                              onClick={() =>
                                patch(
                                  "projects",
                                  form.projects.filter((_, i) => i !== idx),
                                )
                              }
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              <span>{t("Hapus", "Remove")}</span>
                            </button>
                          )}
                        </div>
                        <div className="intake-grid">
                          <label className="intake-field">
                            <span>{t("Nama proyek", "Project name")}</span>
                            <input
                              value={proj.name}
                              onChange={(e) => {
                                const next = [...form.projects];
                                next[idx] = { ...proj, name: e.target.value };
                                patch("projects", next);
                              }}
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Peran & Bulan/Tahun", "Role & Month/Year")}</span>
                            <input
                              value={proj.role}
                              onChange={(e) => {
                                const next = [...form.projects];
                                next[idx] = { ...proj, role: e.target.value };
                                patch("projects", next);
                              }}
                              placeholder="Lead Designer · Okt 2025"
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Link live demo / GitHub / Behance / studi kasus", "Project / Demo / GitHub Link")}</span>
                            <input
                              value={proj.link}
                              onChange={(e) => {
                                const next = [...form.projects];
                                next[idx] = { ...proj, link: e.target.value };
                                patch("projects", next);
                              }}
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Teknologi / tools yang dipakai", "Tech / tools used")}</span>
                            <input
                              value={proj.tools}
                              onChange={(e) => {
                                const next = [...form.projects];
                                next[idx] = { ...proj, tools: e.target.value };
                                patch("projects", next);
                              }}
                            />
                          </label>
                          <label className="intake-field is-full">
                            <span>{t("Masalah yang diselesaikan, pengerjaan & hasil skala proyek", "Problem solved, work done & project scale/impact")}</span>
                            <textarea
                              rows={2}
                              value={proj.description}
                              onChange={(e) => {
                                const next = [...form.projects];
                                next[idx] = { ...proj, description: e.target.value };
                                patch("projects", next);
                              }}
                              placeholder="Contoh: Merancang 24 layar aplikasi pemesanan kelas, diuji ke 15 user dengan completion rate 93%"
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </fieldset>
                </div>
              )}

              {/* STEP 4 (Full Mode): G. Organisasi, H. Duta, I. Prestasi, J. Publikasi */}
              {form.mode === "full" && step === 4 && (
                <div className="intake-section-stack">
                  <fieldset className="intake-card">
                    <div className="intake-card-head">
                      <legend>{t("G. Organisasi, Kepanitiaan & Volunteer (opsional)", "G. Organizations & Volunteering (optional)")}</legend>
                      {form.organizations.length < 8 && (
                        <button
                          type="button"
                          className="outline intake-add-btn"
                          onClick={() =>
                            patch("organizations", [
                              ...form.organizations,
                              { ...EMPTY_ORGANIZATION },
                            ])
                          }
                        >
                          <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
                          <span>{t("Tambah Organisasi", "Add Organization")}</span>
                        </button>
                      )}
                    </div>
                    {form.organizations.map((org, idx) => (
                      <div key={idx} className="intake-repeat-block">
                        <div className="intake-repeat-head">
                          <strong>{t(`Organisasi / Acara ${idx + 1}`, `Organization ${idx + 1}`)}</strong>
                          {form.organizations.length > 1 && (
                            <button
                              type="button"
                              className="quiet intake-del-btn"
                              onClick={() =>
                                patch(
                                  "organizations",
                                  form.organizations.filter((_, i) => i !== idx),
                                )
                              }
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              <span>{t("Hapus", "Remove")}</span>
                            </button>
                          )}
                        </div>
                        <div className="intake-grid">
                          <label className="intake-field">
                            <span>{t("Jabatan / Divisi", "Position / Division")}</span>
                            <input
                              value={org.role}
                              onChange={(e) => {
                                const next = [...form.organizations];
                                next[idx] = { ...org, role: e.target.value };
                                patch("organizations", next);
                              }}
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Nama Organisasi / Acara & Periode", "Organization / Event & Period")}</span>
                            <input
                              value={org.organization}
                              onChange={(e) => {
                                const next = [...form.organizations];
                                next[idx] = { ...org, organization: e.target.value };
                                patch("organizations", next);
                              }}
                            />
                          </label>
                          <label className="intake-field is-full">
                            <span>{t("Tanggung jawab & skala hasil nyata (jumlah tim, peserta, mitra, konten)", "Responsibilities & measurable scale")}</span>
                            <textarea
                              rows={2}
                              value={org.duties}
                              onChange={(e) => {
                                const next = [...form.organizations];
                                next[idx] = { ...org, duties: e.target.value };
                                patch("organizations", next);
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </fieldset>

                  <fieldset className="intake-card">
                    <legend>{t("H. Program Duta / Ambassador / Asisten / Mentoring (opsional)", "H. Ambassador / Assistant / Mentoring (optional)")}</legend>
                    <div className="intake-grid">
                      <label className="intake-field">
                        <span>{t("Nama program & penyelenggara (Batch)", "Program & organizer (Batch)")}</span>
                        <input
                          value={form.ambassadorProgram}
                          onChange={(e) => patch("ambassadorProgram", e.target.value)}
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Tahun & link bukti/konten", "Year & proof link")}</span>
                        <input
                          value={form.ambassadorYearLink}
                          onChange={(e) => patch("ambassadorYearLink", e.target.value)}
                        />
                      </label>
                      <label className="intake-field is-full">
                        <span>{t("Selektivitas & kontribusi (terpilih dari X pendaftar, membimbing X peserta)", "Selectivity & impact")}</span>
                        <textarea
                          rows={2}
                          value={form.ambassadorImpact}
                          onChange={(e) => patch("ambassadorImpact", e.target.value)}
                        />
                      </label>
                    </div>
                  </fieldset>

                  <fieldset className="intake-card">
                    <legend>{t("I. Prestasi & Penghargaan (opsional)", "I. Awards & Achievements (optional)")}</legend>
                    <label className="intake-field is-full">
                      <span>{t("Format: Peringkat/Juara | Nama Lomba | Penyelenggara & Tingkat | Bulan & Tahun | Link", "Format: Rank | Competition | Organizer & Level | Date | Link")}</span>
                      <textarea
                        rows={3}
                        value={form.achievements}
                        onChange={(e) => patch("achievements", e.target.value)}
                        placeholder={"1. Juara 1 | UI/UX National Competition | Kemendikbud (Nasional) | Nov 2025\n2. ..."}
                      />
                    </label>
                  </fieldset>

                  <fieldset className="intake-card">
                    <legend>{t("J. Publikasi / Karya Ilmiah / HKI (opsional)", "J. Publications / Research / IP (optional)")}</legend>
                    <div className="intake-grid">
                      <label className="intake-field">
                        <span>{t("Peran (Penulis utama / bersama / Pemegang HKI)", "Role")}</span>
                        <input
                          value={form.publicationRole}
                          onChange={(e) => patch("publicationRole", e.target.value)}
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Judul karya / artikel", "Title")}</span>
                        <input
                          value={form.publicationTitle}
                          onChange={(e) => patch("publicationTitle", e.target.value)}
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Nama Jurnal / Konferensi / Penerbit", "Journal / Conference / Publisher")}</span>
                        <input
                          value={form.publicationVenue}
                          onChange={(e) => patch("publicationVenue", e.target.value)}
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Bulan/Tahun & Link DOI / Google Scholar", "Date & DOI / Scholar URL")}</span>
                        <input
                          value={form.publicationLink}
                          onChange={(e) => patch("publicationLink", e.target.value)}
                        />
                      </label>
                    </div>
                  </fieldset>
                </div>
              )}

              {/* STEP 5 (Full Mode): K. Skills, L. Sertifikasi, M. Referensi */}
              {form.mode === "full" && step === 5 && (
                <div className="intake-section-stack">
                  <fieldset className="intake-card">
                    <legend>{t("K. Kemampuan (Skills) & Bahasa", "K. Skills & Languages")}</legend>
                    <div className="intake-grid">
                      <label className="intake-field">
                        <span>{t("Hard skills (keahlian inti sesuai bidang)", "Core hard skills")}</span>
                        <textarea
                          rows={2}
                          value={form.hardSkills}
                          onChange={(e) => patch("hardSkills", e.target.value)}
                          placeholder="Contoh: Wireframing, User Research, Financial Reporting, Digital Ads"
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Software / tools / bahasa pemrograman", "Software / tools / programming languages")}</span>
                        <textarea
                          rows={2}
                          value={form.softwareTools}
                          onChange={(e) => patch("softwareTools", e.target.value)}
                          placeholder="Contoh: Figma, Excel (VLOOKUP, Pivot), React, TypeScript, SQL"
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Soft skills utama (3-5 poin terkuat)", "Top 3-5 soft skills")}</span>
                        <input
                          value={form.softSkills}
                          onChange={(e) => patch("softSkills", e.target.value)}
                          placeholder="Problem solving, kolaborasi lintas tim, manajemen waktu"
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Kemampuan bahasa asing + skor tes (TOEFL/IELTS/JLPT)", "Languages + test scores")}</span>
                        <input
                          value={form.languages}
                          onChange={(e) => patch("languages", e.target.value)}
                          placeholder="Indonesia (Aktif), Inggris (TOEFL ITP 560, 2025)"
                        />
                      </label>
                    </div>
                  </fieldset>

                  <fieldset className="intake-card">
                    <legend>{t("L. Sertifikasi, Lisensi & Pelatihan (opsional)", "L. Certifications & Training (optional)")}</legend>
                    <label className="intake-field is-full">
                      <span>{t("Format: Nama Sertifikat | Lembaga Penyelenggara | Tahun | Link kredensial", "Format: Certificate Name | Issuer | Year | Credential URL")}</span>
                      <textarea
                        rows={3}
                        value={form.certifications}
                        onChange={(e) => patch("certifications", e.target.value)}
                        placeholder={"1. Google UX Design Professional Certificate | Coursera | 2025 | https://...\n2. ..."}
                      />
                    </label>
                  </fieldset>

                  <fieldset className="intake-card">
                    <legend>{t("M. Referensi / Kontak Rekomendasi (opsional)", "M. References (optional)")}</legend>
                    <label className="intake-field is-full">
                      <span>{t("Isi hanya jika diminta lowongan (Nama | Jabatan & Perusahaan | Email/HP)", "Only if requested (Name | Role & Company | Email/Phone)")}</span>
                      <input
                        value={form.references}
                        onChange={(e) => patch("references", e.target.value)}
                      />
                    </label>
                  </fieldset>
                </div>
              )}

              {/* Section N (shown on Quick mode OR Step 5 of Full mode) */}
              {(form.mode === "quick" || step === 5) && (
                <fieldset className="intake-card">
                  <legend>{t("N. Catatan Khusus & Checklist Lampiran", "N. Special Notes & Attachment Checklist")}</legend>
                  <div className="intake-grid">
                    <label className="intake-field is-full">
                      <span>{t("Hal yang wajib ditonjolkan atau tidak perlu dicantumkan", "Things to highlight or exclude")}</span>
                      <textarea
                        rows={2}
                        value={form.specialNotes}
                        onChange={(e) => patch("specialNotes", e.target.value)}
                        placeholder={t(
                          "Misal: Fokuskan pengalaman magang terbaru & proyek UI, atau jelaskan data yang ingin diperbarui dari CV lama.",
                          "e.g. Highlight latest internship & UI projects, or note updates from your old CV.",
                        )}
                      />
                    </label>
                    <label className="intake-field">
                      <span>{t("Target deadline pakai CV", "Target deadline")}</span>
                      <input
                        value={form.deadline}
                        onChange={(e) => patch("deadline", e.target.value)}
                        placeholder={t("Contoh: Besok sore / 2 hari lagi", "e.g. Tomorrow evening / 2 days")}
                      />
                    </label>
                    <div className="intake-field is-full">
                      <span>{t("Lampiran yang akan dikirim via WhatsApp setelah submit:", "Attachments you will send on WhatsApp after submit:")}</span>
                      <div className="intake-check-grid">
                        {ATTACHMENT_OPTIONS.map((opt) => (
                          <label key={opt} className="intake-check-item">
                            <input
                              type="checkbox"
                              checked={form.attachments.includes(opt)}
                              onChange={() => toggleAttachment(opt)}
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                </fieldset>
              )}

              {/* Step / Submit Footer */}
              <div className="intake-submit-bar">
                {form.mode === "full" && step > 1 ? (
                  <button
                    type="button"
                    className="outline"
                    onClick={() => {
                      setErrorMsg("");
                      setStep((s) => Math.max(1, s - 1));
                      window.scrollTo({ top: 180, behavior: "smooth" });
                    }}
                  >
                    <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
                    <span>{t("Langkah Sebelumnya", "Previous Step")}</span>
                  </button>
                ) : (
                  <span className="muted intake-step-counter">
                    {form.mode === "quick"
                      ? t("Mode Isi Cepat · 1 halaman ringkas", "Quick Mode · Single compact page")
                      : t(`Langkah ${step} dari 5`, `Step ${step} of 5`)}
                  </span>
                )}

                {form.mode === "full" && step < 5 ? (
                  <button
                    key="btn-next-step"
                    type="button"
                    className="btn-tactile"
                    onClick={goNextStep}
                  >
                    <span>{t("Lanjut ke Langkah Berikutnya", "Continue to Next Step")}</span>
                    <ArrowRight size={16} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    key="btn-submit-intake"
                    type="submit"
                    className="btn-tactile"
                    disabled={busy}
                  >
                    <Check size={16} strokeWidth={2.4} aria-hidden="true" />
                    <span>
                      {busy
                        ? t("Mengirim & Menyiapkan Kode Lacak...", "Submitting & Creating Tracking Code...")
                        : t("Kirim Data & Dapatkan Kode Lacak", "Submit Data & Get Tracking Code")}
                    </span>
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </section>
    </PublicPageShell>
  );
}
