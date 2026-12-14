"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    void fetch("/api/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        digest: error?.digest || "",
        path: typeof window !== "undefined" ? window.location.pathname : "",
        message: error?.name || "ClientError",
      }),
    }).catch(() => {});
  }, [error]);
  return (
    <main className="legal-page">
      <div className="legal-inner status-inner">
        <Link href="/" className="wordmark">
          Arahin Karier
        </Link>
        <div className="legal-article status-card">
          <span className="status-code">500</span>
          <h1>Terjadi gangguan sementara</h1>
          <p className="muted">
            Halaman gagal dimuat karena kesalahan tak terduga. Coba muat ulang
            atau kembali ke beranda.
          </p>
          <div className="action-row" style={{ marginTop: "0.75rem" }}>
            <button type="button" className="btn-tactile" onClick={() => reset()}>
              Coba lagi
            </button>
            <Link href="/" className="button outline">
              Kembali ke beranda
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
