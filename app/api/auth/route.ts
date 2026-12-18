import { NextResponse } from "next/server";
import { z } from "zod";
import { safeInternalPath } from "@/lib/intent";
import { checkRateLimitAsync, getClientIp } from "@/lib/rate-limit";
import {
  answer,
  checkOrigin,
  loopback,
  Problem,
  resolveAdminRole,
  resolvedAppOrigin,
  sessionClient,
  verifyTurnstile,
} from "@/lib/server";

const auth = z.object({
  mode: z.enum([
    "signup",
    "login",
    "admin-login",
    "google",
    "logout",
    "forgot",
    "reset-password",
    "mfa-info",
    "mfa-enroll",
    "mfa-verify",
  ]),
  email: z.email().optional(),
  password: z.string().min(8).max(128).optional(),
  token: z.string().max(2048).optional(),
  hp: z.string().max(200).optional(),
  next: z.string().max(500).optional(),
  factorId: z.string().uuid().optional(),
  code: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
});

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const input = auth.parse(await request.json());

    if (
      input.mode === "login" ||
      input.mode === "admin-login" ||
      input.mode === "signup" ||
      input.mode === "forgot" ||
      input.mode === "mfa-verify"
    ) {
      const ip = getClientIp(request);
      const limit = input.mode === "admin-login" ? 6 : 12;
      const rl = await checkRateLimitAsync(`auth:${input.mode}:${ip}`, limit, 5 * 60_000);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: "RATE_LIMITED" },
          {
            status: 429,
            headers: { "Retry-After": String(rl.retryAfterSec) },
          },
        );
      }
    }

    const db = await sessionClient();
    const base = resolvedAppOrigin(request.url);

    if (input.mode === "logout") {
      await db.auth.signOut();
      return NextResponse.json({ ok: true });
    }

    if (input.mode === "forgot") {
      if (!input.email) throw new Problem(400, "INVALID_INPUT");
      await verifyTurnstile(input.token ?? "");
      await db.auth.resetPasswordForEmail(input.email, {
        redirectTo: `${base}/auth/callback?next=%2Freset-password`,
      });
      return NextResponse.json({ ok: true });
    }

    if (input.mode === "reset-password") {
      if (!input.password) throw new Problem(400, "INVALID_INPUT");
      const {
        data: { user },
      } = await db.auth.getUser();
      if (!user) throw new Problem(401, "SIGN_IN");
      const { error } = await db.auth.updateUser({ password: input.password });
      if (error) throw new Problem(400, "AUTH_FAILED");
      return NextResponse.json({ ok: true });
    }

    if (
      input.mode === "mfa-info" ||
      input.mode === "mfa-enroll" ||
      input.mode === "mfa-verify"
    ) {
      const {
        data: { user },
      } = await db.auth.getUser();
      if (!user) throw new Problem(401, "SIGN_IN");
      const role = await resolveAdminRole(
        user.id,
        user.app_metadata.role === "owner",
      );
      if (role !== "owner") throw new Problem(403, "OWNER_REQUIRED");
      const factors = await db.auth.mfa.listFactors();
      if (factors.error) throw new Problem(400, "MFA_FAILED");
      if (input.mode === "mfa-info")
        return NextResponse.json({ factorId: factors.data.totp[0]?.id });
      if (input.mode === "mfa-enroll") {
        if (factors.data.totp.length > 0) throw new Problem(409, "MFA_FAILED");
        for (const factor of factors.data.all.filter(
          (item) => item.status === "unverified",
        ))
          await db.auth.mfa.unenroll({ factorId: factor.id });
        const { data, error } = await db.auth.mfa.enroll({
          factorType: "totp",
          issuer: "Arahin Karier",
        });
        if (error) throw new Problem(400, "MFA_FAILED");
        return NextResponse.json({
          factorId: data.id,
          secret: data.totp.secret,
        });
      }
      if (!input.factorId || !input.code)
        throw new Problem(400, "INVALID_INPUT");
      const { error } = await db.auth.mfa.challengeAndVerify({
        factorId: input.factorId,
        code: input.code,
      });
      if (error) throw new Problem(400, "MFA_FAILED");
      return NextResponse.json({ ok: true });
    }

    const safeNext = safeInternalPath(input.next);
    const callbackUrl = safeNext
      ? `${base}/auth/callback?next=${encodeURIComponent(safeNext)}`
      : `${base}/auth/callback`;

    if (input.mode === "google") {
      if (process.env.GOOGLE_LOGIN_ENABLED !== "true")
        throw new Problem(503, "GOOGLE_SETUP");
      const { data, error } = await db.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callbackUrl },
      });
      if (error) throw new Problem(400, "AUTH_FAILED");
      return NextResponse.json({ url: data.url });
    }

    if (!input.email || !input.password)
      throw new Problem(400, "INVALID_INPUT");

    if (input.mode === "signup") {
      if (input.hp && input.hp.trim().length > 0) {
        throw new Problem(400, "INVALID_INPUT");
      }
      await verifyTurnstile(input.token ?? "");
      const { data, error } = await db.auth.signUp({
        email: input.email,
        password: input.password,
        options: { emailRedirectTo: callbackUrl },
      });
      if (error) throw new Problem(400, "SIGNUP_FAILED");
      return NextResponse.json({ verify: !data.session });
    }

    await verifyTurnstile(input.token ?? "");
    const { data: loginData, error } = await db.auth.signInWithPassword({
      email: input.email,
      password: input.password,
    });
    if (error || !loginData.user) throw new Problem(400, "AUTH_FAILED");

    if (input.mode === "admin-login") {
      const role = await resolveAdminRole(
        loginData.user.id,
        loginData.user.app_metadata.role === "owner",
      );
      if (!role) {
        await db.auth.signOut();
        throw new Problem(403, "ADMIN_REQUIRED");
      }
      if (role === "owner" && !loopback()) {
        const { data: aal } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
        if (aal?.currentLevel !== "aal2") {
          const factors = await db.auth.mfa.listFactors();
          const totp = factors.data?.totp ?? [];
          return NextResponse.json({
            ok: true,
            role,
            mfaRequired: true,
            enrolled: totp.length > 0,
            factorId: totp[0]?.id ?? null,
          });
        }
      }
      return NextResponse.json({ ok: true, role, mfaRequired: false });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return answer(error);
  }
}
