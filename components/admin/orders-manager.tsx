"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  FileEdit,
  Mail,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
} from "lucide-react";
import { AdminToast } from "./admin-toast";
import { canConfirmPayment, canManagePricing } from "@/lib/admin-auth";
import type { AdminRole } from "@/lib/cms";
import type { ImpactMetrics, ImpactRecord } from "@/lib/impact";
import {
  loadLocalBilling,
  loadLocalImpact,
  loadLocalIntakeSubmissions,
  loadLocalPlans,
  loadLocalTemplates,
  loadLocalTrackingOrders,
  loadLocalVouchers,
  saveLocalBilling,
  saveLocalImpact,
  saveLocalPlans,
  saveLocalTemplates,
  saveLocalTrackingOrders,
  saveLocalVouchers,
} from "@/lib/local-demo-store";
import {
  buildClientDeliveryMessage,
  collectExperiencePoints,
  normalizeClientPhoneForWa,
  SERVICE_PRODUCT_LABELS,
  type CvIntakeData,
  type StoredCvIntake,
} from "@/lib/cv-intake";
import {
  DEFAULT_EDITOR_PLANS,
  defaultTemplates,
  tr,
  type Locale,
  type Plan,
  type Template,
} from "@/lib/model";
import { canTransitionTrackingStage } from "@/lib/order-fsm";
import { formatRupiahCompact } from "@/lib/service-config";
import { siteUrl } from "@/lib/site";
import {
  DEFAULT_PROMO_VOUCHERS,
  DEFAULT_PUBLIC_TRACKING_ORDERS,
  maskClientName,
  TRACKING_STAGES,
  type PromoVoucher,
  type PublicOrderTracking,
  type TrackingStage,
} from "@/lib/vouchers";
import {
  OrderRecapLinksCard,
  type AdminOrderRecapLinks,
} from "./order-recap-links-card";

type AdminOrderRow = {
  id: string;
  product: string;
  payment: string;
  status: "received" | "working" | "done";
  paid_at: string | null;
  amount: number;
  language: string;
  created_at: string;
  payment_reference: string;
  brief: string;
};

type AdminTrackingRow = PublicOrderTracking & {
  client_name?: string;
  phone?: string;
  email?: string;
  target_role?: string;
  service_product?: CvIntakeData["serviceProduct"];
  estimated_total_idr?: number;
  source?: "web" | "google_form" | "admin";
};

function makeLocalId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function stageLabel(stage: TrackingStage | undefined, lang: Locale): string {
  const found = TRACKING_STAGES.find((s) => s.key === stage) ?? TRACKING_STAGES[0];
  return `${found.step}. ${lang === "en" ? found.label_en : found.label_id}`;
}

function stageBadgeClass(stage: TrackingStage | undefined): string {
  if (stage === "ready") return "admin-status-badge is-live";
  if (stage === "qa") return "admin-status-badge is-qa";
  if (stage === "drafting") return "admin-status-badge is-warn";
  return "admin-status-badge";
}

function buildDeliveryLinks(input: {
  trackingCode: string;
  clientName: string;
  phone?: string;
  email?: string;
  productName: string;
  stage: TrackingStage;
  note?: string;
}) {
  const trackUrl = `${siteUrl}/track?code=${encodeURIComponent(input.trackingCode)}`;
  const text = buildClientDeliveryMessage({
    clientName: input.clientName,
    trackingCode: input.trackingCode,
    productName: input.productName,
    stage: input.stage,
    note: input.note,
    trackUrl,
  });
  const waPhone = normalizeClientPhoneForWa(input.phone || "");
  const waHref = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
  const emailSubject = `Hasil Pesanan ${input.productName} (${input.trackingCode}) - Arahin Karier`;
  const mailtoHref = input.email?.trim()
    ? `mailto:${encodeURIComponent(input.email.trim())}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(text)}`
    : "";
  return { trackUrl, text, waHref, mailtoHref, hasPhone: Boolean(waPhone) };
}

function StructuredIntakeDetail({
  entry,
  lang,
}: {
  entry: StoredCvIntake;
  lang: Locale;
}) {
  const d = (entry.data ?? {}) as Partial<CvIntakeData>;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const t = (id: string, en: string) => tr(lang, id, en);
  const validEdus = (Array.isArray(d.educations) ? d.educations : []).filter(
    (e) => str(e?.institution) || str(e?.major),
  );
  const validExps = (Array.isArray(d.experiences) ? d.experiences : []).filter(
    (e) => str(e?.role) || str(e?.company) || collectExperiencePoints(e).length > 0,
  );
  const validProjs = (Array.isArray(d.projects) ? d.projects : []).filter(
    (p) => str(p?.name) || str(p?.description),
  );
  const validOrgs = (Array.isArray(d.organizations) ? d.organizations : []).filter(
    (o) => str(o?.role) || str(o?.organization),
  );
  const attachments = Array.isArray(d.attachments) ? d.attachments : [];
  const cleanPhone = normalizeClientPhoneForWa(d.phone);

  return (
    <div className="admin-intake-sheet">
      <div className="admin-sheet-grid">
        <div className="admin-sheet-box">
          <h4>{t("A. Target & Konfigurasi CV", "A. Target & CV Setup")}</h4>
          <dl className="admin-dl">
            <div>
              <dt>{t("Posisi Target", "Target Role")}</dt>
              <dd>
                <strong>{d.targetRole || "-"}</strong>
                {d.altRole ? ` (Alt: ${d.altRole})` : ""}
              </dd>
            </div>
            <div>
              <dt>{t("Keperluan & Industri", "Purpose & Industry")}</dt>
              <dd>
                {d.purpose}
                {d.industry ? ` · ${d.industry}` : ""}
              </dd>
            </div>
            <div>
              <dt>{t("Format CV", "CV Format")}</dt>
              <dd>
                {d.cvLanguage} · {d.targetPages} · {d.includePhoto}
              </dd>
            </div>
            {d.deadline && (
              <div>
                <dt>{t("Deadline Klien", "Client Deadline")}</dt>
                <dd>{d.deadline}</dd>
              </div>
            )}
            {d.voucherCode && (
              <div>
                <dt>{t("Voucher & Estimasi", "Voucher & Estimate")}</dt>
                <dd>
                  <code>{d.voucherCode}</code>
                  {typeof d.estimatedTotalIdr === "number"
                    ? ` · ${formatRupiahCompact(d.estimatedTotalIdr, lang)}`
                    : ""}
                </dd>
              </div>
            )}
          </dl>
        </div>

        <div className="admin-sheet-box">
          <h4>{t("B. Identitas & Kontak Klien", "B. Client Identity & Contacts")}</h4>
          <dl className="admin-dl">
            <div>
              <dt>{t("Nama Lengkap", "Full Name")}</dt>
              <dd>
                <strong>{d.fullName}</strong>
                {d.headline ? <span className="admin-dl-sub"> ({d.headline})</span> : null}
              </dd>
            </div>
            <div>
              <dt>WhatsApp</dt>
              <dd>
                {cleanPhone ? (
                  <a
                    href={`https://wa.me/${cleanPhone}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="admin-inline-link"
                  >
                    {d.phone}
                  </a>
                ) : (
                  d.phone || "-"
                )}
              </dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>
                {d.email ? (
                  <a href={`mailto:${d.email}`} className="admin-inline-link">
                    {d.email}
                  </a>
                ) : (
                  "-"
                )}
              </dd>
            </div>
            <div>
              <dt>{t("Domisili", "City")}</dt>
              <dd>{d.domicile || "-"}</dd>
            </div>
            {(d.linkedinUrl || d.portfolioUrl || d.oldCvLink) && (
              <div>
                <dt>{t("Tautan / Berkas", "Links / Files")}</dt>
                <dd className="admin-link-chips">
                  {d.linkedinUrl && (
                    <a
                      href={d.linkedinUrl.startsWith("http") ? d.linkedinUrl : `https://${d.linkedinUrl}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="admin-mini-btn"
                    >
                      LinkedIn <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  )}
                  {d.portfolioUrl && (
                    <a
                      href={d.portfolioUrl.startsWith("http") ? d.portfolioUrl : `https://${d.portfolioUrl}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="admin-mini-btn"
                    >
                      Portofolio <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  )}
                  {d.oldCvLink && (
                    <a
                      href={d.oldCvLink.startsWith("http") ? d.oldCvLink : `https://${d.oldCvLink}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="admin-mini-btn"
                    >
                      CV Lama / Drive <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  )}
                </dd>
              </div>
            )}
          </dl>
        </div>
      </div>

      {(d.currentStatus || d.topStrengths || d.careerFocus || d.jobDescription) && (
        <div className="admin-sheet-box">
          <h4>{t("C. Ringkasan Profil & Syarat Lowongan", "C. Profile Summary & Job Spec")}</h4>
          <dl className="admin-dl">
            {d.currentStatus && (
              <div>
                <dt>{t("Status & Latar Belakang", "Background")}</dt>
                <dd>{d.currentStatus}</dd>
              </div>
            )}
            {d.topStrengths && (
              <div>
                <dt>{t("Keunggulan Utama", "Key Strengths")}</dt>
                <dd>{d.topStrengths}</dd>
              </div>
            )}
            {d.careerFocus && (
              <div>
                <dt>{t("Fokus Kontribusi", "Career Focus")}</dt>
                <dd>{d.careerFocus}</dd>
              </div>
            )}
            {d.jobDescription && (
              <div>
                <dt>{t("Syarat Lowongan", "Job Posting Notes")}</dt>
                <dd className="admin-pre-line">{d.jobDescription}</dd>
              </div>
            )}
          </dl>
        </div>
      )}

      {validEdus.length > 0 && (
        <div className="admin-sheet-box">
          <h4>{t("D. Pendidikan", "D. Education")} ({validEdus.length})</h4>
          <div className="admin-sheet-items">
            {validEdus.map((edu, i) => (
              <div key={i} className="admin-sheet-item">
                <div className="admin-sheet-item-head">
                  <strong>{edu.institution || "-"}</strong>
                  <span className="admin-muted">{edu.period}</span>
                </div>
                <p className="admin-sheet-item-sub">
                  {edu.major}
                  {edu.gpa ? ` · IPK/Nilai: ${edu.gpa}` : ""}
                </p>
                {(edu.focus || edu.achievements) && (
                  <p className="admin-sheet-item-body">
                    {[edu.focus, edu.achievements].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {validExps.length > 0 && (
        <div className="admin-sheet-box">
          <h4>{t("E. Pengalaman Kerja & Magang", "E. Experience")} ({validExps.length})</h4>
          <div className="admin-sheet-items">
            {validExps.map((exp, i) => {
              const pts = collectExperiencePoints(exp);
              return (
                <div key={i} className="admin-sheet-item">
                  <div className="admin-sheet-item-head">
                    <strong>
                      {exp.role || exp.kind} {exp.company ? `@ ${exp.company}` : ""}
                    </strong>
                    <span className="admin-muted">
                      {[exp.kind, exp.period].filter(Boolean).join(" · ")}
                    </span>
                  </div>
                  {pts.length > 0 && (
                    <ul className="admin-sheet-bullets">
                      {pts.map((pt, pIdx) => (
                        <li key={pIdx}>{pt}</li>
                      ))}
                    </ul>
                  )}
                  {exp.tools && (
                    <p className="admin-muted" style={{ margin: "0.25rem 0 0", fontSize: "0.75rem" }}>
                      Tools: {exp.tools}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {(validProjs.length > 0 || validOrgs.length > 0 || d.ambassadorProgram || d.achievements || d.publicationTitle) && (
        <div className="admin-sheet-grid">
          {validProjs.length > 0 && (
            <div className="admin-sheet-box">
              <h4>{t("F. Proyek & Portofolio", "F. Projects")}</h4>
              <div className="admin-sheet-items">
                {validProjs.map((proj, i) => (
                  <div key={i} className="admin-sheet-item">
                    <strong>{proj.name}</strong> {proj.role ? `(${proj.role})` : ""}
                    {proj.description && <p className="admin-sheet-item-body">{proj.description}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
          {validOrgs.length > 0 && (
            <div className="admin-sheet-box">
              <h4>{t("G. Organisasi & Kepanitiaan", "G. Organizations")}</h4>
              <div className="admin-sheet-items">
                {validOrgs.map((org, i) => (
                  <div key={i} className="admin-sheet-item">
                    <strong>{org.role}</strong> · {org.organization}
                    {org.duties && <p className="admin-sheet-item-body">{org.duties}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
          {(d.ambassadorProgram || d.achievements || d.publicationTitle) && (
            <div className="admin-sheet-box is-full">
              <h4>{t("H-J. Duta, Prestasi & Publikasi", "H-J. Ambassador, Awards & Publications")}</h4>
              <dl className="admin-dl">
                {d.ambassadorProgram && (
                  <div>
                    <dt>{t("Program Duta", "Ambassador")}</dt>
                    <dd>
                      {d.ambassadorProgram} {d.ambassadorYearLink ? `(${d.ambassadorYearLink})` : ""}{" "}
                      {d.ambassadorImpact}
                    </dd>
                  </div>
                )}
                {d.achievements && (
                  <div>
                    <dt>{t("Prestasi", "Awards")}</dt>
                    <dd className="admin-pre-line">{d.achievements}</dd>
                  </div>
                )}
                {d.publicationTitle && (
                  <div>
                    <dt>{t("Publikasi", "Publication")}</dt>
                    <dd>
                      {d.publicationTitle} · {d.publicationVenue} {d.publicationLink}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          )}
        </div>
      )}

      <div className="admin-sheet-grid">
        {(d.hardSkills || d.softwareTools || d.softSkills || d.languages || d.certifications) && (
          <div className="admin-sheet-box">
            <h4>{t("K-L. Keahlian, Bahasa & Sertifikasi", "K-L. Skills & Certifications")}</h4>
            <dl className="admin-dl">
              {d.hardSkills && (
                <div>
                  <dt>Hard Skills</dt>
                  <dd>{d.hardSkills}</dd>
                </div>
              )}
              {d.softwareTools && (
                <div>
                  <dt>Tools</dt>
                  <dd>{d.softwareTools}</dd>
                </div>
              )}
              {d.softSkills && (
                <div>
                  <dt>Soft Skills</dt>
                  <dd>{d.softSkills}</dd>
                </div>
              )}
              {d.languages && (
                <div>
                  <dt>{t("Bahasa", "Languages")}</dt>
                  <dd>{d.languages}</dd>
                </div>
              )}
              {d.certifications && (
                <div>
                  <dt>{t("Sertifikasi", "Certifications")}</dt>
                  <dd className="admin-pre-line">{d.certifications}</dd>
                </div>
              )}
            </dl>
          </div>
        )}

        <div className="admin-sheet-box">
          <h4>{t("M-N. Catatan Khusus & Lampiran", "M-N. Notes & Attachments")}</h4>
          <dl className="admin-dl">
            {d.references && (
              <div>
                <dt>{t("Referensi", "References")}</dt>
                <dd>{d.references}</dd>
              </div>
            )}
            <div>
              <dt>{t("Catatan Klien", "Client Notes")}</dt>
              <dd className="admin-pre-line">{d.specialNotes || "-"}</dd>
            </div>
            <div>
              <dt>{t("Rencana Lampiran WA", "Planned WA Attachments")}</dt>
              <dd>{attachments.length > 0 ? attachments.join(", ") : "-"}</dd>
            </div>
          </dl>
        </div>
      </div>

      <details className="admin-raw-wa-toggle">
        <summary>{t("Lihat teks format WA mentah (opsional)", "View raw WhatsApp text (optional)")}</summary>
        <pre>{entry.waSummary}</pre>
      </details>
    </div>
  );
}

type OrdersTab = "orders" | "intake" | "tracking" | "vouchers" | "impact" | "plans";

export function OrdersManager({
  lang,
  role,
  setupMode,
  recapLinks,
}: {
  lang: Locale;
  role: AdminRole;
  setupMode: boolean;
  recapLinks: AdminOrderRecapLinks;
}) {
  const [tab, setTab] = useState<OrdersTab>("orders");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "done">("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [intakeQuery, setIntakeQuery] = useState<string>("");
  const [trackingFilter, setTrackingFilter] = useState<"all" | "active" | "ready">("all");
  const [showAddTracking, setShowAddTracking] = useState(false);
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [impactRecords, setImpactRecords] = useState<ImpactRecord[]>([]);
  const [impactMetrics, setImpactMetrics] = useState<ImpactMetrics>({
    extra_helped_clients: 0,
    extra_documents: 0,
    interview_rate_note: "",
  });
  const [plans, setPlans] = useState<Plan[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [vouchers, setVouchers] = useState<PromoVoucher[]>(DEFAULT_PROMO_VOUCHERS);
  const [newVoucher, setNewVoucher] = useState({
    code: "",
    discount_type: "percent" as "percent" | "fixed",
    discount_value: 15,
    min_amount: 10000,
    max_uses: 100,
    applies_to: "all" as "all" | "plans" | "services",
    note_id: "",
  });
  const [trackingOrders, setTrackingOrders] = useState<AdminTrackingRow[]>(
    DEFAULT_PUBLIC_TRACKING_ORDERS,
  );
  const [intakeList, setIntakeList] = useState<StoredCvIntake[]>([]);
  const [newTracking, setNewTracking] = useState({
    tracking_code: "",
    client_name: "",
    product_name_id: "Paket CV + Surat Lamaran",
    stage: "queued" as TrackingStage,
    estimated_done_at: "1-2 hari kerja",
    note_id: "",
  });
  const [newImpact, setNewImpact] = useState({
    role_title: "",
    service_type: "cv" as "cv" | "bundle" | "review",
    docs_count: 1,
    outcome: "",
    helped_at: new Date().toISOString().slice(0, 10),
    published: true,
  });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const limit = 20;
  const t = (id: string, en: string) => tr(lang, id, en);

  const applyOrdersData = useCallback(
    (body: {
      orders?: AdminOrderRow[];
      ordersTotal?: number;
      impactRecords?: ImpactRecord[];
      impactMetrics?: ImpactMetrics;
      plans?: Plan[];
      templates?: Template[];
      vouchers?: PromoVoucher[];
      trackingOrders?: AdminTrackingRow[];
      intakeSubmissions?: StoredCvIntake[];
    }) => {
      if (setupMode) {
        const localBilling = loadLocalBilling();
        const mappedOrders: AdminOrderRow[] = localBilling.orders.map((o) => ({
          id: o.id,
          product: o.product,
          payment: o.payment,
          status: o.status,
          paid_at: o.paid_at,
          amount: o.amount,
          language: o.language,
          created_at: o.created_at ?? new Date().toISOString(),
          payment_reference: o.payment_reference,
          brief: o.brief,
        }));
        setOrders(mappedOrders);
        setOrdersTotal(mappedOrders.length);
        const localImpact = loadLocalImpact();
        setImpactRecords(localImpact.records);
        setImpactMetrics(localImpact.metrics);
        setPlans(
          loadLocalPlans(
            body.plans && body.plans.length > 0 ? body.plans : DEFAULT_EDITOR_PLANS,
          ),
        );
        setTemplates(
          loadLocalTemplates(
            body.templates && body.templates.length > 0
              ? body.templates
              : defaultTemplates,
          ),
        );
        const localIntakes = loadLocalIntakeSubmissions();
        const localTracks = loadLocalTrackingOrders(
          body.trackingOrders && body.trackingOrders.length > 0
            ? body.trackingOrders
            : DEFAULT_PUBLIC_TRACKING_ORDERS,
        );
        const intakeByCode = new Map(localIntakes.map((item) => [item.tracking_code, item]));
        setTrackingOrders(
          localTracks.map((trRow) => {
            const match = intakeByCode.get(trRow.tracking_code);
            return {
              ...trRow,
              client_name: match?.data.fullName || "",
              phone: match?.data.phone || "",
              email: match?.data.email || "",
              target_role: match?.data.targetRole || "",
              service_product: match?.data.serviceProduct,
              estimated_total_idr: match?.data.estimatedTotalIdr,
            };
          }),
        );
        setIntakeList(
          localIntakes.map((entry) => {
            const matchTr = localTracks.find((x) => x.tracking_code === entry.tracking_code);
            return {
              ...entry,
              stage: matchTr?.stage ?? entry.stage ?? "queued",
              estimated_done_at: matchTr?.estimated_done_at ?? entry.estimated_done_at,
              note_id: matchTr?.note_id ?? entry.note_id,
            };
          }),
        );
      } else {
        setOrders(body.orders ?? []);
        setOrdersTotal(body.ordersTotal ?? 0);
        setImpactRecords(body.impactRecords ?? []);
        if (body.impactMetrics) setImpactMetrics(body.impactMetrics);
        setPlans(body.plans ?? []);
        setTemplates(body.templates ?? []);
        setTrackingOrders(body.trackingOrders ?? []);
        setIntakeList(body.intakeSubmissions ?? []);
      }
      setVouchers(
        setupMode
          ? loadLocalVouchers(
              body.vouchers && body.vouchers.length > 0
                ? body.vouchers
                : DEFAULT_PROMO_VOUCHERS,
            )
          : (body.vouchers ?? DEFAULT_PROMO_VOUCHERS),
      );
    },
    [setupMode],
  );

  const buildOrdersUrl = useCallback(
    (extra?: Record<string, string>) => {
      const qs = new URLSearchParams({
        limit: String(limit),
        offset: String(offset),
      });
      if (extra) {
        for (const [k, v] of Object.entries(extra)) qs.set(k, v);
      }
      return `/api/admin/orders?${qs.toString()}`;
    },
    [offset],
  );

  const load = useCallback(async () => {
    const res = await fetch(buildOrdersUrl(), { cache: "no-store" });
    if (!res.ok) return;
    applyOrdersData(await res.json());
  }, [applyOrdersData, buildOrdersUrl]);

  useEffect(() => {
    let active = true;
    fetch(buildOrdersUrl(), { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (active && body) applyOrdersData(body);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [applyOrdersData, buildOrdersUrl]);

  async function runOp(payload: Record<string, unknown>, okMessage: string) {
    if (setupMode) {
      const op = String(payload.op || "");
      const targetId = typeof payload.id === "string" ? payload.id : "";
      if (op === "order-confirm" || op === "order-start" || op === "order-done") {
        const billing = loadLocalBilling();
        const now = new Date().toISOString();
        const nextOrders = billing.orders.map((row) => {
          if (row.id !== targetId) return row;
          if (op === "order-confirm") return { ...row, paid_at: row.paid_at ?? now };
          if (op === "order-start") return { ...row, status: "working" as const };
          return { ...row, status: "done" as const };
        });
        saveLocalBilling({ ...billing, orders: nextOrders });
        setOrders(
          nextOrders.map((o) => ({
            id: o.id,
            product: o.product,
            payment: o.payment,
            status: o.status,
            paid_at: o.paid_at,
            amount: o.amount,
            language: o.language,
            created_at: o.created_at ?? now,
            payment_reference: o.payment_reference,
            brief: o.brief,
          })),
        );
        setOrdersTotal(nextOrders.length);
        setStatus(`${okMessage} (Mode lokal)`);
        return;
      }
      if (op === "tracking-upsert") {
        const code = String(payload.tracking_code || "").toUpperCase();
        const nextStage = (payload.stage as TrackingStage) || "queued";
        const nowIso = new Date().toISOString();
        const existing = trackingOrders.find((r) => r.tracking_code === code);
        if (existing && !canTransitionTrackingStage(existing.stage, nextStage)) {
          setStatus(
            t(
              "Tahap hanya bisa maju atau mundur 1 langkah (misal Siap Dikirim -> Quality Check).",
              "Stage can only advance or roll back 1 step at a time.",
            ),
          );
          return;
        }
        const nextRow: AdminTrackingRow = {
          tracking_code: code,
          client_alias:
            (payload.client_name
              ? maskClientName(String(payload.client_name))
              : String(payload.client_alias || existing?.client_alias || "K***n")),
          client_name: String(payload.client_name || existing?.client_name || ""),
          phone: existing?.phone || "",
          email: existing?.email || "",
          target_role: existing?.target_role || "",
          service_product: existing?.service_product,
          estimated_total_idr: existing?.estimated_total_idr,
          product_name_id: String(payload.product_name_id || existing?.product_name_id || "Jasa CV ATS"),
          product_name_en: String(payload.product_name_en || payload.product_name_id || "ATS CV Service"),
          stage: nextStage,
          estimated_done_at: String(payload.estimated_done_at || "1-2 hari kerja"),
          note_id: String(payload.note_id || ""),
          note_en: String(payload.note_en || payload.note_id || ""),
          updated_at: nowIso,
        };
        const updated = existing
          ? trackingOrders.map((r) => (r.tracking_code === code ? nextRow : r))
          : [nextRow, ...trackingOrders];
        setTrackingOrders(updated);
        saveLocalTrackingOrders(updated);
        setIntakeList((prev) =>
          prev.map((item) =>
            item.tracking_code === code
              ? {
                  ...item,
                  stage: nextStage,
                  estimated_done_at: nextRow.estimated_done_at,
                  note_id: nextRow.note_id,
                }
              : item,
          ),
        );
        if (nextStage === "ready") {
          const localImpact = loadLocalImpact();
          const marker = `[${code}]`;
          if (!localImpact.records.some((r) => r.outcome.includes(marker))) {
            const created: ImpactRecord = {
              id: makeLocalId("imp"),
              role_title: nextRow.target_role || nextRow.product_name_id || "Jasa CV ATS",
              service_type: nextRow.service_product === "bundle" ? "bundle" : nextRow.service_product === "review" ? "review" : "cv",
              docs_count: nextRow.service_product === "bundle" ? 2 : 1,
              outcome: `Dokumen selesai & siap kirim ${marker}`,
              helped_at: nowIso.slice(0, 10),
              published: true,
            };
            const nextRecords = [created, ...localImpact.records];
            saveLocalImpact({ ...localImpact, records: nextRecords });
            setImpactRecords(nextRecords);
          }
        }
        setStatus(`${okMessage} (Mode lokal)`);
        return;
      }
      if (op === "impact-sync-completed") {
        const localImpact = loadLocalImpact();
        const nextRecords = [...localImpact.records];
        let added = 0;
        for (const trRow of trackingOrders.filter((r) => r.stage === "ready")) {
          const marker = `[${trRow.tracking_code}]`;
          if (!nextRecords.some((r) => r.outcome.includes(marker))) {
            nextRecords.unshift({
              id: makeLocalId("imp"),
              role_title: trRow.target_role || trRow.product_name_id || "Jasa CV ATS",
              service_type: trRow.service_product === "bundle" ? "bundle" : trRow.service_product === "review" ? "review" : "cv",
              docs_count: trRow.service_product === "bundle" ? 2 : 1,
              outcome: `Dokumen selesai & siap kirim ${marker}`,
              helped_at: (trRow.updated_at || new Date().toISOString()).slice(0, 10),
              published: true,
            });
            added += 1;
          }
        }
        saveLocalImpact({ ...localImpact, records: nextRecords });
        setImpactRecords(nextRecords);
        setStatus(
          t(
            `Sinkronisasi selesai: ${added} pesanan selesai ditambahkan ke Catatan Dampak.`,
            `Synced ${added} completed orders into Impact Log.`,
          ),
        );
        return;
      }
      if (op === "impact-metrics") {
        const nextMetrics = payload.data as ImpactMetrics;
        const current = loadLocalImpact();
        saveLocalImpact({ ...current, metrics: nextMetrics });
        setImpactMetrics(nextMetrics);
        setStatus(`${okMessage} (Mode lokal)`);
        return;
      }
      if (op === "impact-create") {
        const raw = payload.data as Omit<ImpactRecord, "id">;
        const created: ImpactRecord = {
          ...raw,
          id: makeLocalId("imp"),
        };
        const current = loadLocalImpact();
        const nextRecords = [created, ...current.records];
        saveLocalImpact({ ...current, records: nextRecords });
        setImpactRecords(nextRecords);
        setStatus(`${okMessage} (Mode lokal)`);
        return;
      }
      if (op === "impact-delete") {
        const current = loadLocalImpact();
        const nextRecords = current.records.filter((r) => r.id !== targetId);
        saveLocalImpact({ ...current, records: nextRecords });
        setImpactRecords(nextRecords);
        setStatus(`${okMessage} (Mode lokal)`);
        return;
      }
      if (op === "template-save") {
        const tpl = payload.data as Template;
        const next = templates.map((row) =>
          row.slug === tpl.slug && row.version === tpl.version ? tpl : row,
        );
        setTemplates(next);
        saveLocalTemplates(next);
        setStatus(`${okMessage} (Mode lokal)`);
        return;
      }
      return;
    }

    setBusy(true);
    setStatus("");
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        setStatus(
          errBody.error === "INVALID_STAGE_TRANSITION"
            ? t(
                "Tahap hanya bisa maju atau mundur 1 langkah (misal Siap Dikirim -> Quality Check).",
                "Stage can only advance or roll back 1 step at a time.",
              )
            : `${t("Gagal menyimpan perubahan.", "Failed to save changes.")}${errBody.error ? ` (${errBody.error})` : ""}`,
        );
      } else {
        setStatus(okMessage);
        await load();
      }
    } catch {
      setStatus(
        t(
          "Gagal terhubung ke server. Periksa internet lalu coba lagi.",
          "Failed to reach server. Check your connection and retry.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  function updateTrackingStageQuick(row: AdminTrackingRow, nextStage: TrackingStage) {
    if (row.stage === nextStage) return;
    if (!canTransitionTrackingStage(row.stage, nextStage)) {
      setStatus(
        t(
          "Untuk mundur dari Siap Dikirim, turunkan bertahap 1 langkah dulu (misal ke Quality Check).",
          "To step back from Ready, move 1 stage at a time (e.g. to Quality Check).",
        ),
      );
      return;
    }
    const defaultNotes: Record<TrackingStage, string> = {
      queued: "Pesanan tercatat dan menunggu verifikasi data.",
      drafting: "Tim sedang menyusun struktur CV ATS & kata kunci lowongan.",
      qa: "Draf selesai disusun, sedang tahap Quality Check akhir.",
      ready: "Dokumen PDF final sudah selesai dan siap dikirim ke klien.",
    };
    const nextNote = row.note_id.trim() || defaultNotes[nextStage];
    const nextEst = nextStage === "ready" ? "Selesai" : row.estimated_done_at || "1-2 hari kerja";
    void runOp(
      {
        op: "tracking-upsert",
        tracking_code: row.tracking_code,
        client_alias: row.client_alias,
        client_name: row.client_name || "",
        product_name_id: row.product_name_id,
        product_name_en: row.product_name_en || row.product_name_id,
        stage: nextStage,
        estimated_done_at: nextEst,
        note_id: nextNote,
        note_en: nextNote,
      },
      nextStage === "ready"
        ? t(
            `Pesanan ${row.tracking_code} ditandai Siap Kirim / Selesai & otomatis masuk Catatan Dampak. Klik "Kirim ke WA Klien"!`,
            `Order ${row.tracking_code} marked Ready & synced to Impact Log. Ready to send via WhatsApp!`,
          )
        : t(
            `Status ${row.tracking_code} diperbarui ke ${stageLabel(nextStage, lang)} & live di /track.`,
            `Status for ${row.tracking_code} updated to ${stageLabel(nextStage, lang)} & live on /track.`,
          ),
    );
  }

  const totalUnifiedOrders = trackingOrders.length + ordersTotal;
  const activeUnifiedCount =
    trackingOrders.filter((r) => r.stage !== "ready").length +
    orders.filter((o) => o.status !== "done").length;
  const doneUnifiedCount =
    trackingOrders.filter((r) => r.stage === "ready").length +
    orders.filter((o) => o.status === "done").length;

  const filteredTrackingForUnified = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trackingOrders.filter((row) => {
      if (statusFilter === "active" && row.stage === "ready") return false;
      if (statusFilter === "done" && row.stage !== "ready") return false;
      if (!q) return true;
      return (
        row.tracking_code.toLowerCase().includes(q) ||
        (row.client_name || "").toLowerCase().includes(q) ||
        row.client_alias.toLowerCase().includes(q) ||
        (row.target_role || "").toLowerCase().includes(q) ||
        row.product_name_id.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, statusFilter, trackingOrders]);

  const filteredWorkspaceOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((row) => {
      if (statusFilter === "active" && row.status === "done") return false;
      if (statusFilter === "done" && row.status !== "done") return false;
      if (!q) return true;
      return (
        row.id.toLowerCase().includes(q) ||
        row.product.toLowerCase().includes(q) ||
        row.payment_reference.toLowerCase().includes(q) ||
        row.brief.toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery, statusFilter]);

  const filteredIntakes = useMemo(() => {
    const q = intakeQuery.trim().toLowerCase();
    if (!q) return intakeList;
    return intakeList.filter(
      (entry) =>
        entry.tracking_code.toLowerCase().includes(q) ||
        entry.data.fullName.toLowerCase().includes(q) ||
        entry.data.targetRole.toLowerCase().includes(q) ||
        entry.data.phone.toLowerCase().includes(q),
    );
  }, [intakeList, intakeQuery]);

  const filteredTrackingTab = useMemo(() => {
    return trackingOrders.filter((row) => {
      if (trackingFilter === "active") return row.stage !== "ready";
      if (trackingFilter === "ready") return row.stage === "ready";
      return true;
    });
  }, [trackingFilter, trackingOrders]);

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <h1>{t("Pesanan & Catatan Dampak", "Orders & Impact")}</h1>
          <p className="admin-page-sub">
            {t(
              "Semua pesanan Form CV, Lacak Publik (/track), Editor CV, dan Catatan Dampak otomatis tersinkronisasi.",
              "CV Form orders, Public Tracking (/track), CV Editor, and Impact Log stay automatically synced.",
            )}
          </p>
        </div>
        <button
          type="button"
          className="admin-mini-btn"
          disabled={busy}
          onClick={() => void load()}
        >
          <RefreshCw size={13} aria-hidden="true" />
          <span>{t("Muat ulang", "Refresh")}</span>
        </button>
      </div>

      {status && (
        <div className="admin-setup-banner is-ok" role="status">
          {status}
        </div>
      )}

      <div className="admin-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "orders"}
          className={tab === "orders" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => setTab("orders")}
        >
          {t("Semua Pesanan", "All Orders")} ({totalUnifiedOrders})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "intake"}
          className={tab === "intake" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => {
            if (setupMode) {
              setIntakeList(loadLocalIntakeSubmissions());
            } else {
              void load();
            }
            setTab("intake");
          }}
        >
          {t("Form Data CV (A-N)", "CV Intake Forms")} ({intakeList.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "tracking"}
          className={tab === "tracking" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => setTab("tracking")}
        >
          {t("Lacak Publik (/track)", "Public Tracking")} ({trackingOrders.length})
        </button>
        {canManagePricing(role) && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "vouchers"}
            className={tab === "vouchers" ? "admin-tab-btn is-active" : "admin-tab-btn"}
            onClick={() => setTab("vouchers")}
          >
            {t("Voucher Promo", "Promo Vouchers")} ({vouchers.length})
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={tab === "impact"}
          className={tab === "impact" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => setTab("impact")}
        >
          {t("Catatan Dampak", "Impact Log")} ({impactRecords.length})
        </button>
        {canManagePricing(role) && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "plans"}
            className={tab === "plans" ? "admin-tab-btn is-active" : "admin-tab-btn"}
            onClick={() => setTab("plans")}
          >
            {t("Template & Paket Langganan", "Templates & Plans")}
          </button>
        )}
      </div>

      {/* TAB 1: UNIFIED ORDERS QUEUE */}
      {tab === "orders" && (
        <>
          <section className="admin-card">
            <div className="admin-card-head">
              <div>
                <h2>{t("Antrean Pesanan Aktif & Selesai", "Unified Order Queue")}</h2>
                <p className="admin-page-sub" style={{ margin: "0.15rem 0 0" }}>
                  {activeUnifiedCount} {t("aktif diproses", "active")} · {doneUnifiedCount}{" "}
                  {t("siap kirim / selesai", "ready / done")}
                </p>
              </div>
              <div className="admin-row-actions">
                <input
                  type="search"
                  aria-label={t("Cari pesanan", "Search orders")}
                  placeholder={t("Cari nama, kode, posisi...", "Search name, code, role...")}
                  value={searchQuery}
                  onChange={(e) => {
                    setOffset(0);
                    setSearchQuery(e.target.value);
                  }}
                  style={{
                    width: 210,
                    minHeight: 32,
                    padding: "0.28rem 0.6rem",
                    fontSize: "0.78rem",
                  }}
                />
                {(
                  [
                    ["all", `${t("Semua", "All")} (${totalUnifiedOrders})`],
                    ["active", `${t("Aktif", "Active")} (${activeUnifiedCount})`],
                    ["done", `${t("Selesai", "Done")} (${doneUnifiedCount})`],
                  ] as const
                ).map(([st, label]) => (
                  <button
                    key={st}
                    type="button"
                    className={
                      statusFilter === st
                        ? "admin-mini-btn is-primary"
                        : "admin-mini-btn"
                    }
                    onClick={() => setStatusFilter(st)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTrackingForUnified.length === 0 && filteredWorkspaceOrders.length === 0 ? (
              <p className="admin-page-sub">
                {t("Belum ada pesanan pada filter ini.", "No orders in this filter.")}
              </p>
            ) : (
              <div className="admin-vertical-stack">
                {filteredTrackingForUnified.map((row) => {
                  const hasIntakeData = intakeList.some(
                    (item) => item.tracking_code === row.tracking_code,
                  );
                  const displayName = row.client_name || row.client_alias;
                  const delivery = buildDeliveryLinks({
                    trackingCode: row.tracking_code,
                    clientName: row.client_name || "Kak",
                    phone: row.phone,
                    email: row.email,
                    productName: row.product_name_id,
                    stage: row.stage,
                    note: row.note_id,
                  });
                  const canSendNow = row.stage === "qa" || row.stage === "ready";
                  return (
                    <article key={row.tracking_code} className="admin-order-row-card">
                      <div className="admin-order-row-top">
                        <div className="admin-order-row-title">
                          <span className="admin-code-pill">{row.tracking_code}</span>
                          <strong>{displayName}</strong>
                          {row.client_name && (
                            <span className="admin-muted" style={{ fontSize: "0.74rem" }}>
                              ({t("publik:", "public:")} {row.client_alias})
                            </span>
                          )}
                          <span className={stageBadgeClass(row.stage)}>
                            {stageLabel(row.stage, lang)}
                          </span>
                        </div>
                        <div className="admin-order-row-meta">
                          <span>{row.product_name_id}</span>
                          {row.target_role && <span>· {row.target_role}</span>}
                          {typeof row.estimated_total_idr === "number" && row.estimated_total_idr > 0 && (
                            <span>· {formatRupiahCompact(row.estimated_total_idr, lang)}</span>
                          )}
                          <span>· Est: {row.estimated_done_at || "1-2 hari kerja"}</span>
                        </div>
                      </div>

                      <div className="admin-stage-bar" role="group" aria-label={t("Ubah status cepat", "Quick status change")}>
                        {TRACKING_STAGES.map((st) => {
                          const isCurrent = row.stage === st.key;
                          const allowed = canTransitionTrackingStage(row.stage, st.key);
                          return (
                            <button
                              key={st.key}
                              type="button"
                              disabled={busy || isCurrent || !allowed}
                              className={`admin-stage-pill${isCurrent ? " is-current" : ""}${st.key === "ready" ? " is-final" : ""}`}
                              onClick={() => updateTrackingStageQuick(row, st.key)}
                            >
                              {isCurrent && <Check size={12} aria-hidden="true" />}
                              <span>
                                {st.step}. {t(st.label_id, st.label_en)}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="admin-order-row-actions">
                        {hasIntakeData && (
                          <Link
                            href={`/?view=docs&intake=${encodeURIComponent(row.tracking_code)}`}
                            className="admin-mini-btn is-primary"
                          >
                            <FileEdit size={12} aria-hidden="true" />
                            <span>{t("Buka / Buat CV di Editor", "Open in CV Editor")}</span>
                          </Link>
                        )}
                        <a
                          href={delivery.waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={
                            canSendNow
                              ? "admin-mini-btn is-send"
                              : "admin-mini-btn"
                          }
                        >
                          {canSendNow ? (
                            <Send size={12} aria-hidden="true" />
                          ) : (
                            <MessageCircle size={12} aria-hidden="true" />
                          )}
                          <span>
                            {row.stage === "ready"
                              ? t("Kirim Hasil ke WA Klien", "Send Result via WA")
                              : row.stage === "qa"
                                ? t("Kabari Hampir Selesai (WA)", "Notify Almost Done (WA)")
                                : t("Chat WA Klien", "Chat Client WA")}
                          </span>
                        </a>
                        {canSendNow && delivery.mailtoHref && (
                          <a href={delivery.mailtoHref} className="admin-mini-btn">
                            <Mail size={12} aria-hidden="true" />
                            <span>{t("Kirim Email", "Send Email")}</span>
                          </a>
                        )}
                        {canSendNow && (
                          <button
                            type="button"
                            className="admin-mini-btn"
                            onClick={() => {
                              void navigator.clipboard?.writeText(delivery.text).catch(() => {});
                              setStatus(
                                t(
                                  `Pesan pengiriman untuk ${displayName} (${row.tracking_code}) disalin.`,
                                  `Delivery message for ${displayName} copied.`,
                                ),
                              );
                            }}
                          >
                            <Copy size={12} aria-hidden="true" />
                            <span>{t("Salin Pesan", "Copy Message")}</span>
                          </button>
                        )}
                        <a
                          href={`/track?code=${encodeURIComponent(row.tracking_code)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="admin-mini-btn"
                        >
                          <span>{t("Cek /track", "View /track")}</span>
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {filteredWorkspaceOrders.length > 0 && (
            <section className="admin-card">
              <div className="admin-card-head">
                <h2>{t("Pesanan Langganan & Checkout Aplikasi", "Workspace & Subscription Orders")}</h2>
                <a
                  href={buildOrdersUrl({ format: "csv" })}
                  className="admin-mini-btn"
                  download="arahin-orders.csv"
                >
                  {t("Export CSV", "Export CSV")}
                </a>
              </div>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{t("Tanggal", "Date")}</th>
                      <th>{t("Produk", "Product")}</th>
                      <th>{t("Nominal", "Amount")}</th>
                      <th>{t("Bayar", "Payment")}</th>
                      <th>Status</th>
                      <th>{t("Aksi", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredWorkspaceOrders.map((order) => (
                      <tr key={order.id}>
                        <td>{new Date(order.created_at).toLocaleDateString("id-ID")}</td>
                        <td>
                          <strong>{order.product.toUpperCase()}</strong> ({order.language})
                        </td>
                        <td>{formatRupiahCompact(order.amount, lang)}</td>
                        <td>
                          <span
                            className={
                              order.paid_at
                                ? "admin-status-badge is-live"
                                : "admin-status-badge is-warn"
                            }
                          >
                            {order.paid_at
                              ? t("Lunas", "Paid")
                              : `${order.payment} · ${t("Menunggu", "Pending")}`}
                          </span>
                        </td>
                        <td>
                          <span className={`admin-status-badge is-${order.status}`}>
                            {order.status}
                          </span>
                        </td>
                        <td>
                          <div className="admin-row-actions">
                            {!order.paid_at &&
                              order.payment === "manual" &&
                              canConfirmPayment(role) && (
                                <button
                                  type="button"
                                  className="admin-mini-btn is-primary"
                                  disabled={busy}
                                  onClick={() =>
                                    void runOp(
                                      { op: "order-confirm", id: order.id },
                                      t("Pembayaran dikonfirmasi.", "Payment confirmed."),
                                    )
                                  }
                                >
                                  {t("Konfirmasi bayar", "Confirm payment")}
                                </button>
                              )}
                            {order.status === "received" && (
                              <button
                                type="button"
                                className="admin-mini-btn"
                                disabled={busy}
                                onClick={() =>
                                  void runOp(
                                    { op: "order-start", id: order.id },
                                    t("Status diubah ke working.", "Marked as working."),
                                  )
                                }
                              >
                                {t("Kerjakan", "Start")}
                              </button>
                            )}
                            {order.status !== "done" && (
                              <button
                                type="button"
                                className="admin-mini-btn"
                                disabled={busy}
                                onClick={() =>
                                  void runOp(
                                    { op: "order-done", id: order.id },
                                    t("Pesanan selesai & masuk Catatan Dampak.", "Marked done & synced to Impact."),
                                  )
                                }
                              >
                                {t("Selesai", "Done")}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {ordersTotal > limit && (
                <div className="admin-actions-row">
                  <button
                    type="button"
                    className="admin-mini-btn"
                    disabled={offset === 0}
                    onClick={() => setOffset(Math.max(0, offset - limit))}
                  >
                    {t("Sebelumnya", "Previous")}
                  </button>
                  <button
                    type="button"
                    className="admin-mini-btn"
                    disabled={offset + limit >= ordersTotal}
                    onClick={() => setOffset(offset + limit)}
                  >
                    {t("Berikutnya", "Next")}
                  </button>
                </div>
              )}
            </section>
          )}

          <OrderRecapLinksCard
            lang={lang}
            role={role}
            setupMode={setupMode}
            links={recapLinks}
          />
        </>
      )}

      {/* TAB 2: STRUCTURED FORM DATA CV (GOOGLE SHEETS MOVED BELOW LIST) */}
      {tab === "intake" && (
        <>
          <section className="admin-card">
            <div className="admin-card-head">
              <div>
                <h2>{t("Respon Form Data CV (A-N)", "Submitted CV Intake Forms (A-N)")}</h2>
                <p className="admin-page-sub" style={{ margin: "0.15rem 0 0" }}>
                  {t(
                    "Ditampilkan dalam bentuk lembar data terstruktur agar mudah dibaca, plus 1-klik buka di Editor CV.",
                    "Displayed as structured data sheets with 1-click import into the CV Editor.",
                  )}
                </p>
              </div>
              <div className="admin-row-actions">
                <input
                  type="search"
                  aria-label={t("Cari respon klien", "Search submissions")}
                  placeholder={t("Cari nama, kode, posisi...", "Search name, code, role...")}
                  value={intakeQuery}
                  onChange={(e) => setIntakeQuery(e.target.value)}
                  style={{
                    width: 200,
                    minHeight: 32,
                    padding: "0.28rem 0.6rem",
                    fontSize: "0.78rem",
                  }}
                />
                {!setupMode && intakeList.some((entry) => !entry.sheetSynced) && (
                  <button
                    type="button"
                    className="admin-mini-btn is-primary"
                    disabled={busy}
                    onClick={() =>
                      void runOp(
                        { op: "intake-resync" },
                        t(
                          "Sinkronisasi ulang antrean Google Sheet selesai dijalankan.",
                          "Pending Google Sheet outbox retry completed.",
                        ),
                      )
                    }
                  >
                    {t("Sync Sheet Tertunda", "Retry Sheet Sync")}
                  </button>
                )}
                <a href="/order-form" target="_blank" rel="noopener noreferrer" className="admin-mini-btn">
                  {t("Form /order-form", "Open /order-form")}
                </a>
              </div>
            </div>

            {filteredIntakes.length === 0 ? (
              <p className="admin-page-sub">
                {t(
                  "Belum ada kiriman Form Data CV yang cocok.",
                  "No matching CV intake submissions yet.",
                )}
              </p>
            ) : (
              <div className="admin-vertical-stack">
                {filteredIntakes.map((entry) => {
                  const currentStage = entry.stage ?? "queued";
                  const productLabel =
                    (entry.data?.serviceProduct &&
                      SERVICE_PRODUCT_LABELS[entry.data.serviceProduct]?.id) ||
                    "Jasa CV ATS";
                  const delivery = buildDeliveryLinks({
                    trackingCode: entry.tracking_code,
                    clientName: entry.data?.fullName || "Klien",
                    phone: entry.data?.phone || "",
                    email: entry.data?.email || "",
                    productName: productLabel,
                    stage: currentStage,
                    note: entry.note_id,
                  });
                  const canSendNow = currentStage === "qa" || currentStage === "ready";
                  return (
                    <article key={entry.tracking_code} className="admin-list-card">
                      <div className="admin-card-head" style={{ marginBottom: "0.55rem" }}>
                        <div>
                          <div className="admin-order-row-title">
                            <span className="admin-code-pill">{entry.tracking_code}</span>
                            <strong>{entry.data?.fullName || "Klien"}</strong>
                            <span className={stageBadgeClass(currentStage)}>
                              {stageLabel(currentStage, lang)}
                            </span>
                          </div>
                          <p className="admin-muted" style={{ margin: "0.22rem 0 0" }}>
                            {productLabel} ·{" "}
                            <strong>{entry.data?.targetRole || "-"}</strong> · {entry.data?.phone || "-"} ·{" "}
                            {new Date(entry.created_at).toLocaleDateString("id-ID")} ·{" "}
                            {entry.sheetSynced
                              ? t("Sinkron Sheet OK", "Sheet Synced")
                              : setupMode
                                ? t("Mode lokal", "Local mode")
                                : t("Tersimpan di DB", "Saved in DB")}
                          </p>
                        </div>
                        <div className="admin-row-actions">
                          <Link
                            href={`/?view=docs&intake=${encodeURIComponent(entry.tracking_code)}`}
                            className="admin-mini-btn is-primary"
                          >
                            <FileEdit size={12} aria-hidden="true" />
                            <span>{t("Buat / Buka CV", "Open in Editor")}</span>
                          </Link>
                          <a
                            href={delivery.waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={canSendNow ? "admin-mini-btn is-send" : "admin-mini-btn"}
                          >
                            {canSendNow ? (
                              <Send size={12} aria-hidden="true" />
                            ) : (
                              <MessageCircle size={12} aria-hidden="true" />
                            )}
                            <span>
                              {currentStage === "ready"
                                ? t("Kirim Hasil (WA)", "Send Result (WA)")
                                : t("Chat WA", "Chat WA")}
                            </span>
                          </a>
                          <button
                            type="button"
                            className="admin-mini-btn"
                            onClick={() => {
                              void navigator.clipboard
                                ?.writeText(entry.waSummary)
                                .catch(() => {});
                              setStatus(
                                t(
                                  `Ringkasan teks WA untuk ${entry.data.fullName} disalin.`,
                                  `WhatsApp text for ${entry.data.fullName} copied.`,
                                ),
                              );
                            }}
                          >
                            <Copy size={12} aria-hidden="true" />
                            <span>{t("Salin WA", "Copy WA")}</span>
                          </button>
                          {!setupMode && !entry.sheetSynced && (
                            <button
                              type="button"
                              className="admin-mini-btn"
                              disabled={busy}
                              onClick={() =>
                                void runOp(
                                  { op: "intake-resync", tracking_code: entry.tracking_code },
                                  t(
                                    `Sync ulang Google Sheet untuk ${entry.tracking_code} dijalankan.`,
                                    `Retried Google Sheet sync for ${entry.tracking_code}.`,
                                  ),
                                )
                              }
                            >
                              {t("Sync Sheet", "Sync Sheet")}
                            </button>
                          )}
                          {!setupMode && (
                            <button
                              type="button"
                              className="admin-mini-btn is-danger"
                              disabled={busy}
                              onClick={() => {
                                if (
                                  !window.confirm(
                                    t(
                                      `Hapus data form ${entry.tracking_code} (${entry.data.fullName}) secara permanen?`,
                                      `Permanently delete intake ${entry.tracking_code} (${entry.data.fullName})?`,
                                    ),
                                  )
                                ) {
                                  return;
                                }
                                void runOp(
                                  { op: "intake-delete", tracking_code: entry.tracking_code },
                                  t(
                                    `Data form ${entry.tracking_code} dihapus dari database.`,
                                    `Intake ${entry.tracking_code} deleted from database.`,
                                  ),
                                );
                              }}
                            >
                              {t("Hapus", "Delete")}
                            </button>
                          )}
                        </div>
                      </div>

                      <details className="admin-intake-details">
                        <summary>
                          <ChevronDown size={14} aria-hidden="true" />
                          <span>{t("Lihat data lengkap terstruktur (A-N)", "View structured A-N data")}</span>
                        </summary>
                        <StructuredIntakeDetail entry={entry} lang={lang} />
                      </details>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Google Sheets & Form Integration Card placed BELOW Form Data list */}
          <OrderRecapLinksCard
            lang={lang}
            role={role}
            setupMode={setupMode}
            links={recapLinks}
          />
        </>
      )}

      {/* TAB 3: PUBLIC TRACKING (VERTICAL READABLE LIST FIRST, MANUAL ADD COLLAPSIBLE) */}
      {tab === "tracking" && (
        <>
          <section className="admin-card">
            <div className="admin-card-head">
              <div>
                <h2>{t("Daftar Progres Pesanan di /track", "Active Public Tracking Entries")}</h2>
                <p className="admin-page-sub" style={{ margin: "0.15rem 0 0" }}>
                  {t(
                    "Klik tahap untuk update status langsung. Saat status Siap Dikirim, tombol kirim ke WA/Email klien & sinkron Catatan Dampak otomatis aktif.",
                    "Click a stage to update status live. Setting Ready to Deliver enables instant WhatsApp/Email delivery & syncs Impact Log.",
                  )}
                </p>
              </div>
              <div className="admin-row-actions">
                {(
                  [
                    ["all", `${t("Semua", "All")} (${trackingOrders.length})`],
                    [
                      "active",
                      `${t("Diproses", "In Progress")} (${trackingOrders.filter((r) => r.stage !== "ready").length})`,
                    ],
                    [
                      "ready",
                      `${t("Siap Kirim / Selesai", "Ready / Done")} (${trackingOrders.filter((r) => r.stage === "ready").length})`,
                    ],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={
                      trackingFilter === key
                        ? "admin-mini-btn is-primary"
                        : "admin-mini-btn"
                    }
                    onClick={() => setTrackingFilter(key)}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  className="admin-mini-btn"
                  onClick={() => setShowAddTracking((v) => !v)}
                >
                  <Plus size={13} aria-hidden="true" />
                  <span>
                    {showAddTracking
                      ? t("Tutup Form Manual", "Hide Manual Form")
                      : t("Tambah Kode Manual", "Add Manual Code")}
                  </span>
                </button>
              </div>
            </div>

            {showAddTracking && (
              <div className="admin-list-card" style={{ marginBottom: "0.95rem", background: "#f8fbf9" }}>
                <h3 style={{ margin: "0 0 0.65rem", fontSize: "0.86rem" }}>
                  {t("Tambah Kode Lacak Manual", "Add Manual Tracking Entry")}
                </h3>
                <div className="admin-form-grid">
                  <div className="admin-field">
                    <label>{t("Kode Order Publik", "Public Order Code")}</label>
                    <input
                      value={newTracking.tracking_code}
                      placeholder="AK-2026-004"
                      maxLength={24}
                      onChange={(e) =>
                        setNewTracking({
                          ...newTracking,
                          tracking_code: e.target.value
                            .toUpperCase()
                            .replace(/[^A-Z0-9-]/g, ""),
                        })
                      }
                    />
                  </div>
                  <div className="admin-field">
                    <label>{t("Nama Klien (Otomatis Disamarkan)", "Client Name (Auto-Masked)")}</label>
                    <input
                      value={newTracking.client_name}
                      placeholder={t("Contoh: Budi Santoso", "e.g. Budi Santoso")}
                      onChange={(e) =>
                        setNewTracking({ ...newTracking, client_name: e.target.value })
                      }
                    />
                  </div>
                  <div className="admin-field">
                    <label>{t("Paket Layanan", "Service Package")}</label>
                    <input
                      value={newTracking.product_name_id}
                      onChange={(e) =>
                        setNewTracking({ ...newTracking, product_name_id: e.target.value })
                      }
                    />
                  </div>
                  <div className="admin-field">
                    <label>{t("Tahap Progres", "Progress Stage")}</label>
                    <select
                      value={newTracking.stage}
                      onChange={(e) =>
                        setNewTracking({
                          ...newTracking,
                          stage: e.target.value as TrackingStage,
                        })
                      }
                    >
                      {TRACKING_STAGES.map((st) => (
                        <option key={st.key} value={st.key}>
                          {st.step}. {t(st.label_id, st.label_en)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="admin-field">
                    <label>{t("Estimasi Selesai", "Estimated Completion")}</label>
                    <input
                      value={newTracking.estimated_done_at}
                      onChange={(e) =>
                        setNewTracking({
                          ...newTracking,
                          estimated_done_at: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="admin-field">
                    <label>{t("Catatan Progres Publik", "Public Progress Note")}</label>
                    <input
                      value={newTracking.note_id}
                      placeholder={t("Misal: Sedang penyusunan kata kunci ATS", "e.g. Drafting ATS keywords")}
                      onChange={(e) =>
                        setNewTracking({ ...newTracking, note_id: e.target.value })
                      }
                    />
                  </div>
                </div>
                <div className="admin-actions-row">
                  <button
                    type="button"
                    className="admin-mini-btn is-primary"
                    disabled={busy || newTracking.tracking_code.trim().length < 4}
                    onClick={() => {
                      const trackingCode = newTracking.tracking_code.trim().toUpperCase();
                      const productName =
                        newTracking.product_name_id.trim() || "Jasa CV ATS";
                      const note = newTracking.note_id.trim();
                      const est = newTracking.estimated_done_at.trim() || "1-2 hari kerja";
                      void runOp(
                        {
                          op: "tracking-upsert",
                          tracking_code: trackingCode,
                          client_name: newTracking.client_name.trim(),
                          product_name_id: productName,
                          product_name_en: productName,
                          stage: newTracking.stage,
                          estimated_done_at: est,
                          note_id: note,
                          note_en: note,
                        },
                        t(
                          `Kode lacak ${trackingCode} tersimpan & live di /track.`,
                          `Tracking code ${trackingCode} saved & live on /track.`,
                        ),
                      );
                      setNewTracking({
                        ...newTracking,
                        tracking_code: "",
                        client_name: "",
                        note_id: "",
                      });
                      setShowAddTracking(false);
                    }}
                  >
                    {t("Simpan Kode Lacak", "Save Tracking Code")}
                  </button>
                </div>
              </div>
            )}

            {filteredTrackingTab.length === 0 ? (
              <p className="admin-page-sub">
                {t("Belum ada data lacak pada filter ini.", "No tracking entries in this filter.")}
              </p>
            ) : (
              <div className="admin-vertical-stack">
                {filteredTrackingTab.map((row) => {
                  const fullIdx = trackingOrders.findIndex(
                    (item) => item.tracking_code === row.tracking_code,
                  );
                  const displayName = row.client_name || row.client_alias;
                  const delivery = buildDeliveryLinks({
                    trackingCode: row.tracking_code,
                    clientName: row.client_name || "Kak",
                    phone: row.phone,
                    email: row.email,
                    productName: row.product_name_id,
                    stage: row.stage,
                    note: row.note_id,
                  });
                  const hasIntakeData = intakeList.some(
                    (item) => item.tracking_code === row.tracking_code,
                  );
                  return (
                    <article key={row.tracking_code} className="admin-track-card">
                      <div className="admin-track-card-head">
                        <div className="admin-order-row-title">
                          <span className="admin-code-pill">{row.tracking_code}</span>
                          <strong>{displayName}</strong>
                          {row.client_name && (
                            <span className="admin-muted" style={{ fontSize: "0.74rem" }}>
                              ({t("publik:", "public:")} {row.client_alias})
                            </span>
                          )}
                          <span className={stageBadgeClass(row.stage)}>
                            {stageLabel(row.stage, lang)}
                          </span>
                        </div>
                        <div className="admin-row-actions">
                          {hasIntakeData && (
                            <Link
                              href={`/?view=docs&intake=${encodeURIComponent(row.tracking_code)}`}
                              className="admin-mini-btn"
                            >
                              <FileEdit size={12} aria-hidden="true" />
                              <span>{t("Editor CV", "CV Editor")}</span>
                            </Link>
                          )}
                          <a
                            href={`/track?code=${encodeURIComponent(row.tracking_code)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="admin-mini-btn"
                          >
                            <span>{t("Buka /track", "Open /track")}</span>
                            <ExternalLink size={11} aria-hidden="true" />
                          </a>
                        </div>
                      </div>

                      {/* 1-click vertical-friendly stage pills */}
                      <div className="admin-stage-bar" role="group" aria-label={t("Ubah tahap progres", "Change progress stage")}>
                        {TRACKING_STAGES.map((st) => {
                          const isCurrent = row.stage === st.key;
                          const allowed = canTransitionTrackingStage(row.stage, st.key);
                          return (
                            <button
                              key={st.key}
                              type="button"
                              disabled={busy || isCurrent || !allowed}
                              className={`admin-stage-pill${isCurrent ? " is-current" : ""}${st.key === "ready" ? " is-final" : ""}`}
                              onClick={() => updateTrackingStageQuick(row, st.key)}
                            >
                              {isCurrent && <Check size={12} aria-hidden="true" />}
                              <span>
                                {st.step}. {t(st.label_id, st.label_en)}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Clean vertical-friendly edit row */}
                      <div className="admin-track-edit-grid">
                        <div className="admin-field">
                          <label>{t("Paket Layanan", "Package")}</label>
                          <input
                            value={row.product_name_id}
                            onChange={(e) => {
                              const next = [...trackingOrders];
                              if (fullIdx >= 0) {
                                next[fullIdx] = {
                                  ...row,
                                  product_name_id: e.target.value,
                                  product_name_en: e.target.value,
                                };
                                setTrackingOrders(next);
                              }
                            }}
                          />
                        </div>
                        <div className="admin-field">
                          <label>{t("Estimasi Selesai", "Est. Done")}</label>
                          <input
                            value={row.estimated_done_at}
                            onChange={(e) => {
                              const next = [...trackingOrders];
                              if (fullIdx >= 0) {
                                next[fullIdx] = { ...row, estimated_done_at: e.target.value };
                                setTrackingOrders(next);
                              }
                            }}
                          />
                        </div>
                        <div className="admin-field admin-track-note-field">
                          <label>{t("Catatan Publik (/track)", "Public Note (/track)")}</label>
                          <div className="admin-row-actions" style={{ flexWrap: "nowrap" }}>
                            <input
                              value={row.note_id}
                              placeholder={t("Catatan progres untuk klien...", "Progress note for client...")}
                              onChange={(e) => {
                                const next = [...trackingOrders];
                                if (fullIdx >= 0) {
                                  next[fullIdx] = {
                                    ...row,
                                    note_id: e.target.value,
                                    note_en: e.target.value,
                                  };
                                  setTrackingOrders(next);
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="admin-mini-btn is-primary"
                              disabled={busy}
                              onClick={() =>
                                void runOp(
                                  {
                                    op: "tracking-upsert",
                                    tracking_code: row.tracking_code,
                                    client_alias: row.client_alias,
                                    client_name: row.client_name || "",
                                    product_name_id: row.product_name_id,
                                    product_name_en: row.product_name_en || row.product_name_id,
                                    stage: row.stage,
                                    estimated_done_at: row.estimated_done_at,
                                    note_id: row.note_id,
                                    note_en: row.note_en || row.note_id,
                                  },
                                  t(
                                    `Detail ${row.tracking_code} tersimpan & live di /track.`,
                                    `Details for ${row.tracking_code} saved & live on /track.`,
                                  ),
                                )
                              }
                            >
                              {t("Simpan", "Save")}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Automatic delivery strip whenever stage is QA or Ready */}
                      {(row.stage === "qa" || row.stage === "ready") && (
                        <div className="admin-delivery-strip">
                          <div className="admin-delivery-info">
                            <CheckCircle2 size={15} aria-hidden="true" />
                            <span>
                              {row.stage === "ready"
                                ? t(
                                    "Siap dikirim & otomatis tersinkron ke Catatan Dampak. Kirim ke klien sekarang:",
                                    "Ready to deliver & synced to Impact Log. Send to client now:",
                                  )
                                : t(
                                    "Tahap Quality Check: siap kabari klien sebelum kirim final:",
                                    "Quality Check stage: notify client before final delivery:",
                                  )}
                            </span>
                          </div>
                          <div className="admin-row-actions">
                            <a
                              href={delivery.waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="admin-mini-btn is-send"
                            >
                              <Send size={12} aria-hidden="true" />
                              <span>{t("Kirim ke WhatsApp Klien", "Send via WhatsApp")}</span>
                            </a>
                            {delivery.mailtoHref && (
                              <a href={delivery.mailtoHref} className="admin-mini-btn">
                                <Mail size={12} aria-hidden="true" />
                                <span>{t("Kirim Email", "Send Email")}</span>
                              </a>
                            )}
                            <button
                              type="button"
                              className="admin-mini-btn"
                              onClick={() => {
                                void navigator.clipboard?.writeText(delivery.text).catch(() => {});
                                setStatus(
                                  t(
                                    `Pesan pengiriman untuk ${displayName} disalin.`,
                                    `Delivery message for ${displayName} copied.`,
                                  ),
                                );
                              }}
                            >
                              <Copy size={12} aria-hidden="true" />
                              <span>{t("Salin Pesan", "Copy Message")}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* TAB 4: VOUCHERS */}
      {tab === "vouchers" && canManagePricing(role) && (
        <>
          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Buat Kode Voucher Promo Baru", "Create Promo Voucher Code")}</h2>
            </div>
            <div className="admin-form-grid">
              <div className="admin-field">
                <label>{t("Kode Voucher (A-Z, 0-9)", "Voucher Code (A-Z, 0-9)")}</label>
                <input
                  value={newVoucher.code}
                  placeholder="PROMO25"
                  maxLength={32}
                  onChange={(e) =>
                    setNewVoucher({
                      ...newVoucher,
                      code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""),
                    })
                  }
                />
              </div>
              <div className="admin-field">
                <label>{t("Jenis Potongan", "Discount Type")}</label>
                <select
                  value={newVoucher.discount_type}
                  onChange={(e) =>
                    setNewVoucher({
                      ...newVoucher,
                      discount_type: e.target.value as "percent" | "fixed",
                    })
                  }
                >
                  <option value="percent">{t("Persentase (%)", "Percentage (%)")}</option>
                  <option value="fixed">{t("Nominal Tetap (Rp)", "Fixed Amount (Rp)")}</option>
                </select>
              </div>
              <div className="admin-field">
                <label>
                  {newVoucher.discount_type === "percent"
                    ? t("Nilai Diskon (%)", "Discount Value (%)")
                    : t("Nilai Potongan (Rp)", "Discount Amount (Rp)")}
                </label>
                <input
                  type="number"
                  min={1}
                  value={newVoucher.discount_value}
                  onChange={(e) =>
                    setNewVoucher({
                      ...newVoucher,
                      discount_value: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                />
              </div>
              <div className="admin-field">
                <label>{t("Minimum Transaksi (Rp)", "Minimum Spend (Rp)")}</label>
                <input
                  type="number"
                  min={0}
                  value={newVoucher.min_amount}
                  onChange={(e) =>
                    setNewVoucher({
                      ...newVoucher,
                      min_amount: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </div>
              <div className="admin-field">
                <label>{t("Kuota Pemakaian", "Usage Cap")}</label>
                <input
                  type="number"
                  min={1}
                  value={newVoucher.max_uses}
                  onChange={(e) =>
                    setNewVoucher({
                      ...newVoucher,
                      max_uses: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                />
              </div>
              <div className="admin-field">
                <label>{t("Berlaku Untuk", "Applies To")}</label>
                <select
                  value={newVoucher.applies_to}
                  onChange={(e) =>
                    setNewVoucher({
                      ...newVoucher,
                      applies_to: e.target.value as "all" | "plans" | "services",
                    })
                  }
                >
                  <option value="all">{t("Semua Paket", "All Packages")}</option>
                  <option value="plans">{t("Langganan Editor", "Editor Plans")}</option>
                  <option value="services">{t("Jasa CV", "CV Services")}</option>
                </select>
              </div>
              <div className="admin-field">
                <label>{t("Catatan Promo", "Promo Note")}</label>
                <input
                  value={newVoucher.note_id}
                  placeholder={t("Misal: Promo akhir bulan", "e.g. Month-end promo")}
                  onChange={(e) =>
                    setNewVoucher({ ...newVoucher, note_id: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="admin-actions-row">
              <button
                type="button"
                className="admin-mini-btn is-primary"
                disabled={busy || newVoucher.code.trim().length < 3}
                onClick={() => {
                  const item: PromoVoucher = {
                    code: newVoucher.code.trim().toUpperCase(),
                    discount_type: newVoucher.discount_type,
                    discount_value: newVoucher.discount_value,
                    min_amount: newVoucher.min_amount,
                    max_uses: newVoucher.max_uses,
                    used_count: 0,
                    applies_to: newVoucher.applies_to,
                    active: true,
                    expires_at: null,
                    note_id: newVoucher.note_id.trim(),
                    note_en: newVoucher.note_id.trim(),
                  };
                  if (setupMode) {
                    const next = [
                      item,
                      ...vouchers.filter((v) => v.code !== item.code),
                    ];
                    setVouchers(next);
                    saveLocalVouchers(next);
                    setNewVoucher({ ...newVoucher, code: "", note_id: "" });
                    setStatus(
                      t(
                        `Voucher ${item.code} disimpan (mode lokal) & langsung bisa dipakai di /billing dan /pricing.`,
                        `Voucher ${item.code} saved locally and active on /billing & /pricing.`,
                      ),
                    );
                    return;
                  }
                  void runOp(
                    { op: "voucher-save", data: item },
                    t("Voucher promo tersimpan.", "Promo voucher saved."),
                  );
                  setNewVoucher({ ...newVoucher, code: "", note_id: "" });
                }}
              >
                {t("Tambah Voucher", "Add Voucher")}
              </button>
            </div>
          </section>

          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Daftar Voucher Aktif & Riwayat", "Promo Voucher List")}</h2>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t("Kode", "Code")}</th>
                    <th>{t("Potongan", "Discount")}</th>
                    <th>{t("Min. Belanja", "Min. Spend")}</th>
                    <th>{t("Terpakai", "Used")}</th>
                    <th>Status</th>
                    <th>{t("Aksi", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {vouchers.map((v) => (
                    <tr key={v.code}>
                      <td>
                        <strong>{v.code}</strong>
                      </td>
                      <td>
                        {v.discount_type === "percent"
                          ? `${v.discount_value}%`
                          : formatRupiahCompact(v.discount_value, lang)}
                      </td>
                      <td>{formatRupiahCompact(v.min_amount, lang)}</td>
                      <td>
                        {v.used_count} / {v.max_uses ?? "∞"}
                      </td>
                      <td>
                        <span
                          className={
                            v.active
                              ? "admin-status-badge is-live"
                              : "admin-status-badge"
                          }
                        >
                          {v.active ? t("Aktif", "Active") : t("Nonaktif", "Paused")}
                        </span>
                      </td>
                      <td>
                        <div className="admin-row-actions">
                          <button
                            type="button"
                            className="admin-mini-btn"
                            disabled={busy}
                            onClick={() => {
                              const updated = { ...v, active: !v.active };
                              if (setupMode) {
                                const next = vouchers.map((row) =>
                                  row.code === v.code ? updated : row,
                                );
                                setVouchers(next);
                                saveLocalVouchers(next);
                                setStatus(
                                  t(
                                    `Status voucher ${v.code} diperbarui.`,
                                    `Voucher ${v.code} status updated.`,
                                  ),
                                );
                                return;
                              }
                              void runOp(
                                { op: "voucher-save", data: updated },
                                t("Status voucher diperbarui.", "Voucher updated."),
                              );
                            }}
                          >
                            {v.active ? t("Nonaktifkan", "Pause") : t("Aktifkan", "Enable")}
                          </button>
                          <button
                            type="button"
                            className="admin-mini-btn"
                            disabled={busy}
                            onClick={() => {
                              if (setupMode) {
                                const next = vouchers.filter((row) => row.code !== v.code);
                                setVouchers(next);
                                saveLocalVouchers(next);
                                setStatus(t(`Voucher ${v.code} dihapus.`, `Voucher ${v.code} deleted.`));
                                return;
                              }
                              void runOp(
                                { op: "voucher-delete", code: v.code },
                                t("Voucher dihapus.", "Voucher deleted."),
                              );
                            }}
                          >
                            {t("Hapus", "Delete")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* TAB 5: IMPACT LOG (SYNCED WITH COMPLETED ORDERS) */}
      {tab === "impact" && (
        <>
          <section className="admin-card">
            <div className="admin-card-head">
              <div>
                <h2>{t("Daftar Catatan Bantuan (Sinkron Pesanan Selesai)", "Impact Records (Synced with Completed Orders)")}</h2>
                <p className="admin-page-sub" style={{ margin: "0.15rem 0 0" }}>
                  {t(
                    "Setiap pesanan yang diubah ke tahap 4. Siap Dikirim otomatis tercatat di sini dan memperbarui angka dampak di website.",
                    "Every order marked 4. Ready to Deliver automatically logs here and updates public impact counters.",
                  )}
                </p>
              </div>
              <button
                type="button"
                className="admin-mini-btn is-primary"
                disabled={busy}
                onClick={() =>
                  void runOp(
                    { op: "impact-sync-completed" },
                    t(
                      "Pesanan selesai sudah disinkronkan ke Catatan Dampak.",
                      "Completed orders synced into Impact Log.",
                    ),
                  )
                }
              >
                <RefreshCw size={12} aria-hidden="true" />
                <span>{t("Sinkronkan Pesanan Selesai", "Sync Completed Orders")}</span>
              </button>
            </div>
            {impactRecords.length === 0 ? (
              <p className="admin-page-sub">
                {t(
                  "Belum ada catatan dampak. Tandai pesanan jadi 4. Siap Dikirim atau klik Sinkronkan Pesanan Selesai.",
                  "No impact records yet. Mark an order as Ready or click Sync Completed Orders.",
                )}
              </p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{t("Posisi", "Role")}</th>
                      <th>{t("Layanan", "Service")}</th>
                      <th>{t("Hasil / Referensi", "Outcome / Ref")}</th>
                      <th>{t("Tanggal", "Date")}</th>
                      <th>{t("Aksi", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {impactRecords.map((rec) => (
                      <tr key={rec.id}>
                        <td><strong>{rec.role_title}</strong></td>
                        <td>{rec.service_type}</td>
                        <td>{rec.outcome || "-"}</td>
                        <td>{rec.helped_at}</td>
                        <td>
                          <button
                            type="button"
                            className="admin-mini-btn is-danger"
                            disabled={busy}
                            onClick={() =>
                              void runOp(
                                { op: "impact-delete", id: rec.id },
                                t("Catatan dihapus.", "Record deleted."),
                              )
                            }
                          >
                            {t("Hapus", "Delete")}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Angka Tambahan Publik", "Public Impact Counters")}</h2>
            </div>
            <div className="admin-form-grid">
              <div className="admin-field">
                <label htmlFor="imp-clients">
                  {t("Tambahan Kandidat Dibantu", "Extra Helped Clients")}
                </label>
                <input
                  id="imp-clients"
                  type="number"
                  min={0}
                  disabled={busy}
                  value={impactMetrics.extra_helped_clients}
                  onChange={(e) =>
                    setImpactMetrics((prev) => ({
                      ...prev,
                      extra_helped_clients: Number(e.target.value) || 0,
                    }))
                  }
                />
              </div>
              <div className="admin-field">
                <label htmlFor="imp-docs">
                  {t("Tambahan Dokumen Disiapkan", "Extra Documents Prepared")}
                </label>
                <input
                  id="imp-docs"
                  type="number"
                  min={0}
                  disabled={busy}
                  value={impactMetrics.extra_documents}
                  onChange={(e) =>
                    setImpactMetrics((prev) => ({
                      ...prev,
                      extra_documents: Number(e.target.value) || 0,
                    }))
                  }
                />
              </div>
              <div className="admin-field is-full">
                <label htmlFor="imp-note">
                  {t("Catatan Hasil Wawancara", "Interview Rate Note")}
                </label>
                <input
                  id="imp-note"
                  type="text"
                  disabled={busy}
                  value={impactMetrics.interview_rate_note}
                  onChange={(e) =>
                    setImpactMetrics((prev) => ({
                      ...prev,
                      interview_rate_note: e.target.value,
                    }))
                  }
                />
              </div>
            </div>
            <div className="admin-actions-row">
              <button
                type="button"
                className="admin-mini-btn is-primary"
                disabled={busy}
                onClick={() =>
                  void runOp(
                    { op: "impact-metrics", data: impactMetrics },
                    t("Metrik dampak tersimpan.", "Impact metrics saved."),
                  )
                }
              >
                {t("Simpan metrik", "Save metrics")}
              </button>
            </div>
          </section>

          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Tambah Catatan Bantuan Manual", "Add Manual Impact Record")}</h2>
            </div>
            <div className="admin-form-grid">
              <div className="admin-field">
                <label htmlFor="rec-role">{t("Posisi Target", "Target Role")}</label>
                <input
                  id="rec-role"
                  type="text"
                  disabled={busy}
                  placeholder="Staff Administrasi"
                  value={newImpact.role_title}
                  onChange={(e) =>
                    setNewImpact((p) => ({ ...p, role_title: e.target.value }))
                  }
                />
              </div>
              <div className="admin-field">
                <label htmlFor="rec-svc">{t("Jenis Jasa", "Service Type")}</label>
                <select
                  id="rec-svc"
                  disabled={busy}
                  value={newImpact.service_type}
                  onChange={(e) =>
                    setNewImpact((p) => ({
                      ...p,
                      service_type: e.target.value as "cv" | "bundle" | "review",
                    }))
                  }
                >
                  <option value="cv">CV PDF</option>
                  <option value="bundle">CV + Surat</option>
                  <option value="review">Review CV</option>
                </select>
              </div>
              <div className="admin-field">
                <label htmlFor="rec-outcome">{t("Hasil", "Outcome")}</label>
                <input
                  id="rec-outcome"
                  type="text"
                  disabled={busy}
                  placeholder="Dipanggil interview HR"
                  value={newImpact.outcome}
                  onChange={(e) =>
                    setNewImpact((p) => ({ ...p, outcome: e.target.value }))
                  }
                />
              </div>
              <div className="admin-field">
                <label htmlFor="rec-date">{t("Tanggal", "Date")}</label>
                <input
                  id="rec-date"
                  type="date"
                  disabled={busy}
                  value={newImpact.helped_at}
                  onChange={(e) =>
                    setNewImpact((p) => ({ ...p, helped_at: e.target.value }))
                  }
                />
              </div>
            </div>
            <div className="admin-actions-row">
              <button
                type="button"
                className="admin-mini-btn is-primary"
                disabled={busy || newImpact.role_title.trim().length < 2}
                onClick={async () => {
                  await runOp(
                    { op: "impact-create", data: newImpact },
                    t("Catatan bantuan ditambahkan.", "Impact record added."),
                  );
                  setNewImpact((p) => ({ ...p, role_title: "", outcome: "" }));
                }}
              >
                {t("Tambah catatan", "Add record")}
              </button>
            </div>
          </section>
        </>
      )}

      {/* TAB 6: TEMPLATES & PLANS */}
      {tab === "plans" && canManagePricing(role) && (
        <>
          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Paket Langganan Editor", "Editor Subscription Plans")}</h2>
              {setupMode && (
                <span className="admin-muted">
                  {t(
                    "Mode lokal aktif: perubahan harga langsung tersimpan & tampil di /pricing dan /billing.",
                    "Local mode active: price changes save immediately and appear on /pricing and /billing.",
                  )}
                </span>
              )}
            </div>
            {plans.map((p, idx) => (
              <div
                key={p.code}
                style={{
                  paddingBottom: "1rem",
                  marginBottom: "1rem",
                  borderBottom: idx < plans.length - 1 ? "1px solid #e2e8e4" : "none",
                }}
              >
                <div className="admin-form-grid">
                  <div className="admin-field">
                    <label>{p.code.toUpperCase()} · {t("Harga Aktif (Rp)", "Active Price (Rp)")}</label>
                    <input
                      type="number"
                      min={0}
                      disabled={busy}
                      value={p.price ?? 0}
                      onChange={(e) => {
                        const next = [...plans];
                        next[idx] = { ...p, price: Number(e.target.value) || null };
                        setPlans(next);
                      }}
                    />
                  </div>
                  <div className="admin-field">
                    <label>{t("Harga Coret / Promo (Rp)", "Strikethrough Price (Rp)")}</label>
                    <input
                      type="number"
                      min={0}
                      disabled={busy}
                      value={p.compare_at_price ?? 0}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        const next = [...plans];
                        next[idx] = { ...p, compare_at_price: val > 0 ? val : null };
                        setPlans(next);
                      }}
                    />
                  </div>
                  <div className="admin-field">
                    <label>{t("Badge Promo (ID)", "Promo Badge (ID)")}</label>
                    <input
                      disabled={busy}
                      value={p.badge_id ?? ""}
                      placeholder={t("Contoh: Paling Populer", "e.g. Most Popular")}
                      onChange={(e) => {
                        const next = [...plans];
                        next[idx] = { ...p, badge_id: e.target.value };
                        setPlans(next);
                      }}
                    />
                  </div>
                  <div className="admin-field">
                    <label>{t("Kuota Ekspor / AI", "Exports / AI Quota")}</label>
                    <div className="admin-row-actions">
                      <input
                        type="number"
                        aria-label={`${p.code} exports`}
                        disabled={busy}
                        value={p.exports}
                        onChange={(e) => {
                          const next = [...plans];
                          next[idx] = { ...p, exports: Number(e.target.value) || 0 };
                          setPlans(next);
                        }}
                      />
                      <input
                        type="number"
                        aria-label={`${p.code} ai`}
                        disabled={busy}
                        value={p.ai}
                        onChange={(e) => {
                          const next = [...plans];
                          next[idx] = { ...p, ai: Number(e.target.value) || 0 };
                          setPlans(next);
                        }}
                      />
                      <button
                        type="button"
                        className="admin-mini-btn is-primary"
                        disabled={busy}
                        onClick={() => {
                          if (setupMode) {
                            saveLocalPlans(plans);
                            setStatus(
                              t(
                                `Paket ${p.code.toUpperCase()} tersimpan (mode lokal) dan langsung aktif di /pricing & /billing.`,
                                `Plan ${p.code.toUpperCase()} saved locally and active on /pricing & /billing.`,
                              ),
                            );
                            return;
                          }
                          void runOp(
                            { op: "plan-save", data: plans[idx] },
                            t("Paket tersimpan.", "Plan saved."),
                          );
                        }}
                      >
                        {t("Simpan", "Save")}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </section>

          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Katalog Template CV", "CV Template Catalog")}</h2>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Slug</th>
                    <th>{t("Nama", "Name")}</th>
                    <th>Status</th>
                    <th>{t("Aksi", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {templates.map((tpl) => (
                    <tr key={`${tpl.slug}-${tpl.version}`}>
                      <td>{tpl.slug} v{tpl.version}</td>
                      <td>{tpl.name}</td>
                      <td>
                        <span
                          className={
                            tpl.published
                              ? "admin-status-badge is-live"
                              : "admin-status-badge"
                          }
                        >
                          {tpl.published ? "Published" : "Draft"}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="admin-mini-btn"
                          disabled={busy}
                          onClick={() =>
                            void runOp(
                              {
                                op: "template-save",
                                data: { ...tpl, published: !tpl.published },
                              },
                              t("Template diperbarui.", "Template updated."),
                            )
                          }
                        >
                          {tpl.published
                            ? t("Sembunyikan", "Unpublish")
                            : t("Tayangkan", "Publish")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <AdminToast
        lang={lang}
        busy={busy}
        message={status}
        onDismiss={() => setStatus("")}
      />
    </div>
  );
}
