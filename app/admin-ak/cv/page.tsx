import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { OwnerCvStudio } from "@/components/owner-cv";
import { configured, sessionClient } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const english = (await cookies()).get("arahin_locale")?.value === "en";
  return english
    ? {
        title: "My CV · Arahin Karier",
        description: "Private owner CV studio.",
        robots: { index: false, follow: false },
      }
    : {
        title: "CV Saya · Arahin Karier",
        description: "Ruang kerja CV pribadi owner.",
        robots: { index: false, follow: false },
      };
}

export default async function AdminCvPage() {
  const lang =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";

  if (configured()) {
    const db = await sessionClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) {
      redirect("/admin-ak/login?next=%2Fadmin-ak%2Fcv");
    }
    if (user.app_metadata.role !== "owner") {
      return (
        <OwnerCvStudio
          initialLang={lang}
          serverDenied
          email={user.email ?? ""}
        />
      );
    }
  }

  return <OwnerCvStudio initialLang={lang} />;
}
