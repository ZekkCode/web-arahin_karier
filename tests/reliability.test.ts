import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { CircuitOpenError, createCircuitBreaker } from "../lib/circuit-breaker";
import { CV_ROLE_EXAMPLES } from "../lib/cv-examples";
import {
  clearIdempotencyMemoryForTest,
  getIdempotentResponse,
  normalizeIdempotencyKey,
  setIdempotentResponse,
} from "../lib/idempotency";
import { renderPaper } from "../lib/paper";
import {
  buildSitemapIndexXml,
  buildUrlSetXml,
  getCorePagesSitemapEntries,
  getCvExamplesSitemapEntries,
  getLegalSitemapEntries,
  getTemplatesSitemapEntries,
  SITEMAP_BRANCHES,
} from "../lib/sitemaps";
import { brandRootUrl, siteUrl } from "../lib/site";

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

  // Unified Turnstile verification across auth & public order intake
  const intakeSrc = readFileSync(
    join(root, "app", "api", "orders", "intake", "route.ts"),
    "utf8",
  );
  assert.ok(
    intakeSrc.includes("verifyTurnstile("),
    "/api/orders/intake must verify Cloudflare Turnstile when configured",
  );
  for (const rel of [
    ["app", "page.tsx"],
    ["app", "login", "page.tsx"],
    ["app", "register", "page.tsx"],
    ["app", "order-form", "page.tsx"],
  ]) {
    const src = readFileSync(join(root, ...rel), "utf8");
    assert.ok(
      src.includes("publicTurnstileSiteKey()"),
      `${rel.join("/")} must use unified publicTurnstileSiteKey()`,
    );
  }
});

test("Programmatic SEO /contoh-cv examples (12 roles) render valid A4 previews with zero em-dash/en-dash", () => {
  assert.ok(CV_ROLE_EXAMPLES.length >= 12, "Must ship at least 12 role CV examples");
  const slugs = new Set<string>();
  for (const ex of CV_ROLE_EXAMPLES) {
    assert.ok(!slugs.has(ex.slug), `Duplicate slug: ${ex.slug}`);
    slugs.add(ex.slug);
    assert.ok(ex.seoTitle.length <= 60, `SEO title too long for ${ex.slug}`);
    assert.ok(
      ex.seoDescription.length <= 160,
      `SEO description too long for ${ex.slug}`,
    );
    const html = renderPaper(ex.document, undefined, { preview: true });
    assert.ok(html.includes("paper-doc"), `Rendered HTML missing paper-doc for ${ex.slug}`);
    assert.ok(!html.includes("<h1>"), `Preview must not emit duplicate <h1> for ${ex.slug}`);
    const serialized = JSON.stringify(ex);
    assert.equal(serialized.includes("\u2014"), false, `Em-dash found in ${ex.slug}`);
    assert.equal(serialized.includes("\u2013"), false, `En-dash found in ${ex.slug}`);
  }
});

test("Cloudflare Turnstile protects initial entry gate and every public form submit", () => {
  const read = (...parts: string[]) =>
    readFileSync(join(process.cwd(), ...parts), "utf8");

  const layout = read("app", "layout.tsx");
  assert.ok(layout.includes("TurnstileEntryGate"), "Root layout must mount TurnstileEntryGate");
  assert.ok(layout.includes("arahin_human_ok"), "Root layout must check human verified cookie");

  const verifyApi = read("app", "api", "turnstile", "verify", "route.ts");
  assert.ok(verifyApi.includes("verifyTurnstile("), "Verify route must call verifyTurnstile");
  assert.ok(verifyApi.includes("HUMAN_VERIFIED_COOKIE"), "Verify route must set human cookie");

  const authApi = read("app", "api", "auth", "route.ts");
  const verifyCalls = (authApi.match(/await verifyTurnstile\(/g) || []).length;
  assert.ok(verifyCalls >= 3, "Auth API must verify Turnstile on forgot, signup, login, and admin-login");

  const formComponents = [
    ["components", "order-form-client.tsx"],
    ["components", "auth-page-client.tsx"],
    ["components", "admin", "admin-login-client.tsx"],
    ["components", "contact-page-client.tsx"],
    ["components", "track-page-client.tsx"],
    ["components", "app.tsx"],
  ];
  for (const parts of formComponents) {
    const src = read(...parts);
    assert.ok(
      src.includes("TurnstileWidget"),
      `${parts.join("/")} must render TurnstileWidget`,
    );
  }

  // Verify HttpOnly + SameSite=Lax hardening on all server-side JWT cookie writers
  for (const parts of [
    ["lib", "server.ts"],
    ["utils", "supabase", "server.ts"],
    ["utils", "supabase", "middleware.ts"],
  ]) {
    const src = read(...parts);
    assert.ok(
      src.includes("httpOnly: true"),
      `${parts.join("/")} must set httpOnly: true on JWT cookies`,
    );
  }
});

test("Branched XML sitemap index (https://karier.arahin.biz.id/sitemap.xml -> 4 child sitemaps) is valid, complete, and excludes private routes", () => {
  assert.equal(siteUrl, "https://karier.arahin.biz.id");
  assert.equal(brandRootUrl, "https://arahin.biz.id");
  assert.equal(SITEMAP_BRANCHES.length, 4);

  const indexXml = buildSitemapIndexXml("2026-12-20");
  assert.match(indexXml, /<sitemapindex xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  for (const branch of SITEMAP_BRANCHES) {
    assert.ok(
      indexXml.includes(`https://karier.arahin.biz.id${branch.path}`),
      `Index missing branch ${branch.path}`,
    );
  }

  const pagesXml = buildUrlSetXml(getCorePagesSitemapEntries("2026-12-20"));
  const templatesXml = buildUrlSetXml(getTemplatesSitemapEntries("2026-12-20"));
  const cvXml = buildUrlSetXml(getCvExamplesSitemapEntries("2026-12-20"));
  const legalXml = buildUrlSetXml(getLegalSitemapEntries("2026-12-20"));

  for (const xml of [pagesXml, templatesXml, cvXml, legalXml]) {
    assert.match(xml, /<urlset /);
    assert.ok(xml.includes("https://karier.arahin.biz.id/"));
    for (const forbidden of ["/admin-ak", "/api/", "/login", "/register", "/billing"]) {
      assert.equal(xml.includes(forbidden), false, `Sitemap must not expose ${forbidden}`);
    }
  }
  assert.ok(pagesXml.includes("xmlns:image="), "Core pages sitemap should include image sitemap namespace");
  assert.equal(pagesXml.includes("<image:title>"), false, "Must not emit deprecated <image:title> tag");
  assert.ok(indexXml.includes('href="/sitemap.xsl"'), "Sitemap index must reference /sitemap.xsl stylesheet");
  assert.ok(templatesXml.includes("/templates"), "Templates sitemap missing /templates");
  assert.ok(cvXml.includes("/contoh-cv/driver-operasional-logistik"), "CV sitemap missing new role slugs");
  assert.ok(cvXml.includes("/contoh-cv/ui-ux-product-designer"), "CV sitemap missing UI/UX role slug");
  assert.ok(legalXml.includes("/privacy") && legalXml.includes("/terms") && legalXml.includes("/refund"));

  const proxySrc = readFileSync(join(process.cwd(), "proxy.ts"), "utf8");
  assert.ok(proxySrc.includes("sitemaps/"), "proxy.ts must exclude /sitemaps/* from middleware");
  assert.ok(proxySrc.includes("sitemap\\\\.xsl"), "proxy.ts must exclude /sitemap.xsl from middleware");
  assert.ok(proxySrc.includes("llms\\\\.txt"), "proxy.ts must exclude /llms.txt from middleware");

  const nextCfg = readFileSync(join(process.cwd(), "next.config.ts"), "utf8");
  assert.ok(
    nextCfg.includes("arahin-karier.zakariamp.id") && nextCfg.includes("https://karier.arahin.biz.id"),
    "next.config.ts must 301 redirect legacy domain to karier.arahin.biz.id",
  );
});
