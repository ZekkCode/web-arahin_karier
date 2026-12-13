import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { PublicPageShell } from "@/components/public-page-shell";
import { tr } from "@/lib/model";
import { configured, sessionClient } from "@/lib/server";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Kebijakan Pembatalan & Refund",
  description:
    "Ketentuan pembatalan, pengembalian dana, dan pengerjaan paket Editor Pro serta Jasa CV di Arahin Karier.",
  path: "/refund",
});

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
          <h1>{t("Kebijakan Pembatalan & Refund", "Cancellation & Refund Policy")}</h1>
          <p className="muted">
            {t(
              "Berlaku untuk seluruh transaksi paket Editor Pro dan Jasa CV di Arahin Karier.",
              "Applies to all Pro Editor plans and CV Services on Arahin Karier.",
            )}
          </p>

          <article className="legal-block">
            <h2>{t("1. Paket Gratis & Langganan Editor Pro", "1. Free Tier & Pro Editor Plans")}</h2>
            <p>
              {t(
                "Setiap akun baru mendapat 2 ekspor PDF gratis tanpa watermark agar kamu bisa mencoba kualitas editor dan template sebelum membeli paket Pro. Paket Pro yang sudah aktif dan kuotanya mulai terpakai tidak dapat dikembalikan.",
                "Every new account gets 2 free watermark-free PDF exports to test the editor before upgrading. Once an active Pro plan's credits are used, it is non-refundable.",
              )}
            </p>
            <p>
              {t(
                "Kamu tetap bisa mengajukan refund 100% dalam 3x24 jam jika terjadi tagihan ganda atau gangguan sistem yang membuat kuota gagal aktif.",
                "You can request a full refund within 72 hours if you were double-charged or a system error prevented credits from activating.",
              )}
            </p>
          </article>

          <article className="legal-block">
            <h2>{t("2. Jasa CV, Review CV, & Rebranding LinkedIn", "2. CV Writing, Review, & LinkedIn Services")}</h2>
            <p>
              {t(
                "Paket Jasa CV dikerjakan satu kali berdasarkan data yang kamu kirim (tanpa revisi). Pembatalan dengan refund 100% berlaku selama tim belum mulai mengerjakan pesananmu.",
                "CV Services are completed in one pass from your submitted details (no revisions). Full cancellation refunds apply before drafting begins.",
              )}
            </p>
            <p>
              {t(
                "Setelah file hasil dikirim, pembayaran tidak bisa dikembalikan. Jika ada salah ketik dari tim kami, bagian tersebut langsung kami perbaiki tanpa biaya tambahan.",
                "After final files are delivered, payments are non-refundable. Any factual typo made by our team will be fixed promptly at no cost.",
              )}
            </p>
          </article>

          <article className="legal-block">
            <h2>{t("3. Cara Mengajukan Refund", "3. How to Request a Refund")}</h2>
            <p>
              {t(
                "Hubungi tim kami lewat halaman ",
                "Reach our team via ",
              )}
              <Link href="/contact" className="auth-inline-link">
                {t("Kontak", "Contact")}
              </Link>
              {t(
                " dengan menyertakan kode pesanan atau bukti bayar. Refund yang disetujui diproses maksimal 3-5 hari kerja ke rekening asal.",
                " with your order reference and payment receipt. Approved refunds return to your original payment method within 3-5 business days.",
              )}
            </p>
          </article>
        </div>
      </section>
    </PublicPageShell>
  );
}
