import { cookies } from "next/headers";
import type { Metadata } from "next";
import { CustomCursor } from "@/components/custom-cursor";
import { siteDescription, siteTitle, siteUrl } from "@/lib/site";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const english = (await cookies()).get("arahin_locale")?.value === "en";
  return {
    metadataBase: new URL(siteUrl),
    title: english
      ? "Arahin Karier · Free ATS CV Builder & CV Service from Rp10,000"
      : siteTitle,
    description: english
      ? "Build ATS-ready A4 CVs and cover letters with 2 free PDF exports, or book done-for-you CV writing, review, and LinkedIn makeover from Rp10,000."
      : siteDescription,
  };
}
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const lang =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";
  return (
    <html lang={lang}>
      <body>
        <CustomCursor />
        {children}
      </body>
    </html>
  );
}
