import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestId, logStructured, notifyOpsAlert } from "@/lib/observability";
import { checkRateLimitAsync, getClientIp } from "@/lib/rate-limit";
import { answer, checkOrigin } from "@/lib/server";

const clientErrorSchema = z.object({
  digest: z.string().trim().max(120).optional().default(""),
  path: z.string().trim().max(240).optional().default(""),
  message: z.string().trim().max(240).optional().default("Unhandled client error"),
});

/**
 * Lightweight frontend crash beacon called by `app/error.tsx`.
 * Rate-limited, origin-checked, zero PII stored; forwards digest to structured
 * logs and optional ops webhook (`ALERT_WEBHOOK_URL`).
 */
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    checkOrigin(request);
    const ip = getClientIp(request);
    const limit = await checkRateLimitAsync(`client-error:${ip}`, 10, 60_000);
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

    const parsed = clientErrorSchema.parse(await request.json());
    logStructured("error", "client_boundary_error", {
      requestId,
      digest: parsed.digest,
      path: parsed.path,
      message: parsed.message,
    });
    await notifyOpsAlert("client_boundary_error", {
      requestId,
      digest: parsed.digest || "none",
      path: parsed.path || "unknown",
    });

    return NextResponse.json(
      { ok: true, requestId },
      {
        status: 202,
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
