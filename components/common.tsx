"use client";
import { cloneElement, useId, type ReactElement, type ReactNode } from "react";
import {
  handleLocalWorkspaceOp,
  isLocalWorkspaceMode,
} from "@/lib/local-demo-store";
import { paperCss, renderPaper } from "@/lib/paper";
import {
  word,
  tr,
  type DocumentData,
  type FontAvailability,
  type Locale,
} from "@/lib/model";

export class ApiError extends Error {
  orderId?: string;
  constructor(code: string, orderId?: string) {
    super(code);
    this.orderId = orderId;
  }
}

export async function api<T = void>(
  path: string,
  data?: object,
  method = "POST",
): Promise<T> {
  if (path === "/api/workspace" && isLocalWorkspaceMode()) {
    try {
      return handleLocalWorkspaceOp(
        data as Record<string, unknown> | undefined,
      ) as T;
    } catch (error) {
      throw new ApiError(
        error instanceof Error ? error.message : "SERVER_ERROR",
      );
    }
  }
  const response = await fetch(
    path,
    data
      ? {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : { cache: "no-store" },
  );
  const value = await response.json();
  if (!response.ok) {
    throw new ApiError(
      value.error || "SERVER_ERROR",
      typeof value.orderId === "string" ? value.orderId : undefined,
    );
  }
  return value;
}
export const workspace = <T,>(data?: object) => api<T>("/api/workspace", data);
export const adminCv = <T,>(data?: object) => api<T>("/api/admin/cv", data);
export const auth = <T,>(data: object) => api<T>("/api/auth", data);
const messages: Record<string, [string, string]> = {
  SETUP: [
    "Konfigurasi Supabase belum tersedia.",
    "Supabase setup is incomplete.",
  ],
  SIGN_IN: ["Masuk untuk melanjutkan.", "Sign in to continue."],
  OWNER_REQUIRED: [
    "Akses ditolak. Halaman dan tindakan ini khusus akun admin.",
    "Access denied. This page and action are restricted to the owner account.",
  ],
  ADMIN_REQUIRED: [
    "Akun ini tidak memiliki izin akses portal admin.",
    "This account does not have admin portal access.",
  ],
  RATE_LIMITED: [
    "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.",
    "Too many attempts. Please wait a few minutes and try again.",
  ],
  AUTH_FAILED: [
    "Tidak bisa masuk. Periksa email dan kata sandi.",
    "Could not sign in. Check your email and password.",
  ],
  SIGNUP_FAILED: [
    "Pendaftaran gagal. Periksa data atau coba lagi nanti.",
    "Sign-up failed. Check your details or retry later.",
  ],
  INVALID_INPUT: [
    "Periksa kembali isian formulir.",
    "Check the form fields and try again.",
  ],
  INVALID_VOUCHER: [
    "Kode promo tidak valid, sudah kedaluwarsa, atau kuotanya habis.",
    "Promo code is invalid, expired, or has reached its usage limit.",
  ],
  MFA_FAILED: [
    "Verifikasi gagal. Periksa kode autentikator.",
    "Verification failed. Check your authenticator code.",
  ],
  MFA_REQUIRED: [
    "Verifikasi akun admin dengan autentikator.",
    "Verify your owner account with your authenticator.",
  ],
  DRAFT_CONFLICT: [
    "Draf berubah di tab lain. Salin perubahan sebelum membuka ulang.",
    "The draft changed in another tab. Copy your edits before reopening it.",
  ],
  EXPORT_LIMIT: [
    "Kuota ekspor habis atau template memerlukan paket aktif.",
    "No export credits remain or the template requires an active plan.",
  ],
  PDF_BUSY: [
    "Antrean cetak PDF sedang padat. Tunggu beberapa detik lalu coba ekspor ulang.",
    "PDF rendering queue is busy. Please wait a few seconds and retry.",
  ],
  AI_SETUP: [
    "Provider AI belum dikonfigurasi.",
    "The AI provider is not configured.",
  ],
  AI_FAILED: [
    "Provider AI gagal memberi saran. Coba lagi.",
    "The AI provider could not return a suggestion. Retry.",
  ],
  AI_LIMIT: [
    "Jatah AI habis untuk periode ini.",
    "Your AI allowance for this period has run out.",
  ],
  TURNSTILE: [
    "Selesaikan verifikasi formulir, lalu coba lagi.",
    "Complete verification, then try again.",
  ],
  TEMPLATE_UNAVAILABLE: [
    "Versi template tidak tersedia. Pilih template dari katalog.",
    "That template version is unavailable. Choose one from the catalogue.",
  ],
  DELIVERY_MISMATCH: [
    "Pilih jenis dokumen dan bahasa yang sesuai dengan pesanan.",
    "Choose documents matching the order type and language.",
  ],
  PAYMENT_FAILED: [
    "Pembayaran belum bisa dibuka. Kamu bisa mencoba lagi di bawah atau dari status pesanan.",
    "Could not open checkout. Retry below or from your order status.",
  ],
  PAYMENT_EXPIRED: [
    "Tautan pembayaran sebelumnya sudah kedaluwarsa. Buat pembayaran baru dengan data yang sama.",
    "The previous payment link has expired. Start a fresh payment with the same details.",
  ],
  DRAFT_SAVE_FAILED: [
    "Draf pesanan gagal disimpan. Periksa koneksi lalu coba simpan lagi.",
    "Could not save your order draft. Check your connection and try saving again.",
  ],
  GATEWAY_SETUP: [
    "Pembayaran Midtrans belum dikonfigurasi pada server ini.",
    "Midtrans checkout is not configured on this server yet.",
  ],
  GOOGLE_SETUP: [
    "Masuk lewat Google belum tersedia saat ini. Silakan masuk menggunakan email dan kata sandi.",
    "Google sign-in is currently unavailable. Please sign in with email and password.",
  ],
  CUSTOMER_REQUIRED: [
    "Pemesanan jasa dan paket hanya tersedia untuk akun pelanggan.",
    "Orders and plans are only available for customer accounts.",
  ],
  MANUAL_SETUP: [
    "Pembayaran manual belum tersedia atau referensi transfer masih kosong.",
    "Manual payment is unavailable or the transfer reference is missing.",
  ],
  PLAN_SETUP: [
    "Harga akhir paket belum tersedia pada konfigurasi saat ini.",
    "The final package price is not configured yet.",
  ],
};
export function message(error: unknown, lang: Locale) {
  const code = error instanceof Error ? error.message : "";
  const pair = messages[code];
  return pair
    ? word(lang, pair)
    : tr(lang, "Operasi gagal. Coba lagi.", "Something went wrong. Try again.");
}
export function Notice({ children }: { children: ReactNode }) {
  return children ? (
    <p className="notice" role="status">
      {children}
    </p>
  ) : null;
}
export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactElement<{
    id?: string;
    "aria-invalid"?: boolean;
    "aria-describedby"?: string;
  }>;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy =
    [hint ? hintId : "", error ? errorId : ""].filter(Boolean).join(" ") ||
    undefined;
  return (
    <div className={error ? "field field-invalid" : "field"}>
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, {
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
      })}
      {hint && (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export function Paper({
  data,
  fonts,
}: {
  data: DocumentData;
  fonts?: FontAvailability;
}) {
  return (
    <div className="paper-sheet">
      <style href="arahin-paper-css" precedence="default">
        {paperCss}
      </style>
      <div
        dangerouslySetInnerHTML={{
          __html: renderPaper(data, fonts, { preview: true }),
        }}
      />
    </div>
  );
}
export function money(value: number, lang: Locale) {
  return new Intl.NumberFormat(lang === "id" ? "id-ID" : "en-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function WhatsAppIcon({
  size = 18,
  brand = true,
}: {
  size?: number;
  brand?: boolean;
}) {
  if (brand) {
    return (
      <svg
        className="line-icon wa-brand-icon"
        width={size}
        height={size}
        viewBox="0 0 32 32"
        aria-hidden="true"
      >
        <path
          fill="#25D366"
          d="M16.04 3C8.86 3 3.04 8.82 3.04 16c0 2.3.6 4.54 1.74 6.52L3 29l6.66-1.74A12.95 12.95 0 0 0 16.04 29C23.22 29 29.04 23.18 29.04 16S23.22 3 16.04 3Z"
        />
        <path
          fill="#FFFFFF"
          d="M22.52 19.37c-.35-.18-2.08-1.03-2.4-1.14-.32-.12-.56-.18-.8.18-.23.35-.91 1.14-1.12 1.38-.2.24-.41.27-.76.09-.35-.18-1.49-.55-2.83-1.75-1.05-.93-1.75-2.09-1.96-2.44-.2-.35-.02-.54.16-.72.16-.16.35-.41.53-.62.18-.2.23-.35.35-.59.12-.24.06-.44-.03-.62-.09-.18-.8-1.92-1.09-2.63-.29-.69-.58-.6-.8-.61h-.68c-.24 0-.62.09-.94.44-.32.35-1.23 1.2-1.23 2.93s1.26 3.4 1.44 3.63c.18.24 2.48 3.79 6.01 5.31.84.36 1.5.58 2.01.74.84.27 1.61.23 2.22.14.68-.1 2.08-.85 2.37-1.67.29-.82.29-1.52.2-1.67-.09-.15-.32-.24-.67-.41Z"
        />
      </svg>
    );
  }
  return (
    <svg
      className="line-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12.04 2C6.52 2 2.04 6.48 2.04 12c0 1.77.46 3.49 1.34 5.01L2 22l5.12-1.34A9.96 9.96 0 0 0 12.04 22c5.52 0 10-4.48 10-10S17.56 2 12.04 2Zm5.84 14.12c-.25.7-1.44 1.33-2 1.41-.51.08-1.17.11-1.89-.12-.44-.14-1-.33-1.71-.64-3.01-1.3-4.97-4.36-5.12-4.56-.15-.2-1.22-1.62-1.22-3.1 0-1.47.77-2.2 1.05-2.5.27-.3.6-.37.8-.37h.58c.18 0 .43-.07.67.51.25.6.85 2.07.92 2.22.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.18-.32.4-.45.53-.15.15-.31.32-.13.62.18.3.78 1.29 1.68 2.09 1.15 1.03 2.13 1.35 2.43 1.5.3.15.48.13.65-.07.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.28.1 1.75.82 2.05.97.3.15.5.22.58.35.07.13.07.73-.18 1.42Z" />
    </svg>
  );
}

export function FreeCraftIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      className="line-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="5"
        fill="#facc15"
        stroke="#0a0a0a"
        strokeWidth="1.5"
      />
      <path
        d="M8 9.5h8M8 13h5.5M8 16.5h4"
        stroke="#0a0a0a"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="16.2" cy="15.5" r="2.2" fill="#057a55" />
    </svg>
  );
}

export function GitHubIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      className="line-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

export function LinkedInIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      className="line-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M19 3A2 2 0 0 1 21 5v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
    </svg>
  );
}

export function LanguageToggle({
  lang,
  onChange,
}: {
  lang: Locale;
  onChange: (value: Locale) => void;
}) {
  return (
    <div
      className="lang-toggle"
      role="group"
      aria-label={tr(lang, "Bahasa antarmuka", "Interface language")}
    >
      <button
        type="button"
        className={
          lang === "id" ? "lang-toggle-btn is-active" : "lang-toggle-btn"
        }
        aria-pressed={lang === "id"}
        onClick={() => onChange("id")}
      >
        ID
      </button>
      <button
        type="button"
        className={
          lang === "en" ? "lang-toggle-btn is-active" : "lang-toggle-btn"
        }
        aria-pressed={lang === "en"}
        onClick={() => onChange("en")}
      >
        EN
      </button>
    </div>
  );
}

export function GlobeIcon() {
  return (
    <svg
      className="line-icon"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M3.6 9h16.8M3.6 15h16.8" />
      <path d="M12 3a14.5 14.5 0 0 0 0 18 14.5 14.5 0 0 0 0-18Z" />
    </svg>
  );
}

export function DownloadIcon() {
  return (
    <svg
      className="line-icon"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 4v11m0 0-4-4m4 4 4-4" />
      <path d="M5 19h14" />
    </svg>
  );
}

export function DocumentIcon() {
  return (
    <svg
      className="line-icon"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 3h7l5 5v13H7V3Z" />
      <path d="M14 3v5h5M10 13h6M10 17h6" />
    </svg>
  );
}

export function CalendarCheckIcon() {
  return (
    <svg
      className="line-icon"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M8 3v4M16 3v4M3.5 9.5h17" />
      <path d="m9.2 14.8 2 2 3.8-4" />
    </svg>
  );
}

export function PaperFoldAccent() {
  return (
    <svg
      className="paper-fold-accent"
      width="26"
      height="26"
      viewBox="0 0 26 26"
      fill="none"
      aria-hidden="true"
    >
      <path d="M0 0h26v26Z" fill="#eaf7f0" />
      <path d="M0 0v26h26" fill="#ccead9" />
      <path
        d="M0.75 0.75v24.5h24.5"
        stroke="#0e3a28"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function GoogleLogoIcon() {
  return (
    <svg
      className="line-icon"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09A6.99 6.99 0 0 1 5.48 12c0-.72.13-1.43.36-2.09V7.07H2.18A10.97 10.97 0 0 0 1 12c0 1.77.43 3.45 1.18 4.93l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      />
    </svg>
  );
}
