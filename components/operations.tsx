"use client";

import "@/app/workspace.css";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { ServiceProduct } from "@/lib/intent";
import type { ImpactRecord, ImpactServiceType } from "@/lib/impact";
import {
  word,
  application,
  blankApplication,
  cvFonts,
  entries,
  labels,
  tr,
  type Application,
  type Draft,
  type Locale,
  type Order,
  type OrderDraft,
  type OrderDraftData,
  type Plan,
  type Template,
  type WorkspaceData,
} from "@/lib/model";
import {
  api,
  ApiError,
  DownloadIcon,
  Field,
  message,
  money,
  Notice,
  workspace,
} from "./common";

type Props = {
  lang: Locale;
  data: WorkspaceData;
  refresh: () => Promise<void>;
};
type OrderPreset = {
  product: ServiceProduct;
  language: Locale;
  seq: number;
} | null;
type ServiceStep = "details" | "review" | "payment" | "status";
type OrdersSection = "service" | "plans";
const statuses = {
  saved: ["Disimpan", "Saved"],
  sent: ["Terkirim", "Sent"],
  interview: ["Wawancara", "Interview"],
  offer: ["Penawaran", "Offer"],
  closed: ["Ditutup", "Closed"],
} as const;
const products = {
  cv: ["Jasa CV PDF", "CV PDF Service"],
  bundle: ["CV + surat lamaran", "CV + cover letter"],
  weekly: ["Paket mingguan", "Weekly plan"],
  monthly: ["Paket bulanan", "Monthly plan"],
} as const;
const orderStatus = {
  received: ["Sedang dikerjakan", "In progress"],
  working: ["Sedang dikerjakan", "In progress"],
  done: ["Selesai", "Completed"],
} as const;
const serviceDeliverables: Record<ServiceProduct, [string, string]> = {
  cv: [
    "1 file CV ATS format PDF A4 siap kirim",
    "1 ATS-ready A4 CV PDF ready to send",
  ],
  bundle: [
    "1 file CV ATS PDF A4 + 1 file surat lamaran PDF A4 yang selaras",
    "1 ATS A4 CV PDF + 1 matching A4 cover letter PDF",
  ],
};

function isOrderExpired(item: Order): boolean {
  return Boolean(
    !item.paid_at &&
      item.payment === "gateway" &&
      item.checkout_expires_at &&
      item.checkout_expires_at <= new Date().toISOString(),
  );
}

function describeOrderStatus(item: Order, lang: Locale): string {
  if (!item.paid_at) {
    if (item.payment === "manual") {
      return tr(lang, "Menunggu verifikasi", "Waiting for verification");
    }
    return isOrderExpired(item)
      ? tr(lang, "Belum dibayar (Kedaluwarsa)", "Unpaid (Expired)")
      : tr(lang, "Belum dibayar", "Unpaid");
  }
  return word(lang, orderStatus[item.status]);
}

function parseBriefIntoFields(brief: string): {
  fullName: string;
  targetRole: string;
  contact: string;
  experienceNotes: string;
  letterNotes: string;
} {
  const lines = brief.split(/\r?\n/);
  let fullName = "";
  let targetRole = "";
  let contact = "";
  const expLines: string[] = [];
  const letterLines: string[] = [];
  let mode: "head" | "exp" | "letter" = "head";
  for (const line of lines) {
    if (mode === "head" && line.startsWith("Nama lengkap:")) {
      fullName = line.slice("Nama lengkap:".length).trim();
    } else if (mode === "head" && line.startsWith("Target posisi:")) {
      targetRole = line.slice("Target posisi:".length).trim();
    } else if (mode === "head" && line.startsWith("Kontak:")) {
      contact = line.slice("Kontak:".length).trim();
    } else if (line.startsWith("Pengalaman, pendidikan")) {
      mode = "exp";
    } else if (line.startsWith("Catatan surat lamaran:")) {
      mode = "letter";
    } else if (mode === "exp") {
      expLines.push(line);
    } else if (mode === "letter") {
      letterLines.push(line);
    } else if (line.trim()) {
      expLines.push(line);
    }
  }
  return {
    fullName,
    targetRole,
    contact,
    experienceNotes: expLines.join("\n").trim() || brief.trim(),
    letterNotes: letterLines.join("\n").trim(),
  };
}

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "00000000-0000-4000-8000-000000000000";
}

function resolveServicePrice(
  data: WorkspaceData,
  product: ServiceProduct,
): number | null {
  if (data.servicePrices) {
    return data.servicePrices[product];
  }
  return product === "cv" ? 10000 : 15000;
}

function composeServiceBrief(fields: {
  fullName: string;
  targetRole: string;
  contact: string;
  experienceNotes: string;
  letterNotes: string;
  product: ServiceProduct;
}): string {
  const lines = [
    `Nama lengkap: ${fields.fullName.trim()}`,
    `Target posisi: ${fields.targetRole.trim()}`,
    `Kontak: ${fields.contact.trim()}`,
    "",
    "Pengalaman, pendidikan & keahlian:",
    fields.experienceNotes.trim(),
  ];
  if (fields.product === "bundle" && fields.letterNotes.trim()) {
    lines.push("", "Catatan surat lamaran:", fields.letterNotes.trim());
  }
  return lines.join("\n").slice(0, 12000);
}

export function Tracker({
  lang,
  data,
  refresh,
  openDraft,
}: Props & { openDraft?: (draft: Draft) => void }) {
  const [draft, setDraft] = useState<Application | null>(null);
  const [id, setId] = useState<string>();
  const [period, setPeriod] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<Application["status"] | "all">(
    "all",
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const t = (id: string, en: string) => tr(lang, id, en);
  const periodList = data.applications.filter(
    (item) => !period || item.data.applied.startsWith(period),
  );
  const q = search.trim().toLowerCase();
  const list = periodList.filter((item) => {
    if (statusFilter !== "all" && item.data.status !== statusFilter) {
      return false;
    }
    if (!q) return true;
    return (
      item.data.company.toLowerCase().includes(q) ||
      item.data.role.toLowerCase().includes(q) ||
      item.data.notes.toLowerCase().includes(q)
    );
  });
  const set = (patch: Partial<Application>) =>
    setDraft((current) => (current ? { ...current, ...patch } : current));
  async function submit(event: FormEvent) {
    event.preventDefault();
    setStatus("");
    if (!draft) return;
    const parsed = application.safeParse(draft);
    if (!parsed.success) {
      setStatus(
        t(
          "Isi perusahaan, posisi, dan URL yang valid.",
          "Enter a company, role, and valid URL.",
        ),
      );
      return;
    }
    setBusy(true);
    try {
      await workspace({ op: "application", id, data: parsed.data });
      await refresh();
      setDraft(null);
      setId(undefined);
    } catch (error) {
      setStatus(message(error, lang));
    } finally {
      setBusy(false);
    }
  }
  async function remove(itemId: string) {
    setBusy(true);
    setStatus("");
    try {
      await workspace({ op: "remove-application", id: itemId });
      setConfirmDeleteId(null);
      if (id === itemId) {
        setDraft(null);
        setId(undefined);
      }
      await refresh();
    } catch (error) {
      setStatus(message(error, lang));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="content">
      <div className="page-heading">
        <h1>{t("Pelacak lamaran", "Application tracker")}</h1>
        <button
          onClick={() => {
            setDraft({ ...blankApplication });
            setId(undefined);
          }}
        >
          {t("Catat lamaran", "Add application")}
        </button>
      </div>
      <Notice>{status}</Notice>
      {draft && (
        <form className="form-panel" onSubmit={submit}>
          <div className="fields-grid">
            <Field label={t("Perusahaan", "Company")}>
              <input
                required
                value={draft.company}
                onChange={(e) => set({ company: e.target.value })}
              />
            </Field>
            <Field label={t("Posisi", "Role")}>
              <input
                required
                value={draft.role}
                onChange={(e) => set({ role: e.target.value })}
              />
            </Field>
            <Field label={t("Tautan lowongan", "Vacancy URL")}>
              <input
                type="url"
                value={draft.url}
                onChange={(e) => set({ url: e.target.value })}
              />
            </Field>
            <Field label={t("Status", "Status")}>
              <select
                value={draft.status}
                onChange={(e) =>
                  set({ status: e.target.value as Application["status"] })
                }
              >
                {Object.entries(statuses).map(([key, label]) => (
                  <option key={key} value={key}>
                    {word(lang, label)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("Tanggal kirim", "Application date")}>
              <input
                type="date"
                value={draft.applied}
                onChange={(e) => set({ applied: e.target.value })}
              />
            </Field>
            <Field label={t("Tanggal tindak lanjut", "Follow-up date")}>
              <input
                type="date"
                value={draft.followup}
                onChange={(e) => set({ followup: e.target.value })}
              />
            </Field>
            {(["cv", "letter"] as const).map((kind) => (
              <Field
                key={kind}
                label={
                  kind === "cv" ? "CV" : t("Surat lamaran", "Cover letter")
                }
              >
                <select
                  value={draft[kind] ?? ""}
                  onChange={(e) => set({ [kind]: e.target.value || null })}
                >
                  <option value="">
                    {t("Pilih dokumen", "Choose a document")}
                  </option>
                  {data.documents
                    .filter((item) => item.data.kind === kind)
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.data.title}
                      </option>
                    ))}
                </select>
              </Field>
            ))}
          </div>
          <Field label={t("Catatan", "Notes")}>
            <textarea
              value={draft.notes}
              maxLength={5000}
              onChange={(e) => set({ notes: e.target.value })}
            />
          </Field>
          <div className="action-row">
            <button disabled={busy}>
              {t("Simpan lamaran", "Save application")}
            </button>
            <button
              type="button"
              className="outline"
              onClick={() => setDraft(null)}
            >
              {t("Batal", "Cancel")}
            </button>
          </div>
        </form>
      )}
      <div className="page-heading compact">
        <h2>{t("Rekap lamaran", "Application summary")}</h2>
        <div className="crud-toolbar">
          <Field label={t("Cari lamaran", "Search applications")}>
            <input
              type="search"
              value={search}
              placeholder={t("Perusahaan atau posisi…", "Company or role…")}
              onChange={(e) => setSearch(e.target.value)}
            />
          </Field>
          <Field label={t("Filter bulan", "Filter month")}>
            <input
              type="month"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            />
          </Field>
        </div>
      </div>
      <div
        className="stats stats-interactive"
        role="group"
        aria-label={t("Filter status lamaran", "Filter by application status")}
      >
        {Object.entries(statuses).map(([key, label]) => {
          const typedKey = key as Application["status"];
          const active = statusFilter === typedKey;
          const count = periodList.filter(
            (item) => item.data.status === typedKey,
          ).length;
          return (
            <button
              type="button"
              key={key}
              className={active ? "stat-btn active" : "stat-btn"}
              aria-pressed={active}
              onClick={() =>
                setStatusFilter((prev) => (prev === typedKey ? "all" : typedKey))
              }
            >
              <span className="stat-label">{word(lang, label)}</span>
              <span className="stat-val">{count}</span>
            </button>
          );
        })}
      </div>
      {statusFilter !== "all" && (
        <div className="action-row">
          <button
            type="button"
            className="quiet"
            onClick={() => setStatusFilter("all")}
          >
            {t("Tampilkan semua status", "Show all statuses")}
          </button>
        </div>
      )}
      <div className="rows">
        {list.length === 0 && (
          <p className="empty">
            {t(
              "Belum ada lamaran yang cocok dengan filter ini.",
              "No matching applications in this view.",
            )}
          </p>
        )}
        {list.map(({ id: rowId, data: item }) => {
          const cvDoc = item.cv
            ? data.documents.find((doc) => doc.id === item.cv)
            : undefined;
          const letterDoc = item.letter
            ? data.documents.find((doc) => doc.id === item.letter)
            : undefined;
          const confirmingDelete = confirmDeleteId === rowId;
          return (
            <div className="row" key={rowId}>
              <div>
                <strong>{item.role}</strong>
                <p className="muted">
                  {item.company} · {word(lang, statuses[item.status])}
                  {item.applied ? ` · ${item.applied}` : ""}
                </p>
                {item.followup && (
                  <p className="muted">
                    {t("Tindak lanjut", "Follow up")} · {item.followup}
                  </p>
                )}
                {(cvDoc || letterDoc || item.url) && (
                  <div className="action-row">
                    {cvDoc && openDraft && (
                      <button
                        type="button"
                        className="quiet"
                        onClick={() => openDraft(cvDoc)}
                      >
                        CV: {cvDoc.data.title}
                      </button>
                    )}
                    {letterDoc && openDraft && (
                      <button
                        type="button"
                        className="quiet"
                        onClick={() => openDraft(letterDoc)}
                      >
                        {t("Surat", "Letter")}: {letterDoc.data.title}
                      </button>
                    )}
                    {item.url && (
                      <a
                        className="quiet"
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t("Lowongan", "Vacancy")}
                      </a>
                    )}
                  </div>
                )}
              </div>
              <div className="action-row">
                {!confirmingDelete ? (
                  <>
                    <button
                      type="button"
                      className="quiet"
                      onClick={() => {
                        setId(rowId);
                        setDraft(item);
                        setConfirmDeleteId(null);
                      }}
                    >
                      {t("Edit", "Edit")}
                    </button>
                    <button
                      type="button"
                      className="quiet danger"
                      onClick={() => setConfirmDeleteId(rowId)}
                    >
                      {t("Hapus", "Remove")}
                    </button>
                  </>
                ) : (
                  <div className="inline-confirm-row" role="group">
                    <button
                      type="button"
                      className="outline danger"
                      disabled={busy}
                      onClick={() => void remove(rowId)}
                    >
                      {t("Ya, hapus", "Confirm delete")}
                    </button>
                    <button
                      type="button"
                      className="quiet"
                      disabled={busy}
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      {t("Batal", "Cancel")}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Orders({
  lang,
  data,
  refresh,
  preset,
  registerFlush,
}: Props & {
  preset?: OrderPreset;
  registerFlush?: (callback: (() => Promise<unknown>) | null) => void;
}) {
  const initialDrafts = data.orderDrafts ?? [];
  const hasSavedDraftOnOpen = !preset && initialDrafts.length > 0;
  const [section, setSection] = useState<OrdersSection>("service");
  const [step, setStep] = useState<ServiceStep>(
    hasSavedDraftOnOpen ? "status" : "details",
  );

  // Private server-persisted draft tracking
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [requestId, setRequestId] = useState<string>(() => makeUuid());
  const [draftDirty, setDraftDirty] = useState(false);
  const [draftSaveState, setDraftSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [draftSaveError, setDraftSaveError] = useState("");

  // Service checkout state (preserved across Back navigation & server drafts)
  const [serviceProduct, setServiceProduct] = useState<ServiceProduct>(
    preset?.product ?? "cv",
  );
  const [language, setLanguage] = useState<Locale>(preset?.language ?? lang);
  const [fullName, setFullName] = useState(data.profile.name || "");
  const [targetRole, setTargetRole] = useState("");
  const [contact, setContact] = useState(data.profile.email || data.email || "");
  const [experienceNotes, setExperienceNotes] = useState("");
  const [letterNotes, setLetterNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Payment state for service checkout
  const [payment, setPayment] = useState<"manual" | "gateway">(
    data.gateway && !data.manualInstructions
      ? "gateway"
      : data.manualInstructions
        ? "manual"
        : "gateway",
  );
  const [reference, setReference] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [failedOrderId, setFailedOrderId] = useState<string | null>(null);
  const [latestOrderId, setLatestOrderId] = useState<string | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  // Separate editor subscription plan state
  const [planCode, setPlanCode] = useState<"weekly" | "monthly">("weekly");
  const [planPayment, setPlanPayment] = useState<"manual" | "gateway">(
    data.gateway && !data.manualInstructions
      ? "gateway"
      : data.manualInstructions
        ? "manual"
        : "gateway",
  );
  const [planReference, setPlanReference] = useState("");
  const [planReview, setPlanReview] = useState(false);
  const [planError, setPlanError] = useState("");
  const [failedPlanOrderId, setFailedPlanOrderId] = useState<string | null>(
    null,
  );
  const [planRequestId, setPlanRequestId] = useState<string>(() => makeUuid());

  // Shared status & admin state
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [adminOrderFilter, setAdminOrderFilter] = useState<
    "all" | "verify" | "working" | "done"
  >("all");
  const [confirmOrderPayId, setConfirmOrderPayId] = useState<string | null>(
    null,
  );
  const [cv, setCv] = useState("");
  const [letter, setLetter] = useState("");

  const submittingRef = useRef(false);
  const savingDraftRef = useRef<Promise<OrderDraft | null>>(
    Promise.resolve(null),
  );
  const activeDraftIdRef = useRef<string | null>(null);
  const lastPresetSeq = useRef<number | null>(preset?.seq ?? null);
  const t = (id: string, en: string) => tr(lang, id, en);

  useEffect(() => {
    activeDraftIdRef.current = activeDraftId;
  }, [activeDraftId]);

  useEffect(() => {
    if (preset && preset.seq !== lastPresetSeq.current) {
      lastPresetSeq.current = preset.seq;
      setSection("service");
      setStep("details");
      setActiveDraftId(null);
      activeDraftIdRef.current = null;
      setRequestId(makeUuid());
      setServiceProduct(preset.product);
      setLanguage(preset.language);
      setDraftDirty(false);
      setDraftSaveState("idle");
      setDraftSaveError("");
      setFieldErrors({});
      setPaymentError("");
      setFailedOrderId(null);
    }
  }, [preset]);

  const servicePrice = resolveServicePrice(data, serviceProduct);
  const hasAnyPaymentMethod = Boolean(data.manualInstructions || data.gateway);
  const selectedPlan = data.plans.find((plan) => plan.code === planCode);
  const now = new Date().toISOString();

  const orderDrafts = data.orderDrafts ?? [];
  const serviceOrders = data.orders.filter(
    (item) => item.product === "cv" || item.product === "bundle",
  );
  const planOrders = data.orders.filter(
    (item) => item.product === "weekly" || item.product === "monthly",
  );

  const stepLabels: readonly { id: ServiceStep; label: [string, string] }[] = [
    { id: "details", label: ["Isi data", "Details"] },
    { id: "review", label: ["Tinjau pesanan", "Review order"] },
    { id: "payment", label: ["Pembayaran", "Payment"] },
    { id: "status", label: ["Pesanan saya", "My orders"] },
  ];
  const currentStepIndex = stepLabels.findIndex((s) => s.id === step);

  const hasDraftInput = Boolean(
    targetRole.trim() ||
      experienceNotes.trim() ||
      letterNotes.trim() ||
      reference.trim() ||
      (fullName.trim() && fullName.trim() !== (data.profile.name || "").trim()),
  );

  const persistDraftNow = useCallback(async (): Promise<OrderDraft | null> => {
    if (data.owner) return null;
    const payload: OrderDraftData = {
      fullName: fullName.trim(),
      targetRole: targetRole.trim(),
      contact: contact.trim(),
      experienceNotes,
      letterNotes,
      payment,
      reference: reference.trim(),
      requestId,
    };
    const job = savingDraftRef.current
      .catch(() => null)
      .then(async () => {
        setDraftSaveState("saving");
        setDraftSaveError("");
        try {
          const saved = await workspace<OrderDraft>({
            op: "order-draft-save",
            id: activeDraftIdRef.current ?? undefined,
            product: serviceProduct,
            language,
            data: payload,
          });
          activeDraftIdRef.current = saved.id;
          setActiveDraftId(saved.id);
          setDraftDirty(false);
          setDraftSaveState("saved");
          return saved;
        } catch (error) {
          setDraftSaveState("error");
          setDraftSaveError(
            error instanceof Error && error.message !== "SERVER_ERROR"
              ? message(error, lang)
              : message(new Error("DRAFT_SAVE_FAILED"), lang),
          );
          return null;
        }
      });
    savingDraftRef.current = job;
    return job;
  }, [
    contact,
    data.owner,
    experienceNotes,
    fullName,
    lang,
    language,
    letterNotes,
    payment,
    reference,
    requestId,
    serviceProduct,
    targetRole,
  ]);

  // Debounced autosave of unfinished service order drafts
  useEffect(() => {
    if (data.owner || section !== "service" || step === "status") return;
    if (!draftDirty || !hasDraftInput) return;
    const timer = window.setTimeout(() => {
      void persistDraftNow();
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    data.owner,
    draftDirty,
    hasDraftInput,
    persistDraftNow,
    section,
    step,
  ]);

  // Flush unsaved order draft if user navigates away in workspace
  useEffect(() => {
    if (!registerFlush) return;
    registerFlush(async () => {
      if (!data.owner && draftDirty && hasDraftInput && step !== "status") {
        await persistDraftNow();
      }
    });
    return () => registerFlush(null);
  }, [data.owner, draftDirty, hasDraftInput, persistDraftNow, registerFlush, step]);

  function resumeDraft(draftItem: OrderDraft) {
    activeDraftIdRef.current = draftItem.id;
    setActiveDraftId(draftItem.id);
    setServiceProduct(draftItem.product);
    setLanguage(draftItem.language);
    setFullName(draftItem.data.fullName || data.profile.name || "");
    setTargetRole(draftItem.data.targetRole || "");
    setContact(draftItem.data.contact || data.profile.email || data.email || "");
    setExperienceNotes(draftItem.data.experienceNotes || "");
    setLetterNotes(draftItem.data.letterNotes || "");
    if (draftItem.data.payment) {
      if (
        (draftItem.data.payment === "gateway" && data.gateway) ||
        (draftItem.data.payment === "manual" && data.manualInstructions)
      ) {
        setPayment(draftItem.data.payment);
      }
    }
    setReference(draftItem.data.reference || "");
    setRequestId(draftItem.data.requestId || makeUuid());
    setDraftDirty(false);
    setDraftSaveState("saved");
    setDraftSaveError("");
    setFieldErrors({});
    setPaymentError("");
    setFailedOrderId(null);
    setSection("service");
    setStep("details");
  }

  function startNewDraftFromExpiredOrder(item: Order) {
    const parsed = parseBriefIntoFields(item.brief || "");
    const prod: ServiceProduct = item.product === "bundle" ? "bundle" : "cv";
    activeDraftIdRef.current = null;
    setActiveDraftId(null);
    setRequestId(makeUuid());
    setServiceProduct(prod);
    setLanguage(item.language);
    setFullName(parsed.fullName || data.profile.name || "");
    setTargetRole(parsed.targetRole);
    setContact(parsed.contact || data.profile.email || data.email || "");
    setExperienceNotes(parsed.experienceNotes);
    setLetterNotes(parsed.letterNotes);
    setReference("");
    setDraftDirty(true);
    setDraftSaveState("idle");
    setDraftSaveError("");
    setFieldErrors({});
    setPaymentError("");
    setFailedOrderId(null);
    setSection("service");
    setStep("review");
  }

  function resetForNewServiceOrder() {
    activeDraftIdRef.current = null;
    setActiveDraftId(null);
    setRequestId(makeUuid());
    setTargetRole("");
    setExperienceNotes("");
    setLetterNotes("");
    setReference("");
    setDraftDirty(false);
    setDraftSaveState("idle");
    setDraftSaveError("");
    setFieldErrors({});
    setPaymentError("");
    setFailedOrderId(null);
    setStatus("");
    setStep("details");
  }

  async function execute(action: () => Promise<void>) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setStatus("");
    try {
      await action();
    } catch (error) {
      setStatus(message(error, lang));
      await refresh().catch(() => {});
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  async function removeOrderDraft(draftId: string) {
    await execute(async () => {
      await workspace({ op: "order-draft-delete", id: draftId });
      if (activeDraftIdRef.current === draftId) {
        activeDraftIdRef.current = null;
        setActiveDraftId(null);
        setDraftSaveState("idle");
      }
      await refresh();
    });
  }

  function clearFieldError(name: string) {
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }

  async function handleDetailsSubmit(event: FormEvent) {
    event.preventDefault();
    const errs: Record<string, string> = {};
    if (!fullName.trim()) {
      errs.fullName = t(
        "Isi nama lengkap agar dapat dicantumkan pada dokumen.",
        "Enter your full name for the document.",
      );
    }
    if (!targetRole.trim()) {
      errs.targetRole = t(
        "Isi posisi atau peran yang ingin dilamar.",
        "Enter the target role you are applying for.",
      );
    }
    if (!contact.trim()) {
      errs.contact = t(
        "Isi email atau nomor WhatsApp yang aktif.",
        "Enter an active email or WhatsApp contact.",
      );
    }
    if (experienceNotes.trim().length < 10) {
      errs.experienceNotes = t(
        "Tuliskan ringkasan pengalaman, pendidikan, atau keahlian minimal 10 karakter.",
        "Provide experience, education, or skills summary (at least 10 characters).",
      );
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    await persistDraftNow();
    setStatus("");
    setPaymentError("");
    setStep("review");
  }

  async function submitServicePayment() {
    if (submittingRef.current) return;
    setPaymentError("");
    setStatus("");

    if (servicePrice === null) {
      setPaymentError(
        t(
          "Harga akhir paket belum tersedia pada konfigurasi saat ini.",
          "The final package price is not configured yet.",
        ),
      );
      return;
    }
    if (!hasAnyPaymentMethod) {
      setPaymentError(
        t(
          "Metode pembayaran belum dikonfigurasi pada server ini.",
          "No payment method is configured on this server yet.",
        ),
      );
      return;
    }
    if (payment === "manual" && !reference.trim()) {
      setFieldErrors((prev) => ({
        ...prev,
        reference: t(
          "Isi nomor referensi atau keterangan bukti transfer terlebih dahulu.",
          "Enter your transfer reference number first.",
        ),
      }));
      return;
    }

    submittingRef.current = true;
    setBusy(true);
    try {
      if (failedOrderId && payment === "gateway") {
        const retried = await api<{ url?: string; ok?: boolean }>(
          "/api/workspace",
          { id: failedOrderId },
          "PATCH",
        );
        if (retried.url) {
          window.location.assign(retried.url);
          return;
        }
        setFailedOrderId(null);
        await refresh();
        setLatestOrderId(failedOrderId);
        setStep("status");
        return;
      }

      const brief = composeServiceBrief({
        fullName,
        targetRole,
        contact,
        experienceNotes,
        letterNotes,
        product: serviceProduct,
      });
      const result = await workspace<{ url?: string; orderId?: string }>({
        op: "order",
        product: serviceProduct,
        language,
        brief,
        payment,
        reference: payment === "manual" ? reference.trim() : "",
        requestId,
        draftId: activeDraftIdRef.current ?? undefined,
      });
      if (result.url) {
        window.location.assign(result.url);
        return;
      }
      setFailedOrderId(null);
      setLatestOrderId(result.orderId ?? null);
      activeDraftIdRef.current = null;
      setActiveDraftId(null);
      setRequestId(makeUuid());
      setDraftDirty(false);
      setDraftSaveState("idle");
      setReference("");
      setTargetRole("");
      setExperienceNotes("");
      setLetterNotes("");
      setFieldErrors({});
      await refresh();
      setStep("status");
      setStatus(
        t(
          "Pesanan masuk. Menunggu verifikasi pembayaran.",
          "Order received. Waiting for payment verification.",
        ),
      );
    } catch (error) {
      if (error instanceof ApiError && error.orderId) {
        setFailedOrderId(error.orderId);
      }
      setPaymentError(message(error, lang));
      await refresh().catch(() => {});
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  async function submitPlanPayment() {
    if (submittingRef.current) return;
    setPlanError("");
    setStatus("");

    if (!selectedPlan?.price) {
      setPlanError(
        t(
          "Harga paket langganan belum diatur oleh admin.",
          "This subscription plan price is not configured yet.",
        ),
      );
      return;
    }
    if (!hasAnyPaymentMethod) {
      setPlanError(
        t(
          "Metode pembayaran belum dikonfigurasi pada server ini.",
          "No payment method is configured on this server yet.",
        ),
      );
      return;
    }
    if (planPayment === "manual" && !planReference.trim()) {
      setPlanError(
        t(
          "Isi nomor referensi transfer terlebih dahulu.",
          "Enter your transfer reference first.",
        ),
      );
      return;
    }

    submittingRef.current = true;
    setBusy(true);
    try {
      if (failedPlanOrderId && planPayment === "gateway") {
        const retried = await api<{ url?: string }>(
          "/api/workspace",
          { id: failedPlanOrderId },
          "PATCH",
        );
        if (retried.url) {
          window.location.assign(retried.url);
          return;
        }
      }

      const result = await workspace<{ url?: string; orderId?: string }>({
        op: "order",
        product: planCode,
        language: lang,
        brief: "",
        payment: planPayment,
        reference: planPayment === "manual" ? planReference.trim() : "",
        requestId: planRequestId,
      });
      if (result.url) {
        window.location.assign(result.url);
        return;
      }
      setFailedPlanOrderId(null);
      setPlanRequestId(makeUuid());
      setPlanReview(false);
      setPlanReference("");
      await refresh();
      setStatus(
        t(
          "Pesanan masuk. Menunggu verifikasi pembayaran.",
          "Order received. Waiting for payment verification.",
        ),
      );
    } catch (error) {
      if (error instanceof ApiError && error.orderId) {
        setFailedPlanOrderId(error.orderId);
      }
      setPlanError(message(error, lang));
      await refresh().catch(() => {});
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  async function adminAction(op: string, id: string, drafts?: string[]) {
    await execute(async () => {
      await workspace({ op, id, drafts });
      setOrder(null);
      await refresh();
    });
  }

  function renderOrderDraftCard(draftItem: OrderDraft) {
    const draftPrice = resolveServicePrice(data, draftItem.product);
    return (
      <article className="order-card order-card-draft" key={draftItem.id}>
        <div className="order-card-top">
          <div className="order-row-info">
            <div className="order-row-head">
              <strong>{word(lang, products[draftItem.product])}</strong>
              <span className="order-badge draft">
                {t("Draf · Tersimpan", "Draft · Saved")}
              </span>
            </div>
            <p className="muted">
              {draftItem.language === "id" ? "Bahasa Indonesia" : "English"} ·{" "}
              {draftPrice !== null
                ? money(draftPrice, lang)
                : t("Harga belum diatur", "Price unavailable")}
              {draftItem.data.targetRole
                ? ` · ${draftItem.data.targetRole}`
                : ""}
            </p>
            {(draftItem.data.fullName || draftItem.data.experienceNotes) && (
              <p className="muted order-draft-snippet">
                {draftItem.data.fullName
                  ? `${draftItem.data.fullName}${draftItem.data.experienceNotes ? " · " : ""}`
                  : ""}
                {draftItem.data.experienceNotes.slice(0, 90)}
                {draftItem.data.experienceNotes.length > 90 ? "…" : ""}
              </p>
            )}
          </div>
          <div className="order-card-actions">
            <button
              type="button"
              className="btn-tactile"
              disabled={busy}
              onClick={() => resumeDraft(draftItem)}
            >
              {t("Lanjutkan pesanan", "Resume order")}
            </button>
            <button
              type="button"
              className="quiet danger"
              disabled={busy}
              onClick={() => void removeOrderDraft(draftItem.id)}
            >
              {t("Hapus draf", "Delete draft")}
            </button>
          </div>
        </div>
      </article>
    );
  }

  function renderOrderRow(item: Order) {
    const isLatest = latestOrderId === item.id;
    const isServiceItem = item.product === "cv" || item.product === "bundle";
    const expired = isOrderExpired(item);
    const expanded = expandedOrderId === item.id;
    const badgeClass =
      item.paid_at && item.status === "done"
        ? "order-badge done"
        : item.paid_at
          ? "order-badge working"
          : expired
            ? "order-badge expired"
            : "order-badge pending";

    return (
      <article
        className={
          isLatest ? "order-card is-highlighted" : "order-card"
        }
        key={item.id}
      >
        <div className="order-card-top">
          <div className="order-row-info">
            <div className="order-row-head">
              <strong>{word(lang, products[item.product])}</strong>
              <span className={badgeClass}>
                {describeOrderStatus(item, lang)}
              </span>
            </div>
            <p className="muted">
              {isServiceItem
                ? `${item.language === "id" ? "Bahasa Indonesia" : "English"} · `
                : ""}
              {money(item.amount, lang)}
              {item.payment === "manual" && item.payment_reference
                ? ` · ${t("Ref", "Ref")}: ${item.payment_reference}`
                : ""}
            </p>
          </div>

          <div className="order-card-actions">
            {data.owner && (
              <button
                type="button"
                className="outline"
                disabled={busy}
                onClick={() =>
                  void execute(async () => {
                    setCv("");
                    setLetter("");
                    setOrder(
                      await workspace<Order>({
                        op: "order-open",
                        id: item.id,
                      }),
                    );
                  })
                }
              >
                {t("Buka pesanan", "Open order")}
              </button>
            )}

            {/* State: Belum dibayar (gateway) */}
            {!data.owner && !item.paid_at && item.payment === "gateway" && !expired && (
              <>
                <button
                  type="button"
                  className="btn-tactile"
                  disabled={busy}
                  onClick={() =>
                    void execute(async () => {
                      const result = await api<{ url?: string }>(
                        "/api/workspace",
                        { id: item.id },
                        "PATCH",
                      );
                      if (result.url) window.location.assign(result.url);
                    })
                  }
                >
                  {t("Lanjutkan pembayaran", "Continue payment")}
                </button>
                <button
                  type="button"
                  className="quiet"
                  disabled={busy}
                  onClick={() =>
                    void execute(async () => {
                      await workspace({ op: "payment-refresh", id: item.id });
                      await refresh();
                    })
                  }
                >
                  {t("Cek status", "Check status")}
                </button>
              </>
            )}

            {/* State: Belum dibayar & kedaluwarsa */}
            {!data.owner && !item.paid_at && item.payment === "gateway" && expired && (
              <button
                type="button"
                className="btn-tactile"
                disabled={busy}
                onClick={() => startNewDraftFromExpiredOrder(item)}
              >
                {t("Buat pembayaran baru", "Start new payment")}
              </button>
            )}

            {/* State: Menunggu verifikasi (manual) */}
            {!data.owner && !item.paid_at && item.payment === "manual" && (
              <button
                type="button"
                className="outline"
                aria-expanded={expanded}
                onClick={() =>
                  setExpandedOrderId(expanded ? null : item.id)
                }
              >
                {expanded
                  ? t("Tutup detail", "Hide details")
                  : t("Lihat instruksi pembayaran", "View payment instructions")}
              </button>
            )}

            {/* State: Sedang dikerjakan */}
            {!data.owner && item.paid_at && item.status !== "done" && (
              <button
                type="button"
                className="outline"
                aria-expanded={expanded}
                onClick={() =>
                  setExpandedOrderId(expanded ? null : item.id)
                }
              >
                {expanded
                  ? t("Tutup progres", "Hide progress")
                  : t("Lihat progres", "View progress")}
              </button>
            )}

            {/* State: Selesai -> Unduh CV & surat lamaran sesuai paket */}
            {!data.owner &&
              item.paid_at &&
              item.status === "done" &&
              item.delivery?.map((path, index) => (
                <a
                  className="button btn-tactile"
                  key={path}
                  href={`/api/exports/${item.id}?delivery=${index}`}
                >
                  <DownloadIcon />
                  {item.delivery.length > 1
                    ? path.endsWith("-letter.pdf")
                      ? t("Unduh PDF surat", "Download letter PDF")
                      : t("Unduh PDF CV", "Download CV PDF")
                    : t("Unduh PDF", "Download PDF")}
                </a>
              ))}
          </div>
        </div>

        {/* Expired guidance */}
        {!data.owner && expired && (
          <div className="order-detail-panel">
            <p className="field-error">
              {t(
                "Tautan pembayaran sebelumnya sudah kedaluwarsa. Klik Buat pembayaran baru untuk mengulang transaksi dengan data pesanan yang sama.",
                "The previous checkout link expired. Select Start new payment to reuse your order details.",
              )}
            </p>
          </div>
        )}

        {/* Detail panel: Menunggu verifikasi */}
        {!data.owner && expanded && !item.paid_at && item.payment === "manual" && (
          <div className="order-detail-panel">
            <p className="summary-brief-label">
              {t("Instruksi & status verifikasi", "Instructions & verification status")}
            </p>
            {data.manualInstructions && (
              <p className="plain-text">{data.manualInstructions}</p>
            )}
            <p className="muted">
              {t("Referensi tercatat:", "Recorded reference:")}{" "}
              <strong>{item.payment_reference || "-"}</strong> ·{" "}
              {t(
                "Admin akan memverifikasi transfer sebelum pengerjaan dimulai.",
                "Admin verifies your transfer before starting work.",
              )}
            </p>
          </div>
        )}

        {/* Detail panel: Sedang dikerjakan */}
        {!data.owner && expanded && item.paid_at && item.status !== "done" && (
          <div className="order-detail-panel">
            <p className="summary-brief-label">
              {t("Progres pengerjaan", "Work progress")}
            </p>
            <ol className="order-progress-steps">
              <li className="done">
                {t("1. Pembayaran terverifikasi", "1. Payment verified")}
              </li>
              <li className={item.status === "working" ? "active" : ""}>
                {item.status === "working"
                  ? t(
                      "2. Dokumen sedang disusun oleh tim",
                      "2. Team is preparing your document",
                    )
                  : t(
                      "2. Masuk antrean pengerjaan",
                      "2. Queued for preparation",
                    )}
              </li>
              <li>
                {t(
                  "3. File PDF siap diunduh di Pesanan saya",
                  "3. PDF files ready to download in My orders",
                )}
              </li>
            </ol>
            {data.serviceEstimate && (
              <p className="muted">
                {t("Estimasi pengerjaan:", "Estimated delivery:")}{" "}
                <strong>{data.serviceEstimate}</strong>
              </p>
            )}
          </div>
        )}
      </article>
    );
  }

  return (
    <div className="content">
      <div className="page-heading">
        <div>
          <h1>
            {data.owner
              ? t("Pesanan dan paket", "Orders and plans")
              : t("Pesanan saya", "My orders")}
          </h1>
          {!data.owner && (
            <p className="muted">
              {t(
                "Kelola pesanan Jasa CV (draf tersimpan, pembayaran, progres, dan unduhan PDF) atau lihat Langganan editor.",
                "Manage your CV Service orders (saved drafts, payments, progress, and PDF downloads) or view Editor plans.",
              )}
            </p>
          )}
        </div>
      </div>

      <Notice>{status}</Notice>

      {!data.owner && (
        <>
          <div
            className="orders-mode-tabs"
            role="tablist"
            aria-label={t("Kategori pesanan", "Order category")}
          >
            <button
              type="button"
              role="tab"
              aria-selected={section === "service"}
              className={
                section === "service"
                  ? "orders-mode-tab active"
                  : "orders-mode-tab"
              }
              onClick={() => setSection("service")}
            >
              {t("Jasa CV (sekali pengerjaan)", "CV Service (one-time)")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === "plans"}
              className={
                section === "plans"
                  ? "orders-mode-tab active"
                  : "orders-mode-tab"
              }
              onClick={() => setSection("plans")}
            >
              {t(
                "Langganan editor (mingguan/bulanan)",
                "Editor plans (weekly/monthly)",
              )}
            </button>
          </div>

          {section === "service" && (
            <section className="form-panel checkout-panel">
              <ol
                className="checkout-stepper"
                aria-label={t("Tahapan pesanan jasa CV", "CV service order steps")}
              >
                {stepLabels.map((item, idx) => {
                  const isCurrent = item.id === step;
                  const isDone = idx < currentStepIndex;
                  const canJump =
                    item.id === "status" ||
                    (item.id === "details" && step !== "details") ||
                    (item.id === "review" && step === "payment");
                  return (
                    <li
                      key={item.id}
                      className={
                        isCurrent
                          ? "step-item current"
                          : isDone
                            ? "step-item done"
                            : "step-item"
                      }
                      aria-current={isCurrent ? "step" : undefined}
                    >
                      {canJump ? (
                        <button
                          type="button"
                          className="step-btn"
                          onClick={async () => {
                            if (item.id === "status" && draftDirty && hasDraftInput) {
                              await persistDraftNow();
                              await refresh().catch(() => {});
                            }
                            setPaymentError("");
                            setStep(item.id);
                          }}
                        >
                          <span className="step-num">{idx + 1}</span>
                          <span>{word(lang, item.label)}</span>
                        </button>
                      ) : (
                        <span className="step-label">
                          <span className="step-num">{idx + 1}</span>
                          <span>{word(lang, item.label)}</span>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>

              {/* STEP 1: ISI DATA */}
              {step === "details" && (
                <form
                  className="checkout-form"
                  noValidate
                  onSubmit={(e) => void handleDetailsSubmit(e)}
                >
                  <div className="checkout-block">
                    <div className="checkout-step-head">
                      <h2>{t("1. Isi data pesanan", "1. Enter order details")}</h2>
                      <div className="draft-save-bar">
                        <span
                          className={
                            draftSaveState === "error"
                              ? "draft-pill error"
                              : draftSaveState === "saved"
                                ? "draft-pill saved"
                                : "draft-pill"
                          }
                          role="status"
                        >
                          {draftSaveState === "saving"
                            ? t("Menyimpan draf…", "Saving draft…")
                            : draftSaveState === "saved"
                              ? t("Tersimpan", "Saved")
                              : draftSaveState === "error"
                                ? t("Gagal menyimpan", "Save failed")
                                : draftDirty && hasDraftInput
                                  ? t("Belum disimpan", "Unsaved")
                                  : t("Draf otomatis", "Auto-save ready")}
                        </span>
                        <button
                          type="button"
                          className="quiet"
                          disabled={draftSaveState === "saving"}
                          onClick={() =>
                            void persistDraftNow().then(() => refresh().catch(() => {}))
                          }
                        >
                          {t("Simpan draf", "Save draft")}
                        </button>
                      </div>
                    </div>

                    {draftSaveError && (
                      <div className="recovery-box" role="alert">
                        <p>{draftSaveError}</p>
                        <button
                          type="button"
                          className="outline"
                          onClick={() => void persistDraftNow()}
                        >
                          {t("Coba simpan lagi", "Retry save")}
                        </button>
                      </div>
                    )}

                    <div
                      className="pkg-picker-grid"
                      role="group"
                      aria-label={t("Pilih paket jasa CV", "Choose CV service package")}
                    >
                      {(["cv", "bundle"] as const).map((pkgKey) => {
                        const active = serviceProduct === pkgKey;
                        const price = resolveServicePrice(data, pkgKey);
                        return (
                          <button
                            key={pkgKey}
                            type="button"
                            className={
                              active
                                ? "pkg-choice-card active"
                                : "pkg-choice-card"
                            }
                            aria-pressed={active}
                            onClick={() => {
                              setServiceProduct(pkgKey);
                              setDraftDirty(true);
                              setFailedOrderId(null);
                            }}
                          >
                            <span className="pkg-choice-top">
                              <strong>{word(lang, products[pkgKey])}</strong>
                              <span className="pkg-choice-price">
                                {price !== null
                                  ? (pkgKey === "bundle"
                                      ? t("Mulai ", "From ")
                                      : "") + money(price, lang)
                                  : t("Harga belum diatur", "Price unavailable")}
                              </span>
                            </span>
                            <span className="pkg-choice-desc">
                              {word(lang, serviceDeliverables[pkgKey])}
                            </span>
                            <span className="pkg-choice-term">
                              {t(
                                "Satu kali pengerjaan, tanpa revisi.",
                                "One-time service, no revisions.",
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <fieldset className="checkout-group">
                    <legend>
                      {t("Bahasa & identitas pemesan", "Language & applicant details")}
                    </legend>
                    <div className="fields-grid checkout-fields">
                      <Field label={t("Bahasa dokumen", "Document language")}>
                        <select
                          value={language}
                          onChange={(e) => {
                            setLanguage(e.target.value as Locale);
                            setDraftDirty(true);
                          }}
                        >
                          <option value="id">Bahasa Indonesia</option>
                          <option value="en">English</option>
                        </select>
                      </Field>
                      <Field
                        label={t("Nama lengkap *", "Full name *")}
                        error={fieldErrors.fullName}
                      >
                        <input
                          required
                          autoComplete="name"
                          maxLength={120}
                          value={fullName}
                          onChange={(e) => {
                            setFullName(e.target.value);
                            setDraftDirty(true);
                            clearFieldError("fullName");
                          }}
                          placeholder={t("Contoh: Nadia Pratama", "e.g., Nadia Pratama")}
                        />
                      </Field>
                      <Field
                        label={t("Target posisi *", "Target role *")}
                        error={fieldErrors.targetRole}
                      >
                        <input
                          required
                          maxLength={140}
                          value={targetRole}
                          onChange={(e) => {
                            setTargetRole(e.target.value);
                            setDraftDirty(true);
                            clearFieldError("targetRole");
                          }}
                          placeholder={t(
                            "Contoh: Product Designer / Admin Keuangan",
                            "e.g., Product Designer / Operations Analyst",
                          )}
                        />
                      </Field>
                      <Field
                        label={t(
                          "Kontak aktif (email / WhatsApp) *",
                          "Active contact (email / WhatsApp) *",
                        )}
                        error={fieldErrors.contact}
                      >
                        <input
                          required
                          maxLength={140}
                          value={contact}
                          onChange={(e) => {
                            setContact(e.target.value);
                            setDraftDirty(true);
                            clearFieldError("contact");
                          }}
                          placeholder={t(
                            "Email atau nomor WhatsApp",
                            "Email or WhatsApp number",
                          )}
                        />
                      </Field>
                    </div>
                  </fieldset>

                  <fieldset className="checkout-group">
                    <legend>{t("Materi dokumen wajib", "Required document brief")}</legend>
                    <Field
                      label={t(
                        "Pengalaman, pendidikan, dan keahlian *",
                        "Experience, education, and skills *",
                      )}
                      error={fieldErrors.experienceNotes}
                      hint={t(
                        "Tulis poin pengalaman kerja/magang, jurusan & tahun lulus, serta skill utama.",
                        "Include work or internship highlights, education details, and key skills.",
                      )}
                    >
                      <textarea
                        required
                        rows={5}
                        maxLength={9000}
                        value={experienceNotes}
                        onChange={(e) => {
                          setExperienceNotes(e.target.value);
                          setDraftDirty(true);
                          clearFieldError("experienceNotes");
                        }}
                        placeholder={t(
                          "Contoh: Product Design Intern di Studio Reka (2025-2026), S1 DKV, Figma, riset pengguna...",
                          "Example: Product Design Intern at Reka Studio (2025-2026), B.A. Visual Design, Figma...",
                        )}
                      />
                    </Field>
                    {serviceProduct === "bundle" && (
                      <Field
                        label={t(
                          "Perusahaan tujuan atau catatan surat lamaran (opsional)",
                          "Target company or cover letter notes (optional)",
                        )}
                      >
                        <textarea
                          rows={3}
                          maxLength={2500}
                          value={letterNotes}
                          onChange={(e) => {
                            setLetterNotes(e.target.value);
                            setDraftDirty(true);
                          }}
                          placeholder={t(
                            "Nama perusahaan, lowongan, atau poin khusus yang ingin ditonjolkan di surat lamaran.",
                            "Company name, vacancy, or points you want highlighted in the cover letter.",
                          )}
                        />
                      </Field>
                    )}
                  </fieldset>

                  <div className="checkout-sticky-bar">
                    <div className="checkout-sticky-price">
                      <span className="muted">
                        {word(lang, products[serviceProduct])} ·{" "}
                        {language === "id" ? "Bahasa Indonesia" : "English"}
                      </span>
                      <strong>
                        {servicePrice !== null
                          ? money(servicePrice, lang)
                          : t("Harga akhir belum tersedia", "Final price unavailable")}
                      </strong>
                    </div>
                    <button type="submit" className="btn-tactile">
                      {t("Tinjau pesanan", "Review order")}
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 2: TINJAU PESANAN */}
              {step === "review" && (
                <div className="checkout-review">
                  <h2>{t("2. Tinjau pesanan", "2. Review your order")}</h2>
                  <p className="muted">
                    {t(
                      "Periksa paket, hasil yang diterima, total akhir, dan data sebelum lanjut ke pembayaran.",
                      "Verify package, deliverables, final total, and details before proceeding to payment.",
                    )}
                  </p>

                  <dl className="order-summary-list">
                    <div>
                      <dt>{t("Paket", "Package")}</dt>
                      <dd>{word(lang, products[serviceProduct])}</dd>
                    </div>
                    <div>
                      <dt>{t("Hasil yang diterima", "Deliverables")}</dt>
                      <dd>{word(lang, serviceDeliverables[serviceProduct])}</dd>
                    </div>
                    <div>
                      <dt>{t("Bahasa dokumen", "Document language")}</dt>
                      <dd>
                        {language === "id" ? "Bahasa Indonesia" : "English"}
                      </dd>
                    </div>
                    <div>
                      <dt>{t("Pemesan", "Applicant")}</dt>
                      <dd>
                        {fullName} · {targetRole} ({contact})
                      </dd>
                    </div>
                    <div className="summary-total-row">
                      <dt>{t("Total akhir yang berlaku", "Applicable final total")}</dt>
                      <dd>
                        {servicePrice !== null
                          ? money(servicePrice, lang)
                          : t("Belum tersedia", "Unavailable")}
                      </dd>
                    </div>
                  </dl>

                  <div className="summary-brief-box">
                    <p className="summary-brief-label">
                      {t("Ringkasan materi dokumen", "Document brief summary")}
                    </p>
                    <p className="plain-text">{experienceNotes}</p>
                    {serviceProduct === "bundle" && letterNotes.trim() && (
                      <p className="plain-text muted">
                        {t("Catatan surat lamaran:", "Cover letter notes:")}{" "}
                        {letterNotes}
                      </p>
                    )}
                  </div>

                  <p className="checkout-term-banner">
                    <strong>
                      {t(
                        "Ketentuan: Satu kali pengerjaan, tanpa revisi.",
                        "Terms: One-time service, no revisions.",
                      )}
                    </strong>{" "}
                    {t(
                      "Pastikan nama, posisi tujuan, dan bahasa dokumen sudah tepat sebelum membayar.",
                      "Confirm your name, target role, and document language before paying.",
                    )}
                  </p>

                  {servicePrice === null && (
                    <p className="field-error" role="alert">
                      {t(
                        "Harga akhir paket belum tersedia pada konfigurasi saat ini, sehingga pembayaran belum dapat dilanjutkan.",
                        "The final package price is not configured yet, so payment cannot proceed right now.",
                      )}
                    </p>
                  )}

                  {servicePrice !== null && !hasAnyPaymentMethod && (
                    <p className="field-error" role="alert">
                      {t(
                        "Metode pembayaran belum dikonfigurasi pada server ini. Pesanan belum dapat dibayar saat ini.",
                        "Payment methods are not configured on this server yet.",
                      )}
                    </p>
                  )}

                  <div className="checkout-sticky-bar">
                    <button
                      type="button"
                      className="outline"
                      onClick={() => setStep("details")}
                    >
                      {t("Kembali", "Back")}
                    </button>
                    <button
                      type="button"
                      className="btn-tactile"
                      disabled={servicePrice === null || !hasAnyPaymentMethod}
                      onClick={() => {
                        setPaymentError("");
                        setStep("payment");
                      }}
                    >
                      {t("Lanjut ke pembayaran", "Continue to payment")}
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: PEMBAYARAN */}
              {step === "payment" && (
                <form
                  className="checkout-payment"
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitServicePayment();
                  }}
                >
                  <h2>{t("3. Pembayaran", "3. Payment")}</h2>
                  <div className="payment-summary-strip">
                    <span>
                      <strong>{word(lang, products[serviceProduct])}</strong> ·{" "}
                      {language === "id" ? "Bahasa Indonesia" : "English"}
                    </span>
                    <strong className="price-figure">
                      {servicePrice !== null ? money(servicePrice, lang) : "-"}
                    </strong>
                  </div>

                  {!hasAnyPaymentMethod ? (
                    <p className="field-error" role="alert">
                      {t(
                        "Belum ada metode pembayaran yang aktif di konfigurasi server.",
                        "No payment method is currently active in server settings.",
                      )}
                    </p>
                  ) : (
                    <>
                      <Field label={t("Metode pembayaran", "Payment method")}>
                        <select
                          value={payment}
                          disabled={busy}
                          onChange={(e) => {
                            setPayment(e.target.value as "manual" | "gateway");
                            setDraftDirty(true);
                            setPaymentError("");
                            setFailedOrderId(null);
                          }}
                        >
                          {data.gateway && (
                            <option value="gateway">
                              {t(
                                "Midtrans (pembayaran online)",
                                "Midtrans (online checkout)",
                              )}
                            </option>
                          )}
                          {data.manualInstructions && (
                            <option value="manual">
                              {t(
                                "Transfer bank atau QRIS manual",
                                "Manual bank transfer or QRIS",
                              )}
                            </option>
                          )}
                        </select>
                      </Field>

                      {payment === "manual" && data.manualInstructions && (
                        <div className="payment-instruction-box">
                          <p className="summary-brief-label">
                            {t("Instruksi pembayaran", "Payment instructions")}
                          </p>
                          <p className="plain-text">{data.manualInstructions}</p>
                          <Field
                            label={t(
                              "Referensi transfer *",
                              "Transfer reference *",
                            )}
                            error={fieldErrors.reference}
                            hint={t(
                              "Masukkan kode transaksi, nama pengirim, atau jam transfer agar verifikasi cepat.",
                              "Enter your transaction reference, sender name, or transfer time for verification.",
                            )}
                          >
                            <input
                              required
                              maxLength={150}
                              disabled={busy}
                              value={reference}
                              onChange={(e) => {
                                setReference(e.target.value);
                                setDraftDirty(true);
                                clearFieldError("reference");
                                setPaymentError("");
                              }}
                              placeholder={t(
                                "Contoh: BCA-2511-NADIA",
                                "e.g., BCA-2511-NADIA",
                              )}
                            />
                          </Field>
                        </div>
                      )}

                      {payment === "gateway" && data.gateway && (
                        <div className="payment-instruction-box">
                          <p className="summary-brief-label">
                            {t("Pembayaran Midtrans", "Midtrans checkout")}
                          </p>
                          <p className="muted">
                            {t(
                              "Klik tombol di bawah untuk membuka halaman pembayaran Midtrans. Jika pembayaran belum selesai, transaksi yang sama dapat dilanjutkan dari Pesanan saya selama masih berlaku.",
                              "Select the button below to open Midtrans checkout. If unfinished, you can resume the same transaction from My orders while valid.",
                            )}
                          </p>
                        </div>
                      )}
                    </>
                  )}

                  {paymentError && (
                    <div className="recovery-box" role="alert">
                      <p>
                        <strong>
                          {t(
                            "Proses pembayaran belum berhasil.",
                            "Payment could not be completed.",
                          )}
                        </strong>{" "}
                        {paymentError}
                      </p>
                      <div className="action-row">
                        <button
                          type="button"
                          className="btn-tactile"
                          disabled={busy}
                          onClick={() => void submitServicePayment()}
                        >
                          {t("Coba bayar lagi", "Retry payment")}
                        </button>
                        <button
                          type="button"
                          className="outline"
                          disabled={busy}
                          onClick={() => {
                            setPaymentError("");
                            setStep("status");
                          }}
                        >
                          {t("Lihat pesanan saya", "View my orders")}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="checkout-sticky-bar">
                    <button
                      type="button"
                      className="outline"
                      disabled={busy}
                      onClick={() => {
                        setPaymentError("");
                        setStep("review");
                      }}
                    >
                      {t("Kembali", "Back")}
                    </button>
                    <button
                      type="submit"
                      className="btn-tactile"
                      disabled={
                        busy || servicePrice === null || !hasAnyPaymentMethod
                      }
                    >
                      {busy
                        ? t("Memproses pembayaran…", "Processing payment…")
                        : payment === "gateway"
                          ? t("Bayar via Midtrans", "Pay with Midtrans")
                          : t("Konfirmasi pembayaran", "Confirm payment")}
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 4: PESANAN SAYA / DETAIL PESANAN */}
              {step === "status" && (
                <div className="checkout-status">
                  <div className="page-heading compact">
                    <h2>{t("4. Pesanan saya", "4. My orders")}</h2>
                    <button
                      type="button"
                      className="outline"
                      onClick={resetForNewServiceOrder}
                    >
                      {t("Buat pesanan baru", "Place new order")}
                    </button>
                  </div>
                  {orderDrafts.length === 0 && serviceOrders.length === 0 ? (
                    <p className="empty">
                      {t(
                        "Belum ada draf atau pesanan jasa CV.",
                        "No CV service drafts or orders yet.",
                      )}
                    </p>
                  ) : (
                    <div className="order-cards-list">
                      {orderDrafts.map((item) => renderOrderDraftCard(item))}
                      {serviceOrders.map((item) => renderOrderRow(item))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {section === "plans" && (
            <section className="form-panel">
              <h2>
                {t(
                  "Paket langganan editor (mingguan & bulanan)",
                  "Editor subscription plans (weekly & monthly)",
                )}
              </h2>
              <p className="muted">
                {t(
                  "Terpisah dari Jasa CV. Paket ini menambah kuota ekspor PDF dan asisten AI saat kamu menyusun CV sendiri di editor.",
                  "Separate from the CV writing service. These plans add PDF export and AI credits when building your own CV.",
                )}
              </p>

              {data.subscriptions.length > 0 && (
                <div className="subscription-list">
                  {data.subscriptions.map((period) => {
                    const usedPdf = data.exports.filter(
                      (item) => item.credit_order === period.order_id,
                    ).length;
                    const remainingPdf = Math.max(0, period.exports - usedPdf);
                    return (
                      <p key={period.order_id} className="muted">
                        {period.starts_at > now
                          ? t("Terjadwal", "Upcoming")
                          : period.expires_at > now
                            ? t("Aktif", "Active")
                            : t("Berakhir", "Expired")}{" "}
                        · {new Date(period.starts_at).toLocaleDateString(lang)}{" "}
                        - {new Date(period.expires_at).toLocaleDateString(lang)}{" "}
                        ·{" "}
                        {t(
                          `Kuota ${remainingPdf}/${period.exports} PDF · ${period.ai} AI`,
                          `Quota ${remainingPdf}/${period.exports} PDF · ${period.ai} AI`,
                        )}
                      </p>
                    );
                  })}
                </div>
              )}

              {!planReview ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setPlanError("");
                    setPlanReview(true);
                  }}
                >
                  <div
                    className="pkg-picker-grid"
                    role="group"
                    aria-label={t(
                      "Pilih paket langganan",
                      "Choose subscription plan",
                    )}
                  >
                    {(["weekly", "monthly"] as const).map((code) => {
                      const item = data.plans.find((p) => p.code === code);
                      const active = planCode === code;
                      return (
                        <button
                          key={code}
                          type="button"
                          className={
                            active ? "pkg-choice-card active" : "pkg-choice-card"
                          }
                          aria-pressed={active}
                          onClick={() => {
                            setPlanCode(code);
                            setPlanError("");
                            setFailedPlanOrderId(null);
                          }}
                        >
                          <span className="pkg-choice-top">
                            <strong>{word(lang, products[code])}</strong>
                            <span className="pkg-choice-price">
                              {item?.price
                                ? money(item.price, lang)
                                : t("Harga belum diatur", "Price unavailable")}
                            </span>
                          </span>
                          <span className="pkg-choice-desc">
                            {item
                              ? `${item.description ? `${item.description} · ` : ""}${item.exports} PDF · ${item.ai} AI`
                              : t("Belum dikonfigurasi", "Not configured")}
                          </span>
                          <span className="pkg-choice-term">
                            {t("Perpanjang manual", "Manual renewal")}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="fields-grid">
                    <Field label={t("Pembayaran", "Payment")}>
                      <select
                        value={planPayment}
                        onChange={(e) =>
                          setPlanPayment(e.target.value as "manual" | "gateway")
                        }
                      >
                        {data.gateway && (
                          <option value="gateway">Midtrans</option>
                        )}
                        {data.manualInstructions && (
                          <option value="manual">
                            {t(
                              "Transfer atau QRIS manual",
                              "Manual transfer or QRIS",
                            )}
                          </option>
                        )}
                        {!hasAnyPaymentMethod && (
                          <option value="gateway">
                            {t("Belum tersedia", "Unavailable")}
                          </option>
                        )}
                      </select>
                    </Field>
                    {planPayment === "manual" && data.manualInstructions && (
                      <Field label={t("Referensi transfer", "Transfer reference")}>
                        <input
                          required
                          maxLength={150}
                          value={planReference}
                          onChange={(e) => setPlanReference(e.target.value)}
                        />
                      </Field>
                    )}
                  </div>

                  {planPayment === "manual" && data.manualInstructions && (
                    <p className="plain-text">{data.manualInstructions}</p>
                  )}

                  {!selectedPlan?.price && (
                    <p className="field-error" role="alert">
                      {t(
                        "Harga paket langganan ini belum diatur. Hubungi admin atau pilih paket lain.",
                        "This plan price is not configured yet.",
                      )}
                    </p>
                  )}

                  <div className="checkout-sticky-bar">
                    <strong>
                      {selectedPlan?.price
                        ? money(selectedPlan.price, lang)
                        : t("Harga belum diatur", "Price unavailable")}
                    </strong>
                    <button
                      type="submit"
                      disabled={!selectedPlan?.price || !hasAnyPaymentMethod}
                    >
                      {t("Periksa langganan", "Review plan")}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="checkout-review">
                  <dl className="order-summary-list">
                    <div>
                      <dt>{t("Paket langganan", "Subscription plan")}</dt>
                      <dd>{word(lang, products[planCode])}</dd>
                    </div>
                    <div>
                      <dt>{t("Kuota", "Quota")}</dt>
                      <dd>
                        {selectedPlan?.exports ?? 0} PDF ·{" "}
                        {selectedPlan?.ai ?? 0} AI
                      </dd>
                    </div>
                    <div className="summary-total-row">
                      <dt>{t("Total akhir", "Final total")}</dt>
                      <dd>
                        {selectedPlan?.price
                          ? money(selectedPlan.price, lang)
                          : "-"}
                      </dd>
                    </div>
                  </dl>
                  {planPayment === "manual" && (
                    <p className="muted">
                      {t("Referensi transfer", "Transfer reference")}:{" "}
                      {planReference}
                    </p>
                  )}
                  {planError && (
                    <p className="field-error" role="alert">
                      {planError}
                    </p>
                  )}
                  <div className="checkout-sticky-bar">
                    <button
                      type="button"
                      className="outline"
                      disabled={busy}
                      onClick={() => setPlanReview(false)}
                    >
                      {t("Kembali", "Back")}
                    </button>
                    <button
                      type="button"
                      className="btn-tactile"
                      disabled={busy}
                      onClick={() => void submitPlanPayment()}
                    >
                      {busy
                        ? t("Memproses…", "Processing…")
                        : t("Konfirmasi langganan", "Confirm plan")}
                    </button>
                  </div>
                </div>
              )}

              {planOrders.length > 0 && (
                <div className="rows">
                  <h3>{t("Riwayat langganan", "Plan history")}</h3>
                  <div className="order-cards-list">
                    {planOrders.map((item) => renderOrderRow(item))}
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Order list for Admin or customer overview while editing */}
      {(data.owner ||
        (section === "service" &&
          step !== "status" &&
          (orderDrafts.length > 0 || serviceOrders.length > 0))) && (
        <section className="rows">
          <div className="page-heading compact">
            <h2>
              {data.owner
                ? t("Daftar pesanan", "Order history")
                : t("Pesanan saya", "My orders")}
            </h2>
            {data.owner && (
              <div
                className="filter-pills"
                role="group"
                aria-label={t("Filter pesanan admin", "Filter admin orders")}
              >
                {(
                  [
                    ["all", ["Semua", "All"]],
                    ["verify", ["Menunggu verifikasi", "Needs verification"]],
                    ["working", ["Perlu dikerjakan", "In progress"]],
                    ["done", ["Selesai", "Done"]],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={
                      adminOrderFilter === key
                        ? "filter-pill active"
                        : "filter-pill"
                    }
                    aria-pressed={adminOrderFilter === key}
                    onClick={() => setAdminOrderFilter(key)}
                  >
                    {word(lang, label)}
                  </button>
                ))}
              </div>
            )}
          </div>
          {data.owner && data.orders.length === 0 && (
            <p className="empty">{t("Belum ada pesanan.", "No orders yet.")}</p>
          )}
          <div className="order-cards-list">
            {!data.owner &&
              orderDrafts
                .filter((d) => d.id !== activeDraftId)
                .map((item) => renderOrderDraftCard(item))}
            {(data.owner
              ? data.orders.filter((item) => {
                  if (adminOrderFilter === "verify") return !item.paid_at;
                  if (adminOrderFilter === "working")
                    return Boolean(item.paid_at && item.status !== "done");
                  if (adminOrderFilter === "done")
                    return Boolean(item.paid_at && item.status === "done");
                  return true;
                })
              : serviceOrders
            ).map((item) => renderOrderRow(item))}
          </div>
        </section>
      )}

      {order && (
        <section className="form-panel">
          <h2>{word(lang, products[order.product])}</h2>
          <p className="muted">
            {order.language.toUpperCase()} · {money(order.amount, lang)} ·{" "}
            {order.payment_reference}
          </p>
          <p className="plain-text">{order.brief}</p>
          {!order.paid_at && order.payment === "manual" && (
            confirmOrderPayId === order.id ? (
              <div className="inline-confirm-row" role="group">
                <button
                  type="button"
                  className="btn-tactile"
                  disabled={busy}
                  onClick={() => {
                    setConfirmOrderPayId(null);
                    void adminAction("order-confirm", order.id);
                  }}
                >
                  {t("Konfirmasi dana masuk", "Confirm payment received")}
                </button>
                <button
                  type="button"
                  className="outline"
                  disabled={busy}
                  onClick={() => setConfirmOrderPayId(null)}
                >
                  {t("Batal", "Cancel")}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmOrderPayId(order.id)}
              >
                {t("Verifikasi pembayaran", "Verify payment")}
              </button>
            )
          )}
          {order.paid_at && order.status === "received" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void adminAction("order-start", order.id)}
            >
              {t("Mulai pengerjaan", "Start work")}
            </button>
          )}
          {order.status === "working" && (
            <>
              <div className="fields-grid">
                <Field
                  label={t("Draf CV hasil pengerjaan", "Completed CV draft")}
                >
                  <select value={cv} onChange={(e) => setCv(e.target.value)}>
                    <option value="">-</option>
                    {data.documents
                      .filter(
                        (item) =>
                          item.data.kind === "cv" &&
                          item.data.language === order.language,
                      )
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.data.title}
                        </option>
                      ))}
                  </select>
                </Field>
                {order.product === "bundle" && (
                  <Field
                    label={t(
                      "Draf surat hasil pengerjaan",
                      "Completed cover letter draft",
                    )}
                  >
                    <select
                      value={letter}
                      onChange={(e) => setLetter(e.target.value)}
                    >
                      <option value="">-</option>
                      {data.documents
                        .filter(
                          (item) =>
                            item.data.kind === "letter" &&
                            item.data.language === order.language,
                        )
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.data.title}
                          </option>
                        ))}
                    </select>
                  </Field>
                )}
              </div>
              <button
                type="button"
                disabled={
                  busy || !cv || (order.product === "bundle" && !letter)
                }
                onClick={() =>
                  void adminAction(
                    "order-deliver",
                    order.id,
                    letter ? [cv, letter] : [cv],
                  )
                }
              >
                {t("Kirim hasil PDF", "Deliver PDFs")}
              </button>
            </>
          )}
        </section>
      )}
    </div>
  );
}

function TemplateSettings({
  value,
  lang,
  save,
  busy,
}: {
  value: Template;
  lang: Locale;
  save: (cmd: object) => void;
  busy: boolean;
}) {
  const [data, setData] = useState(value);
  const t = (id: string, en: string) => tr(lang, id, en);
  const order = data.settings.order ?? [...entries];
  return (
    <form
      className="form-panel"
      onSubmit={(e) => {
        e.preventDefault();
        save({ op: "template", data });
      }}
    >
      <h2>
        {value.name} · v{value.version}
      </h2>
      <div className="fields-grid">
        <Field label={t("Nama template", "Template name")}>
          <input
            required
            value={data.name}
            maxLength={250}
            onChange={(e) => setData({ ...data, name: e.target.value })}
          />
        </Field>
        <Field label={t("Deskripsi", "Description")}>
          <input
            value={data.description}
            maxLength={250}
            onChange={(e) => setData({ ...data, description: e.target.value })}
          />
        </Field>
        <Field label="Font">
          <select
            value={data.settings.font ?? "sans"}
            onChange={(e) =>
              setData({
                ...data,
                settings: {
                  ...data.settings,
                  font: e.target.value as Template["settings"]["font"],
                },
              })
            }
          >
            <option value="sans">Sans serif (Arial)</option>
            <option value="serif">Serif (Georgia)</option>
            {cvFonts.map((font) => (
              <option key={font.id} value={font.id}>
                {font.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("Ukuran teks", "Font size")}>
          <input
            type="number"
            min={9}
            max={12}
            value={data.settings.size ?? 10}
            onChange={(e) =>
              setData({
                ...data,
                settings: { ...data.settings, size: Number(e.target.value) },
              })
            }
          />
        </Field>
        <Field label={t("Aksen judul", "Heading accent")}>
          <input
            type="color"
            value={data.settings.accent ?? "#0e6b4a"}
            onChange={(e) =>
              setData({
                ...data,
                settings: { ...data.settings, accent: e.target.value },
              })
            }
          />
        </Field>
        <Field label={t("Bagian pertama", "First section")}>
          <select
            value={data.settings.order?.[0] ?? ""}
            onChange={(e) => {
              const selected = entries.find(
                (entry) => entry === e.target.value,
              );
              setData({
                ...data,
                settings: {
                  ...data.settings,
                  order: selected
                    ? [selected, ...order.filter((entry) => entry !== selected)]
                    : undefined,
                },
              });
            }}
          >
            <option value="">{t("Bawaan template", "Template default")}</option>
            {entries
              .filter((entry) => entry !== "links")
              .map((entry) => (
                <option key={entry} value={entry}>
                  {word(lang, labels[entry])}
                </option>
              ))}
          </select>
        </Field>
      </div>
      <div className="action-row">
        <label className="check">
          <input
            type="checkbox"
            checked={data.published}
            onChange={(e) => setData({ ...data, published: e.target.checked })}
          />
          {t("Terbitkan", "Publish")}
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={data.premium}
            onChange={(e) => setData({ ...data, premium: e.target.checked })}
          />
          Premium
        </label>
        <button disabled={busy}>
          {t("Simpan versi baru", "Save new version")}
        </button>
      </div>
    </form>
  );
}

function PlanSettings({
  value,
  lang,
  save,
  busy,
}: {
  value: Plan;
  lang: Locale;
  save: (cmd: object) => void;
  busy: boolean;
}) {
  const [data, setData] = useState(value);
  const t = (id: string, en: string) => tr(lang, id, en);
  return (
    <form
      className="form-panel"
      onSubmit={(e) => {
        e.preventDefault();
        save({ op: "plan", data });
      }}
    >
      <h2>{word(lang, products[data.code])}</h2>
      <div className="fields-grid">
        <Field label={t("Harga rupiah", "Price in rupiah")}>
          <input
            type="number"
            min={1}
            value={data.price ?? ""}
            onChange={(e) =>
              setData({
                ...data,
                price: e.target.value ? Number(e.target.value) : null,
              })
            }
          />
        </Field>
        <Field label={t("Jatah PDF", "PDF allowance")}>
          <input
            type="number"
            min={0}
            max={1000}
            value={data.exports}
            onChange={(e) =>
              setData({ ...data, exports: Number(e.target.value) })
            }
          />
        </Field>
        <Field label={t("Jatah AI", "AI allowance")}>
          <input
            type="number"
            min={0}
            max={1000}
            value={data.ai}
            onChange={(e) => setData({ ...data, ai: Number(e.target.value) })}
          />
        </Field>
        <Field label={t("Fasilitas", "Benefits")}>
          <input
            value={data.description}
            maxLength={250}
            onChange={(e) => setData({ ...data, description: e.target.value })}
          />
        </Field>
      </div>
      <button disabled={busy}>{t("Simpan paket", "Save plan")}</button>
    </form>
  );
}

export function Settings({ lang, data, refresh }: Props) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const t = (id: string, en: string) => tr(lang, id, en);
  async function save(cmd: object) {
    setBusy(true);
    setStatus("");
    try {
      await workspace(cmd);
      await refresh();
      setStatus(t("Pengaturan disimpan.", "Settings saved."));
    } catch (error) {
      setStatus(message(error, lang));
    } finally {
      setBusy(false);
    }
  }
  const latest = data.templates.filter(
    (item) =>
      !data.templates.some(
        (other) => other.slug === item.slug && other.version > item.version,
      ),
  );
  return (
    <div className="content narrow">
      <h1>{t("Pengaturan admin", "Owner settings")}</h1>
      <Notice>{status}</Notice>
      {latest.map((item) => (
        <TemplateSettings
          key={`${item.slug}:${item.version}`}
          value={item}
          lang={lang}
          busy={busy}
          save={(cmd) => void save(cmd)}
        />
      ))}
      {data.plans.map((item) => (
        <PlanSettings
          key={item.code}
          value={item}
          lang={lang}
          busy={busy}
          save={(cmd) => void save(cmd)}
        />
      ))}
    </div>
  );
}

const impactServiceLabels: Record<ImpactServiceType, [string, string]> = {
  cv: ["CV PDF", "CV PDF"],
  bundle: ["CV + Surat Lamaran", "CV + Cover Letter"],
  review: ["Review & Konsultasi", "Review & Consultation"],
};

export function ImpactManager({ lang, data, refresh }: Props) {
  const initialMetrics = data.impactMetrics ?? {
    extra_helped_clients: 0,
    extra_documents: 0,
    interview_rate_note: "",
  };
  const [extraHelped, setExtraHelped] = useState(
    String(initialMetrics.extra_helped_clients),
  );
  const [extraDocs, setExtraDocs] = useState(
    String(initialMetrics.extra_documents),
  );
  const [rateNote, setRateNote] = useState(initialMetrics.interview_rate_note);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [roleTitle, setRoleTitle] = useState("");
  const [serviceType, setServiceType] = useState<ImpactServiceType>("bundle");
  const [docsCount, setDocsCount] = useState("2");
  const [outcome, setOutcome] = useState("");
  const [helpedAt, setHelpedAt] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [published, setPublished] = useState(true);
  const [search, setSearch] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const t = (id: string, en: string) => tr(lang, id, en);
  const records = data.impactRecords ?? [];
  const q = search.trim().toLowerCase();
  const filtered = records.filter(
    (item) =>
      !q ||
      item.role_title.toLowerCase().includes(q) ||
      item.outcome.toLowerCase().includes(q),
  );

  const doneOrders = data.orders.filter(
    (o) => o.status === "done" && (o.product === "cv" || o.product === "bundle"),
  ).length;
  const totalShownApplicants =
    doneOrders +
    records.filter((r) => r.published).length +
    Math.max(0, Number(extraHelped) || 0);

  function startCreate() {
    setEditingId(null);
    setRoleTitle("");
    setServiceType("bundle");
    setDocsCount("2");
    setOutcome("");
    setHelpedAt(new Date().toISOString().slice(0, 10));
    setPublished(true);
    setFormOpen(true);
    setStatus("");
  }

  function startEdit(item: ImpactRecord) {
    setEditingId(item.id);
    setRoleTitle(item.role_title);
    setServiceType(item.service_type);
    setDocsCount(String(item.docs_count));
    setOutcome(item.outcome);
    setHelpedAt(item.helped_at);
    setPublished(item.published);
    setFormOpen(true);
    setStatus("");
  }

  async function saveMetrics(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    try {
      await workspace({
        op: "impact-metrics",
        data: {
          extra_helped_clients: Math.max(0, Math.trunc(Number(extraHelped) || 0)),
          extra_documents: Math.max(0, Math.trunc(Number(extraDocs) || 0)),
          interview_rate_note: rateNote.trim(),
        },
      });
      await refresh();
      setStatus(
        t(
          "Angka kuantitatif beranda disimpan.",
          "Homepage quantitative figures saved.",
        ),
      );
    } catch (error) {
      setStatus(message(error, lang));
    } finally {
      setBusy(false);
    }
  }

  async function saveRecord(event: FormEvent) {
    event.preventDefault();
    if (roleTitle.trim().length < 2) {
      setStatus(
        t(
          "Isi bidang atau target posisi minimal 2 karakter.",
          "Enter a role or field (at least 2 characters).",
        ),
      );
      return;
    }
    setBusy(true);
    setStatus("");
    const payload = {
      role_title: roleTitle.trim(),
      service_type: serviceType,
      docs_count: Math.min(10, Math.max(1, Math.trunc(Number(docsCount) || 1))),
      outcome: outcome.trim(),
      helped_at: helpedAt,
      published,
    };
    try {
      if (editingId) {
        await workspace({ op: "impact-update", id: editingId, data: payload });
      } else {
        await workspace({ op: "impact-create", data: payload });
      }
      await refresh();
      setFormOpen(false);
      setEditingId(null);
      setStatus(
        editingId
          ? t("Catatan bantuan diperbarui.", "Service record updated.")
          : t("Catatan bantuan ditambahkan.", "Service record added."),
      );
    } catch (error) {
      setStatus(message(error, lang));
    } finally {
      setBusy(false);
    }
  }

  async function removeRecord(id: string) {
    setBusy(true);
    setStatus("");
    try {
      await workspace({ op: "impact-delete", id });
      setConfirmDeleteId(null);
      if (editingId === id) {
        setFormOpen(false);
        setEditingId(null);
      }
      await refresh();
      setStatus(t("Catatan bantuan dihapus.", "Service record deleted."));
    } catch (error) {
      setStatus(message(error, lang));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="content narrow">
      <div className="page-heading">
        <div>
          <h1>{t("Catatan bantuan & angka beranda", "Service impact & records")}</h1>
          <p className="muted">
            {t(
              `Kelola jumlah klien yang dibantu lewat WhatsApp atau pemesanan offline agar tampil transparan di beranda (${totalShownApplicants} pencari kerja tercatat).`,
              `Manage WhatsApp and offline client records shown on the public homepage (${totalShownApplicants} applicants recorded).`,
            )}
          </p>
        </div>
        <button type="button" onClick={startCreate}>
          {t("Tambah catatan bantuan", "Add service record")}
        </button>
      </div>

      <Notice>{status}</Notice>

      <form className="form-panel" onSubmit={(e) => void saveMetrics(e)}>
        <h2>{t("Penyesuaian angka beranda", "Homepage quantitative totals")}</h2>
        <div className="fields-grid">
          <Field
            label={t("Klien tambahan (WhatsApp/offline)", "Extra clients helped (WhatsApp/offline)")}
          >
            <input
              type="number"
              min={0}
              max={100000}
              value={extraHelped}
              onChange={(e) => setExtraHelped(e.target.value)}
            />
          </Field>
          <Field
            label={t("Dokumen PDF tambahan disusun", "Extra PDF documents prepared")}
          >
            <input
              type="number"
              min={0}
              max={500000}
              value={extraDocs}
              onChange={(e) => setExtraDocs(e.target.value)}
            />
          </Field>
        </div>
        <Field
          label={t("Catatan ringkas layanan (opsional)", "Short service note (optional)")}
          hint={t(
            "Contoh: Rata-rata pengerjaan 1-2 hari kerja",
            "Example: Average turnaround 1-2 business days",
          )}
        >
          <input
            maxLength={120}
            value={rateNote}
            onChange={(e) => setRateNote(e.target.value)}
            placeholder={t(
              "Contoh: Rata-rata pengerjaan 1-2 hari kerja",
              "e.g., Average 1-2 business days",
            )}
          />
        </Field>
        <button type="submit" disabled={busy}>
          {t("Simpan angka beranda", "Save quantitative totals")}
        </button>
      </form>

      {formOpen && (
        <form className="form-panel" onSubmit={(e) => void saveRecord(e)}>
          <h2>
            {editingId
              ? t("Edit catatan bantuan", "Edit service record")
              : t("Tambah catatan bantuan", "New service record")}
          </h2>
          <div className="fields-grid">
            <Field label={t("Posisi atau bidang (anonim) *", "Role or field (anonymous) *")}>
              <input
                required
                minLength={2}
                maxLength={120}
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder={t("Contoh: Fresh Graduate Akuntansi", "e.g., Junior Accountant")}
              />
            </Field>
            <Field label={t("Jenis layanan", "Service type")}>
              <select
                value={serviceType}
                onChange={(e) => {
                  const val = e.target.value as ImpactServiceType;
                  setServiceType(val);
                  if (!editingId) setDocsCount(val === "bundle" ? "2" : "1");
                }}
              >
                <option value="cv">CV PDF</option>
                <option value="bundle">
                  {t("CV + Surat Lamaran", "CV + Cover Letter")}
                </option>
                <option value="review">
                  {t("Review & Konsultasi", "Review & Consultation")}
                </option>
              </select>
            </Field>
            <Field label={t("Jumlah dokumen PDF", "PDF document count")}>
              <input
                type="number"
                min={1}
                max={10}
                value={docsCount}
                onChange={(e) => setDocsCount(e.target.value)}
              />
            </Field>
            <Field label={t("Tanggal bantu", "Date helped")}>
              <input
                type="date"
                required
                value={helpedAt}
                onChange={(e) => setHelpedAt(e.target.value)}
              />
            </Field>
          </div>
          <Field label={t("Hasil / ringkasan", "Outcome / summary")}>
            <input
              maxLength={160}
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              placeholder={t(
                "Contoh: Dipanggil wawancara admin operasional",
                "e.g., Invited for operations interview",
              )}
            />
          </Field>
          <label className="check">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
            />
            {t("Tampilkan di halaman beranda", "Show on public homepage")}
          </label>
          <div className="action-row">
            <button type="submit" disabled={busy}>
              {editingId
                ? t("Simpan perubahan", "Save changes")
                : t("Simpan catatan", "Save record")}
            </button>
            <button
              type="button"
              className="outline"
              disabled={busy}
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
            >
              {t("Batal", "Cancel")}
            </button>
          </div>
        </form>
      )}

      <div className="page-heading compact">
        <h2>{t("Daftar catatan bantuan", "Service records")}</h2>
        <Field label={t("Cari catatan", "Search records")}>
          <input
            type="search"
            value={search}
            placeholder={t("Posisi atau hasil…", "Role or outcome…")}
            onChange={(e) => setSearch(e.target.value)}
          />
        </Field>
      </div>

      <div className="rows">
        {filtered.length === 0 ? (
          <p className="empty">
            {t(
              "Belum ada catatan bantuan. Tambahkan riwayat layanan anonim untuk memperkuat angka bukti di beranda.",
              "No service records yet. Add anonymous service logs to power public impact figures.",
            )}
          </p>
        ) : (
          filtered.map((item) => {
            const confirming = confirmDeleteId === item.id;
            return (
              <div className="row" key={item.id}>
                <div>
                  <div className="order-row-head">
                    <strong>{item.role_title}</strong>
                    <span
                      className={
                        item.published ? "order-badge done" : "order-badge pending"
                      }
                    >
                      {item.published
                        ? t("Tampil", "Published")
                        : t("Arsip", "Hidden")}
                    </span>
                  </div>
                  <p className="muted">
                    {word(lang, impactServiceLabels[item.service_type])} ·{" "}
                    {item.docs_count} PDF · {item.helped_at}
                    {item.outcome ? ` · ${item.outcome}` : ""}
                  </p>
                </div>
                <div className="action-row">
                  {!confirming ? (
                    <>
                      <button
                        type="button"
                        className="quiet"
                        onClick={() => startEdit(item)}
                      >
                        {t("Edit", "Edit")}
                      </button>
                      <button
                        type="button"
                        className="quiet danger"
                        onClick={() => setConfirmDeleteId(item.id)}
                      >
                        {t("Hapus", "Delete")}
                      </button>
                    </>
                  ) : (
                    <div className="inline-confirm-row" role="group">
                      <button
                        type="button"
                        className="outline danger"
                        disabled={busy}
                        onClick={() => void removeRecord(item.id)}
                      >
                        {t("Ya, hapus", "Confirm delete")}
                      </button>
                      <button
                        type="button"
                        className="quiet"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        {t("Batal", "Cancel")}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
