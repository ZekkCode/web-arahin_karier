import { cookies } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { siteName } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Kebijakan Privasi",
  description:
    "Cara Arahin Karier menjaga keamanan dan kerahasiaan data akun, draf CV, dan pesananmu.",
  path: "/privacy",
});

export default async function PrivacyPage() {
  const english = (await cookies()).get("arahin_locale")?.value === "en";

  return (
    <main className="legal-page">
      <div className="legal-inner">
        <div className="legal-top-nav">
          <Link href="/" className="wordmark">
            {siteName}
          </Link>
          <Link href="/" className="outline button">
            {english ? "Back to home" : "Kembali ke beranda"}
          </Link>
        </div>

        <article className="legal-article">
          <h1>{english ? "Privacy Policy" : "Kebijakan Privasi"}</h1>
          <p className="legal-updated">
            {english
              ? "Last updated: December 2026"
              : "Pembaruan terakhir: Desember 2026"}
          </p>

          <section>
            <h2>{english ? "1. Information You Provide" : "1. Data yang Kamu Kirim"}</h2>
            <p>
              {english
                ? "We only store the account email, CV drafts, and order details you submit so we can deliver your documents and workspace features."
                : "Kami hanya menyimpan email akun, draf CV, dan detail pesanan yang kamu isi agar layanan dan ruang kerjamu berjalan dengan baik."}
            </p>
          </section>

          <section>
            <h2>{english ? "2. Your Data Stays Private & Safe" : "2. Data Kamu Aman & Privat"}</h2>
            <p>
              {english
                ? "Your drafts, PDFs, and personal details are stored privately and accessible only to your account. We never sell or share your personal data with third parties outside fulfilling your order."
                : "Seluruh draf CV, file PDF, dan informasi pribadimu tersimpan aman secara privat dan hanya bisa dibuka oleh akunmu. Kami tidak pernah menjual atau membagikan data pribadimu ke pihak lain."}
            </p>
          </section>

          <section>
            <h2>{english ? "3. Secure Payments" : "3. Pembayaran Aman"}</h2>
            <p>
              {english
                ? "Payments are processed securely through official payment partners. We never store your password, PIN, or card details."
                : "Transaksi pembayaran diproses melalui mitra pembayaran resmi yang terenkripsi. Kami tidak pernah menyimpan kata sandi, PIN, atau data rekeningmu."}
            </p>
          </section>

          <section>
            <h2>{english ? "4. Delete Anytime" : "4. Hapus Data Kapan Saja"}</h2>
            <p>
              {english
                ? "Edit or delete any draft inside your workspace anytime. To permanently delete your account, message our official WhatsApp."
                : "Kamu bisa mengubah atau menghapus draf kapan saja di ruang kerja. Untuk hapus akun permanen, cukup hubungi WhatsApp resmi kami."}
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
