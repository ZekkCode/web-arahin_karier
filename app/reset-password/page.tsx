import { cookies } from "next/headers";
import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/reset-password-form";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Atur Ulang Kata Sandi",
  description: "Buat kata sandi baru untuk akun Arahin Karier.",
  path: "/reset-password",
  noIndex: true,
});

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage() {
  const lang =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";
  return <ResetPasswordForm lang={lang} />;
}
