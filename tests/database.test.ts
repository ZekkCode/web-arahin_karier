import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const ownerId = "00000000-0000-4000-8000-000000000001";
const a = "11111111-1111-4111-8111-111111111111";
const b = "22222222-2222-4222-8222-222222222222";
const request = (n: number) =>
  `33333333-3333-4333-8333-${String(n).padStart(12, "0")}`;

function ownerCvId(userId: string) {
  const hash = createHash("sha256")
    .update(`arahincv:owner-cv:v1:${userId}`)
    .digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

async function createTestDb() {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create schema storage;
    create table auth.users(id uuid primary key);
    create table storage.buckets(id text,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    grant usage on schema auth to authenticated, service_role;
  `);
  for (const file of [
    "../supabase/migrations/202611240001_init.sql",
    "../supabase/migrations/202611250001_order_drafts_and_idempotency.sql",
    "../supabase/migrations/202611290001_impact_records.sql",
  ]) {
    await db.exec(await readFile(new URL(file, import.meta.url), "utf8"));
  }
  await db.query("insert into auth.users values ($1),($2),($3)", [
    ownerId,
    a,
    b,
  ]);
  return db;
}

test("migrations enforce ownership, idempotent credits, plan verification and manual renewal", async () => {
  const db = await createTestDb();
  try {
    await db.exec("set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [a]);
    await db.exec("insert into public.documents(data) values ('{}')");
    assert.equal(
      (await db.query("select * from public.documents")).rows.length,
      1,
    );
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [b]);
    assert.equal(
      (await db.query("select * from public.documents")).rows.length,
      0,
    );
    await assert.rejects(
      db.query("insert into public.documents(user_id,data) values ($1,'{}')", [
        a,
      ]),
      /row-level security/,
    );
    await assert.rejects(
      db.query(
        "select public.finalize_export($1,$2,'wrong','{}',true,false,2,false)",
        [b, request(1)],
      ),
      /permission denied/,
    );

    await db.exec("reset role; set role service_role");
    function create(
      user: string,
      index: number,
      kind: string,
      owner = false,
      premium = false,
    ) {
      return db.query<{ export_id: string; object_path: string }>(
        "select * from public.finalize_export($1,$2,$3,$4,$5,$6,2,false)",
        [
          user,
          request(index),
          `${user}/${index}.pdf`,
          JSON.stringify({ kind }),
          owner,
          premium,
        ],
      );
    }
    const first = await create(a, 1, "cv");
    const retry = await create(a, 1, "letter");
    assert.deepEqual(first.rows, retry.rows);
    const concurrent = await Promise.allSettled([
      create(a, 2, "letter"),
      create(a, 3, "cv"),
    ]);
    assert.equal(
      concurrent.filter((entry) => entry.status === "fulfilled").length,
      1,
    );
    assert.equal(
      concurrent.filter((entry) => entry.status === "rejected").length,
      1,
    );
    await assert.rejects(create(a, 4, "cv"), /EXPORT_LIMIT/);
    await assert.rejects(create(b, 4, "cv", false, true), /EXPORT_LIMIT/);
    await create(b, 4, "cv", true, true);
    await create(b, 5, "letter");
    await db.query("select public.reserve_ai($1,1)", [b]);
    await assert.rejects(
      db.query("select public.reserve_ai($1,1)", [b]),
      /AI_LIMIT/,
    );

    const planOrder = async (
      id: string,
      product: "weekly" | "monthly" = "weekly",
    ) =>
      db.query(
        "insert into public.orders(id,user_id,product,language,amount,payment,entitlement) values ($1,$2,$3,'id',20000,'manual','{\"exports\":1,\"ai\":1}')",
        [id, a, product],
      );
    await planOrder(request(15), "weekly");
    await assert.rejects(
      db.query("select public.confirm_payment($1,'gateway',null)", [
        request(15),
      ]),
      /ORDER_NOT_FOUND/,
    );
    await db.query("select public.confirm_payment($1,'manual',$2)", [
      request(15),
      ownerId,
    ]);
    await db.query("select public.confirm_payment($1,'manual',$2)", [
      request(15),
      ownerId,
    ]);
    await planOrder(request(16), "monthly");
    await db.query("select public.confirm_payment($1,'manual',$2)", [
      request(16),
      ownerId,
    ]);
    const periods = await db.query<{
      order_id: string;
      starts_at: Date;
      expires_at: Date;
    }>("select * from public.subscriptions order by starts_at");
    assert.equal(periods.rows.length, 2);
    assert.equal(+periods.rows[1].starts_at, +periods.rows[0].expires_at);
    const weeklyDays =
      (+periods.rows[0].expires_at - +periods.rows[0].starts_at) / 86_400_000;
    assert.equal(Math.round(weeklyDays), 7);
    const monthlyDays =
      (+periods.rows[1].expires_at - +periods.rows[1].starts_at) / 86_400_000;
    assert.ok(monthlyDays >= 28 && monthlyDays <= 31);
    await create(a, 17, "cv", false, true);
    await assert.rejects(create(a, 18, "cv"), /EXPORT_LIMIT/);
    const events = await db.query("select * from public.audit_events");
    assert.equal(events.rows.length, 2);
    await db.exec("reset role; set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [b]);
    assert.equal(
      (await db.query("select * from public.orders")).rows.length,
      0,
    );
    assert.equal(
      (await db.query("select * from public.exports")).rows.length,
      2,
    );
  } finally {
    await db.close();
  }
});

test("owner CV import preserves edits on re-seed, supports EN copy, and isolates customer/anon sessions", async () => {
  const db = await createTestDb();
  try {
    const seedId = ownerCvId(ownerId);
    await db.exec("set role service_role");
    await db.query(
      `insert into public.profile_entries(user_id, content)
       values ($1, '{"name":"Owner Asli"}')
       on conflict (user_id) do nothing`,
      [ownerId],
    );
    await db.query(
      `insert into public.documents(id, user_id, data)
       values ($1, $2, '{"title":"CV ATS — Owner","target":"UI/UX Designer","language":"id","kind":"cv"}')
       on conflict (id) do nothing`,
      [seedId, ownerId],
    );

    // Owner edits draft and creates independent EN copy
    await db.exec("reset role; set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      ownerId,
    ]);
    await db.query(
      `update public.profile_entries set content = '{"name":"Owner Edited"}' where user_id = $1`,
      [ownerId],
    );
    const edited = await db.query<{ revision: number }>(
      `update public.documents
       set data = '{"title":"CV ATS — Owner","target":"Senior Product Designer","language":"id","kind":"cv"}',
           revision = revision + 1
       where id = $1 and user_id = $2 and revision = 0
       returning revision`,
      [seedId, ownerId],
    );
    assert.equal(edited.rows[0]?.revision, 1);

    const duplicate = await db.query<{ id: string }>(
      `insert into public.documents(data)
       values ('{"title":"CV ATS — Owner · EN","target":"Product Designer","language":"en","kind":"cv"}')
       returning id`,
    );
    assert.notEqual(duplicate.rows[0]?.id, seedId);

    // Re-running --import-cv logic does NOT overwrite edited draft/profile or add duplicates
    await db.exec("reset role; set role service_role");
    await db.query(
      `insert into public.profile_entries(user_id, content)
       values ($1, '{"name":"Owner Asli"}')
       on conflict (user_id) do nothing`,
      [ownerId],
    );
    await db.query(
      `insert into public.documents(id, user_id, data)
       values ($1, $2, '{"title":"CV ATS — Owner","target":"UI/UX Designer","language":"id","kind":"cv"}')
       on conflict (id) do nothing`,
      [seedId, ownerId],
    );

    const ownerDocs = await db.query<{
      id: string;
      data: { target: string; language: string };
    }>("select id, data from public.documents where user_id = $1", [ownerId]);
    assert.equal(ownerDocs.rows.length, 2);
    assert.equal(
      ownerDocs.rows.find((row) => row.id === seedId)?.data.target,
      "Senior Product Designer",
    );
    assert.equal(
      ownerDocs.rows.find((row) => row.id === duplicate.rows[0]!.id)?.data
        .language,
      "en",
    );
    const bank = await db.query<{ content: { name: string } }>(
      "select content from public.profile_entries where user_id = $1",
      [ownerId],
    );
    assert.equal(bank.rows[0]?.content.name, "Owner Edited");

    // Customer A cannot read, update, or delete Owner's personal draft or profile
    await db.exec("reset role; set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [a]);
    assert.equal(
      (await db.query("select * from public.documents")).rows.length,
      0,
    );
    assert.equal(
      (await db.query("select * from public.profile_entries")).rows.length,
      0,
    );
    await db.query(
      "update public.documents set data = '{}' where id = $1",
      [seedId],
    );
    await db.query("delete from public.documents where id = $1", [seedId]);

    // Unauthenticated (anon) cannot access documents, profiles, applications, orders, order_drafts, or exports
    await db.exec("reset role; set role anon");
    for (const tbl of [
      "documents",
      "profile_entries",
      "applications",
      "orders",
      "order_drafts",
      "exports",
    ]) {
      await assert.rejects(
        db.query(`select * from public.${tbl}`),
        /permission denied/,
      );
    }

    // Order drafts are strictly private per authenticated customer & orders request_id prevents duplicate orders
    await db.exec("reset role; set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [a]);
    await db.query(
      `insert into public.order_drafts(product, language, data) values ('bundle', 'id', '{"fullName":"Customer A"}')`,
    );
    assert.equal(
      (await db.query("select * from public.order_drafts")).rows.length,
      1,
    );
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [b]);
    assert.equal(
      (await db.query("select * from public.order_drafts")).rows.length,
      0,
    );
    await assert.rejects(
      db.query(
        `insert into public.order_drafts(user_id, product, language, data) values ($1, 'cv', 'id', '{}')`,
        [a],
      ),
      /row-level security/,
    );

    await db.exec("reset role; set role service_role");
    await db.query(
      `insert into public.orders(user_id, product, language, amount, payment, request_id)
       values ($1, 'cv', 'id', 10000, 'manual', $2)`,
      [a, request(99)],
    );
    await assert.rejects(
      db.query(
        `insert into public.orders(user_id, product, language, amount, payment, request_id)
         values ($1, 'cv', 'id', 10000, 'manual', $2)`,
        [a, request(99)],
      ),
      /orders_user_request_uniq/,
    );

    // Verify public.impact_records & public.impact_metrics deny anon/authenticated and allow service_role CRUD
    for (const tbl of ["impact_records", "impact_metrics"]) {
      await db.exec("reset role; set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [a]);
      await assert.rejects(
        db.query(`select * from public.${tbl}`),
        /permission denied/,
      );
      await db.exec("reset role; set role anon");
      await assert.rejects(
        db.query(`select * from public.${tbl}`),
        /permission denied/,
      );
    }

    await db.exec("reset role; set role service_role");
    await db.query(
      `insert into public.impact_metrics(id, extra_helped_clients, extra_documents, interview_rate_note)
       values (1, 14, 21, 'Rata-rata selesai dalam 24 jam')
       on conflict (id) do update set extra_helped_clients = excluded.extra_helped_clients`,
    );
    const createdImpact = await db.query<{ id: string; docs_count: number }>(
      `insert into public.impact_records(role_title, service_type, docs_count, outcome, helped_at, published)
       values ('Backend Engineer', 'bundle', 2, 'Dipanggil user interview', '2026-11-29', true)
       returning id, docs_count`,
    );
    assert.equal(createdImpact.rows.length, 1);
    assert.equal(createdImpact.rows[0]?.docs_count, 2);

    // Confirm Owner's personal draft is still intact
    await db.exec("reset role; set role service_role");
    const check = await db.query<{ data: { target: string } }>(
      "select data from public.documents where id = $1",
      [seedId],
    );
    assert.equal(check.rows[0]?.data.target, "Senior Product Designer");
  } finally {
    await db.close();
  }
});
