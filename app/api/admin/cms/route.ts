import { NextResponse } from "next/server";
import { z } from "zod";
import {
  companyInput,
  DEFAULT_PUBLIC_CMS,
  faqInput,
  promoPopupInput,
  reorderInput,
  serviceUpdateInput,
  siteCopyInput,
  siteSettingsInput,
  testimonialInput,
  type CmsCompany,
  type CmsFaq,
  type CmsPromoPopup,
  type CmsService,
  type CmsSiteSettings,
  type CmsTestimonial,
} from "@/lib/cms";
import { hasAdminPermission } from "@/lib/admin-auth";
import { uuid } from "@/lib/model";
import {
  answer,
  checkOrigin,
  configured,
  invalidatePublicCmsCache,
  Problem,
  recordAuditEvent,
  requireAdmin,
  serviceClient,
} from "@/lib/server";

const cmsMutation = z.discriminatedUnion("op", [
  z.object({ op: z.literal("testimonial-create"), data: testimonialInput }),
  z.object({ op: z.literal("testimonial-update"), id: uuid, data: testimonialInput }),
  z.object({ op: z.literal("testimonial-delete"), id: uuid }),
  z.object({ op: z.literal("testimonial-reorder"), data: reorderInput }),
  z.object({ op: z.literal("faq-create"), data: faqInput }),
  z.object({ op: z.literal("faq-update"), id: uuid, data: faqInput }),
  z.object({ op: z.literal("faq-delete"), id: uuid }),
  z.object({ op: z.literal("faq-reorder"), data: reorderInput }),
  z.object({ op: z.literal("company-create"), data: companyInput }),
  z.object({ op: z.literal("company-update"), id: uuid, data: companyInput }),
  z.object({ op: z.literal("company-delete"), id: uuid }),
  z.object({ op: z.literal("company-reorder"), data: reorderInput }),
  z.object({ op: z.literal("promo-create"), data: promoPopupInput }),
  z.object({ op: z.literal("promo-update"), id: uuid, data: promoPopupInput }),
  z.object({ op: z.literal("promo-delete"), id: uuid }),
  z.object({ op: z.literal("promo-reorder"), data: reorderInput }),
  z.object({ op: z.literal("service-update"), data: serviceUpdateInput }),
  z.object({ op: z.literal("site-settings-update"), data: siteSettingsInput }),
  z.object({ op: z.literal("site-copy-update"), data: siteCopyInput }),
  z.object({ op: z.literal("seed-defaults") }),
]);

export async function GET() {
  try {
    if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({
        setupMode: true,
        role: "owner",
        ...DEFAULT_PUBLIC_CMS,
      });
    }

    const { role } = await requireAdmin("content:read");
    const server = serviceClient();
    const [testRes, faqRes, svcRes, compRes, promoRes, setRes] = await Promise.all([
      server
        .from("cms_testimonials")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("updated_at", { ascending: false }),
      server
        .from("cms_faqs")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("updated_at", { ascending: false }),
      server
        .from("cms_services")
        .select("*")
        .order("sort_order", { ascending: true }),
      server
        .from("cms_companies")
        .select("*")
        .order("row_group", { ascending: true })
        .order("sort_order", { ascending: true }),
      server
        .from("cms_promo_popups")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("updated_at", { ascending: false }),
      server
        .from("cms_site_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle<CmsSiteSettings>(),
    ]);

    return NextResponse.json(
      {
        setupMode: false,
        role,
        testimonials:
          !testRes.error && testRes.data
            ? (testRes.data as CmsTestimonial[])
            : DEFAULT_PUBLIC_CMS.testimonials,
        faqs:
          !faqRes.error && faqRes.data
            ? (faqRes.data as CmsFaq[])
            : DEFAULT_PUBLIC_CMS.faqs,
        services:
          !svcRes.error && svcRes.data && svcRes.data.length > 0
            ? (svcRes.data as CmsService[])
            : DEFAULT_PUBLIC_CMS.services,
        companies:
          !compRes.error && compRes.data
            ? (compRes.data as CmsCompany[])
            : DEFAULT_PUBLIC_CMS.companies,
        promoPopups:
          !promoRes.error && promoRes.data
            ? (promoRes.data as CmsPromoPopup[])
            : DEFAULT_PUBLIC_CMS.promoPopups,
        settings:
          !setRes.error && setRes.data
            ? { ...DEFAULT_PUBLIC_CMS.settings, ...setRes.data }
            : DEFAULT_PUBLIC_CMS.settings,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return answer(error);
  }
}

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const body = cmsMutation.parse(await request.json());

    const needsPricing =
      body.op === "service-update" || body.op === "site-settings-update";
    const { user, role } = await requireAdmin(
      needsPricing ? "pricing:write" : "content:write",
    );
    if (body.op === "seed-defaults" && !hasAdminPermission(role, "pricing:write")) {
      throw new Problem(403, "FORBIDDEN_ROLE");
    }

    const server = serviceClient();
    const now = new Date().toISOString();

    if (body.op === "seed-defaults") {
      const [existingTest, existingFaq, existingComp, existingPromo] = await Promise.all([
        server.from("cms_testimonials").select("id", { count: "exact", head: true }),
        server.from("cms_faqs").select("id", { count: "exact", head: true }),
        server.from("cms_companies").select("id", { count: "exact", head: true }),
        server.from("cms_promo_popups").select("id", { count: "exact", head: true }),
      ]);
      if ((existingTest.count ?? 0) === 0) {
        await server.from("cms_testimonials").insert(
          DEFAULT_PUBLIC_CMS.testimonials.map((t) => ({ ...t, updated_at: now })),
        );
      }
      if ((existingFaq.count ?? 0) === 0) {
        await server.from("cms_faqs").insert(
          DEFAULT_PUBLIC_CMS.faqs.map((f) => ({ ...f, updated_at: now })),
        );
      }
      if ((existingComp.count ?? 0) === 0) {
        await server.from("cms_companies").insert(
          DEFAULT_PUBLIC_CMS.companies.map((c) => ({ ...c, updated_at: now })),
        );
      }
      if (!existingPromo.error && (existingPromo.count ?? 0) === 0) {
        await server.from("cms_promo_popups").insert(
          DEFAULT_PUBLIC_CMS.promoPopups.map((p) => ({ ...p, updated_at: now })),
        );
      }
      await recordAuditEvent({
        actorId: user.id,
        action: "cms_seed_defaults",
        entityType: "cms",
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "testimonial-create") {
      const { data, error } = await server
        .from("cms_testimonials")
        .insert({ ...body.data, updated_at: now })
        .select("*")
        .single();
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "cms_testimonial_create",
        entityType: "testimonial",
        entityId: data.id,
        metadata: { name: data.name },
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true, item: data });
    }

    if (body.op === "testimonial-update") {
      const { data, error } = await server
        .from("cms_testimonials")
        .update({ ...body.data, updated_at: now })
        .eq("id", body.id)
        .select("*")
        .single();
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "cms_testimonial_update",
        entityType: "testimonial",
        entityId: body.id,
        metadata: { name: data.name },
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true, item: data });
    }

    if (body.op === "testimonial-delete") {
      const { error } = await server
        .from("cms_testimonials")
        .delete()
        .eq("id", body.id);
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "cms_testimonial_delete",
        entityType: "testimonial",
        entityId: body.id,
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "testimonial-reorder") {
      await Promise.all(
        body.data.items.map((item) =>
          server
            .from("cms_testimonials")
            .update({ sort_order: item.sort_order, updated_at: now })
            .eq("id", item.id),
        ),
      );
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "faq-create") {
      const { data, error } = await server
        .from("cms_faqs")
        .insert({ ...body.data, updated_at: now })
        .select("*")
        .single();
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "cms_faq_create",
        entityType: "faq",
        entityId: data.id,
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true, item: data });
    }

    if (body.op === "faq-update") {
      const { data, error } = await server
        .from("cms_faqs")
        .update({ ...body.data, updated_at: now })
        .eq("id", body.id)
        .select("*")
        .single();
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "cms_faq_update",
        entityType: "faq",
        entityId: body.id,
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true, item: data });
    }

    if (body.op === "faq-delete") {
      const { error } = await server.from("cms_faqs").delete().eq("id", body.id);
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "cms_faq_delete",
        entityType: "faq",
        entityId: body.id,
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "faq-reorder") {
      await Promise.all(
        body.data.items.map((item) =>
          server
            .from("cms_faqs")
            .update({ sort_order: item.sort_order, updated_at: now })
            .eq("id", item.id),
        ),
      );
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "company-create") {
      const { data, error } = await server
        .from("cms_companies")
        .insert({ ...body.data, updated_at: now })
        .select("*")
        .single();
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "cms_company_create",
        entityType: "company",
        entityId: data.id,
        metadata: { name: data.name },
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true, item: data });
    }

    if (body.op === "company-update") {
      const { data, error } = await server
        .from("cms_companies")
        .update({ ...body.data, updated_at: now })
        .eq("id", body.id)
        .select("*")
        .single();
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "cms_company_update",
        entityType: "company",
        entityId: body.id,
        metadata: { name: data.name },
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true, item: data });
    }

    if (body.op === "company-delete") {
      const { error } = await server
        .from("cms_companies")
        .delete()
        .eq("id", body.id);
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "cms_company_delete",
        entityType: "company",
        entityId: body.id,
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "company-reorder") {
      await Promise.all(
        body.data.items.map((item) =>
          server
            .from("cms_companies")
            .update({ sort_order: item.sort_order, updated_at: now })
            .eq("id", item.id),
        ),
      );
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "promo-create") {
      const { data, error } = await server
        .from("cms_promo_popups")
        .insert({ ...body.data, updated_at: now })
        .select("*")
        .single();
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "cms_promo_create",
        entityType: "promo_popup",
        entityId: data.id,
        metadata: { title: data.title_id, href: data.cta_href },
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true, item: data });
    }

    if (body.op === "promo-update") {
      const { data, error } = await server
        .from("cms_promo_popups")
        .update({ ...body.data, updated_at: now })
        .eq("id", body.id)
        .select("*")
        .single();
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "cms_promo_update",
        entityType: "promo_popup",
        entityId: body.id,
        metadata: { title: data.title_id, href: data.cta_href },
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true, item: data });
    }

    if (body.op === "promo-delete") {
      const { error } = await server
        .from("cms_promo_popups")
        .delete()
        .eq("id", body.id);
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "cms_promo_delete",
        entityType: "promo_popup",
        entityId: body.id,
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "promo-reorder") {
      await Promise.all(
        body.data.items.map((item) =>
          server
            .from("cms_promo_popups")
            .update({ sort_order: item.sort_order, updated_at: now })
            .eq("id", item.id),
        ),
      );
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "service-update") {
      const { data, error } = await server
        .from("cms_services")
        .upsert({ ...body.data, updated_at: now }, { onConflict: "product" })
        .select("*")
        .single();
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "cms_service_update",
        entityType: "service",
        entityId: body.data.product,
        metadata: { price: body.data.price },
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true, item: data });
    }

    if (body.op === "site-settings-update") {
      const { data, error } = await server
        .from("cms_site_settings")
        .upsert({ id: 1, ...body.data, updated_at: now }, { onConflict: "id" })
        .select("*")
        .single();
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "cms_site_settings_update",
        entityType: "site_settings",
        entityId: "1",
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true, settings: data });
    }

    // site-copy-update (editor or owner; never touches whatsapp_number / service_estimate)
    const { data, error } = await server
      .from("cms_site_settings")
      .update({ ...body.data, updated_at: now })
      .eq("id", 1)
      .select("*")
      .single();
    if (error) throw error;
    await recordAuditEvent({
      actorId: user.id,
      action: "cms_site_copy_update",
      entityType: "site_settings",
      entityId: "1",
    });
    invalidatePublicCmsCache();
    return NextResponse.json({ ok: true, settings: data });
  } catch (error) {
    return answer(error);
  }
}
