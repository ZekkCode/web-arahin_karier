import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { CircuitOpenError, createCircuitBreaker } from "../lib/circuit-breaker";
import {
  clearIdempotencyMemoryForTest,
  getIdempotentResponse,
  normalizeIdempotencyKey,
  setIdempotentResponse,
} from "../lib/idempotency";

test("Circuit breaker transitions closed -> open -> half_open -> closed cleanly", async () => {
  const breaker = createCircuitBreaker({
    name: "test_upstream",
    failureThreshold: 2,
    cooldownMs: 1000,
  });

  const base = Date.now();
  assert.equal(breaker.snapshot(base).state, "closed");
  assert.equal(breaker.canExecute(base), true);

  breaker.recordFailure(base);
  assert.equal(breaker.snapshot(base).state, "closed");

  breaker.recordFailure(base);
  assert.equal(breaker.snapshot(base).state, "open");
  assert.equal(breaker.canExecute(base + 200), false);

  await assert.rejects(
    () => breaker.execute(async () => "never"),
    (err: unknown) => err instanceof CircuitOpenError,
  );

  // After cooldown passes, state shifts to half_open and allows probe
  assert.equal(breaker.canExecute(base + 1200), true);
  assert.equal(breaker.snapshot(base + 1200).state, "half_open");

  breaker.recordSuccess();
  assert.equal(breaker.snapshot(base + 1201).state, "closed");
  assert.equal(breaker.snapshot(base + 1201).failures, 0);
});

test("Idempotency store validates key format and replays cached responses without duplicate writes", async () => {
  clearIdempotencyMemoryForTest();
  assert.equal(normalizeIdempotencyKey("short"), null);
  assert.equal(normalizeIdempotencyKey("bad key with spaces"), null);
  assert.equal(
    normalizeIdempotencyKey("intake_abc123456789"),
    "intake_abc123456789",
  );

  const key = "intake_order_99887766";
  assert.equal(await getIdempotentResponse("orders-intake", key), null);

  await setIdempotentResponse(
    "orders-intake",
    key,
    { ok: true, trackingCode: "AK-2026-9999" },
    60,
  );

  const replayed = await getIdempotentResponse<{
    ok: boolean;
    trackingCode: string;
  }>("orders-intake", key);
  assert.deepEqual(replayed, { ok: true, trackingCode: "AK-2026-9999" });
  clearIdempotencyMemoryForTest();
});

test("Startup reliability guards: proxy SEO exclusions, Redis webhook limiter, Vercel cron, CI workflow, and CSP analytics", () => {
  const root = process.cwd();
  const proxySrc = readFileSync(join(root, "proxy.ts"), "utf8");
  assert.ok(proxySrc.includes("twitter-image"), "proxy.ts must exclude twitter-image");
  assert.ok(proxySrc.includes("apple-icon"), "proxy.ts must exclude apple-icon.png");
  assert.ok(
    proxySrc.includes("manifest"),
    "proxy.ts must exclude manifest.webmanifest",
  );
  assert.ok(proxySrc.includes("x-request-id"), "proxy.ts must propagate x-request-id");

  const midtransSrc = readFileSync(
    join(root, "app", "api", "payments", "notification", "route.ts"),
    "utf8",
  );
  assert.ok(
    midtransSrc.includes("checkRateLimitAsync"),
    "Midtrans webhook must use distributed checkRateLimitAsync",
  );

  const vercelJson = JSON.parse(
    readFileSync(join(root, "vercel.json"), "utf8"),
  ) as { crons?: { path: string; schedule: string }[] };
  assert.ok(
    vercelJson.crons?.some((c) => c.path === "/api/cron/retry-sheet-sync"),
    "vercel.json must configure Outbox retry cron",
  );

  const ciYml = readFileSync(
    join(root, ".github", "workflows", "ci.yml"),
    "utf8",
  );
  assert.ok(ciYml.includes("npm run typecheck"));
  assert.ok(ciYml.includes("npm run lint"));
  assert.ok(ciYml.includes("npm test"));
  assert.ok(ciYml.includes("npm run build"));

  const nextConfig = readFileSync(join(root, "next.config.ts"), "utf8");
  assert.ok(
    nextConfig.includes("va.vercel-scripts.com"),
    "CSP must permit Vercel Analytics & Speed Insights scripts",
  );
});
