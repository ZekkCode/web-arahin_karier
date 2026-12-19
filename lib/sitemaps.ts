import { CV_ROLE_EXAMPLES } from "./cv-examples";
import { siteUrl } from "./site";

export type SitemapUrlEntry = {
  loc: string;
  lastmod: string;
  changefreq: "daily" | "weekly" | "monthly" | "yearly";
  priority: string;
  image?: {
    loc: string;
    title: string;
  };
};

export const SITEMAP_BRANCHES = [
  { path: "/sitemaps/pages.xml", name: "Core Pages" },
  { path: "/sitemaps/contoh-cv.xml", name: "Programmatic CV Examples" },
  { path: "/sitemaps/legal.xml", name: "Legal & Policy Pages" },
] as const;

const BUILD_DATE = new Date().toISOString().slice(0, 10);

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildSitemapIndexXml(lastmod = BUILD_DATE): string {
  const entries = SITEMAP_BRANCHES.map(
    (branch) =>
      `  <sitemap>\n    <loc>${xmlEscape(`${siteUrl}${branch.path}`)}</loc>\n    <lastmod>${xmlEscape(lastmod)}</lastmod>\n  </sitemap>`,
  ).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</sitemapindex>\n`;
}

export function buildUrlSetXml(urls: readonly SitemapUrlEntry[]): string {
  const hasImages = urls.some((u) => Boolean(u.image));
  const imageNs = hasImages
    ? ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'
    : "";

  const rows = urls
    .map((entry) => {
      const imgXml = entry.image
        ? `\n    <image:image>\n      <image:loc>${xmlEscape(entry.image.loc)}</image:loc>\n      <image:title>${xmlEscape(entry.image.title)}</image:title>\n    </image:image>`
        : "";
      return `  <url>\n    <loc>${xmlEscape(entry.loc)}</loc>\n    <lastmod>${xmlEscape(entry.lastmod)}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>${imgXml}\n  </url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${imageNs}>\n${rows}\n</urlset>\n`;
}

export function getCorePagesSitemapEntries(lastmod = BUILD_DATE): SitemapUrlEntry[] {
  return [
    {
      loc: `${siteUrl}/`,
      lastmod,
      changefreq: "weekly",
      priority: "1.0",
      image: {
        loc: `${siteUrl}/opengraph-image`,
        title: "Arahin Karier - Editor CV ATS Gratis & Jasa CV Profesional",
      },
    },
    {
      loc: `${siteUrl}/services`,
      lastmod,
      changefreq: "weekly",
      priority: "0.9",
      image: {
        loc: `${siteUrl}/assets/service-preview-bundle.webp`,
        title: "Paket Jasa CV ATS dan Surat Lamaran Arahin Karier",
      },
    },
    {
      loc: `${siteUrl}/pricing`,
      lastmod,
      changefreq: "weekly",
      priority: "0.9",
    },
    {
      loc: `${siteUrl}/templates`,
      lastmod,
      changefreq: "weekly",
      priority: "0.9",
    },
    {
      loc: `${siteUrl}/order-form`,
      lastmod,
      changefreq: "weekly",
      priority: "0.8",
    },
    {
      loc: `${siteUrl}/track`,
      lastmod,
      changefreq: "weekly",
      priority: "0.7",
    },
    {
      loc: `${siteUrl}/about`,
      lastmod,
      changefreq: "monthly",
      priority: "0.6",
      image: {
        loc: `${siteUrl}/branding/logo-profile.webp`,
        title: "Identitas Brand Arahin Karier",
      },
    },
    {
      loc: `${siteUrl}/contact`,
      lastmod,
      changefreq: "monthly",
      priority: "0.6",
    },
  ];
}

export function getCvExamplesSitemapEntries(lastmod = BUILD_DATE): SitemapUrlEntry[] {
  return [
    {
      loc: `${siteUrl}/contoh-cv`,
      lastmod,
      changefreq: "weekly",
      priority: "0.9",
      image: {
        loc: `${siteUrl}/opengraph-image`,
        title: "Kumpulan Contoh CV ATS Indonesia Siap Edit",
      },
    },
    ...CV_ROLE_EXAMPLES.map((item) => ({
      loc: `${siteUrl}/contoh-cv/${item.slug}`,
      lastmod,
      changefreq: "monthly" as const,
      priority: "0.85",
      image: {
        loc: `${siteUrl}/opengraph-image`,
        title: item.seoTitle,
      },
    })),
  ];
}

export function getLegalSitemapEntries(lastmod = BUILD_DATE): SitemapUrlEntry[] {
  return [
    {
      loc: `${siteUrl}/refund`,
      lastmod,
      changefreq: "monthly",
      priority: "0.5",
    },
    {
      loc: `${siteUrl}/privacy`,
      lastmod,
      changefreq: "monthly",
      priority: "0.4",
    },
    {
      loc: `${siteUrl}/terms`,
      lastmod,
      changefreq: "monthly",
      priority: "0.4",
    },
  ];
}

export function xmlResponse(xml: string): Response {
  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      "X-Robots-Tag": "noindex",
    },
  });
}
