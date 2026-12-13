"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { tr, type Locale } from "@/lib/model";
import { auth, Field, message } from "./common";

export function ResetPasswordForm({ lang }: { lang: Locale }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const t = (id: string, en: string) => tr(lang, id, en);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (password.length < 8) {
      setError(
        t(
          "Kata sandi minimal 8 karakter.",
          "Password must be at least 8 characters.",
        ),
      );
      return;
    }
    if (password !== confirm) {
      setError(
        t(
          "Konfirmasi kata sandi tidak cocok.",
          "Password confirmation does not match.",
        ),
      );
      return;
    }
    setBusy(true);
    try {
      await auth({ mode: "reset-password", password });
      setDone(true);
    } catch (err) {
      setError(message(err, lang));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="legal-page">
      <div className="legal-inner" style={{ maxWidth: 480 }}>
        <div className="legal-top-nav">
          <Link href="/" className="wordmark">
            Arahin Karier
          </Link>
        </div>

        <section className="legal-article">
          <h1>{t("Atur ulang kata sandi", "Reset your password")}</h1>
          {done ? (
            <div style={{ display: "grid", gap: "1rem", marginTop: "0.75rem" }}>
              <p>
                {t(
                  "Kata sandi barumu sudah disimpan. Silakan lanjut masuk ke ruang kerja.",
                  "Your new password has been saved. You can now return to your workspace.",
                )}
              </p>
              <Link href="/" className="button">
                {t("Buka ruang kerja", "Open workspace")}
              </Link>
            </div>
          ) : (
            <form
              onSubmit={onSubmit}
              style={{ display: "grid", gap: "0.9rem", marginTop: "0.85rem" }}
            >
              <Field label={t("Kata sandi baru", "New password")}>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
              <Field label={t("Ulangi kata sandi baru", "Confirm new password")}>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </Field>
              {error && (
                <p className="field-error" role="alert">
                  {error}
                </p>
              )}
              <button
                type="submit"
                className="btn-tactile"
                disabled={busy}
              >
                {busy
                  ? t("Menyimpan…", "Saving…")
                  : t("Simpan kata sandi baru", "Save new password")}
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
