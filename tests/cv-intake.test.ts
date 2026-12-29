import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ATTACHMENT_OPTIONS,
  buildClientDeliveryMessage,
  buildTrackingRecordFromIntake,
  collectExperiencePoints,
  cvIntakeSchema,
  cvIntakeToDocumentData,
  DEFAULT_CV_INTAKE,
  EXPERIENCE_POINT_EXAMPLES,
  formatCvIntakeAsSheetPayload,
  formatCvIntakeAsWhatsApp,
  getServiceFieldIssues,
  isValidGpaOrScore,
  isValidOptionalUrl,
  isValidPersonName,
  isValidWhatsAppPhone,
  looksLikeGibberish,
  normalizeClientPhoneForWa,
  SHEET_COLUMN_HEADERS,
} from "../lib/cv-intake";
import { documentData } from "../lib/model";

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

test("Structured experience points (max 2 main + 1 optional) format cleanly for WhatsApp and 27-col Sheet", () => {
  const sample = EXPERIENCE_POINT_EXAMPLES[0];
  const parsed = cvIntakeSchema.parse({
    ...DEFAULT_CV_INTAKE,
    mode: "full",
    serviceProduct: "cv",
    purpose: "Kerja Full-time",
    targetRole: "Staff Administrasi",
    fullName: "Nadia Putri",
    phone: "081234567891",
    email: "nadia@example.com",
    domicile: "Surabaya, Jawa Timur",
    experiences: [
      {
        kind: "Full-time",
        role: sample.role,
        company: sample.company,
        location: "Surabaya",
        period: sample.period,
        point1: sample.point1,
        point2: sample.point2,
        pointOptional: sample.pointOptional,
        tools: sample.tools,
      },
    ],
  });

  const pts = collectExperiencePoints(parsed.experiences[0]);
  assert.equal(pts.length, 3, "Must collect 2 main points + 1 optional point");
  assert.equal(pts[0], sample.point1);
  assert.equal(pts[2], sample.pointOptional);

  const wa = formatCvIntakeAsWhatsApp(parsed, "AK-2026-5566");
  assert.ok(wa.includes("- Poin penjelasan:"));
  assert.ok(wa.includes(`  1. ${sample.point1}`));
  assert.ok(wa.includes(`  2. ${sample.point2}`));
  assert.ok(wa.includes(`  3. ${sample.pointOptional}`));
  assert.equal(wa.includes("\u2014"), false);

  const sheet = formatCvIntakeAsSheetPayload(parsed, "AK-2026-5566", "web");
  assert.equal(sheet.rowValues.length, SHEET_COLUMN_HEADERS.length);
  assert.ok(sheet.rowValues[15].includes(`Poin 1: ${sample.point1}`));
  assert.ok(sheet.rowValues[15].includes(`Poin 3: ${sample.pointOptional}`));
});

test("Anti-gibberish and conditional form validators block random/invalid inputs while allowing real applicants", () => {
  assert.equal(looksLikeGibberish("asdf"), true);
  assert.equal(looksLikeGibberish("aaaaaaa"), true);
  assert.equal(looksLikeGibberish("Staff Administrasi"), false);

  assert.equal(isValidPersonName("12345"), false);
  assert.equal(isValidPersonName("test"), false);
  assert.equal(isValidPersonName("Nadia Pratama, S.E."), true);

  assert.equal(isValidWhatsAppPhone("08000000000"), false);
  assert.equal(isValidWhatsAppPhone("12345678"), false);
  assert.equal(isValidWhatsAppPhone("081234567890"), true);
  assert.equal(isValidWhatsAppPhone("6281234567890"), true);

  assert.equal(isValidOptionalUrl("bukan-link"), false);
  assert.equal(isValidOptionalUrl("https://google.com", "linkedin.com"), false);
  assert.equal(isValidOptionalUrl("https://linkedin.com/in/nadia", "linkedin.com"), true);
  assert.equal(isValidOptionalUrl(""), true);

  assert.equal(isValidGpaOrScore("999"), false);
  assert.equal(isValidGpaOrScore("3.75/4.00"), true);

  const badResult = cvIntakeSchema.safeParse({
    ...DEFAULT_CV_INTAKE,
    purpose: "Kerja Full-time",
    targetRole: "asdf",
    fullName: "12345",
    phone: "08000000000",
    email: "nadia@example.com",
    domicile: "aaaaa",
  });
  assert.equal(badResult.success, false, "Garbage submission must be rejected by server schema");
});

const contactOnly = {
  ...DEFAULT_CV_INTAKE,
  targetRole: "Digital Marketing",
  fullName: "Nadia Putri",
  phone: "081234567891",
  email: "nadia@example.com",
};

test("LinkedIn orders skip CV-only fields and ask for the profile link", () => {
  const parsed = cvIntakeSchema.parse({
    ...contactOnly,
    serviceProduct: "linkedin",
    linkedinUrl: "https://linkedin.com/in/nadia",
    linkedinGoal: "Cari klien / proyek",
    linkedinSections: ["Headline"],
    achievements: "Menaikkan jangkauan 40%",
  });
  assert.deepEqual(getServiceFieldIssues(parsed), []);
  const wa = formatCvIntakeAsWhatsApp(parsed, "AK-2026-1111");
  assert.ok(wa.includes("linkedin.com/in/nadia"));
  assert.ok(wa.includes("Cari klien / proyek"));
  assert.ok(wa.includes("Menaikkan jangkauan 40%"));
  assert.equal(/PENDIDIKAN|ORGANISASI|FORM DATA PEMBUATAN CV/.test(wa), false);
  assert.equal(
    formatCvIntakeAsSheetPayload(parsed, "AK-2026-1111").rowValues.length,
    SHEET_COLUMN_HEADERS.length,
  );

  const noLink = { ...parsed, linkedinUrl: "" };
  assert.deepEqual(getServiceFieldIssues(noLink).map((i) => i.field), ["linkedinUrl"]);
  assert.deepEqual(
    getServiceFieldIssues({ ...noLink, linkedinStatus: "Belum punya akun" }),
    [],
  );
});

test("Review orders need the CV itself, as a link or a WhatsApp file", () => {
  const parsed = cvIntakeSchema.parse({
    ...contactOnly,
    serviceProduct: "review",
    reviewFocus: "Apakah lolos ATS?",
  });
  assert.deepEqual(getServiceFieldIssues(parsed).map((i) => i.field), ["oldCvLink"]);
  assert.deepEqual(
    getServiceFieldIssues({ ...parsed, attachments: [ATTACHMENT_OPTIONS[0]] }),
    [],
  );
  assert.ok(formatCvIntakeAsWhatsApp(parsed, "AK-2026-2222").includes("Apakah lolos ATS?"));
});

test("Cover letter answers reach WhatsApp and the sheet only for the bundle", () => {
  const base = {
    ...contactOnly,
    domicile: "Surabaya",
    letterCompany: "PT Contoh Sejahtera",
  };
  const bundle = cvIntakeSchema.parse({ ...base, serviceProduct: "bundle" });
  assert.deepEqual(getServiceFieldIssues(bundle), []);
  assert.deepEqual(
    getServiceFieldIssues({ ...bundle, letterCompany: "" }).map((i) => i.field),
    ["letterCompany"],
  );
  assert.ok(formatCvIntakeAsWhatsApp(bundle, "AK-2026-3333").includes("PT Contoh Sejahtera"));
  const sheet = formatCvIntakeAsSheetPayload(bundle, "AK-2026-3333");
  assert.ok(sheet.rowValues[11].includes("PT Contoh Sejahtera"));

  const cvOnly = cvIntakeSchema.parse({ ...base, serviceProduct: "cv" });
  assert.equal(
    formatCvIntakeAsWhatsApp(cvOnly, "AK-2026-4444").includes("PT Contoh Sejahtera"),
    false,
  );
  assert.equal(cvIntakeSchema.safeParse({ ...base, serviceProduct: "cv", domicile: "" }).success, false);
});

test("cvIntakeToDocumentData maps client A-N submission to valid Editor DocumentData and delivery message", () => {
  const parsed = cvIntakeSchema.parse({
    ...DEFAULT_CV_INTAKE,
    mode: "full",
    serviceProduct: "bundle",
    purpose: "Kerja Full-time",
    targetRole: "Staff Administrasi",
    fullName: "Nadia Pratama",
    headline: "Administrasi & Operasional",
    phone: "081234567890",
    email: "nadia@example.com",
    domicile: "Surabaya, Jawa Timur",
    linkedinUrl: "https://linkedin.com/in/nadiapratama",
    currentStatus: "Fresh graduate S1 Manajemen",
    topStrengths: "Excel, Rekap Keuangan",
    educations: [
      {
        institution: "Universitas Airlangga",
        major: "S1 Manajemen",
        period: "2022 - 2026",
        gpa: "3.74/4.00",
        focus: "Skripsi Arus Kas UMKM",
        achievements: "Cumlaude",
      },
    ],
    experiences: [
      {
        kind: "Magang",
        role: "Admin Intern",
        company: "PT Karya Nusantara",
        location: "Surabaya",
        period: "Jan 2025 - Jun 2025",
        point1: "Mengelola 35+ invoice bulanan memakai Excel.",
        point2: "Mempercepat rekonsiliasi laporan sebesar 30%.",
        pointOptional: "Koordinasi 4 divisi operasional.",
        tools: "Excel, Google Workspace",
      },
    ],
    hardSkills: "Administrasi, Rekap Kas",
    softwareTools: "Excel, Canva",
  });

  const doc = cvIntakeToDocumentData({
    tracking_code: "AK-2026-9988",
    source: "web",
    created_at: new Date().toISOString(),
    stage: "ready",
    sheetSynced: true,
    data: parsed,
    waSummary: "",
  });

  const validated = documentData.parse(doc);
  assert.equal(validated.profile.name, "Nadia Pratama");
  assert.ok(validated.title.includes("Nadia Pratama"));
  assert.ok(validated.title.includes("AK-2026-9988"));
  assert.equal(validated.profile.items.education?.length, 1);
  assert.equal(validated.profile.items.experience?.length, 1);
  assert.ok(validated.profile.items.experience?.[0].body.includes("35+ invoice"));
  assert.equal(validated.profile.items.skills?.length, 2);

  assert.equal(normalizeClientPhoneForWa("0812-3456-7890"), "6281234567890");
  const delivery = buildClientDeliveryMessage({
    clientName: "Nadia Pratama",
    trackingCode: "AK-2026-9988",
    productName: "Paket CV + Surat Lamaran",
    stage: "ready",
    note: "File PDF sudah dicek ATS.",
    trackUrl: "https://karier.arahin.biz.id/track?code=AK-2026-9988",
  });
  assert.ok(delivery.includes("Nadia Pratama"));
  assert.ok(delivery.includes("SELESAI & SIAP DIKIRIM"));
  assert.ok(delivery.includes("AK-2026-9988"));
  assert.equal(/[\u2013\u2014]/.test(delivery), false, "Delivery text must never contain em/en-dash");

  // Regression guard: legacy DB payloads without point1/point2/pointOptional must never crash
  const legacyExp = {
    kind: "Full-time",
    role: "Staff Gudang",
    company: "PT Lama",
    location: "Sidoarjo",
    period: "2023 - 2024",
    duties: "Mengatur stok masuk & keluar.",
    metrics: "Akurasi stok 99%.",
    tools: "Excel",
  } as unknown as Parameters<typeof collectExperiencePoints>[0];
  assert.deepEqual(collectExperiencePoints(legacyExp), [
    "Mengatur stok masuk & keluar.",
    "Akurasi stok 99%.",
  ]);
  const legacyDoc = cvIntakeToDocumentData({
    tracking_code: "AK-2026-7206",
    source: "web",
    created_at: new Date().toISOString(),
    sheetSynced: true,
    data: { ...parsed, experiences: [legacyExp as typeof parsed.experiences[0]] },
    waSummary: "",
  });
  assert.equal(legacyDoc.profile.items.experience?.length, 1);
});
