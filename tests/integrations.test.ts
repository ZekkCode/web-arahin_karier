import { test } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const mod = Module as unknown as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};
const originalLoad = mod._load;
mod._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, parent, isMain);
};

function collectPublicSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      results.push(...collectPublicSourceFiles(full));
    } else if (/\.(ts|tsx|css|mjs)$/.test(name)) {
      results.push(full);
    }
  }
  return results;
}

test("public frontend and server source never embed private owner CV contact data", async () => {
  const root = join(import.meta.dirname, "..");
  const files = [
    ...collectPublicSourceFiles(join(root, "app")),
    ...collectPublicSourceFiles(join(root, "components")),
    ...collectPublicSourceFiles(join(root, "lib")),
  ];
  for (const file of files) {
    const src = readFileSync(file, "utf8");
    assert.doesNotMatch(src, /owner-cv\.json/);
    assert.doesNotMatch(src, /zakariamujur6@gmail\.com/i);
    assert.doesNotMatch(src, /0881081772005/);
    // Enforce zero em-dash and en-dash across all public/admin UI, CSS, and library copy
    assert.doesNotMatch(src, /\u2014/, `Em-dash found in ${file}`);
    assert.doesNotMatch(src, /\u2013/, `En-dash found in ${file}`);
    // Founder name lives in lib/site.ts (`founder`) for /about, llms.txt, and JSON-LD. Besides that, only
    // components/landing.tsx (or components/app.tsx) may credit it, so it never leaks in from the private owner CV.
    if (
      !file.endsWith(join("components", "app.tsx")) &&
      !file.endsWith(join("components", "landing.tsx")) &&
      !file.endsWith(join("lib", "site.ts"))
    ) {
      assert.doesNotMatch(src, /Zakaria Mujur Prasetyo/i);
    }
  }
  const { sample } = await import("../lib/model");
  assert.doesNotMatch(JSON.stringify(sample), /Zakaria/i);
  const landingSrc = readFileSync(join(root, "components", "landing.tsx"), "utf8");
  assert.doesNotMatch(landingSrc, /\u2014/);
  const waModalSrc = readFileSync(
    join(root, "components", "whatsapp-order-modal.tsx"),
    "utf8",
  );
  assert.doesNotMatch(waModalSrc, /\u2014/);

  // Verify bundled fallback fonts only include SIL OFL 1.1 families + licenses (zero Windows/Office fonts)
  const fontsDir = join(root, "public", "fonts");
  const fontFiles = readdirSync(fontsDir);
  for (const name of fontFiles) {
    assert.doesNotMatch(
      name,
      /^(arial|calibri|helvetica|aptos|times|cambria|georgia|gara)/i,
    );
  }
  for (const slug of [
    "arimo",
    "carlito",
    "tinos",
    "caladea",
    "gelasio",
    "eb-garamond",
  ]) {
    assert.ok(fontFiles.includes(`${slug}-latin-400-normal.woff2`));
    assert.ok(fontFiles.includes(`${slug}-latin-700-normal.woff2`));
    assert.ok(fontFiles.includes(`LICENSE-${slug}.txt`));
  }
});

test("ownerCvId is deterministic per user UUID and independent of display name or draft title", async () => {
  const { ownerCvId } = await import("../lib/owner");
  const idA1 = ownerCvId("00000000-0000-4000-8000-000000000001");
  const idA2 = ownerCvId("00000000-0000-4000-8000-000000000001");
  const idB = ownerCvId("11111111-1111-4111-8111-111111111111");
  assert.equal(idA1, idA2);
  assert.notEqual(idA1, idB);
  assert.match(
    idA1,
    /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/,
  );
});

test("AI integration redacts personal contact data, validates output, and handles provider failures", async () => {
  const { aiInput, suggest } = await import("../lib/integrations");
  const { Problem } = await import("../lib/server");

  // Tailor requires job description
  assert.equal(
    aiInput.safeParse({
      action: "tailor",
      language: "id",
      text: "Desainer UI",
      job: "",
    }).success,
    false,
  );

  const originalFetch = globalThis.fetch;
  const envBackup = { ...process.env };
  try {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;
    await assert.rejects(
      suggest({ action: "polish", language: "id", text: "Ringkasan fiktif." }),
      (err: unknown) => err instanceof Problem && err.code === "AI_SETUP",
    );

    // Gemini valid + PII redaction check
    process.env.AI_PROVIDER = "gemini";
    process.env.GEMINI_API_KEY = "test-gemini-key";
    process.env.GEMINI_MODEL = "gemini-2.5-flash";

    let capturedBody = "";
    globalThis.fetch = async (_input, init) => {
      capturedBody = String(init?.body ?? "");
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: "  Desainer produk berfokus aksesibilitas.  " }],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const geminiOut = await suggest({
      action: "tailor",
      language: "id",
      text: "Hubungi saya di nadia@example.com atau 081234567890 dan https://example.com/cv",
      job: "Lowongan UI Designer di https://jobs.example.com",
    });
    assert.equal(geminiOut, "Desainer produk berfokus aksesibilitas.");
    assert.doesNotMatch(capturedBody, /nadia@example\.com/);
    assert.doesNotMatch(capturedBody, /081234567890/);
    assert.doesNotMatch(capturedBody, /https:\/\/example\.com/);
    assert.match(capturedBody, /\[email\]/);
    assert.match(capturedBody, /\[phone\]/);
    assert.match(capturedBody, /\[link\]/);

    // OpenAI valid translation
    process.env.AI_PROVIDER = "openai";
    process.env.OPENAI_API_KEY = "test-openai-key";
    process.env.OPENAI_MODEL = "gpt-4o-mini";
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: "Translated English summary." } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    const openAiOut = await suggest({
      action: "translate",
      language: "en",
      text: "Ringkasan bahasa Indonesia.",
    });
    assert.equal(openAiOut, "Translated English summary.");

    // Vercel AI Gateway provider branch (OpenAI-compatible endpoint with PII redaction)
    delete process.env.AI_PROVIDER;
    delete process.env.OPENAI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    process.env.AI_GATEWAY_API_KEY = "vck_fixture_gateway_key";
    process.env.AI_GATEWAY_MODEL = "google/gemini-2.5-flash-lite";
    let gwUrl = "";
    let gwAuth = "";
    globalThis.fetch = async (url, init) => {
      gwUrl = String(url);
      gwAuth = (init?.headers as Record<string, string>)?.Authorization ?? "";
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "Polished via Vercel AI Gateway." } }],
        }),
        { status: 200 },
      );
    };
    const gwOut = await suggest({
      action: "polish",
      language: "id",
      text: "Kontak saya test@example.com",
    });
    assert.equal(gwUrl, "https://ai-gateway.vercel.sh/v1/chat/completions");
    assert.equal(gwAuth, "Bearer vck_fixture_gateway_key");
    assert.equal(gwOut, "Polished via Vercel AI Gateway.");

    // Invalid empty output & provider 500 error throw AI_FAILED
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: "   " } }] }), {
        status: 200,
      });
    await assert.rejects(
      suggest({ action: "polish", language: "en", text: "Draft text." }),
      (err: unknown) => err instanceof Problem && err.code === "AI_FAILED",
    );

    globalThis.fetch = async () => new Response("Upstream error", { status: 503 });
    await assert.rejects(
      suggest({ action: "polish", language: "en", text: "Draft text." }),
      (err: unknown) => err instanceof Problem && err.code === "AI_FAILED",
    );
  } finally {
    globalThis.fetch = originalFetch;
    process.env = envBackup;
  }
});

test("Midtrans checkout and origin/Turnstile security guards validate hosts, amounts, and tokens", async () => {
  const { checkout } = await import("../lib/integrations");
  const { checkOrigin, loopback, Problem, verifyTurnstile } = await import(
    "../lib/server"
  );

  const originalFetch = globalThis.fetch;
  const envBackup = { ...process.env };
  try {
    process.env.MIDTRANS_PRODUCTION = "false";
    process.env.MIDTRANS_SERVER_KEY = "SB-Mid-server-fixture";

    globalThis.fetch = async (_url, init) => {
      const payload = JSON.parse(String(init?.body ?? "{}"));
      assert.equal(payload.transaction_details.order_id, "order-123");
      assert.equal(payload.transaction_details.gross_amount, 15000);
      return new Response(
        JSON.stringify({
          redirect_url:
            "https://app.sandbox.midtrans.com/snap/v4/redirection/token-abc",
        }),
        { status: 201 },
      );
    };
    const snapUrl = await checkout({ id: "order-123", amount: 15000 });
    assert.equal(
      snapUrl,
      "https://app.sandbox.midtrans.com/snap/v4/redirection/token-abc",
    );

    // Reject untrusted redirect host
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({ redirect_url: "https://evil.example.com/pay" }),
        { status: 201 },
      );
    await assert.rejects(
      checkout({ id: "order-123", amount: 15000 }),
      (err: unknown) => err instanceof Problem && err.code === "PAYMENT_FAILED",
    );

    // Origin & non-loopback Turnstile checks
    process.env.NEXT_PUBLIC_APP_URL = "https://arahincv.example.com";
    assert.equal(loopback(), false);
    assert.throws(
      () =>
        checkOrigin(
          new Request("https://arahincv.example.com/api/workspace", {
            method: "POST",
            headers: { origin: "https://attacker.example.com" },
          }),
        ),
      (err: unknown) => err instanceof Problem && err.code === "ORIGIN",
    );

    process.env.TURNSTILE_SECRET_KEY = "turnstile-fixture-secret";
    await assert.rejects(
      verifyTurnstile(""),
      (err: unknown) => err instanceof Problem && err.code === "TURNSTILE",
    );

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({ success: true, hostname: "arahincv.example.com" }),
        { status: 200 },
      );
    await verifyTurnstile("valid-turnstile-token");

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({ success: true, hostname: "wrong-host.example.com" }),
        { status: 200 },
      );
    await assert.rejects(
      verifyTurnstile("spoofed-host-token"),
      (err: unknown) => err instanceof Problem && err.code === "TURNSTILE",
    );
  } finally {
    globalThis.fetch = originalFetch;
    process.env = envBackup;
  }
});

test("safeInternalPath and intent serialization prevent open redirects and preserve template/order intents", async () => {
  const { intentToPath, parseIntentFromSearch, safeInternalPath } = await import(
    "../lib/intent"
  );

  // Reject unsafe or external redirect targets
  assert.equal(safeInternalPath("https://evil.example.com/phish"), null);
  assert.equal(safeInternalPath("//evil.example.com/phish"), null);
  assert.equal(safeInternalPath("/\\evil.example.com"), null);
  assert.equal(safeInternalPath("/unknown/path"), null);
  assert.equal(safeInternalPath(""), null);

  // Allow safe internal routes & intent query strings
  assert.equal(safeInternalPath("/admin-ak/cv"), "/admin-ak/cv");
  const tplPath = intentToPath({
    kind: "template",
    template: "modern",
    token: "tok-123",
  });
  assert.equal(safeInternalPath(tplPath), tplPath);
  assert.deepEqual(
    parseIntentFromSearch(tplPath.slice(tplPath.indexOf("?"))),
    { kind: "template", template: "modern", token: "tok-123" },
  );

  const orderPath = intentToPath({
    kind: "order",
    product: "bundle",
    language: "en",
  });
  assert.equal(safeInternalPath(orderPath), orderPath);
  assert.deepEqual(
    parseIntentFromSearch(orderPath.slice(orderPath.indexOf("?"))),
    { kind: "order", product: "bundle", language: "en" },
  );
});

test("service-config centralizes WhatsApp number, prices, and encoded order drafts for both packages", async () => {
  const {
    DEFAULT_SERVICE_CONFIG,
    DEFAULT_WHATSAPP_NUMBER,
    buildWhatsAppOrderMessage,
    buildWhatsAppOrderUrl,
    formatHeroStartingPrice,
    formatServicePackagePrice,
    normalizeWhatsAppNumber,
  } = await import("../lib/service-config");

  assert.equal(DEFAULT_WHATSAPP_NUMBER, "62881081772005");
  assert.equal(normalizeWhatsAppNumber(""), "62881081772005");
  assert.equal(normalizeWhatsAppNumber("0812-3456-7890"), "6281234567890");
  assert.equal(normalizeWhatsAppNumber("+62 881-0817-72005"), "62881081772005");

  assert.equal(
    formatServicePackagePrice("cv", DEFAULT_SERVICE_CONFIG, "id"),
    "mulai Rp10.000",
  );
  assert.equal(
    formatServicePackagePrice("bundle", DEFAULT_SERVICE_CONFIG, "id"),
    "mulai Rp15.000",
  );
  assert.equal(
    formatServicePackagePrice("bundle", DEFAULT_SERVICE_CONFIG, "en"),
    "from Rp15,000",
  );
  assert.equal(
    formatHeroStartingPrice(DEFAULT_SERVICE_CONFIG, "id"),
    "Mulai Rp10.000.",
  );

  for (const [product, expectedPkg] of [
    ["cv", "CV PDF"],
    ["bundle", "CV + Surat Lamaran"],
    ["review", "Review & Bedah CV ATS"],
    ["linkedin", "Rebranding LinkedIn"],
  ] as const) {
    const draft = buildWhatsAppOrderMessage(product, "id", "id");
    assert.equal(
      draft,
      `Halo Kak Zakaria, saya mau pesan ${expectedPkg} Arahin Karier. Bahasa dokumen: Indonesia. Bisa info data yang perlu saya siapkan dan estimasi pengerjaannya?`,
    );
    const url = buildWhatsAppOrderUrl(DEFAULT_SERVICE_CONFIG, product, "id", "id");
    assert.ok(url.startsWith("https://wa.me/62881081772005?text="));
    const parsed = new URL(url);
    assert.equal(parsed.origin, "https://wa.me");
    assert.equal(parsed.pathname, "/62881081772005");
    assert.equal(parsed.searchParams.get("text"), draft);
  }

  const enBundleUrl = buildWhatsAppOrderUrl(
    DEFAULT_SERVICE_CONFIG,
    "bundle",
    "en",
    "en",
  );
  const enParsed = new URL(enBundleUrl);
  assert.match(
    enParsed.searchParams.get("text") ?? "",
    /CV \+ Cover Letter on Arahin Karier\. Document language: English\./,
  );
});

test("computePublicImpactSummary aggregates completed orders, exports, manual records, and limits recent cases to 3 published", async () => {
  const { computePublicImpactSummary } = await import("../lib/impact");
  const summary = computePublicImpactSummary({
    completedOrders: [{ product: "cv" }, { product: "bundle" }],
    exportsCount: 5,
    metrics: {
      extra_helped_clients: 10,
      extra_documents: 15,
      interview_rate_note: "Selesai 1x24 jam",
    },
    publishedRecords: [
      {
        id: "r1",
        role_title: "Product Designer",
        service_type: "bundle",
        docs_count: 2,
        outcome: "Dipanggil interview",
        helped_at: "2026-11-29",
        published: true,
        created_at: "2026-11-29T00:00:00Z",
      },
      {
        id: "r3",
        role_title: "Frontend Engineer",
        service_type: "cv",
        docs_count: 1,
        outcome: "Lolos screening",
        helped_at: "2026-10-29",
        published: true,
        created_at: "2026-10-29T00:00:00Z",
      },
      {
        id: "r4",
        role_title: "Data Analyst",
        service_type: "bundle",
        docs_count: 2,
        outcome: "Dapat offering",
        helped_at: "2026-09-29",
        published: true,
        created_at: "2026-09-29T00:00:00Z",
      },
      {
        id: "r5",
        role_title: "QA Engineer",
        service_type: "cv",
        docs_count: 1,
        outcome: "Extra older record",
        helped_at: "2026-08-29",
        published: true,
        created_at: "2026-08-29T00:00:00Z",
      },
    ],
  });

  assert.equal(summary.publishedCases, 4);
  // 2 orders + 10 extra + 4 published records = 16
  assert.equal(summary.helpedApplicants, 16);
  // (1 + 2 = 3 service docs from orders) + 5 exports + 15 extra + (2+1+2+1 = 6 from published records) = 29
  assert.equal(summary.documentsPrepared, 29);
  assert.equal(summary.interviewRateNote, "Selesai 1x24 jam");
  assert.equal(summary.recentCases.length, 3);
  assert.deepEqual(
    summary.recentCases.map((c) => c.id),
    ["r1", "r3", "r4"],
  );
});
