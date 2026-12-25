import { timingSafeEqual } from "node:crypto";
import { after, NextResponse } from "next/server";
import { mergeServiceConfigFromCms } from "@/lib/cms";
import {
  buildTrackingRecordFromIntake,
  cvIntakeSchema,
  getServiceFieldIssues,
  formatCvIntakeAsSheetPayload,
  generateTrackingCode,
} from "@/lib/cv-intake";
import { isFeatureFlagActive } from "@/lib/feature-flags";
import {
  getIdempotentResponse,
  normalizeIdempotencyKey,
  setIdempotentResponse,
} from "@/lib/idempotency";
import { getRequestId, logStructured, notifyNewOrderEvent } from "@/lib/observability";
import { liveOrderLoadShedder } from "@/lib/order-fsm";
import { checkRateLimitAsync, getClientIp } from "@/lib/rate-limit";
import {
  answer,
  checkOrigin,
  claimVoucherAtomically,
  configured,
  getFeatureFlags,
  getGoogleIntegrationConfig,
  getPublicCmsData,
  getPublicVouchers,
  invalidatePublicCmsCache,
  Problem,
  publicServiceConfig,
  recordAuditEvent,
  releaseVoucherAtomically,
  serviceClient,
  verifyTurnstile,
} from "@/lib/server";
import { resolveCareerServicePrices } from "@/lib/service-config";
import { pushPayloadToGoogleSheet } from "@/lib/sheet-sync";
import { recordSloSample } from "@/lib/slo";
import { evaluateVoucher } from "@/lib/vouchers";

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
  const startedAt = Date.now();
  const requestId = getRequestId(request);
  let releaseSlot: (() => void) | null = null;
  try {
    releaseSlot = liveOrderLoadShedder.acquire();
    const rawBody = await request.json();
    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      throw new Problem(400, "INVALID_INPUT");
    }
    const raw = rawBody as Record<string, unknown>;
    const isGoogleFormSync = raw.source === "google_form";
    const ip = getClientIp(request);

    // Silent honeypot trap for automated spam bots on public web form
    if (!isGoogleFormSync && typeof raw.hp === "string" && raw.hp.trim().length > 0) {
      return NextResponse.json(
        { ok: false, error: "INVALID_INPUT" },
        {
          status: 400,
          headers: { "Cache-Control": "no-store", "x-request-id": requestId },
        },
      );
    }

    const googleCfg = await getGoogleIntegrationConfig();

    if (isGoogleFormSync) {
      const limit = await checkRateLimitAsync(`intake-gform:${ip}`, 30, 60_000);
      if (!limit.allowed) {
        return NextResponse.json(
          { error: "RATE_LIMITED" },
          {
            status: 429,
            headers: {
              "Retry-After": String(limit.retryAfterSec),
              "x-request-id": requestId,
            },
          },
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
          {
            status: 429,
            headers: {
              "Retry-After": String(limit.retryAfterSec),
              "x-request-id": requestId,
            },
          },
        );
      }
      await verifyTurnstile(
        typeof raw.turnstileToken === "string" ? raw.turnstileToken : "",
      );
      const flags = await getFeatureFlags();
      if (!isFeatureFlagActive(flags, "order_form_open", ip)) {
        throw new Problem(503, "ORDER_PAUSED");
      }
    }

    // Idempotency-Key deduplication: prevents duplicate orders on double-click or flaky retries
    const idempotencyKey = normalizeIdempotencyKey(
      request.headers.get("idempotency-key") ||
        (typeof raw.idempotencyKey === "string" ? raw.idempotencyKey : null),
    );
    if (!isGoogleFormSync && idempotencyKey) {
      const replayed = await getIdempotentResponse<Record<string, unknown>>(
        "orders-intake",
        idempotencyKey,
      );
      if (replayed) {
        logStructured("info", "order_intake_idempotent_replay", {
          requestId,
          trackingCode: replayed.trackingCode,
        });
        return NextResponse.json(replayed, {
          status: 200,
          headers: {
            "Cache-Control": "no-store",
            "x-request-id": requestId,
            "x-idempotent-replayed": "true",
          },
        });
      }
    }

    const parsedRaw = cvIntakeSchema.parse(raw.data ?? raw);
    if (!isGoogleFormSync && getServiceFieldIssues(parsedRaw).length > 0) {
      throw new Problem(400, "INVALID_INPUT");
    }

    // Server-side authoritative pricing & cached voucher re-validation (never trust client math)
    const [cms, vouchers] = await Promise.all([
      getPublicCmsData(),
      parsedRaw.voucherCode.trim() ? getPublicVouchers() : Promise.resolve([]),
    ]);
    const svcCfg = mergeServiceConfigFromCms(publicServiceConfig(), cms);
    const allPrices = resolveCareerServicePrices(svcCfg);
    const baseServicePrice = allPrices[parsedRaw.serviceProduct] ?? 0;
    let verifiedVoucherCode = "";
    let authoritativeTotalIdr = baseServicePrice;

    if (parsedRaw.voucherCode.trim() && vouchers.length > 0) {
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

    // 1. Save to Supabase FIRST so orders are never blocked or lost by Google Apps Script's 30-concurrent ceiling
    let dbSaved = false;
    let voucherClaimed = false;
    const dbReady = configured() && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
    if (dbReady) {
      if (verifiedVoucherCode) {
        const claim = await claimVoucherAtomically(verifiedVoucherCode);
        if (!claim.claimed) {
          throw new Problem(409, "VOUCHER_EXHAUSTED");
        }
        voucherClaimed = !claim.usedFallback;
      }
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
            sheet_synced: isGoogleFormSync,
            updated_at: nowIso,
          },
          { onConflict: "tracking_code" },
        );
      if (upsertError) {
        if (voucherClaimed && verifiedVoucherCode) {
          await releaseVoucherAtomically(verifiedVoucherCode);
        }
        throw new Problem(500, "DB_SAVE_FAILED");
      }
      if (voucherClaimed) {
        invalidatePublicCmsCache();
      }
      dbSaved = true;
    }

    // 2. Non-blocking Google Apps Script sync (behind Circuit Breaker) + audit log via Next.js after()
    const webhookUrl = googleCfg.webhookUrl;
    const shouldSyncSheet =
      !isGoogleFormSync &&
      Boolean(webhookUrl) &&
      /^https:\/\/script\.google\.com\//i.test(webhookUrl);

    if (shouldSyncSheet || dbSaved) {
      after(async () => {
        let synced = isGoogleFormSync;
        if (shouldSyncSheet) {
          const attempt = await pushPayloadToGoogleSheet({
            webhookUrl,
            webhookSecret: googleCfg.webhookSecret,
            sheetPayload,
            trackingCode,
            requestId,
          });
          synced = attempt.synced;

          if (synced && dbSaved) {
            try {
              await serviceClient()
                .from("cv_intake_submissions")
                .update({
                  sheet_synced: true,
                  updated_at: new Date().toISOString(),
                })
                .eq("tracking_code", trackingCode);
            } catch {
              // Order is already persisted in Supabase; Outbox cron / Admin resync can retry
            }
          }
        }

        if (dbSaved) {
          await recordAuditEvent({
            actorId: null,
            action: isGoogleFormSync ? "cv_intake_google_form" : "cv_intake_web",
            entityType: "cv_intake",
            entityId: trackingCode,
            metadata: {
              requestId,
              mode: parsed.mode,
              serviceProduct: parsed.serviceProduct,
              sheetSynced: synced,
              dbSaved,
            },
          });
        }

        await notifyNewOrderEvent({
          trackingCode,
          clientAlias: trackingRecord.client_alias,
          productName: trackingRecord.product_name_id,
          targetRole: parsed.targetRole,
          totalIdr: authoritativeTotalIdr,
          voucherCode: verifiedVoucherCode || undefined,
          source: isGoogleFormSync ? "google_form" : "web",
        });
      });
    }

    const responseBody = {
      ok: true,
      requestId,
      trackingCode,
      trackingRecord,
      sheetSynced: isGoogleFormSync,
      sheetQueued: shouldSyncSheet,
      dbSaved,
      voucherCode: verifiedVoucherCode,
      estimatedTotalIdr: authoritativeTotalIdr,
      waSummary: customWaSummary,
    };

    if (!isGoogleFormSync && idempotencyKey) {
      await setIdempotentResponse("orders-intake", idempotencyKey, responseBody, 900);
    }

    logStructured("info", "order_intake_accepted", {
      requestId,
      trackingCode,
      source: isGoogleFormSync ? "google_form" : "web",
      serviceProduct: parsed.serviceProduct,
      dbSaved,
      sheetQueued: shouldSyncSheet,
    });

    recordSloSample({
      route: "/api/orders/intake",
      status: 200,
      latencyMs: Date.now() - startedAt,
    });

    return NextResponse.json(responseBody, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "x-request-id": requestId,
      },
    });
  } catch (error) {
    return answer(error, requestId);
  } finally {
    releaseSlot?.();
  }
}
