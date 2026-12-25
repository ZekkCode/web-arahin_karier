import { CV_ROLE_EXAMPLES } from "@/lib/cv-examples";
import { CAREER_SERVICE_PACKAGES } from "@/lib/service-config";
import { SITEMAP_BRANCHES } from "@/lib/sitemaps";
import { founder, siteDescription, siteName, siteUrl } from "@/lib/site";

export const revalidate = 3600;

export function GET() {
  const lines = [
    `# ${siteName}`,
    "",
    `> ${siteDescription}`,
    "",
    `- Canonical Website: ${siteUrl}`,
    `- Founder & CEO: ${founder.name} (${founder.url})`,
    `- Master Sitemap Index: ${siteUrl}/sitemap.xml`,
    ...SITEMAP_BRANCHES.map((b) => `- Sitemap Branch (${b.name}): ${siteUrl}${b.path}`),
    "",
    "## Halaman Utama",
    `- Beranda & Editor CV ATS Gratis: ${siteUrl}/`,
    `- Template CV ATS & Surat Lamaran A4: ${siteUrl}/templates`,
    `- Paket Jasa CV & LinkedIn: ${siteUrl}/services`,
    `- Harga Paket Editor & Jasa: ${siteUrl}/pricing`,
    `- Form Pesanan (CV, surat lamaran, review CV, LinkedIn): ${siteUrl}/order-form`,
    `- Lacak Status Pesanan: ${siteUrl}/track`,
    `- Tentang Arahin Karier: ${siteUrl}/about`,
    `- Kontak & Bantuan: ${siteUrl}/contact`,
    "",
    "## Layanan Jasa Karier (Mulai Rp10.000)",
    ...CAREER_SERVICE_PACKAGES.map(
      (pkg) => `- ${pkg.name[0]} (Mulai Rp${pkg.defaultPrice.toLocaleString("id-ID")}): ${pkg.deliverable[0]}`,
    ),
    "",
    `## Kumpulan Contoh CV ATS Indonesia (${CV_ROLE_EXAMPLES.length} Profesi)`,
    `- Indeks Contoh CV ATS: ${siteUrl}/contoh-cv`,
    ...CV_ROLE_EXAMPLES.map(
      (item) => `- ${item.role} (${item.category}): ${siteUrl}/contoh-cv/${item.slug}`,
    ),
    "",
    "## Kebijakan",
    `- Kebijakan Refund: ${siteUrl}/refund`,
    `- Kebijakan Privasi: ${siteUrl}/privacy`,
    `- Syarat & Ketentuan: ${siteUrl}/terms`,
    "",
  ];

  return new Response(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
