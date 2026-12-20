import type { NextRequest } from "next/server";
import { updateSession } from "@/utils/supabase/middleware";

export async function proxy(request: NextRequest) {
  const response = await updateSession(request);
  const reqId =
    request.headers.get("x-request-id")?.trim() ||
    request.headers.get("x-vercel-id")?.trim() ||
    `req_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  response.headers.set("x-request-id", reqId);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|assets/|branding/|fonts/|favicon\\.ico|robots\\.txt|llms\\.txt|sitemap\\.xml|sitemap\\.xsl|sitemaps/|manifest\\.webmanifest|icon\\.svg|icon\\.png|apple-icon\\.png|opengraph-image|twitter-image|api/cron/).*)",
  ],
};
