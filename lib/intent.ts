import type { Locale } from "./model";

export type TemplateSlug = "classic" | "starter" | "modern";
export type ServiceProduct = "cv" | "bundle";

export type PendingIntent =
  | { kind: "template"; template: TemplateSlug; token: string }
  | { kind: "order"; product: ServiceProduct; language: Locale }
  | { kind: "docs" }
  | { kind: "orders" };

const PENDING_STORAGE_KEY = "arahin_pending_intent";
const CONSUMED_TOKENS_KEY = "arahin_consumed_template_tokens";

const ALLOWED_TEMPLATES = new Set<TemplateSlug>(["classic", "starter", "modern"]);
const ALLOWED_SERVICES = new Set<ServiceProduct>(["cv", "bundle"]);
const ALLOWED_PATHNAMES = new Set([
  "/",
  "/reset-password",
  "/admin-ak",
  "/admin-ak/content",
  "/admin-ak/orders",
  "/admin-ak/team",
  "/admin-ak/cv",
]);

export function isTemplateSlug(value: string | null | undefined): value is TemplateSlug {
  return Boolean(value && ALLOWED_TEMPLATES.has(value as TemplateSlug));
}

export function isServiceProduct(
  value: string | null | undefined,
): value is ServiceProduct {
  return Boolean(value && ALLOWED_SERVICES.has(value as ServiceProduct));
}

export function createIntentToken(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `tok-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Validates that a redirect target is a strictly internal, allowlisted path.
 * Rejects protocol-relative URLs, external origins, backslash tricks, and unknown paths.
 */
export function safeInternalPath(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return null;
  }
  try {
    const parsed = new URL(trimmed, "http://local.invalid");
    if (parsed.origin !== "http://local.invalid") return null;
    if (!ALLOWED_PATHNAMES.has(parsed.pathname)) return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export function intentToPath(intent: PendingIntent): string {
  const params = new URLSearchParams();
  if (intent.kind === "template") {
    params.set("intent", "template");
    params.set("template", intent.template);
    if (intent.token) params.set("token", intent.token);
  } else if (intent.kind === "order") {
    params.set("intent", "order");
    params.set("product", intent.product);
    params.set("lang", intent.language);
  } else {
    params.set("intent", intent.kind);
  }
  return `/?${params.toString()}`;
}

export function parseIntentFromSearch(
  search: string | URLSearchParams,
  fallbackLang: Locale = "id",
): PendingIntent | null {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  const kind = params.get("intent");
  if (kind === "template") {
    const tpl = params.get("template");
    if (!isTemplateSlug(tpl)) return null;
    const token = (params.get("token") || "").trim().slice(0, 80);
    return { kind: "template", template: tpl, token };
  }
  if (kind === "order") {
    const product = params.get("product");
    if (!isServiceProduct(product)) return null;
    const rawLang = params.get("lang");
    const language: Locale = rawLang === "en" ? "en" : rawLang === "id" ? "id" : fallbackLang;
    return { kind: "order", product, language };
  }
  if (kind === "docs") return { kind: "docs" };
  if (kind === "orders") return { kind: "orders" };
  return null;
}

export function savePendingIntent(intent: PendingIntent | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!intent) {
      window.sessionStorage.removeItem(PENDING_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(intent));
    }
  } catch {
    // Ignore storage unavailability in restricted browser contexts
  }
}

export function loadPendingIntent(fallbackLang: Locale = "id"): PendingIntent | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.kind === "template" && isTemplateSlug(String(parsed.template))) {
      return {
        kind: "template",
        template: parsed.template as TemplateSlug,
        token: typeof parsed.token === "string" ? parsed.token.slice(0, 80) : "",
      };
    }
    if (parsed.kind === "order" && isServiceProduct(String(parsed.product))) {
      return {
        kind: "order",
        product: parsed.product as ServiceProduct,
        language:
          parsed.language === "en"
            ? "en"
            : parsed.language === "id"
              ? "id"
              : fallbackLang,
      };
    }
    if (parsed.kind === "docs") return { kind: "docs" };
    if (parsed.kind === "orders") return { kind: "orders" };
    return null;
  } catch {
    return null;
  }
}

export function getConsumedDraftId(tokenKey: string): string | null {
  if (typeof window === "undefined" || !tokenKey) return null;
  try {
    const raw = window.sessionStorage.getItem(CONSUMED_TOKENS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return typeof map[tokenKey] === "string" ? map[tokenKey] : null;
  } catch {
    return null;
  }
}

export function markTemplateTokenConsumed(tokenKey: string, draftId: string): void {
  if (typeof window === "undefined" || !tokenKey || !draftId) return;
  try {
    const raw = window.sessionStorage.getItem(CONSUMED_TOKENS_KEY);
    const map: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[tokenKey] = draftId;
    const keys = Object.keys(map);
    if (keys.length > 20) {
      for (const oldKey of keys.slice(0, keys.length - 20)) {
        delete map[oldKey];
      }
    }
    window.sessionStorage.setItem(CONSUMED_TOKENS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage unavailability
  }
}
