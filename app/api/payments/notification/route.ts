import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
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
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`webhook:midtrans:${ip}`, 60, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { code: "RATE_LIMITED" },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
      );
    }
    const input = (await request.json()) as Record<string, unknown>;
    if (!verifyMidtransSignature(input)) {
      throw new Problem(403, "INVALID_SIGNATURE");
    }
    const id = uuid.safeParse(input.order_id);
    if (id.success) await reconcilePayment(id.data);
    return NextResponse.json({ received: true });
  } catch (error) {
    return answer(error);
  }
}
