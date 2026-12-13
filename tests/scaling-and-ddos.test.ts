import { test } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PdfBusyError, PdfConcurrencyLimiter } from "../lib/pdf";

const mod = Module as unknown as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};
const originalLoad = mod._load;
mod._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, parent, isMain);
};

test("PdfConcurrencyLimiter enforces max concurrency, queues bounded tasks, and throws PdfBusyError on overflow", async () => {
  const limiter = new PdfConcurrencyLimiter(2, 1, 5000);
  let active = 0;
  let peakActive = 0;

  const makeJob = (ms: number) =>
    limiter.run(async () => {
      active += 1;
      peakActive = Math.max(peakActive, active);
      await new Promise((r) => setTimeout(r, ms));
      active -= 1;
      return "ok";
    });

  // 2 active + 1 queued = allowed; 4th concurrent job must be rejected with 503 PDF_BUSY
  const j1 = makeJob(60);
  const j2 = makeJob(60);
  const j3 = makeJob(20);

  await assert.rejects(
    () => makeJob(20),
    (err: unknown) =>
      err instanceof PdfBusyError && err.status === 503 && err.code === "PDF_BUSY",
  );

  const results = await Promise.all([j1, j2, j3]);
  assert.deepEqual(results, ["ok", "ok", "ok"]);
  assert.equal(peakActive, 2);
  assert.equal(limiter.stats().active, 0);
  assert.equal(limiter.stats().queued, 0);
});

test("checkRateLimitAsync enforces limits in memory mode and fails safe when Redis is unreachable", async () => {
  const { checkRateLimit, checkRateLimitAsync } = await import("../lib/rate-limit");
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  try {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    const key = `test-mem-${Date.now()}`;
    const r1 = await checkRateLimitAsync(key, 2, 10_000);
    const r2 = await checkRateLimitAsync(key, 2, 10_000);
    const r3 = await checkRateLimitAsync(key, 2, 10_000);
    assert.equal(r1.allowed, true);
    assert.equal(r1.backend, "memory");
    assert.equal(r2.allowed, true);
    assert.equal(r3.allowed, false);

    // Unreachable Redis endpoint must fail safe cleanly to memory backend (never throw)
    process.env.UPSTASH_REDIS_REST_URL = "http://127.0.0.1:1";
    process.env.UPSTASH_REDIS_REST_TOKEN = "dummy-token";
    const key2 = `test-failsafe-${Date.now()}`;
    const fs1 = await checkRateLimitAsync(key2, 2, 10_000);
    assert.equal(fs1.allowed, true);
    assert.equal(fs1.backend, "memory");

    // Sync helper stays compatible
    const syncRes = checkRateLimit(`test-sync-${Date.now()}`, 1, 10_000);
    assert.equal(syncRes.allowed, true);
  } finally {
    if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    if (prevToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
  }
});

test("Nginx anti-DDoS LB config and scale compose stack define microcache, rate limits, and PDF worker offload", async () => {
  const [nginxConf, scaleCompose] = await Promise.all([
    readFile(resolve(process.cwd(), "nginx/load-balancer.conf"), "utf8"),
    readFile(resolve(process.cwd(), "docker-compose.scale.yml"), "utf8"),
  ]);

  assert.ok(nginxConf.includes("limit_conn perip_conn"), "Must cap simultaneous connections per IP");
  assert.ok(nginxConf.includes("zone=intake_limit"), "Must rate-limit /api/orders/intake at edge");
  assert.ok(nginxConf.includes("zone=track_limit"), "Must rate-limit /api/track at edge");
  assert.ok(nginxConf.includes("zone=voucher_limit"), "Must rate-limit /api/vouchers/validate at edge");
  assert.ok(nginxConf.includes("proxy_cache_lock on"), "Must enable cache stampede protection");
  assert.ok(nginxConf.includes('~*sb-'), "Must bypass public microcache when Supabase session cookie exists");
  assert.ok(nginxConf.includes("return 444"), "Must drop exploit scanner probes at edge");
  assert.ok(scaleCompose.includes("pdf-worker:"), "Scale stack must isolate Chromium PDF worker service");
  assert.ok(scaleCompose.includes("PDF_WORKER_URL"), "Web replicas must offload PDF renders to pdf-worker");
});
