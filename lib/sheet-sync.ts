import "server-only";
import { googleAppsScriptBreaker } from "./circuit-breaker";
import {
  cvIntakeSchema,
  formatCvIntakeAsSheetPayload,
  type CvIntakeData,
} from "./cv-intake";
import { logStructured, notifyOpsAlert } from "./observability";
import { withExponentialBackoff } from "./retry";
import { configured, getGoogleIntegrationConfig, serviceClient } from "./server";

export type SheetSyncAttempt = {
  synced: boolean;
  reason:
    | "ok"
    | "not_configured"
    | "circuit_open"
    | "http_error"
    | "invalid_response"
    | "network_error";
};

/**
 * Sends a single formatted CV intake payload to the Google Apps Script Web App
 * behind a Circuit Breaker so degraded Apps Script quota never stalls workers.
 */
export async function pushPayloadToGoogleSheet({
  webhookUrl,
  webhookSecret,
  sheetPayload,
  trackingCode,
  requestId,
}: {
  webhookUrl: string;
  webhookSecret: string;
  sheetPayload: ReturnType<typeof formatCvIntakeAsSheetPayload>;
  trackingCode: string;
  requestId?: string;
}): Promise<SheetSyncAttempt> {
  if (!webhookUrl || !/^https:\/\/script\.google\.com\//i.test(webhookUrl)) {
    return { synced: false, reason: "not_configured" };
  }

  if (!googleAppsScriptBreaker.canExecute()) {
    logStructured("warn", "sheet_sync_circuit_open", {
      requestId,
      trackingCode,
      circuit: googleAppsScriptBreaker.snapshot().state,
    });
    return { synced: false, reason: "circuit_open" };
  }

  try {
    const attemptResult = await withExponentialBackoff(
      async () => {
        const res = await fetch(webhookUrl, {
          method: "POST",
          redirect: "follow",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            secret: webhookSecret,
            ...sheetPayload,
          }),
          signal: AbortSignal.timeout(9000),
        });
        if (res.status >= 500 || res.status === 429) {
          throw new Error(`TRANSIENT_HTTP_${res.status}`);
        }
        if (!res.ok) {
          return { synced: false, reason: "http_error" as const, status: res.status };
        }
        const text = await res.text();
        try {
          const parsedRes = JSON.parse(text) as { ok?: boolean };
          if (parsedRes.ok === true) {
            return { synced: true, reason: "ok" as const, status: res.status };
          }
          return { synced: false, reason: "invalid_response" as const, status: res.status };
        } catch {
          return { synced: false, reason: "invalid_response" as const, status: res.status };
        }
      },
      { maxAttempts: 2, baseDelayMs: 250, maxDelayMs: 900 },
    );

    if (attemptResult.synced) {
      googleAppsScriptBreaker.recordSuccess();
      return { synced: true, reason: "ok" };
    }
    googleAppsScriptBreaker.recordFailure();
    if (attemptResult.reason === "http_error") {
      logStructured("warn", "sheet_sync_http_error", {
        requestId,
        trackingCode,
        status: attemptResult.status,
      });
    }
    return { synced: false, reason: attemptResult.reason };
  } catch (err) {
    googleAppsScriptBreaker.recordFailure();
    logStructured("warn", "sheet_sync_network_error", {
      requestId,
      trackingCode,
      error: err instanceof Error ? err.message.slice(0, 80) : "fetch_failed",
    });
    return { synced: false, reason: "network_error" };
  }
}

export type OutboxRetrySummary = {
  checked: number;
  synced: number;
  failed: number;
  skippedCircuitOpen: number;
  syncedCodes: string[];
  failedCodes: string[];
};

/**
 * Outbox Pattern / Dead-Letter Retry worker:
 * Sweeps `cv_intake_submissions` rows where `sheet_synced = false` sequentially
 * (respecting Google Apps Script's 30-concurrent execution cap) and marks
 * succeeded rows as `sheet_synced = true`.
 */
export async function retryPendingSheetSyncs({
  trackingCode,
  limit = 20,
  requestId,
}: {
  trackingCode?: string;
  limit?: number;
  requestId?: string;
} = {}): Promise<OutboxRetrySummary> {
  const empty: OutboxRetrySummary = {
    checked: 0,
    synced: 0,
    failed: 0,
    skippedCircuitOpen: 0,
    syncedCodes: [],
    failedCodes: [],
  };

  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return empty;
  }

  const googleCfg = await getGoogleIntegrationConfig();
  if (!googleCfg.webhookUrl || !/^https:\/\/script\.google\.com\//i.test(googleCfg.webhookUrl)) {
    return empty;
  }

  const server = serviceClient();
  let query = server
    .from("cv_intake_submissions")
    .select("tracking_code,source,payload")
    .eq("sheet_synced", false)
    .order("created_at", { ascending: true })
    .limit(Math.max(1, Math.min(50, limit)));

  if (trackingCode) {
    query = query.eq("tracking_code", trackingCode.trim().toUpperCase());
  }

  const { data, error } = await query.returns<
    {
      tracking_code: string;
      source: "web" | "google_form" | "admin";
      payload: CvIntakeData | null;
    }[]
  >();

  if (error || !data || data.length === 0) {
    return empty;
  }

  const summary: OutboxRetrySummary = {
    checked: data.length,
    synced: 0,
    failed: 0,
    skippedCircuitOpen: 0,
    syncedCodes: [],
    failedCodes: [],
  };

  for (const row of data) {
    if (!row.payload) {
      summary.failed += 1;
      summary.failedCodes.push(row.tracking_code);
      continue;
    }
    const parsed = cvIntakeSchema.safeParse(row.payload);
    if (!parsed.success) {
      summary.failed += 1;
      summary.failedCodes.push(row.tracking_code);
      continue;
    }
    const sheetPayload = formatCvIntakeAsSheetPayload(
      parsed.data,
      row.tracking_code,
      row.source === "google_form" ? "google_form" : "web",
    );
    const attempt = await pushPayloadToGoogleSheet({
      webhookUrl: googleCfg.webhookUrl,
      webhookSecret: googleCfg.webhookSecret,
      sheetPayload,
      trackingCode: row.tracking_code,
      requestId,
    });
    if (attempt.synced) {
      const { error: updErr } = await server
        .from("cv_intake_submissions")
        .update({
          sheet_synced: true,
          updated_at: new Date().toISOString(),
        })
        .eq("tracking_code", row.tracking_code);
      if (!updErr) {
        summary.synced += 1;
        summary.syncedCodes.push(row.tracking_code);
      } else {
        summary.failed += 1;
        summary.failedCodes.push(row.tracking_code);
      }
    } else if (attempt.reason === "circuit_open") {
      summary.skippedCircuitOpen += 1;
      summary.failedCodes.push(row.tracking_code);
    } else {
      summary.failed += 1;
      summary.failedCodes.push(row.tracking_code);
    }
  }

  logStructured("info", "sheet_outbox_retry_completed", {
    requestId,
    checked: summary.checked,
    synced: summary.synced,
    failed: summary.failed,
    skippedCircuitOpen: summary.skippedCircuitOpen,
  });

  if (summary.failed > 0) {
    await notifyOpsAlert("sheet_outbox_retry_partial_failure", {
      requestId,
      checked: summary.checked,
      synced: summary.synced,
      failed: summary.failed,
    });
  }

  return summary;
}

/**
 * Non-blocking status sync from Admin Panel -> Google Spreadsheet (column 27).
 * Safely no-ops if webhook is not configured or Apps Script ignores status-update.
 */
export async function pushStatusUpdateToGoogleSheet({
  trackingCode,
  statusLabel,
  requestId,
}: {
  trackingCode: string;
  statusLabel: string;
  requestId?: string;
}): Promise<SheetSyncAttempt> {
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { synced: false, reason: "not_configured" };
  }
  const googleCfg = await getGoogleIntegrationConfig();
  if (
    !googleCfg.webhookUrl ||
    !/^https:\/\/script\.google\.com\//i.test(googleCfg.webhookUrl)
  ) {
    return { synced: false, reason: "not_configured" };
  }
  if (!googleAppsScriptBreaker.canExecute()) {
    return { synced: false, reason: "circuit_open" };
  }
  try {
    const res = await fetch(googleCfg.webhookUrl, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: googleCfg.webhookSecret,
        op: "status-update",
        trackingCode,
        statusLabel,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return { synced: false, reason: "http_error" };
    }
    googleAppsScriptBreaker.recordSuccess();
    return { synced: true, reason: "ok" };
  } catch (err) {
    logStructured("warn", "sheet_status_sync_error", {
      requestId,
      trackingCode,
      error: err instanceof Error ? err.message.slice(0, 80) : "fetch_failed",
    });
    return { synced: false, reason: "network_error" };
  }
}
