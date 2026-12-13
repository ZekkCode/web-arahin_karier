import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { mergeServiceConfigFromCms } from "@/lib/cms";
import {
  buildTrackingRecordFromIntake,
  cvIntakeSchema,
  formatCvIntakeAsSheetPayload,
  generateTrackingCode,
} from "@/lib/cv-intake";
import { checkRateLimitAsync, getClientIp } from "@/lib/rate-limit";
import {
  answer,
  checkOrigin,
  configured,
  getGoogleIntegrationConfig,
  getPublicCmsData,
  Problem,
  publicServiceConfig,
  readReplicaClient,
  recordAuditEvent,
  serviceClient,
} from "@/lib/server";
import { resolveCareerServicePrices } from "@/lib/service-config";
import {
  DEFAULT_PROMO_VOUCHERS,
  evaluateVoucher,
  type PromoVoucher,
} from "@/lib/vouchers";

function verifyWebhookSecret(
  provided: string | null,
  expected: string,
): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  try {
    const raw = (await request.json()) as Record<string, unknown>;
    const isGoogleFormSync = raw.source === "google_form";
    const ip = getClientIp(request);

    // Silent honeypot trap for automated spam bots on public web form
    if (!isGoogleFormSync && typeof raw.hp === "string" && raw.hp.trim().length > 0) {
      return NextResponse.json(
        { ok: false, error: "INVALID_INPUT" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const googleCfg = await getGoogleIntegrationConfig();

    if (isGoogleFormSync) {
      const limit = await checkRateLimitAsync(`intake-gform:${ip}`, 30, 60_000);
      if (!limit.allowed) {
        return NextResponse.json(
          { error: "RATE_LIMITED" },
          { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
        );
      }
      const secretHeader =
        request.headers.get("x-webhook-secret") ||
        (typeof raw.secret === "string" ? raw.secret : null);
      if (!verifyWebhookSecret(secretHeader, googleCfg.webhookSecret)) {
        throw new Problem(403, "INVALID_SECRET");
      }
    } else {
      checkOrigin(request);
      const limit = await checkRateLimitAsync(`intake-web:${ip}`, 10, 5 * 60_000);
      if (!limit.allowed) {
        return NextResponse.json(
          { error: "RATE_LIMITED" },
          { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
        );
      }
    }

    const parsedRaw = cvIntakeSchema.parse(raw.data ?? raw);

    // Server-side authoritative pricing & voucher re-validation (never trust client price math)
    const cms = await getPublicCmsData();
    const svcCfg = mergeServiceConfigFromCms(publicServiceConfig(), cms);
    const allPrices = resolveCareerServicePrices(svcCfg);
    const baseServicePrice = allPrices[parsedRaw.serviceProduct] ?? 0;
    let verifiedVoucherCode = "";
    let authoritativeTotalIdr = baseServicePrice;

    if (parsedRaw.voucherCode.trim()) {
      let vouchers: PromoVoucher[] = DEFAULT_PROMO_VOUCHERS;
      if (configured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
        const { data: dbVouchers, error: vErr } = await readReplicaClient()
          .from("promo_vouchers")
          .select(
            "code,discount_type,discount_value,min_amount,max_uses,used_count,applies_to,active,expires_at,note_id,note_en",
          )
          .returns<PromoVoucher[]>();
        if (!vErr && dbVouchers && dbVouchers.length > 0) {
          vouchers = dbVouchers;
        }
      }
      const check = evaluateVoucher({
        code: parsedRaw.voucherCode,
        amount: baseServicePrice,
        scope: "services",
        vouchers,
      });
      if (check.valid) {
        verifiedVoucherCode = check.voucher.code;
        authoritativeTotalIdr = check.finalAmount;
      }
    }

    const parsed = {
      ...parsedRaw,
      voucherCode: verifiedVoucherCode,
      estimatedTotalIdr: authoritativeTotalIdr,
    };

    const providedCode =
      typeof raw.trackingCode === "string" &&
      /^[A-Z0-9-]{4,24}$/.test(raw.trackingCode.trim().toUpperCase())
        ? raw.trackingCode.trim().toUpperCase()
        : null;
    const trackingCode = providedCode ?? generateTrackingCode();

    const sheetPayload = formatCvIntakeAsSheetPayload(
      parsed,
      trackingCode,
      isGoogleFormSync ? "google_form" : "web",
    );
    const customWaSummary =
      isGoogleFormSync &&
      typeof raw.waSummaryOverride === "string" &&
      raw.waSummaryOverride.trim().length > 0
        ? raw.waSummaryOverride.trim().slice(0, 12000)
        : sheetPayload.waSummary;
    const trackingRecord = buildTrackingRecordFromIntake(parsed, trackingCode);

    // Forward web intake directly to Google Apps Script Web App -> Google Spreadsheet
    // Apps Script always returns HTTP 200 even on script error, so verify JSON body `{ ok: true }`
    let sheetSynced = isGoogleFormSync;
    const webhookUrl = googleCfg.webhookUrl;
    if (!isGoogleFormSync && webhookUrl && /^https:\/\/script\.google\.com\//i.test(webhookUrl)) {
      try {
        const res = await fetch(webhookUrl, {
          method: "POST",
          redirect: "follow",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            secret: googleCfg.webhookSecret,
            ...sheetPayload,
          }),
          signal: AbortSignal.timeout(9000),
        });
        if (res.ok) {
          const text = await res.text();
          try {
            const parsedRes = JSON.parse(text) as { ok?: boolean };
            sheetSynced = parsedRes.ok === true;
          } catch {
            sheetSynced = false;
          }
        } else {
          sheetSynced = false;
        }
      } catch {
        sheetSynced = false;
      }
    }

    let dbSaved = false;
    if (configured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const nowIso = new Date().toISOString();
      const { error: upsertError } = await serviceClient()
        .from("cv_intake_submissions")
        .upsert(
          {
            tracking_code: trackingCode,
            source: isGoogleFormSync ? "google_form" : "web",
            mode: parsed.mode,
            service_product: parsed.serviceProduct,
            product_name_id: trackingRecord.product_name_id,
            product_name_en: trackingRecord.product_name_en,
            client_name: parsed.fullName,
            client_alias: trackingRecord.client_alias,
            phone: parsed.phone,
            email: parsed.email,
            target_role: parsed.targetRole,
            stage: trackingRecord.stage,
            estimated_done_at: trackingRecord.estimated_done_at,
            note_id: trackingRecord.note_id,
            note_en: trackingRecord.note_en,
            payload: parsed,
            wa_summary: customWaSummary,
            sheet_synced: sheetSynced,
            updated_at: nowIso,
          },
          { onConflict: "tracking_code" },
        );
      if (upsertError) {
        throw new Problem(500, "DB_SAVE_FAILED");
      }
      dbSaved = true;

      await recordAuditEvent({
        actorId: null,
        action: isGoogleFormSync ? "cv_intake_google_form" : "cv_intake_web",
        entityType: "cv_intake",
        entityId: trackingCode,
        metadata: {
          mode: parsed.mode,
          serviceProduct: parsed.serviceProduct,
          sheetSynced,
          dbSaved,
        },
      });
    }

    return NextResponse.json(
      {
        ok: true,
        trackingCode,
        trackingRecord,
        sheetSynced,
        dbSaved,
        voucherCode: verifiedVoucherCode,
        estimatedTotalIdr: authoritativeTotalIdr,
        waSummary: customWaSummary,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return answer(error);
  }
}
