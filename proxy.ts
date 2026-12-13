import type { NextRequest } from "next/server";
import { updateSession } from "@/utils/supabase/middleware";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|assets/|branding/|fonts/|favicon\\.ico|robots\\.txt|sitemap\\.xml|icon\\.svg|icon\\.png|opengraph-image).*)",
  ],
};
