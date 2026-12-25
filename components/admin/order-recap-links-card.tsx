"use client";

import { useState, type FormEvent } from "react";
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  PencilLine,
  PlugZap,
  Save,
  Settings2,
} from "lucide-react";
import { hasAdminPermission } from "@/lib/admin-auth";
import type { AdminRole } from "@/lib/cms";
import { tr, type Locale } from "@/lib/model";
import { AdminToast } from "./admin-toast";

export type AdminOrderRecapLinks = {
  accountEmail: string;
  spreadsheetUrl: string;
  formPublicUrl: string;
  formEditUrl: string;
  appsScriptUrl: string;
  webhookUrl: string;
  webhookConfigured: boolean;
  hasWebhookSecret: boolean;
  manualPaymentInstructions: string;
};

export function OrderRecapLinksCard({
  lang,
  role,
  setupMode = false,
  links: initialLinks,
}: {
  lang: Locale;
  role: AdminRole;
  setupMode?: boolean;
  links: AdminOrderRecapLinks;
}) {
  const [links, setLinks] = useState<AdminOrderRecapLinks>(initialLinks);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({
    accountEmail: initialLinks.accountEmail,
    spreadsheetUrl: initialLinks.spreadsheetUrl,
    formPublicUrl: initialLinks.formPublicUrl,
    formEditUrl: initialLinks.formEditUrl,
    appsScriptUrl: initialLinks.appsScriptUrl,
    webhookUrl: initialLinks.webhookUrl,
    webhookSecret: "",
    manualPaymentInstructions: initialLinks.manualPaymentInstructions,
  });
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);

  const canEdit = hasAdminPermission(role, "integrations:write");
  const t = (id: string, en: string) => tr(lang, id, en);

  function copyLink(key: string, url: string) {
    if (!url) return;
    void navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  }

  async function saveIntegration(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);

    if (setupMode) {
      const nextWebhookOk = Boolean(
        draft.webhookUrl.trim() &&
          (draft.webhookSecret.trim() || links.hasWebhookSecret),
      );
      setLinks({
        accountEmail: draft.accountEmail.trim() || links.accountEmail,
        spreadsheetUrl: draft.spreadsheetUrl.trim(),
        formPublicUrl: draft.formPublicUrl.trim(),
        formEditUrl: draft.formEditUrl.trim(),
        appsScriptUrl: draft.appsScriptUrl.trim(),
        webhookUrl: draft.webhookUrl.trim(),
        webhookConfigured: nextWebhookOk,
        hasWebhookSecret: Boolean(
          draft.webhookSecret.trim() || links.hasWebhookSecret,
        ),
        manualPaymentInstructions: draft.manualPaymentInstructions.trim(),
      });
      setDraft((prev) => ({ ...prev, webhookSecret: "" }));
      setEditing(false);
      setFeedback({
        tone: "ok",
        text: t(
          "Pengaturan disimpan di mode lokal (preview). Di production akan otomatis tersimpan ke Supabase.",
          "Saved in local preview mode. In production this persists directly to Supabase.",
        ),
      });
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "google-integration-save",
          data: {
            accountEmail: draft.accountEmail.trim(),
            spreadsheetUrl: draft.spreadsheetUrl.trim(),
            formPublicUrl: draft.formPublicUrl.trim(),
            formEditUrl: draft.formEditUrl.trim(),
            appsScriptUrl: draft.appsScriptUrl.trim(),
            webhookUrl: draft.webhookUrl.trim(),
            webhookSecret: draft.webhookSecret.trim() || undefined,
            manualPaymentInstructions: draft.manualPaymentInstructions.trim(),
          },
        }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        error?: string;
        webhookConfigured?: boolean;
        hasWebhookSecret?: boolean;
      };
      if (!res.ok || !body.ok) {
        setFeedback({
          tone: "err",
          text:
            body.error === "INVALID_INPUT"
              ? t(
                  "Periksa kembali format URL. Wajib https:// pada domain resmi Google (docs.google.com, forms.gle, script.google.com).",
                  "Check URL format. Must use https:// on official Google domains.",
                )
              : t(
                  `Gagal menyimpan pengaturan (${body.error || "SERVER_ERROR"}). Pastikan migrasi SQL terbaru sudah dijalankan.`,
                  `Failed to save settings (${body.error || "SERVER_ERROR"}).`,
                ),
        });
        return;
      }

      setLinks({
        accountEmail: draft.accountEmail.trim() || links.accountEmail,
        spreadsheetUrl: draft.spreadsheetUrl.trim(),
        formPublicUrl: draft.formPublicUrl.trim(),
        formEditUrl: draft.formEditUrl.trim(),
        appsScriptUrl: draft.appsScriptUrl.trim(),
        webhookUrl: draft.webhookUrl.trim(),
        webhookConfigured: Boolean(body.webhookConfigured),
        hasWebhookSecret: Boolean(body.hasWebhookSecret),
        manualPaymentInstructions: draft.manualPaymentInstructions.trim(),
      });
      setDraft((prev) => ({ ...prev, webhookSecret: "" }));
      setEditing(false);
      setFeedback({
        tone: "ok",
        text: t(
          "Pengaturan Google Form, Spreadsheet & Webhook tersimpan ke database dan langsung aktif tanpa redeploy!",
          "Google Form, Spreadsheet & Webhook settings saved to database and active immediately!",
        ),
      });
    } catch {
      setFeedback({
        tone: "err",
        text: t(
          "Koneksi terputus saat menyimpan pengaturan.",
          "Network error while saving settings.",
        ),
      });
    } finally {
      setBusy(false);
    }
  }

  async function testWebhook() {
    setFeedback(null);
    if (setupMode) {
      setFeedback({
        tone: "ok",
        text: t(
          "Mode lokal aktif: uji ping live hanya berjalan di server yang tersambung Supabase.",
          "Local preview mode: live webhook ping runs when connected to Supabase.",
        ),
      });
      return;
    }
    setTesting(true);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "google-integration-test" }),
      });
      const body = (await res.json()) as {
        connected?: boolean;
        detail?: string;
        error?: string;
      };
      if (res.ok && body.connected) {
        setFeedback({
          tone: "ok",
          text: t(
            "Koneksi Webhook Apps Script 100% AKTIF (HTTP 200, secret cocok, siap menerima data order).",
            "Apps Script Webhook connection 100% ACTIVE (secret verified, ready for orders).",
          ),
        });
      } else {
        setFeedback({
          tone: "err",
          text: t(
            `Tes webhook gagal (${body.detail || body.error || "UNKNOWN"}). Pastikan URL /exec, Secret, dan izin Web App "Anyone" sudah sesuai.`,
            `Webhook test failed (${body.detail || body.error || "UNKNOWN"}). Check /exec URL, Secret, and "Anyone" access.`,
          ),
        });
      }
    } catch {
      setFeedback({
        tone: "err",
        text: t("Gagal menghubungi server untuk tes webhook.", "Could not reach server for webhook test."),
      });
    } finally {
      setTesting(false);
    }
  }

  const items = [
    {
      key: "sheet",
      icon: FileSpreadsheet,
      title: t(
        "Google Spreadsheet (Database 27 Kolom + Dropdown Status)",
        "Google Spreadsheet (27-Column Database + Status Dropdown)",
      ),
      desc: t(
        "Rekapan seluruh kiriman Form Data CV (A-N) dari website maupun Google Form beserta format WA siap copas.",
        "Master ledger of all CV Intake Form (A-N) entries from web and Google Form with ready-to-copy WhatsApp summaries.",
      ),
      url: links.spreadsheetUrl,
      cta: t("Buka Spreadsheet", "Open Spreadsheet"),
      primary: true,
    },
    {
      key: "form-public",
      icon: FileText,
      title: t(
        "Google Form (Link Publik untuk Pembeli)",
        "Google Form (Public Buyer Link)",
      ),
      desc: t(
        "Tidak ditampilkan di situs. Kirim tautannya sendiri lewat WhatsApp bila perlu. Tetap terhubung ke Spreadsheet & database.",
        "Not shown on the site. Share the link on WhatsApp when needed. Still synced with Google Spreadsheet & database.",
      ),
      url: links.formPublicUrl,
      cta: t("Buka Form Pembeli", "Open Buyer Form"),
      primary: false,
    },
    {
      key: "form-edit",
      icon: PencilLine,
      title: t(
        "Google Form (Edit Pertanyaan A-N)",
        "Google Form (Edit A-N Questions)",
      ),
      desc: t(
        "Ubah teks panduan, pilihan paket, atau pesan konfirmasi pada Google Form asli.",
        "Modify instructions, package choices, or confirmation message on the standalone Google Form.",
      ),
      url: links.formEditUrl,
      cta: t("Edit Pertanyaan", "Edit Questions"),
      primary: false,
    },
    {
      key: "apps-script",
      icon: Code2,
      title: t(
        "Google Apps Script Project (Arahin Karier - Form Data CV A-N)",
        "Google Apps Script Project (Arahin Karier - CV Intake A-N)",
      ),
      desc: t(
        "Webhook sinkron 2-arah Web <-> Spreadsheet & trigger onFormSubmit untuk Google Form.",
        "2-way Web <-> Spreadsheet webhook receiver and Google Form onFormSubmit sync trigger.",
      ),
      url: links.appsScriptUrl,
      cta: t("Buka Apps Script", "Open Apps Script"),
      primary: false,
    },
  ];

  return (
    <section className="admin-card">
      <div className="admin-card-head">
        <div>
          <h2>
            {t(
              "Keterangan Rekapan Orderan (Google Form & Spreadsheet)",
              "Order Recap Integration (Google Form & Spreadsheet)",
            )}
          </h2>
          <p className="admin-page-sub" style={{ margin: "0.2rem 0 0" }}>
            {t("Akun Google terhubung:", "Connected Google account:")}{" "}
            <strong>{links.accountEmail || "-"}</strong>
          </p>
        </div>
        <div className="admin-row-actions">
          <span
            className={
              links.webhookConfigured
                ? "admin-status-badge is-live"
                : "admin-status-badge is-warn"
            }
          >
            {links.webhookConfigured
              ? t("Sinkron 2-Arah Aktif", "2-Way Sync Active")
              : t("Webhook Belum Diset", "Webhook Not Set")}
          </span>
          {canEdit && (
            <>
              <button
                type="button"
                className="admin-mini-btn"
                disabled={testing || !links.webhookConfigured}
                onClick={() => void testWebhook()}
              >
                <PlugZap size={12} aria-hidden="true" />
                <span>
                  {testing
                    ? t("Menguji...", "Testing...")
                    : t("Tes Webhook", "Test Webhook")}
                </span>
              </button>
              <button
                type="button"
                className="admin-mini-btn is-primary"
                onClick={() => {
                  setFeedback(null);
                  setEditing((v) => !v);
                }}
              >
                <Settings2 size={12} aria-hidden="true" />
                <span>
                  {editing
                    ? t("Tutup Form", "Close Form")
                    : t("Atur Link & Webhook", "Configure Links & Webhook")}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={
            feedback.tone === "ok"
              ? "admin-setup-banner is-ok"
              : "admin-setup-banner"
          }
          role="status"
          style={{ marginBottom: "0.85rem" }}
        >
          {feedback.text}
        </div>
      )}

      {editing && canEdit && (
        <form
          onSubmit={saveIntegration}
          className="admin-list-card"
          style={{ marginBottom: "0.95rem" }}
        >
          <p className="admin-page-sub" style={{ margin: "0 0 0.75rem" }}>
            {t(
              "Input di bawah tersimpan langsung di database privat Supabase (prioritas utama di atas .env) dan langsung aktif di /order-form serta webhook 2-arah tanpa perlu edit Vercel Env atau redeploy.",
              "Fields below save to a private Supabase table (overriding .env) and activate live on /order-form and 2-way webhooks without redeploying.",
            )}
          </p>
          <div className="admin-form-grid">
            <div className="admin-field">
              <label>{t("Akun Google Pengelola", "Google Account Email")}</label>
              <input
                type="email"
                value={draft.accountEmail}
                placeholder="arahkaryavisual@gmail.com"
                onChange={(e) =>
                  setDraft({ ...draft, accountEmail: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label>{t("URL Webhook Apps Script (/exec)", "Apps Script Webhook URL (/exec)")}</label>
              <input
                type="url"
                value={draft.webhookUrl}
                placeholder="https://script.google.com/macros/s/.../exec"
                onChange={(e) =>
                  setDraft({ ...draft, webhookUrl: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label>
                {t("Webhook Secret 2-Arah", "2-Way Webhook Secret")}{" "}
                {links.hasWebhookSecret && (
                  <span className="admin-muted">
                    ({t("sudah terisi, kosongkan jika tetap", "saved, leave blank to keep")})
                  </span>
                )}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={draft.webhookSecret}
                placeholder={
                  links.hasWebhookSecret
                    ? "••••••••••••••••••••••••"
                    : t("Samakan dengan CONFIG.WEBHOOK_SECRET", "Match CONFIG.WEBHOOK_SECRET")
                }
                onChange={(e) =>
                  setDraft({ ...draft, webhookSecret: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label>{t("URL Google Spreadsheet (Rekapan)", "Google Spreadsheet URL")}</label>
              <input
                type="url"
                value={draft.spreadsheetUrl}
                placeholder="https://docs.google.com/spreadsheets/d/.../edit"
                onChange={(e) =>
                  setDraft({ ...draft, spreadsheetUrl: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label>{t("URL Google Form Pembeli (tidak tampil di situs)", "Public Buyer Google Form URL")}</label>
              <input
                type="url"
                value={draft.formPublicUrl}
                placeholder="https://docs.google.com/forms/d/e/.../viewform"
                onChange={(e) =>
                  setDraft({ ...draft, formPublicUrl: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label>{t("URL Edit Google Form", "Google Form Edit URL")}</label>
              <input
                type="url"
                value={draft.formEditUrl}
                placeholder="https://docs.google.com/forms/d/.../edit"
                onChange={(e) =>
                  setDraft({ ...draft, formEditUrl: e.target.value })
                }
              />
            </div>
            <div className="admin-field">
              <label>{t("URL Project Apps Script", "Google Apps Script Project URL")}</label>
              <input
                type="url"
                value={draft.appsScriptUrl}
                placeholder="https://script.google.com/home/projects/.../edit"
                onChange={(e) =>
                  setDraft({ ...draft, appsScriptUrl: e.target.value })
                }
              />
            </div>
            <div className="admin-field is-full">
              <label>
                {t(
                  "Instruksi Transfer Manual / QRIS untuk /billing (maks. 600 karakter)",
                  "Manual Bank Transfer / QRIS Instructions for /billing (max 600 chars)",
                )}
              </label>
              <textarea
                rows={3}
                maxLength={600}
                value={draft.manualPaymentInstructions}
                placeholder={t(
                  "Contoh: Transfer BCA 1234567890 a.n. Arahin Karier atau QRIS, lalu tuliskan nama pengirim & nominal pada kolom referensi.",
                  "e.g. Transfer to BCA 1234567890 (Arahin Karier) or QRIS, then enter sender name in the reference box.",
                )}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    manualPaymentInstructions: e.target.value,
                  })
                }
              />
            </div>
          </div>
          <div className="admin-actions-row">
            <button
              type="submit"
              className="admin-mini-btn is-primary"
              disabled={busy}
            >
              <Save size={12} aria-hidden="true" />
              <span>
                {busy
                  ? t("Menyimpan...", "Saving...")
                  : t("Simpan Pengaturan Integrasi", "Save Integration Settings")}
              </span>
            </button>
            <button
              type="button"
              className="admin-mini-btn"
              disabled={busy}
              onClick={() => setEditing(false)}
            >
              {t("Batal", "Cancel")}
            </button>
          </div>
        </form>
      )}

      <div className="admin-recap-list">
        {items.map((item) => {
          const Icon = item.icon;
          const isCopied = copiedKey === item.key;
          return (
            <div key={item.key} className="admin-recap-row">
              <div className="admin-recap-info">
                <div className="admin-recap-title">
                  <Icon size={15} strokeWidth={2} aria-hidden="true" />
                  <strong>{item.title}</strong>
                </div>
                <p className="admin-recap-desc">{item.desc}</p>
                {item.url ? (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="admin-recap-url"
                  >
                    {item.url}
                  </a>
                ) : (
                  <span className="admin-muted">
                    {t("Belum diisi", "Not set yet")}
                  </span>
                )}
              </div>
              {item.url && (
                <div className="admin-row-actions">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={
                      item.primary
                        ? "admin-mini-btn is-primary"
                        : "admin-mini-btn"
                    }
                  >
                    <span>{item.cta}</span>
                    <ExternalLink size={12} aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    className="admin-mini-btn"
                    onClick={() => copyLink(item.key, item.url)}
                  >
                    {isCopied ? (
                      <Check size={12} aria-hidden="true" />
                    ) : (
                      <Copy size={12} aria-hidden="true" />
                    )}
                    <span>
                      {isCopied
                        ? t("Disalin", "Copied")
                        : t("Salin Link", "Copy Link")}
                    </span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <AdminToast
        lang={lang}
        busy={busy || testing}
        busyMessage={
          testing
            ? t("Menguji koneksi Google Sheet...", "Testing Google Sheet connection...")
            : t("Menyimpan pengaturan...", "Saving settings...")
        }
        message={feedback?.text || ""}
        tone={feedback?.tone === "err" ? "error" : "success"}
        onDismiss={() => setFeedback(null)}
      />
    </section>
  );
}
