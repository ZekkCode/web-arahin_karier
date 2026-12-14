import type { MetadataRoute } from "next";
import { CV_ROLE_EXAMPLES } from "@/lib/cv-examples";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    { url: siteUrl, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl}/pricing`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${siteUrl}/templates`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${siteUrl}/services`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${siteUrl}/contoh-cv`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    ...CV_ROLE_EXAMPLES.map((item) => ({
      url: `${siteUrl}/contoh-cv/${item.slug}`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.85,
    })),
    { url: `${siteUrl}/order-form`, lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: `${siteUrl}/track`, lastModified, changeFrequency: "weekly", priority: 0.7 },
    { url: `${siteUrl}/about`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteUrl}/contact`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteUrl}/refund`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    { url: `${siteUrl}/privacy`, lastModified, changeFrequency: "monthly", priority: 0.4 },
    { url: `${siteUrl}/terms`, lastModified, changeFrequency: "monthly", priority: 0.4 },
  ];
}
