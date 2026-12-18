import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimitAsync, getClientIp } from "@/lib/rate-limit";
import {
  answer,
  checkOrigin,
  loopback,
  verifyTurnstile,
} from "@/lib/server";

export const HUMAN_VERIFIED_COOKIE = "arahin_human_ok";

const verifyPayloadSchema = z.object({
  token: z.string().trim().max(2048).default(""),
});

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const ip = getClientIp(request);
    const rl = await checkRateLimitAsync(
      `turnstile-verify:${ip}`,
      30,
      5 * 60_000,
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED" },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSec) },
        },
      );
    }

    const input = verifyPayloadSchema.parse(await request.json());
    await verifyTurnstile(input.token);

    const response = NextResponse.json({ ok: true });
    response.cookies.set(HUMAN_VERIFIED_COOKIE, "1", {
      httpOnly: true,
      sameSite: "lax",
      secure: !loopback(),
      path: "/",
      maxAge: 60 * 60 * 6,
    });
    return response;
  } catch (error) {
    return answer(error);
  }
}
