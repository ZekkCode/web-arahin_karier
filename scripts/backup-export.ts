import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const TABLES = [
  "cv_intake_submissions",
  "orders",
  "promo_vouchers",
  "plans",
  "templates",
  "impact_records",
  "impact_metrics",
  "cms_services",
  "cms_testimonials",
  "cms_faqs",
  "cms_companies",
  "cms_promo_popups",
  "cms_site_settings",
  "feature_flags",
  "admin_roles",
] as const;

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.");
    process.exit(1);
  }

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const exportedAt = new Date().toISOString();
  const data: Record<string, unknown[]> = {};
  const counts: Record<string, number> = {};

  for (const table of TABLES) {
    const res = await client.from(table).select("*");
    if (res.error) {
      // Skip optional tables not yet migrated while logging warning
      console.warn(`[backup] skipped ${table}: ${res.error.code || res.error.message}`);
      data[table] = [];
      counts[table] = 0;
      continue;
    }
    const rows = res.data ?? [];
    data[table] = rows;
    counts[table] = rows.length;
  }

  const payload = {
    schemaVersion: "arahin-backup-v1",
    exportedAt,
    counts,
    data,
  };
  const json = JSON.stringify(payload, null, 2);
  const sha256 = createHash("sha256").update(json).digest("hex");

  const outDir = join(process.cwd(), "private", "backups");
  mkdirSync(outDir, { recursive: true });
  const stamp = exportedAt.replace(/[:.]/g, "-");
  const outPath = join(outDir, `arahin-backup-${stamp}.json`);
  writeFileSync(outPath, json, "utf8");

  console.log(
    JSON.stringify(
      {
        ok: true,
        file: outPath,
        sha256,
        totalTables: TABLES.length,
        totalRows: Object.values(counts).reduce((a, b) => a + b, 0),
        counts,
      },
      null,
      2,
    ),
  );
}

void main();
