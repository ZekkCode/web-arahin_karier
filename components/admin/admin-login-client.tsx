"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck } from "lucide-react";
import { saveLocalSession } from "@/lib/local-demo-store";
import { tr, type Locale } from "@/lib/model";
import { auth, LanguageToggle, message, Notice } from "../common";
import { TurnstileWidget } from "../turnstile-widget";

export function AdminLoginClient({
  initialLang,
  nextPath,
  setupMode,
  turnstileSiteKey = "",
}: {
  initialLang: Locale;
  nextPath: string;
  setupMode: boolean;
  turnstileSiteKey?: string;
}) {
  const [lang, setLang] = useState<Locale>(initialLang);
  const [step, setStep] = useState<"credentials" | "mfa">("credentials");
  const [email, setEmail] = useState(setupMode ? "owner@arahinkarier.local" : "");
  const [password, setPassword] = useState(setupMode ? "admin12345" : "");
  const [showPassword, setShowPassword] = useState(false);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [widgetKey, setWidgetKey] = useState(0);
  const needsTurnstile = !setupMode && Boolean(turnstileSiteKey);

  const t = (id: string, en: string) => tr(lang, id, en);

  function switchLang(next: Locale) {
    setLang(next);
    document.cookie = `arahin_locale=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = next;
  }

  async function submitCredentials(event: FormEvent) {
    event.preventDefault();
    setErrorMsg("");
    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg(t("Masukkan email admin yang valid.", "Enter a valid admin email."));
      return;
    }
    if (password.length < 8) {
      setErrorMsg(t("Kata sandi minimal 8 karakter.", "Password must be at least 8 characters."));
      return;
    }
    if (needsTurnstile && !turnstileToken) {
      setErrorMsg(
        t(
          "Tunggu verifikasi keamanan selesai sebelum masuk.",
          "Wait for the security verification check before signing in.",
        ),
      );
      return;
    }

    setBusy(true);
    try {
      if (setupMode) {
        // Interactive local mode demonstrates full role + 6-digit MFA flow without cloud DB
        setFactorId("local-demo-totp");
        setStep("mfa");
        return;
      }

      const res = await auth<{
        ok: boolean;
        role: string;
        mfaRequired?: boolean;
        enrolled?: boolean;
        factorId?: string | null;
      }>({
        mode: "admin-login",
        email: cleanEmail,
        password,
        token: turnstileToken,
      });

      if (res.mfaRequired) {
        if (res.factorId) {
          setFactorId(res.factorId);
          setStep("mfa");
        } else {
          const enrolled = await auth<{ factorId: string; secret: string }>({
            mode: "mfa-enroll",
          });
          setFactorId(enrolled.factorId);
          setTotpSecret(enrolled.secret);
          setStep("mfa");
        }
        return;
      }

      window.location.assign(nextPath || "/admin-ak");
    } catch (error) {
      setErrorMsg(message(error, lang));
      setTurnstileToken("");
      setWidgetKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  async function submitMfa(event: FormEvent) {
    event.preventDefault();
    setErrorMsg("");
    const cleanCode = code.replace(/\D+/g, "");
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMsg(
        t("Masukkan kode verifikasi 6 digit.", "Enter the 6-digit verification code."),
      );
      return;
    }

    setBusy(true);
    try {
      if (setupMode) {
        if (cleanCode !== "123456") {
          setErrorMsg(
            t(
              "Kode demo lokal tidak cocok. Gunakan kode 123456 untuk melanjutkan ke panel admin.",
              "Demo code mismatch. Use 123456 in local mode to enter the admin portal.",
            ),
          );
          return;
        }
        saveLocalSession({
          email: email.trim(),
          role: "owner",
          mfaVerified: true,
          signedInAt: new Date().toISOString(),
        });
        window.location.assign(nextPath || "/admin-ak");
        return;
      }

      if (!factorId) {
        setErrorMsg(t("Faktor MFA belum tersedia.", "MFA factor unavailable."));
        return;
      }
      await auth({ mode: "mfa-verify", factorId, code: cleanCode });
      window.location.assign(nextPath || "/admin-ak");
    } catch (error) {
      setErrorMsg(message(error, lang));
      setTurnstileToken("");
      setWidgetKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-login-shell">
      <header className="admin-login-topbar">
        <Link href="/" className="quiet auth-back-link">
          <ArrowLeft size={15} strokeWidth={2} aria-hidden="true" />
          <span>{t("Kembali ke Beranda", "Back to Home")}</span>
        </Link>
        <LanguageToggle lang={lang} onChange={switchLang} />
      </header>

      <main className="admin-login-main">
        <div className="admin-login-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/branding/logo-main.webp"
            alt="Arahin Karier"
            width={136}
            height={35}
            style={{ display: "block", height: 34, width: "auto", marginBottom: "0.75rem" }}
          />
          <div className="admin-login-badge">
            <ShieldCheck size={16} strokeWidth={2.2} aria-hidden="true" />
            <span>{t("PORTAL ADMIN TERBATAS", "RESTRICTED ADMIN PORTAL")}</span>
          </div>

          <h1>
            {step === "credentials"
              ? t("Masuk Panel Admin", "Admin Portal Sign In")
              : t("Verifikasi 2 Langkah (MFA)", "Two-Factor Verification (MFA)")}
          </h1>
          <p className="muted">
            {step === "credentials"
              ? t(
                  "Khusus akun dengan peran Owner, Editor, atau Staff. Akun pengguna umum otomatis ditolak.",
                  "Restricted to Owner, Editor, and Staff roles. Standard user accounts are automatically declined.",
                )
              : t(
                  "Masukkan kode 6 digit dari aplikasi autentikator untuk membuka akses penuh Owner.",
                  "Enter the 6-digit code from your authenticator app to unlock Owner access.",
                )}
          </p>

          {setupMode && (
            <div className="auth-local-banner" role="status">
              {step === "credentials"
                ? t(
                    "Mode lokal aktif: klik Lanjut dengan kredensial demo terisi, lalu masukkan kode MFA 123456.",
                    "Local mode active: continue with the pre-filled demo credentials, then enter MFA code 123456.",
                  )
                : t(
                    "Mode lokal aktif: masukkan kode 123456 untuk simulasi verifikasi MFA Owner.",
                    "Local mode active: enter code 123456 to simulate Owner MFA verification.",
                  )}
            </div>
          )}

          {errorMsg && <Notice>{errorMsg}</Notice>}

          {step === "credentials" ? (
            <form onSubmit={submitCredentials} className="auth-form-stack" noValidate>
              <label className="auth-field">
                <span>{t("Email Admin", "Admin Email")}</span>
                <div className="auth-input-wrap">
                  <Mail size={16} strokeWidth={1.85} className="auth-input-icon" aria-hidden="true" />
                  <input
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@arahinkarier.id"
                  />
                </div>
              </label>

              <label className="auth-field">
                <span>{t("Kata Sandi", "Password")}</span>
                <div className="auth-input-wrap">
                  <Lock size={16} strokeWidth={1.85} className="auth-input-icon" aria-hidden="true" />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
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

              {needsTurnstile && (
                <TurnstileWidget
                  siteKey={turnstileSiteKey}
                  onToken={setTurnstileToken}
                  resetKey={widgetKey}
                  className="auth-turnstile-slot"
                />
              )}

              <button
                type="submit"
                className="btn-tactile auth-submit-btn"
                disabled={busy || (needsTurnstile && !turnstileToken)}
              >
                {busy
                  ? t("Memverifikasi...", "Verifying...")
                  : t("Masuk sebagai Admin", "Sign In as Admin")}
              </button>
            </form>
          ) : (
            <form onSubmit={submitMfa} className="auth-form-stack" noValidate>
              {totpSecret && (
                <div className="admin-mfa-secret">
                  <span className="muted">
                    {t(
                      "Simpan kunci TOTP berikut ke aplikasi autentikator:",
                      "Add this TOTP secret to your authenticator app:",
                    )}
                  </span>
                  <code>{totpSecret}</code>
                </div>
              )}
              <label className="auth-field">
                <span>{t("Kode Autentikator (6 digit)", "Authenticator Code (6 digits)")}</span>
                <div className="auth-input-wrap">
                  <KeyRound size={16} strokeWidth={1.85} className="auth-input-icon" aria-hidden="true" />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D+/g, "").slice(0, 6))}
                    placeholder="123456"
                  />
                </div>
              </label>

              <button
                type="submit"
                className="btn-tactile auth-submit-btn"
                disabled={busy}
              >
                {busy
                  ? t("Memeriksa kode...", "Checking code...")
                  : t("Verifikasi & Buka Panel Admin", "Verify & Open Admin Portal")}
              </button>

              <button
                type="button"
                className="outline auth-submit-btn"
                onClick={() => {
                  setStep("credentials");
                  setCode("");
                  setErrorMsg("");
                  setTurnstileToken("");
                  setWidgetKey((k) => k + 1);
                }}
              >
                {t("Ganti Akun Admin", "Switch Admin Account")}
              </button>
            </form>
          )}

          <p className="admin-login-footnote muted">
            {t(
              "Pengguna biasa? Silakan masuk lewat ",
              "Looking for user login? Go to ",
            )}
            <Link href="/login" className="auth-inline-link">
              /login
            </Link>
            .
          </p>
        </div>
      </main>
    </div>
  );
}
