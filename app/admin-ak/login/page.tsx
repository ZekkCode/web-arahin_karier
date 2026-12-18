import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AdminLoginClient } from "@/components/admin/admin-login-client";
import { safeInternalPath } from "@/lib/intent";
import { configured, publicTurnstileSiteKey } from "@/lib/server";

export const metadata: Metadata = {
  title: "Admin Login · Arahin Karier",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const candidate = safeInternalPath(params.next);
  const nextPath = candidate && candidate.startsWith("/admin-ak") ? candidate : "/admin-ak";
  const lang =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";
  const setupMode = !configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY;

  return (
    <AdminLoginClient
      initialLang={lang}
      nextPath={nextPath}
      setupMode={setupMode}
      turnstileSiteKey={publicTurnstileSiteKey()}
    />
  );
}
