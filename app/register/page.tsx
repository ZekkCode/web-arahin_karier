import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthPageClient } from "@/components/auth-page-client";
import { safeInternalPath } from "@/lib/intent";
import { buildPageMetadata } from "@/lib/seo";
import { configured, sessionClient } from "@/lib/server";

export const metadata: Metadata = buildPageMetadata({
  title: "Daftar Akun Gratis",
  description:
    "Daftar akun Arahin Karier gratis dan dapatkan 2 ekspor PDF CV ATS bebas watermark.",
  path: "/register",
  noIndex: true,
});

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = safeInternalPath(params.next) ?? undefined;
  const lang =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";
  const setupMode = !configured();

  if (!setupMode) {
    const db = await sessionClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (user) redirect(nextPath || "/");
  }

  return (
    <AuthPageClient
      mode="signup"
      initialLang={lang}
      nextPath={nextPath}
      setupMode={setupMode}
      googleEnabled={process.env.GOOGLE_LOGIN_ENABLED === "true"}
      turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""}
    />
  );
}
