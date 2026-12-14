import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import {
  canaryBucket,
  DEFAULT_FEATURE_FLAGS,
  isFeatureFlagActive,
  type FeatureFlag,
} from "../lib/feature-flags";
import {
  clearSloSamplesForTest,
  getSloSnapshot,
  recordSloSample,
} from "../lib/slo";

const migrationsDir = join(process.cwd(), "supabase", "migrations");

test("Feature flags & deterministic Canary rollout distribute traffic accurately with zero flicker", () => {
  const flags: FeatureFlag[] = [
    ...DEFAULT_FEATURE_FLAGS,
    {
      key: "exp_canary_20",
      label_id: "Canary 20%",
      label_en: "Canary 20%",
      description_id: "",
      enabled: true,
      rollout_percent: 20,
    },
    {
      key: "exp_off",
      label_id: "Off",
      label_en: "Off",
      description_id: "",
      enabled: false,
      rollout_percent: 100,
    },
  ];

  // Disabled flag is always false regardless of rollout_percent
  assert.equal(isFeatureFlagActive(flags, "exp_off", "user-1"), false);
  // 100% enabled flag is always true
  assert.equal(isFeatureFlagActive(flags, "order_form_open", "user-1"), true);

  // Deterministic: same seed always gets the exact same bucket
  const b1 = canaryBucket("exp_canary_20", "user-deterministic-42");
  const b2 = canaryBucket("exp_canary_20", "user-deterministic-42");
  assert.equal(b1, b2);

  // Statistical sanity across 1,000 unique users for 20% canary
  let hits = 0;
  for (let i = 0; i < 1000; i += 1) {
    if (isFeatureFlagActive(flags, "exp_canary_20", `user-${i}`)) {
      hits += 1;
    }
  }
  assert.ok(
    hits >= 150 && hits <= 260,
    `Expected ~200 hits for 20% canary, got ${hits}`,
  );
});

test("SLO tracker computes 99.9% availability, Error Budget burn, and p50/p95 latencies", () => {
  clearSloSamplesForTest();
  for (let i = 0; i < 199; i += 1) {
    recordSloSample({ route: "/api/orders/intake", status: 200, latencyMs: 40 + (i % 60) });
  }
  // 1 server error out of 200 = 0.5% error rate -> exceeds 0.1% monthly error budget
  recordSloSample({ route: "/api/orders/intake", status: 500, latencyMs: 320 });

  const snap = getSloSnapshot();
  assert.equal(snap.sloTargetPercent, 99.9);
  assert.equal(snap.monthlyErrorBudgetMinutes, 43.2);
  assert.equal(snap.windowRequests, 200);
  assert.equal(snap.window5xx, 1);
  assert.equal(snap.availabilityPercent, 99.5);
  assert.equal(snap.errorBudgetRemainingPercent, 0);
  assert.ok(snap.latencyP50Ms >= 60 && snap.latencyP50Ms <= 80);
  assert.ok(snap.latencyP95Ms >= 95);
  assert.equal(snap.poolerMode, "supavisor-https");
  clearSloSamplesForTest();
});

test("Zero-Trust RLS audit across all 12 SQL migrations: 100% of public tables enable RLS and lock feature_flags", async () => {
  const db = new PGlite();
  await db.exec(`
    create schema if not exists auth;
    create schema if not exists storage;
    create role anon;
    create role authenticated;
    create role service_role;
    create table auth.users (
      id uuid primary key,
      email text,
      raw_app_meta_data jsonb default '{}'::jsonb
    );
    create or replace function auth.uid() returns uuid language sql as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
    create or replace function auth.jwt() returns jsonb language sql as $$
      select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
    $$;
    create table storage.buckets (
      id text primary key,
      name text,
      public boolean default false,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text,
      name text,
      owner uuid
    );
  `);

  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  assert.ok(
    files.some((f) => f.includes("202612140002_feature_flags_and_slo.sql")),
    "Migration #12 must exist",
  );
  for (const file of files) {
    const sql = readFileSync(join(migrationsDir, file), "utf8");
    await db.exec(sql);
  }

  // Zero-Trust: EVERY table in public schema must have RLS enabled
  const rlsCheck = await db.query<{ tablename: string; rowsecurity: boolean }>(
    `select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename`,
  );
  assert.ok(rlsCheck.rows.length >= 22, `Expected >= 22 tables, found ${rlsCheck.rows.length}`);
  const unprotected = rlsCheck.rows.filter((r) => !r.rowsecurity);
  assert.deepEqual(
    unprotected,
    [],
    `Unprotected tables without RLS: ${unprotected.map((r) => r.tablename).join(", ")}`,
  );

  // Seeded feature_flags exist for service_role
  const flagsRes = await db.query<{ key: string }>(
    `select key from public.feature_flags order by key`,
  );
  assert.ok(flagsRes.rows.some((r) => r.key === "order_form_open"));
  assert.ok(flagsRes.rows.some((r) => r.key === "canary_new_checkout"));

  // Least Privilege: anon cannot read feature_flags
  await db.exec("set role anon;");
  await assert.rejects(
    () => db.query("select * from public.feature_flags"),
    /permission denied/i,
  );
  await db.exec("reset role;");

  await db.close();

  // Cold Start region pinning check in vercel.json
  const vercelJson = JSON.parse(
    readFileSync(join(process.cwd(), "vercel.json"), "utf8"),
  ) as { regions?: string[] };
  assert.ok(
    vercelJson.regions?.includes("sin1"),
    "vercel.json must pin sin1 (Singapore) region to minimize Cold Start & SEA DB latency",
  );
});
