import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getRequestId, logStructured } from "@/lib/observability";
import { answer, configured, invalidatePublicCmsCache, Problem, serviceClient } from "@/lib/server";
import { retryPendingSheetSyncs } from "@/lib/sheet-sync";

export const dynamic = "force-dynamic";

function verifyCronSecret(provided: string | null, expected: string): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Scheduled Outbox Retry endpoint for failed Google Sheet sync rows.
 * Triggered daily by Vercel Cron (`vercel.json`) or external scheduler with
 * `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const expectedSecret = process.env.CRON_SECRET?.trim() || "";
    if (!expectedSecret) {
      throw new Problem(503, "CRON_NOT_CONFIGURED");
    }
    const authHeader = request.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : null;

    if (!verifyCronSecret(token, expectedSecret)) {
      logStructured("warn", "cron_retry_unauthorized", { requestId });
      throw new Problem(401, "UNAUTHORIZED");
    }

    const summary = await retryPendingSheetSyncs({ limit: 25, requestId });

    // Sweep unpaid expired (>24h) gateway orders & release reserved promo vouchers
    let expiredSweep = { sweptCount: 0, releasedVouchers: 0 };
    if (configured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const { data: sweepRows, error: sweepErr } = await serviceClient().rpc(
        "sweep_expired_orders",
        { p_limit: 50 },
      );
      if (!sweepErr && Array.isArray(sweepRows) && sweepRows[0]) {
        const first = sweepRows[0] as {
          swept_count?: number;
          released_vouchers?: number;
        };
        expiredSweep = {
          sweptCount: Number(first.swept_count || 0),
          releasedVouchers: Number(first.released_vouchers || 0),
        };
        if (expiredSweep.releasedVouchers > 0) {
          invalidatePublicCmsCache();
        }
      }
    }

    return NextResponse.json(
      { ok: true, requestId, ...summary, expiredSweep },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "x-request-id": requestId,
        },
      },
    );
  } catch (error) {
    return answer(error, requestId);
  }
}
