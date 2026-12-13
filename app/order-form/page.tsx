import type { Metadata } from "next";
import { cookies } from "next/headers";
import { OrderFormClient } from "@/components/order-form-client";
import { mergeServiceConfigFromCms } from "@/lib/cms";
import type { CvIntakeData } from "@/lib/cv-intake";
import {
  configured,
  getGoogleIntegrationConfig,
  getPublicCmsData,
  publicServiceConfig,
  sessionClient,
} from "@/lib/server";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Form Data Pembuatan CV (A-N) · Arahin Karier",
  description:
    "Isi data pembuatan CV ATS standar profesional (Bagian A-N) secara online, otomatis terhubung ke Google Spreadsheet, Kode Lacak Order, dan konfirmasi WhatsApp.",
  alternates: { canonical: `${siteUrl}/order-form` },
};

export default async function OrderFormPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const cookieStore = await cookies();
  const lang = cookieStore.get("arahin_locale")?.value === "en" ? "en" : "id";
  const setupMode = !configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY;

  let signedIn = false;
  if (!setupMode) {
    try {
      const db = await sessionClient();
      const {
        data: { user },
      } = await db.auth.getUser();
      signedIn = Boolean(user);
    } catch {
      signedIn = false;
    }
  }

  const [cms, googleCfg] = await Promise.all([
    getPublicCmsData(),
    getGoogleIntegrationConfig(),
  ]);
  const svcCfg = mergeServiceConfigFromCms(publicServiceConfig(), cms);
  const validProducts = new Set<CvIntakeData["serviceProduct"]>([
    "cv",
    "bundle",
    "review",
    "linkedin",
  ]);
  const initialProduct = validProducts.has(
    params.product as CvIntakeData["serviceProduct"],
  )
    ? (params.product as CvIntakeData["serviceProduct"])
    : "bundle";
  const initialMode = params.mode === "quick" ? "quick" : "full";
  const googleFormUrl = googleCfg.formPublicUrl;

  return (
    <OrderFormClient
      initialLang={lang}
      initialSignedIn={signedIn}
      setupMode={setupMode}
      initialProduct={initialProduct}
      initialMode={initialMode}
      whatsappNumber={svcCfg.whatsappNumber}
      googleFormUrl={googleFormUrl}
    />
  );
}
