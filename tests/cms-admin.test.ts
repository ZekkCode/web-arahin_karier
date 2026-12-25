import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import {
  canAccessOwnerCv,
  canConfirmPayment,
  canManageContent,
  canManageOrders,
  canManagePricing,
  canManageRoles,
} from "../lib/admin-auth";
import {
  DEFAULT_PUBLIC_CMS,
  mergeServiceConfigFromCms,
  promoPopupInput,
  safeAssetUrl,
  safeTargetHref,
  testimonialInput,
} from "../lib/cms";
import { safeInternalPath } from "../lib/intent";
import { DEFAULT_SERVICE_CONFIG } from "../lib/service-config";

test("multi-role RBAC permission matrix enforces strict owner, editor, and staff boundaries", () => {
  // Owner: full access
  assert.equal(canManageContent("owner"), true);
  assert.equal(canManagePricing("owner"), true);
  assert.equal(canManageOrders("owner"), true);
  assert.equal(canConfirmPayment("owner"), true);
  assert.equal(canManageRoles("owner"), true);
  assert.equal(canAccessOwnerCv("owner"), true);

  // Editor: CMS content only
  assert.equal(canManageContent("editor"), true);
  assert.equal(canManagePricing("editor"), false);
  assert.equal(canManageOrders("editor"), false);
  assert.equal(canConfirmPayment("editor"), false);
  assert.equal(canManageRoles("editor"), false);
  assert.equal(canAccessOwnerCv("editor"), false);

  // Staff: orders & impact operations only
  assert.equal(canManageContent("staff"), false);
  assert.equal(canManagePricing("staff"), false);
  assert.equal(canManageOrders("staff"), true);
  assert.equal(canConfirmPayment("staff"), false);
  assert.equal(canManageRoles("staff"), false);
  assert.equal(canAccessOwnerCv("staff"), false);

  // Null/unknown denied everywhere
  assert.equal(canManageContent(null), false);
  assert.equal(canManageOrders(undefined), false);
});

test("CMS Zod schemas validate asset URLs, merge service config, and allowlist /admin redirects", () => {
  assert.equal(safeAssetUrl.safeParse("/assets/logos/bca.svg").success, true);
  assert.equal(
    safeAssetUrl.safeParse("https://cdn.example.com/logo.webp").success,
    true,
  );
  assert.equal(safeAssetUrl.safeParse("javascript:alert(1)").success, false);
  assert.equal(
    safeAssetUrl.safeParse("data:image/svg+xml,<svg/>").success,
    false,
  );
  assert.equal(safeAssetUrl.safeParse("/assets/../secret.txt").success, false);

  assert.equal(
    safeTargetHref.safeParse("https://wa.me/6281234567890?text=Halo").success,
    true,
  );
  assert.equal(safeTargetHref.safeParse("/#services").success, true);
  assert.equal(safeTargetHref.safeParse("javascript:alert(1)").success, false);
  assert.equal(safeTargetHref.safeParse("//evil.example/phish").success, false);
  assert.equal(
    promoPopupInput.safeParse({
      badge_id: "Promo Jasa CV",
      badge_en: "CV Service Promo",
      title_id: "Mau CV ATS rapi siap kirim?",
      title_en: "Need a ready-to-send ATS CV?",
      description_id: "Pesan jasa CV langsung lewat WhatsApp mulai Rp10.000.",
      description_en: "Order CV service directly on WhatsApp from Rp10.000.",
      cta_label_id: "Pesan via WhatsApp",
      cta_label_en: "Order via WhatsApp",
      cta_href: "https://wa.me/6281234567890?text=Halo",
      image_url: "/assets/service-preview-bundle.webp",
      interval_minutes: 5,
      open_in_new_tab: true,
      sort_order: 1,
      published: true,
    }).success,
    true,
  );

  assert.equal(
    testimonialInput.safeParse({
      initials: "PK",
      name: "Put**** K***",
      role_id: "Fresh Graduate",
      role_en: "Fresh Graduate",
      service_id: "Jasa CV PDF",
      service_en: "CV PDF Service",
      quote_id: "Hasilnya rapi banget dan langsung lolos skrining awal.",
      quote_en: "Clean layout and passed initial screening quickly.",
      channel: "wa",
      sort_order: 1,
      published: true,
    }).success,
    true,
  );

  const merged = mergeServiceConfigFromCms(DEFAULT_SERVICE_CONFIG, {
    ...DEFAULT_PUBLIC_CMS,
    settings: {
      ...DEFAULT_PUBLIC_CMS.settings,
      whatsapp_number: "6281234567890",
      service_estimate: "1 hari kerja",
    },
    services: DEFAULT_PUBLIC_CMS.services.map((s) =>
      s.product === "cv" ? { ...s, price: 12000 } : s,
    ),
  });
  assert.equal(merged.whatsappNumber, "6281234567890");
  assert.equal(merged.estimate, "1 hari kerja");
  assert.equal(merged.prices.cv, 12000);

  assert.equal(safeInternalPath("/admin-ak"), "/admin-ak");
  assert.equal(safeInternalPath("/admin-ak/content"), "/admin-ak/content");
  assert.equal(safeInternalPath("/admin-ak/orders"), "/admin-ak/orders");
  assert.equal(safeInternalPath("/admin-ak/team"), "/admin-ak/team");
  assert.equal(safeInternalPath("/admin-ak/cv"), "/admin-ak/cv");
  assert.equal(safeInternalPath("/reset-password"), "/reset-password");
  assert.equal(safeInternalPath("/admin"), null);
  assert.equal(safeInternalPath("/admin-ak/unknown"), null);
});

test("CMS & admin_roles SQL migration enforces RLS and supports full service_role CRUD", async () => {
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
    ]) {
      const sql = await readFile(resolve(process.cwd(), mig), "utf8");
      await db.exec(sql);
    }

    const ownerId = "00000000-0000-4000-8000-000000000001";
    const editorId = "00000000-0000-4000-8000-000000000002";
    await db.query("insert into auth.users values ($1),($2)", [
      ownerId,
      editorId,
    ]);

    // Verify seeded singleton site settings & 4 services via service_role
    await db.exec("set role service_role");
    const svcCount = await db.query<{ count: string }>(
      "select count(*)::text as count from public.cms_services",
    );
    assert.equal(svcCount.rows[0].count, "4");

    const siteSettings = await db.query<{ id: number }>(
      "select id from public.cms_site_settings where id = 1",
    );
    assert.equal(siteSettings.rows.length, 1);

    const seededPromo = await db.query<{ interval_minutes: number }>(
      "select interval_minutes from public.cms_promo_popups where published = true order by sort_order asc",
    );
    assert.equal(seededPromo.rows.length, 2);
    assert.equal(seededPromo.rows[0].interval_minutes, 5);
    assert.equal(seededPromo.rows[1].interval_minutes, 5);

    const seededPlans = await db.query<{
      code: string;
      price: number;
      compare_at_price: number;
    }>("select code, price, compare_at_price from public.plans order by code asc");
    assert.equal(seededPlans.rows.length, 2);
    const monthlyPlan = seededPlans.rows.find((p) => p.code === "monthly");
    const weeklyPlan = seededPlans.rows.find((p) => p.code === "weekly");
    assert.equal(monthlyPlan?.price, 39000);
    assert.equal(monthlyPlan?.compare_at_price, 69000);
    assert.equal(weeklyPlan?.price, 15000);
    assert.equal(weeklyPlan?.compare_at_price, 25000);

    const bundleSvc = await db.query<{
      compare_at_price: number;
      highlight: boolean;
    }>(
      "select compare_at_price, highlight from public.cms_services where product = 'bundle'",
    );
    assert.equal(bundleSvc.rows[0].compare_at_price, 30000);
    assert.equal(bundleSvc.rows[0].highlight, true);

    // Service role CRUD on admin_roles & cms_testimonials
    await db.query(
      "insert into public.admin_roles(user_id, email, role, invited_by) values ($1, $2, 'editor', $3)",
      [editorId, "editor@example.com", ownerId],
    );
    const insertedTest = await db.query<{ id: string }>(
      `insert into public.cms_testimonials(
        initials, name, role_id, role_en, service_id, service_en, quote_id, quote_en, channel, sort_order, published
      ) values ('PK','Put**** K***','Fresh Grad','Fresh Grad','Jasa CV','CV Service','Hasil rapi dan cepat diproses.','Clean and fast delivery.','wa',1,true)
      returning id`,
    );
    assert.ok(insertedTest.rows[0].id);

    // Authenticated & anon must be denied direct table access
    await db.exec("reset role; set role authenticated");
    await assert.rejects(() =>
      db.query("select * from public.admin_roles"),
    );
    await assert.rejects(() =>
      db.query("select * from public.cms_testimonials"),
    );
    await assert.rejects(() =>
      db.query("select * from public.cms_site_settings"),
    );
    await assert.rejects(() =>
      db.query("select * from public.cms_promo_popups"),
    );
  } finally {
    await db.close();
  }
});

test("Old WhatsApp-first defaults are refreshed while admin edits stay untouched", async () => {
  const { buildDefaultPromoWhatsAppHref, DEFAULT_PUBLIC_CMS, refreshLegacyOrderCopy } =
    await import("../lib/cms");
  const [faq] = DEFAULT_PUBLIC_CMS.faqs;
  const [promo] = DEFAULT_PUBLIC_CMS.promoPopups;
  const out = refreshLegacyOrderCopy({
    ...DEFAULT_PUBLIC_CMS,
    faqs: [
      { ...faq, question_id: "Pesan lewat WhatsApp perlu akun?", answer_id: "Jawaban buatan admin." },
    ],
    promoPopups: [{ ...promo, cta_href: buildDefaultPromoWhatsAppHref() }],
  });
  assert.equal(out.faqs[0].question_id, "Pesan jasa perlu akun?");
  assert.equal(out.faqs[0].answer_id, "Jawaban buatan admin.");
  assert.equal(out.promoPopups[0].cta_href, "/order-form?product=cv");
});

test("Promo popup prices match the service catalog, including copy still stored in the database", async () => {
  const { DEFAULT_PUBLIC_CMS, optionalSafeAssetUrl, refreshLegacyOrderCopy } = await import("../lib/cms");
  const [, linkedin] = refreshLegacyOrderCopy({
    ...DEFAULT_PUBLIC_CMS,
    promoPopups: DEFAULT_PUBLIC_CMS.promoPopups.map((p) => ({
      ...p,
      description_id:
        "Optimasi Headline, About, Experience LinkedIn mulai Rp25.000 & Review Bedah CV Rp15.000 agar profilmu makin dilirik rekruter.",
      image_url: "/assets/promo-poster-branding.webp",
    })),
  }).promoPopups;
  assert.match(linkedin.description_id, /LinkedIn mulai Rp20\.000 & Review Bedah CV mulai Rp10\.000/);
  assert.equal(linkedin.image_url, "/assets/promo-poster-branding.webp?v=2");
  assert.ok(optionalSafeAssetUrl.safeParse(linkedin.image_url).success);
});
