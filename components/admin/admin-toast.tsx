"use client";

import { useEffect, useRef } from "react";
import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";
import { tr, type Locale } from "@/lib/model";

const ERROR_PATTERN =
  /(gagal|failed|error|belum|tidak cocok|tidak dapat|invalid|maksimal)/i;

export function inferAdminToastTone(
  message: string,
): "success" | "error" {
  return ERROR_PATTERN.test(message) ? "error" : "success";
}

export function AdminToast({
  lang,
  busy = false,
  busyMessage,
  message,
  tone,
  onDismiss,
}: {
  lang: Locale;
  busy?: boolean;
  busyMessage?: string;
  message: string;
  tone?: "success" | "error";
  onDismiss: () => void;
}) {
  const t = (id: string, en: string) => tr(lang, id, en);
  const resolvedTone = tone ?? inferAdminToastTone(message);
  const dismissRef = useRef(onDismiss);

  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (busy || !message) return;
    const ms = resolvedTone === "error" ? 7000 : 4500;
    const timer = window.setTimeout(() => {
      dismissRef.current();
    }, ms);
    return () => window.clearTimeout(timer);
  }, [busy, message, resolvedTone]);

  if (!busy && !message) return null;

  return (
    <div
      className={`admin-toast ${
        busy ? "is-loading" : resolvedTone === "error" ? "is-error" : "is-success"
      }`}
      role={resolvedTone === "error" && !busy ? "alert" : "status"}
      aria-live="polite"
    >
      <span className="admin-toast-icon" aria-hidden="true">
        {busy ? (
          <Loader2 size={18} strokeWidth={2.3} className="admin-toast-spin" />
        ) : resolvedTone === "error" ? (
          <AlertCircle size={18} strokeWidth={2.2} />
        ) : (
          <CheckCircle2 size={18} strokeWidth={2.2} />
        )}
      </span>
      <span className="admin-toast-text">
        {busy
          ? busyMessage || t("Menyimpan perubahan...", "Saving changes...")
          : message}
      </span>
      {!busy && (
        <button
          type="button"
          className="admin-toast-close"
          onClick={onDismiss}
          aria-label={t("Tutup pemberitahuan", "Dismiss notification")}
        >
          <X size={14} strokeWidth={2.2} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
