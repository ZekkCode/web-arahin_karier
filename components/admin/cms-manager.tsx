"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Eye, Plus, Trash2, Upload } from "lucide-react";
import { AdminToast } from "./admin-toast";
import { canManageContent, canManagePricing } from "@/lib/admin-auth";
import {
  buildDefaultPromoWhatsAppHref,
  DEFAULT_PUBLIC_CMS,
  type AdminRole,
  type CmsCompany,
  type CmsFaq,
  type CmsPromoPopup,
  type CmsService,
  type CmsSiteSettings,
  type CmsTestimonial,
} from "@/lib/cms";
import {
  loadLocalCms,
  loadLocalServices,
  saveLocalCms,
  saveLocalServices,
} from "@/lib/local-demo-store";
import { tr, type Locale } from "@/lib/model";
import { PromoPopup } from "../promo-popup";

type CmsTab =
  | "testimonials"
  | "faqs"
  | "services"
  | "companies"
  | "promos"
  | "settings";

const emptyTestimonial = {
  initials: "",
  name: "",
  role_id: "",
  role_en: "",
  service_id: "Jasa CV PDF",
  service_en: "CV PDF Service",
  quote_id: "",
  quote_en: "",
  channel: "wa" as "wa" | "editor",
  sort_order: 10,
  published: true,
};

const emptyFaq = {
  question_id: "",
  question_en: "",
  answer_id: "",
  answer_en: "",
  sort_order: 10,
  published: true,
};

const emptyCompany = {
  name: "",
  logo_url: "/assets/logos/",
  row_group: "top" as "top" | "bottom",
  width: 110,
  height: 32,
  is_tall: false,
  sort_order: 10,
  published: true,
};

const emptyPromoPopup = {
  badge_id: "Jasa CV ATS Siap Kirim",
  badge_en: "Ready-to-Send ATS CV",
  title_id: "",
  title_en: "",
  description_id: "",
  description_en: "",
  cta_label_id: "Pesan Jasa CV via WhatsApp",
  cta_label_en: "Order CV Service on WhatsApp",
  cta_href: buildDefaultPromoWhatsAppHref(),
  image_url: "/assets/service-preview-bundle.webp",
  interval_minutes: 5,
  open_in_new_tab: true,
  sort_order: 1,
  published: true,
};

export function CmsManager({
  lang,
  role,
  setupMode,
}: {
  lang: Locale;
  role: AdminRole;
  setupMode: boolean;
}) {
  const [tab, setTab] = useState<CmsTab>("testimonials");
  const [testimonials, setTestimonials] = useState<CmsTestimonial[]>(
    DEFAULT_PUBLIC_CMS.testimonials,
  );
  const [faqs, setFaqs] = useState<CmsFaq[]>(DEFAULT_PUBLIC_CMS.faqs);
  const [services, setServices] = useState<CmsService[]>(() =>
    setupMode ? loadLocalServices(DEFAULT_PUBLIC_CMS.services) : DEFAULT_PUBLIC_CMS.services,
  );
  const [companies, setCompanies] = useState<CmsCompany[]>(
    DEFAULT_PUBLIC_CMS.companies,
  );
  const [promoPopups, setPromoPopups] = useState<CmsPromoPopup[]>(
    DEFAULT_PUBLIC_CMS.promoPopups,
  );
  const [siteSettings, setSiteSettings] = useState<CmsSiteSettings>(
    DEFAULT_PUBLIC_CMS.settings,
  );

  const [editingTestId, setEditingTestId] = useState<string | null>(null);
  const [testForm, setTestForm] = useState(emptyTestimonial);

  const [editingFaqId, setEditingFaqId] = useState<string | null>(null);
  const [faqForm, setFaqForm] = useState(emptyFaq);

  const [editingCompId, setEditingCompId] = useState<string | null>(null);
  const [compForm, setCompForm] = useState(emptyCompany);

  const [editingPromoId, setEditingPromoId] = useState<string | null>(null);
  const [promoForm, setPromoForm] = useState(emptyPromoPopup);
  const [previewPromo, setPreviewPromo] = useState<CmsPromoPopup | null>(null);

  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const t = (id: string, en: string) => tr(lang, id, en);
  const canEditContent = canManageContent(role);
  const canEditPricing = canManagePricing(role);

  const applyCmsData = useCallback(
    (data: {
      testimonials?: CmsTestimonial[];
      faqs?: CmsFaq[];
      services?: CmsService[];
      companies?: CmsCompany[];
      promoPopups?: CmsPromoPopup[];
      settings?: CmsSiteSettings;
    }) => {
      if (setupMode) {
        const local = loadLocalCms({
          testimonials: data.testimonials ?? DEFAULT_PUBLIC_CMS.testimonials,
          faqs: data.faqs ?? DEFAULT_PUBLIC_CMS.faqs,
          services: data.services ?? DEFAULT_PUBLIC_CMS.services,
          companies: data.companies ?? DEFAULT_PUBLIC_CMS.companies,
          promoPopups: data.promoPopups ?? DEFAULT_PUBLIC_CMS.promoPopups,
          settings: data.settings ?? DEFAULT_PUBLIC_CMS.settings,
        });
        setTestimonials(local.testimonials);
        setFaqs(local.faqs);
        setServices(local.services);
        setCompanies(local.companies);
        setPromoPopups(local.promoPopups);
        setSiteSettings(local.settings);
        return;
      }
      setTestimonials(data.testimonials ?? []);
      setFaqs(data.faqs ?? []);
      setServices(data.services ?? []);
      setCompanies(data.companies ?? []);
      if (data.promoPopups) setPromoPopups(data.promoPopups);
      if (data.settings) setSiteSettings(data.settings);
    },
    [setupMode],
  );

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/cms", { cache: "no-store" });
    if (!res.ok) return;
    applyCmsData(await res.json());
  }, [applyCmsData]);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/cms", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) applyCmsData(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [applyCmsData]);

  async function mutate(payload: Record<string, unknown>, okMsg: string) {
    if (setupMode) {
      const op = String(payload.op || "");
      const id = typeof payload.id === "string" ? payload.id : "";
      const data = (payload.data ?? {}) as Record<string, unknown>;
      const makeId = () =>
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `local-${Date.now()}`;

      let nextTestimonials = testimonials;
      let nextFaqs = faqs;
      let nextServices = services;
      let nextCompanies = companies;
      let nextPromos = promoPopups;
      let nextSettings = siteSettings;

      const applyReorder = <T extends { id: string; sort_order: number }>(
        list: T[],
      ): T[] => {
        const items = Array.isArray(data.items)
          ? (data.items as { id: string; sort_order: number }[])
          : [];
        const orderMap = new Map(items.map((x) => [x.id, x.sort_order]));
        return [...list]
          .map((row) => ({
            ...row,
            sort_order: orderMap.get(row.id) ?? row.sort_order,
          }))
          .sort((a, b) => a.sort_order - b.sort_order);
      };

      switch (op) {
        case "testimonial-create":
          nextTestimonials = [
            ...testimonials,
            { ...(data as Omit<CmsTestimonial, "id">), id: makeId() },
          ];
          break;
        case "testimonial-update":
          nextTestimonials = testimonials.map((row) =>
            row.id === id ? { ...row, ...(data as Partial<CmsTestimonial>), id } : row,
          );
          break;
        case "testimonial-delete":
          nextTestimonials = testimonials.filter((row) => row.id !== id);
          break;
        case "testimonial-reorder":
          nextTestimonials = applyReorder(testimonials);
          break;
        case "faq-create":
          nextFaqs = [...faqs, { ...(data as Omit<CmsFaq, "id">), id: makeId() }];
          break;
        case "faq-update":
          nextFaqs = faqs.map((row) =>
            row.id === id ? { ...row, ...(data as Partial<CmsFaq>), id } : row,
          );
          break;
        case "faq-delete":
          nextFaqs = faqs.filter((row) => row.id !== id);
          break;
        case "faq-reorder":
          nextFaqs = applyReorder(faqs);
          break;
        case "company-create":
          nextCompanies = [
            ...companies,
            { ...(data as Omit<CmsCompany, "id">), id: makeId() },
          ];
          break;
        case "company-update":
          nextCompanies = companies.map((row) =>
            row.id === id ? { ...row, ...(data as Partial<CmsCompany>), id } : row,
          );
          break;
        case "company-delete":
          nextCompanies = companies.filter((row) => row.id !== id);
          break;
        case "company-reorder":
          nextCompanies = applyReorder(companies);
          break;
        case "promo-create":
          nextPromos = [
            ...promoPopups,
            { ...(data as Omit<CmsPromoPopup, "id">), id: makeId() },
          ];
          break;
        case "promo-update":
          nextPromos = promoPopups.map((row) =>
            row.id === id ? { ...row, ...(data as Partial<CmsPromoPopup>), id } : row,
          );
          break;
        case "promo-delete":
          nextPromos = promoPopups.filter((row) => row.id !== id);
          if (editingPromoId === id) {
            setEditingPromoId(null);
            setPromoForm(emptyPromoPopup);
          }
          break;
        case "promo-reorder":
          nextPromos = applyReorder(promoPopups);
          break;
        case "service-update": {
          const svc = data as CmsService;
          nextServices = services.map((row) =>
            row.product === svc.product ? { ...row, ...svc } : row,
          );
          break;
        }
        case "site-settings-update":
        case "site-copy-update":
          nextSettings = { ...siteSettings, ...(data as Partial<CmsSiteSettings>) };
          break;
        case "seed-defaults":
          nextTestimonials = DEFAULT_PUBLIC_CMS.testimonials;
          nextFaqs = DEFAULT_PUBLIC_CMS.faqs;
          nextServices = DEFAULT_PUBLIC_CMS.services;
          nextCompanies = DEFAULT_PUBLIC_CMS.companies;
          nextPromos = DEFAULT_PUBLIC_CMS.promoPopups;
          nextSettings = DEFAULT_PUBLIC_CMS.settings;
          break;
        default:
          return false;
      }

      setTestimonials(nextTestimonials);
      setFaqs(nextFaqs);
      setServices(nextServices);
      setCompanies(nextCompanies);
      setPromoPopups(nextPromos);
      setSiteSettings(nextSettings);
      saveLocalCms({
        testimonials: nextTestimonials,
        faqs: nextFaqs,
        services: nextServices,
        companies: nextCompanies,
        promoPopups: nextPromos,
        settings: nextSettings,
      });
      setStatus(`${okMsg} (Mode lokal, langsung live di beranda)`);
      return true;
    }
    setBusy(true);
    setStatus("");
    try {
      const res = await fetch("/api/admin/cms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setStatus(
          `${t("Gagal menyimpan:", "Save failed:")} ${err.error || res.status}`,
        );
        return false;
      }
      setStatus(okMsg);
      await load();
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function uploadAsset(
    file: File,
    folder: "logos" | "services" | "promos",
    onUploaded: (url: string) => void,
  ) {
    if (setupMode) {
      if (file.size > 2 * 1024 * 1024) {
        setStatus(t("Ukuran gambar maksimal 2 MB.", "Max image size is 2 MB."));
        return;
      }
      setBusy(true);
      setStatus("");
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("READ_ERROR"));
          reader.readAsDataURL(file);
        });
        if (dataUrl) {
          onUploaded(dataUrl);
          setStatus(
            t(
              "Gambar siap (mode lokal). Klik Simpan untuk menayangkan.",
              "Image ready (local mode). Click Save to publish.",
            ),
          );
        }
      } catch {
        setStatus(t("Gagal membaca file gambar.", "Could not read image file."));
      } finally {
        setBusy(false);
      }
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("folder", folder);
      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        setStatus(
          `${t("Gagal unggah gambar:", "Upload failed:")} ${data.error || res.status}`,
        );
        return;
      }
      onUploaded(String(data.url));
      setStatus(
        t(
          "Gambar berhasil diunggah. Klik Simpan untuk menayangkan.",
          "Image uploaded. Click Save to publish.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function moveOrder<T extends { id: string; sort_order: number }>(
    list: T[],
    index: number,
    delta: -1 | 1,
    op:
      | "testimonial-reorder"
      | "faq-reorder"
      | "company-reorder"
      | "promo-reorder",
  ) {
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const reordered = [...list];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    await mutate(
      {
        op,
        data: {
          items: reordered.map((item, idx) => ({
            id: item.id,
            sort_order: idx + 1,
          })),
        },
      },
      t("Urutan diperbarui & cache landing disegarkan.", "Order updated & cache refreshed."),
    );
  }

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <h1>{t("Konten & CMS Landing", "Landing Content & CMS")}</h1>
          <p className="admin-page-sub">
            {t(
              "Setiap perubahan tersimpan ke Supabase dan otomatis menyegarkan cache halaman depan.",
              "Every save persists to Supabase and immediately revalidates the public landing cache.",
            )}
          </p>
        </div>
        {canEditPricing && (
          <button
            type="button"
            className="admin-mini-btn"
            disabled={busy}
            onClick={() =>
              void mutate(
                { op: "seed-defaults" },
                t("Data bawaan disinkronkan.", "Default seeds restored."),
              )
            }
          >
            {t("Reset / Sinkronkan Seed Bawaan", "Restore Default Seeds")}
          </button>
        )}
      </div>

      {status && (
        <div className="admin-setup-banner" role="status">
          {status}
        </div>
      )}

      <div className="admin-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "testimonials"}
          className={tab === "testimonials" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => setTab("testimonials")}
        >
          {t("Testimoni", "Testimonials")} ({testimonials.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "faqs"}
          className={tab === "faqs" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => setTab("faqs")}
        >
          FAQ ({faqs.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "services"}
          className={tab === "services" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => setTab("services")}
        >
          {t("Paket & Harga", "Services & Pricing")} ({services.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "companies"}
          className={tab === "companies" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => setTab("companies")}
        >
          {t("Logo Perusahaan", "Companies")} ({companies.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "promos"}
          className={tab === "promos" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => setTab("promos")}
        >
          {t("Popup Promo", "Promo Popups")} ({promoPopups.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "settings"}
          className={tab === "settings" ? "admin-tab-btn is-active" : "admin-tab-btn"}
          onClick={() => setTab("settings")}
        >
          {t("Teks Landing & Situs", "Landing Copy & Site")}
        </button>
      </div>

      {tab === "testimonials" && (
        <>
          {canEditContent && (
            <section className="admin-card">
              <div className="admin-card-head">
                <h2>
                  {editingTestId
                    ? t("Edit Testimoni", "Edit Testimonial")
                    : t("Tambah Testimoni Baru", "Add New Testimonial")}
                </h2>
              </div>
              <form
                className="admin-form-grid"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await mutate(
                    editingTestId
                      ? { op: "testimonial-update", id: editingTestId, data: testForm }
                      : { op: "testimonial-create", data: testForm },
                    t("Testimoni tersimpan & tayang live.", "Testimonial saved."),
                  );
                  if (ok) {
                    setEditingTestId(null);
                    setTestForm(emptyTestimonial);
                  }
                }}
              >
                <div className="admin-field">
                  <label htmlFor="t-name">{t("Nama (Tersamar)", "Display Name")}</label>
                  <input
                    id="t-name"
                    required
                    disabled={busy}
                    placeholder="Put**** K***"
                    value={testForm.name}
                    onChange={(e) => setTestForm({ ...testForm, name: e.target.value })}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="t-init">{t("Inisial (1-4 huruf)", "Initials")}</label>
                  <input
                    id="t-init"
                    required
                    maxLength={4}
                    disabled={busy}
                    placeholder="PK"
                    value={testForm.initials}
                    onChange={(e) => setTestForm({ ...testForm, initials: e.target.value })}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="t-role-id">{t("Peran / Kota (ID)", "Role / City (ID)")}</label>
                  <input
                    id="t-role-id"
                    required
                    disabled={busy}
                    value={testForm.role_id}
                    onChange={(e) => setTestForm({ ...testForm, role_id: e.target.value })}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="t-role-en">{t("Peran / Kota (EN)", "Role / City (EN)")}</label>
                  <input
                    id="t-role-en"
                    required
                    disabled={busy}
                    value={testForm.role_en}
                    onChange={(e) => setTestForm({ ...testForm, role_en: e.target.value })}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="t-svc-id">{t("Label Layanan (ID)", "Service Label (ID)")}</label>
                  <input
                    id="t-svc-id"
                    required
                    disabled={busy}
                    value={testForm.service_id}
                    onChange={(e) => setTestForm({ ...testForm, service_id: e.target.value })}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="t-svc-en">{t("Label Layanan (EN)", "Service Label (EN)")}</label>
                  <input
                    id="t-svc-en"
                    required
                    disabled={busy}
                    value={testForm.service_en}
                    onChange={(e) => setTestForm({ ...testForm, service_en: e.target.value })}
                  />
                </div>
                <div className="admin-field is-full">
                  <label htmlFor="t-quote-id">{t("Pesan Testimoni (ID)", "Quote (ID)")}</label>
                  <textarea
                    id="t-quote-id"
                    required
                    disabled={busy}
                    value={testForm.quote_id}
                    onChange={(e) => setTestForm({ ...testForm, quote_id: e.target.value })}
                  />
                </div>
                <div className="admin-field is-full">
                  <label htmlFor="t-quote-en">{t("Pesan Testimoni (EN)", "Quote (EN)")}</label>
                  <textarea
                    id="t-quote-en"
                    required
                    disabled={busy}
                    value={testForm.quote_en}
                    onChange={(e) => setTestForm({ ...testForm, quote_en: e.target.value })}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="t-chan">{t("Ikon Kanal", "Channel Icon")}</label>
                  <select
                    id="t-chan"
                    disabled={busy}
                    value={testForm.channel}
                    onChange={(e) =>
                      setTestForm({ ...testForm, channel: e.target.value as "wa" | "editor" })
                    }
                  >
                    <option value="wa">WhatsApp</option>
                    <option value="editor">Editor CV Gratis</option>
                  </select>
                </div>
                <div className="admin-field" style={{ alignContent: "end" }}>
                  <label className="admin-check-row">
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={testForm.published}
                      onChange={(e) =>
                        setTestForm({ ...testForm, published: e.target.checked })
                      }
                    />
                    <span>{t("Tayangkan di halaman depan", "Publish on landing page")}</span>
                  </label>
                </div>
                <div className="is-full admin-actions-row" style={{ marginTop: 0 }}>
                  <button
                    type="submit"
                    className="admin-mini-btn is-primary"
                    disabled={busy}
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>
                      {editingTestId
                        ? t("Simpan perubahan", "Save changes")
                        : t("Tambah testimoni", "Add testimonial")}
                    </span>
                  </button>
                  {editingTestId && (
                    <button
                      type="button"
                      className="admin-mini-btn"
                      onClick={() => {
                        setEditingTestId(null);
                        setTestForm(emptyTestimonial);
                      }}
                    >
                      {t("Batal", "Cancel")}
                    </button>
                  )}
                </div>
              </form>
            </section>
          )}

          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Daftar Testimoni", "Testimonials List")}</h2>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t("Nama", "Name")}</th>
                    <th>{t("Layanan", "Service")}</th>
                    <th>{t("Kutipan", "Quote")}</th>
                    <th>Status</th>
                    <th>{t("Aksi", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {testimonials.map((item, idx) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.name}</strong>
                        <div className="admin-page-sub">{item.role_id}</div>
                      </td>
                      <td>{item.service_id}</td>
                      <td style={{ maxWidth: 340 }}>{item.quote_id}</td>
                      <td>
                        <span
                          className={
                            item.published
                              ? "admin-status-badge is-live"
                              : "admin-status-badge"
                          }
                        >
                          {item.published ? "Live" : "Draft"}
                        </span>
                      </td>
                      <td>
                        {canEditContent && (
                          <div className="admin-row-actions">
                            <button
                              type="button"
                              className="admin-mini-btn"
                              aria-label="Naik"
                              disabled={busy || idx === 0}
                              onClick={() =>
                                void moveOrder(testimonials, idx, -1, "testimonial-reorder")
                              }
                            >
                              <ArrowUp size={13} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="admin-mini-btn"
                              aria-label="Turun"
                              disabled={
                                busy || idx === testimonials.length - 1
                              }
                              onClick={() =>
                                void moveOrder(testimonials, idx, 1, "testimonial-reorder")
                              }
                            >
                              <ArrowDown size={13} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="admin-mini-btn"
                              disabled={busy}
                              onClick={() => {
                                setEditingTestId(item.id);
                                setTestForm({
                                  initials: item.initials,
                                  name: item.name,
                                  role_id: item.role_id,
                                  role_en: item.role_en,
                                  service_id: item.service_id,
                                  service_en: item.service_en,
                                  quote_id: item.quote_id,
                                  quote_en: item.quote_en,
                                  channel: item.channel,
                                  sort_order: item.sort_order,
                                  published: item.published,
                                });
                              }}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="admin-mini-btn is-danger"
                              aria-label="Hapus"
                              disabled={busy}
                              onClick={() =>
                                void mutate(
                                  { op: "testimonial-delete", id: item.id },
                                  t("Testimoni dihapus.", "Testimonial deleted."),
                                )
                              }
                            >
                              <Trash2 size={13} aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === "faqs" && (
        <>
          {canEditContent && (
            <section className="admin-card">
              <div className="admin-card-head">
                <h2>
                  {editingFaqId
                    ? t("Edit FAQ", "Edit FAQ")
                    : t("Tambah FAQ Baru", "Add New FAQ")}
                </h2>
              </div>
              <form
                className="admin-form-grid"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await mutate(
                    editingFaqId
                      ? { op: "faq-update", id: editingFaqId, data: faqForm }
                      : { op: "faq-create", data: faqForm },
                    t("FAQ tersimpan & tayang live.", "FAQ saved."),
                  );
                  if (ok) {
                    setEditingFaqId(null);
                    setFaqForm(emptyFaq);
                  }
                }}
              >
                <div className="admin-field">
                  <label htmlFor="f-qid">{t("Pertanyaan (ID)", "Question (ID)")}</label>
                  <input
                    id="f-qid"
                    required
                    disabled={busy}
                    value={faqForm.question_id}
                    onChange={(e) => setFaqForm({ ...faqForm, question_id: e.target.value })}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="f-qen">{t("Pertanyaan (EN)", "Question (EN)")}</label>
                  <input
                    id="f-qen"
                    required
                    disabled={busy}
                    value={faqForm.question_en}
                    onChange={(e) => setFaqForm({ ...faqForm, question_en: e.target.value })}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="f-aid">{t("Jawaban (ID)", "Answer (ID)")}</label>
                  <textarea
                    id="f-aid"
                    required
                    disabled={busy}
                    value={faqForm.answer_id}
                    onChange={(e) => setFaqForm({ ...faqForm, answer_id: e.target.value })}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="f-aen">{t("Jawaban (EN)", "Answer (EN)")}</label>
                  <textarea
                    id="f-aen"
                    required
                    disabled={busy}
                    value={faqForm.answer_en}
                    onChange={(e) => setFaqForm({ ...faqForm, answer_en: e.target.value })}
                  />
                </div>
                <div className="is-full">
                  <label className="admin-check-row">
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={faqForm.published}
                      onChange={(e) =>
                        setFaqForm({ ...faqForm, published: e.target.checked })
                      }
                    />
                    <span>{t("Tayangkan di halaman depan", "Publish on landing page")}</span>
                  </label>
                </div>
                <div className="is-full admin-actions-row" style={{ marginTop: 0 }}>
                  <button
                    type="submit"
                    className="admin-mini-btn is-primary"
                    disabled={busy}
                  >
                    {editingFaqId
                      ? t("Simpan perubahan", "Save changes")
                      : t("Tambah FAQ", "Add FAQ")}
                  </button>
                  {editingFaqId && (
                    <button
                      type="button"
                      className="admin-mini-btn"
                      onClick={() => {
                        setEditingFaqId(null);
                        setFaqForm(emptyFaq);
                      }}
                    >
                      {t("Batal", "Cancel")}
                    </button>
                  )}
                </div>
              </form>
            </section>
          )}

          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Daftar FAQ", "FAQ List")}</h2>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t("Pertanyaan", "Question")}</th>
                    <th>{t("Jawaban", "Answer")}</th>
                    <th>Status</th>
                    <th>{t("Aksi", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {faqs.map((item, idx) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.question_id}</strong>
                      </td>
                      <td>{item.answer_id}</td>
                      <td>
                        <span
                          className={
                            item.published
                              ? "admin-status-badge is-live"
                              : "admin-status-badge"
                          }
                        >
                          {item.published ? "Live" : "Draft"}
                        </span>
                      </td>
                      <td>
                        {canEditContent && (
                          <div className="admin-row-actions">
                            <button
                              type="button"
                              className="admin-mini-btn"
                              aria-label="Naik"
                              disabled={busy || idx === 0}
                              onClick={() =>
                                void moveOrder(faqs, idx, -1, "faq-reorder")
                              }
                            >
                              <ArrowUp size={13} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="admin-mini-btn"
                              aria-label="Turun"
                              disabled={busy || idx === faqs.length - 1}
                              onClick={() =>
                                void moveOrder(faqs, idx, 1, "faq-reorder")
                              }
                            >
                              <ArrowDown size={13} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="admin-mini-btn"
                              disabled={busy}
                              onClick={() => {
                                setEditingFaqId(item.id);
                                setFaqForm({
                                  question_id: item.question_id,
                                  question_en: item.question_en,
                                  answer_id: item.answer_id,
                                  answer_en: item.answer_en,
                                  sort_order: item.sort_order,
                                  published: item.published,
                                });
                              }}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="admin-mini-btn is-danger"
                              aria-label="Hapus"
                              disabled={busy}
                              onClick={() =>
                                void mutate(
                                  { op: "faq-delete", id: item.id },
                                  t("FAQ dihapus.", "FAQ deleted."),
                                )
                              }
                            >
                              <Trash2 size={13} aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === "services" && (
        <section className="admin-card">
          <div className="admin-card-head">
            <h2>{t("Katalog 4 Paket Jasa Karier", "4 Career Service Packages")}</h2>
            {!canEditPricing && (
              <span className="admin-status-badge is-warn">
                {t("Khusus Owner", "Owner Only")}
              </span>
            )}
          </div>
          {services.map((svc, idx) => (
            <div
              key={svc.product}
              style={{
                paddingBottom: "1rem",
                marginBottom: "1rem",
                borderBottom:
                  idx < services.length - 1 ? "1px solid #e2e8e4" : "none",
              }}
            >
              <div className="admin-form-grid">
                <div className="admin-field">
                  <label>{svc.product.toUpperCase()} · {t("Nama (ID)", "Name (ID)")}</label>
                  <input
                    disabled={busy || !canEditPricing}
                    value={svc.name_id}
                    onChange={(e) => {
                      const next = [...services];
                      next[idx] = { ...svc, name_id: e.target.value };
                      setServices(next);
                    }}
                  />
                </div>
                <div className="admin-field">
                  <label>{t("Harga Aktif (Rp)", "Active Price (Rp)")}</label>
                  <input
                    type="number"
                    min={0}
                    disabled={busy || !canEditPricing}
                    value={svc.price}
                    onChange={(e) => {
                      const next = [...services];
                      next[idx] = { ...svc, price: Number(e.target.value) || 0 };
                      setServices(next);
                    }}
                  />
                </div>
                <div className="admin-field">
                  <label>{t("Harga Coret / Promo (Rp)", "Strikethrough Price (Rp)")}</label>
                  <input
                    type="number"
                    min={0}
                    disabled={busy || !canEditPricing}
                    value={svc.compare_at_price ?? 0}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0;
                      const next = [...services];
                      next[idx] = { ...svc, compare_at_price: val > 0 ? val : null };
                      setServices(next);
                    }}
                  />
                </div>
                <div className="admin-field">
                  <label>{t("Badge Promo (ID)", "Promo Badge (ID)")}</label>
                  <input
                    disabled={busy || !canEditPricing}
                    value={svc.badge_id ?? ""}
                    placeholder={t("Contoh: Paling Laris", "e.g. Best Seller")}
                    onChange={(e) => {
                      const next = [...services];
                      next[idx] = { ...svc, badge_id: e.target.value };
                      setServices(next);
                    }}
                  />
                </div>
                <div className="admin-field">
                  <label>{t("Deliverable (ID)", "Deliverable (ID)")}</label>
                  <input
                    disabled={busy || !canEditPricing}
                    value={svc.deliverable_id}
                    onChange={(e) => {
                      const next = [...services];
                      next[idx] = { ...svc, deliverable_id: e.target.value };
                      setServices(next);
                    }}
                  />
                </div>
                <div className="admin-field">
                  <label>{t("Path / URL Pratinjau WebP", "Preview Image URL")}</label>
                  <div className="admin-row-actions">
                    <input
                      disabled={busy || !canEditPricing}
                      value={svc.preview_image}
                      onChange={(e) => {
                        const next = [...services];
                        next[idx] = { ...svc, preview_image: e.target.value };
                        setServices(next);
                      }}
                    />
                    {canEditPricing && (
                      <label className="admin-mini-btn" style={{ cursor: "pointer" }}>
                        <Upload size={13} aria-hidden="true" />
                        <span>{t("Unggah", "Upload")}</span>
                        <input
                          type="file"
                          accept="image/webp,image/png,image/jpeg,image/svg+xml"
                          disabled={busy}
                          style={{ display: "none" }}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              void uploadAsset(f, "services", (url) => {
                                setServices((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, preview_image: url } : row,
                                  ),
                                );
                              });
                            }
                            e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>
              </div>
              {canEditPricing && (
                <div className="admin-actions-row">
                  <label className="admin-check-row">
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={svc.is_starting_price}
                      onChange={(e) => {
                        const next = [...services];
                        next[idx] = { ...svc, is_starting_price: e.target.checked };
                        setServices(next);
                      }}
                    />
                    <span>{t("Tampilkan prefix 'mulai'", "Show 'from' prefix")}</span>
                  </label>
                  <label className="admin-check-row">
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={Boolean(svc.highlight)}
                      onChange={(e) => {
                        const next = [...services];
                        next[idx] = { ...svc, highlight: e.target.checked };
                        setServices(next);
                      }}
                    />
                    <span>{t("Sorot kartu unggulan", "Highlight card")}</span>
                  </label>
                  <button
                    type="button"
                    className="admin-mini-btn is-primary"
                    disabled={busy}
                    onClick={() => {
                      if (setupMode) {
                        saveLocalServices(services);
                        setStatus(
                          t(
                            `Paket ${svc.name_id} tersimpan (mode lokal) & langsung tampil di /pricing dan /services.`,
                            `Package ${svc.name_en} saved locally & active on /pricing and /services.`,
                          ),
                        );
                        return;
                      }
                      void mutate(
                        { op: "service-update", data: services[idx] },
                        t("Paket layanan tersimpan.", "Service package saved."),
                      );
                    }}
                  >
                    {t("Simpan paket", "Save package")}
                  </button>
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {tab === "companies" && (
        <>
          {canEditContent && (
            <section className="admin-card">
              <div className="admin-card-head">
                <h2>
                  {editingCompId
                    ? t("Edit Logo Perusahaan", "Edit Company Logo")
                    : t("Tambah Logo Perusahaan", "Add Company Logo")}
                </h2>
              </div>
              <form
                className="admin-form-grid"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await mutate(
                    editingCompId
                      ? { op: "company-update", id: editingCompId, data: compForm }
                      : { op: "company-create", data: compForm },
                    t("Logo perusahaan tersimpan.", "Company logo saved."),
                  );
                  if (ok) {
                    setEditingCompId(null);
                    setCompForm(emptyCompany);
                  }
                }}
              >
                <div className="admin-field">
                  <label htmlFor="c-name">{t("Nama Perusahaan", "Company Name")}</label>
                  <input
                    id="c-name"
                    required
                    disabled={busy}
                    value={compForm.name}
                    onChange={(e) => setCompForm({ ...compForm, name: e.target.value })}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="c-url">{t("Path / URL Logo (/assets/... atau https://)", "Logo Path / URL")}</label>
                  <div className="admin-row-actions">
                    <input
                      id="c-url"
                      required
                      disabled={busy}
                      value={compForm.logo_url}
                      onChange={(e) => setCompForm({ ...compForm, logo_url: e.target.value })}
                    />
                    <label className="admin-mini-btn" style={{ cursor: "pointer" }}>
                      <Upload size={13} aria-hidden="true" />
                      <span>{t("Unggah", "Upload")}</span>
                      <input
                        type="file"
                        accept="image/webp,image/png,image/jpeg,image/svg+xml"
                        disabled={busy}
                        style={{ display: "none" }}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            void uploadAsset(f, "logos", (url) =>
                              setCompForm((prev) => ({ ...prev, logo_url: url })),
                            );
                          }
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>
                <div className="admin-field">
                  <label htmlFor="c-row">{t("Baris Marquee", "Marquee Row")}</label>
                  <select
                    id="c-row"
                    disabled={busy}
                    value={compForm.row_group}
                    onChange={(e) =>
                      setCompForm({
                        ...compForm,
                        row_group: e.target.value as "top" | "bottom",
                      })
                    }
                  >
                    <option value="top">{t("Baris Atas", "Top Row")}</option>
                    <option value="bottom">{t("Baris Bawah", "Bottom Row")}</option>
                  </select>
                </div>
                <div className="admin-field" style={{ alignContent: "end" }}>
                  <label className="admin-check-row">
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={compForm.published}
                      onChange={(e) =>
                        setCompForm({ ...compForm, published: e.target.checked })
                      }
                    />
                    <span>{t("Tayangkan logo", "Publish logo")}</span>
                  </label>
                </div>
                <div className="is-full admin-actions-row" style={{ marginTop: 0 }}>
                  <button
                    type="submit"
                    className="admin-mini-btn is-primary"
                    disabled={busy}
                  >
                    {editingCompId
                      ? t("Simpan perubahan", "Save changes")
                      : t("Tambah logo", "Add logo")}
                  </button>
                  {editingCompId && (
                    <button
                      type="button"
                      className="admin-mini-btn"
                      onClick={() => {
                        setEditingCompId(null);
                        setCompForm(emptyCompany);
                      }}
                    >
                      {t("Batal", "Cancel")}
                    </button>
                  )}
                </div>
              </form>
            </section>
          )}

          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Daftar Logo Perusahaan", "Company Logos")}</h2>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Logo</th>
                    <th>{t("Nama", "Name")}</th>
                    <th>{t("Baris", "Row")}</th>
                    <th>Status</th>
                    <th>{t("Aksi", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {companies.map((comp) => (
                    <tr key={comp.id}>
                      <td>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          className="admin-logo-thumb"
                          src={comp.logo_url}
                          alt={comp.name}
                        />
                      </td>
                      <td>{comp.name}</td>
                      <td>{comp.row_group}</td>
                      <td>
                        <span
                          className={
                            comp.published
                              ? "admin-status-badge is-live"
                              : "admin-status-badge"
                          }
                        >
                          {comp.published ? "Live" : "Hidden"}
                        </span>
                      </td>
                      <td>
                        {canEditContent && (
                          <div className="admin-row-actions">
                            <button
                              type="button"
                              className="admin-mini-btn"
                              disabled={busy}
                              onClick={() => {
                                setEditingCompId(comp.id);
                                setCompForm({
                                  name: comp.name,
                                  logo_url: comp.logo_url,
                                  row_group: comp.row_group,
                                  width: comp.width,
                                  height: comp.height,
                                  is_tall: comp.is_tall,
                                  sort_order: comp.sort_order,
                                  published: comp.published,
                                });
                              }}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="admin-mini-btn is-danger"
                              aria-label="Hapus"
                              disabled={busy}
                              onClick={() =>
                                void mutate(
                                  { op: "company-delete", id: comp.id },
                                  t("Logo dihapus.", "Logo deleted."),
                                )
                              }
                            >
                              <Trash2 size={13} aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === "promos" && (
        <>
          {canEditContent && (
            <section className="admin-card">
              <div className="admin-card-head">
                <h2>
                  {editingPromoId
                    ? t("Edit Template Popup Promo", "Edit Promo Popup Template")
                    : t("Tambah Poster Popup 4:5", "Add 4:5 Promo Poster Popup")}
                </h2>
                <button
                  type="button"
                  className="admin-mini-btn"
                  onClick={() =>
                    setPreviewPromo({
                      id: editingPromoId || "preview-draft",
                      ...promoForm,
                      title_id:
                        promoForm.title_id ||
                        DEFAULT_PUBLIC_CMS.promoPopups[0].title_id,
                      title_en:
                        promoForm.title_en ||
                        promoForm.title_id ||
                        DEFAULT_PUBLIC_CMS.promoPopups[0].title_en,
                      description_id:
                        promoForm.description_id ||
                        DEFAULT_PUBLIC_CMS.promoPopups[0].description_id,
                      description_en:
                        promoForm.description_en ||
                        DEFAULT_PUBLIC_CMS.promoPopups[0].description_en,
                    })
                  }
                >
                  <Eye size={14} aria-hidden="true" />
                  {t("Pratinjau Popup 4:5", "Preview 4:5 Popup")}
                </button>
              </div>
              <form
                className="admin-form-grid"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fallbackTitle = promoForm.title_id.trim() || "Promo Jasa CV Arahin Karier";
                  const payloadData = {
                    ...promoForm,
                    title_id: fallbackTitle,
                    title_en: promoForm.title_en.trim() || fallbackTitle,
                    badge_id: promoForm.badge_id.trim() || "Promo Jasa CV",
                    badge_en: promoForm.badge_en.trim() || "CV Service Promo",
                    description_id:
                      promoForm.description_id.trim() ||
                      DEFAULT_PUBLIC_CMS.promoPopups[0].description_id,
                    description_en:
                      promoForm.description_en.trim() ||
                      DEFAULT_PUBLIC_CMS.promoPopups[0].description_en,
                    cta_label_id: promoForm.cta_label_id.trim() || "Pesan Jasa CV",
                    cta_label_en: promoForm.cta_label_en.trim() || "Order CV Service",
                  };
                  const ok = await mutate(
                    editingPromoId
                      ? { op: "promo-update", id: editingPromoId, data: payloadData }
                      : { op: "promo-create", data: payloadData },
                    t(
                      "Poster popup 4:5 tersimpan & cache landing disegarkan.",
                      "4:5 promo poster saved & landing cache refreshed.",
                    ),
                  );
                  if (ok) {
                    setEditingPromoId(null);
                    setPromoForm({
                      ...emptyPromoPopup,
                      cta_href: buildDefaultPromoWhatsAppHref(
                        siteSettings.whatsapp_number,
                      ),
                    });
                  }
                }}
              >
                <div className="admin-field is-full">
                  <label htmlFor="p-title-id">
                    {t("Nama / Alt Poster (untuk label admin & aksesibilitas)", "Poster Name / Alt Text")}
                  </label>
                  <input
                    id="p-title-id"
                    required
                    disabled={busy}
                    placeholder="Poster Promo Jasa CV ATS via WhatsApp"
                    value={promoForm.title_id}
                    onChange={(e) =>
                      setPromoForm({
                        ...promoForm,
                        title_id: e.target.value,
                        title_en: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="admin-field is-full">
                  <label htmlFor="p-img">
                    {t("Foto Poster Popup (rasio 4:5, misal 1080x1350 px)", "Poster Photo URL (4:5 ratio, e.g. 1080x1350 px)")}
                  </label>
                  <input
                    id="p-img"
                    required
                    disabled={busy}
                    placeholder="/assets/service-preview-bundle.webp"
                    value={promoForm.image_url}
                    onChange={(e) =>
                      setPromoForm({ ...promoForm, image_url: e.target.value })
                    }
                  />
                  <div className="admin-actions-row">
                    {!setupMode && (
                      <label className="admin-mini-btn" style={{ width: "fit-content" }}>
                        <Upload size={13} aria-hidden="true" />
                        {t("Unggah Foto Poster 4:5", "Upload 4:5 Poster Photo")}
                        <input
                          type="file"
                          accept="image/webp,image/png,image/jpeg,image/svg+xml"
                          style={{ display: "none" }}
                          disabled={busy}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              void uploadAsset(file, "promos", (url) =>
                                setPromoForm((prev) => ({ ...prev, image_url: url })),
                              );
                            }
                            e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                    <span className="admin-page-sub" style={{ margin: 0 }}>
                      {t(
                        "Seluruh foto poster 4:5 bisa diklik langsung ke link tujuan tanpa tombol tambahan.",
                        "The entire 4:5 poster image links directly to the redirect target with no extra button.",
                      )}
                    </span>
                  </div>
                </div>
                <div className="admin-field is-full">
                  <label htmlFor="p-href">
                    {t(
                      "Link Tujuan Redirect saat Foto Diklik (href: link WA, https://..., atau /#services)",
                      "Redirect Target Link on Poster Click (href: WhatsApp URL, https://..., or /#services)",
                    )}
                  </label>
                  <input
                    id="p-href"
                    required
                    disabled={busy}
                    placeholder="https://wa.me/628..."
                    value={promoForm.cta_href}
                    onChange={(e) =>
                      setPromoForm({ ...promoForm, cta_href: e.target.value })
                    }
                  />
                  <div className="admin-actions-row">
                    <button
                      type="button"
                      className="admin-mini-btn"
                      disabled={busy}
                      onClick={() =>
                        setPromoForm({
                          ...promoForm,
                          cta_href: buildDefaultPromoWhatsAppHref(
                            siteSettings.whatsapp_number,
                          ),
                          open_in_new_tab: true,
                        })
                      }
                    >
                      {t("Isi Link WA Jasa CV", "Use WA CV Service Link")}
                    </button>
                    <button
                      type="button"
                      className="admin-mini-btn"
                      disabled={busy}
                      onClick={() =>
                        setPromoForm({
                          ...promoForm,
                          cta_href: "/#services",
                          open_in_new_tab: false,
                        })
                      }
                    >
                      {t("Arahkan ke Paket (#services)", "Point to Services (#services)")}
                    </button>
                  </div>
                </div>
                <div className="admin-field is-full">
                  <label htmlFor="p-interval">
                    {t("Muncul Ulang Tiap (Menit, bisa diatur bebas)", "Repeat Every (Minutes)")}
                  </label>
                  <input
                    id="p-interval"
                    type="number"
                    min={1}
                    max={1440}
                    required
                    disabled={busy}
                    value={promoForm.interval_minutes}
                    onChange={(e) =>
                      setPromoForm({
                        ...promoForm,
                        interval_minutes: Math.max(1, Number(e.target.value) || 5),
                      })
                    }
                  />
                  <div className="admin-actions-row">
                    {[1, 3, 5, 10, 15, 30].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        className={
                          promoForm.interval_minutes === mins
                            ? "admin-mini-btn is-primary"
                            : "admin-mini-btn"
                        }
                        disabled={busy}
                        onClick={() =>
                          setPromoForm({ ...promoForm, interval_minutes: mins })
                        }
                      >
                        {mins} {t("menit", "min")}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="admin-field">
                  <label htmlFor="p-newtab">{t("Target Tab", "Link Target")}</label>
                  <select
                    id="p-newtab"
                    disabled={busy}
                    value={promoForm.open_in_new_tab ? "yes" : "no"}
                    onChange={(e) =>
                      setPromoForm({
                        ...promoForm,
                        open_in_new_tab: e.target.value === "yes",
                      })
                    }
                  >
                    <option value="yes">{t("Buka di tab baru (_blank)", "Open in new tab (_blank)")}</option>
                    <option value="no">{t("Buka di tab yang sama", "Open in same tab")}</option>
                  </select>
                </div>
                <div className="admin-field">
                  <label htmlFor="p-pub">{t("Status Tayang", "Publish Status")}</label>
                  <select
                    id="p-pub"
                    disabled={busy}
                    value={promoForm.published ? "yes" : "no"}
                    onChange={(e) =>
                      setPromoForm({
                        ...promoForm,
                        published: e.target.value === "yes",
                      })
                    }
                  >
                    <option value="yes">{t("Aktif (Tayang)", "Published")}</option>
                    <option value="no">{t("Nonaktif (Draft)", "Draft")}</option>
                  </select>
                </div>
                <div className="is-full admin-actions-row" style={{ marginTop: 0 }}>
                  <button
                    type="submit"
                    className="admin-mini-btn is-primary"
                    disabled={busy}
                  >
                    <Plus size={14} aria-hidden="true" />
                    {editingPromoId
                      ? t("Simpan Perubahan", "Save Changes")
                      : t("Tambah Poster Popup", "Add Poster Popup")}
                  </button>
                  {editingPromoId && (
                    <button
                      type="button"
                      className="admin-mini-btn"
                      onClick={() => {
                        setEditingPromoId(null);
                        setPromoForm(emptyPromoPopup);
                      }}
                    >
                      {t("Batal", "Cancel")}
                    </button>
                  )}
                </div>
              </form>
            </section>
          )}

          <section className="admin-card">
            <div className="admin-card-head">
              <h2>{t("Daftar Poster Popup 4:5 (Rotasi Bergantian)", "4:5 Promo Popup Posters (Rotating)")}</h2>
            </div>
            <p className="admin-page-sub" style={{ marginBottom: "0.85rem" }}>
              {t(
                "Semua poster berstatus Aktif tampil bergantian otomatis sesuai urutannya (Giliran #1, lalu Giliran #2, dst.) setiap interval menitnya. Uji langsung di /?preview_promo=1 atau /?preview_promo=2.",
                "All Active posters rotate automatically in sequence (Slot #1, Slot #2, etc.) on their configured minute interval. Preview live at /?preview_promo=1 or /?preview_promo=2.",
              )}
            </p>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t("Poster (4:5)", "Poster (4:5)")}</th>
                    <th>{t("Tujuan Redirect (href)", "Redirect Target (href)")}</th>
                    <th>{t("Interval", "Interval")}</th>
                    <th>{t("Status & Giliran", "Status & Slot")}</th>
                    <th>{t("Aksi", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {promoPopups.map((item, idx) => {
                    const activeSlot = item.published
                      ? promoPopups
                          .filter((p) => p.published)
                          .findIndex((p) => p.id === item.id) + 1
                      : null;
                    return (
                    <tr key={item.id}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.image_url || "/assets/service-preview-bundle.webp"}
                            alt=""
                            aria-hidden="true"
                            style={{
                              width: 40,
                              height: 50,
                              objectFit: "cover",
                              borderRadius: 6,
                              border: "1px solid #d5e6dc",
                              flexShrink: 0,
                            }}
                          />
                          <strong>{item.title_id}</strong>
                        </div>
                      </td>
                      <td>
                        <code style={{ fontSize: "0.76rem", wordBreak: "break-all" }}>
                          {item.cta_href}
                        </code>
                      </td>
                      <td>
                        {item.interval_minutes} {t("menit", "min")}
                      </td>
                      <td>
                        <span
                          className={`admin-pill ${item.published ? "is-published" : "is-draft"}`}
                        >
                          {item.published
                            ? `${t("Aktif", "Active")} · #${activeSlot}`
                            : t("Draft", "Draft")}
                        </span>
                      </td>
                      <td>
                        <div className="admin-actions-row">
                          <button
                            type="button"
                            className="admin-mini-btn"
                            onClick={() => setPreviewPromo(item)}
                            title={t("Pratinjau", "Preview")}
                          >
                            <Eye size={13} aria-hidden="true" />
                            {t("Lihat", "Preview")}
                          </button>
                          {canEditContent && (
                            <>
                              <button
                                type="button"
                                className="admin-mini-btn"
                                disabled={busy || idx === 0}
                                onClick={() =>
                                  void moveOrder(promoPopups, idx, -1, "promo-reorder")
                                }
                                aria-label="Naikkan urutan"
                              >
                                <ArrowUp size={13} />
                              </button>
                              <button
                                type="button"
                                className="admin-mini-btn"
                                disabled={
                                  busy || idx === promoPopups.length - 1
                                }
                                onClick={() =>
                                  void moveOrder(promoPopups, idx, 1, "promo-reorder")
                                }
                                aria-label="Turunkan urutan"
                              >
                                <ArrowDown size={13} />
                              </button>
                              <button
                                type="button"
                                className="admin-mini-btn"
                                disabled={busy}
                                onClick={() => {
                                  setEditingPromoId(item.id);
                                  setPromoForm({
                                    badge_id: item.badge_id,
                                    badge_en: item.badge_en,
                                    title_id: item.title_id,
                                    title_en: item.title_en,
                                    description_id: item.description_id,
                                    description_en: item.description_en,
                                    cta_label_id: item.cta_label_id,
                                    cta_label_en: item.cta_label_en,
                                    cta_href: item.cta_href,
                                    image_url: item.image_url,
                                    interval_minutes: item.interval_minutes,
                                    open_in_new_tab: item.open_in_new_tab,
                                    sort_order: item.sort_order,
                                    published: item.published,
                                  });
                                }}
                              >
                                {t("Edit", "Edit")}
                              </button>
                              <button
                                type="button"
                                className="admin-mini-btn is-danger"
                                aria-label={t("Hapus popup promo", "Delete promo popup")}
                                disabled={busy}
                                onClick={() =>
                                  void mutate(
                                    { op: "promo-delete", id: item.id },
                                    t("Popup promo dihapus.", "Promo popup deleted."),
                                  )
                                }
                              >
                                <Trash2 size={13} aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === "settings" && (
        <section className="admin-card">
          <div className="admin-card-head">
            <h2>{t("Teks Landing & Pengaturan Situs", "Landing Copy & Site Settings")}</h2>
          </div>
          <form
            className="admin-form-grid"
            onSubmit={async (e) => {
              e.preventDefault();
              if (canEditPricing) {
                await mutate(
                  { op: "site-settings-update", data: siteSettings },
                  t("Pengaturan situs tersimpan & live.", "Site settings saved."),
                );
              } else {
                const {
                  hero_title_id,
                  hero_title_en,
                  closing_title_id,
                  closing_title_en,
                  closing_lead_id,
                  closing_lead_en,
                  footer_desc_id,
                  footer_desc_en,
                  footer_tagline_id,
                  footer_tagline_en,
                } = siteSettings;
                await mutate(
                  {
                    op: "site-copy-update",
                    data: {
                      hero_title_id,
                      hero_title_en,
                      closing_title_id,
                      closing_title_en,
                      closing_lead_id,
                      closing_lead_en,
                      footer_desc_id,
                      footer_desc_en,
                      footer_tagline_id,
                      footer_tagline_en,
                    },
                  },
                  t("Teks landing tersimpan & live.", "Landing copy saved."),
                );
              }
            }}
          >
            <div className="admin-field">
              <label htmlFor="s-wa">{t("Nomor WhatsApp (628... · Owner)", "WhatsApp Number (Owner)")}</label>
              <input
                id="s-wa"
                disabled={busy || !canEditPricing}
                value={siteSettings.whatsapp_number}
                onChange={(e) =>
                  setSiteSettings({ ...siteSettings, whatsapp_number: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label htmlFor="s-est">{t("Estimasi Pengerjaan (Owner)", "Turnaround Estimate (Owner)")}</label>
              <input
                id="s-est"
                disabled={busy || !canEditPricing}
                placeholder="1-2 hari kerja"
                value={siteSettings.service_estimate}
                onChange={(e) =>
                  setSiteSettings({ ...siteSettings, service_estimate: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label htmlFor="s-hero-id">{t("Headline Hero (ID)", "Hero Headline (ID)")}</label>
              <input
                id="s-hero-id"
                disabled={busy || !canEditContent}
                value={siteSettings.hero_title_id}
                onChange={(e) =>
                  setSiteSettings({ ...siteSettings, hero_title_id: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label htmlFor="s-hero-en">{t("Headline Hero (EN)", "Hero Headline (EN)")}</label>
              <input
                id="s-hero-en"
                disabled={busy || !canEditContent}
                value={siteSettings.hero_title_en}
                onChange={(e) =>
                  setSiteSettings({ ...siteSettings, hero_title_en: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label htmlFor="s-close-id">{t("Judul Penutup (ID)", "Closing Title (ID)")}</label>
              <input
                id="s-close-id"
                disabled={busy || !canEditContent}
                value={siteSettings.closing_title_id}
                onChange={(e) =>
                  setSiteSettings({ ...siteSettings, closing_title_id: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label htmlFor="s-close-en">{t("Judul Penutup (EN)", "Closing Title (EN)")}</label>
              <input
                id="s-close-en"
                disabled={busy || !canEditContent}
                value={siteSettings.closing_title_en}
                onChange={(e) =>
                  setSiteSettings({ ...siteSettings, closing_title_en: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label htmlFor="s-lead-id">{t("Subjudul Penutup (ID)", "Closing Lead (ID)")}</label>
              <input
                id="s-lead-id"
                disabled={busy || !canEditContent}
                value={siteSettings.closing_lead_id}
                onChange={(e) =>
                  setSiteSettings({ ...siteSettings, closing_lead_id: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label htmlFor="s-lead-en">{t("Subjudul Penutup (EN)", "Closing Lead (EN)")}</label>
              <input
                id="s-lead-en"
                disabled={busy || !canEditContent}
                value={siteSettings.closing_lead_en}
                onChange={(e) =>
                  setSiteSettings({ ...siteSettings, closing_lead_en: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label htmlFor="s-fdesc-id">{t("Deskripsi Footer (ID)", "Footer Description (ID)")}</label>
              <textarea
                id="s-fdesc-id"
                disabled={busy || !canEditContent}
                value={siteSettings.footer_desc_id}
                onChange={(e) =>
                  setSiteSettings({ ...siteSettings, footer_desc_id: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label htmlFor="s-fdesc-en">{t("Deskripsi Footer (EN)", "Footer Description (EN)")}</label>
              <textarea
                id="s-fdesc-en"
                disabled={busy || !canEditContent}
                value={siteSettings.footer_desc_en}
                onChange={(e) =>
                  setSiteSettings({ ...siteSettings, footer_desc_en: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label htmlFor="s-ftag-id">{t("Tagline Footer (ID)", "Footer Tagline (ID)")}</label>
              <input
                id="s-ftag-id"
                disabled={busy || !canEditContent}
                value={siteSettings.footer_tagline_id}
                onChange={(e) =>
                  setSiteSettings({ ...siteSettings, footer_tagline_id: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label htmlFor="s-ftag-en">{t("Tagline Footer (EN)", "Footer Tagline (EN)")}</label>
              <input
                id="s-ftag-en"
                disabled={busy || !canEditContent}
                value={siteSettings.footer_tagline_en}
                onChange={(e) =>
                  setSiteSettings({ ...siteSettings, footer_tagline_en: e.target.value })
                }
              />
            </div>
            {canEditContent && (
              <div className="is-full admin-actions-row" style={{ marginTop: 0 }}>
                <button
                  type="submit"
                  className="admin-mini-btn is-primary"
                  disabled={busy}
                >
                  {t("Simpan & Tayangkan", "Save & Publish")}
                </button>
              </div>
            )}
          </form>
        </section>
      )}
      {previewPromo && (
        <PromoPopup
          promo={previewPromo}
          lang={lang}
          forceOpen
          onClosePreview={() => setPreviewPromo(null)}
        />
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
