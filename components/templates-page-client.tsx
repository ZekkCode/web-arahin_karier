"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, Check, Eye, X } from "lucide-react";
import {
  cvFonts,
  defaultTemplates,
  newDraft,
  sample,
  tr,
  type CvFontId,
  type DocumentData,
  type Locale,
} from "@/lib/model";
import { Paper } from "./common";
import { PublicPageShell } from "./public-page-shell";

type TemplateKindFilter = "all" | "cv" | "letter";

type ShowcaseItem = {
  id: string;
  slug: string;
  kind: "cv" | "letter";
  nameId: string;
  nameEn: string;
  badgeId: string;
  badgeEn: string;
  descId: string;
  descEn: string;
  data: DocumentData;
};

export function TemplatesPageClient({
  initialLang,
  signedIn,
}: {
  initialLang: Locale;
  signedIn: boolean;
}) {
  const [lang, setLang] = useState<Locale>(initialLang);
  const [filter, setFilter] = useState<TemplateKindFilter>("all");
  const [previewFont, setPreviewFont] = useState<CvFontId>("arial");
  const [previewItem, setPreviewItem] = useState<ShowcaseItem | null>(null);

  const t = (id: string, en: string) => tr(lang, id, en);

  const items = useMemo<ShowcaseItem[]>(() => {
    const cvCards: ShowcaseItem[] = defaultTemplates.map((tpl) => {
      const data: DocumentData = {
        ...sample,
        template: tpl,
        font: previewFont,
      };
      const meta: Record<
        string,
        { badge: [string, string]; desc: [string, string] }
      > = {
        classic: {
          badge: ["Paling Aman ATS", "Safest for ATS"],
          desc: [
            "Satu kolom bersih dengan garis pemisah klasik untuk BUMN, korporat, dan perbankan.",
            "Clean single-column layout with classic dividers for corporate and banking roles.",
          ],
        },
        starter: {
          badge: ["Fresh Graduate", "Fresh Graduate"],
          desc: [
            "Hierarki ringan yang menonjolkan pendidikan, proyek kuliah, dan organisasi.",
            "Lightweight hierarchy highlighting education, projects, and campus roles.",
          ],
        },
        modern: {
          badge: ["Startup & Tech", "Startup & Tech"],
          desc: [
            "Tipografi tegas dengan aksen garis samping tipis, tetap 100% terbaca mesin ATS.",
            "Crisp typography with subtle accent rule while staying 100% ATS-parseable.",
          ],
        },
      };
      const info = meta[tpl.slug] ?? meta.classic;
      return {
        id: `cv-${tpl.slug}`,
        slug: tpl.slug,
        kind: "cv",
        nameId: tpl.name,
        nameEn: tpl.name,
        badgeId: info.badge[0],
        badgeEn: info.badge[1],
        descId: info.desc[0],
        descEn: info.desc[1],
        data,
      };
    });

    const letterDraft = newDraft("letter", lang, sample.profile);
    letterDraft.font = previewFont;
    letterDraft.target = "Product Designer";
    letterDraft.letter = {
      company: "PT Contoh Nusantara",
      recipient: lang === "id" ? "Tim Rekrutmen HRD" : "Hiring Team",
      opening:
        lang === "id"
          ? "Saya mengajukan lamaran untuk posisi Product Designer dengan pengalaman merancang alur pendaftaran dan pengujian prototipe antarmuka."
          : "I am applying for the Product Designer role with hands-on experience designing onboarding flows and running user prototype tests.",
      body:
        lang === "id"
          ? "Selama magang di Studio Reka, saya menyusun studi kasus Kelas Sore dan menguji prototipe langsung bersama pengguna hingga alur pemesanan lebih mudah dipahami."
          : "During my internship at Studio Reka, I led the Kelas Sore case study and ran usability tests that simplified the booking flow.",
      closing:
        lang === "id"
          ? "Besar harapan saya untuk berdiskusi lebih lanjut mengenai kontribusi saya di tim Anda. Terima kasih atas waktu dan pertimbangannya."
          : "I would welcome the opportunity to discuss how I can contribute to your team. Thank you for your time and consideration.",
      signature: lang === "id" ? "Hormat saya," : "Sincerely,",
    };

    const letterCards: ShowcaseItem[] = [
      {
        id: "letter-classic",
        slug: "classic",
        kind: "letter",
        nameId: "Surat Lamaran Formal A4",
        nameEn: "Formal A4 Cover Letter",
        badgeId: "Selaras CV",
        badgeEn: "Matches CV",
        descId:
          "Format surat lamaran satu halaman berbahasa Indonesia atau Inggris yang seragam dengan font CV.",
        descEn:
          "One-page Indonesian or English cover letter matching your CV font and margins.",
        data: letterDraft,
      },
    ];

    return [...cvCards, ...letterCards];
  }, [lang, previewFont]);

  const filtered =
    filter === "all" ? items : items.filter((item) => item.kind === filter);

  return (
    <PublicPageShell
      initialLang={lang}
      signedIn={signedIn}
      activeNav="templates"
      onLangChange={setLang}
    >
      <section className="subpage-hero">
        <div className="landing-inner">
          <span className="subpage-eyebrow">
            {t("GALERI TEMPLATE A4 ATS", "ATS A4 TEMPLATE GALLERY")}
          </span>
          <h1>
            {t(
              "Template CV ATS & surat lamaran siap lolos seleksi",
              "ATS CV & cover letter templates built for screening",
            )}
          </h1>
          <p className="subpage-lead">
            {t(
              "Semua template disusun satu kolom bersih, teks dapat dipilih 100%, dan langsung dapat diekspor ke PDF A4 bebas watermark.",
              "Every template uses a clean single column, 100% selectable text, and exports straight to watermark-free A4 PDF.",
            )}
          </p>

          <div className="templates-controls-row">
            <div
              className="pricing-filter-bar"
              role="group"
              aria-label={t("Filter jenis dokumen", "Filter document type")}
            >
              {(
                [
                  ["all", t("Semua", "All")],
                  ["cv", t("CV ATS (3)", "ATS CV (3)")],
                  ["letter", t("Surat Lamaran (1)", "Cover Letter (1)")],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={filter === key ? "filter-pill active" : "filter-pill"}
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            <label className="templates-font-picker">
              <span className="muted">{t("Coba Font ATS:", "Preview ATS Font:")}</span>
              <select
                value={previewFont}
                onChange={(e) => setPreviewFont(e.target.value as CvFontId)}
              >
                {cvFonts.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </section>

      <section className="subpage-section">
        <div className="landing-inner">
          <div className="templates-full-grid">
            {filtered.map((item) => (
              <article key={item.id} className="template-showcase-card">
                <div className="template-showcase-paper" aria-hidden="true">
                  <div className="template-showcase-scale">
                    <Paper data={item.data} />
                  </div>
                </div>
                <div className="template-showcase-body">
                  <div className="pricing-title-row">
                    <h2>{t(item.nameId, item.nameEn)}</h2>
                    <span className="pricing-badge">
                      {t(item.badgeId, item.badgeEn)}
                    </span>
                  </div>
                  <p className="muted">{t(item.descId, item.descEn)}</p>
                  <div className="template-showcase-actions">
                    <button
                      type="button"
                      className="outline"
                      onClick={() => setPreviewItem(item)}
                    >
                      <Eye size={15} strokeWidth={2} aria-hidden="true" />
                      <span>{t("Pratinjau Penuh", "Full Preview")}</span>
                    </button>
                    <Link
                      href={
                        signedIn
                          ? `/?template=${item.slug}`
                          : `/register?next=${encodeURIComponent(`/?template=${item.slug}`)}`
                      }
                      className="button"
                    >
                      <span>{t("Pakai Template", "Use Template")}</span>
                      <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>

          <div className="subpage-bottom-callout">
            <div>
              <h2>{t("Ingin langsung dirapikan tanpa repot?", "Prefer done-for-you writing?")}</h2>
              <p className="muted">
                {t(
                  "Kirim catatan lewat WhatsApp, tim kami menyusun CV ATS + surat lamaran mulai Rp10.000.",
                  "Send your notes on WhatsApp and get a tailored ATS CV + cover letter from Rp10,000.",
                )}
              </p>
            </div>
            <div className="subpage-callout-actions">
              <Link href="/services" className="button">
                <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                <span>{t("Lihat Paket Jasa CV", "View CV Services")}</span>
              </Link>
              <Link href="/pricing" className="button outline">
                {t("Bandingkan Harga", "Compare Pricing")}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {previewItem && (
        <div
          className="sample-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewItem(null);
          }}
        >
          <div
            className="sample-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tpl-preview-title"
          >
            <div className="sample-modal-head">
              <div>
                <h2 id="tpl-preview-title">
                  {t(previewItem.nameId, previewItem.nameEn)}
                </h2>
                <p className="muted">
                  {t(previewItem.descId, previewItem.descEn)}
                </p>
              </div>
              <button
                type="button"
                className="outline sample-close-btn"
                onClick={() => setPreviewItem(null)}
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
                {t("Tutup", "Close")}
              </button>
            </div>
            <div className="sample-modal-body">
              <div className="sample-paper-frame">
                <Paper data={previewItem.data} />
              </div>
            </div>
            <div className="sample-modal-foot">
              <span className="muted">
                {t("Format A4 · 100% ramah ATS", "A4 Format · 100% ATS-friendly")}
              </span>
              <Link
                href={
                  signedIn
                    ? `/?template=${previewItem.slug}`
                    : `/register?next=${encodeURIComponent(`/?template=${previewItem.slug}`)}`
                }
                className="button"
              >
                {t("Gunakan Template Ini", "Use This Template")}
                <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </PublicPageShell>
  );
}
