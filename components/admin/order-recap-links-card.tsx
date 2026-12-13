"use client";

import { useState } from "react";
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  PencilLine,
} from "lucide-react";
import { tr, type Locale } from "@/lib/model";

export type AdminOrderRecapLinks = {
  accountEmail: string;
  spreadsheetUrl: string;
  formPublicUrl: string;
  formEditUrl: string;
  appsScriptUrl: string;
  webhookConfigured: boolean;
};

export function OrderRecapLinksCard({
  lang,
  links,
}: {
  lang: Locale;
  links: AdminOrderRecapLinks;
}) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const t = (id: string, en: string) => tr(lang, id, en);

  function copyLink(key: string, url: string) {
    void navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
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
        "Otomatis tampil sebagai opsi alternatif di /order-form dan terhubung 2-arah ke Spreadsheet & database.",
        "Shown automatically on /order-form and synced 2-way with Google Spreadsheet & database.",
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
            <strong>{links.accountEmail}</strong>
          </p>
        </div>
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
      </div>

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
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="admin-recap-url"
                >
                  {item.url}
                </a>
              </div>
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
            </div>
          );
        })}
      </div>
    </section>
  );
}
