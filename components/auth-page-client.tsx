"use client";

import Link from "next/link";
import Script from "next/script";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Check, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { saveLocalSession } from "@/lib/local-demo-store";
import { tr, type Locale } from "@/lib/model";
import {
  auth,
  GoogleLogoIcon,
  LanguageToggle,
  message,
  Notice,
} from "./common";

type AuthMode = "login" | "signup" | "forgot";

type Turnstile = {
  render: (
    node: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
    },
  ) => string;
  remove: (id: string) => void;
};

const getTurnstile = () =>
  (window as unknown as { turnstile?: Turnstile }).turnstile;

export function AuthPageClient({
  mode,
  initialLang,
  nextPath,
  setupMode,
  googleEnabled,
  turnstileSiteKey,
}: {
  mode: AuthMode;
  initialLang: Locale;
  nextPath?: string;
  setupMode: boolean;
  googleEnabled: boolean;
  turnstileSiteKey: string;
}) {
  const [lang, setLang] = useState<Locale>(initialLang);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [hp, setHp] = useState("");
  const [turnstileLoaded, setTurnstileLoaded] = useState(false);
  const [widgetKey, setWidgetKey] = useState(0);
  const turnstileRef = useRef<HTMLDivElement>(null);

  const t = (id: string, en: string) => tr(lang, id, en);
  const nextQuery = nextPath ? `?next=${encodeURIComponent(nextPath)}` : "";

  function switchLang(next: Locale) {
    setLang(next);
    document.cookie = `arahin_locale=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = next;
  }

  useEffect(() => {
    const api = getTurnstile();
    const el = turnstileRef.current;
    if (
      setupMode ||
      !turnstileLoaded ||
      !api ||
      !el ||
      mode !== "signup" ||
      !turnstileSiteKey
    ) {
      return;
    }
    const id = api.render(el, {
      sitekey: turnstileSiteKey,
      callback: setTurnstileToken,
      "expired-callback": () => setTurnstileToken(""),
    });
    return () => api.remove(id);
  }, [setupMode, turnstileLoaded, turnstileSiteKey, mode, widgetKey]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg(
        t("Masukkan alamat email yang valid.", "Enter a valid email address."),
      );
      return;
    }

    if (mode !== "forgot" && password.length < 8) {
      setErrorMsg(
        t("Kata sandi minimal 8 karakter.", "Password must be at least 8 characters."),
      );
      return;
    }

    if (mode === "signup" && confirmPassword !== password) {
      setErrorMsg(
        t("Konfirmasi kata sandi tidak cocok.", "Password confirmation does not match."),
      );
      return;
    }

    setBusy(true);
    try {
      // Local interactive useState/localStorage flow when Supabase cloud DB is not connected
      if (setupMode) {
        if (mode === "forgot") {
          setSuccessMsg(
            t(
              `Mode lokal aktif: tautan reset untuk ${cleanEmail} disimulasikan terkirim. Anda bisa langsung mencoba halaman /reset-password.`,
              `Local mode active: password reset link for ${cleanEmail} simulated. You can preview /reset-password directly.`,
            ),
          );
          return;
        }
        saveLocalSession({
          email: cleanEmail,
          role: "user",
          mfaVerified: false,
          signedInAt: new Date().toISOString(),
        });
        window.location.assign(nextPath || "/?view=docs");
        return;
      }

      if (mode === "forgot") {
        await auth({ mode: "forgot", email: cleanEmail });
        setSuccessMsg(
          t(
            "Jika email terdaftar, tautan reset kata sandi telah dikirim. Periksa kotak masuk atau folder spam.",
            "If this email is registered, a password reset link has been sent. Check your inbox or spam folder.",
          ),
        );
        return;
      }

      const response = await auth<{ verify?: boolean }>({
        mode,
        email: cleanEmail,
        password,
        token: turnstileToken,
        hp: mode === "signup" ? hp : undefined,
        next: nextPath,
      });

      if (response.verify) {
        setSuccessMsg(
          t(
            "Akun berhasil dibuat. Periksa kotak masuk email untuk verifikasi sebelum masuk.",
            "Account created. Check your inbox to verify your email before signing in.",
          ),
        );
      } else {
        window.location.assign(nextPath || "/?view=docs");
      }
    } catch (error) {
      setErrorMsg(message(error, lang));
      setTurnstileToken("");
      setWidgetKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  async function onGoogle() {
    setErrorMsg("");
    setGoogleBusy(true);
    try {
      if (setupMode) {
        saveLocalSession({
          email: "demo.user@arahinkarier.local",
          role: "user",
          mfaVerified: false,
          signedInAt: new Date().toISOString(),
        });
        window.location.assign(nextPath || "/?view=docs");
        return;
      }
      const res = await auth<{ url: string }>({ mode: "google", next: nextPath });
      window.location.assign(res.url);
    } catch (error) {
      setGoogleBusy(false);
      setErrorMsg(message(error, lang));
    }
  }

  const heading =
    mode === "signup"
      ? t("Buat akun Arahin Karier", "Create your Arahin Karier account")
      : mode === "forgot"
        ? t("Atur ulang kata sandi", "Reset your password")
        : t("Masuk ke ruang kerjamu", "Sign in to your workspace");

  const subtext =
    mode === "signup"
      ? t(
          "Dapatkan 2 ekspor PDF ATS gratis tanpa watermark, Bank Profil, dan Pelacak Lamaran.",
          "Get 2 free watermark-free ATS PDF exports, Profile Bank, and Application Tracker.",
        )
      : mode === "forgot"
        ? t(
            "Masukkan email akunmu dan kami kirimkan tautan aman untuk membuat kata sandi baru.",
            "Enter your account email and we will send a secure link to choose a new password.",
          )
        : t(
            "Lanjutkan draf CV ATS, surat lamaran, dan status tagihan paketmu.",
            "Continue your ATS CV drafts, cover letters, and plan billing status.",
          );

  return (
    <div className="auth-page-shell">
      {!setupMode && turnstileSiteKey && mode === "signup" && (
        <Script
          id="turnstile-auth-page"
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          onReady={() => setTurnstileLoaded(true)}
        />
      )}

      <aside className="auth-split-brand">
        <div className="auth-split-brand-inner">
          <Link href="/" className="auth-brand-home" aria-label="Arahin Karier">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/branding/logo-main-dark.webp"
              alt="Arahin Karier"
              width={160}
              height={41}
              className="footer-brand-logo-img"
            />
          </Link>

          <div className="auth-brand-copy">
            <span className="auth-brand-eyebrow">
              {t("WORKSPACE CV ATS & JASA KARIER", "ATS CV WORKSPACE & CAREER SERVICE")}
            </span>
            <h1>
              {t(
                "Satu akun untuk CV rapi, surat lamaran, dan pantau semua progres kerja.",
                "One account for clean ATS CVs, cover letters, and full application tracking.",
              )}
            </h1>
            <ul className="auth-brand-list">
              <li>
                <Check size={16} strokeWidth={2.4} aria-hidden="true" />
                <span>
                  {t(
                    "2 ekspor PDF A4 gratis bebas watermark untuk setiap akun baru",
                    "2 free watermark-free A4 PDF exports for every new account",
                  )}
                </span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.4} aria-hidden="true" />
                <span>
                  {t(
                    "Bank Profil sekali isi & AI Tailor tanpa mengarang pengalaman",
                    "Fill Profile Bank once & tailor per role without fabricating facts",
                  )}
                </span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.4} aria-hidden="true" />
                <span>
                  {t(
                    "Bisa upgrade paket Pro atau pesan Jasa CV kapan saja",
                    "Upgrade to Pro plans or book CV Services anytime",
                  )}
                </span>
              </li>
            </ul>
          </div>

          <div className="auth-brand-foot">
            <Link href="/pricing" className="auth-brand-link">
              {t("Lihat Paket & Harga", "View Plans & Pricing")}
            </Link>
            <span aria-hidden="true">·</span>
            <Link href="/templates" className="auth-brand-link">
              {t("Galeri Template ATS", "ATS Template Gallery")}
            </Link>
          </div>
        </div>
      </aside>

      <main className="auth-split-form">
        <div className="auth-form-topbar">
          <Link href="/" className="quiet auth-back-link">
            <ArrowLeft size={15} strokeWidth={2} aria-hidden="true" />
            <span>{t("Beranda", "Home")}</span>
          </Link>
          <LanguageToggle lang={lang} onChange={switchLang} />
        </div>

        <div className="auth-form-card">
          {setupMode && (
            <div className="auth-local-banner" role="status">
              {t(
                "Mode lokal aktif (useState + localStorage): Anda bisa langsung mencoba daftar/masuk tanpa database cloud.",
                "Local mode active (useState + localStorage): you can test sign-up/sign-in without a cloud database.",
              )}
            </div>
          )}

          <div className="auth-form-head">
            <h2>{heading}</h2>
            <p className="muted">{subtext}</p>
          </div>

          {errorMsg && <Notice>{errorMsg}</Notice>}
          {successMsg && (
            <div className="notice auth-success-notice" role="status">
              {successMsg}
            </div>
          )}

          {mode !== "forgot" && (googleEnabled || setupMode) && (
            <>
              <button
                type="button"
                className="outline auth-google-btn"
                disabled={googleBusy || busy}
                onClick={onGoogle}
              >
                <GoogleLogoIcon />
                <span>
                  {googleBusy
                    ? t("Mengarahkan ke Google...", "Redirecting to Google...")
                    : mode === "signup"
                      ? t("Daftar cepat dengan Google", "Continue with Google")
                      : t("Masuk dengan Google", "Sign in with Google")}
                </span>
              </button>
              <div className="auth-divider" aria-hidden="true">
                <span>{t("atau lewat email", "or with email")}</span>
              </div>
            </>
          )}

          <form onSubmit={onSubmit} className="auth-form-stack" noValidate>
            {mode === "signup" && (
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
                <label htmlFor="auth-hp-field">Website</label>
                <input
                  id="auth-hp-field"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={hp}
                  onChange={(e) => setHp(e.target.value)}
                />
              </div>
            )}
            <label className="auth-field">
              <span>{t("Alamat email", "Email address")}</span>
              <div className="auth-input-wrap">
                <Mail size={16} strokeWidth={1.85} className="auth-input-icon" aria-hidden="true" />
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                />
              </div>
            </label>

            {mode !== "forgot" && (
              <label className="auth-field">
                <span className="auth-field-row">
                  <span>{t("Kata sandi", "Password")}</span>
                  {mode === "login" && (
                    <Link href="/forgot-password" className="auth-inline-link">
                      {t("Lupa sandi?", "Forgot password?")}
                    </Link>
                  )}
                </span>
                <div className="auth-input-wrap">
                  <Lock size={16} strokeWidth={1.85} className="auth-input-icon" aria-hidden="true" />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      mode === "signup" ? "new-password" : "current-password"
                    }
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("Minimal 8 karakter", "At least 8 characters")}
                  />
                  <button
                    type="button"
                    className="auth-pw-toggle"
                    aria-label={
                      showPassword
                        ? t("Sembunyikan kata sandi", "Hide password")
                        : t("Tampilkan kata sandi", "Show password")
                    }
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? (
                      <EyeOff size={16} strokeWidth={1.9} aria-hidden="true" />
                    ) : (
                      <Eye size={16} strokeWidth={1.9} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </label>
            )}

            {mode === "signup" && (
              <label className="auth-field">
                <span>{t("Konfirmasi kata sandi", "Confirm password")}</span>
                <div className="auth-input-wrap">
                  <Lock size={16} strokeWidth={1.85} className="auth-input-icon" aria-hidden="true" />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t("Ulangi kata sandi", "Repeat password")}
                  />
                </div>
              </label>
            )}

            {mode === "signup" && !setupMode && turnstileSiteKey && (
              <div ref={turnstileRef} className="auth-turnstile-slot" />
            )}

            <button
              type="submit"
              className="btn-tactile auth-submit-btn"
              disabled={busy}
            >
              {busy
                ? t("Memproses...", "Processing...")
                : mode === "signup"
                  ? t("Buat Akun Gratis", "Create Free Account")
                  : mode === "forgot"
                    ? t("Kirim Tautan Reset", "Send Reset Link")
                    : t("Masuk", "Sign In")}
            </button>
          </form>

          <div className="auth-form-switch">
            {mode === "login" && (
              <p className="muted">
                {t("Belum punya akun?", "New to Arahin Karier?")}{" "}
                <Link href={`/register${nextQuery}`} className="auth-inline-link">
                  {t("Daftar gratis", "Create free account")}
                </Link>
              </p>
            )}
            {mode === "signup" && (
              <p className="muted">
                {t("Sudah punya akun?", "Already have an account?")}{" "}
                <Link href={`/login${nextQuery}`} className="auth-inline-link">
                  {t("Masuk di sini", "Sign in here")}
                </Link>
              </p>
            )}
            {mode === "forgot" && (
              <p className="muted">
                {t("Ingat kata sandi?", "Remember your password?")}{" "}
                <Link href="/login" className="auth-inline-link">
                  {t("Kembali ke Masuk", "Back to Sign in")}
                </Link>
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
