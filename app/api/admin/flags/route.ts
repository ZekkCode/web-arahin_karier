import { NextResponse } from "next/server";
import { featureFlagUpdateSchema, DEFAULT_FEATURE_FLAGS } from "@/lib/feature-flags";
import { getRequestId } from "@/lib/observability";
import {
  answer,
  checkOrigin,
  configured,
  getFeatureFlags,
  invalidatePublicCmsCache,
  Problem,
  recordAuditEvent,
  requireAdmin,
  serviceClient,
} from "@/lib/server";

export async function GET() {
  try {
    if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({
        setupMode: true,
        flags: DEFAULT_FEATURE_FLAGS,
      });
    }
    await requireAdmin("dashboard:read");
    const flags = await getFeatureFlags();
    return NextResponse.json(
      { setupMode: false, flags },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return answer(error);
  }
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    checkOrigin(request);
    const body = featureFlagUpdateSchema.parse(await request.json());

    if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ ok: true, setupMode: true, flag: body });
    }

    // Zero-Trust Least Privilege: only Owner (integrations:write) can mutate live kill-switches / canary %
    const { user } = await requireAdmin("integrations:write");
    const def = DEFAULT_FEATURE_FLAGS.find((f) => f.key === body.key);
    const { error } = await serviceClient()
      .from("feature_flags")
      .upsert(
        {
          key: body.key,
          label_id: def?.label_id || body.key,
          label_en: def?.label_en || body.key,
          description_id: def?.description_id || "",
          enabled: body.enabled,
          rollout_percent: body.rollout_percent,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "key" },
      );

    if (error) {
      if (error.code === "42P01" || error.code === "PGRST205") {
        throw new Problem(503, "MIGRATION_12_REQUIRED");
      }
      throw error;
    }

    await recordAuditEvent({
      actorId: user.id,
      action: "feature_flag_update",
      entityType: "feature_flag",
      entityId: body.key,
      metadata: {
        requestId,
        enabled: body.enabled,
        rollout_percent: body.rollout_percent,
      },
    });
    invalidatePublicCmsCache();

    return NextResponse.json(
      { ok: true, requestId, flag: body },
      { headers: { "Cache-Control": "no-store", "x-request-id": requestId } },
    );
  } catch (error) {
    return answer(error, requestId);
  }
}
