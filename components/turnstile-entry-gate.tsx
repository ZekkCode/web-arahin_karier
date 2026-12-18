"use client";

import { useCallback, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { tr, type Locale } from "@/lib/model";
import { TurnstileWidget } from "./turnstile-widget";

export function TurnstileEntryGate({
  siteKey,
  initialVerified,
  lang,
}: {
  siteKey: string;
  initialVerified: boolean;
  lang: Locale;
}) {
  const [verified, setVerified] = useState(initialVerified || !siteKey);
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const t = (id: string, en: string) => tr(lang, id, en);

  const handleToken = useCallback(
    (token: string) => {
      if (!token) return;
      setChecking(true);
      setErrorMsg("");
      void fetch("/api/turnstile/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      })
        .then(async (res) => {
          if (!res.ok) throw new Error("TURNSTILE");
          setVerified(true);
        })
        .catch(() => {
          setErrorMsg(
            tr(
              lang,
              "Verifikasi keamanan gagal. Ulangi centang di bawah untuk melanjutkan.",
              "Security verification failed. Please retry the check below.",
            ),
          );
          setResetKey((k) => k + 1);
        })
        .finally(() => setChecking(false));
    },
    [lang],
  );

  if (verified || !siteKey) return null;

  return (
    <div
      className="turnstile-gate-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="turnstile-gate-title"
    >
      <div className="turnstile-gate-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/branding/logo-main.webp"
          alt="Arahin Karier"
          width={126}
          height={32}
          className="turnstile-gate-logo"
        />
        <div className="turnstile-gate-badge">
          <ShieldCheck size={15} strokeWidth={2.2} aria-hidden="true" />
          <span>{t("Verifikasi Keamanan", "Security Check")}</span>
        </div>
        <h2 id="turnstile-gate-title">
          {t("Pastikan kamu pengunjung asli", "Verify you are human")}
        </h2>
        <p>
          {t(
            "Langkah singkat ini melindungi Arahin Karier dari spam dan bot otomatis. Cukup tunggu atau centang kotak di bawah.",
            "This brief check protects Arahin Karier from spam and automated bots. Wait a moment or tick the box below.",
          )}
        </p>

        <div className="turnstile-gate-widget">
          <TurnstileWidget
            siteKey={siteKey}
            onToken={handleToken}
            resetKey={resetKey}
            size="normal"
          />
        </div>

        {checking && (
          <p className="turnstile-gate-status" role="status">
            {t("Memverifikasi sesi...", "Verifying session...")}
          </p>
        )}
        {errorMsg && (
          <p className="turnstile-gate-error" role="alert">
            {errorMsg}
          </p>
        )}
      </div>
    </div>
  );
}
