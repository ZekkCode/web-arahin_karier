import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getRequestId, logStructured } from "@/lib/observability";
import { answer, Problem } from "@/lib/server";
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
    return NextResponse.json(
      { ok: true, requestId, ...summary },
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
