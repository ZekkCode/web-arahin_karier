"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { MobileMenu } from "./mobile-menu";
import { useForm } from "react-hook-form";
import "@/app/workspace.css";
import {
  Award,
  Briefcase,
  FileText,
  Menu,
  Settings as SettingsIcon,
  ShieldCheck,
  ShoppingBag,
  UserCircle2,
  X,
} from "lucide-react";
import {
  DEFAULT_PUBLIC_CMS,
  mergeServiceConfigFromCms,
  type PublicCmsData,
} from "@/lib/cms";
import {
  buildLocalWorkspaceData,
  clearLocalSession,
  loadLocalCms,
  loadLocalSession,
  saveLocalSession,
  setLocalWorkspaceMode,
} from "@/lib/local-demo-store";
import {
  getConsumedDraftId,
  intentToPath,
  loadPendingIntent,
  markTemplateTokenConsumed,
  parseIntentFromSearch,
  safeInternalPath,
  savePendingIntent,
  type PendingIntent,
  type ServiceProduct,
  type TemplateSlug,
  createIntentToken,
} from "@/lib/intent";
import {
  word,
  tr,
  defaultTemplates,
  newDraft,
  type DocumentData,
  type Draft,
  type Locale,
  type Template,
  type WorkspaceData,
} from "@/lib/model";
import {
  EMPTY_PUBLIC_IMPACT,
  type PublicImpactSummary,
} from "@/lib/impact";
import {
  DEFAULT_SERVICE_CONFIG,
  type ServiceCatalogConfig,
} from "@/lib/service-config";
import {
  cvIntakeToDocumentData,
  SERVICE_PRODUCT_LABELS,
  type StoredCvIntake,
} from "@/lib/cv-intake";
import { TRACKING_STAGES } from "@/lib/vouchers";
import {
  auth,
  DownloadIcon,
  Field,
  GoogleLogoIcon,
  LanguageToggle,
  message,
  Notice,
  workspace,
} from "./common";
import { Landing } from "./landing";
import {
  EditorSkeleton,
  TabSectionSkeleton,
  WorkspaceSkeleton,
} from "./skeleton";
import { TurnstileWidget } from "./turnstile-widget";

const Bank = dynamic(
  () => import("./editor").then((mod) => ({ default: mod.Bank })),
  { ssr: false, loading: () => <TabSectionSkeleton /> },
);
const Editor = dynamic(
  () => import("./editor").then((mod) => ({ default: mod.Editor })),
  { ssr: false, loading: () => <EditorSkeleton /> },
);
const ImpactManager = dynamic(
  () =>
    import("./operations").then((mod) => ({ default: mod.ImpactManager })),
  { ssr: false, loading: () => <TabSectionSkeleton /> },
);
const Orders = dynamic(
  () => import("./operations").then((mod) => ({ default: mod.Orders })),
  { ssr: false, loading: () => <TabSectionSkeleton /> },
);
const Settings = dynamic(
  () => import("./operations").then((mod) => ({ default: mod.Settings })),
  { ssr: false, loading: () => <TabSectionSkeleton /> },
);
const Tracker = dynamic(
  () => import("./operations").then((mod) => ({ default: mod.Tracker })),
  { ssr: false, loading: () => <TabSectionSkeleton /> },
);

type View =
  | "home"
  | "docs"
  | "editor"
  | "bank"
  | "tracker"
  | "orders"
  | "impact"
  | "settings";
const views = {
  docs: ["CV & Surat", "CV & Letters"],
  bank: ["Data Profil", "Profile Data"],
  tracker: ["Lamaran", "Applications"],
  orders: ["Pesanan & Paket", "Orders & Plans"],
  impact: ["Catatan Dampak", "Service Impact"],
  settings: ["Pengaturan", "Settings"],
} as const;

/** Navigasi bawah di HP: label pendek supaya keempatnya selalu terlihat. */
const mobileTabs = [
  { key: "docs", icon: FileText, label: ["Dokumen", "Documents"] },
  { key: "bank", icon: UserCircle2, label: ["Profil", "Profile"] },
  { key: "tracker", icon: Briefcase, label: ["Lamaran", "Applications"] },
  { key: "orders", icon: ShoppingBag, label: ["Pesanan", "Orders"] },
] as const;

function describeIntent(intent: PendingIntent | null, lang: Locale): string {
  if (!intent) return "";
  const t = (id: string, en: string) => tr(lang, id, en);
  if (intent.kind === "template") {
    const tplName =
      defaultTemplates.find((item) => item.slug === intent.template)?.name ??
      "Classic ATS";
    return t(
      `Template pilihan: ${tplName}. Setelah masuk, editor langsung dibuka dengan template ini.`,
      `Selected template: ${tplName}. After signing in, the editor opens directly with this template.`,
    );
  }
  if (intent.kind === "order") {
    const pkgLabel =
      intent.product === "bundle"
        ? t("CV + surat lamaran (mulai Rp15.000)", "CV + cover letter (from Rp15,000)")
        : t("Jasa CV PDF (Rp10.000)", "CV PDF Service (Rp10,000)");
    return t(
      `Paket pilihan: ${pkgLabel}. Setelah masuk, pesananmu langsung siap dilanjutkan.`,
      `Selected package: ${pkgLabel}. After signing in, your order continues automatically.`,
    );
  }
  if (intent.kind === "orders") {
    return t(
      "Masuk untuk melanjutkan pemesanan jasa CV.",
      "Sign in to continue your CV service order.",
    );
  }
  return "";
}

function AuthModal({
  initialMode,
  lang,
  setupMode = false,
  turnstile,
  pendingIntent,
  onLogin,
  onClose,
}: {
  initialMode: "login" | "signup";
  lang: Locale;
  setupMode?: boolean;
  google?: boolean;
  turnstile: string;
  pendingIntent: PendingIntent | null;
  onLogin: () => Promise<void>;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotBusy, setForgotBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [googleBusy, setGoogleBusy] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState(false);
  const [token, setToken] = useState("");
  const [widgetVersion, setWidgetVersion] = useState(0);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const needsTurnstile = !setupMode && Boolean(turnstile);
  const {
    register,
    handleSubmit,
    clearErrors,
    formState: { isSubmitting, errors },
  } = useForm<{ email: string; password: string }>();
  const t = (id: string, en: string) => tr(lang, id, en);
  const intentHint = describeIntent(pendingIntent, lang);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => {
      dialogRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    const vv = window.visualViewport;
    const syncViewport = () => {
      if (vv) setViewportHeight(Math.round(vv.height));
    };
    syncViewport();
    vv?.addEventListener("resize", syncViewport);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = prevOverflow;
      vv?.removeEventListener("resize", syncViewport);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const resolveNextPath = () => {
    if (pendingIntent) return intentToPath(pendingIntent);
    if (typeof window !== "undefined") {
      const nextParam = new URLSearchParams(window.location.search).get("next");
      return safeInternalPath(nextParam) ?? undefined;
    }
    return undefined;
  };

  function switchTab(nextMode: "login" | "signup") {
    setMode(nextMode);
    setForgotMode(false);
    setForgotSent(false);
    setToken("");
    setWidgetVersion((v) => v + 1);
    setStatus("");
    setVerifyNotice(false);
    clearErrors();
  }

  async function submitForgot(event: React.FormEvent) {
    event.preventDefault();
    setStatus("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(forgotEmail.trim())) {
      setStatus(
        t("Masukkan alamat email yang valid.", "Enter a valid email address."),
      );
      return;
    }
    if (needsTurnstile && !token) {
      setStatus(
        t(
          "Tunggu verifikasi keamanan selesai sebelum mengirim.",
          "Wait for security verification before submitting.",
        ),
      );
      return;
    }
    setForgotBusy(true);
    try {
      await auth({ mode: "forgot", email: forgotEmail.trim(), token });
      setForgotSent(true);
      setToken("");
      setWidgetVersion((v) => v + 1);
    } catch (error) {
      setStatus(message(error, lang));
      setToken("");
      setWidgetVersion((v) => v + 1);
    } finally {
      setForgotBusy(false);
    }
  }

  async function submit(values: { email: string; password: string }) {
    setStatus("");
    setVerifyNotice(false);
    if (setupMode) {
      saveLocalSession({
        email: values.email.trim().toLowerCase(),
        role: "user",
        mfaVerified: false,
        signedInAt: new Date().toISOString(),
      });
      setLocalWorkspaceMode(true);
      await onLogin();
      return;
    }
    try {
      const response = await auth<{ verify?: boolean }>({
        mode,
        ...values,
        token,
        next: mode === "signup" ? resolveNextPath() : undefined,
      });
      if (response.verify) {
        setVerifyNotice(true);
        setStatus("");
      } else {
        await onLogin();
      }
    } catch (error) {
      setStatus(message(error, lang));
      setToken("");
      setWidgetVersion((version) => version + 1);
    }
  }

  async function googleLogin() {
    setStatus("");
    setGoogleBusy(true);
    try {
      const next = resolveNextPath();
      const result = await auth<{ url: string }>({ mode: "google", next });
      window.location.assign(result.url);
    } catch (error) {
      setGoogleBusy(false);
      setStatus(message(error, lang));
    }
  }

  return (
    <div
      className="modal-backdrop auth-modal-backdrop"
      style={
        viewportHeight
          ? ({ "--vv-height": `${viewportHeight}px` } as React.CSSProperties)
          : undefined
      }
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        <div className="modal-head auth-modal-head">
          <h2 id="auth-modal-title">
            {mode === "login"
              ? t("Masuk ke akun", "Sign in to your account")
              : t("Daftar akun baru", "Create a new account")}
          </h2>
          <button
            type="button"
            className="quiet modal-close-btn"
            onClick={onClose}
          >
            <X className="line-icon" size={16} strokeWidth={2} aria-hidden="true" />
            {t("Tutup", "Close")}
          </button>
        </div>

        <div
          className="auth-modal-tabs"
          role="tablist"
          aria-label={t("Pilihan akun", "Account options")}
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={
              mode === "login" ? "template-tab active" : "template-tab"
            }
            onClick={() => switchTab("login")}
          >
            {t("Masuk", "Sign in")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signup"}
            className={
              mode === "signup" ? "template-tab active" : "template-tab"
            }
            onClick={() => switchTab("signup")}
          >
            {t("Daftar", "Sign up")}
          </button>
        </div>

        <div className="modal-body auth-modal-body" data-lenis-prevent>
          {intentHint && <Notice>{intentHint}</Notice>}

          {forgotMode ? (
            <div className="auth-verify-box" role="region">
              {forgotSent ? (
                <>
                  <p className="summary-brief-label">
                    {t(
                      "Tautan reset kata sandi terkirim",
                      "Password reset link sent",
                    )}
                  </p>
                  <p className="muted">
                    {t(
                      "Jika email terdaftar, kami telah mengirim tautan untuk mengatur ulang kata sandimu. Cek kotak masuk atau folder spam.",
                      "If that email is registered, we sent a password reset link. Check your inbox or spam folder.",
                    )}
                  </p>
                  <button
                    type="button"
                    className="btn-tactile"
                    onClick={() => switchTab("login")}
                  >
                    {t("Kembali ke Masuk", "Back to Sign in")}
                  </button>
                </>
              ) : (
                <form className="auth-modal-form" onSubmit={submitForgot} noValidate>
                  <p className="muted">
                    {t(
                      "Masukkan email akunmu untuk menerima tautan atur ulang kata sandi.",
                      "Enter your account email to receive a password reset link.",
                    )}
                  </p>
                  <Field label="Email">
                    <input
                      type="email"
                      autoComplete="email"
                      placeholder="nama@email.com"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                    />
                  </Field>
                  {needsTurnstile && (
                    <TurnstileWidget
                      siteKey={turnstile}
                      onToken={setToken}
                      resetKey={widgetVersion}
                      className="auth-turnstile-slot"
                    />
                  )}
                  {status && (
                    <p className="field-error" role="alert">
                      {status}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="btn-tactile auth-submit-btn"
                    disabled={forgotBusy || (needsTurnstile && !token)}
                  >
                    {forgotBusy
                      ? t("Mengirim…", "Sending…")
                      : t("Kirim tautan reset", "Send reset link")}
                  </button>
                  <button
                    type="button"
                    className="quiet"
                    onClick={() => {
                      setForgotMode(false);
                      setStatus("");
                    }}
                  >
                    {t("Kembali ke Masuk", "Back to Sign in")}
                  </button>
                </form>
              )}
            </div>
          ) : verifyNotice ? (
            <div className="auth-verify-box" role="status">
              <p className="summary-brief-label">
                {t(
                  "Cek email untuk verifikasi akun",
                  "Check your email to verify your account",
                )}
              </p>
              <p className="muted">
                {t(
                  "Kami telah mengirim tautan verifikasi ke emailmu. Buka tautan tersebut untuk mengaktifkan akun, lalu kembali dan masuk di sini.",
                  "We sent a verification link to your inbox. Open that link to activate your account, then return here to sign in.",
                )}
              </p>
              <button
                type="button"
                className="btn-tactile"
                onClick={() => switchTab("login")}
              >
                {t(
                  "Saya sudah verifikasi, lanjut Masuk",
                  "I have verified, go to Sign in",
                )}
              </button>
            </div>
          ) : (
            <>
              <div className="auth-oauth-top">
                <button
                  type="button"
                  className="outline auth-google-btn"
                  disabled={googleBusy || isSubmitting}
                  onClick={() => void googleLogin()}
                >
                  <GoogleLogoIcon />
                  <span>
                    {googleBusy
                      ? t("Menghubungkan Google…", "Connecting Google…")
                      : t("Lanjutkan dengan Google", "Continue with Google")}
                  </span>
                </button>
              </div>

              <div className="auth-divider" aria-hidden="true">
                <span>{t("atau dengan email", "or with email")}</span>
              </div>

              <form
                className="auth-modal-form"
                noValidate
                onSubmit={handleSubmit(submit)}
              >
                <Field
                  label="Email"
                  error={
                    errors.email
                      ? t(
                          "Masukkan alamat email yang valid.",
                          "Enter a valid email address.",
                        )
                      : undefined
                  }
                >
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="nama@email.com"
                    required
                    {...register("email", {
                      required: true,
                      pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                    })}
                  />
                </Field>
                <Field
                  label={t("Kata sandi", "Password")}
                  error={
                    errors.password
                      ? t(
                          "Kata sandi minimal 8 karakter.",
                          "Password must be at least 8 characters.",
                        )
                      : undefined
                  }
                >
                  <input
                    type="password"
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    placeholder={t("Minimal 8 karakter", "At least 8 characters")}
                    required
                    minLength={8}
                    maxLength={128}
                    {...register("password", { required: true, minLength: 8 })}
                  />
                </Field>
                {needsTurnstile && (
                  <TurnstileWidget
                    siteKey={turnstile}
                    onToken={setToken}
                    resetKey={widgetVersion}
                    className="auth-turnstile-slot"
                  />
                )}
                {status && (
                  <p className="field-error" role="alert">
                    {status}
                  </p>
                )}
                <button
                  type="submit"
                  className="btn-tactile auth-submit-btn"
                  disabled={
                    googleBusy ||
                    isSubmitting ||
                    Boolean(needsTurnstile && !token)
                  }
                >
                  {isSubmitting
                    ? t("Memproses…", "Working…")
                    : mode === "login"
                      ? t("Masuk", "Sign in")
                      : t("Daftar", "Sign up")}
                </button>
                {mode === "login" && (
                  <button
                    type="button"
                    className="quiet auth-forgot-link"
                    onClick={() => {
                      setForgotMode(true);
                      setForgotSent(false);
                      setStatus("");
                    }}
                  >
                    {t("Lupa kata sandi?", "Forgot password?")}
                  </button>
                )}
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function Mfa({
  lang,
  refresh,
  logout,
}: {
  lang: Locale;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}) {
  const [factor, setFactor] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const t = (id: string, en: string) => tr(lang, id, en);
  useEffect(() => {
    void auth<{ factorId?: string }>({ mode: "mfa-info" })
      .then((result) => {
        setFactor(result.factorId ?? "");
        setReady(true);
      })
      .catch((error) => setStatus(message(error, lang)));
  }, [lang]);
  async function verify() {
    setBusy(true);
    try {
      if (!factor) {
        const result = await auth<{ factorId: string; secret: string }>({
          mode: "mfa-enroll",
        });
        setFactor(result.factorId);
        setSecret(result.secret);
      } else {
        await auth({ mode: "mfa-verify", factorId: factor, code });
        await refresh();
      }
    } catch (error) {
      setStatus(message(error, lang));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="auth-panel">
      <h1>{t("Verifikasi admin", "Verify owner account")}</h1>
      {secret && (
        <p>
          {t(
            "Masukkan kunci ini ke aplikasi autentikator.",
            "Enter this key in your authenticator app.",
          )}{" "}
          <code className="plain-text">{secret}</code>
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void verify();
        }}
      >
        {factor && (
          <Field label={t("Kode autentikator", "Authenticator code")}>
            <input
              required
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
        )}
        <button disabled={!ready || busy}>
          {factor
            ? t("Verifikasi", "Verify")
            : t("Siapkan autentikator", "Set up authenticator")}
        </button>
        <button type="button" className="quiet" onClick={() => void logout()}>
          {t("Keluar", "Sign out")}
        </button>
      </form>
      <Notice>{status}</Notice>
    </section>
  );
}


function Documents({
  lang,
  data,
  open,
  create,
  remove,
  rename,
  duplicate,
  openOrders,
  openClientIntake,
  busy,
}: {
  lang: Locale;
  data: WorkspaceData;
  open: (value: Draft) => void;
  create: (kind: DocumentData["kind"]) => void;
  remove: (id: string) => Promise<void> | void;
  rename: (draft: Draft, title: string) => Promise<boolean>;
  duplicate: (draft: Draft) => void;
  openOrders: () => void;
  openClientIntake: (intake: StoredCvIntake) => void;
  busy: boolean;
}) {
  const t = (id: string, en: string) => tr(lang, id, en);
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | DocumentData["kind"]>(
    "all",
  );
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const normalizedQuery = query.trim().toLowerCase();
  const clientIntakes = data.owner ? (data.clientIntakes ?? []) : [];
  const visibleIntakes = clientIntakes.filter((item) => {
    if (!normalizedQuery) return true;
    return (
      item.data.fullName.toLowerCase().includes(normalizedQuery) ||
      item.tracking_code.toLowerCase().includes(normalizedQuery) ||
      item.data.targetRole.toLowerCase().includes(normalizedQuery)
    );
  });
  const findDraftForIntake = (intake: StoredCvIntake): Draft | undefined => {
    const code = intake.tracking_code.toLowerCase();
    const fullName = intake.data.fullName.trim().toLowerCase();
    return data.documents.find(
      (doc) =>
        doc.data.title.toLowerCase().includes(code) ||
        (fullName.length >= 3 &&
          doc.data.profile.name.trim().toLowerCase() === fullName),
    );
  };
  const visibleDrafts = data.documents.filter((item) => {
    if (kindFilter !== "all" && item.data.kind !== kindFilter) return false;
    if (!normalizedQuery) return true;
    const targetText = item.data.target?.toLowerCase() ?? "";
    const templateText = item.data.template.name.toLowerCase();
    return (
      item.data.title.toLowerCase().includes(normalizedQuery) ||
      targetText.includes(normalizedQuery) ||
      templateText.includes(normalizedQuery)
    );
  });
  const cvCount = data.documents.filter((item) => item.data.kind === "cv").length;
  const letterCount = data.documents.filter(
    (item) => item.data.kind === "letter",
  ).length;
  const free = data.exports.filter((item) => item.is_free);
  const remaining = (kind?: string) =>
    Math.max(
      0,
      data.freeLimit -
        free.filter((item) => !kind || item.snapshot.kind === kind).length,
    );
  const now = new Date().toISOString();
  const planRemaining = data.subscriptions
    .filter((period) => period.starts_at <= now && period.expires_at > now)
    .reduce(
      (total, period) =>
        total +
        Math.max(
          0,
          period.exports -
            data.exports.filter((item) => item.credit_order === period.order_id)
              .length,
        ),
      0,
    );
  return (
    <div className="content">
      <div className="page-heading">
        <div>
          <h1>
            {data.owner
              ? t("Dokumen admin", "Owner documents")
              : t("Dokumen saya", "My documents")}
          </h1>
          {!data.owner && (
            <p className="muted">
              {data.freeSeparate
                ? t(
                    `Sisa gratis: CV ${remaining("cv")} · Surat ${remaining("letter")}`,
                    `Free exports: CV ${remaining("cv")} · Letter ${remaining("letter")}`,
                  )
                : t(
                    `${remaining()} ekspor gratis tersisa`,
                    `${remaining()} free exports remaining`,
                  )}
              {planRemaining > 0
                ? ` · ${t(`Paket aktif: ${planRemaining} PDF`, `Active plan: ${planRemaining} PDF`)}`
                : ""}
            </p>
          )}
        </div>
        <div className="action-row">
          <button type="button" onClick={() => create("cv")}>
            {t("Buat CV", "New CV")}
          </button>
          <button
            type="button"
            className="outline"
            onClick={() => create("letter")}
          >
            {t("Buat surat lamaran", "New cover letter")}
          </button>
        </div>
      </div>
      <div className="ws-ledger" aria-label={t("Ringkasan ruang kerja", "Workspace summary")}>
        <div className="ws-ledger-cell">
          <span className="ws-ledger-label">{t("Total draf", "Total drafts")}</span>
          <div className="ws-ledger-value-row">
            <strong>{data.documents.length}</strong>
            <span className="ws-ledger-sub">
              {cvCount} CV · {letterCount} {t("surat", "letters")}
            </span>
          </div>
        </div>
        <div className="ws-ledger-cell">
          <span className="ws-ledger-label">{t("Ekspor gratis", "Free exports")}</span>
          <div className="ws-ledger-value-row">
            <strong>
              {remaining()}/{data.freeLimit}
            </strong>
            <span className="ws-ledger-sub">{t("tersisa", "remaining")}</span>
          </div>
        </div>
        <div className="ws-ledger-cell">
          <span className="ws-ledger-label">{t("Kuota Pro", "Pro quota")}</span>
          <div className="ws-ledger-value-row">
            <strong>{planRemaining}</strong>
            <button
              type="button"
              className="quiet ws-ledger-link"
              onClick={openOrders}
            >
              {planRemaining > 0
                ? t("Kelola paket", "Manage plan")
                : t("Upgrade", "Upgrade")}
            </button>
          </div>
        </div>
        <div className="ws-ledger-cell">
          <span className="ws-ledger-label">{t("Lamaran & PDF", "Apps & PDFs")}</span>
          <div className="ws-ledger-value-row">
            <strong>{data.applications.length}</strong>
            <span className="ws-ledger-sub">
              {data.exports.length} {t("PDF tersimpan", "PDFs saved")}
            </span>
          </div>
        </div>
      </div>
      {data.owner && clientIntakes.length > 0 && (
        <section className="rows ws-sheet-section ws-client-intakes-section">
          <div className="crud-section-head">
            <div>
              <h2>
                {t(
                  `Antrean CV Klien dari Form Data (${clientIntakes.length})`,
                  `Client CV Queue from Intake Forms (${clientIntakes.length})`,
                )}
              </h2>
              <p className="muted" style={{ margin: "0.12rem 0 0", fontSize: "0.79rem" }}>
                {t(
                  "Klik Buat Draf CV untuk otomatis mengisi seluruh data A-N klien ke Editor, atau Buka Draf CV bila sudah dibuat.",
                  "Click Create CV Draft to auto-fill all A-N client details into the Editor, or Open Draft if ready.",
                )}
              </p>
            </div>
            <Link href="/admin-ak/orders" prefetch={false} className="button outline">
              {t("Kelola Pesanan & /track", "Manage Orders & /track")}
            </Link>
          </div>
          {visibleIntakes.length === 0 ? (
            <p className="empty">
              {t("Tidak ada klien yang cocok dengan pencarian.", "No matching clients.")}
            </p>
          ) : (
            visibleIntakes.map((intake) => {
              const linkedDraft = findDraftForIntake(intake);
              const stageInfo =
                TRACKING_STAGES.find((s) => s.key === intake.stage) ??
                TRACKING_STAGES[0];
              return (
                <div className="row ws-client-intake-row" key={intake.tracking_code}>
                  <div>
                    <div className="ws-client-intake-head">
                      <span className="ws-intake-code">{intake.tracking_code}</span>
                      <strong>{intake.data.fullName}</strong>
                      <span
                        className={
                          intake.stage === "ready"
                            ? "ws-stage-pill is-ready"
                            : "ws-stage-pill"
                        }
                      >
                        {stageInfo.step}. {t(stageInfo.label_id, stageInfo.label_en)}
                      </span>
                    </div>
                    <p className="muted">
                      {SERVICE_PRODUCT_LABELS[intake.data.serviceProduct].id} ·{" "}
                      {intake.data.targetRole} · {intake.data.phone}
                    </p>
                  </div>
                  <div className="action-row">
                    <button
                      type="button"
                      className={linkedDraft ? "outline" : ""}
                      disabled={busy}
                      onClick={() => openClientIntake(intake)}
                    >
                      {linkedDraft
                        ? t("Buka Draf CV", "Open CV Draft")
                        : t("Buat Draf CV", "Create CV Draft")}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}
      <section className="rows ws-sheet-section">
        <div className="crud-section-head">
          <h2>{t("Draf", "Drafts")}</h2>
          {data.documents.length > 0 && (
            <div className="crud-toolbar">
              <div className="filter-pills" role="group" aria-label={t("Filter jenis draf", "Filter draft type")}>
                <button
                  type="button"
                  className={`filter-pill${kindFilter === "all" ? " active" : ""}`}
                  aria-pressed={kindFilter === "all"}
                  onClick={() => setKindFilter("all")}
                >
                  {t(`Semua (${data.documents.length})`, `All (${data.documents.length})`)}
                </button>
                <button
                  type="button"
                  className={`filter-pill${kindFilter === "cv" ? " active" : ""}`}
                  aria-pressed={kindFilter === "cv"}
                  onClick={() => setKindFilter("cv")}
                >
                  CV ({cvCount})
                </button>
                <button
                  type="button"
                  className={`filter-pill${kindFilter === "letter" ? " active" : ""}`}
                  aria-pressed={kindFilter === "letter"}
                  onClick={() => setKindFilter("letter")}
                >
                  {t(`Surat (${letterCount})`, `Letter (${letterCount})`)}
                </button>
              </div>
              <input
                type="search"
                className="crud-search"
                aria-label={t("Cari draf", "Search drafts")}
                placeholder={t("Cari judul, posisi, atau template…", "Search title, role, or template…")}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
          )}
        </div>
        {data.documents.length === 0 && (
          <div className="ws-onboard-box">
            <div className="ws-onboard-head">
              <strong>
                {t(
                  "Belum ada draf CV atau surat lamaran.",
                  "No CV or cover letter drafts yet.",
                )}
              </strong>
              <p className="muted">
                {t(
                  "Buat sendiri gratis (dapat 2 ekspor PDF A4 tanpa watermark) atau serahkan ke tim Arahin Karier.",
                  "Build your own for free (2 watermark-free A4 exports) or let our team craft it for you.",
                )}
              </p>
            </div>
            <div className="action-row ws-onboard-actions">
              <button type="button" onClick={() => create("cv")}>
                {t("Buat CV Gratis", "Create Free CV")}
              </button>
              <button
                type="button"
                className="outline"
                onClick={openOrders}
              >
                {t(
                  "Pesan Jasa Tim (Mulai Rp10rb)",
                  "Order Team Service (From Rp10k)",
                )}
              </button>
            </div>
          </div>
        )}
        {data.documents.length > 0 && visibleDrafts.length === 0 && (
          <p className="empty">
            {t(
              "Tidak ada draf yang cocok dengan filter atau pencarianmu.",
              "No drafts match your current filter or search.",
            )}
          </p>
        )}
        {visibleDrafts.map((item) => (
          <div className="row" key={item.id}>
            <div>
              {renamingId === item.id ? (
                <form
                  className="inline-rename-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void rename(item, renameValue).then((saved) => {
                      if (saved) setRenamingId(null);
                    });
                  }}
                >
                  <input
                    aria-label={t("Judul draf baru", "New draft title")}
                    value={renameValue}
                    maxLength={255}
                    onChange={(event) => setRenameValue(event.target.value)}
                  />
                  <button type="submit">{t("Simpan", "Save")}</button>
                  <button
                    type="button"
                    className="quiet"
                    onClick={() => setRenamingId(null)}
                  >
                    {t("Batal", "Cancel")}
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  className="title-link"
                  onClick={() => open(item)}
                >
                  {item.data.title}
                </button>
              )}
              <p className="muted">
                {item.data.kind === "cv"
                  ? item.data.template.name
                  : t("Surat lamaran", "Cover letter")}{" "}
                · {item.data.language.toUpperCase()}
                {item.data.target ? ` · ${item.data.target}` : ""}
              </p>
            </div>
            <div className="action-row">
              {confirmDeleteId === item.id ? (
                <div className="inline-confirm-row" role="group" aria-label={t("Konfirmasi hapus draf", "Confirm delete draft")}>
                  <span className="muted">
                    {t("Hapus draf ini?", "Delete this draft?")}
                  </span>
                  <button
                    type="button"
                    className="quiet danger"
                    onClick={() => {
                      setConfirmDeleteId(null);
                      void remove(item.id);
                    }}
                  >
                    {t("Ya, hapus", "Yes, delete")}
                  </button>
                  <button
                    type="button"
                    className="quiet"
                    onClick={() => setConfirmDeleteId(null)}
                  >
                    {t("Batal", "Cancel")}
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className="outline"
                    onClick={() => open(item)}
                  >
                    {t("Buka", "Open")}
                  </button>
                  <button
                    type="button"
                    className="quiet"
                    onClick={() => {
                      setConfirmDeleteId(null);
                      setRenamingId(item.id);
                      setRenameValue(item.data.title);
                    }}
                  >
                    {t("Ubah nama", "Rename")}
                  </button>
                  <button
                    type="button"
                    className="quiet"
                    onClick={() => duplicate(item)}
                  >
                    {t("Duplikat", "Duplicate")}
                  </button>
                  <button
                    type="button"
                    className="quiet danger"
                    onClick={() => {
                      setRenamingId(null);
                      setConfirmDeleteId(item.id);
                    }}
                  >
                    {t("Hapus", "Delete")}
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </section>
      {data.owner && clientIntakes.length > 0 && (
        <section className="rows ws-sheet-section ws-client-intakes-section">
          <div className="crud-section-head">
            <div>
              <h2>
                {t(
                  `Antrean CV Klien dari Form Data (${clientIntakes.length})`,
                  `Client CV Queue from Intake Forms (${clientIntakes.length})`,
                )}
              </h2>
              <p className="muted" style={{ margin: "0.12rem 0 0", fontSize: "0.79rem" }}>
                {t(
                  "Klik Buat Draf CV untuk otomatis mengisi seluruh data A-N klien ke Editor, atau Buka Draf CV bila sudah dibuat.",
                  "Click Create CV Draft to auto-fill all A-N client details into the Editor, or Open Draft if ready.",
                )}
              </p>
            </div>
            <Link href="/admin-ak/orders" prefetch={false} className="button outline">
              {t("Kelola Pesanan & /track", "Manage Orders & /track")}
            </Link>
          </div>
          {visibleIntakes.length === 0 ? (
            <p className="empty">
              {t("Tidak ada klien yang cocok dengan pencarian.", "No matching clients.")}
            </p>
          ) : (
            visibleIntakes.map((intake) => {
              const linkedDraft = findDraftForIntake(intake);
              const stageInfo =
                TRACKING_STAGES.find((s) => s.key === intake.stage) ??
                TRACKING_STAGES[0];
              return (
                <div className="row ws-client-intake-row" key={intake.tracking_code}>
                  <div>
                    <div className="ws-client-intake-head">
                      <span className="ws-intake-code">{intake.tracking_code}</span>
                      <strong>{intake.data.fullName}</strong>
                      <span
                        className={
                          intake.stage === "ready"
                            ? "ws-stage-pill is-ready"
                            : "ws-stage-pill"
                        }
                      >
                        {stageInfo.step}. {t(stageInfo.label_id, stageInfo.label_en)}
                      </span>
                    </div>
                    <p className="muted">
                      {SERVICE_PRODUCT_LABELS[intake.data.serviceProduct].id} ·{" "}
                      {intake.data.targetRole} · {intake.data.phone}
                    </p>
                  </div>
                  <div className="action-row">
                    <button
                      type="button"
                      className={linkedDraft ? "outline" : ""}
                      disabled={busy}
                      onClick={() => openClientIntake(intake)}
                    >
                      {linkedDraft
                        ? t("Buka Draf CV", "Open CV Draft")
                        : t("Buat Draf CV", "Create CV Draft")}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}
      <section className="rows ws-sheet-section">
        <h2>{t("PDF tersimpan", "Saved PDFs")}</h2>
        {data.exports.length === 0 && (
          <p className="empty">
            {t(
              "Hasil ekspor akan muncul di sini.",
              "Your PDF exports appear here.",
            )}
          </p>
        )}
        {data.exports.map((item) => (
          <div className="row" key={item.id}>
            <div>
              <strong>{item.snapshot.title}</strong>
              <p className="muted">
                {new Date(item.created_at).toLocaleDateString(lang)}
              </p>
            </div>
            <a className="button outline" href={`/api/exports/${item.id}`}>
              <DownloadIcon />
              {t("Unduh PDF", "Download PDF")}
            </a>
          </div>
        ))}
      </section>
    </div>
  );
}

function resolveTemplateFromCatalog(
  templates: Template[],
  slug: TemplateSlug,
): Template {
  const catalog = templates.filter(
    (item) =>
      item.published &&
      !item.premium &&
      !templates.some(
        (other) => other.slug === item.slug && other.version > item.version,
      ),
  );
  return (
    catalog.find((item) => item.slug === slug) ??
    defaultTemplates.find((item) => item.slug === slug) ??
    catalog[0] ??
    defaultTemplates[0]
  );
}

function replaceUrlClean(path: string) {
  if (typeof window !== "undefined") {
    window.history.replaceState(null, "", path);
  }
}

export function App({
  google,
  turnstile,
  initialLang,
  hasSessionHint = false,
  wantsWorkspace = false,
  setupMode = false,
  serviceConfig = DEFAULT_SERVICE_CONFIG,
  initialImpact = EMPTY_PUBLIC_IMPACT,
  initialCms = DEFAULT_PUBLIC_CMS,
}: {
  google: boolean;
  turnstile: string;
  initialLang: Locale;
  hasSessionHint?: boolean;
  wantsWorkspace?: boolean;
  setupMode?: boolean;
  serviceConfig?: ServiceCatalogConfig;
  initialImpact?: PublicImpactSummary;
  initialCms?: PublicCmsData;
}) {
  const [lang, setLang] = useState<Locale>(initialLang);
  const [view, setView] = useState<View>(wantsWorkspace ? "docs" : "home");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [impactSummary, setImpactSummary] =
    useState<PublicImpactSummary>(initialImpact);
  const [cmsData, setCmsData] = useState<PublicCmsData>(initialCms);
  const [state, setState] = useState<
    "loading" | "guest" | "mfa" | "workspace"
  >(hasSessionHint && wantsWorkspace ? "loading" : "guest");
  const [signedInHint, setSignedInHint] = useState(
    hasSessionHint && !setupMode,
  );

  useEffect(() => {
    if (!setupMode) return;
    const raf = window.requestAnimationFrame(() => {
      setCmsData(loadLocalCms(initialCms));
    });
    return () => window.cancelAnimationFrame(raf);
  }, [setupMode, initialCms]);

  const effectiveServiceConfig = setupMode
    ? mergeServiceConfigFromCms(serviceConfig, cmsData)
    : serviceConfig;
  const [authModal, setAuthModal] = useState<"login" | "signup" | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingIntent, setPendingIntent] = useState<PendingIntent | null>(null);
  const [orderPreset, setOrderPreset] = useState<{
    product: ServiceProduct;
    language: Locale;
    seq: number;
  } | null>(null);
  const flush = useRef<(() => Promise<unknown>) | null>(null);
  const langRef = useRef(initialLang);
  const pendingIntentRef = useRef<PendingIntent | null>(null);
  const consumingTokenRef = useRef<string | null>(null);
  const authTriggerRef = useRef<HTMLElement | null>(null);
  const t = (id: string, en: string) => tr(lang, id, en);
  const brand = "Arahin Karier";

  const refreshImpact = useCallback(async () => {
    try {
      const response = await fetch("/api/impact", { cache: "no-store" });
      if (!response.ok) return;
      const payload = (await response.json()) as PublicImpactSummary;
      if (payload && typeof payload.helpedApplicants === "number") {
        setImpactSummary(payload);
      }
    } catch {
      // keep previous summary
    }
  }, []);

  const updatePendingIntent = useCallback((intent: PendingIntent | null) => {
    pendingIntentRef.current = intent;
    setPendingIntent(intent);
    savePendingIntent(intent);
  }, []);

  const openAuthModal = useCallback(
    (mode: "login" | "signup", trigger?: HTMLElement | null) => {
      authTriggerRef.current =
        trigger ?? (document.activeElement as HTMLElement | null);
      setAuthModal(mode);
    },
    [],
  );

  const closeAuthModal = useCallback(
    (restoreFocus = true) => {
      setAuthModal(null);
      updatePendingIntent(null);
      replaceUrlClean("/");
      if (restoreFocus) {
        requestAnimationFrame(() => {
          authTriggerRef.current?.focus();
        });
      }
    },
    [updatePendingIntent],
  );

  const refresh = useCallback(async () => {
    if (setupMode) {
      const localSess = loadLocalSession();
      if (localSess) {
        setLocalWorkspaceMode(true);
        const localWs = buildLocalWorkspaceData(localSess, langRef.current);
        setData(localWs);
        return localWs;
      }
      setLocalWorkspaceMode(false);
    }
    const fresh = await workspace<WorkspaceData>();
    setData(fresh);
    return fresh;
  }, [setupMode]);
  const refreshVoid = useCallback(async () => {
    await refresh();
  }, [refresh]);

  const applyAuthenticatedIntent = useCallback(
    async (intent: PendingIntent, ws: WorkspaceData) => {
      if (intent.kind === "template") {
        const dedupeKey = intent.token
          ? `tok:${intent.token}`
          : `tpl:${intent.template}`;
        const existingId = getConsumedDraftId(dedupeKey);
        if (existingId) {
          const existing = ws.documents.find((item) => item.id === existingId);
          if (existing) {
            updatePendingIntent(null);
            setDraft(existing);
            setView("editor");
            setStatus("");
            replaceUrlClean(`/?draft=${existing.id}`);
            return;
          }
        }
        if (consumingTokenRef.current === dedupeKey) return;
        consumingTokenRef.current = dedupeKey;
        try {
          const next = newDraft("cv", langRef.current, ws.profile);
          next.template = resolveTemplateFromCatalog(
            ws.templates,
            intent.template,
          );
          const saved = await workspace<Draft>({ op: "save", data: next });
          markTemplateTokenConsumed(dedupeKey, saved.id);
          updatePendingIntent(null);
          await refresh();
          setDraft(saved);
          setView("editor");
          setStatus("");
          replaceUrlClean(`/?draft=${saved.id}`);
        } finally {
          consumingTokenRef.current = null;
        }
        return;
      }

      if (intent.kind === "order") {
        updatePendingIntent(null);
        setOrderPreset({
          product: intent.product,
          language: intent.language,
          seq: Date.now(),
        });
        setView("orders");
        setStatus("");
        replaceUrlClean("/");
        return;
      }

      if (intent.kind === "orders") {
        updatePendingIntent(null);
        setView("orders");
        setStatus("");
        replaceUrlClean("/");
        return;
      }

      updatePendingIntent(null);
      setView("docs");
      setStatus("");
      replaceUrlClean("/");
    },
    [refresh, updatePendingIntent],
  );

  const connect = useCallback(async (force = false) => {
    const params =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : null;
    const urlIntent = params
      ? parseIntentFromSearch(params, langRef.current)
      : null;
    const storedIntent = loadPendingIntent(langRef.current);
    const activeIntent = urlIntent ?? pendingIntentRef.current ?? storedIntent;
    if (activeIntent && activeIntent !== pendingIntentRef.current) {
      updatePendingIntent(activeIntent);
    }

    if (setupMode) {
      const localSess = loadLocalSession();
      if (localSess) {
        setLocalWorkspaceMode(true);
        const ws = buildLocalWorkspaceData(localSess, langRef.current);
        setData(ws);
        setAuthModal(null);
        setState("workspace");
        setStatus("");
        if (activeIntent) {
          await applyAuthenticatedIntent(activeIntent, ws);
          return;
        }
        const rawViewParam = params?.get("view");
        const viewParam = rawViewParam === "documents" ? "docs" : rawViewParam;
        if (
          viewParam === "docs" ||
          viewParam === "bank" ||
          viewParam === "tracker" ||
          viewParam === "orders" ||
          viewParam === "impact" ||
          viewParam === "settings"
        ) {
          setView(viewParam);
          return;
        }
        if (force) {
          setView("docs");
          replaceUrlClean("/?view=docs");
          return;
        }
        setView("home");
        return;
      }
      setLocalWorkspaceMode(false);
    }

    if (!force && !hasSessionHint) {
      const wantsLogin = params?.get("login") === "1";
      const wantsSignup = params?.get("signup") === "1";
      const authError = params?.get("auth") === "error";
      setState("guest");
      if (wantsLogin || wantsSignup) {
        setAuthModal(wantsSignup ? "signup" : "login");
      }
      if (authError) {
        setStatus(
          tr(
            langRef.current,
            "Login belum selesai atau dibatalkan. Silakan coba masuk lagi.",
            "Sign-in was cancelled or failed. Please try signing in again.",
          ),
        );
        replaceUrlClean("/");
      }
      return;
    }

    const rawViewParam = params?.get("view");
    const viewParam = rawViewParam === "documents" ? "docs" : rawViewParam;
    const draftParam = params?.get("draft");
    const intakeParam = params?.get("intake")?.trim().toUpperCase() || "";
    const nextParam = safeInternalPath(params?.get("next"));
    const needsWorkspaceNow =
      force ||
      wantsWorkspace ||
      Boolean(
        activeIntent ||
          draftParam ||
          intakeParam ||
          (nextParam && nextParam !== "/") ||
          (viewParam && viewParam !== "home"),
      );

    // Lazy-load workspace: when a signed-in user visits plain "/", render Landing
    // immediately without firing GET /api/workspace until they actually enter Workspace.
    if (!needsWorkspaceNow && hasSessionHint) {
      setSignedInHint(true);
      setState("guest");
      return;
    }

    try {
      const ws = await refresh();
      const next = nextParam;
      if (next && next !== "/") {
        window.location.assign(next);
        return;
      }
      setAuthModal(null);
      setSignedInHint(true);
      setState("workspace");
      setStatus("");

      if (activeIntent) {
        await applyAuthenticatedIntent(activeIntent, ws);
        return;
      }

      if (intakeParam && ws.owner && ws.clientIntakes?.length) {
        const matchedIntake = ws.clientIntakes.find(
          (item) => item.tracking_code.toUpperCase() === intakeParam,
        );
        if (matchedIntake) {
          const existingDraft = ws.documents.find(
            (doc) =>
              doc.data.title.toUpperCase().includes(intakeParam) ||
              (matchedIntake.data.fullName.trim().length >= 3 &&
                doc.data.profile.name.trim().toLowerCase() ===
                  matchedIntake.data.fullName.trim().toLowerCase()),
          );
          if (existingDraft) {
            setDraft(existingDraft);
            setView("editor");
            replaceUrlClean("/?view=docs");
            return;
          }
          const tpl = resolveTemplateFromCatalog(ws.templates, "classic");
          const generated = cvIntakeToDocumentData(matchedIntake, tpl);
          const saved = await workspace<Draft>({ op: "save", data: generated });
          await refresh();
          setDraft(saved);
          setView("editor");
          replaceUrlClean("/?view=docs");
          return;
        }
      }

      if (draftParam) {
        const match = ws.documents.find((item) => item.id === draftParam);
        if (match) {
          setDraft(match);
          setView("editor");
          return;
        }
        replaceUrlClean("/");
      }

      if (
        viewParam === "docs" ||
        viewParam === "bank" ||
        viewParam === "tracker" ||
        viewParam === "orders" ||
        (viewParam === "impact" && ws.owner) ||
        (viewParam === "settings" && ws.owner)
      ) {
        setView(viewParam);
        return;
      }

      if (force) {
        setView("docs");
        replaceUrlClean("/?view=docs");
        return;
      }

      setView("home");
    } catch (error) {
      if (error instanceof Error && error.message === "MFA_REQUIRED") {
        setAuthModal(null);
        setSignedInHint(false);
        setState("mfa");
        return;
      }
      const wantsLogin = params?.get("login") === "1";
      const wantsSignup = params?.get("signup") === "1";
      const authError = params?.get("auth") === "error";
      setSignedInHint(false);
      setState("guest");
      if (wantsLogin || wantsSignup || (force && error instanceof Error && error.message === "SIGN_IN")) {
        setAuthModal(wantsSignup ? "signup" : "login");
      }
      if (error instanceof Error && error.message === "SIGN_IN") {
        if (authError) {
          setStatus(
            tr(
              langRef.current,
              "Login belum selesai atau dibatalkan. Silakan coba masuk lagi.",
              "Sign-in was cancelled or failed. Please try signing in again.",
            ),
          );
          replaceUrlClean("/");
        }
        return;
      }
      if (!(error instanceof Error && error.message === "SETUP"))
        setStatus(message(error, langRef.current));
    }
  }, [applyAuthenticatedIntent, hasSessionHint, refresh, setupMode, updatePendingIntent, wantsWorkspace]);
  useEffect(() => {
    const frame = window.setTimeout(() => void connect(), 0);
    return () => window.clearTimeout(frame);
  }, [connect]);
  function chooseLanguage(value: Locale) {
    langRef.current = value;
    setLang(value);
    document.documentElement.lang = value;
    document.title = brand;
    document.cookie = `arahin_locale=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }
  async function logout() {
    try {
      if (flush.current) await flush.current();
      if (setupMode) {
        clearLocalSession();
        setLocalWorkspaceMode(false);
      } else {
        await auth({ mode: "logout" });
      }
      updatePendingIntent(null);
      setOrderPreset(null);
      setData(null);
      setDraft(null);
      setSignedInHint(false);
      setView("docs");
      setStatus("");
      setState("guest");
      replaceUrlClean("/");
    } catch (error) {
      setStatus(message(error, lang));
    }
  }
  function open(item: Draft) {
    setDraft(item);
    setView("editor");
    setStatus("");
  }
  async function navigate(value: View) {
    if (value === view) return;
    try {
      if (flush.current) await flush.current();
      if (view === "editor") await refresh();
      if (value === "home") {
        replaceUrlClean("/");
      } else if (value !== "editor") {
        replaceUrlClean(`/?view=${value}`);
      }
      setStatus("");
      setView(value);
    } catch (error) {
      setStatus(message(error, lang));
    }
  }
  async function handleLandingIntent(
    intent: PendingIntent,
    trigger?: HTMLElement | null,
  ) {
    if (state === "workspace" && data) {
      try {
        await applyAuthenticatedIntent(intent, data);
      } catch (error) {
        setStatus(message(error, lang));
      }
      return;
    }
    if (signedInHint && !setupMode) {
      updatePendingIntent(intent);
      setState("loading");
      await connect(true);
      return;
    }
    updatePendingIntent(intent);
    replaceUrlClean(intentToPath(intent));
    openAuthModal("login", trigger);
  }
  async function mutate(job: () => Promise<void>) {
    setBusy(true);
    setStatus("");
    try {
      await job();
    } catch (error) {
      setStatus(message(error, lang));
    } finally {
      setBusy(false);
    }
  }
  async function create(
    kind: DocumentData["kind"],
    source?: Draft,
    templateSlug: TemplateSlug = "classic",
  ) {
    if (!data || busy) return;
    await mutate(async () => {
      const next = source
        ? {
            ...source.data,
            title: `${source.data.title.slice(0, 230)} · ${t("Salinan", "Copy")}`,
          }
        : newDraft(kind, lang, data.profile);
      if (!source && kind === "cv") {
        next.template = resolveTemplateFromCatalog(data.templates, templateSlug);
      }
      const saved = await workspace<Draft>({ op: "save", data: next });
      await refresh();
      open(saved);
    });
  }
  async function openOrCreateClientIntake(intake: StoredCvIntake) {
    if (!data || busy) return;
    const code = intake.tracking_code.toLowerCase();
    const fullName = intake.data.fullName.trim().toLowerCase();
    const existing = data.documents.find(
      (doc) =>
        doc.data.title.toLowerCase().includes(code) ||
        (fullName.length >= 3 &&
          doc.data.profile.name.trim().toLowerCase() === fullName),
    );
    if (existing) {
      open(existing);
      return;
    }
    await mutate(async () => {
      const tpl = resolveTemplateFromCatalog(data.templates, "classic");
      const generated = cvIntakeToDocumentData(intake, tpl);
      const saved = await workspace<Draft>({ op: "save", data: generated });
      await refresh();
      open(saved);
    });
  }
  async function rename(item: Draft, nextTitle: string): Promise<boolean> {
    const trimmed = nextTitle.trim();
    if (!trimmed || busy) return false;
    if (trimmed === item.data.title) return true;
    let ok = false;
    await mutate(async () => {
      await workspace({
        op: "rename",
        id: item.id,
        revision: item.revision,
        title: trimmed,
      });
      await refresh();
      ok = true;
    });
    return ok;
  }
  async function remove(id: string) {
    if (busy) return;
    await mutate(async () => {
      await workspace({ op: "delete", id });
      await refresh();
    });
  }
  const registerFlush = useCallback(
    (callback: (() => Promise<unknown>) | null) => {
      flush.current = callback;
    },
    [],
  );
  const showingLanding =
    state === "guest" || (state === "workspace" && view === "home");
  return (
    <>
      <header className="site-header has-mobile-menu">
        {state === "workspace" ? (
          <button
            type="button"
            className="wordmark has-logo"
            aria-label={brand}
            onClick={() => void navigate("home")}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/branding/logo-main.webp"
              alt={brand}
              width={120}
              height={31}
              className="brand-wordmark-img"
            />
          </button>
        ) : (
          <button
            type="button"
            className="wordmark has-logo"
            aria-label={brand}
            onClick={() => {
              updatePendingIntent(null);
              replaceUrlClean("/");
              setState("guest");
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/branding/logo-main.webp"
              alt={brand}
              width={120}
              height={31}
              className="brand-wordmark-img"
            />
          </button>
        )}
        <div className="header-actions">
          {showingLanding && (
            <nav
              className="public-nav"
              aria-label={t("Navigasi utama", "Primary navigation")}
            >
              <a href="#template">{t("Template", "Templates")}</a>
              <Link href="/pricing" prefetch={false}>{t("Harga", "Pricing")}</Link>
              <a href="#services">{t("Jasa CV", "CV Service")}</a>
              <Link href="/order-form" prefetch={false}>{t("Form Pesanan", "Order Form")}</Link>
              <Link href="/track" prefetch={false}>{t("Lacak Order", "Track Order")}</Link>
            </nav>
          )}
          <LanguageToggle lang={lang} onChange={chooseLanguage} />
          {state === "workspace" || signedInHint ? (
            <>
              <button
                type="button"
                className={
                  state !== "workspace" || view === "home"
                    ? "header-signup-btn"
                    : "quiet"
                }
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (state !== "workspace") {
                    setState("loading");
                    void connect(true);
                    return;
                  }
                  void navigate(view === "home" ? "docs" : "home");
                }}
              >
                {state !== "workspace" || view === "home"
                  ? t("Ruang kerja", "Workspace")
                  : t("Beranda", "Home")}
              </button>
              <button
                type="button"
                className="quiet"
                onClick={() => void logout()}
              >
                {t("Keluar", "Sign out")}
              </button>
            </>
          ) : (
            state === "guest" && (
              <>
                <button
                  type="button"
                  className="outline"
                  onClick={(event) => {
                    updatePendingIntent({ kind: "docs" });
                    openAuthModal("login", event.currentTarget);
                  }}
                >
                  {t("Masuk", "Sign in")}
                </button>
                <button
                  type="button"
                  className="header-signup-btn"
                  onClick={(event) => {
                    updatePendingIntent({ kind: "docs" });
                    openAuthModal("signup", event.currentTarget);
                  }}
                >
                  {t("Daftar", "Sign up")}
                </button>
              </>
            )
          )}
          {(showingLanding || state === "workspace") && (
            <button
              type="button"
              className="mobile-nav-toggle"
              aria-expanded={mobileMenuOpen}
              aria-label={
                mobileMenuOpen
                  ? t("Tutup menu", "Close menu")
                  : t("Buka menu", "Open menu")
              }
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              {mobileMenuOpen ? (
                <X size={20} strokeWidth={2.2} aria-hidden="true" />
              ) : (
                <Menu size={20} strokeWidth={2.2} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
        {mobileMenuOpen && (showingLanding || state === "workspace") && (
          <MobileMenu
            lang={lang}
            onLangChange={chooseLanguage}
            onClose={() => setMobileMenuOpen(false)}
            showLinks={showingLanding}
            onStartEditor={() =>
              void handleLandingIntent({
                kind: "template",
                template: "classic",
                token: createIntentToken(),
              })
            }
            account={
              state === "workspace" || signedInHint ? (
                <>
                  {!showingLanding && (
                    <button
                      type="button"
                      className="outline"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        void navigate("home");
                      }}
                    >
                      {t("Beranda", "Home")}
                    </button>
                  )}
                  {data?.owner && (
                    <Link href="/admin-ak" className="button outline">
                      {t("Admin", "Admin")}
                    </Link>
                  )}
                  <button
                    type="button"
                    className="outline"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void logout();
                    }}
                  >
                    {t("Keluar", "Sign out")}
                  </button>
                  {showingLanding && (
                    <button
                      type="button"
                      className="header-signup-btn"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        if (state !== "workspace") {
                          setState("loading");
                          void connect(true);
                          return;
                        }
                        void navigate("docs");
                      }}
                    >
                      {t("Ruang kerja", "Workspace")}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="outline"
                    onClick={(event) => {
                      setMobileMenuOpen(false);
                      updatePendingIntent({ kind: "docs" });
                      openAuthModal("login", event.currentTarget);
                    }}
                  >
                    {t("Masuk", "Sign in")}
                  </button>
                  <button
                    type="button"
                    className="header-signup-btn"
                    onClick={(event) => {
                      setMobileMenuOpen(false);
                      updatePendingIntent({ kind: "docs" });
                      openAuthModal("signup", event.currentTarget);
                    }}
                  >
                    {t("Daftar gratis", "Sign up free")}
                  </button>
                </>
              )
            }
          />
        )}
      </header>
      {state === "loading" && (
        <main>
          <WorkspaceSkeleton />
        </main>
      )}
      {state === "guest" && (
        <Landing
          lang={lang}
          status={status}
          signedIn={signedInHint}
          serviceConfig={effectiveServiceConfig}
          impact={impactSummary}
          cms={cmsData}
          onIntent={(intent, trigger) => void handleLandingIntent(intent, trigger)}
        />
      )}
      {state === "guest" && authModal && (
        <AuthModal
          key={authModal}
          initialMode={authModal}
          lang={lang}
          setupMode={setupMode}
          google={google}
          turnstile={turnstile}
          pendingIntent={pendingIntent}
          onLogin={() => connect(true)}
          onClose={() => closeAuthModal(true)}
        />
      )}
      {state === "mfa" && (
        <main>
          <Mfa lang={lang} refresh={() => connect(true)} logout={logout} />
        </main>
      )}
      {state === "workspace" && data && view === "home" && (
        <Landing
          lang={lang}
          status={status}
          signedIn
          serviceConfig={{
            ...effectiveServiceConfig,
            prices: data.servicePrices ?? effectiveServiceConfig.prices,
            estimate: data.serviceEstimate || effectiveServiceConfig.estimate,
          }}
          impact={impactSummary}
          cms={cmsData}
          onIntent={(intent, trigger) => void handleLandingIntent(intent, trigger)}
        />
      )}
      {state === "workspace" && data && view !== "home" && (
        <div className="workspace-shell">
          <aside className="sidebar">
            <div className="sidebar-stack">
              {setupMode && (
                <div className="ws-local-pill">
                  {t("Mode Demo Lokal (useState)", "Local Demo Mode (useState)")}
                </div>
              )}
              <nav aria-label={t("CV dan lamaran", "CV and applications")}>
                <p className="sidebar-heading">
                  {t("CV & Lamaran", "CV & Jobs")}
                </p>
                {(["docs", "bank", "tracker"] as const).map((key) => {
                  const Icon =
                    key === "docs"
                      ? FileText
                      : key === "bank"
                        ? UserCircle2
                        : Briefcase;
                  return (
                    <button
                      type="button"
                      key={key}
                      className={
                        view === key || (key === "docs" && view === "editor")
                          ? "nav-current"
                          : ""
                      }
                      aria-current={view === key ? "page" : undefined}
                      onClick={() => void navigate(key)}
                    >
                      <Icon size={15} strokeWidth={1.9} aria-hidden="true" />
                      <span>{word(lang, views[key])}</span>
                    </button>
                  );
                })}
              </nav>
              <nav aria-label={t("Layanan dan paket", "Services and plans")}>
                <p className="sidebar-heading">
                  {t("Layanan", "Services")}
                </p>
                <button
                  type="button"
                  className={view === "orders" ? "nav-current" : ""}
                  aria-current={view === "orders" ? "page" : undefined}
                  onClick={() => void navigate("orders")}
                >
                  <ShoppingBag size={15} strokeWidth={1.9} aria-hidden="true" />
                  <span>{word(lang, views.orders)}</span>
                </button>
              </nav>
              {data.owner && (
                <nav aria-label="Admin">
                  <p className="sidebar-heading">Admin</p>
                  <Link href="/admin-ak" prefetch={false} className="sidebar-nav-link">
                    <ShieldCheck size={15} strokeWidth={1.9} aria-hidden="true" />
                    <span>{t("Panel Admin", "Admin Panel")}</span>
                  </Link>
                  <Link href="/admin-ak/cv" prefetch={false} className="sidebar-nav-link">
                    <FileText size={15} strokeWidth={1.9} aria-hidden="true" />
                    <span>{t("CV Pribadi", "My CV")}</span>
                  </Link>
                  <button
                    type="button"
                    className={view === "impact" ? "nav-current" : ""}
                    aria-current={view === "impact" ? "page" : undefined}
                    onClick={() => void navigate("impact")}
                  >
                    <Award size={15} strokeWidth={1.9} aria-hidden="true" />
                    <span>{word(lang, views.impact)}</span>
                  </button>
                  <button
                    type="button"
                    className={view === "settings" ? "nav-current" : ""}
                    aria-current={view === "settings" ? "page" : undefined}
                    onClick={() => void navigate("settings")}
                  >
                    <SettingsIcon size={15} strokeWidth={1.9} aria-hidden="true" />
                    <span>{word(lang, views.settings)}</span>
                  </button>
                </nav>
              )}
            </div>
            <div className="sidebar-account-card">
              <span className="sidebar-account-label">
                {t("Akun aktif", "Signed in")}
              </span>
              <p className="sidebar-account" title={data.email}>
                {data.email}
              </p>
            </div>
          </aside>
          <main className="workspace-main">
            {view !== "editor" && (
              <nav
                className="workspace-mobile-nav"
                aria-label={t("Navigasi ruang kerja mobile", "Mobile workspace navigation")}
              >
                {mobileTabs.map(({ key, icon: Icon, label }) => (
                  <button
                    key={key}
                    type="button"
                    className={view === key ? "ws-mob-tab is-active" : "ws-mob-tab"}
                    aria-current={view === key ? "page" : undefined}
                    onClick={() => void navigate(key)}
                  >
                    <Icon size={21} strokeWidth={1.9} aria-hidden="true" />
                    <span>{word(lang, label)}</span>
                  </button>
                ))}
              </nav>
            )}
            <Notice>{status}</Notice>
            {view === "docs" && (
              <Documents
                lang={lang}
                data={data}
                open={open}
                create={(kind) => void create(kind)}
                duplicate={(item) => void create(item.data.kind, item)}
                rename={(item, title) => rename(item, title)}
                remove={(id) => remove(id)}
                openOrders={() => void navigate("orders")}
                openClientIntake={(intake) => void openOrCreateClientIntake(intake)}
                busy={busy}
              />
            )}
            {view === "editor" && draft && (
              <Editor
                key={draft.id}
                initial={draft}
                lang={lang}
                templates={data.templates}
                ai={data.ai}
                bank={data.profile}
                fonts={data.fonts}
                refresh={refreshVoid}
                onDraft={open}
                onBack={() => void navigate("docs")}
                registerFlush={registerFlush}
              />
            )}
            {view === "bank" && (
              <Bank lang={lang} value={data.profile} onSaved={refreshVoid} />
            )}
            {view === "tracker" && (
              <Tracker
                lang={lang}
                data={data}
                refresh={refreshVoid}
                openDraft={open}
              />
            )}
            {view === "orders" && (
              <Orders
                lang={lang}
                data={data}
                refresh={refreshVoid}
                preset={orderPreset}
                registerFlush={registerFlush}
              />
            )}
            {view === "impact" && data.owner && (
              <ImpactManager
                lang={lang}
                data={data}
                refresh={async () => {
                  await refresh();
                  await refreshImpact();
                }}
              />
            )}
            {view === "settings" && data.owner && (
              <Settings lang={lang} data={data} refresh={refreshVoid} />
            )}
          </main>
        </div>
      )}
    </>
  );
}
