import "server-only";
import { randomUUID } from "node:crypto";

export type LogLevel = "info" | "warn" | "error";

const REDACT_KEY_RE = /(password|secret|token|authorization|apikey|api_key|cookie|phone|email)/i;
const alertCooldowns = new Map<string, number>();

export function generateRequestId(): string {
  return `req_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

export function getRequestId(request?: Request): string {
  if (!request) return generateRequestId();
  const incoming =
    request.headers.get("x-request-id")?.trim() ||
    request.headers.get("x-vercel-id")?.trim() ||
    request.headers.get("cf-ray")?.trim();
  if (incoming && /^[A-Za-z0-9_.:-]{4,80}$/.test(incoming)) {
    return incoming;
  }
  return generateRequestId();
}

function scrubLogMeta(meta?: Record<string, unknown>): Record<string, unknown> {
  if (!meta) return {};
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (REDACT_KEY_RE.test(k)) {
      clean[k] = "[REDACTED]";
      continue;
    }
    if (typeof v === "string") {
      clean[k] = v.length > 400 ? `${v.slice(0, 400)}...` : v;
    } else if (
      typeof v === "number" ||
      typeof v === "boolean" ||
      v === null
    ) {
      clean[k] = v;
    } else if (v instanceof Error) {
      clean[k] = { name: v.name, message: v.message.slice(0, 240) };
    } else if (Array.isArray(v)) {
      clean[k] = v.slice(0, 10);
    } else if (typeof v === "object") {
      clean[k] = "[Object]";
    }
  }
  return clean;
}

/**
 * Single-line structured JSON logger safe for Vercel Runtime Logs, Datadog,
 * Logtail, and Docker log drivers. Automatically scrubs secrets and PII keys.
 */
export function logStructured(
  level: LogLevel,
  event: string,
  meta?: Record<string, unknown>,
) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: "arahin-karier",
    event,
    ...scrubLogMeta(meta),
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

/**
 * Optional zero-cost ops alerting webhook (Discord, Slack, or Telegram Bot API)
 * configured via `ALERT_WEBHOOK_URL` (+ optional `ALERT_TELEGRAM_CHAT_ID`).
 * Includes per-event 60s cooldown so traffic spikes never trigger alert storms.
 */
export async function notifyOpsAlert(
  event: string,
  details: Record<string, unknown> = {},
): Promise<boolean> {
  const webhookUrl = process.env.ALERT_WEBHOOK_URL?.trim();
  if (!webhookUrl || !/^https:\/\//i.test(webhookUrl)) {
    return false;
  }

  const now = Date.now();
  const lastSent = alertCooldowns.get(event) ?? 0;
  if (now - lastSent < 60_000) {
    return false;
  }
  alertCooldowns.set(event, now);
  if (alertCooldowns.size > 200) {
    for (const [k, ts] of alertCooldowns.entries()) {
      if (now - ts > 120_000) alertCooldowns.delete(k);
    }
  }

  const cleanDetails = scrubLogMeta(details);
  const envLabel = process.env.VERCEL_ENV || process.env.NODE_ENV || "production";
  const summary = [
    `[Arahin Karier Alert | ${envLabel}] ${event}`,
    ...Object.entries(cleanDetails).map(([k, v]) => `- ${k}: ${String(v)}`),
  ].join("\n");

  const telegramChatId = process.env.ALERT_TELEGRAM_CHAT_ID?.trim();
  const isTelegram = /api\.telegram\.org\/bot/i.test(webhookUrl);
  const isDiscord = /discord(app)?\.com\/api\/webhooks/i.test(webhookUrl);

  const payload = isTelegram && telegramChatId
    ? { chat_id: telegramChatId, text: summary }
    : isDiscord
      ? { content: summary.slice(0, 1900) }
      : { text: summary, event, details: cleanDetails };

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Dedicated real-time order notification webhook (`ORDER_ALERT_WEBHOOK_URL`)
 * separated from error alerts so operations team receives instant pings on
 * Discord/Slack/Telegram whenever a new live order arrives (zero PII leaked).
 */
export async function notifyNewOrderEvent(details: {
  trackingCode: string;
  clientAlias: string;
  productName: string;
  targetRole: string;
  totalIdr: number;
  voucherCode?: string;
  source: string;
}): Promise<boolean> {
  const webhookUrl = process.env.ORDER_ALERT_WEBHOOK_URL?.trim();
  if (!webhookUrl || !/^https:\/\//i.test(webhookUrl)) {
    return false;
  }

  const formattedTotal = `Rp${Math.max(0, Math.round(details.totalIdr)).toLocaleString("id-ID")}`;
  const lines = [
    `[ORDER BARU | Arahin Karier] ${details.trackingCode}`,
    `- Klien: ${details.clientAlias}`,
    `- Paket: ${details.productName}`,
    `- Target Posisi: ${details.targetRole || "-"}`,
    `- Estimasi Total: ${formattedTotal}${details.voucherCode ? ` (Voucher: ${details.voucherCode})` : ""}`,
    `- Sumber: ${details.source}`,
  ];
  const text = lines.join("\n");

  const telegramChatId =
    process.env.ORDER_ALERT_TELEGRAM_CHAT_ID?.trim() ||
    process.env.ALERT_TELEGRAM_CHAT_ID?.trim();
  const isTelegram = /api\.telegram\.org\/bot/i.test(webhookUrl);
  const isDiscord = /discord(app)?\.com\/api\/webhooks/i.test(webhookUrl);

  const payload =
    isTelegram && telegramChatId
      ? { chat_id: telegramChatId, text }
      : isDiscord
        ? { content: text.slice(0, 1900) }
        : { text, event: "new_order", details };

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
