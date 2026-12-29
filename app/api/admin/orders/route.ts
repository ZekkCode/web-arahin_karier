import { after, NextResponse } from "next/server";
import { z } from "zod";
import { hasAdminPermission } from "@/lib/admin-auth";
import {
  impactMetricsInput,
  impactRecordInput,
  type ImpactMetrics,
  type ImpactRecord,
} from "@/lib/impact";
import { DEFAULT_EDITOR_PLANS, plan, template, uuid, type Plan, type Template } from "@/lib/model";
import { canTransitionTrackingStage } from "@/lib/order-fsm";
import { type CvIntakeData, type StoredCvIntake } from "@/lib/cv-intake";
import {
  DEFAULT_PROMO_VOUCHERS,
  DEFAULT_PUBLIC_TRACKING_ORDERS,
  maskClientName,
  promoVoucherSchema,
  trackingStageSchema,
  type PromoVoucher,
  type PublicOrderTracking,
  type TrackingStage,
} from "@/lib/vouchers";
import {
  answer,
  checkOrigin,
  configured,
  getGoogleIntegrationConfig,
  invalidatePublicCmsCache,
  Problem,
  recordAuditEvent,
  requireAdmin,
  serviceClient,
} from "@/lib/server";
import {
  pushStatusUpdateToGoogleSheet,
  retryPendingSheetSyncs,
} from "@/lib/sheet-sync";

const optionalGoogleUrl = (allowedHosts: string[]) =>
  z
    .string()
    .trim()
    .max(500)
    .default("")
    .refine(
      (value) => {
        if (!value) return true;
        try {
          const parsed = new URL(value);
          return (
            parsed.protocol === "https:" &&
            allowedHosts.includes(parsed.hostname.toLowerCase())
          );
        } catch {
          return false;
        }
      },
      { message: "URL harus memakai https:// pada domain Google resmi" },
    );

const ordersMutation = z.discriminatedUnion("op", [
  z.object({ op: z.literal("order-start"), id: uuid }),
  z.object({ op: z.literal("order-done"), id: uuid }),
  z.object({ op: z.literal("order-confirm"), id: uuid }),
  z.object({ op: z.literal("impact-create"), data: impactRecordInput }),
  z.object({ op: z.literal("impact-update"), id: uuid, data: impactRecordInput }),
  z.object({ op: z.literal("impact-delete"), id: uuid }),
  z.object({ op: z.literal("impact-metrics"), data: impactMetricsInput }),
  z.object({ op: z.literal("impact-sync-completed") }),
  z.object({ op: z.literal("template-save"), data: template }),
  z.object({ op: z.literal("plan-save"), data: plan }),
  z.object({ op: z.literal("voucher-save"), data: promoVoucherSchema }),
  z.object({
    op: z.literal("voucher-delete"),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,32}$/),
  }),
  z.object({
    op: z.literal("tracking-update"),
    id: uuid,
    tracking_code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{4,24}$/),
    tracking_stage: trackingStageSchema,
    estimated_done_at: z.string().trim().max(80).default(""),
    client_alias: z.string().trim().max(40).default(""),
    tracking_note_id: z.string().trim().max(260).default(""),
    tracking_note_en: z.string().trim().max(260).default(""),
  }),
  z.object({
    op: z.literal("tracking-upsert"),
    tracking_code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{4,24}$/),
    client_name: z.string().trim().max(80).default(""),
    client_alias: z.string().trim().max(40).default(""),
    product_name_id: z.string().trim().min(1).max(160),
    product_name_en: z.string().trim().max(160).default(""),
    stage: trackingStageSchema,
    estimated_done_at: z.string().trim().max(80).default("1-2 hari kerja"),
    note_id: z.string().trim().max(260).default(""),
    note_en: z.string().trim().max(260).default(""),
  }),
  z.object({
    op: z.literal("intake-delete"),
    tracking_code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{4,24}$/),
  }),
  z.object({
    op: z.literal("intake-resync"),
    tracking_code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{4,24}$/)
      .optional(),
  }),
  z.object({
    op: z.literal("google-integration-save"),
    data: z.object({
      accountEmail: z.string().trim().max(160).default(""),
      spreadsheetUrl: optionalGoogleUrl(["docs.google.com"]),
      formPublicUrl: optionalGoogleUrl(["docs.google.com", "forms.gle"]),
      formEditUrl: optionalGoogleUrl(["docs.google.com"]),
      appsScriptUrl: optionalGoogleUrl(["script.google.com"]),
      webhookUrl: optionalGoogleUrl(["script.google.com"]),
      webhookSecret: z.string().trim().max(200).optional(),
      manualPaymentInstructions: z.string().trim().max(600).default(""),
    }),
  }),
  z.object({
    op: z.literal("google-integration-test"),
  }),
]);

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function mapProductToImpactService(
  product: string | undefined,
): "cv" | "bundle" | "review" {
  if (product === "bundle") return "bundle";
  if (product === "review") return "review";
  return "cv";
}

async function ensureImpactRecordForCompletedOrder(
  server: ReturnType<typeof serviceClient>,
  input: {
    trackingCode: string;
    roleTitle: string;
    serviceProduct?: string;
    helpedAt?: string;
  },
): Promise<boolean> {
  const cleanRole = (input.roleTitle || "Kandidat Karier ATS").trim().slice(0, 120);
  const roleTitle = cleanRole.length >= 2 ? cleanRole : "Kandidat Karier ATS";
  const marker = `[${input.trackingCode}]`;
  const existing = await server
    .from("impact_records")
    .select("id")
    .ilike("outcome", `%${marker}%`)
    .limit(1);
  if (!existing.error && existing.data && existing.data.length > 0) {
    return false;
  }
  const serviceType = mapProductToImpactService(input.serviceProduct);
  const helpedAt = (input.helpedAt || new Date().toISOString()).slice(0, 10);
  const { error } = await server.from("impact_records").insert({
    role_title: roleTitle,
    service_type: serviceType,
    docs_count: serviceType === "bundle" ? 2 : 1,
    outcome: `Dokumen selesai & siap kirim ${marker}`,
    helped_at: helpedAt,
    published: true,
  });
  return !error;
}

async function removeAutoImpactRecordForOrder(
  server: ReturnType<typeof serviceClient>,
  trackingCode: string,
): Promise<void> {
  const marker = `[${trackingCode}]`;
  await server.from("impact_records").delete().ilike("outcome", `%${marker}%`);
}

function stageToSheetStatusLabel(stage: TrackingStage): string {
  if (stage === "ready") return "Siap Dikirim";
  if (stage === "qa") return "Quality Check";
  if (stage === "drafting") return "Sedang Disusun";
  return "Menunggu Data";
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const statusFilter = url.searchParams.get("status");
    const q = (url.searchParams.get("q") || "").trim().slice(0, 80);
    const format = url.searchParams.get("format");

    if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      if (format === "csv") {
        const header = "id,created_at,product,language,amount,payment,paid_at,status,payment_reference\n";
        return new NextResponse(header, {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="arahin-orders.csv"',
            "Cache-Control": "no-store",
          },
        });
      }
      return NextResponse.json({
        setupMode: true,
        role: "owner",
        orders: [],
        ordersTotal: 0,
        impactRecords: [],
        impactMetrics: {
          extra_helped_clients: 0,
          extra_documents: 0,
          interview_rate_note: "",
        },
        templates: [],
        plans: DEFAULT_EDITOR_PLANS,
        vouchers: DEFAULT_PROMO_VOUCHERS,
        trackingOrders: DEFAULT_PUBLIC_TRACKING_ORDERS,
        intakeSubmissions: [],
      });
    }

    const { role } = await requireAdmin("orders:read");
    const limit = Math.min(
      format === "csv" ? 500 : 100,
      Math.max(1, Number(url.searchParams.get("limit") || (format === "csv" ? 500 : 25)) || 25),
    );
    const offset = Math.max(0, Number(url.searchParams.get("offset") || 0) || 0);

    const server = serviceClient();
    let orderQuery = server
      .from("orders")
      .select(
        "id,product,payment,status,paid_at,amount,language,created_at,payment_reference,brief",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (
      statusFilter === "received" ||
      statusFilter === "working" ||
      statusFilter === "done"
    ) {
      orderQuery = orderQuery.eq("status", statusFilter);
    }

    if (q) {
      const cleanQ = q.replace(/[,%*()]/g, " ").trim();
      if (cleanQ) {
        orderQuery = orderQuery.or(
          `payment_reference.ilike.%${cleanQ}%,product.ilike.%${cleanQ}%,brief.ilike.%${cleanQ}%`,
        );
      }
    }

    if (format === "csv") {
      const ordersRes = await orderQuery;
      if (ordersRes.error) throw ordersRes.error;
      const rows = (ordersRes.data ?? []) as {
        id: string;
        created_at: string;
        product: string;
        language: string;
        amount: number;
        payment: string;
        paid_at: string | null;
        status: string;
        payment_reference: string;
      }[];
      const csvLines = [
        "id,created_at,product,language,amount,payment,paid_at,status,payment_reference",
        ...rows.map((r) =>
          [
            r.id,
            r.created_at,
            r.product,
            r.language,
            r.amount,
            r.payment,
            r.paid_at ?? "",
            r.status,
            r.payment_reference ?? "",
          ]
            .map(escapeCsvCell)
            .join(","),
        ),
      ];
      return new NextResponse(csvLines.join("\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="arahin-orders.csv"',
          "Cache-Control": "no-store",
        },
      });
    }

    const [
      ordersRes,
      recordsRes,
      metricsRes,
      templatesRes,
      plansRes,
      vouchersRes,
      intakeRes,
    ] = await Promise.all([
      orderQuery,
      server
        .from("impact_records")
        .select("*")
        .order("helped_at", { ascending: false })
        .order("created_at", { ascending: false })
        .returns<ImpactRecord[]>(),
      server
        .from("impact_metrics")
        .select("extra_helped_clients,extra_documents,interview_rate_note")
        .eq("id", 1)
        .maybeSingle<ImpactMetrics>(),
      server
        .from("templates")
        .select("*")
        .order("version", { ascending: false })
        .returns<Template[]>(),
      server.from("plans").select("*").order("code").returns<Plan[]>(),
      server
        .from("promo_vouchers")
        .select(
          "code,discount_type,discount_value,min_amount,max_uses,used_count,applies_to,active,expires_at,note_id,note_en",
        )
        .order("code")
        .returns<PromoVoucher[]>(),
      server
        .from("cv_intake_submissions")
        .select(
          "tracking_code,source,client_name,product_name_id,product_name_en,client_alias,stage,estimated_done_at,note_id,note_en,payload,wa_summary,sheet_synced,created_at,updated_at",
        )
        .order("created_at", { ascending: false })
        .limit(100)
        .returns<
          {
            tracking_code: string;
            source: "web" | "google_form" | "admin";
            client_name: string;
            product_name_id: string;
            product_name_en: string;
            client_alias: string;
            stage: TrackingStage;
            estimated_done_at: string;
            note_id: string;
            note_en: string;
            payload: CvIntakeData | null;
            wa_summary: string;
            sheet_synced: boolean;
            created_at: string;
            updated_at: string;
          }[]
        >(),
    ]);

    if (ordersRes.error) throw ordersRes.error;

    const intakeRows = intakeRes.error ? [] : (intakeRes.data ?? []);
    const trackingOrders: (PublicOrderTracking & {
      client_name?: string;
      phone?: string;
      email?: string;
      target_role?: string;
      service_product?: CvIntakeData["serviceProduct"];
      estimated_total_idr?: number;
      source?: "web" | "google_form" | "admin";
    })[] = intakeRows.map((row) => ({
      tracking_code: row.tracking_code,
      client_alias: maskClientName(row.client_alias || row.client_name || "Klien"),
      client_name: row.payload?.fullName || row.client_name || "",
      phone: row.payload?.phone || "",
      email: row.payload?.email || "",
      target_role: row.payload?.targetRole || "",
      service_product: row.payload?.serviceProduct,
      estimated_total_idr: row.payload?.estimatedTotalIdr,
      source: row.source,
      product_name_id: row.product_name_id || "Layanan Arahin Karier",
      product_name_en: row.product_name_en || row.product_name_id || "Arahin Karier Service",
      stage: row.stage,
      estimated_done_at: row.estimated_done_at || "1-2 hari kerja",
      note_id: row.note_id || "",
      note_en: row.note_en || "",
      updated_at: row.updated_at,
    }));
    const intakeSubmissions: StoredCvIntake[] = intakeRows
      .filter((row) => Boolean(row.wa_summary && row.payload && row.payload.fullName))
      .map((row) => ({
        tracking_code: row.tracking_code,
        source: row.source === "google_form" ? "google_form" : "web",
        created_at: row.created_at,
        updated_at: row.updated_at,
        stage: row.stage,
        estimated_done_at: row.estimated_done_at || "1-2 hari kerja",
        note_id: row.note_id || "",
        sheetSynced: Boolean(row.sheet_synced),
        data: row.payload as CvIntakeData,
        waSummary: row.wa_summary,
      }));

    return NextResponse.json(
      {
        setupMode: false,
        role,
        orders: ordersRes.data ?? [],
        ordersTotal: ordersRes.count ?? 0,
        impactRecords: recordsRes.error ? [] : (recordsRes.data ?? []),
        impactMetrics:
          metricsRes.error || !metricsRes.data
            ? {
                extra_helped_clients: 0,
                extra_documents: 0,
                interview_rate_note: "",
              }
            : metricsRes.data,
        templates: templatesRes.error ? [] : (templatesRes.data ?? []),
        plans: plansRes.error ? [] : (plansRes.data ?? []),
        vouchers: vouchersRes.error
          ? DEFAULT_PROMO_VOUCHERS
          : (vouchersRes.data ?? []),
        trackingOrders,
        intakeSubmissions,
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
    const body = ordersMutation.parse(await request.json());

    const requiredPerm =
      body.op === "google-integration-save" ||
      body.op === "google-integration-test"
        ? "integrations:write"
        : body.op === "order-confirm"
          ? "orders:confirm"
          : body.op === "template-save" ||
              body.op === "plan-save" ||
              body.op === "voucher-save" ||
              body.op === "voucher-delete"
            ? "pricing:write"
            : body.op.startsWith("impact-")
              ? "impact:write"
              : "orders:write";

    const { user, role } = await requireAdmin(requiredPerm);
    if (
      (body.op === "google-integration-save" ||
        body.op === "google-integration-test" ||
        body.op === "order-confirm" ||
        body.op === "template-save" ||
        body.op === "plan-save" ||
        body.op === "voucher-save" ||
        body.op === "voucher-delete") &&
      !hasAdminPermission(role, requiredPerm)
    ) {
      throw new Problem(403, "FORBIDDEN_ROLE");
    }

    const server = serviceClient();

    if (body.op === "order-start") {
      const { error } = await server
        .from("orders")
        .update({ status: "working" })
        .eq("id", body.id);
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        orderId: body.id,
        action: "order_started",
        entityType: "order",
        entityId: body.id,
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "order-done") {
      const { data: orderRow, error } = await server
        .from("orders")
        .update({ status: "done", tracking_stage: "ready" })
        .eq("id", body.id)
        .select("id,product,tracking_code,brief")
        .maybeSingle<{
          id: string;
          product: string;
          tracking_code: string | null;
          brief: string | null;
        }>();
      if (error) throw error;
      if (orderRow && (orderRow.product === "cv" || orderRow.product === "bundle")) {
        await ensureImpactRecordForCompletedOrder(server, {
          trackingCode: orderRow.tracking_code || orderRow.id.slice(0, 8).toUpperCase(),
          roleTitle:
            orderRow.product === "bundle"
              ? "Paket CV + Surat Lamaran"
              : "Jasa CV PDF ATS",
          serviceProduct: orderRow.product,
        });
        invalidatePublicCmsCache();
      }
      await recordAuditEvent({
        actorId: user.id,
        orderId: body.id,
        action: "order_marked_done",
        entityType: "order",
        entityId: body.id,
      });
      return NextResponse.json({ ok: true });
    }

    if (body.op === "order-confirm") {
      const { error } = await server.rpc("confirm_payment", {
        p_order: body.id,
        p_payment: "manual",
        p_actor: user.id,
      });
      if (error) throw error;
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "impact-create") {
      const { data, error } = await server
        .from("impact_records")
        .insert(body.data)
        .select("*")
        .single();
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "impact_record_create",
        entityType: "impact_record",
        entityId: data.id,
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true, item: data });
    }

    if (body.op === "impact-update") {
      const { data, error } = await server
        .from("impact_records")
        .update(body.data)
        .eq("id", body.id)
        .select("*")
        .single();
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "impact_record_update",
        entityType: "impact_record",
        entityId: body.id,
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true, item: data });
    }

    if (body.op === "impact-delete") {
      const { error } = await server
        .from("impact_records")
        .delete()
        .eq("id", body.id);
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "impact_record_delete",
        entityType: "impact_record",
        entityId: body.id,
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "impact-metrics") {
      const { error } = await server.from("impact_metrics").upsert(
        {
          id: 1,
          ...body.data,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" },
      );
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "impact_metrics_update",
        entityType: "impact_metrics",
        entityId: "1",
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "impact-sync-completed") {
      const readyRes = await server
        .from("cv_intake_submissions")
        .select("tracking_code,product_name_id,payload,updated_at")
        .eq("stage", "ready")
        .limit(100)
        .returns<
          {
            tracking_code: string;
            product_name_id: string;
            payload: CvIntakeData | null;
            updated_at: string;
          }[]
        >();
      let syncedCount = 0;
      for (const row of readyRes.data ?? []) {
        const inserted = await ensureImpactRecordForCompletedOrder(server, {
          trackingCode: row.tracking_code,
          roleTitle: row.payload?.targetRole || row.product_name_id || "Jasa CV ATS",
          serviceProduct: row.payload?.serviceProduct,
          helpedAt: row.updated_at,
        });
        if (inserted) syncedCount += 1;
      }
      invalidatePublicCmsCache();
      await recordAuditEvent({
        actorId: user.id,
        action: "impact_sync_completed",
        entityType: "impact_record",
        entityId: "batch",
        metadata: { syncedCount },
      });
      return NextResponse.json({ ok: true, syncedCount });
    }

    if (body.op === "template-save") {
      const { error } = await server.from("templates").upsert(body.data, {
        onConflict: "slug,version",
      });
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "template_save",
        entityType: "template",
        entityId: `${body.data.slug}:${body.data.version}`,
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "voucher-save") {
      const { error } = await server.from("promo_vouchers").upsert(
        {
          ...body.data,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "code" },
      );
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "voucher_save",
        entityType: "promo_voucher",
        entityId: body.data.code,
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "voucher-delete") {
      const { error } = await server
        .from("promo_vouchers")
        .delete()
        .eq("code", body.code);
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "voucher_delete",
        entityType: "promo_voucher",
        entityId: body.code,
      });
      invalidatePublicCmsCache();
      return NextResponse.json({ ok: true });
    }

    if (body.op === "tracking-upsert") {
      const nowIso = new Date().toISOString();
      const existing = await server
        .from("cv_intake_submissions")
        .select("tracking_code,client_name,client_alias,stage,payload")
        .eq("tracking_code", body.tracking_code)
        .maybeSingle<{
          tracking_code: string;
          client_name: string;
          client_alias: string;
          stage: TrackingStage;
          payload: CvIntakeData | null;
        }>();

      const prevStage = existing.data?.stage ?? null;
      if (prevStage && !canTransitionTrackingStage(prevStage, body.stage)) {
        throw new Problem(409, "INVALID_STAGE_TRANSITION");
      }

      const resolvedAlias = body.client_name
        ? maskClientName(body.client_name)
        : body.client_alias || existing.data?.client_alias || maskClientName("Klien");

      if (!existing.error && existing.data) {
        const { error } = await server
          .from("cv_intake_submissions")
          .update({
            client_alias: resolvedAlias,
            product_name_id: body.product_name_id,
            product_name_en: body.product_name_en || body.product_name_id,
            stage: body.stage,
            estimated_done_at: body.estimated_done_at,
            note_id: body.note_id,
            note_en: body.note_en || body.note_id,
            updated_at: nowIso,
          })
          .eq("tracking_code", body.tracking_code);
        if (error) throw error;
      } else {
        const { error } = await server.from("cv_intake_submissions").insert({
          tracking_code: body.tracking_code,
          source: "admin",
          client_name: body.client_name,
          client_alias: resolvedAlias,
          product_name_id: body.product_name_id,
          product_name_en: body.product_name_en || body.product_name_id,
          stage: body.stage,
          estimated_done_at: body.estimated_done_at,
          note_id: body.note_id,
          note_en: body.note_en || body.note_id,
          updated_at: nowIso,
        });
        if (error) throw error;
      }

      let impactSynced = false;
      if (body.stage === "ready") {
        impactSynced = await ensureImpactRecordForCompletedOrder(server, {
          trackingCode: body.tracking_code,
          roleTitle:
            existing.data?.payload?.targetRole ||
            body.product_name_id ||
            "Jasa CV ATS",
          serviceProduct: existing.data?.payload?.serviceProduct,
          helpedAt: nowIso,
        });
      } else if (prevStage === "ready") {
        await removeAutoImpactRecordForOrder(server, body.tracking_code);
      }
      invalidatePublicCmsCache();

      const sheetStatusLabel = stageToSheetStatusLabel(body.stage);
      const codeForSheet = body.tracking_code;
      after(async () => {
        await pushStatusUpdateToGoogleSheet({
          trackingCode: codeForSheet,
          statusLabel: sheetStatusLabel,
        });
      });

      await recordAuditEvent({
        actorId: user.id,
        action: "public_tracking_upsert",
        entityType: "cv_intake",
        entityId: body.tracking_code,
        metadata: { fromStage: prevStage, stage: body.stage, impactSynced },
      });
      return NextResponse.json({ ok: true, impactSynced });
    }

    if (body.op === "intake-delete") {
      const { error } = await server
        .from("cv_intake_submissions")
        .delete()
        .eq("tracking_code", body.tracking_code);
      if (error) throw error;
      await removeAutoImpactRecordForOrder(server, body.tracking_code);
      invalidatePublicCmsCache();
      await recordAuditEvent({
        actorId: user.id,
        action: "cv_intake_delete",
        entityType: "cv_intake",
        entityId: body.tracking_code,
      });
      return NextResponse.json({ ok: true });
    }

    if (body.op === "intake-resync") {
      const summary = await retryPendingSheetSyncs({
        trackingCode: body.tracking_code,
        limit: body.tracking_code ? 1 : 25,
      });
      await recordAuditEvent({
        actorId: user.id,
        action: "cv_intake_resync",
        entityType: "cv_intake",
        entityId: body.tracking_code ?? "batch",
        metadata: {
          checked: summary.checked,
          synced: summary.synced,
          failed: summary.failed,
        },
      });
      return NextResponse.json({ ok: true, ...summary });
    }

    if (body.op === "google-integration-save") {
      const current = await getGoogleIntegrationConfig();
      const nextSecret =
        body.data.webhookSecret && body.data.webhookSecret.length > 0
          ? body.data.webhookSecret
          : current.webhookSecret;

      const { error } = await server
        .from("admin_integration_settings")
        .upsert(
          {
            id: 1,
            google_account_email: body.data.accountEmail,
            google_sheet_url: body.data.spreadsheetUrl,
            google_form_public_url: body.data.formPublicUrl,
            google_form_edit_url: body.data.formEditUrl,
            google_apps_script_url: body.data.appsScriptUrl,
            google_webhook_url: body.data.webhookUrl,
            google_webhook_secret: nextSecret,
            manual_payment_instructions: body.data.manualPaymentInstructions,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "id" },
        );
      if (error) throw error;

      await recordAuditEvent({
        actorId: user.id,
        action: "google_integration_save",
        entityType: "admin_integration_settings",
        entityId: "1",
        metadata: {
          hasWebhookUrl: Boolean(body.data.webhookUrl),
          hasWebhookSecret: Boolean(nextSecret),
        },
      });
      invalidatePublicCmsCache();
      return NextResponse.json({
        ok: true,
        webhookConfigured: Boolean(body.data.webhookUrl && nextSecret),
        hasWebhookSecret: Boolean(nextSecret),
      });
    }

    if (body.op === "google-integration-test") {
      const cfg = await getGoogleIntegrationConfig();
      if (!cfg.webhookUrl || !/^https:\/\/script\.google\.com\//i.test(cfg.webhookUrl)) {
        return NextResponse.json(
          { ok: false, connected: false, error: "MISSING_WEBHOOK_URL" },
          { status: 400 },
        );
      }
      if (!cfg.webhookSecret) {
        return NextResponse.json(
          { ok: false, connected: false, error: "MISSING_WEBHOOK_SECRET" },
          { status: 400 },
        );
      }
      try {
        const res = await fetch(cfg.webhookUrl, {
          method: "POST",
          redirect: "follow",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            secret: cfg.webhookSecret,
            trackingCode: "AK-TEST-PING",
            rowValues: [],
          }),
          signal: AbortSignal.timeout(9000),
        });
        const text = await res.text();
        let parsedRes: { ok?: boolean; error?: string } | null = null;
        try {
          parsedRes = JSON.parse(text) as { ok?: boolean; error?: string };
        } catch {
          parsedRes = null;
        }
        const connected = res.ok && parsedRes?.ok === true;
        return NextResponse.json({
          ok: true,
          connected,
          detail: connected
            ? "OK"
            : parsedRes?.error || `HTTP_${res.status}`,
        });
      } catch {
        return NextResponse.json({
          ok: true,
          connected: false,
          detail: "NETWORK_TIMEOUT",
        });
      }
    }

    if (body.op === "tracking-update") {
      const existingOrder = await server
        .from("orders")
        .select("tracking_stage")
        .eq("id", body.id)
        .maybeSingle<{ tracking_stage: TrackingStage | null }>();
      const prevStage = existingOrder.data?.tracking_stage ?? null;
      if (prevStage && !canTransitionTrackingStage(prevStage, body.tracking_stage)) {
        throw new Problem(409, "INVALID_STAGE_TRANSITION");
      }
      const { error } = await server
        .from("orders")
        .update({
          tracking_code: body.tracking_code,
          tracking_stage: body.tracking_stage,
          estimated_done_at: body.estimated_done_at,
          client_alias: maskClientName(body.client_alias || "Klien"),
          tracking_note_id: body.tracking_note_id,
          tracking_note_en: body.tracking_note_en,
        })
        .eq("id", body.id);
      if (error) throw error;
      await recordAuditEvent({
        actorId: user.id,
        action: "order_tracking_update",
        entityType: "order",
        orderId: body.id,
        metadata: {
          fromStage: prevStage,
          tracking_code: body.tracking_code,
          tracking_stage: body.tracking_stage,
        },
      });
      return NextResponse.json({ ok: true });
    }

    // plan-save
    const { error } = await server.from("plans").upsert(body.data, {
      onConflict: "code",
    });
    if (error) throw error;
    await recordAuditEvent({
      actorId: user.id,
      action: "plan_save",
      entityType: "plan",
      entityId: body.data.code,
    });
    invalidatePublicCmsCache();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return answer(error);
  }
}
