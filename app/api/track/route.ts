import { NextResponse } from "next/server";
import { checkRateLimitAsync, getClientIp } from "@/lib/rate-limit";
import { answer, configured, readReplicaClient } from "@/lib/server";
import {
  DEFAULT_PUBLIC_TRACKING_ORDERS,
  maskClientName,
  type PublicOrderTracking,
  type TrackingStage,
} from "@/lib/vouchers";

export const dynamic = "force-dynamic";

const PRODUCT_NAMES: Record<string, { id: string; en: string }> = {
  cv: { id: "Jasa CV PDF ATS", en: "ATS CV PDF Service" },
  bundle: { id: "Paket CV + Surat Lamaran", en: "CV + Cover Letter Bundle" },
  review: { id: "Review & Bedah CV", en: "CV Review & Audit" },
  linkedin: { id: "Rebranding Profil LinkedIn", en: "LinkedIn Profile Makeover" },
  weekly: { id: "Paket Editor Pro Mingguan", en: "Pro Weekly Editor Plan" },
  monthly: { id: "Paket Editor Pro Bulanan", en: "Pro Monthly Editor Plan" },
};

function mapOrderStatusToStage(
  trackingStage: string | null | undefined,
  orderStatus: string,
): TrackingStage {
  if (
    trackingStage === "queued" ||
    trackingStage === "drafting" ||
    trackingStage === "qa" ||
    trackingStage === "ready"
  ) {
    return trackingStage;
  }
  if (orderStatus === "done") return "ready";
  if (orderStatus === "working") return "drafting";
  return "queued";
}

export async function GET(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = await checkRateLimitAsync(`track:${ip}`, 20, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED" },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
      );
    }

    const code = (new URL(request.url).searchParams.get("code") || "")
      .trim()
      .toUpperCase();
    if (!/^[A-Z0-9-]{4,24}$/.test(code)) {
      return NextResponse.json(
        { error: "INVALID_CODE" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (configured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const server = readReplicaClient();

      // 1. Check dedicated guest CV intake & public tracking table first (strictly masked columns only)
      const intakeRes = await server
        .from("cv_intake_submissions")
        .select(
          "tracking_code,client_alias,product_name_id,product_name_en,stage,estimated_done_at,note_id,note_en,updated_at",
        )
        .eq("tracking_code", code)
        .maybeSingle<{
          tracking_code: string;
          client_alias: string;
          product_name_id: string;
          product_name_en: string;
          stage: TrackingStage;
          estimated_done_at: string;
          note_id: string;
          note_en: string;
          updated_at: string;
        }>();

      if (!intakeRes.error && intakeRes.data) {
        const row = intakeRes.data;
        const payload: PublicOrderTracking = {
          tracking_code: row.tracking_code,
          client_alias: maskClientName(row.client_alias || "Klien"),
          product_name_id: row.product_name_id || "Layanan Arahin Karier",
          product_name_en: row.product_name_en || "Arahin Karier Service",
          stage: mapOrderStatusToStage(row.stage, "received"),
          estimated_done_at: row.estimated_done_at || "1-2 hari kerja",
          note_id: row.note_id || "",
          note_en: row.note_en || "",
          updated_at: row.updated_at,
        };
        return NextResponse.json(
          { found: true, order: payload },
          { status: 200, headers: { "Cache-Control": "no-store" } },
        );
      }

      // 2. Fallback to authenticated workspace orders table
      const { data, error } = await server
        .from("orders")
        .select(
          "tracking_code,product,status,tracking_stage,estimated_done_at,client_alias,tracking_note_id,tracking_note_en,created_at",
        )
        .eq("tracking_code", code)
        .maybeSingle<{
          tracking_code: string;
          product: string;
          status: string;
          tracking_stage: string | null;
          estimated_done_at: string | null;
          client_alias: string | null;
          tracking_note_id: string | null;
          tracking_note_en: string | null;
          created_at: string;
        }>();

      if (!error && data) {
        const names = PRODUCT_NAMES[data.product] ?? {
          id: "Layanan Arahin Karier",
          en: "Arahin Karier Service",
        };
        const payload: PublicOrderTracking = {
          tracking_code: data.tracking_code,
          client_alias: maskClientName(data.client_alias || "Klien"),
          product_name_id: names.id,
          product_name_en: names.en,
          stage: mapOrderStatusToStage(data.tracking_stage, data.status),
          estimated_done_at: data.estimated_done_at || "1-2 hari kerja",
          note_id: data.tracking_note_id || "",
          note_en: data.tracking_note_en || "",
          updated_at: data.created_at,
        };
        return NextResponse.json(
          { found: true, order: payload },
          { status: 200, headers: { "Cache-Control": "no-store" } },
        );
      }
      return NextResponse.json(
        { found: false, error: "ORDER_NOT_FOUND" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    // Local / setupMode fallback (strictly privacy-masked demo records)
    const match = DEFAULT_PUBLIC_TRACKING_ORDERS.find(
      (item) => item.tracking_code.toUpperCase() === code,
    );
    if (!match) {
      return NextResponse.json(
        { found: false, error: "ORDER_NOT_FOUND" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { found: true, setupMode: true, order: match },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return answer(error);
  }
}
