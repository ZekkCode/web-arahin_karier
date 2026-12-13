import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimitAsync, getClientIp } from "@/lib/rate-limit";
import { answer, configured, readReplicaClient } from "@/lib/server";
import {
  DEFAULT_PROMO_VOUCHERS,
  evaluateVoucher,
  type PromoVoucher,
} from "@/lib/vouchers";

const validateInput = z.object({
  code: z.string().trim().min(1).max(32),
  amount: z.number().int().min(0).max(10_000_000),
  scope: z.enum(["plans", "services"]).default("plans"),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = await checkRateLimitAsync(`voucher:${ip}`, 30, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED" },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
      );
    }

    const body = validateInput.parse(await request.json());
    let vouchers: PromoVoucher[] = DEFAULT_PROMO_VOUCHERS;

    if (configured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const { data, error } = await readReplicaClient()
        .from("promo_vouchers")
        .select(
          "code,discount_type,discount_value,min_amount,max_uses,used_count,applies_to,active,expires_at,note_id,note_en",
        )
        .returns<PromoVoucher[]>();
      if (!error && data && data.length > 0) {
        vouchers = data;
      }
    }

    const result = evaluateVoucher({
      code: body.code,
      amount: body.amount,
      scope: body.scope,
      vouchers,
    });

    if (!result.valid) {
      return NextResponse.json(result, {
        status: 400,
        headers: { "Cache-Control": "no-store" },
      });
    }

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return answer(error);
  }
}
