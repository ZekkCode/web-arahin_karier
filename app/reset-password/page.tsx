import { cookies } from "next/headers";
import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/reset-password-form";
import { siteName } from "@/lib/site";

export const metadata: Metadata = {
  title: `Atur Ulang Kata Sandi · ${siteName}`,
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage() {
  const lang =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";
  return <ResetPasswordForm lang={lang} />;
}
