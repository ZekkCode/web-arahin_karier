import { cookies } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import { siteName, siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: `Syarat & Ketentuan · ${siteName}`,
  description:
    "Syarat dan ketentuan penggunaan editor CV ATS gratis, kuota ekspor PDF, dan layanan jasa karier Arahin Karier.",
  alternates: { canonical: `${siteUrl}/terms` },
};

export default async function TermsPage() {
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
          <h1>{english ? "Terms of Service" : "Syarat & Ketentuan"}</h1>
          <p className="legal-updated">
            {english
              ? "Last updated: December 2026"
              : "Pembaruan terakhir: Desember 2026"}
          </p>

          <section>
            <h2>
              {english
                ? "1. Free Self-Service Editor"
                : "1. Editor CV Mandiri Gratis"}
            </h2>
            <p>
              {english
                ? "Each registered account receives 2 watermark-free A4 PDF exports at no charge. You may edit and duplicate drafts freely before consuming an export credit. Additional exports or AI quota require an active paid plan."
                : "Setiap akun terdaftar memperoleh 2 kuota ekspor PDF A4 tanpa watermark secara gratis. Kamu bebas menyunting dan menduplikasi draf sebelum memakai kuota ekspor. Tambahan kuota ekspor atau AI memerlukan paket aktif."}
            </p>
          </section>

          <section>
            <h2>
              {english
                ? "2. Career Writing Services (One-Time Delivery)"
                : "2. Layanan Jasa Karier (Satu Kali Pengerjaan)"}
            </h2>
            <p>
              {english
                ? "Manual career services (CV PDF, CV + Cover Letter bundle, ATS CV Review, and LinkedIn Makeover) are provided as a one-time service with no revisions based on the initial notes and profile details you submit. Please ensure all dates, roles, and achievements are accurate before ordering."
                : "Layanan jasa karier (CV PDF, paket CV + Surat Lamaran, Review & Bedah CV ATS, serta Rebranding LinkedIn) bersifat satu kali pengerjaan tanpa revisi berdasarkan data awal yang kamu kirimkan. Pastikan seluruh tanggal, pengalaman, dan informasi kontak sudah akurat sebelum pemesanan."}
            </p>
          </section>

          <section>
            <h2>
              {english
                ? "3. User Responsibility & Fair Use"
                : "3. Tanggung Jawab Pengguna"}
            </h2>
            <p>
              {english
                ? "You are solely responsible for the truthfulness of all information placed in your CV, cover letter, or LinkedIn profile. Arahin Karier improves formatting, clarity, and ATS compatibility, and does not guarantee employment or interview outcomes."
                : "Kamu bertanggung jawab penuh atas kebenaran seluruh data yang dicantumkan pada CV, surat lamaran, maupun profil LinkedIn. Arahin Karier membantu kerapian format, kejelasan pesan, dan keterbacaan ATS, serta tidak menjamin hasil seleksi dari pihak perekrut."}
            </p>
          </section>

          <section>
            <h2>{english ? "4. Contact" : "4. Kontak"}</h2>
            <p>
              {english
                ? "Questions regarding these terms or your order can be directed to our official WhatsApp consultation channel on the Arahin Karier homepage."
                : "Pertanyaan terkait ketentuan ini atau pesanan jasamu dapat disampaikan langsung melalui kanal konsultasi WhatsApp resmi di halaman utama Arahin Karier."}
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
