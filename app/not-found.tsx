import Link from "next/link";
import { siteName } from "@/lib/site";

export default function NotFound() {
  return (
    <main className="legal-page">
      <div className="legal-inner status-inner">
        <Link href="/" className="wordmark">
          {siteName}
        </Link>
        <div className="legal-article status-card">
          <span className="status-code">404</span>
          <h1>Halaman tidak ditemukan</h1>
          <p className="muted">
            Tautan yang kamu buka mungkin sudah dipindahkan atau salah ketik.
            Kembali ke beranda untuk melanjutkan menyiapkan CV dan lamaranmu.
          </p>
          <div className="action-row" style={{ marginTop: "0.75rem" }}>
            <Link href="/" className="button">
              Kembali ke beranda
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
