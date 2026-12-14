import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import {
  canTransitionTrackingStage,
  createOrderLoadShedder,
  OrderBusyError,
} from "../lib/order-fsm";
import { withExponentialBackoff } from "../lib/retry";

const migrationsDir = join(process.cwd(), "supabase", "migrations");

test("Order FSM allows forward transitions and 1-step rollback, blocks multi-step resets", () => {
  assert.equal(canTransitionTrackingStage(null, "queued"), true);
  assert.equal(canTransitionTrackingStage("queued", "queued"), true);
  assert.equal(canTransitionTrackingStage("queued", "drafting"), true);
  assert.equal(canTransitionTrackingStage("queued", "ready"), true);
  assert.equal(canTransitionTrackingStage("ready", "qa"), true);
  assert.equal(canTransitionTrackingStage("qa", "drafting"), true);
  assert.equal(canTransitionTrackingStage("drafting", "queued"), true);

  // Illegal multi-step backwards resets blocked
  assert.equal(canTransitionTrackingStage("ready", "queued"), false);
  assert.equal(canTransitionTrackingStage("ready", "drafting"), false);
  assert.equal(canTransitionTrackingStage("qa", "queued"), false);
});

test("Order load shedder enforces concurrency bulkhead and returns 503 OrderBusyError", () => {
  const shedder = createOrderLoadShedder(2);
  const rel1 = shedder.acquire();
  const rel2 = shedder.acquire();
  assert.equal(shedder.current(), 2);

  assert.throws(
    () => shedder.acquire(),
    (err: unknown) => err instanceof OrderBusyError && err.status === 503,
  );

  rel1();
  rel1(); // idempotent double-release must not underflow
  assert.equal(shedder.current(), 1);
  const rel3 = shedder.acquire();
  assert.equal(shedder.current(), 2);
  rel2();
  rel3();
  assert.equal(shedder.current(), 0);
});

test("Exponential backoff with full jitter retries transient errors and succeeds", async () => {
  let calls = 0;
  const delays: number[] = [];
  const result = await withExponentialBackoff(
    async () => {
      calls += 1;
      if (calls < 3) throw new Error("TRANSIENT_503");
      return "ok";
    },
    {
      maxAttempts: 3,
      baseDelayMs: 100,
      maxDelayMs: 500,
      random: () => 0.5,
      sleep: async (ms) => {
        delays.push(ms);
      },
    },
  );
  assert.equal(result, "ok");
  assert.equal(calls, 3);
  assert.deepEqual(delays, [50, 100]);
});

test("SQL Migration #11 enforces atomic voucher CAS, Saga release, TTL expiry sweeper, and partial indexes", async () => {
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
    files.some((f) => f.includes("202612140001_order_engine_hardening.sql")),
    "Migration #11 must exist",
  );
  for (const file of files) {
    const sql = readFileSync(join(migrationsDir, file), "utf8");
    await db.exec(sql);
  }

  // 1. Verify both partial indexes exist
  const idxRes = await db.query<{ indexname: string }>(
    `select indexname from pg_indexes where schemaname = 'public' and indexname in ('cv_intake_pending_sheet_idx', 'orders_unpaid_expiry_idx')`,
  );
  assert.equal(idxRes.rows.length, 2, "Both partial indexes must be created");

  // 2. Verify Atomic CAS voucher claim prevents over-redemption on max_uses = 1
  await db.exec(`
    insert into public.promo_vouchers (code, discount_type, discount_value, min_amount, max_uses, used_count, applies_to, active)
    values ('FLASH1', 'fixed', 5000, 10000, 1, 0, 'all', true);
  `);

  const firstClaim = await db.query<{ code: string; used_count: number }>(
    `select * from public.claim_promo_voucher('FLASH1')`,
  );
  assert.equal(firstClaim.rows.length, 1);
  assert.equal(firstClaim.rows[0].used_count, 1);

  const secondClaim = await db.query<{ code: string; used_count: number }>(
    `select * from public.claim_promo_voucher('FLASH1')`,
  );
  assert.equal(
    secondClaim.rows.length,
    0,
    "Second concurrent claim on max_uses=1 must return 0 rows",
  );

  // 3. Verify Saga release restores quota so next buyer can claim
  const released = await db.query<{ release_promo_voucher: boolean }>(
    `select public.release_promo_voucher('FLASH1')`,
  );
  assert.equal(released.rows[0].release_promo_voucher, true);

  const reclaim = await db.query<{ code: string; used_count: number }>(
    `select * from public.claim_promo_voucher('FLASH1')`,
  );
  assert.equal(reclaim.rows.length, 1);
  assert.equal(reclaim.rows[0].used_count, 1);

  // 4. Verify TTL expired order sweeper expires unpaid >24h order & releases its voucher
  const userId = "11111111-1111-4111-8111-111111111111";
  await db.exec(`insert into auth.users (id, email) values ('${userId}', 'buyer@test.local');`);
  await db.exec(`
    insert into public.orders (user_id, product, language, amount, voucher_code, discount_amount, payment, status, checkout_url, checkout_expires_at)
    values
      ('${userId}', 'bundle', 'id', 15000, 'FLASH1', 5000, 'gateway', 'received', 'https://app.midtrans.com/snap/v1', now() - interval '2 hours'),
      ('${userId}', 'bundle', 'id', 20000, null, 0, 'gateway', 'received', 'https://app.midtrans.com/snap/v2', now() + interval '12 hours');
  `);

  const swept = await db.query<{ swept_count: number; released_vouchers: number }>(
    `select * from public.sweep_expired_orders(50)`,
  );
  assert.equal(swept.rows[0].swept_count, 1);
  assert.equal(swept.rows[0].released_vouchers, 1);

  const voucherAfterSweep = await db.query<{ used_count: number }>(
    `select used_count from public.promo_vouchers where code = 'FLASH1'`,
  );
  assert.equal(
    voucherAfterSweep.rows[0].used_count,
    0,
    "Expired unpaid order must release reserved voucher quota back to 0",
  );

  await db.close();
});
