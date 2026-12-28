"use client";

import {
  DEFAULT_CMS_SERVICES,
  DEFAULT_PUBLIC_CMS,
  type AdminRoleRecord,
  type CmsService,
  type PublicCmsData,
} from "./cms";
import type { ImpactMetrics, ImpactRecord } from "./impact";
import {
  DEFAULT_EDITOR_PLANS,
  defaultTemplates,
  sample,
  type Application,
  type ApplicationRow,
  type DocumentData,
  type Draft,
  type ExportRow,
  type FontAvailability,
  type Locale,
  type Order,
  type Plan,
  type Profile,
  type Subscription,
  type Template,
  type WorkspaceData,
} from "./model";
import { paperCss, paperPageFooterCss, renderPaper } from "./paper";
import {
  DEFAULT_PROMO_VOUCHERS,
  DEFAULT_PUBLIC_TRACKING_ORDERS,
  type PromoVoucher,
  type PublicOrderTracking,
} from "./vouchers";
import type { CvIntakeData, StoredCvIntake } from "./cv-intake";

const KEY_PLANS = "arahin:local:plans:v1";
const KEY_SERVICES = "arahin:local:services:v1";
const KEY_SESSION = "arahin:local:session:v1";
const KEY_BILLING = "arahin:local:billing:v1";
const KEY_VOUCHERS = "arahin:local:vouchers:v1";
const KEY_TRACKING = "arahin:local:tracking:v1";
const KEY_WORKSPACE = "arahin:local:workspace:v1";
const KEY_CMS = "arahin:local:cms:v1";
const KEY_TEAM = "arahin:local:team:v1";
const KEY_IMPACT = "arahin:local:impact:v1";
const KEY_TEMPLATES = "arahin:local:templates:v1";
const KEY_INTAKE_DRAFT = "arahin:local:intake-draft:v1";
const KEY_INTAKE_SUBMISSIONS = "arahin:local:intake-submissions:v1";

let localWorkspaceEnabled = false;

export function setLocalWorkspaceMode(enabled: boolean): void {
  localWorkspaceEnabled = enabled;
}

export function isLocalWorkspaceMode(): boolean {
  return localWorkspaceEnabled && Boolean(loadLocalSession());
}

export type LocalDemoSession = {
  email: string;
  role: "user" | "owner" | "editor" | "staff";
  mfaVerified: boolean;
  signedInAt: string;
};

export type LocalDemoBillingState = {
  freeUsed: number;
  freeLimit: number;
  subscriptions: Subscription[];
  orders: Order[];
};

export type LocalDemoWorkspaceState = {
  profile: Profile;
  documents: Draft[];
  applications: ApplicationRow[];
  exports: ExportRow[];
};

const DEFAULT_LOCAL_BILLING: LocalDemoBillingState = {
  freeUsed: 0,
  freeLimit: 2,
  subscriptions: [],
  orders: [
    {
      id: "demo-ord-001",
      product: "cv",
      payment: "manual",
      status: "done",
      paid_at: "2026-12-01T08:30:00.000Z",
      amount: 10000,
      brief: "Contoh riwayat pesanan Jasa CV PDF (mode lokal).",
      language: "id",
      payment_reference: "DEMO-INV-20261201",
      delivery: [],
      checkout_url: null,
      checkout_expires_at: null,
      created_at: "2026-12-01T08:15:00.000Z",
    },
  ],
};

function createDefaultLocalWorkspace(lang: Locale): LocalDemoWorkspaceState {
  const now = new Date().toISOString();
  const demoDraftId = "11111111-1111-4111-8111-111111111101";
  return {
    profile: structuredClone(sample.profile),
    documents: [
      {
        id: demoDraftId,
        revision: 1,
        updated_at: now,
        data: {
          ...structuredClone(sample),
          language: lang,
          title:
            lang === "en"
              ? "ATS CV · Product Designer"
              : "CV ATS · Product Designer",
        },
      },
    ],
    applications: [
      {
        id: "22222222-2222-4222-8222-222222222201",
        data: {
          company: "PT Kreasi Digital Nusantara",
          role: "Product Designer",
          url: "https://example.com/jobs/product-designer",
          applied: "2026-12-02",
          followup: "2026-12-08",
          notes:
            lang === "en"
              ? "Portfolio review scheduled next Tuesday."
              : "Review portofolio dijadwalkan Selasa depan.",
          status: "interview",
          cv: demoDraftId,
          letter: null,
        },
      },
      {
        id: "22222222-2222-4222-8222-222222222202",
        data: {
          company: "Fintech Maju Bersama",
          role: "UI/UX Designer",
          url: "https://example.com/jobs/uiux",
          applied: "2026-12-04",
          followup: "2026-12-11",
          notes:
            lang === "en"
              ? "Submitted ATS CV PDF + cover letter."
              : "Sudah kirim CV ATS PDF + surat lamaran.",
          status: "sent",
          cv: demoDraftId,
          letter: null,
        },
      },
    ],
    exports: [],
  };
}

function readJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

export function loadLocalPlans(fallback: Plan[] = DEFAULT_EDITOR_PLANS): Plan[] {
  const stored = readJson<Plan[]>(KEY_PLANS);
  if (!stored || !Array.isArray(stored) || stored.length === 0) return fallback;
  return fallback.map((base) => {
    const match = stored.find((item) => item.code === base.code);
    return match ? { ...base, ...match } : base;
  });
}

export function saveLocalPlans(plans: Plan[]): void {
  writeJson(KEY_PLANS, plans);
}

export function loadLocalServices(fallback: CmsService[] = DEFAULT_CMS_SERVICES): CmsService[] {
  const stored = readJson<CmsService[]>(KEY_SERVICES);
  if (!stored || !Array.isArray(stored) || stored.length === 0) return fallback;
  return fallback.map((base) => {
    const match = stored.find((item) => item.product === base.product);
    return match ? { ...base, ...match } : base;
  });
}

export function saveLocalServices(services: CmsService[]): void {
  writeJson(KEY_SERVICES, services);
}

export function loadLocalVouchers(
  fallback: PromoVoucher[] = DEFAULT_PROMO_VOUCHERS,
): PromoVoucher[] {
  const stored = readJson<PromoVoucher[]>(KEY_VOUCHERS);
  if (!stored || !Array.isArray(stored)) return fallback;
  return stored;
}

export function saveLocalVouchers(vouchers: PromoVoucher[]): void {
  writeJson(KEY_VOUCHERS, vouchers);
}

export function incrementLocalVoucherUsage(code: string): void {
  const list = loadLocalVouchers();
  const normalized = code.trim().toUpperCase();
  const updated = list.map((item) =>
    item.code.toUpperCase() === normalized
      ? { ...item, used_count: item.used_count + 1 }
      : item,
  );
  saveLocalVouchers(updated);
}

export function loadLocalTrackingOrders(
  fallback: PublicOrderTracking[] = DEFAULT_PUBLIC_TRACKING_ORDERS,
): PublicOrderTracking[] {
  const stored = readJson<PublicOrderTracking[]>(KEY_TRACKING);
  if (!stored || !Array.isArray(stored)) return fallback;
  return stored;
}

export function saveLocalTrackingOrders(orders: PublicOrderTracking[]): void {
  writeJson(KEY_TRACKING, orders);
}

export function loadLocalCms(
  fallback: PublicCmsData = DEFAULT_PUBLIC_CMS,
): PublicCmsData {
  const stored = readJson<Partial<PublicCmsData>>(KEY_CMS);
  if (!stored) {
    return {
      ...fallback,
      services: loadLocalServices(fallback.services),
    };
  }
  return {
    testimonials: Array.isArray(stored.testimonials)
      ? stored.testimonials
      : fallback.testimonials,
    faqs: Array.isArray(stored.faqs) ? stored.faqs : fallback.faqs,
    services: Array.isArray(stored.services)
      ? stored.services
      : loadLocalServices(fallback.services),
    companies: Array.isArray(stored.companies)
      ? stored.companies
      : fallback.companies,
    promoPopups: Array.isArray(stored.promoPopups)
      ? stored.promoPopups
      : fallback.promoPopups,
    settings: stored.settings
      ? { ...fallback.settings, ...stored.settings }
      : fallback.settings,
  };
}

export function saveLocalCms(cms: PublicCmsData): void {
  writeJson(KEY_CMS, cms);
  if (Array.isArray(cms.services) && cms.services.length > 0) {
    saveLocalServices(cms.services);
  }
}

export function hasLocalCmsOverride(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Boolean(window.localStorage.getItem(KEY_CMS));
  } catch {
    return false;
  }
}

const DEFAULT_LOCAL_TEAM: AdminRoleRecord[] = [
  {
    user_id: "local-owner",
    email: "owner@arahinkarier.local",
    role: "owner",
    invited_by: null,
    created_at: "2026-12-01T00:00:00.000Z",
  },
];

export function loadLocalTeamRoles(
  fallback: AdminRoleRecord[] = DEFAULT_LOCAL_TEAM,
): AdminRoleRecord[] {
  const stored = readJson<AdminRoleRecord[]>(KEY_TEAM);
  if (!stored || !Array.isArray(stored)) return fallback;
  return stored;
}

export function saveLocalTeamRoles(roles: AdminRoleRecord[]): void {
  writeJson(KEY_TEAM, roles);
}

export type LocalImpactState = {
  records: ImpactRecord[];
  metrics: ImpactMetrics;
};

const DEFAULT_LOCAL_IMPACT: LocalImpactState = {
  records: [],
  metrics: {
    extra_helped_clients: 0,
    extra_documents: 0,
    interview_rate_note: "",
  },
};

export function loadLocalImpact(
  fallback: LocalImpactState = DEFAULT_LOCAL_IMPACT,
): LocalImpactState {
  const stored = readJson<LocalImpactState>(KEY_IMPACT);
  if (!stored || !Array.isArray(stored.records) || !stored.metrics) {
    return fallback;
  }
  return stored;
}

export function saveLocalImpact(state: LocalImpactState): void {
  writeJson(KEY_IMPACT, state);
}

export function loadLocalTemplates(
  fallback: Template[] = defaultTemplates,
): Template[] {
  const stored = readJson<Template[]>(KEY_TEMPLATES);
  if (!stored || !Array.isArray(stored) || stored.length === 0) return fallback;
  return stored;
}

export function saveLocalTemplates(templates: Template[]): void {
  writeJson(KEY_TEMPLATES, templates);
}

export function loadLocalIntakeDraft(fallback: CvIntakeData): CvIntakeData {
  const stored = readJson<Partial<CvIntakeData>>(KEY_INTAKE_DRAFT);
  if (!stored || typeof stored !== "object") return fallback;
  return {
    ...fallback,
    ...stored,
    educations:
      Array.isArray(stored.educations) && stored.educations.length > 0
        ? stored.educations
        : fallback.educations,
    experiences:
      Array.isArray(stored.experiences) && stored.experiences.length > 0
        ? stored.experiences
        : fallback.experiences,
    projects:
      Array.isArray(stored.projects) && stored.projects.length > 0
        ? stored.projects
        : fallback.projects,
    organizations:
      Array.isArray(stored.organizations) && stored.organizations.length > 0
        ? stored.organizations
        : fallback.organizations,
    attachments: Array.isArray(stored.attachments) ? stored.attachments : [],
  };
}

export function saveLocalIntakeDraft(draft: CvIntakeData): void {
  writeJson(KEY_INTAKE_DRAFT, draft);
}

export function clearLocalIntakeDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY_INTAKE_DRAFT);
  } catch {
    // ignore storage errors
  }
}

export function loadLocalIntakeSubmissions(): StoredCvIntake[] {
  const stored = readJson<StoredCvIntake[]>(KEY_INTAKE_SUBMISSIONS);
  return Array.isArray(stored) ? stored : [];
}

export function saveLocalIntakeSubmission(item: StoredCvIntake): StoredCvIntake[] {
  const current = loadLocalIntakeSubmissions();
  const next = [
    item,
    ...current.filter((row) => row.tracking_code !== item.tracking_code),
  ];
  writeJson(KEY_INTAKE_SUBMISSIONS, next);
  return next;
}

export function loadLocalSession(): LocalDemoSession | null {
  return readJson<LocalDemoSession>(KEY_SESSION);
}

export function saveLocalSession(session: LocalDemoSession): void {
  writeJson(KEY_SESSION, session);
}

export function clearLocalSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY_SESSION);
  } catch {
    // Ignore storage error
  }
}

export function loadLocalBilling(): LocalDemoBillingState {
  const stored = readJson<LocalDemoBillingState>(KEY_BILLING);
  if (!stored || !Array.isArray(stored.orders) || !Array.isArray(stored.subscriptions)) {
    return DEFAULT_LOCAL_BILLING;
  }
  return stored;
}

export function saveLocalBilling(state: LocalDemoBillingState): void {
  writeJson(KEY_BILLING, state);
}

export function loadLocalWorkspace(lang: Locale = "id"): LocalDemoWorkspaceState {
  const stored = readJson<LocalDemoWorkspaceState>(KEY_WORKSPACE);
  if (
    !stored ||
    !stored.profile ||
    !Array.isArray(stored.documents) ||
    !Array.isArray(stored.applications) ||
    !Array.isArray(stored.exports)
  ) {
    return createDefaultLocalWorkspace(lang);
  }
  return stored;
}

export function saveLocalWorkspace(state: LocalDemoWorkspaceState): void {
  writeJson(KEY_WORKSPACE, state);
}

export function buildLocalWorkspaceData(
  session: LocalDemoSession,
  lang: Locale,
): WorkspaceData {
  const ws = loadLocalWorkspace(lang);
  const billing = loadLocalBilling();
  const plans = loadLocalPlans();
  const services = loadLocalServices();
  return {
    email: session.email,
    owner: session.role === "owner",
    profile: ws.profile,
    documents: ws.documents,
    applications: ws.applications,
    orders: billing.orders,
    orderDrafts: [],
    templates: defaultTemplates,
    plans,
    subscriptions: billing.subscriptions,
    exports: ws.exports,
    freeLimit: billing.freeLimit,
    freeSeparate: false,
    manualInstructions:
      "Mode lokal (useState): transfer / checkout Midtrans disimulasikan langsung tanpa database cloud.",
    gateway: false,
    servicePrices: {
      cv: services.find((s) => s.product === "cv")?.price ?? 10000,
      bundle: services.find((s) => s.product === "bundle")?.price ?? 15000,
    },
    serviceEstimate: "1-2 hari kerja",
    ai: false,
    ...(session.role === "owner"
      ? { clientIntakes: loadLocalIntakeSubmissions() }
      : {}),
  };
}

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `00000000-0000-4000-8000-${String(Date.now()).slice(-12).padStart(12, "0")}`;
}

export function handleLocalWorkspaceOp(body?: Record<string, unknown>): unknown {
  const session = loadLocalSession();
  if (!session) throw new Error("SIGN_IN");
  const lang: Locale =
    typeof document !== "undefined" && document.documentElement.lang === "en"
      ? "en"
      : "id";

  if (!body) {
    return buildLocalWorkspaceData(session, lang);
  }

  const ws = loadLocalWorkspace(lang);
  const now = new Date().toISOString();
  const op = String(body.op || "");

  switch (op) {
    case "profile": {
      const next = { ...ws, profile: body.data as Profile };
      saveLocalWorkspace(next);
      return { ok: true };
    }
    case "save": {
      const docData = body.data as DocumentData;
      const existingId = typeof body.id === "string" ? body.id : undefined;
      if (existingId) {
        const idx = ws.documents.findIndex((d) => d.id === existingId);
        if (idx >= 0) {
          const updated: Draft = {
            ...ws.documents[idx],
            revision: ws.documents[idx].revision + 1,
            updated_at: now,
            data: docData,
          };
          const docs = [...ws.documents];
          docs[idx] = updated;
          saveLocalWorkspace({ ...ws, documents: docs });
          return updated;
        }
      }
      const created: Draft = {
        id: makeUuid(),
        revision: 1,
        updated_at: now,
        data: docData,
      };
      saveLocalWorkspace({ ...ws, documents: [created, ...ws.documents] });
      return created;
    }
    case "rename": {
      const targetId = String(body.id || "");
      const nextTitle = String(body.title || "").trim();
      const docs = ws.documents.map((d) =>
        d.id === targetId
          ? {
              ...d,
              revision: d.revision + 1,
              updated_at: now,
              data: { ...d.data, title: nextTitle },
            }
          : d,
      );
      saveLocalWorkspace({ ...ws, documents: docs });
      return { ok: true };
    }
    case "delete": {
      const targetId = String(body.id || "");
      saveLocalWorkspace({
        ...ws,
        documents: ws.documents.filter((d) => d.id !== targetId),
      });
      return { ok: true };
    }
    case "export": {
      const targetId = String(body.id || "");
      const draft = ws.documents.find((d) => d.id === targetId);
      if (!draft) throw new Error("NOT_FOUND");
      const billing = loadLocalBilling();
      const freeUsed = ws.exports.filter((e) => e.is_free).length;
      const activeSub = billing.subscriptions.find(
        (s) => s.starts_at <= now && s.expires_at > now &&
          ws.exports.filter((e) => e.credit_order === s.order_id).length < s.exports,
      );
      let isFree = false;
      let creditOrder: string | null = null;
      if (freeUsed < billing.freeLimit) {
        isFree = true;
      } else if (activeSub) {
        creditOrder = activeSub.order_id;
      } else {
        throw new Error("QUOTA_EXCEEDED");
      }
      const exportId = makeUuid();
      const row: ExportRow = {
        id: exportId,
        snapshot: structuredClone(draft.data),
        created_at: now,
        is_free: isFree,
        credit_order: creditOrder,
      };
      saveLocalWorkspace({ ...ws, exports: [row, ...ws.exports] });
      if (isFree) {
        saveLocalBilling({ ...billing, freeUsed: freeUsed + 1 });
      }
      return { id: exportId, localPrint: true };
    }
    case "application": {
      const appData = body.data as Application;
      const existingId = typeof body.id === "string" ? body.id : undefined;
      if (existingId) {
        const apps = ws.applications.map((a) =>
          a.id === existingId ? { id: existingId, data: appData } : a,
        );
        saveLocalWorkspace({ ...ws, applications: apps });
        return { ok: true };
      }
      const created: ApplicationRow = { id: makeUuid(), data: appData };
      saveLocalWorkspace({
        ...ws,
        applications: [created, ...ws.applications],
      });
      return { ok: true };
    }
    case "remove-application": {
      const targetId = String(body.id || "");
      saveLocalWorkspace({
        ...ws,
        applications: ws.applications.filter((a) => a.id !== targetId),
      });
      return { ok: true };
    }
    default:
      return { ok: true };
  }
}

export function openLocalA4Print(
  data: DocumentData,
  fonts?: FontAvailability,
): void {
  if (typeof window === "undefined") return;
  const popup = window.open("", "_blank", "noopener,noreferrer");
  if (!popup) {
    window.print();
    return;
  }
  const safeTitle = (data.title || "Arahin Karier CV")
    .replace(/[<>&"']/g, "")
    .slice(0, 120);
  popup.document.open();
  popup.document.write(
    `<!doctype html><html lang="${data.language}"><head><meta charset="utf-8"><title>${safeTitle}</title><style>body{margin:0;background:#fff}${paperCss}${paperPageFooterCss(data)}</style></head><body>${renderPaper(data, fonts)}<script>window.addEventListener("load",function(){setTimeout(function(){window.print();},180);});</script></body></html>`,
  );
  popup.document.close();
}

export function calcDiscountPercent(price: number | null, compareAt?: number | null): number | null {
  if (!price || !compareAt || compareAt <= price) return null;
  const pct = Math.round(((compareAt - price) / compareAt) * 100);
  return pct > 0 ? pct : null;
}
