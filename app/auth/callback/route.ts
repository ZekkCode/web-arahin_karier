import { NextResponse } from "next/server";
import { safeInternalPath } from "@/lib/intent";
import { resolvedAppOrigin, sessionClient } from "@/lib/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const home = new URL("/", resolvedAppOrigin(request.url));
  const safeNext = safeInternalPath(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  if (code) {
    const db = await sessionClient();
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(
        safeNext ? new URL(safeNext, home.origin) : home,
      );
    }
  }
  home.searchParams.set("auth", "error");
  return NextResponse.redirect(home);
}
