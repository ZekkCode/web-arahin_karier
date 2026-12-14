import os from "node:os";
import { NextResponse } from "next/server";
import { configured, serviceClient } from "@/lib/server";
import { getSloSnapshot } from "@/lib/slo";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const startedAt = Date.now();
  const mode = new URL(request.url).searchParams.get("mode");
  const instanceId = process.env.INSTANCE_ID || os.hostname();
  const slo = getSloSnapshot();

  // Fast liveness probe for high-frequency Load Balancer checks (?mode=live)
  if (mode === "live") {
    return NextResponse.json(
      {
        status: "ok",
        mode: "live",
        instanceId,
        region: slo.region,
        coldStartStatus: slo.coldStartStatus,
        poolerMode: slo.poolerMode,
        uptimeSec: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  let dbStatus: "ok" | "unconfigured" | "error" = "unconfigured";

  if (configured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const { error } = await serviceClient()
        .from("cms_site_settings")
        .select("id")
        .limit(1);
      dbStatus = error ? "error" : "ok";
    } catch {
      dbStatus = "error";
    }
  }

  const healthy = dbStatus !== "error";
  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      db: dbStatus,
      instanceId,
      region: slo.region,
      coldStartStatus: slo.coldStartStatus,
      poolerMode: slo.poolerMode,
      slo: {
        targetPercent: slo.sloTargetPercent,
        availabilityPercent: slo.availabilityPercent,
        errorBudgetRemainingPercent: slo.errorBudgetRemainingPercent,
        latencyP95Ms: slo.latencyP95Ms,
        circuits: slo.circuits,
      },
      uptimeSec: Math.round(process.uptime()),
      latencyMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    },
    {
      status: healthy ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
