import type { MetadataRoute } from "next";
import { SITEMAP_BRANCHES } from "@/lib/sitemaps";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/sitemaps/", "/llms.txt"],
        disallow: [
          "/admin",
          "/admin-ak",
          "/api",
          "/auth",
          "/billing",
          "/login",
          "/register",
          "/forgot-password",
          "/reset-password",
        ],
      },
    ],
    sitemap: [
      `${siteUrl}/sitemap.xml`,
      ...SITEMAP_BRANCHES.map((branch) => `${siteUrl}${branch.path}`),
    ],
    host: siteUrl,
  };
}
