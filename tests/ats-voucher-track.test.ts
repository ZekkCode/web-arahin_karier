import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { evaluateAtsScore } from "../lib/ats-score";
import { blankProfile, emptyItem, newDraft, sample } from "../lib/model";
import {
  DEFAULT_PROMO_VOUCHERS,
  evaluateVoucher,
  maskClientName,
  type PromoVoucher,
} from "../lib/vouchers";

test("ATS score engine distinguishes sparse vs quantified CVs and matches job keywords", () => {
  const emptyCv = newDraft("cv", "id", blankProfile);
  const sparse = evaluateAtsScore(emptyCv, "id");
  assert.ok(sparse.score < 35, `Expected sparse CV < 35, got ${sparse.score}`);
  assert.equal(sparse.grade, "needs-work");

  const richCv = {
    ...structuredClone(sample),
    target: "Senior Product Designer",
    profile: {
      ...structuredClone(sample.profile),
      phone: "+62 812-3456-7890",
      items: {
        ...structuredClone(sample.profile.items),
        summary: [
          {
            ...emptyItem,
            body: "Senior Product Designer dengan pengalaman merancang sistem desain, riset pengguna, dan prototipe aplikasi web serta mobile yang meningkatkan konversi pendaftaran hingga 32% bagi ribuan pengguna aktif di berbagai perusahaan teknologi Indonesia.",
          },
        ],
        experience: [
          {
            ...emptyItem,
            title: "Product Designer",
            detail: "PT Studio Reka · 2024–2026",
            body: "Merancang ulang alur onboarding dan mengoptimalkan formulir pendaftaran sehingga meningkatkan konversi sebesar 32% serta mengurangi drop-off pengguna hingga 18% dalam 6 bulan.",
          },
          {
            ...emptyItem,
            title: "UI/UX Intern",
            detail: "Kelas Sore Digital · 2023–2024",
            body: "Membangun design system 45 komponen di Figma dan menjalankan usability testing bersama 20 pengguna aktif untuk mempercepat proses rilis tim frontend sebesar 25%.",
          },
        ],
        skills: [
          {
            ...emptyItem,
            body: "Figma, Design System, Prototyping, Usability Testing, Wireframing, HTML, CSS",
          },
        ],
        links: [
          {
            ...emptyItem,
            title: "Portofolio",
            body: "https://example.com/nadia-portfolio",
          },
        ],
      },
    },
  };

  const strong = evaluateAtsScore(
    richCv,
    "id",
    "Dicari Product Designer berpengalaman Figma, prototyping, usability testing, design system, dan SQL analytics.",
  );
  assert.ok(strong.score >= 85, `Expected rich CV >= 85, got ${strong.score}`);
  assert.equal(strong.grade, "strong");
  assert.equal(strong.keywordMatch.hasJobText, true);
  assert.ok(strong.keywordMatch.matched.includes("figma"));
  assert.ok(strong.keywordMatch.missing.includes("sql"));
});

test("voucher evaluator enforces discount types, min spend, quotas, expiry, and scope", () => {
  const pct = evaluateVoucher({
    code: "launch20",
    amount: 39000,
    scope: "plans",
    vouchers: DEFAULT_PROMO_VOUCHERS,
  });
  assert.equal(pct.valid, true);
  if (pct.valid) {
    assert.equal(pct.discountAmount, 7800);
    assert.equal(pct.finalAmount, 31200);
  }

  const fixed = evaluateVoucher({
    code: "FRESHGRAD",
    amount: 15000,
    scope: "plans",
    vouchers: DEFAULT_PROMO_VOUCHERS,
  });
  assert.equal(fixed.valid, true);
  if (fixed.valid) {
    assert.equal(fixed.discountAmount, 5000);
    assert.equal(fixed.finalAmount, 10000);
  }

  const minFail = evaluateVoucher({
    code: "FRESHGRAD",
    amount: 10000,
    scope: "plans",
    vouchers: DEFAULT_PROMO_VOUCHERS,
  });
  assert.equal(minFail.valid, false);
  if (!minFail.valid) assert.equal(minFail.reason, "MIN_AMOUNT");

  const custom: PromoVoucher[] = [
    {
      code: "EXPIRED1",
      discount_type: "percent",
      discount_value: 10,
      min_amount: 0,
      max_uses: 10,
      used_count: 0,
      applies_to: "all",
      active: true,
      expires_at: "2020-01-01T00:00:00.000Z",
      note_id: "",
      note_en: "",
    },
    {
      code: "FULL1",
      discount_type: "fixed",
      discount_value: 2000,
      min_amount: 0,
      max_uses: 5,
      used_count: 5,
      applies_to: "all",
      active: true,
      expires_at: null,
      note_id: "",
      note_en: "",
    },
    {
      code: "SERVONLY",
      discount_type: "fixed",
      discount_value: 2000,
      min_amount: 0,
      max_uses: null,
      used_count: 0,
      applies_to: "services",
      active: true,
      expires_at: null,
      note_id: "",
      note_en: "",
    },
  ];

  const exp = evaluateVoucher({ code: "EXPIRED1", amount: 20000, scope: "plans", vouchers: custom });
  assert.equal(exp.valid, false);
  if (!exp.valid) assert.equal(exp.reason, "EXPIRED");

  const full = evaluateVoucher({ code: "FULL1", amount: 20000, scope: "plans", vouchers: custom });
  assert.equal(full.valid, false);
  if (!full.valid) assert.equal(full.reason, "QUOTA_EXCEEDED");

  const scopeMismatch = evaluateVoucher({ code: "SERVONLY", amount: 20000, scope: "plans", vouchers: custom });
  assert.equal(scopeMismatch.valid, false);
  if (!scopeMismatch.valid) assert.equal(scopeMismatch.reason, "SCOPE_MISMATCH");

  assert.equal(maskClientName("Raka Pratama"), "R***a P.");
  assert.equal(maskClientName("rahasia@gmail.com").includes("@"), false);
});

test("SQL migration 202612050004 creates promo_vouchers with seeds & order tracking columns", async () => {
  const db = new PGlite();
  try {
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
    for (const mig of [
      "supabase/migrations/202611240001_init.sql",
      "supabase/migrations/202611250001_order_drafts_and_idempotency.sql",
      "supabase/migrations/202611290001_impact_records.sql",
      "supabase/migrations/202612050001_cms_and_admin_roles.sql",
      "supabase/migrations/202612050002_cms_promo_popups.sql",
      "supabase/migrations/202612050003_pricing_promos.sql",
      "supabase/migrations/202612050004_vouchers_and_tracking.sql",
      "supabase/migrations/202612100001_cv_intake_and_public_tracking.sql",
      "supabase/migrations/202612130001_admin_integration_settings.sql",
      "supabase/migrations/202612130002_manual_payment_setting.sql",
    ]) {
      const sql = await readFile(resolve(process.cwd(), mig), "utf8");
      await db.exec(sql);
    }

    const vouchers = await db.query<{ code: string; discount_type: string; discount_value: number }>(
      "select code, discount_type, discount_value from public.promo_vouchers order by code",
    );
    assert.deepEqual(
      vouchers.rows.map((r) => r.code),
      ["FRESHGRAD", "LAUNCH20"],
    );

    const cols = await db.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema='public' and table_name='orders' and column_name in ('tracking_code','tracking_stage','voucher_code','discount_amount') order by column_name",
    );
    assert.equal(cols.rows.length, 4);

    // Verify cv_intake_submissions table exists, accepts upsert, and has RLS enabled
    await db.exec(`
      insert into public.cv_intake_submissions (tracking_code, source, client_name, client_alias, stage)
      values ('AK-2026-TEST', 'web', 'Budi Santoso', 'B***i S.', 'queued')
      on conflict (tracking_code) do update set stage = excluded.stage;
    `);
    const intakeRow = await db.query<{ tracking_code: string; stage: string }>(
      "select tracking_code, stage from public.cv_intake_submissions where tracking_code = 'AK-2026-TEST'",
    );
    assert.equal(intakeRow.rows.length, 1);
    assert.equal(intakeRow.rows[0]?.stage, "queued");

    const rls = await db.query<{ relrowsecurity: boolean }>(
      "select relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'cv_intake_submissions'",
    );
    assert.equal(rls.rows[0]?.relrowsecurity, true);

    // Verify service_role has table privileges on promo_vouchers, cv_intake_submissions, and admin_integration_settings
    const grants = await db.query<{ pv: boolean; ci: boolean; ai: boolean }>(
      "select has_table_privilege('service_role', 'public.promo_vouchers', 'SELECT,INSERT,UPDATE,DELETE') as pv, has_table_privilege('service_role', 'public.cv_intake_submissions', 'SELECT,INSERT,UPDATE,DELETE') as ci, has_table_privilege('service_role', 'public.admin_integration_settings', 'SELECT,INSERT,UPDATE,DELETE') as ai",
    );
    assert.equal(grants.rows[0]?.pv, true);
    assert.equal(grants.rows[0]?.ci, true);
    assert.equal(grants.rows[0]?.ai, true);

    const anonDenied = await db.query<{ ai: boolean }>(
      "select has_table_privilege('anon', 'public.admin_integration_settings', 'SELECT') as ai",
    );
    assert.equal(anonDenied.rows[0]?.ai, false);
  } finally {
    await db.close();
  }
});
