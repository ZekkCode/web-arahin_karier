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
            <h2>{english ? "1. Free CV Editor" : "1. Editor CV Gratis"}</h2>
            <p>
              {english
                ? "Every account gets 2 free watermark-free A4 PDF exports. Edit and duplicate drafts freely; extra exports or AI credits require a paid plan."
                : "Setiap akun mendapat 2 ekspor PDF A4 gratis tanpa watermark. Kamu bebas edit draf; tambahan kuota ekspor atau AI butuh paket Pro."}
            </p>
          </section>

          <section>
            <h2>{english ? "2. CV Services (One-Time Pass)" : "2. Jasa CV (Satu Kali Pengerjaan)"}</h2>
            <p>
              {english
                ? "CV PDF, Cover Letter bundles, CV Reviews, and LinkedIn Makeovers are completed once from your submitted notes with no revisions. Double-check dates and details before ordering."
                : "Jasa CV PDF, paket Surat Lamaran, Review CV, dan Rebranding LinkedIn dikerjakan satu kali tanpa revisi dari data awalmu. Pastikan tanggal dan biodata sudah benar sebelum pesan."}
            </p>
          </section>

          <section>
            <h2>{english ? "3. Content Accuracy" : "3. Kebenaran Data"}</h2>
            <p>
              {english
                ? "You are responsible for the accuracy of your CV and profile facts. We improve structure and ATS readability, not hiring decisions."
                : "Kamu bertanggung jawab penuh atas kebenaran data di CV dan profilmu. Kami membantu kerapian dan standar ATS, bukan keputusan rekruter."}
            </p>
          </section>

          <section>
            <h2>{english ? "4. Contact" : "4. Kontak"}</h2>
            <p>
              {english
                ? "Questions about these terms or your order? Message us via our official WhatsApp on the Contact page."
                : "Ada pertanyaan soal ketentuan atau pesananmu? Hubungi kami lewat WhatsApp di halaman Kontak."}
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
