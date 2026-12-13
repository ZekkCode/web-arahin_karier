import { cookies } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { siteName } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Kebijakan Privasi",
  description:
    "Cara Arahin Karier menyimpan dan melindungi data akun, draf CV, ekspor PDF, serta data pesananmu.",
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
            <h2>{english ? "1. Data We Store" : "1. Data yang Disimpan"}</h2>
            <p>
              {english
                ? "We store your email, sign-in method (Email or Google), CV and cover letter drafts, tracker notes, and any order details you submit."
                : "Kami menyimpan email akun, metode masuk (Email atau Google), draf CV, catatan lamaran, dan data pesanan yang kamu kirim."}
            </p>
          </section>

          <section>
            <h2>{english ? "2. Data Protection" : "2. Perlindungan Data"}</h2>
            <p>
              {english
                ? "Your drafts and PDF exports stay private in isolated storage accessible only to your account. Before any AI polish or tailor request, we strip emails, phone numbers, and personal links automatically."
                : "Draf dan file PDF tersimpan privat dan hanya bisa dibuka akunmu. Sebelum dikirim ke AI untuk poles CV, kami menyensor email, nomor HP, dan tautan pribadi secara otomatis."}
            </p>
          </section>

          <section>
            <h2>{english ? "3. Infrastructure Partners" : "3. Layanan Pihak Ketiga"}</h2>
            <p>
              {english
                ? "We use Supabase for database and storage, Google OAuth for sign-in, Cloudflare Turnstile for anti-bot checks, Midtrans for online payments, and WhatsApp for CV service orders."
                : "Kami memakai Supabase untuk database dan penyimpanan, Google OAuth untuk masuk akun, Cloudflare Turnstile untuk anti-bot, Midtrans untuk pembayaran, dan WhatsApp untuk konsultasi Jasa CV."}
            </p>
          </section>

          <section>
            <h2>{english ? "4. Deleting Your Data" : "4. Penghapusan Data"}</h2>
            <p>
              {english
                ? "Edit or delete drafts anytime inside your workspace. To delete your account permanently, message us on our official WhatsApp."
                : "Ubah atau hapus draf kapan saja di ruang kerja. Untuk hapus akun permanen, hubungi kami lewat WhatsApp resmi."}
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
