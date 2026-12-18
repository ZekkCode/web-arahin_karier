import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AuthPageClient } from "@/components/auth-page-client";
import { buildPageMetadata } from "@/lib/seo";
import { configured, publicTurnstileSiteKey } from "@/lib/server";

export const metadata: Metadata = buildPageMetadata({
  title: "Lupa Kata Sandi",
  description: "Kirim tautan pengaturan ulang kata sandi akun Arahin Karier.",
  path: "/forgot-password",
  noIndex: true,
});

export default async function ForgotPasswordPage() {
  const lang =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";
  return (
    <AuthPageClient
      mode="forgot"
      initialLang={lang}
      setupMode={!configured()}
      googleEnabled={false}
      turnstileSiteKey={publicTurnstileSiteKey()}
    />
  );
}
