"use client";

import "@/app/workspace.css";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bold,
  Camera,
  Check,
  Compass,
  Eye,
  FileEdit,
  Lightbulb,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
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
  type CvDensity,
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
import { TabSectionSkeleton } from "./skeleton";
import type { TourStep } from "./guided-tour";

const AtsScorePanel = dynamic(
  () => import("./ats-score-panel").then((mod) => ({ default: mod.AtsScorePanel })),
  { ssr: false, loading: () => <TabSectionSkeleton /> },
);
const GuidedTour = dynamic(
  () => import("./guided-tour").then((mod) => ({ default: mod.GuidedTour })),
  { ssr: false },
);

const EDITOR_TOUR_STEPS: readonly TourStep[] = [
  {
    id: "editor-form",
    selector: '[data-tour="editor-form"]',
    badge: ["Langkah 1", "Step 1"],
    title: ["Isi Data CV", "Fill In Your CV Details"],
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
    .map((line) => line.replace(/^\s*(?:[-•]\s*|\*\s+)/, "").trim())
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

function autoBoldMetrics(text: string): string {
  if (!text.trim()) return text;
  const parts = text.split(/(\*\*[^*\n]+?\*\*)/g);
  return parts
    .map((part) => {
      if (part.startsWith("**") && part.endsWith("**")) return part;
      return part.replace(
        /\b((?:SIM\s+[A-C][12]?|IPK\s+\d[.,]\d+(?:\/\d[.,]\d+)?|GPA\s+\d[.,]\d+(?:\/\d[.,]\d+)?|Rp\s?\d[\d.,]*(?:\s?(?:juta|jt|ribu|rb|M))?|~?\d+(?:[.,]\d+)?\s*(?:%|persen|\+|x|kali|tahun|bulan|minggu|hari|jam|proyek|klien|pengguna|peserta|tim|orang|peran|alur|layar|halaman|fitur|komponen|templat|framework|sektor|divisi|users|clients|projects|screens|teams|pages|months|years)))\b/gi,
        "**$1**",
      );
    })
    .join("");
}

async function compressPortraitPhoto(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("PHOTO_LOAD_FAILED"));
      el.src = objectUrl;
    });
    const targetW = 264;
    const targetH = 330;
    const targetRatio = targetW / targetH;
    const srcRatio = img.width / img.height;
    let sx = 0;
    let sy = 0;
    let sw = img.width;
    let sh = img.height;
    if (srcRatio > targetRatio) {
      sw = Math.round(img.height * targetRatio);
      sx = Math.round((img.width - sw) / 2);
    } else {
      sh = Math.round(img.width / targetRatio);
      sy = Math.round((img.height - sh) * 0.15);
    }
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("CANVAS_UNAVAILABLE");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
    let dataUrl = canvas.toDataURL("image/jpeg", 0.84);
    if (dataUrl.length > 220_000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.68);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const CORE_CV_SECTIONS = new Set<(typeof entries)[number]>([
  "links",
  "summary",
  "experience",
  "education",
  "skills",
]);

const BULLET_SECTIONS = new Set<(typeof entries)[number]>([
  "experience",
  "projects",
  "organizations",
]);

const COMPACT_EDIT_SECTIONS = new Set<(typeof entries)[number]>([
  "ambassador",
  "awards",
  "certificates",
]);

type SectionFieldMeta = {
  titleLabel: string;
  titlePlaceholder: string;
  orgLabel?: string;
  orgPlaceholder?: string;
  detailLabel?: string;
  detailPlaceholder?: string;
  bodyLabel?: string;
  bodyPlaceholder?: string;
  showLinkFields?: boolean;
  linkLabelPlaceholder?: string;
  linkUrlPlaceholder?: string;
};

function getSectionFieldMeta(
  key: (typeof entries)[number],
  lang: Locale,
): SectionFieldMeta {
  const t = (id: string, en: string) => tr(lang, id, en);
  switch (key) {
    case "links":
      return {
        titleLabel: t("Label / Badge (mis. GitHub, LinkedIn, SIM B1 Aktif)", "Label / Badge (e.g. GitHub, LinkedIn, License)"),
        titlePlaceholder: t("Contoh: GitHub atau SIM B1 Aktif", "e.g. GitHub or Portfolio"),
        bodyLabel: t("URL (kosongkan jika hanya teks badge)", "URL (leave blank for plain text badge)"),
        bodyPlaceholder: "https://github.com/username",
      };
    case "summary":
      return {
        titleLabel: "",
        titlePlaceholder: "",
        bodyLabel: t("Paragraf Tentang Saya", "About Me paragraph"),
        bodyPlaceholder: t(
          "Contoh: Mahasiswa S1 Teknik Informatika yang fokus pada **Software Development** dan **Data Analytics**, berpengalaman membangun aplikasi web dengan Python, SQL, dan JavaScript.",
          "e.g. Computer Science student focused on **Software Development** and **Data Analytics**, experienced in building web apps with Python, SQL, and JavaScript.",
        ),
      };
    case "experience":
      return {
        titleLabel: t("Jabatan / Posisi", "Role / Position"),
        titlePlaceholder: t("Contoh: Driver Distribusi / Staff Administrasi", "e.g. Operations Admin Intern"),
        orgLabel: t("Perusahaan / Instansi", "Company / Organization"),
        orgPlaceholder: t("Contoh: PT Karya Mandiri", "e.g. Acme Corp"),
        detailLabel: t("Periode / Lokasi", "Period / Location"),
        detailPlaceholder: t("Contoh: Jan 2025 - Sekarang (atau Bekasi)", "e.g. Jan 2025 - Present"),
        showLinkFields: true,
        linkLabelPlaceholder: t("Opsional: web perusahaan", "Optional: company site"),
        linkUrlPlaceholder: "https://...",
      };
    case "education":
      return {
        titleLabel: t("Nama Universitas / Sekolah", "University / School Name"),
        titlePlaceholder: t("Contoh: Universitas Trunojoyo Madura", "e.g. State University"),
        orgLabel: t("Jenjang, Jurusan & IPK", "Degree, Major & GPA"),
        orgPlaceholder: t("Contoh: S1 Teknik Informatika | **IPK 3.64/4.00**", "e.g. B.S. Computer Science | **GPA 3.74/4.00**"),
        detailLabel: t("Tahun Masuk - Lulus", "Years"),
        detailPlaceholder: t("Contoh: 2024 - Sekarang", "e.g. 2022 - 2026"),
        bodyLabel: t("Fokus studi / pencapaian akademik (opsional, 1 baris = 1 poin)", "Focus / honors (optional, 1 line = 1 bullet)"),
        bodyPlaceholder: t("Contoh: Fokus pengembangan web & analisis data.\nPenerima Beasiswa Unggulan 2025.", "e.g. Focus in web engineering & analytics.\nMerit Scholarship Recipient 2025."),
      };
    case "projects":
      return {
        titleLabel: t("Peran di Proyek", "Role in Project"),
        titlePlaceholder: t("Contoh: Pengembang Web / Product Owner", "e.g. Frontend Developer"),
        orgLabel: t("Nama Proyek / Aplikasi", "Project / Product Name"),
        orgPlaceholder: t("Contoh: Healthi (Aplikasi Web Informasi Kesehatan)", "e.g. Healthi Web App"),
        detailLabel: t("Bulan & Tahun", "Month & Year"),
        detailPlaceholder: t("Contoh: Mei 2026", "e.g. May 2026"),
        showLinkFields: true,
        linkLabelPlaceholder: t("Contoh: GitHub atau Live Demo", "e.g. GitHub or Live Demo"),
        linkUrlPlaceholder: "https://github.com/...",
      };
    case "organizations":
      return {
        titleLabel: t("Jabatan / Divisi", "Role / Division"),
        titlePlaceholder: t("Contoh: Ketua Divisi Acara / Koordinator Media", "e.g. Head of Events"),
        orgLabel: t("Nama Organisasi / Kepanitiaan", "Organization / Event Name"),
        orgPlaceholder: t("Contoh: Himpunan Mahasiswa Informatika", "e.g. Student Engineering Society"),
        detailLabel: t("Periode", "Period"),
        detailPlaceholder: t("Contoh: 2024 - 2025", "e.g. 2024 - 2025"),
        showLinkFields: true,
        linkLabelPlaceholder: t("Opsional: Link bukti", "Optional: proof link"),
        linkUrlPlaceholder: "https://...",
      };
    case "ambassador":
      return {
        titleLabel: t("Nama Program Duta / Mentoring", "Program / Ambassador Title"),
        titlePlaceholder: t("Contoh: Campus Ambassador Batch 5", "e.g. Campus Ambassador Batch 5"),
        orgLabel: t("Penyelenggara & Kontribusi Singkat", "Organizer & Brief Impact"),
        orgPlaceholder: t("Contoh: Dicoding Indonesia · Terpilih dari 500 pendaftar", "e.g. Tech Academy · Selected from 500 applicants"),
        detailLabel: t("Tahun", "Year"),
        detailPlaceholder: "2025",
        showLinkFields: true,
        linkLabelPlaceholder: t("Opsional: Bukti", "Optional: Proof"),
        linkUrlPlaceholder: "https://...",
      };
    case "awards":
      return {
        titleLabel: t("Peringkat / Juara", "Award / Rank"),
        titlePlaceholder: t("Contoh: Juara 1 UI/UX Design Competition", "e.g. 1st Place UI/UX Design Competition"),
        orgLabel: t("Penyelenggara & Tingkat", "Organizer & Level"),
        orgPlaceholder: t("Contoh: GEMASTIK Kemendikbud (Nasional)", "e.g. National Tech Festival"),
        detailLabel: t("Bulan & Tahun", "Month & Year"),
        detailPlaceholder: t("Contoh: Okt 2025", "e.g. Oct 2025"),
        showLinkFields: true,
        linkLabelPlaceholder: t("Opsional: Sertifikat", "Optional: Certificate"),
        linkUrlPlaceholder: "https://...",
      };
    case "publications":
      return {
        titleLabel: t("Peran Penulis", "Author Role"),
        titlePlaceholder: t("Contoh: Penulis Utama", "e.g. First Author"),
        orgLabel: t("Nama Jurnal / Konferensi", "Journal / Conference"),
        orgPlaceholder: t("Contoh: Jurnal Teknologi Informasi, Vol. 8 No. 2", "e.g. Journal of Information Systems, Vol. 8"),
        detailLabel: t("Bulan & Tahun Terbit", "Publication Date"),
        detailPlaceholder: t("Contoh: Agu 2025", "e.g. Aug 2025"),
        bodyLabel: t("Judul Karya Ilmiah / Artikel", "Paper / Article Title"),
        bodyPlaceholder: t("Contoh: Implementasi Sistem Rekomendasi Karier Berbasis Web untuk Mahasiswa.", "e.g. Web-Based Career Recommendation System for University Students."),
        showLinkFields: true,
        linkLabelPlaceholder: "DOI / Google Scholar",
        linkUrlPlaceholder: "https://doi.org/...",
      };
    case "skills":
      return {
        titleLabel: t("Kategori (Kolom Kiri)", "Category (Left Column)"),
        titlePlaceholder: t("Contoh: Bahasa Pemrograman / Lisensi Mengemudi", "e.g. Programming Languages / Tools"),
        bodyLabel: t("Daftar Kemampuan (Kolom Kanan, pisah koma)", "Skills List (Right Column, comma-separated)"),
        bodyPlaceholder: t("Contoh: Python, JavaScript, SQL, React.js atau **SIM B1** (Aktif)", "e.g. Python, JavaScript, SQL, React.js, Tailwind CSS"),
      };
    case "certificates":
      return {
        titleLabel: t("Nama Sertifikat / Lisensi", "Certificate / License Name"),
        titlePlaceholder: t("Contoh: Google Data Analytics Professional Certificate", "e.g. Google Data Analytics Certificate"),
        orgLabel: t("Lembaga Penyelenggara", "Issuing Organization"),
        orgPlaceholder: t("Contoh: Coursera · Kredensial Terverifikasi", "e.g. Coursera · Verified Credential"),
        detailLabel: t("Tahun", "Year"),
        detailPlaceholder: "2025",
        showLinkFields: true,
        linkLabelPlaceholder: t("Contoh: Lihat Kredensial", "e.g. View Credential"),
        linkUrlPlaceholder: "https://...",
      };
    case "languages":
      return {
        titleLabel: t("Bahasa (Kolom Kiri)", "Language (Left Column)"),
        titlePlaceholder: t("Contoh: Bahasa Inggris", "e.g. English"),
        bodyLabel: t("Tingkat & Skor Tes (Kolom Kanan)", "Proficiency & Test Score (Right Column)"),
        bodyPlaceholder: t("Contoh: **EF SET 72/100 (CEFR C2)** atau Aktif Lisan & Tulisan", "e.g. **EF SET 72/100 (CEFR C2)** or Professional Working Proficiency"),
      };
  }
}

function ExperienceBulletEditor({
  body,
  onChange,
  lang,
  titleText,
}: {
  body: string;
  onChange: (nextBody: string) => void;
  lang: Locale;
  titleText?: string;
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

  const applyAutoBold = () => {
    if (rawMode) {
      const next = autoBoldMetrics(body);
      setSyncedBody(next);
      onChange(next);
      return;
    }
    updateSlots([
      autoBoldMetrics(slots[0]),
      autoBoldMetrics(slots[1]),
      autoBoldMetrics(slots[2]),
    ]);
  };

  const effectiveOptional = showOptional || Boolean(slots[2]);

  if (rawMode) {
    return (
      <div className="ed-points-wrap">
        <div className="ed-points-head">
          <span className="ed-points-title">
            {titleText ??
              t("Poin pencapaian (1 baris = 1 poin)", "Bullet points (1 line = 1 bullet)")}
          </span>
          <div className="ed-points-actions">
            <button
              type="button"
              className="ed-bold-btn"
              onClick={applyAutoBold}
              title={t("Otomatis tebalkan angka & metrik dengan **...**", "Auto-bold metrics with **...**")}
            >
              <Bold size={11} strokeWidth={2.5} aria-hidden="true" />
              <span>{t("Tebalkan angka", "Bold metrics")}</span>
            </button>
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
              {t("Mode poin (2 + 1)", "2 + 1 bullet mode")}
            </button>
          </div>
        </div>
        <textarea
          value={body}
          maxLength={5000}
          onChange={(e) => {
            setSyncedBody(e.target.value);
            onChange(e.target.value);
          }}
          placeholder={t(
            "Tulis 1 poin per baris. Bungkus angka penting dengan **teks** agar tebal.",
            "Write 1 bullet per line. Wrap key metrics in **bold**.",
          )}
        />
        <p className="ed-inline-tip">
          {t(
            "Tips: tulis **teks** untuk menebalkan angka atau kata kunci di pratinjau A4.",
            "Tip: wrap **text** to bold key metrics in the A4 preview.",
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="ed-points-wrap">
      <div className="ed-points-head">
        <span className="ed-points-title">
          {titleText ??
            t(
              "Poin pencapaian (maks. 2 poin utama + 1 opsional)",
              "Achievement bullets (max 2 main + 1 optional)",
            )}
        </span>
        <div className="ed-points-actions">
          <button
            type="button"
            className="ed-bold-btn"
            onClick={applyAutoBold}
            title={t("Otomatis tebalkan angka & metrik dengan **...**", "Auto-bold metrics with **...**")}
          >
            <Bold size={11} strokeWidth={2.5} aria-hidden="true" />
            <span>{t("Tebalkan angka", "Bold metrics")}</span>
          </button>
          <button
            type="button"
            className="quiet ed-mini-link"
            onClick={() => setShowSample((prev) => !prev)}
          >
            <Lightbulb size={12} strokeWidth={2.2} aria-hidden="true" />
            <span>{showSample ? t("Tutup contoh", "Hide example") : t("Contoh", "Example")}</span>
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
              "Mengelola **40+ invoice** bulanan & rekap kas harian memakai **Microsoft Excel**.",
              "Managed **40+ monthly invoices** and daily cash recaps in **Microsoft Excel**.",
            )}
          </p>
          <p>
            <strong>2.</strong>{" "}
            {t(
              "Mempercepat penyusunan laporan bulanan **30%** dengan template rumus otomatis.",
              "Reduced monthly reporting turnaround by **30%** using automated spreadsheet templates.",
            )}
          </p>
          <button
            type="button"
            className="quiet ed-mini-link"
            onClick={() => {
              updateSlots([
                t(
                  "Mengelola **40+ invoice** bulanan & rekap kas harian memakai **Microsoft Excel**.",
                  "Managed **40+ monthly invoices** and daily cash recaps in **Microsoft Excel**.",
                ),
                t(
                  "Mempercepat penyusunan laporan bulanan **30%** dengan template rumus otomatis.",
                  "Reduced monthly reporting turnaround by **30%** using automated spreadsheet templates.",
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
            "Poin 1 (Tugas utama): Apa yang kamu kerjakan? Gunakan **teks** untuk kata penting.",
            "Point 1 (Main duty): What did you build or handle? Wrap **text** to bold.",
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
            "Poin 2 (Hasil/dampak): Sertakan angka, persen, atau skala proyek bila ada.",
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
    case "ambassador":
      return t(
        "Program duta kampus, brand ambassador, asisten praktikum, atau mentoring (tampil 1 baris ringkas).",
        "Campus ambassador, assistantship, or mentoring programs (rendered in compact 1-line rows).",
      );
    case "awards":
      return t(
        "Juara lomba, beasiswa, atau penghargaan (tampil 1 baris ringkas: Peringkat | Penyelenggara | Tahun).",
        "Competitions, scholarships, or honors (rendered in compact 1-line rows).",
      );
    case "publications":
      return t(
        "Artikel jurnal, prosiding konferensi, atau HKI lengkap dengan tautan DOI / Google Scholar.",
        "Journal papers, conference proceedings, or IP filings with optional DOI / Scholar links.",
      );
    case "languages":
      return t(
        "Sebutkan bahasa dan skor tes bila ada (mis. **EF SET 72/100 (CEFR C2)**, TOEFL, IELTS).",
        "List languages and test scores if available (e.g. **EF SET 72/100 (CEFR C2)**, IELTS).",
      );
    case "links":
      return t(
        "Tampil di baris kontak header dipisah garis |. Bisa berupa URL (LinkedIn, GitHub, Portofolio) atau badge teks (mis. SIM B1 Aktif).",
        "Shown in the header contact row separated by |. Supports URLs (LinkedIn, GitHub, Portfolio) or text badges.",
      );
    default:
      return "";
  }
}

function buildStarterProfile(lang: Locale): Profile {
  const isEn = lang === "en";
  return {
    name: isEn ? "Nadia Pratama" : "Nadia Pratama, S.E.",
    headline: isEn
      ? "OPERATIONS ADMINISTRATION & FINANCIAL REPORTING"
      : "ADMINISTRASI OPERASIONAL & PELAPORAN KEUANGAN",
    email: "nadia.pratama@email.com",
    phone: "081234567890",
    location: isEn ? "Surabaya, Indonesia" : "Surabaya, Jawa Timur",
    photo: "",
    showPhoto: false,
    order: [...entries],
    items: {
      summary: [
        {
          ...emptyItem,
          body: isEn
            ? "Detail-oriented Management graduate with hands-on internship experience in **operations administration** and **financial reporting**. Skilled in **Microsoft Excel**, cross-team document coordination, and meeting weekly reporting deadlines accurately."
            : "Lulusan S1 Manajemen yang teliti dengan pengalaman magang di bidang **administrasi operasional** dan **rekap laporan keuangan**. Terbiasa menggunakan **Microsoft Excel**, koordinasi lintas divisi, dan menjaga ketepatan tenggat laporan mingguan.",
          visible: true,
        },
      ],
      experience: [
        {
          ...emptyItem,
          title: isEn ? "Operations Admin Intern" : "Staff Administrasi Magang",
          organization: "PT Karya Mandiri",
          detail: isEn ? "Surabaya · Jan 2025 - Jun 2025" : "Surabaya · Jan 2025 - Jun 2025",
          body: isEn
            ? "Managed **40+ monthly client invoices**, purchase records, and daily cash recaps in **Microsoft Excel**.\nReduced monthly reconciliation turnaround by **30%** using automated pivot table templates."
            : "Mengelola **40+ invoice bulanan**, arsip dokumen klien, dan rekap kas harian memakai **Microsoft Excel**.\nMempercepat proses rekonsiliasi laporan bulanan **30%** dengan template pivot otomatis.",
          visible: true,
        },
      ],
      education: [
        {
          ...emptyItem,
          title: "Universitas Airlangga",
          organization: isEn
            ? "B.A. in Management | **GPA 3.74/4.00**"
            : "S1 Manajemen | **IPK 3.74/4.00**",
          detail: "2021 - 2025",
          body: isEn
            ? "Focused on Corporate Finance & Operations; Merit Scholarship Recipient 2024."
            : "Fokus Manajemen Keuangan & Operasional; Penerima Beasiswa Unggulan 2024.",
          visible: true,
        },
      ],
      projects: [],
      skills: [
        {
          ...emptyItem,
          title: isEn ? "Core Skills" : "Keahlian Inti",
          body: isEn
            ? "Administrative Reporting, Invoice Reconciliation, Data Entry, SOP Documentation"
            : "Administrasi Perkantoran, Rekap Laporan Keuangan, Rekonsiliasi Invoice, Pengarsipan Digital",
          visible: true,
        },
        {
          ...emptyItem,
          title: isEn ? "Software & Tools" : "Software & Tools",
          body: "Microsoft Excel (Pivot, VLOOKUP, XLOOKUP), Google Workspace, Accurate, Notion",
          visible: true,
        },
        {
          ...emptyItem,
          title: isEn ? "Soft Skills & Languages" : "Sikap Kerja & Bahasa",
          body: isEn
            ? "Attention to Detail, Time Management, Team Coordination | Indonesian (Native), English (Intermediate)"
            : "Teliti, Disiplin Tenggat, Koordinasi Tim | Bahasa Indonesia (Aktif), Bahasa Inggris (Menengah)",
          visible: true,
        },
      ],
      certificates: [],
      links: [
        {
          ...emptyItem,
          title: "LinkedIn",
          body: "https://linkedin.com/in/nadiapratama",
          visible: true,
        },
      ],
    },
  };
}

function buildStarterLetter(lang: Locale): DocumentData["letter"] {
  const isEn = lang === "en";
  return {
    subject: isEn
      ? "Application for Operations Admin Position"
      : "Lamaran Pekerjaan Posisi Staff Administrasi Operasional",
    attachmentCount: isEn ? "1 (one) set" : "1 (satu) berkas",
    cityDate: isEn ? "Surabaya, December 19, 2026" : "Surabaya, 19 Desember 2026",
    recipient: isEn ? "Dear Hiring Manager / HRD" : "Yth. Bapak/Ibu HRD / Tim Rekrutmen",
    company: isEn
      ? "PT Karya Nusantara\nJl. Raya Darmo No. 12, Surabaya"
      : "PT Karya Nusantara\nJl. Raya Darmo No. 12, Surabaya, Jawa Timur",
    opening: isEn
      ? "Based on the job opening announced by **PT Karya Nusantara**, I am writing to apply for the **Operations Admin** position. Below is a brief overview of my profile for your consideration:"
      : "Berdasarkan informasi lowongan kerja yang tersedia, saya bermaksud mengajukan lamaran pekerjaan untuk posisi **Staff Administrasi Operasional** di **PT Karya Nusantara**. Berikut data diri singkat saya sebagai bahan pertimbangan:",
    biodata: isEn
      ? "Full Name: Nadia Pratama\nEducation: B.A. Management, Universitas Airlangga (GPA 3.74/4.00)\nLocation: Surabaya, Indonesia\nPhone / WA: 081234567890\nEmail: nadia.pratama@email.com"
      : "Nama Lengkap: Nadia Pratama, S.E.\nPendidikan Terakhir: S1 Manajemen, Universitas Airlangga (IPK 3.74/4.00)\nDomisili: Surabaya, Jawa Timur\nNomor HP / WA: 081234567890\nEmail: nadia.pratama@email.com",
    body: isEn
      ? "During my internship at PT Karya Mandiri, I handled monthly financial administration and document workflows across divisions. Key readiness I can contribute to PT Karya Nusantara includes:"
      : "Selama pengalaman magang dan perkuliahan, saya terbiasa menangani administrasi operasional, pengolahan data Excel, serta koordinasi dokumen lintas divisi. Kesiapan utama yang dapat saya kontribusikan meliputi:",
    highlights: isEn
      ? "**Financial & Invoice Administration:** Managed **40+ monthly invoices** and daily cash recaps accurately in Microsoft Excel.\n**Reporting Efficiency:** Cut monthly reconciliation turnaround by **30%** through reusable pivot templates.\n**Discipline & Collaboration:** Detail-oriented, punctual on weekly deadlines, and ready to adapt quickly."
      : "**Administrasi & Rekap Keuangan:** Berpengalaman mengelola **40+ invoice bulanan** serta laporan kas harian secara rapi di Microsoft Excel.\n**Efisiensi Pelaporan:** Berhasil mempercepat proses rekonsiliasi laporan sebesar **30%** menggunakan template pivot otomatis.\n**Ketelitian & Kerja Tim:** Disiplin terhadap tenggat mingguan, teliti memeriksa kelengkapan berkas, dan siap berkontribusi cepat.",
    attachments: isEn
      ? "Latest ATS Curriculum Vitae (CV)\nCopy of Diploma & Academic Transcript\nCopy of National ID (KTP)\nRecent Formal Photograph"
      : "Curriculum Vitae (CV) terbaru\nFotokopi Ijazah terakhir dan Transkrip Nilai\nFotokopi KTP\nPas foto terbaru",
    closing: isEn
      ? "I would welcome the opportunity to discuss how my background aligns with your team's needs in an interview. Thank you for your time and consideration."
      : "Besar harapan saya untuk dapat mengikuti tahap seleksi maupun wawancara serta diberikan kesempatan bergabung di PT Karya Nusantara. Atas perhatian dan kesempatan Bapak/Ibu, saya ucapkan terima kasih.",
    signature: isEn ? "Nadia Pratama" : "Nadia Pratama, S.E.",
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
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoError, setPhotoError] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(Boolean(value.photo));
  const [enabledOptional, setEnabledOptional] = useState<string[]>([]);

  const hasBiodata = Boolean(value.name.trim() && (value.email.trim() || value.phone.trim()));
  const hasSummary = (value.items.summary ?? []).some((i) => i.body.trim().length > 10);
  const hasExp = (value.items.experience ?? []).some(
    (i) => i.title.trim() || (i.organization ?? "").trim() || i.body.trim(),
  );
  const hasEdu = (value.items.education ?? []).some(
    (i) => i.title.trim() || (i.organization ?? "").trim() || i.body.trim(),
  );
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
    phone: "081234567890",
    location: t("Contoh: Surabaya, Jawa Timur", "e.g. Jakarta, Indonesia"),
  };

  const jumpToSection = (sectionKey: string) => {
    const el = sectionRefs.current[sectionKey];
    if (el) {
      el.open = true;
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const handlePhotoSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      setPhotoError(
        t("Pilih file gambar JPG, PNG, atau WebP.", "Choose a JPG, PNG, or WebP image."),
      );
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setPhotoError(t("Ukuran file foto maksimal 6 MB.", "Maximum photo size is 6 MB."));
      return;
    }
    setPhotoError("");
    setPhotoBusy(true);
    try {
      const dataUrl = await compressPortraitPhoto(file);
      onChange({ ...value, photo: dataUrl, showPhoto: true });
    } catch {
      setPhotoError(
        t("Gagal memproses foto. Coba gambar lain.", "Could not process photo. Try another image."),
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  const isSectionVisible = (key: (typeof entries)[number]) => {
    if (bank || CORE_CV_SECTIONS.has(key)) return true;
    const count = (value.items[key] ?? []).length;
    return count > 0 || enabledOptional.includes(key);
  };

  const visibleSections = order.filter(isSectionVisible);
  const hiddenOptionalSections = order.filter((k) => !isSectionVisible(k));

  const activateOptionalSection = (key: (typeof entries)[number]) => {
    setEnabledOptional((prev) => (prev.includes(key) ? prev : [...prev, key]));
    const current = value.items[key] ?? [];
    if (current.length === 0) {
      setItems(key, [{ ...emptyItem }]);
    }
    requestAnimationFrame(() => jumpToSection(key));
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

      {photoOpen || value.photo ? (
        <div className="ed-photo-card">
          <div className="ed-photo-thumb">
            {value.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={value.photo} alt={value.name || "Foto CV"} />
            ) : (
              <span>3:4</span>
            )}
          </div>
          <div className="ed-photo-meta">
            <span className="ed-photo-title">
              {t("Foto formal (opsional, rasio 3:4)", "Formal photo (optional, 3:4 portrait)")}
            </span>
            <p className="ed-photo-hint">
              {t(
                "Otomatis dikompres rapi agar cepat diekspor. Matikan centang jika ingin CV ATS murni tanpa foto.",
                "Auto-cropped and compressed for crisp A4 export. Uncheck for a pure text-only ATS resume.",
              )}
            </p>
            <div className="ed-photo-actions">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                style={{ display: "none" }}
                onChange={(e) => void handlePhotoSelect(e)}
              />
              <button
                type="button"
                className="ed-photo-btn"
                disabled={photoBusy}
                onClick={() => photoInputRef.current?.click()}
              >
                <Camera size={13} strokeWidth={2.1} aria-hidden="true" />
                <span>
                  {photoBusy
                    ? t("Memproses…", "Processing…")
                    : value.photo
                      ? t("Ganti foto", "Change photo")
                      : t("Upload foto", "Upload photo")}
                </span>
              </button>
              {value.photo ? (
                <>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={Boolean(value.showPhoto)}
                      onChange={(e) =>
                        onChange({ ...value, showPhoto: e.target.checked })
                      }
                    />
                    {t("Tampilkan foto di CV", "Show photo on CV")}
                  </label>
                  <button
                    type="button"
                    className="ed-photo-btn is-danger"
                    onClick={() => {
                      onChange({ ...value, photo: "", showPhoto: false });
                      setPhotoOpen(false);
                    }}
                  >
                    <Trash2 size={12} strokeWidth={2.1} aria-hidden="true" />
                    <span>{t("Hapus", "Remove")}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="quiet ed-mini-link"
                  onClick={() => setPhotoOpen(false)}
                >
                  {t("Tutup", "Close")}
                </button>
              )}
            </div>
            {photoError && (
              <p className="field-error" role="alert" style={{ margin: 0 }}>
                {photoError}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="action-row" style={{ marginBottom: "0.35rem" }}>
          <button
            type="button"
            className="ed-photo-btn"
            onClick={() => setPhotoOpen(true)}
          >
            <Camera size={13} strokeWidth={2.1} aria-hidden="true" />
            <span>{t("Tambah foto formal (opsional)", "Add formal photo (optional)")}</span>
          </button>
        </div>
      )}

      <div className="fields-grid">
        <Field label={localized("name")}>
          <input
            value={value.name}
            maxLength={250}
            placeholder={biodataPlaceholders.name}
            onChange={(event) =>
              onChange({ ...value, name: event.target.value })
            }
          />
        </Field>
        <Field
          label={t("Headline / posisi di bawah nama", "Headline under name")}
        >
          <input
            value={value.headline ?? ""}
            maxLength={250}
            placeholder={t(
              "Contoh: DRIVER OPERASIONAL (SIM B1) atau FRONTEND DEVELOPER",
              "e.g. SOFTWARE DEVELOPMENT & DATA ANALYTICS",
            )}
            onChange={(event) =>
              onChange({ ...value, headline: event.target.value })
            }
          />
        </Field>
        {(["phone", "email", "location"] as const).map((key) => (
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

      {visibleSections.map((key) => {
        const sectionIndex = order.indexOf(key);
        const items = value.items[key] ?? [];
        const defaultOpen =
          !bank &&
          (key === "summary" ||
            key === "experience" ||
            enabledOptional.includes(key)) &&
          (doneCount < 4 || enabledOptional.includes(key));
        const hint = sectionHint(key, lang);
        const meta = getSectionFieldMeta(key, lang);
        const isBulletSection = BULLET_SECTIONS.has(key);
        const isCompactSection = COMPACT_EDIT_SECTIONS.has(key);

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

                return (
                  <div className="entry-edit" key={index}>
                    {key === "summary" ? (
                      <div>
                        <div className="ed-field-subrow">
                          <span className="ed-points-title">
                            {meta.bodyLabel}
                          </span>
                          <button
                            type="button"
                            className="ed-bold-btn"
                            onClick={() =>
                              update({ body: autoBoldMetrics(item.body) })
                            }
                          >
                            <Bold size={11} strokeWidth={2.5} aria-hidden="true" />
                            <span>{t("Tebalkan angka", "Bold metrics")}</span>
                          </button>
                        </div>
                        <textarea
                          rows={4}
                          value={item.body}
                          maxLength={5000}
                          placeholder={meta.bodyPlaceholder}
                          onChange={(e) => update({ body: e.target.value })}
                        />
                        <p className="ed-inline-tip">
                          {t(
                            "Tips: bungkus kata kunci penting dengan **teks** agar tampil tebal (mis. **SIM B1**, **3 tahun**).",
                            "Tip: wrap key phrases in **text** to highlight them in bold.",
                          )}
                        </p>
                      </div>
                    ) : key === "links" ? (
                      <div className="fields-grid">
                        <Field label={meta.titleLabel}>
                          <input
                            value={item.title}
                            maxLength={250}
                            placeholder={meta.titlePlaceholder}
                            onChange={(e) => update({ title: e.target.value })}
                          />
                        </Field>
                        <Field label={meta.bodyLabel || "URL"}>
                          <input
                            value={item.body}
                            maxLength={400}
                            placeholder={meta.bodyPlaceholder}
                            onChange={(e) => update({ body: e.target.value })}
                          />
                        </Field>
                      </div>
                    ) : key === "skills" || key === "languages" ? (
                      <div className="fields-grid">
                        <Field label={meta.titleLabel}>
                          <input
                            value={item.title}
                            maxLength={250}
                            placeholder={meta.titlePlaceholder}
                            onChange={(e) => update({ title: e.target.value })}
                          />
                        </Field>
                        <Field label={meta.bodyLabel || t("Daftar", "List")}>
                          <textarea
                            rows={2}
                            value={item.body}
                            maxLength={5000}
                            placeholder={meta.bodyPlaceholder}
                            onChange={(e) => update({ body: e.target.value })}
                          />
                        </Field>
                      </div>
                    ) : (
                      <>
                        <div className="fields-grid">
                          <Field label={meta.titleLabel}>
                            <input
                              value={item.title}
                              maxLength={250}
                              placeholder={meta.titlePlaceholder}
                              onChange={(e) =>
                                update({ title: e.target.value })
                              }
                            />
                          </Field>
                          {meta.orgLabel && (
                            <Field label={meta.orgLabel}>
                              <input
                                value={item.organization ?? ""}
                                maxLength={250}
                                placeholder={meta.orgPlaceholder}
                                onChange={(e) =>
                                  update({ organization: e.target.value })
                                }
                              />
                            </Field>
                          )}
                          {meta.detailLabel && (
                            <Field label={meta.detailLabel}>
                              <input
                                value={item.detail}
                                maxLength={250}
                                placeholder={meta.detailPlaceholder}
                                onChange={(e) =>
                                  update({ detail: e.target.value })
                                }
                              />
                            </Field>
                          )}
                          {meta.showLinkFields && (
                            <>
                              <Field
                                label={t("Label link (opsional)", "Link label (optional)")}
                              >
                                <input
                                  value={item.linkLabel ?? ""}
                                  maxLength={120}
                                  placeholder={meta.linkLabelPlaceholder}
                                  onChange={(e) =>
                                    update({ linkLabel: e.target.value })
                                  }
                                />
                              </Field>
                              <Field
                                label={t("URL link (opsional)", "Link URL (optional)")}
                              >
                                <input
                                  value={item.linkUrl ?? ""}
                                  maxLength={400}
                                  placeholder={meta.linkUrlPlaceholder}
                                  onChange={(e) =>
                                    update({ linkUrl: e.target.value })
                                  }
                                />
                              </Field>
                            </>
                          )}
                        </div>
                        {isBulletSection ? (
                          <ExperienceBulletEditor
                            body={item.body}
                            onChange={(nextBody) => update({ body: nextBody })}
                            lang={lang}
                          />
                        ) : !isCompactSection && meta.bodyLabel ? (
                          <Field label={meta.bodyLabel}>
                            <textarea
                              rows={2}
                              value={item.body}
                              maxLength={5000}
                              placeholder={meta.bodyPlaceholder}
                              onChange={(e) => update({ body: e.target.value })}
                            />
                          </Field>
                        ) : null}
                      </>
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

      {!bank && hiddenOptionalSections.length > 0 && (
        <div className="ed-opt-sections">
          <span className="ed-opt-sections-title">
            {t(
              "Tambah seksi opsional sesuai profilmu (Proyek, Organisasi, Duta, Prestasi, Publikasi, Sertifikasi):",
              "Add optional sections to fit your profile (Projects, Orgs, Ambassador, Awards, Publications, Certifications):",
            )}
          </span>
          <div className="ed-opt-sections-row">
            {hiddenOptionalSections.map((key) => (
              <button
                key={key}
                type="button"
                className="ed-opt-sec-chip"
                onClick={() => activateOptionalSection(key)}
              >
                <Plus size={12} strokeWidth={2.3} aria-hidden="true" />
                <span>{localized(key)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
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
  const [leftTab, setLeftTab] = useState<"content" | "design" | "tools">("content");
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
          <FileEdit size={19} strokeWidth={2} aria-hidden="true" />
          <span>{data.kind === "cv" ? t("Edit CV", "Edit CV") : t("Edit surat", "Edit letter")}</span>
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
            <Sparkles size={19} strokeWidth={2} aria-hidden="true" />
            <span>
              {atsQuick
                ? t(`Skor ${atsQuick.score}`, `Score ${atsQuick.score}`)
                : t("Skor ATS", "ATS score")}
            </span>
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
          <Eye size={19} strokeWidth={2} aria-hidden="true" />
          <span>{t("Lihat hasil", "See result")}</span>
        </button>
      </div>
      <div className="editor-grid" data-screen={screen}>
        <div
          className="editor-form"
          data-tour="editor-form"
          ref={formRef}
          tabIndex={-1}
        >
          <div
            className="ed-left-tabs"
            role="tablist"
            aria-label={t("Panel pengaturan editor", "Editor panel tabs")}
          >
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === "content"}
              className={`ed-left-tab${leftTab === "content" ? " is-active" : ""}`}
              onClick={() => setLeftTab("content")}
            >
              <FileEdit size={14} strokeWidth={2.1} aria-hidden="true" />
              <span>
                {data.kind === "cv"
                  ? t("1. Isi CV", "1. Content")
                  : t("1. Isi Surat", "1. Content")}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === "design"}
              className={`ed-left-tab${leftTab === "design" ? " is-active" : ""}`}
              onClick={() => setLeftTab("design")}
            >
              <Palette size={14} strokeWidth={2.1} aria-hidden="true" />
              <span>{t("2. Desain & Gaya", "2. Design")}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === "tools"}
              className={`ed-left-tab${leftTab === "tools" ? " is-active" : ""}`}
              onClick={() => setLeftTab("tools")}
            >
              <Wand2 size={14} strokeWidth={2.1} aria-hidden="true" />
              <span>{t("3. Aksi & AI", "3. Tools & AI")}</span>
            </button>
          </div>

          {leftTab === "design" && (
            <div className="ed-design-stack">
              {data.kind === "cv" && (
                <div className="ed-design-group">
                  <span className="ed-design-label">
                    {t("Pilih Layout Template", "Choose Layout Template")}
                  </span>
                  <div className="ed-tpl-grid">
                    {catalog.map((item) => {
                      const active = `${item.slug}:${item.version}` === choice;
                      const desc =
                        item.slug === "classic"
                          ? t(
                              "Standar Arahin Signature: tegas, rapi, cocok semua posisi.",
                              "Arahin Signature standard: crisp, balanced for any role.",
                            )
                          : item.slug === "starter"
                            ? t(
                                "Pendidikan & proyek di atas, pas untuk mahasiswa/fresh grad.",
                                "Education & projects first, ideal for interns & graduates.",
                              )
                            : t(
                                "Aksen garis halus di kiri header & judul seksi.",
                                "Subtle accent line on header and section headings.",
                              );
                      return (
                        <button
                          key={item.slug}
                          type="button"
                          className={`ed-tpl-card${active ? " is-active" : ""}`}
                          aria-pressed={active}
                          onClick={() => edit({ ...data, template: item })}
                        >
                          <strong>
                            {item.name}
                            {item.premium ? " · Pro" : ""}
                          </strong>
                          <span>{desc}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="ed-design-group">
                <Field label={t("Font dokumen", "Document font")}>
                  <select
                    value={fontInfo.id}
                    onChange={(e) =>
                      edit({ ...data, font: e.target.value as CvFontId })
                    }
                  >
                    <optgroup label="Sans serif (Rekomendasi ATS)">
                      {cvFonts
                        .filter((item) => item.group === "sans")
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.id === "inter"
                              ? `${item.label} (Bawaan Arahin)`
                              : item.label}
                          </option>
                        ))}
                    </optgroup>
                    <optgroup label="Serif (Klasik / Formal)">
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
                {!fontInfo.available && (
                  <p className="muted font-hint" style={{ margin: 0 }}>
                    {t(
                      `Font ${fontInfo.entry.label} belum tersedia di mesin render; pratinjau dan PDF memakai fallback ${fontInfo.activeFontName}.`,
                      `${fontInfo.entry.label} is unavailable on the render host; preview and PDF use ${fontInfo.activeFontName} as fallback.`,
                    )}
                  </p>
                )}
              </div>

              {data.kind === "cv" && (
                <div className="ed-design-group">
                  <span className="ed-design-label">
                    {t("Kerapatan Halaman A4", "A4 Page Density")}
                  </span>
                  <p className="ed-design-sub">
                    {t(
                      "Atur jarak antar baris agar CV pas 1 halaman atau lebih lega.",
                      "Adjust vertical rhythm so your CV fits 1 page cleanly.",
                    )}
                  </p>
                  <div className="ed-seg-group" role="group" aria-label={t("Kerapatan halaman", "Page density")}>
                    {(
                      [
                        ["airy", t("Renggang", "Airy")],
                        ["normal", t("Normal", "Normal")],
                        ["tight", t("Padat", "Tight")],
                      ] as const
                    ).map(([val, lbl]) => {
                      const active = (data.density ?? "normal") === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          className={`ed-seg-btn${active ? " is-active" : ""}`}
                          aria-pressed={active}
                          onClick={() => edit({ ...data, density: val as CvDensity })}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="ed-design-group">
                <span className="ed-design-label">
                  {t("Ukuran Teks Isi", "Body Text Size")}
                </span>
                <div className="ed-seg-group" role="group" aria-label={t("Ukuran teks isi", "Body text size")}>
                  {(
                    [
                      [undefined, t("Otomatis", "Auto")],
                      [9, "9 pt"],
                      [10, "10 pt"],
                      [11, "11 pt"],
                      [12, "12 pt"],
                    ] as const
                  ).map(([val, lbl]) => {
                    const active = activeSize === val;
                    return (
                      <button
                        key={String(val ?? "auto")}
                        type="button"
                        className={`ed-seg-btn${active ? " is-active" : ""}`}
                        aria-pressed={active}
                        onClick={() => edit({ ...data, fontSize: val })}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="ed-design-group">
                <span className="ed-design-label">
                  {t("Bahasa Judul Seksi Dokumen", "Document Section Language")}
                </span>
                <div className="ed-seg-group" role="group" aria-label={t("Bahasa dokumen", "Document language")}>
                  {(
                    [
                      ["id", "Indonesia"],
                      ["en", "English"],
                    ] as const
                  ).map(([val, lbl]) => {
                    const active = data.language === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        className={`ed-seg-btn${active ? " is-active" : ""}`}
                        aria-pressed={active}
                        onClick={() =>
                          edit({
                            ...data,
                            language: val,
                            needsTranslation: true,
                          })
                        }
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
                {data.needsTranslation && (
                  <label className="check" style={{ marginTop: "0.25rem" }}>
                    <input
                      type="checkbox"
                      checked={false}
                      onChange={() => edit({ ...data, needsTranslation: false })}
                    />
                    {t("Tandai terjemahan selesai", "Mark translation complete")}
                  </label>
                )}
              </div>
            </div>
          )}

          {leftTab === "tools" && (
            <div className="ed-design-stack">
              <div className="ed-design-group">
                <span className="ed-design-label">
                  {t("Aksi Cepat Draf", "Quick Draft Actions")}
                </span>
                <div className="ed-action-grid">
                  <button
                    type="button"
                    className="ed-action-tile"
                    onClick={() => void duplicate(data.language, true)}
                  >
                    <strong>{t("Duplikat draf ini", "Duplicate draft")}</strong>
                    <span>
                      {t("Buat salinan cadangan sebelum ubah besar.", "Make a backup copy before major edits.")}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="ed-action-tile"
                    onClick={() =>
                      void duplicate(data.language === "id" ? "en" : "id")
                    }
                  >
                    <strong>
                      {t("Buat versi", "Duplicate to")}{" "}
                      {data.language === "id" ? "English (EN)" : "Indonesia (ID)"}
                    </strong>
                    <span>
                      {t("Salin draf untuk diterjemahkan ke bahasa lain.", "Copy draft to translate into the other language.")}
                    </span>
                  </button>
                  {data.kind === "cv" && (
                    <>
                      <button
                        type="button"
                        className="ed-action-tile"
                        onClick={() => {
                          setJobRole(data.target || "");
                          setJobDupError("");
                          setJobDupOpen((prev) => !prev);
                        }}
                      >
                        <strong>
                          {t("Salin untuk lowongan lain", "Copy for another job")}
                        </strong>
                        <span>
                          {t("Buat versi CV khusus untuk 1 perusahaan tujuan.", "Create a dedicated CV tailored to 1 company.")}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="ed-action-tile"
                        onClick={() => setTailorTrigger((n) => n + 1)}
                      >
                        <strong>
                          {t("Sesuaikan dengan lowongan (AI)", "Tailor to vacancy (AI)")}
                        </strong>
                        <span>
                          {t("Tempel teks loker agar kalimat CV makin cocok ATS.", "Paste a job description to sharpen ATS alignment.")}
                        </span>
                      </button>
                    </>
                  )}
                </div>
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
          )}

          {leftTab === "content" && (
            <>
              <div className="fields-grid">
                <Field label={t("Nama draf", "Draft name")}>
                  <input
                    value={data.title}
                    maxLength={250}
                    placeholder={t("Contoh: CV Admin 2026", "e.g. Product Designer CV")}
                    onChange={(e) => edit({ ...data, title: e.target.value })}
                  />
                </Field>
                <Field label={t("Target posisi", "Target role")}>
                  <input
                    value={data.target}
                    maxLength={250}
                    placeholder={t("Contoh: Staff Administrasi / Frontend", "e.g. Product Designer")}
                    onChange={(e) => edit({ ...data, target: e.target.value })}
                  />
                </Field>
              </div>
              {data.kind === "cv" ? (
                <ProfileFields
                  value={data.profile}
                  onChange={(profile) => edit({ ...data, profile })}
                  lang={lang}
                />
              ) : (
            <>
              <div className="action-row" style={{ marginBottom: "0.55rem" }}>
                <button
                  type="button"
                  className="quiet"
                  onClick={() =>
                    edit({ ...data, profile: structuredClone(bank) })
                  }
                >
                  {t("Ambil kop dari bank profil", "Use profile bank header")}
                </button>
                <button
                  type="button"
                  className="outline ed-starter-btn"
                  onClick={() =>
                    edit({
                      ...data,
                      profile: data.profile.name.trim()
                        ? data.profile
                        : buildStarterProfile(lang),
                      letter: buildStarterLetter(lang),
                    })
                  }
                >
                  <Lightbulb size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span>{t("Isi contoh surat lamaran", "Load sample letter")}</span>
                </button>
              </div>
              <div className="fields-grid">
                <Field label={t("Nama pengirim (Kop Surat)", "Sender name (Header)")}>
                  <input
                    value={data.profile.name}
                    maxLength={250}
                    placeholder={t("Contoh: Nadia Pratama, S.E.", "e.g. Nadia Pratama")}
                    onChange={(e) =>
                      edit({
                        ...data,
                        profile: { ...data.profile, name: e.target.value },
                      })
                    }
                  />
                </Field>
                <Field label={t("Headline / posisi di kop", "Header subtitle / role")}>
                  <input
                    value={data.profile.headline ?? ""}
                    maxLength={250}
                    placeholder={t("Contoh: Driver Operasional & Logistik (SIM B1)", "e.g. Operations Admin")}
                    onChange={(e) =>
                      edit({
                        ...data,
                        profile: { ...data.profile, headline: e.target.value },
                      })
                    }
                  />
                </Field>
                <Field label={t("Nomor HP / WA", "Phone / WhatsApp")}>
                  <input
                    value={data.profile.phone}
                    maxLength={250}
                    placeholder="081234567890"
                    onChange={(e) =>
                      edit({
                        ...data,
                        profile: { ...data.profile, phone: e.target.value },
                      })
                    }
                  />
                </Field>
                <Field label="Email">
                  <input
                    value={data.profile.email}
                    maxLength={250}
                    placeholder="nama@email.com"
                    onChange={(e) =>
                      edit({
                        ...data,
                        profile: { ...data.profile, email: e.target.value },
                      })
                    }
                  />
                </Field>
                <Field label={t("Domisili", "Location")}>
                  <input
                    value={data.profile.location}
                    maxLength={250}
                    placeholder={t("Contoh: Surabaya, Jawa Timur", "e.g. Surabaya, Indonesia")}
                    onChange={(e) =>
                      edit({
                        ...data,
                        profile: { ...data.profile, location: e.target.value },
                      })
                    }
                  />
                </Field>
              </div>
              {letterFields.map((key) => {
                const isMultiline = (
                  [
                    "company",
                    "opening",
                    "biodata",
                    "body",
                    "highlights",
                    "attachments",
                    "closing",
                  ] as string[]
                ).includes(key);
                const letterPlaceholders: Record<(typeof letterFields)[number], string> = {
                  subject: t("Contoh: Lamaran Pekerjaan Posisi Staff Administrasi", "e.g. Application for Operations Admin"),
                  attachmentCount: t("Contoh: 1 (satu) berkas", "e.g. 1 (one) set"),
                  cityDate: t("Contoh: Surabaya, 19 Desember 2026", "e.g. Surabaya, December 19, 2026"),
                  recipient: t("Contoh: Yth. Bapak/Ibu HRD / Tim Rekrutmen", "e.g. Dear Hiring Manager"),
                  company: t("Contoh: PT Karya Nusantara\nJl. Raya Darmo No. 12, Surabaya", "e.g. Acme Corp\nJakarta"),
                  opening: t("Berdasarkan informasi lowongan kerja..., saya bermaksud melamar posisi **...**.", "Based on the job opening..., I am applying for **...**."),
                  biodata: t("Nama Lengkap: ...\nPendidikan Terakhir: ...\nDomisili: ...\nNomor HP / WA: ...", "Full Name: ...\nEducation: ...\nLocation: ..."),
                  body: t("Ceritakan pengalaman dan kesiapan utama kamu untuk perusahaan tujuan.", "Explain your relevant experience and readiness."),
                  highlights: t("**Administrasi & Keuangan:** Mengelola **40+ invoice** bulanan.\n**Efisiensi Kerja:** Mempercepat rekap **30%**.", "**Core Strength:** Delivered **30%** faster monthly reporting."),
                  attachments: t("Curriculum Vitae (CV) terbaru\nFotokopi KTP\nFotokopi Ijazah terakhir\nPas foto terbaru", "Latest CV\nCopy of Diploma & Transcript\nPortfolio"),
                  closing: t("Besar harapan saya dapat mengikuti tahap wawancara. Atas perhatian Bapak/Ibu, saya ucapkan terima kasih.", "I look forward to discussing my application in an interview. Thank you for your time."),
                  signature: t("Contoh: Nadia Pratama, S.E.", "e.g. Nadia Pratama"),
                };
                return (
                  <Field key={key} label={word(lang, letterLabels[key])}>
                    {isMultiline ? (
                      <textarea
                        rows={key === "company" ? 2 : 3}
                        value={data.letter[key] ?? ""}
                        maxLength={5000}
                        placeholder={letterPlaceholders[key]}
                        onChange={(e) =>
                          edit({
                            ...data,
                            letter: { ...data.letter, [key]: e.target.value },
                          })
                        }
                      />
                    ) : (
                      <input
                        value={data.letter[key] ?? ""}
                        maxLength={250}
                        placeholder={letterPlaceholders[key]}
                        onChange={(e) =>
                          edit({
                            ...data,
                            letter: { ...data.letter, [key]: e.target.value },
                          })
                        }
                      />
                    )}
                  </Field>
                );
              })}
            </>
              )}
            </>
          )}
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
                className={rightTab === "preview" ? "preview-tab is-active" : "preview-tab"}
                aria-pressed={rightTab === "preview"}
                onClick={() => setRightTab("preview")}
              >
                {t("Pratinjau A4", "A4 Preview")}
              </button>
              <button
                type="button"
                data-tour="editor-ats"
                className={rightTab === "ats" ? "preview-tab is-active" : "preview-tab"}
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
