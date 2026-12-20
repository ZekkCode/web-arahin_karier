import { CV_ROLE_EXAMPLES } from "./cv-examples";
import { siteUrl } from "./site";

export type SitemapUrlEntry = {
  loc: string;
  lastmod: string;
  changefreq: "daily" | "weekly" | "monthly" | "yearly";
  priority: string;
  images?: readonly string[];
};

export const SITEMAP_BRANCHES = [
  { path: "/sitemaps/pages.xml", name: "Core Commercial & Product Pages" },
  { path: "/sitemaps/templates.xml", name: "ATS Templates & Cover Letters" },
  { path: "/sitemaps/contoh-cv.xml", name: "Programmatic CV Examples (12 Roles)" },
  { path: "/sitemaps/legal.xml", name: "Legal & Trust Policies" },
] as const;

const BUILD_ISO = new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildSitemapIndexXml(lastmod = BUILD_ISO): string {
  const entries = SITEMAP_BRANCHES.map(
    (branch) =>
      `  <sitemap>\n    <loc>${xmlEscape(`${siteUrl}${branch.path}`)}</loc>\n    <lastmod>${xmlEscape(lastmod)}</lastmod>\n  </sitemap>`,
  ).join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entries,
    "</sitemapindex>",
    "",
  ].join("\n");
}

export function buildUrlSetXml(urls: readonly SitemapUrlEntry[]): string {
  const hasImages = urls.some((u) => Boolean(u.images?.length));
  const imageNs = hasImages
    ? ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'
    : "";

  const rows = urls
    .map((entry) => {
      const imgXml = entry.images?.length
        ? entry.images
            .map(
              (imgLoc) =>
                `\n    <image:image>\n      <image:loc>${xmlEscape(imgLoc)}</image:loc>\n    </image:image>`,
            )
            .join("")
        : "";
      return `  <url>\n    <loc>${xmlEscape(entry.loc)}</loc>\n    <lastmod>${xmlEscape(entry.lastmod)}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>${imgXml}\n  </url>`;
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>',
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${imageNs}>`,
    rows,
    "</urlset>",
    "",
  ].join("\n");
}

export function getCorePagesSitemapEntries(lastmod = BUILD_ISO): SitemapUrlEntry[] {
  return [
    {
      loc: `${siteUrl}/`,
      lastmod,
      changefreq: "weekly",
      priority: "1.0",
      images: [`${siteUrl}/opengraph-image`],
    },
    {
      loc: `${siteUrl}/services`,
      lastmod,
      changefreq: "weekly",
      priority: "0.95",
      images: [
        `${siteUrl}/assets/service-preview-cv.webp`,
        `${siteUrl}/assets/service-preview-bundle.webp`,
        `${siteUrl}/assets/service-preview-review.webp`,
        `${siteUrl}/assets/service-preview-linkedin.webp`,
      ],
    },
    {
      loc: `${siteUrl}/pricing`,
      lastmod,
      changefreq: "weekly",
      priority: "0.9",
    },
    {
      loc: `${siteUrl}/order-form`,
      lastmod,
      changefreq: "weekly",
      priority: "0.85",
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
      priority: "0.65",
      images: [`${siteUrl}/branding/logo-profile.webp`],
    },
    {
      loc: `${siteUrl}/contact`,
      lastmod,
      changefreq: "monthly",
      priority: "0.65",
    },
  ];
}

export function getTemplatesSitemapEntries(lastmod = BUILD_ISO): SitemapUrlEntry[] {
  return [
    {
      loc: `${siteUrl}/templates`,
      lastmod,
      changefreq: "weekly",
      priority: "0.95",
      images: [`${siteUrl}/opengraph-image`],
    },
  ];
}

export function getCvExamplesSitemapEntries(lastmod = BUILD_ISO): SitemapUrlEntry[] {
  return [
    {
      loc: `${siteUrl}/contoh-cv`,
      lastmod,
      changefreq: "weekly",
      priority: "0.9",
      images: [`${siteUrl}/opengraph-image`],
    },
    ...CV_ROLE_EXAMPLES.map((item) => ({
      loc: `${siteUrl}/contoh-cv/${item.slug}`,
      lastmod,
      changefreq: "monthly" as const,
      priority: "0.85",
      images: [`${siteUrl}/opengraph-image`],
    })),
  ];
}

export function getLegalSitemapEntries(lastmod = BUILD_ISO): SitemapUrlEntry[] {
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
    },
  });
}
