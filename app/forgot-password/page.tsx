import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AuthPageClient } from "@/components/auth-page-client";
import { configured } from "@/lib/server";

export const metadata: Metadata = {
  title: "Lupa Kata Sandi · Arahin Karier",
  description:
    "Minta tautan pengaturan ulang kata sandi akun Arahin Karier.",
};

export default async function ForgotPasswordPage() {
  const lang =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";
  return (
    <AuthPageClient
      mode="forgot"
      initialLang={lang}
      setupMode={!configured()}
      googleEnabled={false}
      turnstileSiteKey=""
    />
  );
}
