import { aiGatewayBreaker, googleAppsScriptBreaker } from "./circuit-breaker";
import { liveOrderLoadShedder } from "./order-fsm";

export type SloSample = {
  route: string;
  status: number;
  latencyMs: number;
  ts: number;
};

export type SloSnapshot = {
  sloTargetPercent: number;
  monthlyErrorBudgetMinutes: number;
  windowRequests: number;
  window5xx: number;
  availabilityPercent: number;
  errorBudgetRemainingPercent: number;
  latencyP50Ms: number;
  latencyP95Ms: number;
  region: string;
  poolerMode: "supavisor-https";
  coldStartStatus: "cold" | "warm";
  uptimeSec: number;
  inFlightOrders: number;
  circuits: {
    googleAppsScript: string;
    aiGateway: string;
  };
};

const SLO_TARGET = 99.9;
const MONTHLY_BUDGET_MINUTES = 43.2; // 0.1% of 30 days (43,200 minutes)
const MAX_SAMPLES = 500;
const samples: SloSample[] = [];
const processBootedAt = Date.now();

export function recordSloSample(sample: Omit<SloSample, "ts">) {
  samples.push({
    ...sample,
    latencyMs: Math.max(0, Math.round(sample.latencyMs)),
    ts: Date.now(),
  });
  if (samples.length > MAX_SAMPLES) {
    samples.splice(0, samples.length - MAX_SAMPLES);
  }
}

function pct(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.floor((p / 100) * sorted.length),
  );
  return sorted[idx] ?? 0;
}

export function getSloSnapshot(): SloSnapshot {
  const total = samples.length;
  const errors5xx = samples.filter((s) => s.status >= 500).length;
  const availability =
    total === 0 ? 100 : Number((((total - errors5xx) / total) * 100).toFixed(3));

  // Error budget allowance = (100 - SLO_TARGET) = 0.1%
  const allowedErrorRate = (100 - SLO_TARGET) / 100;
  const actualErrorRate = total === 0 ? 0 : errors5xx / total;
  const budgetBurnRatio =
    allowedErrorRate > 0 ? actualErrorRate / allowedErrorRate : 0;
  const errorBudgetRemainingPercent = Number(
    Math.max(0, (1 - budgetBurnRatio) * 100).toFixed(1),
  );

  const sortedLatencies = samples
    .map((s) => s.latencyMs)
    .sort((a, b) => a - b);

  const uptimeSec = Math.max(0, Math.round((Date.now() - processBootedAt) / 1000));

  return {
    sloTargetPercent: SLO_TARGET,
    monthlyErrorBudgetMinutes: MONTHLY_BUDGET_MINUTES,
    windowRequests: total,
    window5xx: errors5xx,
    availabilityPercent: availability,
    errorBudgetRemainingPercent,
    latencyP50Ms: pct(sortedLatencies, 50),
    latencyP95Ms: pct(sortedLatencies, 95),
    region: process.env.VERCEL_REGION || "local",
    poolerMode: "supavisor-https",
    coldStartStatus: uptimeSec < 15 ? "cold" : "warm",
    uptimeSec,
    inFlightOrders: liveOrderLoadShedder.current(),
    circuits: {
      googleAppsScript: googleAppsScriptBreaker.snapshot().state,
      aiGateway: aiGatewayBreaker.snapshot().state,
    },
  };
}

export function clearSloSamplesForTest() {
  samples.length = 0;
}
