import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getRequestId, logStructured } from "@/lib/observability";
import { checkRateLimitAsync, getClientIp } from "@/lib/rate-limit";
import { answer, Problem } from "@/lib/server";
import { reconcilePayment } from "@/lib/integrations";
import { uuid } from "@/lib/model";

function verifyMidtransSignature(payload: {
  order_id?: unknown;
  status_code?: unknown;
  gross_amount?: unknown;
  signature_key?: unknown;
}): boolean {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey) {
    throw new Problem(503, "GATEWAY_SETUP");
  }
  if (
    typeof payload.order_id !== "string" ||
    typeof payload.status_code !== "string" ||
    typeof payload.gross_amount !== "string" ||
    typeof payload.signature_key !== "string"
  ) {
    return false;
  }
  const expected = createHash("sha512")
    .update(`${payload.order_id}${payload.status_code}${payload.gross_amount}${serverKey}`)
    .digest("hex");
  const providedBuf = Buffer.from(payload.signature_key.toLowerCase(), "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (providedBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(providedBuf, expectedBuf);
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const ip = getClientIp(request);
    const limit = await checkRateLimitAsync(`webhook:midtrans:${ip}`, 60, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { code: "RATE_LIMITED" },
        {
          status: 429,
          headers: {
            "Retry-After": String(limit.retryAfterSec),
            "x-request-id": requestId,
          },
        },
      );
    }
    const input = (await request.json()) as Record<string, unknown>;
    if (!verifyMidtransSignature(input)) {
      logStructured("warn", "midtrans_invalid_signature", { requestId });
      throw new Problem(403, "INVALID_SIGNATURE");
    }
    const id = uuid.safeParse(input.order_id);
    if (id.success) await reconcilePayment(id.data);
    logStructured("info", "midtrans_webhook_processed", {
      requestId,
      orderValid: id.success,
    });
    return NextResponse.json(
      { received: true, requestId },
      { headers: { "x-request-id": requestId } },
    );
  } catch (error) {
    return answer(error, requestId);
  }
}
