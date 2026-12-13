import { cookies } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import { siteName, siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: `Kebijakan Privasi · ${siteName}`,
  description:
    "Kebijakan privasi pengelolaan data akun, draf CV, ekspor PDF, dan fitur AI di Arahin Karier.",
  alternates: { canonical: `${siteUrl}/privacy` },
};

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
            <h2>{english ? "1. Data We Collect" : "1. Data yang Kami Kumpulkan"}</h2>
            <p>
              {english
                ? "When you create an account or use Arahin Karier, we store your account email, authentication metadata (Email or Google OAuth via Supabase Auth), CV and cover letter drafts, application tracker notes, and service order details you voluntarily submit."
                : "Saat kamu mendaftar atau menggunakan Arahin Karier, kami menyimpan alamat email akun, metadata autentikasi (Email atau Google OAuth melalui Supabase Auth), draf CV dan surat lamaran, catatan pelacak lamaran, serta detail pesanan jasa yang kamu kirimkan secara sukarela."}
            </p>
          </section>

          <section>
            <h2>
              {english
                ? "2. How Your Data Is Used & Protected"
                : "2. Penggunaan & Perlindungan Data"}
            </h2>
            <p>
              {english
                ? "Your drafts and exported PDF files are stored privately using Row Level Security (RLS) and private storage buckets accessible only by your account. Before sending text to external AI providers for CV polishing or job tailoring, Arahin Karier automatically redacts personal email addresses, phone numbers, and profile links."
                : "Seluruh draf dan file PDF ekspor tersimpan secara privat dengan Row Level Security (RLS) dan bucket penyimpanan tertutup yang hanya bisa diakses akunmu. Sebelum mengirim teks ke penyedia AI untuk fitur poles CV atau sesuaikan lowongan, Arahin Karier menyensor otomatis alamat email, nomor telepon, dan tautan pribadi."}
            </p>
          </section>

          <section>
            <h2>{english ? "3. Third-Party Services" : "3. Layanan Pihak Ketiga"}</h2>
            <p>
              {english
                ? "We rely on trusted infrastructure providers including Supabase (database, auth, and private storage), Google OAuth (optional sign-in), Cloudflare Turnstile (anti-bot verification), Midtrans (optional payment gateway), and WhatsApp (manual career service consultation)."
                : "Kami menggunakan penyedia infrastruktur tepercaya meliputi Supabase (database, autentikasi, dan penyimpanan privat), Google OAuth (opsional masuk dengan Google), Cloudflare Turnstile (proteksi anti-bot), Midtrans (opsional pembayaran otomatis), serta WhatsApp (konsultasi jasa CV)."}
            </p>
          </section>

          <section>
            <h2>
              {english
                ? "4. Data Retention & Deletion"
                : "4. Penyimpanan & Penghapusan Data"}
            </h2>
            <p>
              {english
                ? "You may edit or delete your CV drafts, profile bank entries, and application tracker items at any time from your workspace. To request permanent account deletion, contact us via the official WhatsApp consultation channel listed on our homepage."
                : "Kamu dapat mengubah atau menghapus draf CV, data Bank Profil, dan catatan pelacak lamaran kapan saja langsung dari ruang kerjamu. Untuk permintaan penghapusan akun permanen, hubungi kami lewat kanal resmi WhatsApp yang tertera di halaman utama."}
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
