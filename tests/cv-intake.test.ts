import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ATTACHMENT_OPTIONS,
  buildTrackingRecordFromIntake,
  cvIntakeSchema,
  DEFAULT_CV_INTAKE,
  formatCvIntakeAsSheetPayload,
  formatCvIntakeAsWhatsApp,
  SHEET_COLUMN_HEADERS,
} from "../lib/cv-intake";

test("CV intake schema validates quick and full modes and produces zero-em-dash WhatsApp & 27-col Sheet payloads", () => {
  const parsed = cvIntakeSchema.parse({
    ...DEFAULT_CV_INTAKE,
    mode: "full",
    serviceProduct: "bundle",
    purpose: "Kerja Full-time",
    targetRole: "Frontend Developer",
    fullName: "Raka Pratama",
    phone: "081234567890",
    email: "raka@example.com",
    domicile: "Surabaya, Jawa Timur",
    experiences: [
      {
        kind: "Magang",
        role: "Frontend Intern",
        company: "Studio Reka",
        location: "Surabaya",
        period: "Jan 2025 - Jun 2025",
        duties: "Membangun komponen UI React",
        metrics: "Meningkatkan skor Lighthouse 28%",
        tools: "Next.js, TypeScript",
      },
    ],
    attachments: [ATTACHMENT_OPTIONS[0], ATTACHMENT_OPTIONS[3]],
  });

  const wa = formatCvIntakeAsWhatsApp(parsed, "AK-2026-4321");
  assert.ok(wa.includes("AK-2026-4321"));
  assert.ok(wa.includes("*A. TARGET KARIER & KONFIGURASI CV*"));
  assert.ok(wa.includes("*E. PENGALAMAN KERJA / MAGANG / FREELANCE*"));
  assert.ok(wa.includes("*N. CATATAN KHUSUS & CHECKLIST LAMPIRAN*"));
  assert.ok(wa.includes(`[x] ${ATTACHMENT_OPTIONS[0]}`));
  assert.ok(wa.includes(`[ ] ${ATTACHMENT_OPTIONS[1]}`));
  assert.equal(wa.includes("\u2014"), false, "WA output must never contain em-dash");

  const sheet = formatCvIntakeAsSheetPayload(parsed, "AK-2026-4321", "web");
  assert.equal(sheet.headers.length, SHEET_COLUMN_HEADERS.length);
  assert.equal(sheet.rowValues.length, SHEET_COLUMN_HEADERS.length);
  assert.equal(sheet.rowValues[1], "AK-2026-4321");
  assert.equal(sheet.rowValues[5], "Raka Pratama");
  assert.equal(sheet.rowValues[6], "'081234567890");

  const tracking = buildTrackingRecordFromIntake(parsed, "AK-2026-4321");
  assert.equal(tracking.tracking_code, "AK-2026-4321");
  assert.equal(tracking.client_alias, "R***a P.");
  assert.equal(tracking.stage, "queued");
});

test("Order intake pipeline persists to Supabase before non-blocking Sheet sync and uses cached config/vouchers", () => {
  const intakeSrc = readFileSync(
    join(process.cwd(), "app", "api", "orders", "intake", "route.ts"),
    "utf8",
  );
  const serverSrc = readFileSync(
    join(process.cwd(), "lib", "server.ts"),
    "utf8",
  );

  const upsertPos = intakeSrc.indexOf('.from("cv_intake_submissions")');
  const afterPos = intakeSrc.indexOf("after(async () =>");
  const pushSheetPos = intakeSrc.indexOf("pushPayloadToGoogleSheet(");
  assert.ok(upsertPos > 0, "Intake route must upsert into cv_intake_submissions");
  assert.ok(afterPos > upsertPos, "Non-blocking after() must run after DB upsert");
  assert.ok(
    pushSheetPos > afterPos,
    "Google Apps Script sync helper must run inside after() so buyer response is never blocked",
  );
  assert.ok(
    intakeSrc.includes("getPublicVouchers()"),
    "Intake route must use cached getPublicVouchers() instead of uncached voucher query",
  );
  assert.ok(
    serverSrc.includes("getCachedGoogleIntegrationConfig"),
    "getGoogleIntegrationConfig() must use unstable_cache",
  );
  assert.ok(
    serverSrc.includes("error instanceof SyntaxError"),
    "answer() must map malformed JSON SyntaxError to HTTP 400 INVALID_INPUT",
  );
});
