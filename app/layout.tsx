import { cookies } from "next/headers";
import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { CustomCursor } from "@/components/custom-cursor";
import { TurnstileEntryGate } from "@/components/turnstile-entry-gate";
import { publicTurnstileSiteKey } from "@/lib/server";
import { siteDescription, siteName, siteTitle, siteUrl } from "@/lib/site";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B4626",
};

export async function generateMetadata(): Promise<Metadata> {
  const english = (await cookies()).get("arahin_locale")?.value === "en";
  const title = english
    ? "Arahin Karier · Free ATS CV Builder & CV Service from Rp10,000"
    : siteTitle;
  const description = english
    ? "Build ATS-ready A4 CVs and cover letters with 2 free PDF exports, or order CV writing from Rp10,000 and a LinkedIn makeover from Rp20,000."
    : siteDescription;

  return {
    metadataBase: new URL(siteUrl),
    applicationName: siteName,
    title,
    description,
    authors: [{ name: "ZekkTech", url: siteUrl }],
    creator: siteName,
    publisher: siteName,
    keywords: [
      "CV ATS",
      "editor CV ATS gratis",
      "jasa pembuatan CV",
      "template CV ATS",
      "review CV",
      "rebranding LinkedIn",
      "surat lamaran kerja",
      "Arahin Karier",
    ],
    icons: {
      icon: [{ url: "/icon.png", sizes: "256x256", type: "image/png" }],
      apple: [{ url: "/apple-icon.png", sizes: "256x256", type: "image/png" }],
      shortcut: "/icon.png",
    },
    manifest: "/manifest.webmanifest",
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    openGraph: {
      type: "website",
      locale: english ? "en_US" : "id_ID",
      siteName,
      url: siteUrl,
      title,
      description,
      images: [
        {
          url: `${siteUrl}/opengraph-image`,
          width: 1200,
          height: 630,
          alt: `${siteName} - Editor CV ATS & Jasa CV`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`${siteUrl}/twitter-image`],
    },
  };
}
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const lang = cookieStore.get("arahin_locale")?.value === "en" ? "en" : "id";
  const turnstileSiteKey = publicTurnstileSiteKey();
  const humanVerified = cookieStore.get("arahin_human_ok")?.value === "1";
  return (
    <html lang={lang}>
      <body>
        <CustomCursor />
        {children}
        {turnstileSiteKey && !humanVerified && (
          <TurnstileEntryGate
            siteKey={turnstileSiteKey}
            initialVerified={humanVerified}
            lang={lang}
          />
        )}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
