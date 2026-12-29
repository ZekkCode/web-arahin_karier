import { NextResponse } from "next/server";
import { z } from "zod";
import {
  aiInput,
  checkout,
  reconcilePayment,
  suggest,
} from "@/lib/integrations";
import {
  impactMetricsInput,
  impactRecordInput,
  type ImpactMetrics,
  type ImpactRecord,
} from "@/lib/impact";
import { exportDraft, resolveDocument } from "@/lib/exports";
import { isFeatureFlagActive } from "@/lib/feature-flags";
import { getSystemFontAvailability } from "@/lib/fonts";
import { getRequestId } from "@/lib/observability";
import { liveOrderLoadShedder } from "@/lib/order-fsm";
import { generatePdf } from "@/lib/pdf";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import {
  application,
  blankProfile,
  documentData,
  locale,
  orderDraftData,
  plan,
  product,
  profile,
  template,
  uuid,
  type DocumentData,
  type Order,
  type OrderDraft,
  type Plan,
  type Template,
} from "@/lib/model";
import {
  answer,
  checkOrigin,
  claimVoucherAtomically,
  getFeatureFlags,
  getGoogleIntegrationConfig,
  invalidatePublicCmsCache,
  Problem,
  releaseVoucherAtomically,
  serviceClient,
  session,
  settings,
} from "@/lib/server";
import { recordSloSample } from "@/lib/slo";
import { evaluateVoucher, type PromoVoucher, type TrackingStage } from "@/lib/vouchers";
import type { CvIntakeData, StoredCvIntake } from "@/lib/cv-intake";

const id = z.object({ id: uuid });
const input = z.discriminatedUnion("op", [
  z.object({ op: z.literal("profile"), data: profile }),
  z.object({
    op: z.literal("save"),
    id: uuid.optional(),
    revision: z.number().int().min(0).optional(),
    data: documentData,
  }),
  z.object({
    op: z.literal("rename"),
    id: uuid,
    revision: z.number().int().min(0),
    title: z.string().trim().min(1).max(250),
  }),
  z.object({ op: z.literal("delete"), id: uuid }),
  z.object({ op: z.literal("export"), id: uuid, requestId: uuid }),
  z.object({
    op: z.literal("application"),
    id: uuid.optional(),
    data: application,
  }),
  z.object({ op: z.literal("remove-application"), id: uuid }),
  z.object({ op: z.literal("ai"), data: aiInput }),
  z.object({
    op: z.literal("order-draft-save"),
    id: uuid.optional(),
    product: z.enum(["cv", "bundle"]),
    language: locale,
    data: orderDraftData,
  }),
  z.object({ op: z.literal("order-draft-delete"), id: uuid }),
  z.object({
    op: z.literal("order"),
    product,
    language: locale,
    brief: z.string().trim().max(12000),
    payment: z.enum(["manual", "gateway"]),
    reference: z.string().trim().max(150),
    voucherCode: z.string().trim().max(32).optional(),
    requestId: uuid.optional(),
    draftId: uuid.optional(),
  }),
  z.object({ op: z.literal("payment-refresh"), id: uuid }),
  z.object({ op: z.literal("order-open"), id: uuid }),
  z.object({ op: z.literal("order-confirm"), id: uuid }),
  z.object({ op: z.literal("order-start"), id: uuid }),
  z.object({
    op: z.literal("order-deliver"),
    id: uuid,
    drafts: z.array(uuid).min(1).max(2),
  }),
  z.object({ op: z.literal("template"), data: template }),
  z.object({ op: z.literal("plan"), data: plan }),
  z.object({ op: z.literal("impact-metrics"), data: impactMetricsInput }),
  z.object({ op: z.literal("impact-create"), data: impactRecordInput }),
  z.object({ op: z.literal("impact-update"), id: uuid, data: impactRecordInput }),
  z.object({ op: z.literal("impact-delete"), id: uuid }),
]);

function requireData<T>(result: {
  data: T | null;
  error: unknown;
}): NonNullable<T> {
  if (result.error) throw result.error;
  if (result.data === null) throw new Problem(404, "NOT_FOUND");
  return result.data as NonNullable<T>;
}

export async function GET(request: Request) {
  try {
    const { db, user, owner } = await session();
    const url = new URL(request.url);
    const scopeParam = url.searchParams.get("scope");
    const scopes = scopeParam
      ? new Set(
          scopeParam
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        )
      : null;
    const want = (key: string) => !scopes || scopes.has(key);

    const ordersLimitRaw = Number(url.searchParams.get("ordersLimit"));
    const ordersOffsetRaw = Number(url.searchParams.get("ordersOffset"));
    const ordersLimit =
      Number.isFinite(ordersLimitRaw) && ordersLimitRaw > 0
        ? Math.min(200, Math.floor(ordersLimitRaw))
        : null;
    const ordersOffset =
      Number.isFinite(ordersOffsetRaw) && ordersOffsetRaw >= 0
        ? Math.floor(ordersOffsetRaw)
        : 0;

    const exportsLimitRaw = Number(url.searchParams.get("exportsLimit"));
    const exportsOffsetRaw = Number(url.searchParams.get("exportsOffset"));
    const exportsLimit =
      Number.isFinite(exportsLimitRaw) && exportsLimitRaw > 0
        ? Math.min(200, Math.floor(exportsLimitRaw))
        : null;
    const exportsOffset =
      Number.isFinite(exportsOffsetRaw) && exportsOffsetRaw >= 0
        ? Math.floor(exportsOffsetRaw)
        : 0;

    const catalogue = serviceClient();
    const buildOrdersQuery = () => {
      const base = owner
        ? serviceClient()
            .from("orders")
            .select(
              "id,product,payment,status,paid_at,amount,language,created_at,payment_reference",
              { count: "exact" },
            )
            .order("created_at", { ascending: false })
        : db
            .from("orders")
            .select("*", { count: "exact" })
            .order("created_at", { ascending: false });
      return ordersLimit !== null
        ? base.range(ordersOffset, ordersOffset + ordersLimit - 1)
        : base;
    };

    const buildExportsQuery = () => {
      const base = db
        .from("exports")
        .select("id,snapshot,created_at,is_free,credit_order", {
          count: "exact",
        })
        .order("created_at", { ascending: false });
      return exportsLimit !== null
        ? base.range(exportsOffset, exportsOffset + exportsLimit - 1)
        : base;
    };

    const results = await Promise.all([
      want("documents")
        ? db
            .from("documents")
            .select("id,data,revision,updated_at")
            .order("updated_at", { ascending: false })
        : Promise.resolve({ data: null, error: null }),
      want("profile")
        ? db.from("profile_entries").select("content").maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      want("templates")
        ? catalogue
            .from("templates")
            .select("*")
            .order("version", { ascending: false })
            .returns<Template[]>()
        : Promise.resolve({ data: null as Template[] | null, error: null }),
      want("applications")
        ? db
            .from("applications")
            .select("id,data")
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: null, error: null }),
      want("orders")
        ? buildOrdersQuery()
        : Promise.resolve({ data: null, count: null, error: null }),
      want("plans")
        ? db.from("plans").select("*")
        : Promise.resolve({ data: null, error: null }),
      want("subscriptions")
        ? db
            .from("subscriptions")
            .select("*")
            .order("starts_at", { ascending: false })
        : Promise.resolve({ data: null, error: null }),
      want("exports")
        ? buildExportsQuery()
        : Promise.resolve({ data: null, count: null, error: null }),
      !owner && want("orderDrafts")
        ? db
            .from("order_drafts")
            .select("id,product,language,data,updated_at")
            .order("updated_at", { ascending: false })
        : Promise.resolve({ data: [] as OrderDraft[], error: null }),
      owner && want("impact")
        ? catalogue
            .from("impact_records")
            .select("*")
            .order("helped_at", { ascending: false })
            .order("created_at", { ascending: false })
            .returns<ImpactRecord[]>()
        : Promise.resolve({ data: [] as ImpactRecord[], error: null }),
      owner && want("impact")
        ? catalogue
            .from("impact_metrics")
            .select("extra_helped_clients,extra_documents,interview_rate_note")
            .eq("id", 1)
            .maybeSingle<ImpactMetrics>()
        : Promise.resolve({ data: null as ImpactMetrics | null, error: null }),
      owner && want("documents")
        ? catalogue
            .from("cv_intake_submissions")
            .select(
              "tracking_code,source,stage,estimated_done_at,note_id,payload,wa_summary,sheet_synced,created_at,updated_at",
            )
            .order("created_at", { ascending: false })
            .limit(60)
            .returns<
              {
                tracking_code: string;
                source: "web" | "google_form" | "admin";
                stage: TrackingStage;
                estimated_done_at: string;
                note_id: string;
                payload: CvIntakeData | null;
                wa_summary: string;
                sheet_synced: boolean;
                created_at: string;
                updated_at: string;
              }[]
            >()
        : Promise.resolve({ data: [], error: null }),
    ]);
    for (let i = 0; i < results.length - 1; i += 1) {
      if (results[i].error) throw results[i].error;
    }
    const [
      documents,
      bank,
      templates,
      applications,
      purchases,
      plans,
      subscriptions,
      exports,
      orderDrafts,
      impactRecords,
      impactMetrics,
      clientIntakesRes,
    ] = results;
    const clientIntakes: StoredCvIntake[] =
      owner && want("documents") && !clientIntakesRes.error
        ? (
            (clientIntakesRes.data ?? []) as {
              tracking_code: string;
              source: "web" | "google_form" | "admin";
              stage: TrackingStage;
              estimated_done_at: string;
              note_id: string;
              payload: CvIntakeData | null;
              wa_summary: string;
              sheet_synced: boolean;
              created_at: string;
              updated_at: string;
            }[]
          )
            .filter((row) => Boolean(row.payload && row.payload.fullName))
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
              waSummary: row.wa_summary || "",
            }))
        : [];
    return NextResponse.json(
      {
        email: user.email,
        owner,
        ...(want("documents") ? { documents: documents.data } : {}),
        ...(want("profile") ? { profile: bank.data?.content ?? blankProfile } : {}),
        ...(want("templates")
          ? {
              templates: owner
                ? templates.data
                : templates.data?.filter(
                    (item) =>
                      item.published &&
                      !templates.data?.some(
                        (other) =>
                          other.slug === item.slug &&
                          other.version > item.version,
                      ),
                  ),
            }
          : {}),
        ...(want("applications") ? { applications: applications.data } : {}),
        ...(want("orders")
          ? {
              orders: purchases.data,
              ordersTotal: purchases.count ?? purchases.data?.length ?? 0,
            }
          : {}),
        ...(want("orderDrafts") ? { orderDrafts: orderDrafts.data ?? [] } : {}),
        ...(want("plans") ? { plans: plans.data } : {}),
        ...(want("subscriptions") ? { subscriptions: subscriptions.data } : {}),
        ...(want("exports")
          ? {
              exports: exports.data,
              exportsTotal: exports.count ?? exports.data?.length ?? 0,
            }
          : {}),
        ...(owner && want("documents") ? { clientIntakes } : {}),
        fonts: getSystemFontAvailability(),
        ...(owner && want("impact")
          ? {
              impactRecords: impactRecords.data ?? [],
              impactMetrics: impactMetrics.data ?? {
                extra_helped_clients: 0,
                extra_documents: 0,
                interview_rate_note: "",
              },
            }
          : {}),
        ...settings(),
        manualInstructions:
          (await getGoogleIntegrationConfig()).manualPaymentInstructions ||
          settings().manualInstructions,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return answer(error);
  }
}

export async function POST(request: Request) {
  const startedAt = Date.now();
  const requestId = getRequestId(request);
  let releaseOrderSlot: (() => void) | null = null;
  try {
    checkOrigin(request);
    const cmd = input.parse(await request.json());
    const { db, user, owner } = await session();
    if (cmd.op === "ai" || cmd.op === "export") {
      const flags = await getFeatureFlags();
      const targetKey =
        cmd.op === "ai" ? "ai_polish_enabled" : "pdf_export_enabled";
      if (!isFeatureFlagActive(flags, targetKey, user.id)) {
        throw new Problem(503, "FEATURE_DISABLED");
      }
    }
    if (cmd.op === "order") {
      const userLimit = await checkRateLimitAsync(
        `workspace:order:${user.id}`,
        10,
        5 * 60_000,
      );
      if (!userLimit.allowed) {
        return NextResponse.json(
          { error: "RATE_LIMITED" },
          {
            status: 429,
            headers: {
              "Retry-After": String(userLimit.retryAfterSec),
              "x-request-id": requestId,
            },
          },
        );
      }
      releaseOrderSlot = liveOrderLoadShedder.acquire();
    } else if (cmd.op === "ai") {
      const aiLimit = await checkRateLimitAsync(
        `workspace:ai:${user.id}`,
        30,
        60_000,
      );
      if (!aiLimit.allowed) {
        return NextResponse.json(
          { error: "RATE_LIMITED" },
          {
            status: 429,
            headers: {
              "Retry-After": String(aiLimit.retryAfterSec),
              "x-request-id": requestId,
            },
          },
        );
      }
    }
    const isAdmin = [
      "order-open",
      "order-confirm",
      "order-start",
      "order-deliver",
      "template",
      "plan",
      "impact-metrics",
      "impact-create",
      "impact-update",
      "impact-delete",
    ].includes(cmd.op);
    if (isAdmin && !owner) throw new Problem(403, "OWNER_REQUIRED");
    const service = () => serviceClient();
    switch (cmd.op) {
      case "profile": {
        const result = await db
          .from("profile_entries")
          .upsert({ user_id: user.id, content: cmd.data });
        if (result.error) throw result.error;
        break;
      }
      case "save": {
        if (cmd.id && cmd.revision === undefined)
          throw new Problem(400, "INVALID_INPUT");
        const update = cmd.id
          ? db
              .from("documents")
              .update({
                data: cmd.data,
                revision: cmd.revision! + 1,
                updated_at: new Date().toISOString(),
              })
              .eq("id", cmd.id)
              .eq("user_id", user.id)
              .eq("revision", cmd.revision!)
          : db.from("documents").insert({ data: cmd.data });
        const saved = await update
          .select("id,data,revision,updated_at")
          .maybeSingle();
        if (saved.error) throw saved.error;
        if (!saved.data) throw new Problem(409, "DRAFT_CONFLICT");
        return NextResponse.json(saved.data);
      }
      case "rename": {
        const existing = requireData(
          await db
            .from("documents")
            .select("data")
            .eq("id", cmd.id)
            .eq("user_id", user.id)
            .eq("revision", cmd.revision)
            .maybeSingle<{ data: DocumentData }>(),
        );
        const updated = await db
          .from("documents")
          .update({
            data: { ...existing.data, title: cmd.title },
            revision: cmd.revision + 1,
            updated_at: new Date().toISOString(),
          })
          .eq("id", cmd.id)
          .eq("user_id", user.id)
          .eq("revision", cmd.revision)
          .select("id,data,revision,updated_at")
          .maybeSingle();
        if (updated.error) throw updated.error;
        if (!updated.data) throw new Problem(409, "DRAFT_CONFLICT");
        return NextResponse.json(updated.data);
      }
      case "delete": {
        const result = await db
          .from("documents")
          .delete()
          .eq("id", cmd.id)
          .eq("user_id", user.id);
        if (result.error) throw result.error;
        break;
      }
      case "export": {
        const exported = await exportDraft(user.id, owner, cmd.requestId, () =>
          resolveDocument(db, owner, cmd.id, user.id),
        );
        return NextResponse.json(exported);
      }
      case "application": {
        for (const [kind, docId] of [
          ["cv", cmd.data.cv],
          ["letter", cmd.data.letter],
        ] as const) {
          if (!docId) continue;
          const doc = requireData(
            await db
              .from("documents")
              .select("data")
              .eq("id", docId)
              .eq("user_id", user.id)
              .maybeSingle<{ data: DocumentData }>(),
          );
          if (doc.data.kind !== kind) throw new Problem(400, "INVALID_INPUT");
        }
        const result = cmd.id
          ? await db
              .from("applications")
              .update({ data: cmd.data })
              .eq("id", cmd.id)
              .eq("user_id", user.id)
          : await db.from("applications").insert({ data: cmd.data });
        if (result.error) throw result.error;
        break;
      }
      case "remove-application": {
        const result = await db
          .from("applications")
          .delete()
          .eq("id", cmd.id)
          .eq("user_id", user.id);
        if (result.error) throw result.error;
        break;
      }
      case "ai": {
        if (!settings().ai) throw new Problem(503, "AI_SETUP");
        const configuredLimit = process.env.AI_FREE_DAILY_LIMIT;
        const amount =
          configuredLimit && /^\d{1,3}$/.test(configuredLimit)
            ? Number(configuredLimit)
            : 5;
        const quota = await service().rpc("reserve_ai", {
          p_user: user.id,
          p_free: owner ? 1000 : amount,
        });
        if (quota.error?.message.includes("AI_LIMIT"))
          throw new Problem(429, "AI_LIMIT");
        const reservation = requireData(quota);
        try {
          return NextResponse.json({ text: await suggest(cmd.data) });
        } catch (error) {
          await service()
            .from("ai_usage")
            .delete()
            .eq("id", reservation)
            .eq("user_id", user.id);
          throw error;
        }
      }
      case "order-draft-save": {
        if (owner) throw new Problem(403, "CUSTOMER_REQUIRED");
        const nowIso = new Date().toISOString();
        const query = cmd.id
          ? db
              .from("order_drafts")
              .update({
                product: cmd.product,
                language: cmd.language,
                data: cmd.data,
                updated_at: nowIso,
              })
              .eq("id", cmd.id)
              .eq("user_id", user.id)
          : db.from("order_drafts").insert({
              product: cmd.product,
              language: cmd.language,
              data: cmd.data,
              updated_at: nowIso,
            });
        const saved = await query
          .select("id,product,language,data,updated_at")
          .maybeSingle<OrderDraft>();
        if (saved.error) throw saved.error;
        if (!saved.data) {
          const inserted = await db
            .from("order_drafts")
            .insert({
              product: cmd.product,
              language: cmd.language,
              data: cmd.data,
              updated_at: nowIso,
            })
            .select("id,product,language,data,updated_at")
            .single<OrderDraft>();
          if (inserted.error) throw inserted.error;
          return NextResponse.json(inserted.data);
        }
        return NextResponse.json(saved.data);
      }
      case "order-draft-delete": {
        if (owner) throw new Problem(403, "CUSTOMER_REQUIRED");
        const deleted = await db
          .from("order_drafts")
          .delete()
          .eq("id", cmd.id)
          .eq("user_id", user.id);
        if (deleted.error) throw deleted.error;
        break;
      }
      case "order": {
        if (owner) throw new Problem(403, "CUSTOMER_REQUIRED");
        const cfg = settings();
        const server = service();

        // Idempotency: prevent duplicate orders on double-click, reload, or retry
        if (cmd.requestId) {
          const existing = await server
            .from("orders")
            .select("id,amount,payment,paid_at,checkout_url,checkout_expires_at")
            .eq("user_id", user.id)
            .eq("request_id", cmd.requestId)
            .maybeSingle<
              Pick<
                Order,
                | "id"
                | "amount"
                | "payment"
                | "paid_at"
                | "checkout_url"
                | "checkout_expires_at"
              >
            >();
          if (existing.error) throw existing.error;
          if (existing.data) {
            const row = existing.data;
            if (cmd.draftId) {
              await db
                .from("order_drafts")
                .delete()
                .eq("id", cmd.draftId)
                .eq("user_id", user.id);
            }
            if (row.paid_at || row.payment === "manual") {
              return NextResponse.json({ ok: true, orderId: row.id });
            }
            const expired =
              Boolean(row.checkout_expires_at) &&
              row.checkout_expires_at! <= new Date().toISOString();
            if (expired) {
              return NextResponse.json(
                { error: "PAYMENT_EXPIRED", orderId: row.id },
                { status: 409 },
              );
            }
            if (row.checkout_url) {
              return NextResponse.json({
                url: row.checkout_url,
                orderId: row.id,
              });
            }
            try {
              const url = await checkout({ id: row.id, amount: row.amount });
              const expiresAt = new Date(
                Date.now() + 24 * 60 * 60 * 1000,
              ).toISOString();
              await server
                .from("orders")
                .update({ checkout_url: url, checkout_expires_at: expiresAt })
                .eq("id", row.id);
              return NextResponse.json({ url, orderId: row.id });
            } catch (error) {
              if (error instanceof Problem) {
                return NextResponse.json(
                  { error: error.code, orderId: row.id },
                  { status: error.status },
                );
              }
              throw error;
            }
          }
        }

        let entitlement: Pick<Plan, "exports" | "ai"> | null = null;
        let amount: number | null =
          cmd.product === "cv"
            ? cfg.servicePrices.cv
            : cmd.product === "bundle"
              ? cfg.servicePrices.bundle
              : null;
        if (cmd.product === "weekly" || cmd.product === "monthly") {
          const row = requireData(
            await db
              .from("plans")
              .select("price,exports,ai")
              .eq("code", cmd.product)
              .maybeSingle<Pick<Plan, "price" | "exports" | "ai">>(),
          );
          amount = row.price;
          entitlement = { exports: row.exports, ai: row.ai };
        } else if (!cmd.brief) throw new Problem(400, "INVALID_INPUT");
        if (!amount) throw new Problem(409, "PLAN_SETUP");
        let appliedVoucherCode: string | null = null;
        let discountAmount = 0;
        let nextVoucherUsedCount: number | null = null;
        let voucherClaimedAtomically = false;
        if (cmd.voucherCode && cmd.voucherCode.trim()) {
          const normalizedCode = cmd.voucherCode.trim().toUpperCase();
          const { data: voucherRow } = await server
            .from("promo_vouchers")
            .select(
              "code,discount_type,discount_value,min_amount,max_uses,used_count,applies_to,active,expires_at,note_id,note_en",
            )
            .eq("code", normalizedCode)
            .maybeSingle<PromoVoucher>();
          const scope =
            cmd.product === "weekly" || cmd.product === "monthly"
              ? "plans"
              : "services";
          const check = evaluateVoucher({
            code: normalizedCode,
            amount,
            scope,
            vouchers: voucherRow ? [voucherRow] : [],
          });
          if (!check.valid) throw new Problem(400, "INVALID_VOUCHER");
          appliedVoucherCode = check.voucher.code;
          discountAmount = check.discountAmount;
          amount = check.finalAmount;
          nextVoucherUsedCount = check.voucher.used_count + 1;
        }
        if (cmd.payment === "gateway" && !cfg.gateway)
          throw new Problem(503, "GATEWAY_SETUP");
        const effectiveManualInstructions =
          (await getGoogleIntegrationConfig()).manualPaymentInstructions ||
          cfg.manualInstructions;
        if (
          cmd.payment === "manual" &&
          (!effectiveManualInstructions || !cmd.reference)
        )
          throw new Problem(400, "MANUAL_SETUP");

        // Atomic Compare-And-Swap voucher claim before inserting order (eliminates TOCTOU race condition)
        if (appliedVoucherCode) {
          const claim = await claimVoucherAtomically(appliedVoucherCode);
          if (!claim.claimed) {
            throw new Problem(409, "VOUCHER_EXHAUSTED");
          }
          voucherClaimedAtomically = !claim.usedFallback;
        }

        let row: Order;
        try {
          row = requireData(
            await server
              .from("orders")
              .insert({
                user_id: user.id,
                product: cmd.product,
                language: cmd.language,
                brief: cmd.brief,
                amount,
                voucher_code: appliedVoucherCode,
                discount_amount: discountAmount,
                payment: cmd.payment,
                payment_reference: cmd.payment === "manual" ? cmd.reference : "",
                entitlement,
                request_id: cmd.requestId ?? null,
              })
              .select(
                "id,product,payment,status,paid_at,amount,brief,language,payment_reference,delivery,checkout_url,checkout_expires_at,created_at",
              )
              .single<Order>(),
          );
        } catch (insertErr) {
          if (voucherClaimedAtomically && appliedVoucherCode) {
            await releaseVoucherAtomically(appliedVoucherCode);
          }
          throw insertErr;
        }
        if (appliedVoucherCode && !voucherClaimedAtomically && nextVoucherUsedCount !== null) {
          await server
            .from("promo_vouchers")
            .update({
              used_count: nextVoucherUsedCount,
              updated_at: new Date().toISOString(),
            })
            .eq("code", appliedVoucherCode);
        }
        if (appliedVoucherCode) {
          invalidatePublicCmsCache();
        }
        if (cmd.draftId) {
          await db
            .from("order_drafts")
            .delete()
            .eq("id", cmd.draftId)
            .eq("user_id", user.id);
        }
        if (cmd.payment === "gateway") {
          try {
            const url = await checkout(row);
            const expiresAt = new Date(
              Date.now() + 24 * 60 * 60 * 1000,
            ).toISOString();
            const saved = await server
              .from("orders")
              .update({ checkout_url: url, checkout_expires_at: expiresAt })
              .eq("id", row.id);
            if (saved.error) throw saved.error;
            return NextResponse.json({ url, orderId: row.id, order: row });
          } catch (error) {
            if (error instanceof Problem) {
              return NextResponse.json(
                { error: error.code, orderId: row.id },
                { status: error.status },
              );
            }
            throw error;
          }
        }
        return NextResponse.json({ ok: true, orderId: row.id, order: row });
      }
      case "payment-refresh": {
        requireData(
          await db
            .from("orders")
            .select("id")
            .eq("id", cmd.id)
            .eq("user_id", user.id)
            .eq("payment", "gateway")
            .maybeSingle(),
        );
        await reconcilePayment(cmd.id);
        break;
      }
      case "order-open": {
        const server = service();
        const order = requireData(
          await server
            .from("orders")
            .select("*")
            .eq("id", cmd.id)
            .maybeSingle(),
        );
        const audit = await server
          .from("audit_events")
          .insert({
            actor_id: user.id,
            order_id: cmd.id,
            action: "brief_opened",
          });
        if (audit.error) throw audit.error;
        return NextResponse.json(order);
      }
      case "order-confirm": {
        const result = await service().rpc("confirm_payment", {
          p_order: cmd.id,
          p_payment: "manual",
          p_actor: user.id,
        });
        if (result.error) throw result.error;
        break;
      }
      case "order-start": {
        requireData(
          await service()
            .from("orders")
            .update({ status: "working" })
            .eq("id", cmd.id)
            .eq("status", "received")
            .not("paid_at", "is", null)
            .select("id")
            .maybeSingle(),
        );
        break;
      }
      case "order-deliver": {
        const server = service();
        const order = requireData(
          await server
            .from("orders")
            .select("*")
            .eq("id", cmd.id)
            .eq("status", "working")
            .not("paid_at", "is", null)
            .maybeSingle<Order & { user_id: string }>(),
        );
        const selected = await Promise.all(
          cmd.drafts.map((draft) => resolveDocument(db, owner, draft, user.id)),
        );
        const kinds = selected
          .map((item) => item.kind)
          .sort()
          .join(",");
        if (
          kinds !== (order.product === "bundle" ? "cv,letter" : "cv") ||
          selected.some((item) => item.language !== order.language)
        )
          throw new Problem(400, "DELIVERY_MISMATCH");
        const bucket = server.storage.from("documents");
        const paths: string[] = [];
        try {
          for (const entry of selected) {
            const path = `${order.user_id}/orders/${cmd.id}/${crypto.randomUUID()}-${entry.kind}.pdf`;
            const result = await bucket.upload(path, await generatePdf(entry), {
              contentType: "application/pdf",
            });
            if (result.error) throw result.error;
            paths.push(path);
          }
        } catch (error) {
          if (paths.length) await bucket.remove(paths);
          throw error;
        }
        const saved = await server
          .from("orders")
          .update({ delivery: paths, status: "done" })
          .eq("id", cmd.id)
          .eq("status", "working")
          .select("id")
          .maybeSingle();
        if (saved.error) throw saved.error;
        if (!saved.data) {
          await bucket.remove(paths);
          throw new Problem(409, "ORDER_CHANGED");
        }
        break;
      }
      case "plan": {
        const result = await service().from("plans").upsert(cmd.data);
        if (result.error) throw result.error;
        invalidatePublicCmsCache();
        break;
      }
      case "template": {
        const server = service();
        const latest = requireData(
          await server
            .from("templates")
            .select("version")
            .eq("slug", cmd.data.slug)
            .order("version", { ascending: false })
            .limit(1)
            .maybeSingle<{ version: number }>(),
        );
        if (latest.version !== cmd.data.version)
          throw new Problem(409, "DRAFT_CONFLICT");
        const result = await server
          .from("templates")
          .insert({ ...cmd.data, version: cmd.data.version + 1 });
        if (result.error) throw result.error;
        break;
      }
      case "impact-metrics": {
        const result = await service()
          .from("impact_metrics")
          .upsert({
            id: 1,
            ...cmd.data,
            updated_at: new Date().toISOString(),
          });
        if (result.error) throw result.error;
        invalidatePublicCmsCache();
        break;
      }
      case "impact-create": {
        const created = await service()
          .from("impact_records")
          .insert(cmd.data)
          .select("*")
          .single<ImpactRecord>();
        if (created.error) throw created.error;
        invalidatePublicCmsCache();
        return NextResponse.json(created.data);
      }
      case "impact-update": {
        const updated = await service()
          .from("impact_records")
          .update(cmd.data)
          .eq("id", cmd.id)
          .select("*")
          .maybeSingle<ImpactRecord>();
        if (updated.error) throw updated.error;
        if (!updated.data) throw new Problem(404, "NOT_FOUND");
        invalidatePublicCmsCache();
        return NextResponse.json(updated.data);
      }
      case "impact-delete": {
        const deleted = await service()
          .from("impact_records")
          .delete()
          .eq("id", cmd.id);
        if (deleted.error) throw deleted.error;
        invalidatePublicCmsCache();
        break;
      }
    }
    recordSloSample({
      route: `/api/workspace:${cmd.op}`,
      status: 200,
      latencyMs: Date.now() - startedAt,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return answer(error, requestId);
  } finally {
    releaseOrderSlot?.();
  }
}

export async function PATCH(request: Request) {
  try {
    checkOrigin(request);
    const { db, user } = await session();
    const { id: orderId } = id.parse(await request.json());
    const order = requireData(
      await db
        .from("orders")
        .select("id,amount,checkout_url,checkout_expires_at,paid_at")
        .eq("id", orderId)
        .eq("user_id", user.id)
        .eq("payment", "gateway")
        .maybeSingle<
          Pick<
            Order,
            "id" | "amount" | "paid_at" | "checkout_url" | "checkout_expires_at"
          >
        >(),
    );
    if (order.paid_at) return NextResponse.json({ ok: true });
    if (
      order.checkout_expires_at &&
      order.checkout_expires_at <= new Date().toISOString()
    ) {
      return NextResponse.json(
        { error: "PAYMENT_EXPIRED", orderId: order.id },
        { status: 409 },
      );
    }
    const url = order.checkout_url ?? (await checkout(order));
    if (!order.checkout_url) {
      const expiresAt = new Date(
        Date.now() + 24 * 60 * 60 * 1000,
      ).toISOString();
      const saved = await serviceClient()
        .from("orders")
        .update({ checkout_url: url, checkout_expires_at: expiresAt })
        .eq("id", order.id);
      if (saved.error) throw saved.error;
    }
    return NextResponse.json({ url, orderId: order.id });
  } catch (error) {
    return answer(error);
  }
}
