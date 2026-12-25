import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import {
  hasAdminPermission,
  type AdminPermission,
} from "./admin-auth";
import {
  refreshLegacyOrderCopy,
  DEFAULT_PUBLIC_CMS,
  type AdminRole,
  type CmsCompany,
  type CmsFaq,
  type CmsPromoPopup,
  type CmsService,
  type CmsSiteSettings,
  type CmsTestimonial,
  type PublicCmsData,
} from "./cms";
import {
  DEFAULT_FEATURE_FLAGS,
  type FeatureFlag,
} from "./feature-flags";
import {
  computePublicImpactSummary,
  EMPTY_PUBLIC_IMPACT,
  type ImpactMetrics,
  type ImpactRecord,
  type PublicImpactSummary,
} from "./impact";
import { DEFAULT_EDITOR_PLANS, type Plan } from "./model";
import { logStructured, notifyOpsAlert } from "./observability";
import { OrderBusyError } from "./order-fsm";
import { PdfBusyError } from "./pdf";
import { recordSloSample } from "./slo";
import {
  normalizeWhatsAppNumber,
  type ServiceCatalogConfig,
} from "./service-config";
import { legacySiteUrls, siteUrl } from "./site";
import { DEFAULT_PROMO_VOUCHERS, type PromoVoucher } from "./vouchers";

export class Problem extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

export function answer(error: unknown, requestId?: string) {
  const baseHeaders: Record<string, string> = requestId
    ? { "x-request-id": requestId }
    : {};
  if (error instanceof PdfBusyError || error instanceof OrderBusyError)
    return NextResponse.json(
      { error: error.code },
      {
        status: error.status,
        headers: {
          ...baseHeaders,
          "Retry-After": String(error.retryAfterSec),
        },
      },
    );
  if (error instanceof Problem)
    return NextResponse.json(
      { error: error.code },
      { status: error.status, headers: baseHeaders },
    );
  if (error instanceof ZodError || error instanceof SyntaxError)
    return NextResponse.json(
      { error: "INVALID_INPUT" },
      { status: 400, headers: baseHeaders },
    );
  const errName = error instanceof Error ? error.name : "DatabaseError";
  recordSloSample({ route: "api-unhandled", status: 500, latencyMs: 0 });
  logStructured("error", "unhandled_api_error", {
    requestId,
    errorName: errName,
  });
  void notifyOpsAlert("api_500_server_error", {
    requestId: requestId || "none",
    errorName: errName,
  });
  return NextResponse.json(
    { error: "SERVER_ERROR", ...(requestId ? { requestId } : {}) },
    { status: 500, headers: baseHeaders },
  );
}

function isLoopbackHost(hostname: string): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}

export function resolvedAppOrigin(requestUrl?: string): string {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const isVercel = process.env.VERCEL === "1";
  if (configuredUrl) {
    try {
      const parsed = new URL(configuredUrl);
      if (!(isVercel && isLoopbackHost(parsed.hostname))) {
        return parsed.origin;
      }
    } catch {
      // Fall through to safe default
    }
  }
  if (isVercel) {
    return new URL(siteUrl).origin;
  }
  if (requestUrl) {
    try {
      return new URL(requestUrl).origin;
    } catch {
      // Fall through
    }
  }
  return new URL(siteUrl).origin;
}

export function checkOrigin(request: Request) {
  const expected = resolvedAppOrigin(request.url);
  const origin = request.headers.get("origin");
  const allowedOrigins = new Set<string>([
    expected,
    new URL(siteUrl).origin,
    ...legacySiteUrls.map((url) => new URL(url).origin),
  ]);
  if (origin && allowedOrigins.has(origin)) return;
  if (process.env.VERCEL === "1" && process.env.VERCEL_URL) {
    const vercelOrigin = `https://${process.env.VERCEL_URL}`;
    if (origin === vercelOrigin) return;
  }
  throw new Problem(403, "ORIGIN");
}

export function loopback() {
  if (process.env.VERCEL === "1") return false;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  return appUrl
    ? isLoopbackHost(new URL(appUrl).hostname)
    : process.env.NODE_ENV !== "production";
}
function parseConfiguredPrice(
  raw: string | undefined,
  fallback: number,
): number | null {
  if (raw === undefined) return fallback;
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "0" || trimmed.toLowerCase() === "unset") {
    return null;
  }
  if (/^\d{4,8}$/.test(trimmed)) return Number(trimmed);
  return null;
}

export function settings() {
  return {
    freeLimit: Number(
      process.env.FREE_EXPORT_LIMIT &&
        /^\d{1,3}$/.test(process.env.FREE_EXPORT_LIMIT)
        ? process.env.FREE_EXPORT_LIMIT
        : 2,
    ),
    freeSeparate: process.env.FREE_EXPORT_SCOPE === "per-kind",
    manualInstructions: process.env.MANUAL_PAYMENT_INSTRUCTIONS || "",
    gateway: Boolean(process.env.MIDTRANS_SERVER_KEY),
    servicePrices: {
      cv: parseConfiguredPrice(process.env.SERVICE_CV_PRICE, 10000),
      bundle: parseConfiguredPrice(process.env.SERVICE_BUNDLE_PRICE, 15000),
    },
    serviceEstimate: (process.env.SERVICE_ESTIMATE || "").trim().slice(0, 120),
    whatsappNumber: normalizeWhatsAppNumber(
      process.env.SERVICE_WHATSAPP_NUMBER,
    ),
    ai: Boolean(
      process.env.AI_GATEWAY_API_KEY?.trim() ||
        (process.env.AI_PROVIDER === "openai"
          ? process.env.OPENAI_API_KEY && process.env.OPENAI_MODEL
          : process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL),
    ),
  };
}
export function publicServiceConfig(): ServiceCatalogConfig {
  const cfg = settings();
  return {
    whatsappNumber: cfg.whatsappNumber,
    prices: cfg.servicePrices,
    estimate: cfg.serviceEstimate,
  };
}
export function supabaseAnonKey() {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ""
  );
}

export function configured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && supabaseAnonKey());
}

export const IMPACT_CACHE_TAG = "impact-public";

async function loadPublicImpactUncached(): Promise<PublicImpactSummary> {
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return EMPTY_PUBLIC_IMPACT;
  }
  try {
    const server = readReplicaClient();
    const [ordersRes, exportsRes, recordsRes, metricsRes] = await Promise.all([
      server
        .from("orders")
        .select("product")
        .eq("status", "done")
        .in("product", ["cv", "bundle"]),
      server.from("exports").select("id", { count: "exact", head: true }),
      server
        .from("impact_records")
        .select("id,role_title,service_type,docs_count,outcome,helped_at,published")
        .eq("published", true)
        .order("helped_at", { ascending: false })
        .order("created_at", { ascending: false }),
      server
        .from("impact_metrics")
        .select("extra_helped_clients,extra_documents,interview_rate_note")
        .eq("id", 1)
        .maybeSingle<ImpactMetrics>(),
    ]);
    if (ordersRes.error || exportsRes.error || recordsRes.error) {
      return EMPTY_PUBLIC_IMPACT;
    }
    return computePublicImpactSummary({
      completedOrders: (ordersRes.data ?? []) as { product: string }[],
      exportsCount: exportsRes.count ?? 0,
      publishedRecords: (recordsRes.data ?? []) as ImpactRecord[],
      metrics: metricsRes.error ? null : metricsRes.data,
    });
  } catch {
    return EMPTY_PUBLIC_IMPACT;
  }
}

const getCachedPublicImpact = unstable_cache(
  loadPublicImpactUncached,
  ["arahin-public-impact-v1"],
  { revalidate: 60, tags: [IMPACT_CACHE_TAG] },
);

export async function getPublicImpactSummary(): Promise<PublicImpactSummary> {
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return EMPTY_PUBLIC_IMPACT;
  }
  return getCachedPublicImpact();
}

export async function sessionClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = supabaseAnonKey();
  if (!url || !key) throw new Problem(503, "SETUP");
  const jar = await cookies();
  const isSecure = !loopback();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (items) => {
        for (const { name, value, options } of items)
          jar.set(name, value, {
            ...options,
            httpOnly: true,
            sameSite: "lax",
            secure: isSecure,
          });
      },
    },
  });
}

function makeServiceClient(url: string, key: string) {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

let cachedServiceClient: ReturnType<typeof makeServiceClient> | null = null;
let cachedServiceKey = "";
let cachedReplicaClient: ReturnType<typeof makeServiceClient> | null = null;
let cachedReplicaKey = "";

export function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Problem(503, "SETUP");
  const sig = `${url}|${key}`;
  if (cachedServiceClient && cachedServiceKey === sig) {
    return cachedServiceClient;
  }
  cachedServiceClient = makeServiceClient(url, key);
  cachedServiceKey = sig;
  return cachedServiceClient;
}

/**
 * Read-replica Supabase client for high-traffic read-only public endpoints
 * (/api/track, /api/cms, /api/impact, /api/vouchers/validate, plans/vouchers).
 * Uses `SUPABASE_READ_REPLICA_URL` when configured, falling back to `serviceClient()`.
 */
export function readReplicaClient() {
  const replicaUrl = process.env.SUPABASE_READ_REPLICA_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!replicaUrl || !key) return serviceClient();
  const sig = `${replicaUrl}|${key}`;
  if (cachedReplicaClient && cachedReplicaKey === sig) {
    return cachedReplicaClient;
  }
  cachedReplicaClient = makeServiceClient(replicaUrl, key);
  cachedReplicaKey = sig;
  return cachedReplicaClient;
}

export const CMS_CACHE_TAG = "cms-public";

async function loadPublicCmsUncached(): Promise<PublicCmsData> {
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return DEFAULT_PUBLIC_CMS;
  }
  try {
    const server = readReplicaClient();
    const [testRes, faqRes, svcRes, compRes, promoRes, setRes] = await Promise.all([
      server
        .from("cms_testimonials")
        .select("*")
        .eq("published", true)
        .order("sort_order", { ascending: true })
        .order("updated_at", { ascending: false }),
      server
        .from("cms_faqs")
        .select("*")
        .eq("published", true)
        .order("sort_order", { ascending: true })
        .order("updated_at", { ascending: false }),
      server
        .from("cms_services")
        .select("*")
        .eq("published", true)
        .order("sort_order", { ascending: true }),
      server
        .from("cms_companies")
        .select("*")
        .eq("published", true)
        .order("sort_order", { ascending: true }),
      server
        .from("cms_promo_popups")
        .select("*")
        .eq("published", true)
        .order("sort_order", { ascending: true })
        .order("updated_at", { ascending: false }),
      server
        .from("cms_site_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle<CmsSiteSettings>(),
    ]);

    const testimonials =
      !testRes.error && testRes.data && testRes.data.length > 0
        ? (testRes.data as CmsTestimonial[])
        : DEFAULT_PUBLIC_CMS.testimonials;
    const faqs =
      !faqRes.error && faqRes.data && faqRes.data.length > 0
        ? (faqRes.data as CmsFaq[])
        : DEFAULT_PUBLIC_CMS.faqs;
    const services =
      !svcRes.error && svcRes.data && svcRes.data.length > 0
        ? (svcRes.data as CmsService[])
        : DEFAULT_PUBLIC_CMS.services;
    const companies =
      !compRes.error && compRes.data && compRes.data.length > 0
        ? (compRes.data as CmsCompany[])
        : DEFAULT_PUBLIC_CMS.companies;
    const promoPopups =
      !promoRes.error && promoRes.data
        ? (promoRes.data as CmsPromoPopup[])
        : DEFAULT_PUBLIC_CMS.promoPopups;
    const settingsRow =
      !setRes.error && setRes.data
        ? { ...DEFAULT_PUBLIC_CMS.settings, ...setRes.data }
        : DEFAULT_PUBLIC_CMS.settings;

    return refreshLegacyOrderCopy({
      testimonials,
      faqs,
      services,
      companies,
      promoPopups,
      settings: settingsRow,
    });
  } catch {
    return DEFAULT_PUBLIC_CMS;
  }
}

const getCachedPublicCms = unstable_cache(
  loadPublicCmsUncached,
  ["arahin-public-cms-v1"],
  { revalidate: 60, tags: [CMS_CACHE_TAG] },
);

export async function getPublicCmsData(): Promise<PublicCmsData> {
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return DEFAULT_PUBLIC_CMS;
  }
  return getCachedPublicCms();
}

export const PLANS_CACHE_TAG = "plans-public";

async function loadPublicPlansUncached(): Promise<Plan[]> {
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return DEFAULT_EDITOR_PLANS;
  }
  try {
    const { data, error } = await readReplicaClient()
      .from("plans")
      .select("*")
      .order("code", { ascending: false });
    if (error || !data || data.length === 0) return DEFAULT_EDITOR_PLANS;
    const rows = data as Plan[];
    return DEFAULT_EDITOR_PLANS.map((fallback) => {
      const found = rows.find((item) => item.code === fallback.code);
      if (!found) return fallback;
      return {
        ...fallback,
        ...found,
        price: found.price ?? fallback.price,
        compare_at_price:
          found.compare_at_price !== undefined
            ? found.compare_at_price
            : fallback.compare_at_price,
        badge_id: found.badge_id || fallback.badge_id,
        badge_en: found.badge_en || fallback.badge_en,
      };
    });
  } catch {
    return DEFAULT_EDITOR_PLANS;
  }
}

const getCachedPublicPlans = unstable_cache(
  loadPublicPlansUncached,
  ["arahin-public-plans-v1"],
  { revalidate: 60, tags: [PLANS_CACHE_TAG, CMS_CACHE_TAG] },
);

export async function getPublicPlans(): Promise<Plan[]> {
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return DEFAULT_EDITOR_PLANS;
  }
  return getCachedPublicPlans();
}

export const VOUCHERS_CACHE_TAG = "vouchers-public";

async function loadPublicVouchersUncached(): Promise<PromoVoucher[]> {
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return DEFAULT_PROMO_VOUCHERS;
  }
  try {
    const { data, error } = await readReplicaClient()
      .from("promo_vouchers")
      .select(
        "code,discount_type,discount_value,min_amount,max_uses,used_count,applies_to,active,expires_at,note_id,note_en",
      )
      .eq("active", true)
      .order("code")
      .returns<PromoVoucher[]>();
    if (error || !data) return DEFAULT_PROMO_VOUCHERS;
    return data;
  } catch {
    return DEFAULT_PROMO_VOUCHERS;
  }
}

const getCachedPublicVouchers = unstable_cache(
  loadPublicVouchersUncached,
  ["arahin-public-vouchers-v1"],
  { revalidate: 60, tags: [VOUCHERS_CACHE_TAG, CMS_CACHE_TAG] },
);

export async function getPublicVouchers(): Promise<PromoVoucher[]> {
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return DEFAULT_PROMO_VOUCHERS;
  }
  return getCachedPublicVouchers();
}

function purgeCloudflareEdgeCache() {
  const zoneId = process.env.CLOUDFLARE_ZONE_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  const appOrigin = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (!zoneId || !apiToken || !appOrigin || !/^https:\/\//i.test(appOrigin)) {
    return;
  }
  const files = [
    `${appOrigin}/`,
    `${appOrigin}/pricing`,
    `${appOrigin}/services`,
    `${appOrigin}/templates`,
    `${appOrigin}/api/cms`,
    `${appOrigin}/api/impact`,
  ];
  void fetch(`https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zoneId)}/purge_cache`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ files }),
    signal: AbortSignal.timeout(4000),
  }).catch(() => {
    // Non-blocking best-effort edge cache purge
  });
}

export const GOOGLE_INTEGRATION_CACHE_TAG = "google-integration-private";
export const FEATURE_FLAGS_CACHE_TAG = "feature-flags-runtime";

async function loadFeatureFlagsUncached(): Promise<FeatureFlag[]> {
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return [...DEFAULT_FEATURE_FLAGS];
  }
  try {
    const { data, error } = await readReplicaClient()
      .from("feature_flags")
      .select("key,label_id,label_en,description_id,enabled,rollout_percent,updated_at")
      .order("key")
      .returns<FeatureFlag[]>();
    if (error || !data || data.length === 0) {
      return [...DEFAULT_FEATURE_FLAGS];
    }
    // Merge with defaults so newly added code flags are always visible
    const byKey = new Map(data.map((f) => [f.key, f]));
    return [
      ...DEFAULT_FEATURE_FLAGS.map((def) => byKey.get(def.key) ?? def),
      ...data.filter((f) => !DEFAULT_FEATURE_FLAGS.some((d) => d.key === f.key)),
    ];
  } catch {
    return [...DEFAULT_FEATURE_FLAGS];
  }
}

const getCachedFeatureFlags = unstable_cache(
  loadFeatureFlagsUncached,
  ["arahin-feature-flags-v1"],
  { revalidate: 30, tags: [FEATURE_FLAGS_CACHE_TAG] },
);

export async function getFeatureFlags(): Promise<FeatureFlag[]> {
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return [...DEFAULT_FEATURE_FLAGS];
  }
  try {
    return await getCachedFeatureFlags();
  } catch {
    return loadFeatureFlagsUncached();
  }
}

export type GoogleIntegrationConfig = {
  accountEmail: string;
  spreadsheetUrl: string;
  formPublicUrl: string;
  formEditUrl: string;
  appsScriptUrl: string;
  webhookUrl: string;
  webhookSecret: string;
  manualPaymentInstructions: string;
};

function envGoogleIntegrationDefaults(): GoogleIntegrationConfig {
  return {
    accountEmail:
      process.env.ADMIN_GOOGLE_ACCOUNT?.trim() || "arahkaryavisual@gmail.com",
    spreadsheetUrl: process.env.ADMIN_GOOGLE_SHEET_URL?.trim() || "",
    formPublicUrl: process.env.NEXT_PUBLIC_GOOGLE_FORM_URL?.trim() || "",
    formEditUrl: process.env.ADMIN_GOOGLE_FORM_EDIT_URL?.trim() || "",
    appsScriptUrl: process.env.ADMIN_APPS_SCRIPT_URL?.trim() || "",
    webhookUrl: process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim() || "",
    webhookSecret: process.env.GOOGLE_SHEETS_WEBHOOK_SECRET?.trim() || "",
    manualPaymentInstructions:
      process.env.MANUAL_PAYMENT_INSTRUCTIONS?.trim() || "",
  };
}

async function loadGoogleIntegrationConfigUncached(): Promise<GoogleIntegrationConfig> {
  const fallback = envGoogleIntegrationDefaults();
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return fallback;
  }
  try {
    const { data, error } = await readReplicaClient()
      .from("admin_integration_settings")
      .select(
        "google_account_email,google_sheet_url,google_form_public_url,google_form_edit_url,google_apps_script_url,google_webhook_url,google_webhook_secret,manual_payment_instructions",
      )
      .eq("id", 1)
      .maybeSingle<{
        google_account_email: string;
        google_sheet_url: string;
        google_form_public_url: string;
        google_form_edit_url: string;
        google_apps_script_url: string;
        google_webhook_url: string;
        google_webhook_secret: string;
        manual_payment_instructions?: string;
      }>();
    if (error || !data) return fallback;
    return {
      accountEmail: data.google_account_email?.trim() || fallback.accountEmail,
      spreadsheetUrl: data.google_sheet_url?.trim() || fallback.spreadsheetUrl,
      formPublicUrl:
        data.google_form_public_url?.trim() || fallback.formPublicUrl,
      formEditUrl: data.google_form_edit_url?.trim() || fallback.formEditUrl,
      appsScriptUrl:
        data.google_apps_script_url?.trim() || fallback.appsScriptUrl,
      webhookUrl: data.google_webhook_url?.trim() || fallback.webhookUrl,
      webhookSecret:
        data.google_webhook_secret?.trim() || fallback.webhookSecret,
      manualPaymentInstructions:
        data.manual_payment_instructions?.trim() ||
        fallback.manualPaymentInstructions,
    };
  } catch {
    return fallback;
  }
}

const getCachedGoogleIntegrationConfig = unstable_cache(
  loadGoogleIntegrationConfigUncached,
  ["arahin-google-integration-v1"],
  { revalidate: 60, tags: [GOOGLE_INTEGRATION_CACHE_TAG] },
);

export async function getGoogleIntegrationConfig(): Promise<GoogleIntegrationConfig> {
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return envGoogleIntegrationDefaults();
  }
  try {
    return await getCachedGoogleIntegrationConfig();
  } catch {
    return loadGoogleIntegrationConfigUncached();
  }
}

export function invalidatePublicCmsCache() {
  try {
    revalidateTag(CMS_CACHE_TAG, { expire: 0 });
    revalidateTag(PLANS_CACHE_TAG, { expire: 0 });
    revalidateTag(VOUCHERS_CACHE_TAG, { expire: 0 });
    revalidateTag(IMPACT_CACHE_TAG, { expire: 0 });
    revalidateTag(GOOGLE_INTEGRATION_CACHE_TAG, { expire: 0 });
    revalidateTag(FEATURE_FLAGS_CACHE_TAG, { expire: 0 });
    revalidatePath("/");
    revalidatePath("/pricing");
    revalidatePath("/billing");
    revalidatePath("/services");
    revalidatePath("/templates");
    revalidatePath("/order-form");
    revalidatePath("/admin-ak");
    revalidatePath("/admin-ak/orders");
    purgeCloudflareEdgeCache();
  } catch {
    // Ignore outside Next.js request lifecycle (e.g., unit tests)
  }
}

export async function recordAuditEvent(input: {
  actorId: string | null;
  action: string;
  entityType?: string;
  entityId?: string | null;
  orderId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    await serviceClient().from("audit_events").insert({
      actor_id: input.actorId,
      order_id: input.orderId ?? null,
      action: input.action,
      entity_type: input.entityType ?? null,
      entity_id: input.entityId ?? null,
      metadata: input.metadata ?? {},
    });
  } catch {
    // Do not break user operation if audit logging encounters transient error
  }
}

export async function resolveAdminRole(userId: string, isMetaOwner: boolean): Promise<AdminRole | null> {
  if (isMetaOwner) return "owner";
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  try {
    const { data, error } = await serviceClient()
      .from("admin_roles")
      .select("role")
      .eq("user_id", userId)
      .maybeSingle<{ role: AdminRole }>();
    if (error || !data) return null;
    return data.role;
  } catch {
    return null;
  }
}

export async function requireAdmin(permission?: AdminPermission) {
  const db = await sessionClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) throw new Problem(401, "SIGN_IN");
  const isMetaOwner = user.app_metadata.role === "owner";
  const role = await resolveAdminRole(user.id, isMetaOwner);
  if (!role) throw new Problem(403, "ADMIN_REQUIRED");
  if (role === "owner" && !loopback()) {
    const { data, error } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || data?.currentLevel !== "aal2")
      throw new Problem(403, "MFA_REQUIRED");
  }
  if (permission && !hasAdminPermission(role, permission)) {
    throw new Problem(403, "FORBIDDEN_ROLE");
  }
  return { db, user, role, owner: role === "owner" };
}

export async function session(requireOwner = false) {
  const db = await sessionClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) throw new Problem(401, "SIGN_IN");
  const owner = user.app_metadata.role === "owner";
  if (requireOwner && !owner) throw new Problem(403, "OWNER_REQUIRED");
  if (owner && !loopback()) {
    const { data, error } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || data?.currentLevel !== "aal2")
      throw new Problem(403, "MFA_REQUIRED");
  }
  return { db, user, owner };
}

/**
 * Atomically claims 1 quota slot of a promo voucher using SQL Compare-And-Swap
 * (`claim_promo_voucher` RPC from Migration #11). Eliminates TOCTOU race conditions
 * when multiple buyers redeem the last voucher slot at the exact same millisecond.
 * Falls back safely if Migration #11 has not yet been applied.
 */
export async function claimVoucherAtomically(
  code: string,
): Promise<{ claimed: boolean; usedFallback?: boolean }> {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode || !configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { claimed: true, usedFallback: true };
  }
  const { data, error } = await serviceClient().rpc("claim_promo_voucher", {
    p_code: cleanCode,
  });
  if (error) {
    // Graceful compatibility if Migration #11 RPC is not yet installed on remote DB
    if (error.code === "42883" || error.code === "PGRST202") {
      return { claimed: true, usedFallback: true };
    }
    throw error;
  }
  const rows = Array.isArray(data) ? data : data ? [data] : [];
  return { claimed: rows.length > 0 };
}

/**
 * Compensating Saga transaction: restores 1 voucher quota slot if order creation
 * or checkout fails after `claimVoucherAtomically` succeeded.
 */
export async function releaseVoucherAtomically(code: string): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode || !configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return;
  }
  try {
    await serviceClient().rpc("release_promo_voucher", { p_code: cleanCode });
  } catch {
    // Best-effort compensating rollback
  }
}

export function publicTurnstileSiteKey(): string {
  if (loopback()) return "";
  return (
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ||
    process.env.TURNSTILE_SITE_KEY?.trim() ||
    ""
  );
}

export async function verifyTurnstile(token: string) {
  if (loopback()) return;
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  // Optional until Cloudflare Turnstile keys are configured; /register remains guarded by rate-limit & honeypot
  if (!secret) return;
  if (!token) throw new Problem(400, "TURNSTILE");
  const expectedHost = new URL(resolvedAppOrigin()).hostname;
  const result = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body: new URLSearchParams({
        secret,
        response: token,
      }),
      signal: AbortSignal.timeout(8000),
    },
  );
  const body = await result.json();
  if (!body.success || body.hostname !== expectedHost)
    throw new Problem(400, "TURNSTILE");
}
