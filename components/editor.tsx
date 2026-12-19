"use client";

import "@/app/workspace.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, Compass, Lightbulb, Plus, Sparkles, X } from "lucide-react";
import { evaluateAtsScore } from "@/lib/ats-score";
import { openLocalA4Print } from "@/lib/local-demo-store";
import {
  blankApplication,
  cvFonts,
  word,
  documentData,
  emptyItem,
  entries,
  labels,
  letterFields,
  letterLabels,
  resolveDocumentFontSize,
  tr,
  type CvFontId,
  type DocumentData,
  type Draft,
  type FontAvailability,
  type Item,
  type Locale,
  type Profile,
  type Template,
} from "@/lib/model";
import { resolveFontStack } from "@/lib/paper";
import {
  api,
  DownloadIcon,
  Field,
  message,
  Notice,
  Paper,
} from "./common";
import { AtsScorePanel } from "./ats-score-panel";
import { GuidedTour, type TourStep } from "./guided-tour";

const EDITOR_TOUR_STEPS: readonly TourStep[] = [
  {
    id: "editor-form",
    selector: '[data-tour="editor-form"]',
    badge: ["Langkah 1", "Step 1"],
    title: ["Isi Data CV di Sisi Kiri", "Fill Your CV Details on the Left"],
    body: [
      "Ketik biodata, pengalaman, pendidikan, hingga skill di panel ini. Perubahan langsung tersimpan otomatis jadi kamu tidak perlu takut hilang.",
      "Type your identity, experience, education, and skills here. Every change auto-saves so you never lose your progress.",
    ],
  },
  {
    id: "editor-preview",
    selector: '[data-tour="editor-preview"]',
    badge: ["Langkah 2", "Step 2"],
    title: ["Pratinjau Kertas A4 Real-Time", "Live A4 Paper Preview"],
    body: [
      "Setiap huruf langsung tersusun rapi sesuai margin standar ATS di kanan. Ganti template atau ukuran font kapan saja tanpa merusak tata letak.",
      "Every edit appears live in clean ATS-ready A4 margins on the right. Switch templates or font sizes anytime without breaking layout.",
    ],
  },
  {
    id: "editor-ats",
    selector: '[data-tour="editor-ats"]',
    badge: ["Langkah 3", "Step 3"],
    title: ["Cek Skor ATS & Keyword Lowongan", "Check ATS Score & Job Keywords"],
    body: [
      "Klik tab Skor ATS untuk melihat kekuatan kata kerja dampak, angka kuantitatif, dan kecocokan keyword lowongan sebelum kamu melamar.",
      "Click the ATS Score tab to check action verbs, quantified achievements, and keyword matches before applying.",
    ],
  },
  {
    id: "editor-export",
    selector: '[data-tour="editor-export"]',
    badge: ["Langkah 4", "Step 4"],
    title: ["Unduh PDF A4 Siap Kirim HRD", "Export Ready-to-Send A4 PDF"],
    body: [
      "Sudah puas? Klik Ekspor PDF untuk mengunduh file A4 teks tajam yang ramah mesin ATS. Setiap akun mendapat 2 ekspor gratis.",
      "Happy with your CV? Click Export PDF for a crisp, searchable A4 PDF. Every account includes 2 free exports.",
    ],
  },
];

type Copy = { lang: Locale; t: (id: string, en: string) => string };

function swap<T>(items: T[], index: number, step: number) {
  const target = index + step;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function splitExperienceBullets(body: string): {
  lines: string[];
  point1: string;
  point2: string;
  pointOptional: string;
  exceedsThree: boolean;
} {
  const cleaned = body
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*•]\s*/, "").trim())
    .filter(Boolean);
  return {
    lines: cleaned,
    point1: cleaned[0] ?? "",
    point2: cleaned[1] ?? "",
    pointOptional: cleaned[2] ?? "",
    exceedsThree: cleaned.length > 3,
  };
}

function joinExperienceBullets(p1: string, p2: string, pOpt: string): string {
  return [p1, p2, pOpt]
    .map((line) => line.replace(/\r?\n/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

function sectionPlaceholders(
  key: (typeof entries)[number],
  lang: Locale,
): { title: string; detail: string; body: string } {
  const t = (id: string, en: string) => tr(lang, id, en);
  switch (key) {
    case "summary":
      return {
        title: "",
        detail: "",
        body: t(
          "Contoh: Fresh graduate S1 Manajemen dengan 2 pengalaman magang administrasi & Excel. Terbiasa mengelola laporan bulanan secara teliti dan tepat waktu.",
          "e.g. Business Management graduate with 2 admin & Excel internships, skilled in accurate monthly reporting.",
        ),
      };
    case "experience":
      return {
        title: t("Contoh: Staff Administrasi - PT Karya Mandiri", "e.g. Admin Staff - Acme Co."),
        detail: t("Contoh: Surabaya · Jan 2025 - Sekarang", "e.g. Jakarta · Jan 2025 - Present"),
        body: t(
          "Tulis 1 poin per baris (maks. 2 poin utama + 1 opsional).",
          "Write 1 bullet per line (max 2 main points + 1 optional).",
        ),
      };
    case "education":
      return {
        title: t("Contoh: S1 Manajemen - Universitas Airlangga", "e.g. B.A. Management - State University"),
        detail: t("Contoh: 2022 - 2026 · IPK 3.74/4.00", "e.g. 2022 - 2026 · GPA 3.74/4.00"),
        body: t(
          "Contoh: Fokus Manajemen Keuangan · Penerima Beasiswa Unggulan 2024",
          "e.g. Focus in Corporate Finance · Merit Scholarship 2024",
        ),
      };
    case "projects":
      return {
        title: t("Contoh: Aplikasi Kasir UMKM", "e.g. Small Business POS App"),
        detail: t("Contoh: Lead Designer · Okt 2025", "e.g. Lead Designer · Oct 2025"),
        body: t(
          "Contoh: Merancang 20 layar antarmuka kasir di Figma dan mengujinya ke 12 pemilik toko.",
          "e.g. Designed 20 POS screens in Figma and validated workflows with 12 store owners.",
        ),
      };
    case "skills":
      return {
        title: t("Contoh: Tools & Software / Hard Skills", "e.g. Tools & Software / Core Skills"),
        detail: t("Opsional, misal: Tingkat mahir", "Optional, e.g. Advanced"),
        body: t(
          "Contoh: Microsoft Excel (Pivot, VLOOKUP), Google Workspace, Canva, Analisis Data",
          "e.g. Microsoft Excel (Pivot, VLOOKUP), Google Workspace, SQL, Figma",
        ),
      };
    case "links":
      return {
        title: t("Contoh: LinkedIn / Portofolio", "e.g. LinkedIn / Portfolio"),
        detail: "",
        body: "https://linkedin.com/in/nama-kamu",
      };
    default:
      return {
        title: t("Contoh: Google UX Design Certificate", "e.g. Google UX Design Certificate"),
        detail: t("Contoh: Coursera · 2025", "e.g. Coursera · 2025"),
        body: t("Tambahkan penjelasan singkat bila perlu.", "Add brief context if needed."),
      };
  }
}

function ExperienceBulletEditor({
  body,
  onChange,
  lang,
}: {
  body: string;
  onChange: (nextBody: string) => void;
  lang: Locale;
}) {
  const t = (id: string, en: string) => tr(lang, id, en);
  const initial = splitExperienceBullets(body);
  const [rawMode, setRawMode] = useState(initial.exceedsThree);
  const [slots, setSlots] = useState<[string, string, string]>([
    initial.point1,
    initial.point2,
    initial.pointOptional,
  ]);
  const [showOptional, setShowOptional] = useState(Boolean(initial.pointOptional));
  const [showSample, setShowSample] = useState(false);
  const [syncedBody, setSyncedBody] = useState(body);

  if (body !== syncedBody) {
    setSyncedBody(body);
    const synced = splitExperienceBullets(body);
    setSlots([synced.point1, synced.point2, synced.pointOptional]);
    if (synced.pointOptional) setShowOptional(true);
    if (synced.exceedsThree) setRawMode(true);
  }

  const updateSlots = (next: [string, string, string]) => {
    setSlots(next);
    const joined = joinExperienceBullets(next[0], next[1], next[2]);
    setSyncedBody(joined);
    onChange(joined);
  };

  const effectiveOptional = showOptional || Boolean(slots[2]);

  if (rawMode) {
    return (
      <div className="ed-points-wrap">
        <div className="ed-points-head">
          <span className="ed-points-title">
            {t("Deskripsi pengalaman (1 baris = 1 poin)", "Experience description (1 line = 1 bullet)")}
          </span>
          <button
            type="button"
            className="quiet ed-mini-link"
            onClick={() => {
              const synced = splitExperienceBullets(body);
              setSlots([synced.point1, synced.point2, synced.pointOptional]);
              if (synced.pointOptional) setShowOptional(true);
              setRawMode(false);
            }}
          >
            {t("Pakai mode poin (2 + 1)", "Use 2 + 1 bullet mode")}
          </button>
        </div>
        <textarea
          value={body}
          maxLength={5000}
          onChange={(e) => {
            setSyncedBody(e.target.value);
            onChange(e.target.value);
          }}
          placeholder={t(
            "Tulis 1 poin per baris...",
            "Write 1 bullet per line...",
          )}
        />
      </div>
    );
  }

  return (
    <div className="ed-points-wrap">
      <div className="ed-points-head">
        <span className="ed-points-title">
          {t(
            "Penjelasan pengalaman (maks. 2 poin utama + 1 opsional)",
            "Experience bullets (max 2 main + 1 optional)",
          )}
        </span>
        <div className="ed-points-actions">
          <button
            type="button"
            className="quiet ed-mini-link"
            onClick={() => setShowSample((prev) => !prev)}
          >
            <Lightbulb size={12} strokeWidth={2.2} aria-hidden="true" />
            <span>{showSample ? t("Tutup contoh", "Hide example") : t("Lihat contoh", "Example")}</span>
          </button>
          <button
            type="button"
            className="quiet ed-mini-link"
            onClick={() => setRawMode(true)}
          >
            {t("Teks bebas", "Free text")}
          </button>
        </div>
      </div>

      {showSample && (
        <div className="ed-sample-strip">
          <p>
            <strong>1.</strong>{" "}
            {t(
              "Mengelola 40+ invoice bulanan & rekap kas harian memakai Microsoft Excel.",
              "Managed 40+ monthly invoices and daily cash recaps in Microsoft Excel.",
            )}
          </p>
          <p>
            <strong>2.</strong>{" "}
            {t(
              "Mempercepat penyusunan laporan bulanan 30% dengan template rumus otomatis.",
              "Reduced monthly reporting turnaround by 30% using automated spreadsheet templates.",
            )}
          </p>
          <button
            type="button"
            className="quiet ed-mini-link"
            onClick={() => {
              updateSlots([
                t(
                  "Mengelola 40+ invoice bulanan & rekap kas harian memakai Microsoft Excel.",
                  "Managed 40+ monthly invoices and daily cash recaps in Microsoft Excel.",
                ),
                t(
                  "Mempercepat penyusunan laporan bulanan 30% dengan template rumus otomatis.",
                  "Reduced monthly reporting turnaround by 30% using automated spreadsheet templates.",
                ),
                "",
              ]);
              setShowSample(false);
            }}
          >
            {t("Pakai contoh ini (bisa diedit)", "Use this example (editable)")}
          </button>
        </div>
      )}

      <div className="ed-point-row">
        <span className="ed-pt-badge">1</span>
        <textarea
          rows={2}
          maxLength={600}
          aria-label={t("Poin 1 tugas utama", "Point 1 main duty")}
          value={slots[0]}
          onChange={(e) => updateSlots([e.target.value, slots[1], slots[2]])}
          placeholder={t(
            "Poin 1 (Tugas utama): Apa yang kamu kerjakan sehari-hari?",
            "Point 1 (Main duty): What were your core responsibilities?",
          )}
        />
      </div>

      <div className="ed-point-row">
        <span className="ed-pt-badge">2</span>
        <textarea
          rows={2}
          maxLength={600}
          aria-label={t("Poin 2 pencapaian", "Point 2 achievement")}
          value={slots[1]}
          onChange={(e) => updateSlots([slots[0], e.target.value, slots[2]])}
          placeholder={t(
            "Poin 2 (Hasil/dampak): Sertakan angka, persen, atau jumlah proyek bila ada.",
            "Point 2 (Impact/result): Include numbers, percentages, or scale if any.",
          )}
        />
      </div>

      {effectiveOptional ? (
        <div className="ed-point-row">
          <span className="ed-pt-badge is-opt">+1</span>
          <div className="ed-opt-wrap">
            <textarea
              rows={2}
              maxLength={600}
              aria-label={t("Poin opsional tambahan", "Optional extra point")}
              value={slots[2]}
              onChange={(e) => updateSlots([slots[0], slots[1], e.target.value])}
              placeholder={t(
                "Poin opsional (maks. 1): Tambahan pencapaian penting lainnya.",
                "Optional point (max 1): One extra key achievement.",
              )}
            />
            <button
              type="button"
              className="quiet danger ed-mini-link"
              onClick={() => {
                setShowOptional(false);
                updateSlots([slots[0], slots[1], ""]);
              }}
            >
              <X size={12} aria-hidden="true" />
              <span>{t("Hapus poin opsional", "Remove optional point")}</span>
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="ed-add-opt-btn"
          onClick={() => setShowOptional(true)}
        >
          <Plus size={12} strokeWidth={2.3} aria-hidden="true" />
          <span>{t("Tambah 1 poin opsional (maks. 1)", "Add 1 optional point (max 1)")}</span>
        </button>
      )}
    </div>
  );
}
function sectionHint(key: (typeof entries)[number], lang: Locale): string {
  const t = (id: string, en: string) => tr(lang, id, en);
  switch (key) {
    case "summary":
      return t(
        "2-3 kalimat singkat tentang statusmu, keahlian utama, dan kontribusi yang kamu tawarkan.",
        "2-3 crisp sentences about your background, core strengths, and target impact.",
      );
    case "experience":
      return t(
        "Urutkan dari yang terbaru. Cukup isi 2 poin utama + 1 opsional per posisi agar enak dibaca HRD.",
        "List newest first. Stick to 2 main bullets + 1 optional per role for fast scanning.",
      );
    case "education":
      return t(
        "Cantumkan kampus/sekolah terakhir, jurusan, tahun, dan IPK bila di atas 3.00.",
        "Add your latest university/school, major, years, and GPA if strong.",
      );
    case "projects":
      return t(
        "Cocok untuk tugas akhir, portofolio pribadi, atau proyek magang bila pengalaman kerja masih sedikit.",
        "Great for capstone projects, freelance work, or portfolio pieces.",
      );
    case "skills":
      return t(
        "Kelompokkan berdasarkan kategori (mis. Hard Skills, Software/Tools, Bahasa) dan pisahkan dengan koma.",
        "Group by category (e.g. Hard Skills, Tools, Languages) separated by commas.",
      );
    case "certificates":
      return t(
        "Tambahkan sertifikat pelatihan, kursus, atau lisensi yang relevan dengan posisi incaran.",
        "Include relevant courses, licenses, or training certificates.",
      );
    case "organizations":
      return t(
        "Cantumkan peran organisasi, kepanitiaan, atau relawan beserta skala acaranya.",
        "Include campus clubs, committees, or volunteer roles with event scale.",
      );
    case "awards":
      return t(
        "Tulis juara lomba, beasiswa, atau penghargaan beserta penyelenggara dan tahun.",
        "List competitions, scholarships, or honors with organizer and year.",
      );
    case "languages":
      return t(
        "Sebutkan bahasa yang dikuasai dan skor tes bila ada (mis. TOEFL, IELTS, JLPT).",
        "List languages spoken and test scores if available (e.g. TOEFL, IELTS).",
      );
    case "links":
      return t(
        "Sertakan link aktif LinkedIn, portofolio, GitHub, atau Behance.",
        "Add active LinkedIn, portfolio, GitHub, or Behance links.",
      );
    default:
      return "";
  }
}

function buildStarterProfile(lang: Locale): Profile {
  const isEn = lang === "en";
  return {
    name: isEn ? "Nadia Pratama" : "Nadia Pratama, S.E.",
    email: "nadia.pratama@email.com",
    phone: "0812-3456-7890",
    location: isEn ? "Surabaya, Indonesia" : "Surabaya, Jawa Timur",
    order: [...entries],
    items: {
      summary: [
        {
          title: "",
          detail: "",
          body: isEn
            ? "Detail-oriented Management graduate with hands-on internship experience in operations administration and financial recap. Skilled in Microsoft Excel, document coordination, and meeting weekly reporting deadlines."
            : "Lulusan S1 Manajemen yang teliti dengan pengalaman magang di bidang administrasi operasional dan rekap laporan keuangan. Terbiasa menggunakan Microsoft Excel, koordinasi lintas divisi, dan menjaga ketepatan tenggat laporan mingguan.",
          visible: true,
        },
      ],
      experience: [
        {
          title: isEn
            ? "Operations Admin Intern - PT Karya Mandiri"
            : "Staff Administrasi Magang - PT Karya Mandiri",
          detail: isEn ? "Surabaya · Jan 2025 - Jun 2025" : "Surabaya · Jan 2025 - Jun 2025",
          body: isEn
            ? "Managed 40+ monthly client invoices, purchase records, and daily cash recaps in Microsoft Excel.\nReduced monthly reconciliation turnaround by 30% using automated pivot table templates."
            : "Mengelola 40+ invoice bulanan, arsip dokumen klien, dan rekap kas harian memakai Microsoft Excel.\nMempercepat proses rekonsiliasi laporan bulanan 30% dengan template pivot otomatis.",
          visible: true,
        },
      ],
      education: [
        {
          title: isEn
            ? "B.A. in Management - Universitas Airlangga"
            : "S1 Manajemen - Universitas Airlangga",
          detail: isEn ? "2021 - 2025 · GPA 3.74/4.00" : "2021 - 2025 · IPK 3.74/4.00",
          body: isEn
            ? "Focus: Corporate Finance & Operations · Merit Scholarship Recipient 2024"
            : "Fokus: Manajemen Keuangan & Operasional · Penerima Beasiswa Unggulan 2024",
          visible: true,
        },
      ],
      projects: [],
      skills: [
        {
          title: isEn ? "Tools & Core Skills" : "Keahlian & Software",
          detail: "",
          body: isEn
            ? "Microsoft Excel (Pivot, VLOOKUP), Google Workspace, Administrative Reporting, Data Entry, Team Coordination"
            : "Microsoft Excel (Pivot, VLOOKUP), Google Workspace, Administrasi Perkantoran, Rekap Laporan, Koordinasi Tim",
          visible: true,
        },
      ],
      certificates: [],
      links: [
        {
          title: "LinkedIn",
          detail: "",
          body: "https://linkedin.com/in/nadiapratama",
          visible: true,
        },
      ],
    },
  };
}

export function ProfileFields({
  value,
  onChange,
  lang,
  bank = false,
}: {
  value: Profile;
  onChange: (value: Profile) => void;
  lang: Locale;
  bank?: boolean;
}) {
  const t = (id: string, en: string) => tr(lang, id, en);
  const localized = (key: keyof typeof labels) => word(lang, labels[key]);
  const setItems = (key: (typeof entries)[number], items: Item[]) =>
    onChange({ ...value, items: { ...value.items, [key]: items } });
  const order = [...new Set([...value.order, ...entries])];
  const sectionRefs = useRef<Record<string, HTMLDetailsElement | null>>({});

  const hasBiodata = Boolean(value.name.trim() && (value.email.trim() || value.phone.trim()));
  const hasSummary = (value.items.summary ?? []).some((i) => i.body.trim().length > 10);
  const hasExp = (value.items.experience ?? []).some((i) => i.title.trim() || i.body.trim());
  const hasEdu = (value.items.education ?? []).some((i) => i.title.trim() || i.body.trim());
  const hasSkills = (value.items.skills ?? []).some((i) => i.title.trim() || i.body.trim());

  const milestones = [
    { key: "biodata", label: t("Biodata", "Biodata"), done: hasBiodata },
    { key: "summary", label: t("Ringkasan", "Summary"), done: hasSummary },
    { key: "experience", label: t("Pengalaman", "Experience"), done: hasExp },
    { key: "education", label: t("Pendidikan", "Education"), done: hasEdu },
    { key: "skills", label: t("Keahlian", "Skills"), done: hasSkills },
  ];
  const doneCount = milestones.filter((m) => m.done).length;
  const isBlankDraft = !bank && doneCount <= 1;

  const biodataPlaceholders: Record<"name" | "email" | "phone" | "location", string> = {
    name: t("Contoh: Nadia Pratama, S.E.", "e.g. Nadia Pratama"),
    email: "nama@email.com",
    phone: "0812-3456-7890",
    location: t("Contoh: Surabaya, Jawa Timur", "e.g. Jakarta, Indonesia"),
  };

  const jumpToSection = (sectionKey: string) => {
    const el = sectionRefs.current[sectionKey];
    if (el) {
      el.open = true;
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  return (
    <>
      {!bank && (
        <div className="ed-checklist-bar" aria-label={t("Kelengkapan CV", "CV completeness")}>
          <div className="ed-checklist-head">
            <strong>
              {t(`Kelengkapan CV (${doneCount}/5 bagian inti)`, `CV completeness (${doneCount}/5 core sections)`)}
            </strong>
            <span className="muted">
              {t("Klik bagian untuk langsung melompat", "Click any section to jump")}
            </span>
          </div>
          <div className="ed-checklist-pills">
            {milestones.map((m) => (
              <button
                key={m.key}
                type="button"
                className={`ed-check-pill${m.done ? " is-done" : ""}`}
                onClick={() => {
                  if (m.key !== "biodata") jumpToSection(m.key);
                }}
              >
                {m.done ? (
                  <Check size={11} strokeWidth={2.6} aria-hidden="true" />
                ) : (
                  <span className="ed-check-dot" aria-hidden="true" />
                )}
                <span>{m.label}</span>
              </button>
            ))}
          </div>
          {isBlankDraft && (
            <div className="ed-starter-banner">
              <span>
                {t(
                  "Bingung mulai dari halaman kosong? Muat contoh CV siap edit agar langsung kelihatan di Pratinjau A4.",
                  "Stuck on a blank page? Load an editable sample CV to see the live A4 layout immediately.",
                )}
              </span>
              <button
                type="button"
                className="outline ed-starter-btn"
                onClick={() => onChange(buildStarterProfile(lang))}
              >
                <Lightbulb size={13} strokeWidth={2.2} aria-hidden="true" />
                <span>{t("Isi contoh CV dulu", "Load sample CV")}</span>
              </button>
            </div>
          )}
        </div>
      )}

      <div className="fields-grid">
        {(["name", "email", "phone", "location"] as const).map((key) => (
          <Field key={key} label={localized(key)}>
            <input
              value={value[key]}
              maxLength={250}
              placeholder={biodataPlaceholders[key]}
              onChange={(event) =>
                onChange({ ...value, [key]: event.target.value })
              }
            />
          </Field>
        ))}
      </div>
      {order.map((key, sectionIndex) => {
        const items = value.items[key] ?? [];
        const defaultOpen =
          !bank && (key === "summary" || key === "experience") && doneCount < 4;
        const hint = sectionHint(key, lang);
        return (
          <details
            className="section-edit"
            key={key}
            open={defaultOpen || undefined}
            ref={(el) => {
              sectionRefs.current[key] = el;
            }}
          >
            <summary>
              {localized(key)} <span>{items.length}</span>
            </summary>
            <div className="section-edit-body">
              {hint && <p className="ed-section-hint">{hint}</p>}
              <div className="action-row">
                {[-1, 1].map((step) => (
                  <button
                    key={step}
                    type="button"
                    className="quiet"
                    disabled={!order[sectionIndex + step]}
                    onClick={() =>
                      onChange({
                        ...value,
                        order: swap(order, sectionIndex, step),
                      })
                    }
                  >
                    {step === -1
                      ? t("Naikkan bagian", "Move section up")
                      : t("Turunkan bagian", "Move section down")}
                  </button>
                ))}
              </div>
              {items.map((item, index) => {
                const update = (patch: Partial<Item>) =>
                  setItems(
                    key,
                    items.map((entry, entryIndex) =>
                      entryIndex === index ? { ...entry, ...patch } : entry,
                    ),
                  );
                const hints = sectionPlaceholders(key, lang);
                return (
                  <div className="entry-edit" key={index}>
                    {key !== "summary" && (
                      <div className="fields-grid">
                        <Field label={t("Judul", "Title")}>
                          <input
                            value={item.title}
                            maxLength={250}
                            placeholder={hints.title}
                            onChange={(e) => update({ title: e.target.value })}
                          />
                        </Field>
                        {key !== "links" && (
                          <Field
                            label={t("Detail atau periode", "Detail or period")}
                          >
                            <input
                              value={item.detail}
                              maxLength={250}
                              placeholder={hints.detail}
                              onChange={(e) =>
                                update({ detail: e.target.value })
                              }
                            />
                          </Field>
                        )}
                      </div>
                    )}
                    {key === "experience" ? (
                      <ExperienceBulletEditor
                        body={item.body}
                        onChange={(nextBody) => update({ body: nextBody })}
                        lang={lang}
                      />
                    ) : (
                      <Field
                        label={
                          key === "links" ? "URL" : t("Deskripsi", "Description")
                        }
                      >
                        <textarea
                          value={item.body}
                          maxLength={5000}
                          placeholder={hints.body}
                          onChange={(e) => update({ body: e.target.value })}
                        />
                      </Field>
                    )}
                    <div className="action-row">
                      {!bank && (
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={item.visible}
                            onChange={(e) =>
                              update({ visible: e.target.checked })
                            }
                          />
                          {t("Tampilkan", "Include")}
                        </label>
                      )}
                      {[-1, 1].map((step) => (
                        <button
                          key={step}
                          type="button"
                          className="quiet"
                          disabled={!items[index + step]}
                          onClick={() =>
                            setItems(key, swap(items, index, step))
                          }
                        >
                          {step === -1 ? t("Naik", "Up") : t("Turun", "Down")}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="quiet danger"
                        onClick={() =>
                          setItems(
                            key,
                            items.filter(
                              (_, entryIndex) => entryIndex !== index,
                            ),
                          )
                        }
                      >
                        {t("Hapus", "Remove")}
                      </button>
                    </div>
                  </div>
                );
              })}
              <button
                type="button"
                className="outline"
                disabled={items.length >= 40}
                onClick={() => setItems(key, [...items, { ...emptyItem }])}
              >
                <Plus size={13} strokeWidth={2.2} aria-hidden="true" />
                <span>
                  {t(`Tambah ${localized(key)}`, `Add ${localized(key)}`)}
                </span>
              </button>
            </div>
          </details>
        );
      })}
    </>
  );
}

export function Bank({
  lang,
  value,
  onSaved,
  apiPath = "/api/workspace",
}: {
  lang: Locale;
  value: Profile;
  onSaved: () => Promise<void>;
  apiPath?: string;
}) {
  const [draft, setDraft] = useState(value);
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const t = (id: string, en: string) => tr(lang, id, en);
  async function save() {
    setSaving(true);
    try {
      await api(apiPath, { op: "profile", data: draft });
      await onSaved();
      setStatus(t("Profil disimpan.", "Profile saved."));
    } catch (error) {
      setStatus(message(error, lang));
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="content narrow">
      <div className="page-heading">
        <div>
          <h1>{t("Bank profil", "Profile bank")}</h1>
          <p className="muted">
            {t(
              "Data master ini otomatis dipakai saat kamu membuat CV atau surat lamaran baru.",
              "Master details auto-filled whenever you create a new CV or cover letter.",
            )}
          </p>
        </div>
        <div className="action-row">
          <button disabled={saving} onClick={() => void save()}>
            {saving
              ? t("Menyimpan…", "Saving…")
              : t("Simpan profil", "Save profile")}
          </button>
        </div>
      </div>
      <Notice>{status}</Notice>
      <div className="ws-sheet-section">
        <ProfileFields value={draft} onChange={setDraft} lang={lang} bank />
        <div className="action-row" style={{ marginTop: "0.75rem" }}>
          <button disabled={saving} onClick={() => void save()}>
            {saving
              ? t("Menyimpan…", "Saving…")
              : t("Simpan profil", "Save profile")}
          </button>
        </div>
      </div>
    </div>
  );
}

function AiPanel({
  lang,
  data,
  enabled,
  apply,
  apiPath,
  tailorTrigger,
}: Copy & {
  data: DocumentData;
  enabled: boolean;
  apply: (value: DocumentData) => void;
  apiPath: string;
  tailorTrigger?: number;
}) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState("summary:0");
  const [job, setJob] = useState("");
  const [action, setAction] = useState("polish");
  const [to, setTo] = useState<Locale>(data.language === "id" ? "en" : "id");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [comparison, setComparison] = useState<{
    before: string;
    after: string;
    key: (typeof entries)[number];
    index: number;
    letter: boolean;
  } | null>(null);
  const jobInputRef = useRef<HTMLTextAreaElement>(null);
  const lastTriggerRef = useRef<number>(tailorTrigger ?? 0);
  const pendingFocusRef = useRef(false);
  const t = (id: string, en: string) => tr(lang, id, en);

  useEffect(() => {
    if (tailorTrigger && tailorTrigger !== lastTriggerRef.current) {
      lastTriggerRef.current = tailorTrigger;
      pendingFocusRef.current = true;
      setOpen(true);
      setAction("tailor");
    }
  }, [tailorTrigger]);

  useEffect(() => {
    if (!pendingFocusRef.current || !open || action !== "tailor") return;
    pendingFocusRef.current = false;
    const timer = window.setTimeout(() => {
      jobInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      jobInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open, action, tailorTrigger]);
  const candidates = entries.flatMap((key) =>
    (data.profile.items[key] ?? []).flatMap((item, index) =>
      item.body
        ? [{ key, index, name: item.title || word(lang, labels[key]) }]
        : [],
    ),
  );
  async function run() {
    const selected =
      candidates.find((item) => `${item.key}:${item.index}` === target) ??
      candidates[0];
    const text =
      data.kind === "letter"
        ? data.letter.body
        : selected
          ? data.profile.items[selected.key]?.[selected.index].body
          : "";
    if (!text) {
      setStatus(
        t(
          "Isi ringkasan, deskripsi, atau isi surat terlebih dahulu.",
          "Write a summary, description, or letter body first.",
        ),
      );
      return;
    }
    setBusy(true);
    setStatus("");
    setComparison(null);
    try {
      const response = await api<{ text: string }>(apiPath, {
        op: "ai",
        data: {
          action,
          language: action === "translate" ? to : data.language,
          text,
          job,
        },
      });
      setComparison({
        before: text,
        after: response.text,
        key: selected?.key ?? "summary",
        index: selected?.index ?? 0,
        letter: data.kind === "letter",
      });
    } catch (error) {
      setStatus(message(error, lang));
    } finally {
      setBusy(false);
    }
  }
  function accept() {
    if (!comparison) return;
    const { before, after, key, index, letter } = comparison;
    if (letter && data.letter.body === before)
      apply({ ...data, letter: { ...data.letter, body: after } });
    else if (!letter && data.profile.items[key]?.[index]?.body === before) {
      const items = data.profile.items[key]!.map((item, i) =>
        i === index ? { ...item, body: after } : item,
      );
      apply({
        ...data,
        profile: {
          ...data.profile,
          items: { ...data.profile.items, [key]: items },
        },
      });
    } else
      setStatus(
        t(
          "Teks berubah. Buat saran baru.",
          "The text changed. Request a new suggestion.",
        ),
      );
    setComparison(null);
  }
  return (
    <details
      className="section-edit"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{t("Asisten penulisan", "Writing assistant")}</summary>
      <div className="section-edit-body">
        {!enabled ? (
          <Notice>
            {t("AI belum dikonfigurasi.", "AI is not configured yet.")}
          </Notice>
        ) : (
          <>
            {data.kind === "cv" && candidates.length > 0 && (
              <Field label={t("Bagian dokumen", "Document section")}>
                <select
                  value={
                    candidates.some(
                      (item) => `${item.key}:${item.index}` === target,
                    )
                      ? target
                      : `${candidates[0].key}:${candidates[0].index}`
                  }
                  onChange={(e) => setTarget(e.target.value)}
                >
                  {candidates.map((item) => (
                    <option
                      key={`${item.key}:${item.index}`}
                      value={`${item.key}:${item.index}`}
                    >
                      {item.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label={t("Tindakan", "Action")}>
              <select
                value={action}
                onChange={(e) => setAction(e.target.value)}
              >
                <option value="polish">
                  {t("Rapikan teks", "Polish text")}
                </option>
                <option value="translate">
                  {t("Terjemahkan", "Translate")}
                </option>
                <option value="tailor">
                  {t("Sesuaikan dengan lowongan", "Tailor to a vacancy")}
                </option>
              </select>
            </Field>
            {action === "translate" && (
              <Field label={t("Bahasa tujuan", "Target language")}>
                <select
                  value={to}
                  onChange={(e) => setTo(e.target.value as Locale)}
                >
                  <option value="id">Bahasa Indonesia</option>
                  <option value="en">English</option>
                </select>
              </Field>
            )}
            {action === "tailor" && (
              <>
                <p className="muted">
                  {t(
                    "Fakta pengalaman, angka, dan kemampuan aslimu dipertahankan. Bandingkan Sebelum dan Sesudah lalu pilih Terapkan atau Abaikan.",
                    "Your real experience facts, numbers, and skills are preserved. Review Before and After, then choose Apply or Discard.",
                  )}
                </p>
                <Field label={t("Deskripsi lowongan", "Job description")}>
                  <textarea
                    ref={jobInputRef}
                    value={job}
                    maxLength={5000}
                    placeholder={t(
                      "Tempel deskripsi atau persyaratan lowongan di sini…",
                      "Paste the job description or requirements here…",
                    )}
                    onChange={(e) => setJob(e.target.value)}
                  />
                </Field>
              </>
            )}
            <button
              type="button"
              className="outline"
              disabled={busy || (action === "tailor" && !job.trim())}
              onClick={() => void run()}
            >
              {busy
                ? t("Memproses…", "Working…")
                : t("Lihat saran", "Get suggestion")}
            </button>
            {comparison && (
              <div className="comparison">
                <div>
                  <strong>{t("Sebelum", "Before")}</strong>
                  <p>{comparison.before}</p>
                </div>
                <div>
                  <strong>{t("Sesudah (Saran)", "After (Suggestion)")}</strong>
                  <p>{comparison.after}</p>
                </div>
                <div className="action-row">
                  <button type="button" onClick={accept}>
                    {t("Terapkan", "Apply")}
                  </button>
                  <button
                    type="button"
                    className="outline"
                    onClick={() => setComparison(null)}
                  >
                    {t("Abaikan", "Discard")}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
        <Notice>{status}</Notice>
      </div>
    </details>
  );
}

export function Editor({
  initial,
  lang,
  templates,
  ai,
  bank,
  fonts,
  apiPath = "/api/workspace",
  refresh,
  onDraft,
  onBack,
  registerFlush,
}: {
  initial: Draft;
  lang: Locale;
  templates: Template[];
  ai: boolean;
  bank: Profile;
  fonts?: FontAvailability;
  apiPath?: string;
  refresh: () => Promise<void>;
  onDraft: (draft: Draft) => void;
  onBack?: () => void;
  registerFlush: (callback: (() => Promise<unknown>) | null) => void;
}) {
  const [data, setData] = useState(initial.data);
  const [indicator, setIndicator] = useState<
    "saved" | "dirty" | "saving" | "error"
  >("saved");
  const [problem, setProblem] = useState("");
  const [screen, setScreen] = useState<"edit" | "ats" | "preview">("edit");
  const [rightTab, setRightTab] = useState<"preview" | "ats">("preview");
  const [exporting, setExporting] = useState(false);
  const [download, setDownload] = useState("");
  const [jobDupOpen, setJobDupOpen] = useState(false);
  const [jobCompany, setJobCompany] = useState("");
  const [jobRole, setJobRole] = useState(initial.data.target || "");
  const [linkToTracker, setLinkToTracker] = useState(true);
  const [jobDupError, setJobDupError] = useState("");
  const [jobDupBusy, setJobDupBusy] = useState(false);
  const [tailorTrigger, setTailorTrigger] = useState(0);
  const [tourSignal, setTourSignal] = useState(0);
  const formRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const state = useRef({
    revision: initial.revision,
    saved: JSON.stringify(initial.data),
    request: "",
    requestData: "",
  });
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const t = (id: string, en: string) => tr(lang, id, en);
  const edit = (value: DocumentData) => {
    setData(value);
    setIndicator("dirty");
    setProblem("");
    setDownload("");
  };
  const save = useCallback(
    (value: DocumentData) => {
      const task = queue.current
        .catch(() => {})
        .then(async () => {
          const encoded = JSON.stringify(value);
          if (encoded === state.current.saved) {
            setIndicator("saved");
            return;
          }
          setIndicator("saving");
          try {
            const parsed = documentData.safeParse(value);
            if (!parsed.success) throw new Error("INVALID_INPUT");
            const saved = await api<Draft>(apiPath, {
              op: "save",
              id: initial.id,
              revision: state.current.revision,
              data: parsed.data,
            });
            state.current.revision = saved.revision;
            state.current.saved = encoded;
            setIndicator("saved");
          } catch (error) {
            setIndicator("error");
            setProblem(message(error, lang));
            throw error;
          }
        });
      queue.current = task;
      return task;
    },
    [apiPath, initial.id, lang],
  );
  useEffect(() => {
    if (JSON.stringify(data) === state.current.saved) return;
    const timer = window.setTimeout(() => {
      void save(data).catch(() => {});
    }, 650);
    return () => clearTimeout(timer);
  }, [data, save]);
  useEffect(() => {
    registerFlush(() => save(data));
    const warn = (event: BeforeUnloadEvent) => {
      if (JSON.stringify(data) !== state.current.saved) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      registerFlush(null);
      window.removeEventListener("beforeunload", warn);
    };
  }, [data, save, registerFlush]);
  async function downloadPdf() {
    setExporting(true);
    setProblem("");
    try {
      await save(data);
      const snapshot = JSON.stringify(data);
      if (snapshot !== state.current.requestData) {
        state.current.request = crypto.randomUUID();
        state.current.requestData = snapshot;
      }
      const response = await api<{ id: string; localPrint?: boolean }>(apiPath, {
        op: "export",
        id: initial.id,
        requestId: state.current.request,
      });
      if (response.localPrint) {
        openLocalA4Print(data, fonts);
        await refresh();
        return;
      }
      setDownload(`/api/exports/${response.id}`);
      await refresh();
    } catch (error) {
      setProblem(message(error, lang));
    } finally {
      setExporting(false);
    }
  }
  async function duplicate(language: Locale, sameLanguageCopy = false) {
    setProblem("");
    try {
      await save(data);
      const suffix = sameLanguageCopy
        ? t("Salinan", "Copy")
        : language.toUpperCase();
      const result = await api<Draft>(apiPath, {
        op: "save",
        data: {
          ...data,
          title: `${data.title.slice(0, 230)} · ${suffix}`,
          language,
          needsTranslation:
            (!sameLanguageCopy && language !== data.language) ||
            data.needsTranslation,
        },
      });
      await refresh();
      onDraft(result);
    } catch (error) {
      setProblem(message(error, lang));
    }
  }
  async function duplicateForJob(event: React.FormEvent) {
    event.preventDefault();
    setJobDupError("");
    setProblem("");
    const company = jobCompany.trim();
    const role = jobRole.trim();
    if (!company || !role) {
      setJobDupError(
        t(
          "Isi nama perusahaan dan posisi tujuan terlebih dahulu.",
          "Enter both the target company and target role first.",
        ),
      );
      return;
    }
    setJobDupBusy(true);
    try {
      await save(data);
      const baseTitle = data.title.slice(0, 140);
      const nextTitle = `${baseTitle} · ${company} (${role})`.slice(0, 250);
      const result = await api<Draft>(apiPath, {
        op: "save",
        data: {
          ...data,
          title: nextTitle,
          target: role,
        },
      });
      if (linkToTracker && apiPath === "/api/workspace") {
        await api(apiPath, {
          op: "application",
          data: {
            ...blankApplication,
            company,
            role,
            status: "saved",
            cv: result.id,
          },
        });
      }
      setJobDupOpen(false);
      setJobCompany("");
      await refresh();
      onDraft(result);
    } catch (error) {
      setProblem(message(error, lang));
    } finally {
      setJobDupBusy(false);
    }
  }
  const catalog = templates.filter(
    (item) =>
      item.published &&
      !templates.some(
        (other) => other.slug === item.slug && other.version > item.version,
      ),
  );
  const choice = `${data.template.slug}:${data.template.version}`;
  const fontInfo = resolveFontStack(data, fonts);
  const activeSize = resolveDocumentFontSize(data);
  const atsQuick = useMemo(
    () => (data.kind === "cv" ? evaluateAtsScore(data, lang) : null),
    [data, lang],
  );
  return (
    <div className="editor content">
      <div className="page-heading editor-sticky-bar">
        <div className="editor-head-meta">
          <div className="editor-title-row">
            {onBack && (
              <button
                type="button"
                className="quiet ed-back-btn"
                onClick={onBack}
                aria-label={t("Kembali ke daftar dokumen", "Back to documents")}
              >
                <ArrowLeft size={14} strokeWidth={2.2} aria-hidden="true" />
                <span>{t("Dokumen", "Docs")}</span>
              </button>
            )}
            <h1>
              {data.kind === "cv"
                ? t("Edit CV", "Edit CV")
                : t("Edit surat lamaran", "Edit cover letter")}
            </h1>
            <span
              className={`editor-save-pill${
                indicator === "saving"
                  ? " is-saving"
                  : indicator === "error"
                    ? " is-error"
                    : indicator === "dirty"
                      ? " is-dirty"
                      : ""
              }`}
              role="status"
            >
              {indicator === "saved"
                ? t("Tersimpan", "Saved")
                : indicator === "saving"
                  ? t("Menyimpan…", "Saving…")
                  : indicator === "error"
                    ? t("Gagal simpan", "Save error")
                    : t("Belum disimpan", "Unsaved")}
            </span>
            {atsQuick && (
              <button
                type="button"
                className={`ats-score-pill is-${atsQuick.grade}`}
                onClick={() => {
                  setRightTab("ats");
                  setScreen("ats");
                }}
              >
                <Sparkles size={12} strokeWidth={2.2} aria-hidden="true" />
                <span>
                  {t(`Skor ATS ${atsQuick.score}/100`, `ATS Score ${atsQuick.score}/100`)}
                </span>
              </button>
            )}
          </div>
        </div>
        <div className="action-row">
          <button
            type="button"
            className="quiet"
            onClick={() => setTourSignal((n) => n + 1)}
            aria-label={t("Buka panduan singkat editor", "Open quick editor guide")}
          >
            <Compass size={14} strokeWidth={2.2} aria-hidden="true" />
            <span>{t("Panduan", "Guide")}</span>
          </button>
          <button
            className="outline"
            onClick={() => void save(data).catch(() => {})}
          >
            {t("Simpan", "Save")}
          </button>
          <button
            data-tour="editor-export"
            disabled={exporting}
            onClick={() => void downloadPdf()}
          >
            <DownloadIcon />
            {exporting
              ? t("Menyiapkan…", "Preparing…")
              : t("Ekspor PDF", "Export PDF")}
          </button>
          {download && (
            <a className="button outline" href={download}>
              <DownloadIcon />
              {t("Unduh PDF", "Download PDF")}
            </a>
          )}
        </div>
      </div>
      <Notice>{problem}</Notice>
      <div
        className="mobile-editor-tabs"
        role="group"
        aria-label={t("Mode editor", "Editor mode")}
      >
        <button
          type="button"
          className={screen === "edit" ? "" : "outline"}
          aria-pressed={screen === "edit"}
          onClick={() => {
            setScreen("edit");
            requestAnimationFrame(() =>
              formRef.current?.focus({ preventScroll: true }),
            );
          }}
        >
          {t("Edit", "Edit")}
        </button>
        {data.kind === "cv" && (
          <button
            type="button"
            className={screen === "ats" ? "" : "outline"}
            aria-pressed={screen === "ats"}
            onClick={() => {
              setScreen("ats");
              setRightTab("ats");
              requestAnimationFrame(() =>
                previewRef.current?.focus({ preventScroll: true }),
              );
            }}
          >
            {atsQuick
              ? t(`Skor ATS (${atsQuick.score})`, `ATS (${atsQuick.score})`)
              : t("Skor ATS", "ATS Score")}
          </button>
        )}
        <button
          type="button"
          className={screen === "preview" ? "" : "outline"}
          aria-pressed={screen === "preview"}
          onClick={() => {
            setScreen("preview");
            setRightTab("preview");
            requestAnimationFrame(() =>
              previewRef.current?.focus({ preventScroll: true }),
            );
          }}
        >
          {t("Pratinjau A4", "A4 Preview")}
        </button>
      </div>
      <div className="editor-grid" data-screen={screen}>
        <div
          className="editor-form"
          data-tour="editor-form"
          ref={formRef}
          tabIndex={-1}
        >
          <div className="editor-meta-strip">
            <div className="fields-grid">
              <Field label={t("Nama draf", "Draft name")}>
                <input
                  value={data.title}
                  maxLength={250}
                  onChange={(e) => edit({ ...data, title: e.target.value })}
                />
              </Field>
              <Field label={t("Target posisi", "Target role")}>
                <input
                  value={data.target}
                  maxLength={250}
                  onChange={(e) => edit({ ...data, target: e.target.value })}
                />
              </Field>
            </div>
            <div className="editor-config-grid">
              {data.kind === "cv" && (
                <Field label="Template">
                  <select
                    value={choice}
                    onChange={(e) => {
                      const template = catalog.find(
                        (item) =>
                          `${item.slug}:${item.version}` === e.target.value,
                      );
                      if (template) edit({ ...data, template });
                    }}
                  >
                    {!catalog.some(
                      (item) => `${item.slug}:${item.version}` === choice,
                    ) && (
                      <option value={choice}>
                        {data.template.name} · v{data.template.version}
                      </option>
                    )}
                    {catalog.map((item) => (
                      <option
                        key={item.slug}
                        value={`${item.slug}:${item.version}`}
                      >
                        {item.name}
                        {item.premium ? " · Premium" : ""}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label={t("Font dokumen", "Document font")}>
                <select
                  value={fontInfo.id}
                  onChange={(e) =>
                    edit({ ...data, font: e.target.value as CvFontId })
                  }
                >
                  <optgroup label="Sans serif">
                    {cvFonts
                      .filter((item) => item.group === "sans")
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                  </optgroup>
                  <optgroup label="Serif">
                    {cvFonts
                      .filter((item) => item.group === "serif")
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                  </optgroup>
                </select>
              </Field>
              <Field label={t("Ukuran teks isi", "Body text size")}>
                <select
                  value={activeSize ? String(activeSize) : ""}
                  onChange={(e) =>
                    edit({
                      ...data,
                      fontSize: e.target.value
                        ? Number(e.target.value)
                        : undefined,
                    })
                  }
                >
                  <option value="">
                    {t("10,5 pt (Bawaan)", "10.5 pt (Default)")}
                  </option>
                  {activeSize === 9 && <option value="9">9 pt</option>}
                  <option value="10">10 pt</option>
                  <option value="11">11 pt</option>
                  <option value="12">12 pt</option>
                </select>
              </Field>
              <Field label={t("Bahasa dokumen", "Document language")}>
                <select
                  value={data.language}
                  onChange={(e) =>
                    edit({
                      ...data,
                      language: e.target.value as Locale,
                      needsTranslation: true,
                    })
                  }
                >
                  <option value="id">Indonesia</option>
                  <option value="en">English</option>
                </select>
              </Field>
            </div>
            {!fontInfo.available && (
              <p className="muted font-hint">
                {t(
                  `Font ${fontInfo.entry.label} belum tersedia di mesin render; pratinjau dan PDF memakai fallback ${fontInfo.activeFontName}.`,
                  `${fontInfo.entry.label} is unavailable on the render host; preview and PDF use ${fontInfo.activeFontName} as fallback.`,
                )}
              </p>
            )}
          </div>
          <div className="editor-tools-bar">
            <button
              type="button"
              className="quiet"
              onClick={() => void duplicate(data.language, true)}
            >
              {t("Duplikat draf", "Duplicate draft")}
            </button>
            <button
              type="button"
              className="quiet"
              onClick={() =>
                void duplicate(data.language === "id" ? "en" : "id")
              }
            >
              {t("Duplikat ke", "Duplicate to")}{" "}
              {data.language === "id" ? "EN" : "ID"}
            </button>
            {data.kind === "cv" && (
              <>
                <button
                  type="button"
                  className="outline"
                  onClick={() => {
                    setJobRole(data.target || "");
                    setJobDupError("");
                    setJobDupOpen((prev) => !prev);
                  }}
                >
                  {t(
                    "Duplikat untuk lowongan lain",
                    "Duplicate for another job",
                  )}
                </button>
                <button
                  type="button"
                  className="outline"
                  onClick={() => setTailorTrigger((n) => n + 1)}
                >
                  {t("Sesuaikan dengan lowongan", "Tailor to a vacancy")}
                </button>
              </>
            )}
            {data.needsTranslation && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={false}
                  onChange={() => edit({ ...data, needsTranslation: false })}
                />
                {t("Tandai terjemahan selesai", "Mark translation complete")}
              </label>
            )}
          </div>
          {data.kind === "cv" && jobDupOpen && (
            <form
              className="job-dup-panel"
              noValidate
              onSubmit={(e) => void duplicateForJob(e)}
            >
              <p className="summary-brief-label">
                {t(
                  "Buat versi CV khusus untuk lowongan lain",
                  "Create a tailored CV copy for another job",
                )}
              </p>
              <div className="fields-grid">
                <Field label={t("Perusahaan tujuan *", "Target company *")}>
                  <input
                    required
                    maxLength={150}
                    value={jobCompany}
                    onChange={(e) => {
                      setJobCompany(e.target.value);
                      setJobDupError("");
                    }}
                    placeholder={t("Contoh: PT Karya Nusantara", "e.g., Acme Studio")}
                  />
                </Field>
                <Field label={t("Posisi tujuan *", "Target role *")}>
                  <input
                    required
                    maxLength={150}
                    value={jobRole}
                    onChange={(e) => {
                      setJobRole(e.target.value);
                      setJobDupError("");
                    }}
                    placeholder={t("Contoh: Product Designer", "e.g., Product Designer")}
                  />
                </Field>
              </div>
              {apiPath === "/api/workspace" && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={linkToTracker}
                    onChange={(e) => setLinkToTracker(e.target.checked)}
                  />
                  {t(
                    "Hubungkan versi ini ke Pelacak Lamaran",
                    "Link this version to Application Tracker",
                  )}
                </label>
              )}
              {jobDupError && (
                <p className="field-error" role="alert">
                  {jobDupError}
                </p>
              )}
              <div className="action-row">
                <button type="submit" disabled={jobDupBusy}>
                  {jobDupBusy
                    ? t("Membuat salinan…", "Creating copy…")
                    : t("Buat salinan CV", "Create CV copy")}
                </button>
                <button
                  type="button"
                  className="outline"
                  disabled={jobDupBusy}
                  onClick={() => setJobDupOpen(false)}
                >
                  {t("Batal", "Cancel")}
                </button>
              </div>
            </form>
          )}
          {data.kind === "cv" ? (
            <ProfileFields
              value={data.profile}
              onChange={(profile) => edit({ ...data, profile })}
              lang={lang}
            />
          ) : (
            <>
              <div className="action-row">
                <button
                  className="quiet"
                  onClick={() =>
                    edit({ ...data, profile: structuredClone(bank) })
                  }
                >
                  {t("Ambil dari bank profil", "Use profile bank")}
                </button>
              </div>
              <Field label={t("Nama pengirim", "Sender name")}>
                <input
                  value={data.profile.name}
                  maxLength={250}
                  onChange={(e) =>
                    edit({
                      ...data,
                      profile: { ...data.profile, name: e.target.value },
                    })
                  }
                />
              </Field>
              {letterFields.map((key) => (
                <Field key={key} label={word(lang, letterLabels[key])}>
                  {(["opening", "body", "closing"] as string[]).includes(
                    key,
                  ) ? (
                    <textarea
                      value={data.letter[key]}
                      maxLength={5000}
                      onChange={(e) =>
                        edit({
                          ...data,
                          letter: { ...data.letter, [key]: e.target.value },
                        })
                      }
                    />
                  ) : (
                    <input
                      value={data.letter[key]}
                      maxLength={250}
                      onChange={(e) =>
                        edit({
                          ...data,
                          letter: { ...data.letter, [key]: e.target.value },
                        })
                      }
                    />
                  )}
                </Field>
              ))}
            </>
          )}
          <AiPanel
            lang={lang}
            t={t}
            data={data}
            enabled={ai}
            apply={edit}
            apiPath={apiPath}
            tailorTrigger={tailorTrigger}
          />
        </div>
        <div
          className="preview-panel"
          data-tour="editor-preview"
          ref={previewRef}
          tabIndex={0}
          role="region"
          aria-label={t("Pratinjau dokumen dan skor ATS", "Document preview and ATS score")}
        >
          {data.kind === "cv" && (
            <div
              className="preview-panel-tabs"
              role="group"
              aria-label={t("Pilih tampilan panel kanan", "Switch right panel view")}
            >
              <button
                type="button"
                className={rightTab === "preview" ? "is-active" : ""}
                aria-pressed={rightTab === "preview"}
                onClick={() => setRightTab("preview")}
              >
                {t("Pratinjau A4", "A4 Preview")}
              </button>
              <button
                type="button"
                data-tour="editor-ats"
                className={rightTab === "ats" ? "is-active" : ""}
                aria-pressed={rightTab === "ats"}
                onClick={() => setRightTab("ats")}
              >
                <Sparkles size={14} strokeWidth={2.2} aria-hidden="true" />
                <span>
                  {atsQuick
                    ? t(`Skor ATS (${atsQuick.score}/100)`, `ATS Score (${atsQuick.score}/100)`)
                    : t("Skor ATS", "ATS Score")}
                </span>
              </button>
            </div>
          )}
          {data.kind === "cv" && rightTab === "ats" ? (
            <AtsScorePanel data={data} lang={lang} />
          ) : (
            <Paper data={data} fonts={fonts} />
          )}
        </div>
      </div>
      <GuidedTour
        storageKey="arahin_tour_editor_v1"
        steps={EDITOR_TOUR_STEPS}
        lang={lang}
        autoStartOnce
        openSignal={tourSignal}
      />
    </div>
  );
}
