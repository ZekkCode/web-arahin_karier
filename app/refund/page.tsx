import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { PublicPageShell } from "@/components/public-page-shell";
import { tr } from "@/lib/model";
import { configured, sessionClient } from "@/lib/server";

export const metadata: Metadata = {
  title: "Kebijakan Pembatalan & Refund · Arahin Karier",
  description:
    "Kebijakan resmi pembatalan, pengembalian dana (refund), dan ketentuan pengerjaan paket Editor Pro serta Jasa CV Arahin Karier.",
};

export default async function RefundPolicyPage() {
  const lang =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";
  const t = (id: string, en: string) => tr(lang, id, en);

  let signedIn = false;
  if (configured()) {
    const db = await sessionClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    signedIn = Boolean(user);
  }

  return (
    <PublicPageShell initialLang={lang} signedIn={signedIn} activeNav="refund">
      <section className="subpage-section">
        <div className="landing-inner subpage-legal">
          <span className="subpage-eyebrow">
            {t("KEBIJAKAN LAYANAN", "SERVICE POLICY")}
          </span>
          <h1>{t("Kebijakan Pembatalan & Pengembalian Dana (Refund)", "Cancellation & Refund Policy")}</h1>
          <p className="muted">
            {t(
              "Terakhir diperbarui: 5 Desember 2026 · Berlaku untuk seluruh transaksi paket Editor Pro dan Jasa CV di Arahin Karier.",
              "Last updated: December 5, 2026 · Applies to all Pro Editor plan and CV Service transactions on Arahin Karier.",
            )}
          </p>

          <article className="legal-block">
            <h2>{t("1. Paket Gratis & Langganan Editor Pro (Mingguan / Bulanan)", "1. Free Tier & Pro Editor Subscriptions (Weekly / Monthly)")}</h2>
            <p>
              {t(
                "Setiap akun baru memperoleh 2 ekspor PDF gratis tanpa watermark agar pengguna dapat mencoba kualitas editor dan template sebelum membeli paket berbayar. Paket Pro Mingguan dan Bulanan yang sudah aktif dan kuotanya mulai terpakai bersifat tidak dapat dikembalikan (non-refundable).",
                "Every new account receives 2 free watermark-free PDF exports to evaluate the editor before upgrading. Activated Weekly and Monthly Pro plans whose credits have been used are non-refundable.",
              )}
            </p>
            <p>
              {t(
                "Pengembalian dana penuh dapat diajukan dalam 3x24 jam setelah pembayaran apabila terjadi duplikasi transaksi (double charge) atau kegagalan sistem yang menyebabkan kuota tidak aktif sama sekali.",
                "A full refund may be requested within 72 hours of payment in the event of a duplicate charge or a verified system error where credits failed to activate.",
              )}
            </p>
          </article>

          <article className="legal-block">
            <h2>{t("2. Jasa Pembuatan CV, Review CV & Rebranding LinkedIn", "2. Done-for-You CV Writing, Review & LinkedIn Services")}</h2>
            <p>
              {t(
                "Seluruh paket Jasa CV dikerjakan dengan sistem satu kali pengerjaan berdasarkan data yang dikirimkan pelanggan (tanpa revisi). Pembatalan dengan pengembalian dana 100% hanya berlaku apabila pengerjaan belum dimulai oleh tim kami.",
                "All CV Services are delivered as a one-time pass based on the notes submitted by the customer (no revisions). A 100% refund cancellation is available only before production begins.",
              )}
            </p>
            <p>
              {t(
                "Apabila file hasil sudah selesai dikirim, dana tidak dapat dikembalikan kecuali terdapat kesalahan pengetikan fatal yang berasal dari pihak kami (akan segera dibetulkan tanpa biaya tambahan).",
                "Once final files are delivered, payments are non-refundable except for factual typos introduced by our team, which will be corrected promptly at no extra cost.",
              )}
            </p>
          </article>

          <article className="legal-block">
            <h2>{t("3. Cara Pengajuan & Estimasi Proses Refund", "3. How to Request a Refund & Processing Time")}</h2>
            <p>
              {t(
                "Untuk pengajuan kendala transaksi Midtrans, duplikasi transfer, atau pembatalan pesanan sebelum dikerjakan, hubungi tim kami melalui halaman ",
                "To report a Midtrans payment issue, duplicate transfer, or pre-production cancellation, reach our team via the ",
              )}
              <Link href="/contact" className="auth-inline-link">
                {t("Kontak & Bantuan", "Contact & Support")}
              </Link>
              {t(
                " dengan menyertakan nomor referensi/invoice dan bukti pembayaran. Refund yang disetujui diproses maksimal 3-5 hari kerja ke rekening asal.",
                " page with your invoice reference and payment proof. Approved refunds are processed within 3-5 business days back to the original payment method.",
              )}
            </p>
          </article>
        </div>
      </section>
    </PublicPageShell>
  );
}
