"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ClipboardCheck,
  Copy,
  Lightbulb,
  Link2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import {
  ATTACHMENT_OPTIONS,
  DEFAULT_CV_INTAKE,
  EMPTY_EDUCATION,
  EMPTY_EXPERIENCE,
  EMPTY_ORGANIZATION,
  EMPTY_PROJECT,
  EXPERIENCE_POINT_EXAMPLES,
  getServiceFieldIssues,
  includesCoverLetter,
  isSinglePageService,
  isValidGpaOrScore,
  isValidOptionalUrl,
  isValidPersonName,
  isValidWhatsAppPhone,
  looksLikeGibberish,
  SERVICE_PRODUCT_LABELS,
  type CvIntakeData,
} from "@/lib/cv-intake";
import {
  clearLocalIntakeDraft,
  loadLocalIntakeDraft,
  loadLocalSession,
  loadLocalTrackingOrders,
  saveLocalIntakeDraft,
  saveLocalIntakeSubmission,
  saveLocalTrackingOrders,
} from "@/lib/local-demo-store";
import { tr, type Locale } from "@/lib/model";
import {
  formatRupiahCompact,
  type CareerServiceId,
} from "@/lib/service-config";
import type { PublicOrderTracking, VoucherEvaluation } from "@/lib/vouchers";
import { WhatsAppIcon } from "./common";
import {
  CoverLetterFields,
  LinkedInOrderFields,
  ReviewOrderFields,
} from "./order-form-service-fields";
import { PhoneFold } from "./phone-fold";
import { PublicPageShell } from "./public-page-shell";
import { TurnstileWidget } from "./turnstile-widget";

const FULL_STEPS = [
  { num: 1, id: "Target & Kontak", en: "Target & Contact" },
  { num: 2, id: "Pendidikan", en: "Education" },
  { num: 3, id: "Pengalaman", en: "Experience" },
  { num: 4, id: "Organisasi", en: "Activities" },
  { num: 5, id: "Keahlian", en: "Skills" },
] as const;

const STEP_EXAMPLES: Record<
  number,
  {
    titleId: string;
    titleEn: string;
    rows: readonly { labelId: string; labelEn: string; sample: string }[];
  }
> = {
  1: {
    titleId: "Contoh isian Target & Kontak yang rapi",
    titleEn: "Example of clean Target & Contact details",
    rows: [
      {
        labelId: "Posisi yang dilamar",
        labelEn: "Target role",
        sample: "Staff Administrasi & Operasional",
      },
      {
        labelId: "Titel di bawah nama",
        labelEn: "Headline",
        sample: "Fresh Graduate Manajemen | Administrasi & Excel",
      },
      {
        labelId: "Kota domisili",
        labelEn: "City",
        sample: "Surabaya, Jawa Timur",
      },
    ],
  },
  2: {
    titleId: "Contoh isian Profil & Pendidikan",
    titleEn: "Example of About You & Education",
    rows: [
      {
        labelId: "Status & latar belakang",
        labelEn: "Current status",
        sample:
          "Fresh graduate S1 Manajemen dengan 2 pengalaman magang administrasi dan rekap data keuangan.",
      },
      {
        labelId: "Kampus & jurusan",
        labelEn: "School & major",
        sample: "Universitas Airlangga, Surabaya | S1 Manajemen (2022 - 2026) | IPK 3.74/4.00",
      },
      {
        labelId: "Tugas akhir / beasiswa",
        labelEn: "Thesis / honors",
        sample: "Skripsi: Efisiensi Arus Kas UMKM | Penerima Beasiswa Unggulan 2024",
      },
    ],
  },
  4: {
    titleId: "Contoh isian Organisasi & Prestasi (boleh dilewati jika kosong)",
    titleEn: "Example of Organizations & Awards (skip if none)",
    rows: [
      {
        labelId: "Organisasi",
        labelEn: "Organization",
        sample:
          "Koordinator Acara | BEM Fakultas Ekonomi (2024 - 2025) · Mengelola seminar 350 peserta & 12 sponsor.",
      },
      {
        labelId: "Prestasi",
        labelEn: "Awards",
        sample: "1. Juara 2 | Business Case Competition | Universitas Indonesia | Okt 2025",
      },
    ],
  },
  5: {
    titleId: "Contoh isian Keahlian & Sertifikasi",
    titleEn: "Example of Skills & Certifications",
    rows: [
      {
        labelId: "Hard skills & tools",
        labelEn: "Hard skills & tools",
        sample: "Administrasi perkantoran, rekap laporan · Excel (Pivot, VLOOKUP), Google Workspace, Canva",
      },
      {
        labelId: "Sertifikasi",
        labelEn: "Certifications",
        sample: "1. Microsoft Excel for Business | Coursera | 2025",
      },
    ],
  },
};

const FORM_HEADINGS: Record<
  CvIntakeData["serviceProduct"],
  { titleId: string; titleEn: string; introId: string; introEn: string }
> = {
  cv: {
    titleId: "Pesan Jasa CV",
    titleEn: "Order a CV",
    introId: "Isi yang kamu punya, tim kami yang menulis CV-nya.",
    introEn: "Fill in what you have and our team writes the CV.",
  },
  bundle: {
    titleId: "Pesan CV + Surat Lamaran",
    titleEn: "Order a CV + Cover Letter",
    introId: "Isi yang kamu punya, tim kami yang menulis CV dan surat lamarannya.",
    introEn: "Fill in what you have and our team writes your CV and cover letter.",
  },
  review: {
    titleId: "Pesan Review CV",
    titleEn: "Order a CV Review",
    introId: "Kirim CV kamu dan posisi yang dituju, kami beri catatan perbaikannya.",
    introEn: "Send your CV and target role, and we send back what to improve.",
  },
  linkedin: {
    titleId: "Pesan Rebranding LinkedIn",
    titleEn: "Order a LinkedIn Makeover",
    introId: "Cukup satu halaman. Kami kirim teks profil yang siap kamu tempel.",
    introEn: "Just one page. We send profile text that is ready to paste.",
  },
};

type SubmitResult = {
  trackingCode: string;
  trackingRecord: PublicOrderTracking;
  sheetSynced: boolean;
  sheetQueued?: boolean;
  dbSaved?: boolean;
  voucherCode?: string;
  estimatedTotalIdr?: number;
  waSummary: string;
};

type AppliedVoucher = {
  code: string;
  discountAmount: number;
  finalAmount: number;
  noteId: string;
  noteEn: string;
};

export function OrderFormClient({
  initialLang,
  initialSignedIn,
  setupMode,
  initialProduct,
  productChosen,
  initialMode,
  initialVoucher = "",
  servicePrices,
  serviceEstimate,
  whatsappNumber,
  turnstileSiteKey = "",
}: {
  initialLang: Locale;
  initialSignedIn: boolean;
  setupMode: boolean;
  initialProduct: CvIntakeData["serviceProduct"];
  /** Paket dipilih lewat tombol sebelumnya, jadi mengalahkan paket di draf lama. */
  productChosen: boolean;
  initialMode: "quick" | "full";
  initialVoucher?: string;
  servicePrices: Record<CareerServiceId, number>;
  serviceEstimate: string;
  whatsappNumber: string;
  turnstileSiteKey?: string;
}) {
  const [lang, setLang] = useState<Locale>(initialLang);
  const [signedIn, setSignedIn] = useState(initialSignedIn);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<CvIntakeData>({
    ...DEFAULT_CV_INTAKE,
    mode: initialMode,
    serviceProduct: initialProduct,
    voucherCode: initialVoucher,
  });
  const [hydrated, setHydrated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [hp, setHp] = useState("");
  const [voucherInput, setVoucherInput] = useState(initialVoucher);
  const [voucherBusy, setVoucherBusy] = useState(false);
  const [voucherError, setVoucherError] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<AppliedVoucher | null>(
    null,
  );
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [openExampleStep, setOpenExampleStep] = useState<number | null>(null);
  const [activeExpExample, setActiveExpExample] = useState<string>(
    EXPERIENCE_POINT_EXAMPLES[0].id,
  );
  const [showOptionalPoint, setShowOptionalPoint] = useState<Record<number, boolean>>({});
  const [mobileVoucherOpen, setMobileVoucherOpen] = useState(Boolean(initialVoucher));
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const singlePage = isSinglePageService(form.serviceProduct);
  // Layanan satu halaman tidak punya langkah, apa pun cara isi yang tersimpan di draf.
  const fillMode = singlePage ? "quick" : form.mode;
  const heading = FORM_HEADINGS[form.serviceProduct];
  const idempotencyKeyRef = useRef<string>("");
  const alertRef = useRef<HTMLParagraphElement | null>(null);
  const formTopRef = useRef<HTMLDivElement | null>(null);
  const stepTabRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const showTurnstile =
    Boolean(turnstileSiteKey) &&
    !result &&
    (fillMode === "quick" || step === 5);

  function getOrCreateIdempotencyKey(): string {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? `intake_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`
          : `intake_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    }
    return idempotencyKeyRef.current;
  }

  const t = (id: string, en: string) => tr(lang, id, en);
  const fmtRp = (amount: number) => formatRupiahCompact(amount, lang);
  const basePrice = servicePrices[form.serviceProduct] ?? 15000;
  const effectiveTotal = appliedVoucher
    ? appliedVoucher.finalAmount
    : basePrice;

  const applyVoucherCode = useCallback(
    async (rawCode?: string, productOverride?: CareerServiceId) => {
      const code = (rawCode ?? voucherInput).trim().toUpperCase();
      const targetProduct = productOverride ?? form.serviceProduct;
      const targetAmount = servicePrices[targetProduct] ?? 15000;
      if (!code) {
        setVoucherError(
          tr(lang, "Tulis kode voucher dulu.", "Enter a voucher code first."),
        );
        return;
      }
      setVoucherBusy(true);
      setVoucherError("");
      try {
        const res = await fetch("/api/vouchers/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code,
            amount: targetAmount,
            scope: "services",
          }),
        });
        const payload = (await res.json()) as VoucherEvaluation & {
          error?: string;
        };
        if (!res.ok || !payload.valid) {
          setAppliedVoucher(null);
          setForm((prev) => ({
            ...prev,
            voucherCode: "",
            estimatedTotalIdr: targetAmount,
          }));
          const reason =
            !payload.valid && "reason" in payload ? payload.reason : null;
          const minAmt =
            !payload.valid && "minAmount" in payload
              ? payload.minAmount
              : undefined;
          setVoucherError(
            payload.error === "RATE_LIMITED"
              ? tr(
                  lang,
                  "Terlalu sering mencoba voucher. Tunggu satu menit.",
                  "Too many attempts. Wait a minute.",
                )
              : reason === "MIN_AMOUNT" && typeof minAmt === "number"
                ? tr(
                    lang,
                    `Butuh minimal pesanan ${formatRupiahCompact(minAmt, lang)}.`,
                    `Requires at least ${formatRupiahCompact(minAmt, lang)}.`,
                  )
                : reason === "EXPIRED"
                  ? tr(
                      lang,
                      "Masa berlaku kode ini sudah habis.",
                      "This code has expired.",
                    )
                  : reason === "QUOTA_EXCEEDED"
                    ? tr(
                        lang,
                        "Kuota voucher ini sudah penuh.",
                        "This voucher has reached its limit.",
                      )
                    : reason === "SCOPE_MISMATCH"
                      ? tr(
                          lang,
                          "Kode ini hanya berlaku untuk paket Editor CV.",
                          "This code applies to CV Editor plans only.",
                        )
                      : tr(
                          lang,
                          "Kode tidak ditemukan atau belum aktif.",
                          "Code not found or inactive.",
                        ),
          );
          return;
        }
        const nextFinal = payload.finalAmount;
        setAppliedVoucher({
          code: payload.voucher.code,
          discountAmount: payload.discountAmount,
          finalAmount: nextFinal,
          noteId: payload.voucher.note_id || payload.label_id,
          noteEn: payload.voucher.note_en || payload.label_en,
        });
        setVoucherInput(payload.voucher.code);
        setForm((prev) => ({
          ...prev,
          voucherCode: payload.voucher.code,
          estimatedTotalIdr: nextFinal,
        }));
      } catch {
        setVoucherError(
          tr(
            lang,
            "Koneksi terganggu saat mengecek kode. Coba lagi.",
            "Connection dropped while checking the code. Try again.",
          ),
        );
      } finally {
        setVoucherBusy(false);
      }
    },
    [form.serviceProduct, lang, servicePrices, voucherInput],
  );

  function clearVoucher() {
    setAppliedVoucher(null);
    setVoucherInput("");
    setVoucherError("");
    setForm((prev) => ({
      ...prev,
      voucherCode: "",
      estimatedTotalIdr: servicePrices[prev.serviceProduct] ?? 15000,
    }));
  }

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      const saved = loadLocalIntakeDraft({
        ...DEFAULT_CV_INTAKE,
        mode: initialMode,
        serviceProduct: initialProduct,
        voucherCode: initialVoucher,
      });
      const normalizedExperiences = (saved.experiences?.length
        ? saved.experiences
        : [{ ...EMPTY_EXPERIENCE }]
      ).map((exp) => ({
        ...EMPTY_EXPERIENCE,
        ...exp,
        point1: exp.point1 || exp.duties || "",
        point2: exp.point2 || exp.metrics || "",
        pointOptional: exp.pointOptional || "",
      }));
      const optMap: Record<number, boolean> = {};
      normalizedExperiences.forEach((exp, idx) => {
        if (exp.pointOptional.trim()) optMap[idx] = true;
      });
      setShowOptionalPoint(optMap);
      setForm({
        ...saved,
        serviceProduct: productChosen ? initialProduct : saved.serviceProduct,
        experiences: normalizedExperiences,
      });
      if (initialVoucher) {
        setVoucherInput(initialVoucher);
      } else if (saved.voucherCode) {
        setVoucherInput(saved.voucherCode);
      }
      if (setupMode && loadLocalSession()) setSignedIn(true);
      setHydrated(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [initialMode, initialProduct, initialVoucher, productChosen, setupMode]);

  useEffect(() => {
    if (!hydrated || !initialVoucher) return;
    let cancelled = false;
    const targetAmount = servicePrices[initialProduct] ?? 15000;
    void fetch("/api/vouchers/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: initialVoucher,
        amount: targetAmount,
        scope: "services",
      }),
    })
      .then((res) => res.json().then((payload) => ({ ok: res.ok, payload })))
      .then(({ ok, payload }: { ok: boolean; payload: VoucherEvaluation }) => {
        if (cancelled || !ok || !payload.valid) return;
        setAppliedVoucher({
          code: payload.voucher.code,
          discountAmount: payload.discountAmount,
          finalAmount: payload.finalAmount,
          noteId: payload.voucher.note_id || payload.label_id,
          noteEn: payload.voucher.note_en || payload.label_en,
        });
        setVoucherInput(payload.voucher.code);
        setForm((prev) => ({
          ...prev,
          voucherCode: payload.voucher.code,
          estimatedTotalIdr: payload.finalAmount,
        }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [hydrated, initialProduct, initialVoucher, servicePrices]);

  useEffect(() => {
    if (!hydrated || result) return;
    const timer = window.setTimeout(() => {
      saveLocalIntakeDraft(form);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [form, hydrated, result]);

  useEffect(() => {
    if (fillMode !== "full" || result) return;
    const tabEl = stepTabRefs.current[step];
    if (tabEl && typeof tabEl.scrollIntoView === "function") {
      tabEl.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest",
      });
    }
  }, [fillMode, result, step]);

  const patch = <K extends keyof CvIntakeData>(
    key: K,
    value: CvIntakeData[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrorMsg("");
    setFieldErrors((prev) => {
      if (!prev[String(key)] && key !== "experiences" && key !== "educations" && key !== "projects") {
        return prev;
      }
      const next = { ...prev };
      delete next[String(key)];
      if (key === "experiences" || key === "educations" || key === "projects") {
        for (const errKey of Object.keys(next)) {
          if (
            errKey.startsWith("exp-") ||
            errKey.startsWith("edu-") ||
            errKey.startsWith("proj-")
          ) {
            delete next[errKey];
          }
        }
      }
      return next;
    });
  };

  function changeProduct(nextProduct: CvIntakeData["serviceProduct"]) {
    patch("serviceProduct", nextProduct);
    // Isian wajib tiap layanan berbeda, jadi pesan salah yang lama tidak berlaku.
    setFieldErrors({});
    if (appliedVoucher) {
      void applyVoucherCode(appliedVoucher.code, nextProduct);
    }
  }

  function toggleAttachment(label: string) {
    setForm((prev) => {
      const exists = prev.attachments.includes(label);
      return {
        ...prev,
        attachments: exists
          ? prev.attachments.filter((x) => x !== label)
          : [...prev.attachments, label],
      };
    });
  }

  function collectStep1Errors(): Record<string, string> {
    const errs: Record<string, string> = {};
    const role = form.targetRole.trim();
    if (role.length < 3 || !/[a-zA-Z]/.test(role) || looksLikeGibberish(role)) {
      errs.targetRole = t(
        "Tulis nama posisi kerja yang jelas, bukan ketikan acak (contoh: Staff Administrasi, Frontend Developer).",
        "Enter a real job title (e.g. Admin Staff, Frontend Developer).",
      );
    }
    if (!isValidPersonName(form.fullName)) {
      errs.fullName = t(
        "Isi nama lengkap asli minimal 3 huruf tanpa angka atau ketikan acak (contoh: Nadia Pratama).",
        "Enter your real full name (min. 3 letters, no random digits).",
      );
    }
    if (!isValidWhatsAppPhone(form.phone)) {
      errs.phone = t(
        "Masukkan nomor WhatsApp aktif yang valid (10-15 digit, diawali 08 atau 628).",
        "Enter a valid active WhatsApp number (10-15 digits starting with 08 or 628).",
      );
    }
    const cleanEmail = form.email.trim();
    const emailLocal = cleanEmail.split("@")[0] ?? "";
    if (
      !/^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(cleanEmail) ||
      looksLikeGibberish(emailLocal)
    ) {
      errs.email = t(
        "Gunakan alamat email aktif yang benar agar hasilnya bisa dikirim (contoh: nama@gmail.com).",
        "Use a valid active email address so we can send you the result.",
      );
    }
    const dom = form.domicile.trim();
    if (!singlePage && (dom.length < 3 || !/[a-zA-Z]/.test(dom) || looksLikeGibberish(dom))) {
      errs.domicile = t(
        "Tulis nama kota domisili yang jelas (contoh: Surabaya, Jawa Timur).",
        "Enter your city name clearly (e.g. Jakarta, Indonesia).",
      );
    }
    const linkedinShown =
      form.serviceProduct === "linkedin"
        ? form.linkedinStatus === "Sudah punya akun"
        : form.serviceProduct !== "review";
    if (linkedinShown && !isValidOptionalUrl(form.linkedinUrl, "linkedin.com")) {
      errs.linkedinUrl = t(
        "Format link LinkedIn belum tepat (contoh: https://linkedin.com/in/namamu).",
        "Enter a valid LinkedIn URL (e.g. https://linkedin.com/in/yourname).",
      );
    }
    if (!singlePage && !isValidOptionalUrl(form.portfolioUrl)) {
      errs.portfolioUrl = t(
        "Periksa format link portofolio (contoh: https://github.com/namamu) atau kosongkan.",
        "Check your portfolio URL format or leave it blank.",
      );
    }
    if (form.serviceProduct !== "linkedin" && !isValidOptionalUrl(form.oldCvLink)) {
      errs.oldCvLink = t(
        "Periksa format link CV lama / Drive (contoh: https://drive.google.com/...) atau kosongkan.",
        "Check your old CV / Drive URL format or leave it blank.",
      );
    }
    for (const issue of getServiceFieldIssues(form)) {
      errs[issue.field] ??= t(issue.id, issue.en);
    }
    return errs;
  }

  function collectStep2Errors(): Record<string, string> {
    const errs: Record<string, string> = {};
    form.educations.forEach((edu, idx) => {
      if (edu.institution.trim() && looksLikeGibberish(edu.institution)) {
        errs[`edu-${idx}-institution`] = t(
          "Tulis nama kampus atau sekolah yang asli, bukan ketikan acak.",
          "Enter a real school or university name.",
        );
      }
      if (edu.gpa.trim() && !isValidGpaOrScore(edu.gpa)) {
        errs[`edu-${idx}-gpa`] = t(
          "Isi IPK skala 4.00 (contoh: 3.75/4.00) atau nilai rata-rata 0-100.",
          "Enter a valid GPA (e.g. 3.75/4.00) or 0-100 score.",
        );
      }
    });
    return errs;
  }

  function collectStep3Errors(): Record<string, string> {
    const errs: Record<string, string> = {};
    form.experiences.forEach((exp, idx) => {
      const hasHeader = Boolean(exp.role.trim() || exp.company.trim());
      const p1 = exp.point1.trim();
      const p2 = exp.point2.trim();
      const pOpt = exp.pointOptional.trim();
      if (hasHeader && p1.length < 12) {
        errs[`exp-${idx}-point1`] = t(
          "Karena kamu mengisi jabatan/perusahaan, lengkapi Poin 1 minimal 12 karakter agar tim tahu tugas utamamu.",
          "Since you entered a role/company, write at least 12 characters in Point 1.",
        );
      } else if (p1 && looksLikeGibberish(p1)) {
        errs[`exp-${idx}-point1`] = t(
          "Tulis penjelasan tugas nyata di Poin 1, bukan ketikan acak.",
          "Write a real responsibility in Point 1.",
        );
      }
      if (p2 && (p2.length < 8 || looksLikeGibberish(p2))) {
        errs[`exp-${idx}-point2`] = t(
          "Isi Poin 2 dengan hasil/pencapaian singkat yang jelas, atau kosongkan bila belum ada.",
          "Write a clear result in Point 2, or leave it blank.",
        );
      }
      if (pOpt && (pOpt.length < 8 || looksLikeGibberish(pOpt))) {
        errs[`exp-${idx}-pointOptional`] = t(
          "Isi poin opsional dengan kalimat jelas, atau klik Hapus opsional.",
          "Write a clear optional point, or remove it.",
        );
      }
    });
    form.projects.forEach((proj, idx) => {
      if (proj.link.trim() && !isValidOptionalUrl(proj.link)) {
        errs[`proj-${idx}-link`] = t(
          "Format link proyek tidak valid (contoh: https://github.com/...) atau kosongkan.",
          "Invalid project URL format, or leave blank.",
        );
      }
    });
    return errs;
  }

  function validateStep(stepNum: number): string | null {
    const errs =
      stepNum === 1
        ? collectStep1Errors()
        : stepNum === 2
          ? collectStep2Errors()
          : stepNum === 3
            ? collectStep3Errors()
            : {};
    setFieldErrors(errs);
    const firstMsg = Object.values(errs)[0];
    return firstMsg ?? null;
  }

  function validateCoreFields(): string | null {
    const errs = collectStep1Errors();
    if (
      !singlePage &&
      form.mode === "quick" &&
      !form.oldCvLink.trim() &&
      !form.linkedinUrl.trim() &&
      !form.portfolioUrl.trim() &&
      !form.attachments.includes(ATTACHMENT_OPTIONS[0])
    ) {
      errs.oldCvLink = t(
        "Untuk mode CV Lama / LinkedIn, tempel link LinkedIn / Drive CV lama, atau centang 'File CV lama (PDF/Word)' di bawah.",
        "For Quick Mode, paste your LinkedIn / old CV link or tick 'File CV lama (PDF/Word)' below.",
      );
    }
    setFieldErrors(errs);
    return Object.values(errs)[0] ?? null;
  }

  // Tunggu langkah baru tampil dulu, karena tinggi bagian atas ikut berubah.
  const scrollToFormTop = () => {
    requestAnimationFrame(() => {
      const target = formTopRef.current;
      const top = target ? target.getBoundingClientRect().top + window.scrollY - 76 : 96;
      window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    });
  };

  const scrollToFirstError = () => {
    requestAnimationFrame(() => {
      const field = formTopRef.current?.querySelector(".has-error");
      (field ?? alertRef.current)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  function goNextStep() {
    const err = validateStep(step);
    if (err) {
      setErrorMsg(err);
      scrollToFirstError();
      return;
    }
    setErrorMsg("");
    setFieldErrors({});
    setStep((s) => Math.min(5, s + 1));
    scrollToFormTop();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const err1 = validateCoreFields();
    if (err1) {
      setErrorMsg(err1);
      if (fillMode === "full") setStep(1);
      scrollToFirstError();
      return;
    }
    if (fillMode === "full") {
      const err2 = validateStep(2);
      if (err2) {
        setErrorMsg(err2);
        setStep(2);
        scrollToFirstError();
        return;
      }
      const err3 = validateStep(3);
      if (err3) {
        setErrorMsg(err3);
        setStep(3);
        scrollToFirstError();
        return;
      }
    }
    if (turnstileSiteKey && !turnstileToken) {
      setErrorMsg(
        t(
          "Tunggu verifikasi keamanan selesai sebelum mengirim pesanan.",
          "Wait for the security verification check before submitting.",
        ),
      );
      return;
    }

    // Isian layanan lain bisa tertinggal dari draf. Kosongkan yang tidak tampil.
    const orderData: CvIntakeData = { ...form, mode: fillMode };
    if (singlePage) orderData.portfolioUrl = "";
    if (
      form.serviceProduct === "review" ||
      (form.serviceProduct === "linkedin" && form.linkedinStatus === "Belum punya akun")
    ) {
      orderData.linkedinUrl = "";
    }
    if (form.serviceProduct === "linkedin") orderData.oldCvLink = "";

    setBusy(true);
    setErrorMsg("");
    try {
      const idempotencyKey = getOrCreateIdempotencyKey();
      const res = await fetch("/api/orders/intake", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          data: {
            ...orderData,
            voucherCode: appliedVoucher?.code || "",
            estimatedTotalIdr: effectiveTotal,
          },
          hp,
          idempotencyKey,
          turnstileToken,
        }),
      });
      const payload = (await res.json()) as SubmitResult & { error?: string };
      if (!res.ok || !payload.trackingCode) {
        if (payload.error === "TURNSTILE") {
          setTurnstileToken("");
          setTurnstileResetKey((k) => k + 1);
        }
        setErrorMsg(
          payload.error === "TURNSTILE"
            ? t(
                "Verifikasi keamanan kedaluwarsa. Muat ulang kotak verifikasi lalu kirim lagi.",
                "Security check expired. Refresh the verification box and submit again.",
              )
            : payload.error === "VOUCHER_EXHAUSTED"
              ? t(
                  "Kuota voucher promo baru saja habis. Hapus kode voucher lalu kirim ulang.",
                  "This promo voucher just ran out. Remove the voucher code and submit again.",
                )
              : payload.error === "ORDER_PAUSED"
                ? t(
                    "Antrean pesanan sedang ditutup sementara karena kapasitas penuh. Silakan hubungi WhatsApp atau coba lagi nanti.",
                    "Orders are temporarily paused at full capacity. Reach us on WhatsApp or try again shortly.",
                  )
                : payload.error === "ORDER_BUSY"
                ? t(
                    "Antrean order sedang sangat padat. Tunggu 3 detik lalu klik kirim lagi.",
                    "Order queue is very busy right now. Wait 3 seconds and submit again.",
                  )
                : payload.error === "RATE_LIMITED"
            ? t(
                "Pengiriman terlalu berdekatan. Tunggu beberapa menit lalu kirim ulang.",
                "Too many submissions in a short time. Wait a few minutes and retry.",
              )
            : payload.error === "DB_SAVE_FAILED"
              ? t(
                  "Server sedang padat. Drafmu tetap aman, klik kirim ulang sesaat lagi.",
                  "Server is busy right now. Your draft is safe, retry in a moment.",
                )
              : t(
                  "Belum bisa dikirim. Periksa lagi isian yang bertanda *.",
                  "Could not submit. Check the fields marked with *.",
                ),
        );
        scrollToFirstError();
        return;
      }

      const existingTrack = loadLocalTrackingOrders();
      saveLocalTrackingOrders([
        payload.trackingRecord,
        ...existingTrack.filter(
          (row) => row.tracking_code !== payload.trackingCode,
        ),
      ]);
      saveLocalIntakeSubmission({
        tracking_code: payload.trackingCode,
        source: "web",
        created_at: new Date().toISOString(),
        sheetSynced: payload.sheetSynced,
        data: orderData,
        waSummary: payload.waSummary,
      });
      clearLocalIntakeDraft();
      idempotencyKeyRef.current = "";
      setResult(payload);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setErrorMsg(
        t(
          "Koneksi terputus saat mengirim. Drafmu masih tersimpan di browser ini.",
          "Connection dropped while sending. Your draft is still saved locally.",
        ),
      );
      scrollToFirstError();
    } finally {
      setBusy(false);
    }
  }

  const waConfirmHref = result
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
        result.waSummary.length <= 1800
          ? result.waSummary
          : `Halo Tim *Arahin Karier*! Saya sudah mengisi form pesanan di website.\nKode Order: *${result.trackingCode}*\nNama: ${form.fullName}\nPaket: ${SERVICE_PRODUCT_LABELS[form.serviceProduct].id}${result.voucherCode ? `\nVoucher Promo: *${result.voucherCode}*` : ""}${typeof result.estimatedTotalIdr === "number" ? `\nEstimasi Total: *${fmtRp(result.estimatedTotalIdr)}*` : ""}\nTarget Posisi: ${form.targetRole}`,
      )}`
    : `https://wa.me/${whatsappNumber}`;

  const resetDraft = () => {
    clearLocalIntakeDraft();
    idempotencyKeyRef.current = "";
    setForm({
      ...DEFAULT_CV_INTAKE,
      mode: form.mode,
      serviceProduct: form.serviceProduct,
    });
    setShowOptionalPoint({});
    setAppliedVoucher(null);
    setVoucherInput("");
    setVoucherError("");
    setStep(1);
    setErrorMsg("");
  };

  const applyExperienceExample = (expIdx: number, exampleId: string) => {
    const sample =
      EXPERIENCE_POINT_EXAMPLES.find((ex) => ex.id === exampleId) ??
      EXPERIENCE_POINT_EXAMPLES[0];
    const next = [...form.experiences];
    const current = next[expIdx] ?? { ...EMPTY_EXPERIENCE };
    next[expIdx] = {
      ...current,
      role: current.role.trim() ? current.role : sample.role,
      company: current.company.trim() ? current.company : sample.company,
      period: current.period.trim() ? current.period : sample.period,
      point1: sample.point1,
      point2: sample.point2,
      pointOptional: sample.pointOptional,
      duties: sample.point1,
      metrics: sample.point2,
      tools: current.tools.trim() ? current.tools : sample.tools,
    };
    setShowOptionalPoint((prev) => ({ ...prev, [expIdx]: true }));
    patch("experiences", next);
  };

  const renderStepExampleToggle = (stepNum: number) => {
    const sample = STEP_EXAMPLES[stepNum];
    if (!sample) return null;
    const isOpen = openExampleStep === stepNum;
    return (
      <div className="intake-example-wrap">
        <button
          type="button"
          className={`intake-example-toggle${isOpen ? " is-open" : ""}`}
          aria-expanded={isOpen}
          onClick={() => setOpenExampleStep(isOpen ? null : stepNum)}
        >
          <Lightbulb size={14} strokeWidth={2.2} aria-hidden="true" />
          <span>
            {isOpen
              ? t("Sembunyikan contoh pengisian", "Hide fill-in example")
              : t("Bingung? Lihat contoh pengisian", "Not sure? View fill-in example")}
          </span>
          <ChevronDown
            size={14}
            strokeWidth={2.2}
            aria-hidden="true"
            className="intake-example-chevron"
          />
        </button>
        {isOpen && (
          <div className="intake-example-panel">
            <strong>{t(sample.titleId, sample.titleEn)}</strong>
            <dl className="intake-example-list">
              {sample.rows.map((row) => (
                <div key={row.labelId}>
                  <dt>{t(row.labelId, row.labelEn)}</dt>
                  <dd>{row.sample}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    );
  };

  return (
    <PublicPageShell
      initialLang={lang}
      signedIn={signedIn}
      activeNav="order-form"
      onLangChange={setLang}
    >
      <header
        className={`intake-header${fillMode === "full" && step > 1 && !result ? " is-later-step" : ""}`}
      >
        <div className="landing-inner intake-header-inner">
          <div className="intake-header-copy">
            <h1>{t(heading.titleId, heading.titleEn)}</h1>
            <p>
              {t(heading.introId, heading.introEn)}
              {!singlePage && (
                <>
                  {t(" Mau bikin sendiri gratis? ", " Prefer to make it yourself for free? ")}
                  <Link href={signedIn ? "/?view=docs" : "/register"} className="intake-diy-link">
                    {t("Buka Editor CV Gratis", "Open Free CV Editor")}
                  </Link>
                  .
                </>
              )}
            </p>
          </div>

          {!result && !singlePage && (
            <div className="intake-header-controls">
              <div
                className="intake-segmented"
                role="tablist"
                aria-label={t("Cara pengisian data", "How to fill your details")}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={fillMode === "full"}
                  className={`intake-seg-btn${fillMode === "full" ? " is-active" : ""}`}
                  onClick={() => patch("mode", "full")}
                >
                  {t("Isi Form (5 Langkah)", "Fill Form (5 Steps)")}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={fillMode === "quick"}
                  className={`intake-seg-btn${fillMode === "quick" ? " is-active" : ""}`}
                  onClick={() => patch("mode", "quick")}
                >
                  {t("Pakai CV Lama", "Use Old CV")}
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <section className="intake-body-section">
        <div className="landing-inner">
          {result ? (
            <div className="intake-success-wrap">
              <div className="intake-success-head">
                <span className="track-code-badge">{result.trackingCode}</span>
                <h2>
                  {t("Pesananmu sudah kami terima", "We received your order")}
                </h2>
                <p className="muted">
                  {t(
                    "Simpan kode pesanan di atas untuk memantau progres di halaman Lacak Order. Lanjut ke WhatsApp sekarang untuk konfirmasi pembayaran dan kirim berkas pendukung bila ada.",
                    "Keep the order code above to check progress on Track Order. Continue to WhatsApp now to confirm payment and send any supporting files.",
                  )}
                </p>
              </div>

              <dl className="intake-success-meta">
                <div>
                  <dt>{t("Paket", "Package")}</dt>
                  <dd>
                    {lang === "id"
                      ? SERVICE_PRODUCT_LABELS[form.serviceProduct].id
                      : SERVICE_PRODUCT_LABELS[form.serviceProduct].en}
                  </dd>
                </div>
                {typeof result.estimatedTotalIdr === "number" && (
                  <div>
                    <dt>{t("Estimasi biaya", "Estimated starting from")}</dt>
                    <dd>
                      {t("Mulai ", "From ")}
                      {fmtRp(result.estimatedTotalIdr)}
                      {result.voucherCode ? ` (${result.voucherCode})` : ""}
                    </dd>
                  </div>
                )}
                <div>
                  <dt>{t("Status simpan", "Record status")}</dt>
                  <dd>
                    {setupMode
                      ? t("Tersimpan lokal", "Saved locally")
                      : result.sheetSynced
                        ? t("Tersimpan di sistem & rekap tim", "Saved to order queue")
                        : result.sheetQueued
                          ? t("Tersimpan di sistem & antrean rekap tim", "Saved & syncing to team queue")
                          : t("Tersimpan di sistem", "Saved to database")}
                  </dd>
                </div>
              </dl>

              <div className="intake-success-actions">
                <a
                  href={waConfirmHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="button btn-tactile"
                >
                  <WhatsAppIcon size={17} brand={false} />
                  <span>
                    {t("Konfirmasi & Bayar di WhatsApp", "Confirm & Pay on WhatsApp")}
                  </span>
                  <ArrowUpRight size={15} strokeWidth={2.2} aria-hidden="true" />
                </a>
                <Link
                  href={`/track?code=${encodeURIComponent(result.trackingCode)}`}
                  className="button outline"
                >
                  {t("Pantau di Lacak Order", "Open Track Order")}
                </Link>
                <button
                  type="button"
                  className="quiet"
                  onClick={() => {
                    void navigator.clipboard
                      ?.writeText(result.waSummary)
                      .catch(() => {});
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? (
                    <ClipboardCheck size={15} strokeWidth={2.2} aria-hidden="true" />
                  ) : (
                    <Copy size={15} strokeWidth={2.2} aria-hidden="true" />
                  )}
                  <span>
                    {copied
                      ? t("Ringkasan disalin", "Summary copied")
                      : t("Salin teks WA", "Copy WA summary")}
                  </span>
                </button>
                <button
                  type="button"
                  className="quiet"
                  onClick={() => {
                    const trackUrl = `${window.location.origin}/track?code=${encodeURIComponent(result.trackingCode)}`;
                    void navigator.clipboard
                      ?.writeText(trackUrl)
                      .catch(() => {});
                    setCopiedLink(true);
                    window.setTimeout(() => setCopiedLink(false), 2000);
                  }}
                >
                  {copiedLink ? (
                    <ClipboardCheck size={15} strokeWidth={2.2} aria-hidden="true" />
                  ) : (
                    <Link2 size={15} strokeWidth={2.2} aria-hidden="true" />
                  )}
                  <span>
                    {copiedLink
                      ? t("Link lacak disalin", "Tracking link copied")
                      : t("Salin link lacak", "Copy tracking link")}
                  </span>
                </button>
              </div>

              <details className="intake-wa-preview">
                <summary>
                  {t("Lihat ringkasan teks yang dikirim", "Preview order summary text")}
                </summary>
                <pre>{result.waSummary}</pre>
              </details>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="intake-layout" noValidate>
              {/* Invisible anti-bot honeypot */}
              <div
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: "-9999px",
                  width: "1px",
                  height: "1px",
                  overflow: "hidden",
                }}
              >
                <label htmlFor="intake-hp-field">Website</label>
                <input
                  id="intake-hp-field"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={hp}
                  onChange={(e) => setHp(e.target.value)}
                />
              </div>

              <div className="intake-main-col" ref={formTopRef}>
                {/* Compact Mobile Package, Price & Voucher Bar */}
                <div
                  className={`intake-mobile-pkg-bar${fillMode !== "full" || step === 5 ? "" : step > 1 ? " is-later-step" : " is-first-step"}`}
                >
                  <div className="intake-mobile-pkg-top">
                    <label className="intake-mobile-pkg-select">
                      <span>{t("Paket layanan", "Service package")}</span>
                      <select
                        aria-label={t("Pilih paket layanan", "Select service package")}
                        value={form.serviceProduct}
                        onChange={(e) => changeProduct(e.target.value as CvIntakeData["serviceProduct"])}
                      >
                        <option value="cv">
                          {t("CV PDF ATS", "ATS CV PDF")}
                        </option>
                        <option value="bundle">
                          {t("CV + Lamaran", "CV + Letter")}
                        </option>
                        <option value="review">
                          {t("Review CV", "CV Review")}
                        </option>
                        <option value="linkedin">
                          {t("Rebranding LinkedIn", "LinkedIn Makeover")}
                        </option>
                      </select>
                    </label>
                    <div className="intake-mobile-pkg-total">
                      <span>{t("Mulai dari", "From")}</span>
                      <div className="intake-mobile-price-stack">
                        {appliedVoucher && appliedVoucher.discountAmount > 0 && (
                          <span className="intake-price-strike">
                            {fmtRp(basePrice)}
                          </span>
                        )}
                        <strong>{fmtRp(effectiveTotal)}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="intake-mobile-voucher-row">
                    {appliedVoucher && appliedVoucher.discountAmount > 0 ? (
                      <div className="intake-mobile-voucher-applied">
                        <span className="intake-voucher-ok" role="status">
                          <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                          <span>
                            {appliedVoucher.code} · {t("Hemat", "Save")}{" "}
                            {fmtRp(appliedVoucher.discountAmount)}
                          </span>
                        </span>
                        <button
                          type="button"
                          className="quiet intake-mobile-voucher-toggle"
                          onClick={clearVoucher}
                        >
                          {t("Hapus", "Remove")}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="quiet intake-mobile-voucher-toggle"
                        aria-expanded={mobileVoucherOpen}
                        onClick={() => setMobileVoucherOpen((v) => !v)}
                      >
                        <span>
                          {mobileVoucherOpen
                            ? t("Tutup kode voucher", "Hide voucher input")
                            : t("Punya kode voucher?", "Have a voucher code?")}
                        </span>
                        <ChevronDown
                          size={14}
                          strokeWidth={2.2}
                          aria-hidden="true"
                          className={mobileVoucherOpen ? "is-rotated" : undefined}
                        />
                      </button>
                    )}

                    {(mobileVoucherOpen || Boolean(voucherError)) && !appliedVoucher && (
                      <div className="intake-mobile-voucher-form">
                        <div className="intake-voucher-inline">
                          <input
                            type="text"
                            value={voucherInput}
                            onChange={(e) => {
                              setVoucherInput(e.target.value.toUpperCase());
                              setVoucherError("");
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void applyVoucherCode();
                              }
                            }}
                            placeholder="FRESHGRAD"
                            aria-label={t("Kode voucher promo", "Promo voucher code")}
                          />
                          <button
                            type="button"
                            className="outline intake-voucher-btn"
                            disabled={voucherBusy || !voucherInput.trim()}
                            onClick={() => void applyVoucherCode()}
                          >
                            {voucherBusy ? "..." : t("Pakai", "Apply")}
                          </button>
                        </div>
                        {voucherError && (
                          <p className="intake-voucher-err" role="alert">
                            {voucherError}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {fillMode === "full" && (
                  <div className="intake-progress-shell">
                    <nav
                      className="intake-step-bar"
                      aria-label={t("Langkah pengisian", "Form steps")}
                    >
                      {FULL_STEPS.map((st) => (
                        <button
                          key={st.num}
                          ref={(el) => {
                            stepTabRefs.current[st.num] = el;
                          }}
                          type="button"
                          className={`intake-step-tab${step === st.num ? " is-active" : ""}${st.num < step ? " is-done" : ""}`}
                          aria-current={step === st.num ? "step" : undefined}
                          onClick={() => {
                            if (st.num > 1 && step === 1) {
                              const err = validateCoreFields();
                              if (err) {
                                setErrorMsg(err);
                                return;
                              }
                            }
                            setErrorMsg("");
                            setStep(st.num);
                          }}
                        >
                          <span className="intake-step-idx">
                            {st.num < step ? "✓" : st.num}
                          </span>
                          <span className="intake-step-label">{t(st.id, st.en)}</span>
                        </button>
                      ))}
                    </nav>
                    <div className="intake-progress-track" aria-hidden="true">
                      <div
                        className="intake-progress-fill"
                        style={{ width: `${(step / FULL_STEPS.length) * 100}%` }}
                      />
                    </div>
                    <div className="intake-progress-caption">
                      <span>
                        {t(`Langkah ${step} dari 5`, `Step ${step} of 5`)}
                        <strong className="intake-step-name">
                          {t(FULL_STEPS[step - 1].id, FULL_STEPS[step - 1].en)}
                        </strong>
                      </span>
                      <span className="intake-autosave-chip">
                        {t("Draf otomatis tersimpan", "Auto-saved locally")}
                      </span>
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <p className="intake-inline-alert" role="alert" ref={alertRef}>
                    {errorMsg}
                  </p>
                )}

                {form.serviceProduct === "linkedin" && (
                  <LinkedInOrderFields form={form} patch={patch} errors={fieldErrors} t={t} />
                )}
                {form.serviceProduct === "review" && (
                  <ReviewOrderFields form={form} patch={patch} errors={fieldErrors} t={t} />
                )}

                {/* STEP 1 (or Quick Mode): Target & Kontak */}
                {!singlePage && (fillMode === "quick" || step === 1) && (
                  <>
                    <section className="intake-group is-first">
                      <div className="intake-group-head">
                        <h2>{t("Target Lowongan", "Job Target")}</h2>
                        <p>
                          {t(
                            "Kolom bertanda * wajib diisi. Sisanya boleh kamu lewati kalau belum perlu.",
                            "Fields marked with * are required. Skip anything else that does not apply.",
                          )}
                        </p>
                      </div>
                      {renderStepExampleToggle(1)}

                      <div className="intake-grid">
                        <label className={`intake-field${fieldErrors.targetRole ? " has-error" : ""}`}>
                          <span>{t("Posisi yang dilamar *", "Target role *")}</span>
                          <input
                            required
                            aria-invalid={Boolean(fieldErrors.targetRole)}
                            value={form.targetRole}
                            onChange={(e) => patch("targetRole", e.target.value)}
                            placeholder={t(
                              "Misal: Staff Administrasi",
                              "e.g. Admin Staff, Frontend Developer",
                            )}
                          />
                          {fieldErrors.targetRole && (
                            <small className="intake-field-err">{fieldErrors.targetRole}</small>
                          )}
                        </label>
                        <label className="intake-field">
                          <span>{t("Keperluan CV *", "Purpose *")}</span>
                          <select
                            value={form.purpose}
                            onChange={(e) => patch("purpose", e.target.value)}
                          >
                            <option value="Kerja Full-time">Kerja Full-time</option>
                            <option value="Magang / MBKM">Magang / Magang Berdampak</option>
                            <option value="Beasiswa">Beasiswa</option>
                            <option value="Pertukaran Pelajar / Mahasiswa">
                              Pertukaran Pelajar / Mahasiswa
                            </option>
                            <option value="Freelance / Proyek Klien">
                              Freelance / Proyek Klien
                            </option>
                          </select>
                        </label>
                        <PhoneFold
                          label={t("Detail tambahan", "More details")}
                          hint={t("Bahasa CV, jumlah halaman, foto, syarat lowongan", "CV language, pages, photo, job requirements")}
                          closeLabel={t("Tutup bagian ini", "Hide this part")}
                          filled={Boolean(form.altRole || form.industry || form.jobDescription) || form.cvLanguage !== "Indonesia" || form.includePhoto !== "Tanpa foto"}
                        >
                          <label className="intake-field">
                            <span>{t("Posisi alternatif", "Alternative role")}</span>
                            <input
                              value={form.altRole}
                              onChange={(e) => patch("altRole", e.target.value)}
                              placeholder={t("Opsional, misal: UI/UX Designer", "Optional, e.g. UI/UX Designer")}
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Industri / perusahaan incaran", "Target industry / company")}</span>
                            <input
                              value={form.industry}
                              onChange={(e) => patch("industry", e.target.value)}
                              placeholder={t("Misal: BUMN, perbankan, teknologi", "e.g. Banking, tech, FMCG")}
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Bahasa CV", "CV language")}</span>
                            <select
                              value={form.cvLanguage}
                              onChange={(e) =>
                                patch(
                                  "cvLanguage",
                                  e.target.value as CvIntakeData["cvLanguage"],
                                )
                              }
                            >
                              <option value="Indonesia">Bahasa Indonesia</option>
                              <option value="Inggris">Bahasa Inggris</option>
                              <option value="Keduanya (ID + EN)">Keduanya (ID + EN)</option>
                            </select>
                          </label>
                          <label className="intake-field">
                            <span>{t("Jumlah halaman", "Page length")}</span>
                            <select
                              value={form.targetPages}
                              onChange={(e) => patch("targetPages", e.target.value)}
                            >
                              <option value="Serahkan ke tim">Serahkan ke tim (disarankan)</option>
                              <option value="1 halaman ringkas">1 halaman ringkas</option>
                              <option value="2 halaman ideal">2 halaman</option>
                              <option value="3 halaman lengkap">3 halaman lengkap</option>
                            </select>
                          </label>
                          <label className="intake-field">
                            <span>{t("Pakai foto formal?", "Include formal photo?")}</span>
                            <select
                              value={form.includePhoto}
                              onChange={(e) =>
                                patch(
                                  "includePhoto",
                                  e.target.value as CvIntakeData["includePhoto"],
                                )
                              }
                            >
                              <option value="Tanpa foto">Tanpa foto (standar ATS)</option>
                              <option value="Ya, saya kirim fotonya">Ya, saya kirim di WhatsApp</option>
                            </select>
                          </label>
                          <label className="intake-field is-full">
                            <span>
                              {t(
                                "Link atau syarat lowongan yang dilamar",
                                "Job posting link or requirements",
                              )}
                            </span>
                            <textarea
                              rows={3}
                              value={form.jobDescription}
                              onChange={(e) => patch("jobDescription", e.target.value)}
                              placeholder={t(
                                "Opsional. Tempel syarat lowongan supaya kata kunci CV lebih cocok dengan kebutuhan HRD.",
                                "Optional. Paste job requirements so we match recruiter keywords.",
                              )}
                            />
                          </label>
                        </PhoneFold>
                      </div>
                    </section>

                    {includesCoverLetter(form.serviceProduct) && (
                      <CoverLetterFields form={form} patch={patch} errors={fieldErrors} t={t} />
                    )}

                    <section className="intake-group">
                      <div className="intake-group-head">
                        <h2>{t("Kontak & Tautan", "Contact & Links")}</h2>
                      </div>
                      <div className="intake-grid">
                        <label className={`intake-field${fieldErrors.fullName ? " has-error" : ""}`}>
                          <span>{t("Nama lengkap *", "Full name *")}</span>
                          <input
                            required
                            autoComplete="name"
                            aria-invalid={Boolean(fieldErrors.fullName)}
                            value={form.fullName}
                            onChange={(e) => patch("fullName", e.target.value)}
                            placeholder="Raka Pratama, S.Kom."
                          />
                          {fieldErrors.fullName && (
                            <small className="intake-field-err">{fieldErrors.fullName}</small>
                          )}
                        </label>
                        <label className={`intake-field${fieldErrors.phone ? " has-error" : ""}`}>
                          <span>{t("Nomor WhatsApp aktif *", "Active WhatsApp *")}</span>
                          <input
                            required
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel"
                            aria-invalid={Boolean(fieldErrors.phone)}
                            value={form.phone}
                            onChange={(e) => patch("phone", e.target.value)}
                            placeholder="08xxxxxxxxxx"
                          />
                          {fieldErrors.phone && (
                            <small className="intake-field-err">{fieldErrors.phone}</small>
                          )}
                        </label>
                        <label className={`intake-field${fieldErrors.email ? " has-error" : ""}`}>
                          <span>{t("Email *", "Email *")}</span>
                          <input
                            required
                            type="email"
                            inputMode="email"
                            autoComplete="email"
                            aria-invalid={Boolean(fieldErrors.email)}
                            value={form.email}
                            onChange={(e) => patch("email", e.target.value)}
                            placeholder="nama@email.com"
                          />
                          {fieldErrors.email && (
                            <small className="intake-field-err">{fieldErrors.email}</small>
                          )}
                        </label>
                        <label className={`intake-field${fieldErrors.domicile ? " has-error" : ""}`}>
                          <span>{t("Kota domisili *", "City *")}</span>
                          <input
                            required
                            autoComplete="address-level2"
                            aria-invalid={Boolean(fieldErrors.domicile)}
                            value={form.domicile}
                            onChange={(e) => patch("domicile", e.target.value)}
                            placeholder="Surabaya, Jawa Timur"
                          />
                          {fieldErrors.domicile && (
                            <small className="intake-field-err">{fieldErrors.domicile}</small>
                          )}
                        </label>
                        <PhoneFold
                          label={t("Titel dan tautan", "Headline and links")}
                          hint={t("LinkedIn, portofolio, atau CV lama kalau ada", "LinkedIn, portfolio, or old CV if you have them")}
                          closeLabel={t("Tutup bagian ini", "Hide this part")}
                          filled={Boolean(form.headline || form.linkedinUrl || form.portfolioUrl || form.oldCvLink)}
                          forceOpen={fillMode === "quick" || Boolean(fieldErrors.linkedinUrl || fieldErrors.portfolioUrl || fieldErrors.oldCvLink)}
                        >
                          <label className="intake-field">
                            <span>{t("Titel singkat di bawah nama", "Headline under name")}</span>
                            <input
                              value={form.headline}
                              onChange={(e) => patch("headline", e.target.value)}
                              placeholder="Frontend Developer | UI/UX Designer"
                            />
                          </label>
                          <label className={`intake-field${fieldErrors.linkedinUrl ? " has-error" : ""}`}>
                            <span>{t("Link LinkedIn", "LinkedIn URL")}</span>
                            <input
                              type="url"
                              inputMode="url"
                              aria-invalid={Boolean(fieldErrors.linkedinUrl)}
                              value={form.linkedinUrl}
                              onChange={(e) => patch("linkedinUrl", e.target.value)}
                              placeholder="https://linkedin.com/in/..."
                            />
                            {fieldErrors.linkedinUrl && (
                              <small className="intake-field-err">{fieldErrors.linkedinUrl}</small>
                            )}
                          </label>
                          <label className={`intake-field${fieldErrors.portfolioUrl ? " has-error" : ""}`}>
                            <span>{t("Link portofolio / GitHub", "Portfolio / GitHub URL")}</span>
                            <input
                              type="url"
                              inputMode="url"
                              aria-invalid={Boolean(fieldErrors.portfolioUrl)}
                              value={form.portfolioUrl}
                              onChange={(e) => patch("portfolioUrl", e.target.value)}
                              placeholder="https://..."
                            />
                            {fieldErrors.portfolioUrl && (
                              <small className="intake-field-err">{fieldErrors.portfolioUrl}</small>
                            )}
                          </label>
                          <label className={`intake-field${fieldErrors.oldCvLink ? " has-error" : ""}`}>
                            <span>
                              {t("Link CV lama / Drive berkas", "Old CV / Drive link")}
                            </span>
                            <input
                              type="url"
                              inputMode="url"
                              aria-invalid={Boolean(fieldErrors.oldCvLink)}
                              value={form.oldCvLink}
                              onChange={(e) => patch("oldCvLink", e.target.value)}
                              placeholder="https://drive.google.com/..."
                            />
                            {fieldErrors.oldCvLink && (
                              <small className="intake-field-err">{fieldErrors.oldCvLink}</small>
                            )}
                          </label>
                        </PhoneFold>
                      </div>
                    </section>
                  </>
                )}

                {/* STEP 2: Profil & Pendidikan */}
                {fillMode === "full" && step === 2 && (
                  <>
                    <section className="intake-group is-first">
                      <div className="intake-group-head">
                        <h2>{t("Ringkasan Tentang Kamu", "About You")}</h2>
                        <p>
                          {t(
                            "Tulis pakai bahasa sehari-hari saja, tim kami yang merapikannya jadi kalimat profesional.",
                            "Write in plain language; our writers will polish it into recruiter-ready copy.",
                          )}
                        </p>
                      </div>
                      {renderStepExampleToggle(2)}
                      <div className="intake-grid">
                        <label className="intake-field is-full">
                          <span>{t("Status saat ini & latar belakang", "Current status & background")}</span>
                          <textarea
                            rows={2}
                            value={form.currentStatus}
                            onChange={(e) => patch("currentStatus", e.target.value)}
                            placeholder={t(
                              "Misal: Fresh graduate Akuntansi, atau 2 tahun pengalaman admin gudang",
                              "e.g. Accounting fresh graduate, or 2 years in warehouse admin",
                            )}
                          />
                        </label>
                        <label className="intake-field">
                          <span>{t("3 keahlian paling menonjol", "Top 3 strengths")}</span>
                          <input
                            value={form.topStrengths}
                            onChange={(e) => patch("topStrengths", e.target.value)}
                            placeholder="Excel, laporan keuangan, negosiasi vendor"
                          />
                        </label>
                        <label className="intake-field">
                          <span>{t("Gaya paragraf profil", "Summary tone")}</span>
                          <select
                            value={form.summaryStyle}
                            onChange={(e) =>
                              patch(
                                "summaryStyle",
                                e.target.value as CvIntakeData["summaryStyle"],
                              )
                            }
                          >
                            <option value="Padat dengan highlight pencapaian">
                              Padat dengan angka pencapaian
                            </option>
                            <option value="Naratif bersih tanpa angka">
                              Naratif bersih tanpa angka
                            </option>
                          </select>
                        </label>
                        <label className="intake-field is-full">
                          <span>{t("Kontribusi yang ingin kamu tawarkan", "Value you want to bring")}</span>
                          <textarea
                            rows={2}
                            value={form.careerFocus}
                            onChange={(e) => patch("careerFocus", e.target.value)}
                            placeholder={t(
                              "Opsional. Masalah apa yang biasanya kamu bantu bereskan di tim?",
                              "Optional. What problems do you help teams solve?",
                            )}
                          />
                        </label>
                      </div>
                    </section>

                    <section className="intake-group">
                      <div className="intake-group-head is-row">
                        <div>
                          <h2>{t("Pendidikan", "Education")}</h2>
                          <p>{t("Urutkan dari yang paling terakhir.", "Start with the most recent.")}</p>
                        </div>
                        {form.educations.length < 5 && (
                          <button
                            type="button"
                            className="quiet intake-add-link"
                            onClick={() =>
                              patch("educations", [
                                ...form.educations,
                                { ...EMPTY_EDUCATION },
                              ])
                            }
                          >
                            <Plus size={15} strokeWidth={2.2} aria-hidden="true" />
                            <span>{t("Tambah pendidikan", "Add education")}</span>
                          </button>
                        )}
                      </div>

                      {form.educations.map((edu, idx) => (
                        <div key={idx} className="intake-repeat-item">
                          <div className="intake-repeat-head">
                            <strong>{t(`Pendidikan ${idx + 1}`, `Education ${idx + 1}`)}</strong>
                            {form.educations.length > 1 && (
                              <button
                                type="button"
                                className="quiet intake-del-btn"
                                onClick={() =>
                                  patch(
                                    "educations",
                                    form.educations.filter((_, i) => i !== idx),
                                  )
                                }
                              >
                                <Trash2 size={14} aria-hidden="true" />
                                <span>{t("Hapus", "Remove")}</span>
                              </button>
                            )}
                          </div>
                          <div className="intake-grid">
                            <label className="intake-field">
                              <span>{t("Kampus / sekolah & kota", "School / university & city")}</span>
                              <input
                                value={edu.institution}
                                onChange={(e) => {
                                  const next = [...form.educations];
                                  next[idx] = { ...edu, institution: e.target.value };
                                  patch("educations", next);
                                }}
                                placeholder="Universitas Airlangga, Surabaya"
                              />
                            </label>
                            <label className="intake-field">
                              <span>{t("Jenjang & jurusan", "Degree & major")}</span>
                              <input
                                value={edu.major}
                                onChange={(e) => {
                                  const next = [...form.educations];
                                  next[idx] = { ...edu, major: e.target.value };
                                  patch("educations", next);
                                }}
                                placeholder="S1 Manajemen"
                              />
                            </label>
                            <label className="intake-field">
                              <span>{t("Tahun masuk - lulus", "Start - end year")}</span>
                              <input
                                value={edu.period}
                                onChange={(e) => {
                                  const next = [...form.educations];
                                  next[idx] = { ...edu, period: e.target.value };
                                  patch("educations", next);
                                }}
                                placeholder="2022 - 2026"
                              />
                            </label>
                            <label className={`intake-field${fieldErrors[`edu-${idx}-gpa`] ? " has-error" : ""}`}>
                              <span>{t("IPK / nilai rata-rata", "GPA / score")}</span>
                              <input
                                aria-invalid={Boolean(fieldErrors[`edu-${idx}-gpa`])}
                                value={edu.gpa}
                                onChange={(e) => {
                                  const next = [...form.educations];
                                  next[idx] = { ...edu, gpa: e.target.value };
                                  patch("educations", next);
                                }}
                                placeholder="3.75 / 4.00"
                              />
                              {fieldErrors[`edu-${idx}-gpa`] && (
                                <small className="intake-field-err">
                                  {fieldErrors[`edu-${idx}-gpa`]}
                                </small>
                              )}
                            </label>
                            <label className="intake-field">
                              <span>{t("Tugas akhir / mata kuliah relevan", "Thesis / coursework")}</span>
                              <input
                                value={edu.focus}
                                onChange={(e) => {
                                  const next = [...form.educations];
                                  next[idx] = { ...edu, focus: e.target.value };
                                  patch("educations", next);
                                }}
                                placeholder={t("Misal: Analisis Laporan Keuangan, Manajemen Proyek", "e.g. Financial Analysis, Project Management")}
                              />
                            </label>
                            <label className="intake-field">
                              <span>{t("Beasiswa / predikat akademik", "Honors / scholarships")}</span>
                              <input
                                value={edu.achievements}
                                onChange={(e) => {
                                  const next = [...form.educations];
                                  next[idx] = { ...edu, achievements: e.target.value };
                                  patch("educations", next);
                                }}
                                placeholder="Cumlaude / Beasiswa Unggulan"
                              />
                            </label>
                          </div>
                        </div>
                      ))}
                    </section>
                  </>
                )}

                {/* STEP 3: Pengalaman & Proyek */}
                {fillMode === "full" && step === 3 && (
                  <>
                    <section className="intake-group is-first">
                      <div className="intake-group-head is-row">
                        <div>
                          <h2>{t("Pengalaman Kerja & Magang", "Work & Internship Experience")}</h2>
                          <p>
                            {t(
                              "Tulis penjelasan dalam bentuk poin singkat (maksimal 2 poin utama + 1 opsional) agar enak dibaca HRD.",
                              "Write concise bullet points (max 2 main points + 1 optional) so recruiters can scan quickly.",
                            )}
                          </p>
                        </div>
                        {form.experiences.length < 8 && (
                          <button
                            type="button"
                            className="quiet intake-add-link"
                            onClick={() =>
                              patch("experiences", [
                                ...form.experiences,
                                { ...EMPTY_EXPERIENCE },
                              ])
                            }
                          >
                            <Plus size={15} strokeWidth={2.2} aria-hidden="true" />
                            <span>{t("Tambah pengalaman", "Add experience")}</span>
                          </button>
                        )}
                      </div>

                      <div className="intake-example-wrap">
                        <button
                          type="button"
                          className={`intake-example-toggle${openExampleStep === 3 ? " is-open" : ""}`}
                          aria-expanded={openExampleStep === 3}
                          onClick={() =>
                            setOpenExampleStep(openExampleStep === 3 ? null : 3)
                          }
                        >
                          <Lightbulb size={14} strokeWidth={2.2} aria-hidden="true" />
                          <span>
                            {openExampleStep === 3
                              ? t("Sembunyikan contoh poin pengalaman", "Hide experience bullet examples")
                              : t("Lihat contoh penulisan poin pengalaman", "View experience bullet examples")}
                          </span>
                          <ChevronDown
                            size={14}
                            strokeWidth={2.2}
                            aria-hidden="true"
                            className="intake-example-chevron"
                          />
                        </button>
                        {openExampleStep === 3 && (() => {
                          const currentSample =
                            EXPERIENCE_POINT_EXAMPLES.find(
                              (ex) => ex.id === activeExpExample,
                            ) ?? EXPERIENCE_POINT_EXAMPLES[0];
                          return (
                            <div className="intake-example-panel">
                              <div className="intake-example-head">
                                <strong>
                                  {t(
                                    "Contoh poin pengalaman (Rumus: Tugas + Hasil/Angka)",
                                    "Experience bullet examples (Formula: Action + Result)",
                                  )}
                                </strong>
                                <div className="intake-example-tabs" role="group">
                                  {EXPERIENCE_POINT_EXAMPLES.map((ex) => (
                                    <button
                                      key={ex.id}
                                      type="button"
                                      className={`intake-example-tab${activeExpExample === ex.id ? " is-active" : ""}`}
                                      onClick={() => setActiveExpExample(ex.id)}
                                    >
                                      {t(ex.labelId, ex.labelEn)}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <p className="intake-example-role">
                                <strong>{currentSample.role}</strong> · {currentSample.company} ({currentSample.period})
                              </p>
                              <ul className="intake-example-bullets">
                                <li>
                                  <span className="intake-pt-tag">Poin 1</span>
                                  <span>{currentSample.point1}</span>
                                </li>
                                <li>
                                  <span className="intake-pt-tag">Poin 2</span>
                                  <span>{currentSample.point2}</span>
                                </li>
                                <li>
                                  <span className="intake-pt-tag is-opt">Opsional</span>
                                  <span>{currentSample.pointOptional}</span>
                                </li>
                              </ul>
                              <div className="intake-example-foot">
                                <button
                                  type="button"
                                  className="quiet intake-apply-sample-btn"
                                  onClick={() =>
                                    applyExperienceExample(0, currentSample.id)
                                  }
                                >
                                  <Check size={14} strokeWidth={2.3} aria-hidden="true" />
                                  <span>
                                    {t(
                                      "Salin contoh ini ke Pengalaman 1 (bisa kamu edit)",
                                      "Copy this sample to Experience 1 (editable)",
                                    )}
                                  </span>
                                </button>
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      {form.experiences.map((exp, idx) => {
                        const optionalVisible = Boolean(
                          showOptionalPoint[idx] || exp.pointOptional.trim(),
                        );
                        return (
                          <div key={idx} className="intake-repeat-item">
                            <div className="intake-repeat-head">
                              <strong>{t(`Pengalaman ${idx + 1}`, `Experience ${idx + 1}`)}</strong>
                              {form.experiences.length > 1 && (
                                <button
                                  type="button"
                                  className="quiet intake-del-btn"
                                  onClick={() =>
                                    patch(
                                      "experiences",
                                      form.experiences.filter((_, i) => i !== idx),
                                    )
                                  }
                                >
                                  <Trash2 size={14} aria-hidden="true" />
                                  <span>{t("Hapus", "Remove")}</span>
                                </button>
                              )}
                            </div>
                            <div className="intake-grid">
                              <label className="intake-field">
                                <span>{t("Jenis", "Type")}</span>
                                <select
                                  value={exp.kind}
                                  onChange={(e) => {
                                    const next = [...form.experiences];
                                    next[idx] = { ...exp, kind: e.target.value };
                                    patch("experiences", next);
                                  }}
                                >
                                  <option value="Full-time">Full-time</option>
                                  <option value="Part-time">Part-time</option>
                                  <option value="Magang">Magang</option>
                                  <option value="Freelance">Freelance</option>
                                  <option value="Usaha Sendiri">Usaha Sendiri</option>
                                </select>
                              </label>
                              <label className="intake-field">
                                <span>{t("Jabatan / posisi", "Job title")}</span>
                                <input
                                  value={exp.role}
                                  onChange={(e) => {
                                    const next = [...form.experiences];
                                    next[idx] = { ...exp, role: e.target.value };
                                    patch("experiences", next);
                                  }}
                                  placeholder="Social Media Specialist Intern"
                                />
                              </label>
                              <label className="intake-field">
                                <span>{t("Perusahaan / instansi", "Company / organization")}</span>
                                <input
                                  value={exp.company}
                                  onChange={(e) => {
                                    const next = [...form.experiences];
                                    next[idx] = { ...exp, company: e.target.value };
                                    patch("experiences", next);
                                  }}
                                  placeholder={t("Contoh: PT Karya Nusantara / Studio Reka", "e.g. Acme Studio")}
                                />
                              </label>
                              <label className="intake-field">
                                <span>{t("Lokasi & periode", "Location & dates")}</span>
                                <input
                                  value={exp.period}
                                  onChange={(e) => {
                                    const next = [...form.experiences];
                                    next[idx] = { ...exp, period: e.target.value };
                                    patch("experiences", next);
                                  }}
                                  placeholder="Jakarta (Remote), Jan 2025 - Des 2025"
                                />
                              </label>

                              <div className="intake-field is-full intake-points-block">
                                <div className="intake-points-head">
                                  <span>
                                    {t(
                                      "Penjelasan pengalaman (maks. 2 poin utama + 1 opsional)",
                                      "Experience explanation (max 2 main points + 1 optional)",
                                    )}
                                  </span>
                                  <span className="intake-points-hint">
                                    {t(
                                      "1 poin = 1-2 kalimat singkat + angka bila ada",
                                      "1 bullet = 1-2 concise sentences + numbers if any",
                                    )}
                                  </span>
                                </div>

                                <div className={`intake-point-card${fieldErrors[`exp-${idx}-point1`] ? " has-error" : ""}`}>
                                  <div className="intake-point-label-row">
                                    <label
                                      htmlFor={`exp-p1-${idx}`}
                                      className="intake-point-label"
                                    >
                                      <span className="intake-pt-badge">1</span>
                                      <span>
                                        {t("Poin 1: Tugas & peran utama", "Point 1: Main duty & role")}
                                      </span>
                                    </label>
                                    {exp.point1.length > 0 && (
                                      <span className="intake-char-count">
                                        {exp.point1.length}/500
                                      </span>
                                    )}
                                  </div>
                                  <textarea
                                    id={`exp-p1-${idx}`}
                                    rows={2}
                                    maxLength={500}
                                    aria-invalid={Boolean(fieldErrors[`exp-${idx}-point1`])}
                                    value={exp.point1}
                                    onChange={(e) => {
                                      const next = [...form.experiences];
                                      next[idx] = {
                                        ...exp,
                                        point1: e.target.value,
                                        duties: e.target.value,
                                      };
                                      patch("experiences", next);
                                    }}
                                    placeholder={t(
                                      "Contoh: Mengelola 35+ invoice bulanan, arsip dokumen klien, dan rekap kas harian memakai Excel.",
                                      "e.g. Managed 35+ monthly invoices, client archives, and daily cash recaps in Excel.",
                                    )}
                                  />
                                  {fieldErrors[`exp-${idx}-point1`] && (
                                    <small className="intake-field-err">
                                      {fieldErrors[`exp-${idx}-point1`]}
                                    </small>
                                  )}
                                </div>

                                <div className={`intake-point-card${fieldErrors[`exp-${idx}-point2`] ? " has-error" : ""}`}>
                                  <div className="intake-point-label-row">
                                    <label
                                      htmlFor={`exp-p2-${idx}`}
                                      className="intake-point-label"
                                    >
                                      <span className="intake-pt-badge">2</span>
                                      <span>
                                        {t(
                                          "Poin 2: Pencapaian atau dampak nyata",
                                          "Point 2: Key achievement or measurable impact",
                                        )}
                                      </span>
                                    </label>
                                    {exp.point2.length > 0 && (
                                      <span className="intake-char-count">
                                        {exp.point2.length}/500
                                      </span>
                                    )}
                                  </div>
                                  <textarea
                                    id={`exp-p2-${idx}`}
                                    rows={2}
                                    maxLength={500}
                                    aria-invalid={Boolean(fieldErrors[`exp-${idx}-point2`])}
                                    value={exp.point2}
                                    onChange={(e) => {
                                      const next = [...form.experiences];
                                      next[idx] = {
                                        ...exp,
                                        point2: e.target.value,
                                        metrics: e.target.value,
                                      };
                                      patch("experiences", next);
                                    }}
                                    placeholder={t(
                                      "Contoh: Mempercepat rekonsiliasi laporan 30% atau menaikkan engagement Instagram 40% dalam 3 bulan.",
                                      "e.g. Cut monthly reporting time by 30% or grew Instagram engagement 40% in 3 months.",
                                    )}
                                  />
                                  {fieldErrors[`exp-${idx}-point2`] && (
                                    <small className="intake-field-err">
                                      {fieldErrors[`exp-${idx}-point2`]}
                                    </small>
                                  )}
                                </div>

                                {optionalVisible ? (
                                  <div className={`intake-point-card is-optional${fieldErrors[`exp-${idx}-pointOptional`] ? " has-error" : ""}`}>
                                    <div className="intake-point-label-row">
                                      <label
                                        htmlFor={`exp-opt-${idx}`}
                                        className="intake-point-label"
                                      >
                                        <span className="intake-pt-badge is-opt">+1</span>
                                        <span>
                                          {t(
                                            "Poin Tambahan (Opsional, maks. 1)",
                                            "Extra Point (Optional, max 1)",
                                          )}
                                        </span>
                                      </label>
                                      <button
                                        type="button"
                                        className="quiet intake-del-btn"
                                        onClick={() => {
                                          const next = [...form.experiences];
                                          next[idx] = { ...exp, pointOptional: "" };
                                          patch("experiences", next);
                                          setShowOptionalPoint((prev) => ({
                                            ...prev,
                                            [idx]: false,
                                          }));
                                        }}
                                      >
                                        <X size={13} aria-hidden="true" />
                                        <span>{t("Hapus opsional", "Remove optional")}</span>
                                      </button>
                                    </div>
                                    <textarea
                                      id={`exp-opt-${idx}`}
                                      rows={2}
                                      maxLength={500}
                                      aria-invalid={Boolean(fieldErrors[`exp-${idx}-pointOptional`])}
                                      value={exp.pointOptional}
                                      onChange={(e) => {
                                        const next = [...form.experiences];
                                        next[idx] = {
                                          ...exp,
                                          pointOptional: e.target.value,
                                        };
                                        patch("experiences", next);
                                      }}
                                      placeholder={t(
                                        "Contoh: Berkoordinasi dengan 4 divisi operasional agar jadwal kirim dokumen selalu tepat waktu.",
                                        "e.g. Coordinated across 4 operations teams to keep document delivery on schedule.",
                                      )}
                                    />
                                    {fieldErrors[`exp-${idx}-pointOptional`] && (
                                      <small className="intake-field-err">
                                        {fieldErrors[`exp-${idx}-pointOptional`]}
                                      </small>
                                    )}
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="intake-add-opt-btn"
                                    onClick={() =>
                                      setShowOptionalPoint((prev) => ({
                                        ...prev,
                                        [idx]: true,
                                      }))
                                    }
                                  >
                                    <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
                                    <span>
                                      {t(
                                        "Tambah 1 poin opsional (maks. 1 tambahan)",
                                        "Add 1 optional point (max 1 extra)",
                                      )}
                                    </span>
                                  </button>
                                )}
                              </div>

                              <label className="intake-field is-full">
                                <span>{t("Tools / software yang dipakai", "Tools used")}</span>
                                <input
                                  value={exp.tools}
                                  onChange={(e) => {
                                    const next = [...form.experiences];
                                    next[idx] = { ...exp, tools: e.target.value };
                                    patch("experiences", next);
                                  }}
                                  placeholder="Figma, Excel, Notion, Meta Business Suite"
                                />
                              </label>
                            </div>
                          </div>
                        );
                      })}
                    </section>

                    <section className="intake-group">
                      <div className="intake-group-head is-row">
                        <div>
                          <h2>{t("Proyek / Portofolio", "Projects & Portfolio")}</h2>
                          <p>{t("Opsional. Cocok untuk tugas kuliah, proyek klien, atau karya pribadi.", "Optional. Great for coursework, freelance work, or side projects.")}</p>
                        </div>
                        {form.projects.length < 8 && (
                          <button
                            type="button"
                            className="quiet intake-add-link"
                            onClick={() =>
                              patch("projects", [
                                ...form.projects,
                                { ...EMPTY_PROJECT },
                              ])
                            }
                          >
                            <Plus size={15} strokeWidth={2.2} aria-hidden="true" />
                            <span>{t("Tambah proyek", "Add project")}</span>
                          </button>
                        )}
                      </div>

                      <PhoneFold
                        label={t("Isi proyek", "Add a project")}
                        closeLabel={t("Tutup bagian ini", "Hide this part")}
                        filled={form.projects.length > 1 || form.projects.some((item) => Boolean(item.name || item.role || item.link || item.tools || item.description))}
                        forceOpen={Object.keys(fieldErrors).some((key) => key.startsWith("proj-"))}
                      >
                        {form.projects.map((proj, idx) => (
                          <div key={idx} className="intake-repeat-item">
                            <div className="intake-repeat-head">
                              <strong>{t(`Proyek ${idx + 1}`, `Project ${idx + 1}`)}</strong>
                              {form.projects.length > 1 && (
                                <button
                                  type="button"
                                  className="quiet intake-del-btn"
                                  onClick={() =>
                                    patch(
                                      "projects",
                                      form.projects.filter((_, i) => i !== idx),
                                    )
                                  }
                                >
                                  <Trash2 size={14} aria-hidden="true" />
                                  <span>{t("Hapus", "Remove")}</span>
                                </button>
                              )}
                            </div>
                            <div className="intake-grid">
                              <label className="intake-field">
                                <span>{t("Nama proyek", "Project name")}</span>
                                <input
                                  value={proj.name}
                                  onChange={(e) => {
                                    const next = [...form.projects];
                                    next[idx] = { ...proj, name: e.target.value };
                                    patch("projects", next);
                                  }}
                                  placeholder={t("Contoh: Aplikasi Kasir UMKM / Riset Pasar Kopi", "e.g. Cafe POS App / Market Research")}
                                />
                              </label>
                              <label className="intake-field">
                                <span>{t("Peran & waktu", "Role & date")}</span>
                                <input
                                  value={proj.role}
                                  onChange={(e) => {
                                    const next = [...form.projects];
                                    next[idx] = { ...proj, role: e.target.value };
                                    patch("projects", next);
                                  }}
                                  placeholder="Lead Designer, Okt 2025"
                                />
                              </label>
                              <label className="intake-field">
                                <span>{t("Link demo / GitHub / Behance", "Project link")}</span>
                                <input
                                  value={proj.link}
                                  onChange={(e) => {
                                    const next = [...form.projects];
                                    next[idx] = { ...proj, link: e.target.value };
                                    patch("projects", next);
                                  }}
                                  placeholder="https://github.com/... atau https://behance.net/..."
                                />
                              </label>
                              <label className="intake-field">
                                <span>{t("Tools / teknologi", "Tools / stack")}</span>
                                <input
                                  value={proj.tools}
                                  onChange={(e) => {
                                    const next = [...form.projects];
                                    next[idx] = { ...proj, tools: e.target.value };
                                    patch("projects", next);
                                  }}
                                  placeholder="Figma, Next.js, Excel, Canva"
                                />
                              </label>
                              <label className="intake-field is-full">
                                <span>{t("Ringkasan pengerjaan & hasil", "What you built & outcome")}</span>
                                <textarea
                                  rows={2}
                                  value={proj.description}
                                  onChange={(e) => {
                                    const next = [...form.projects];
                                    next[idx] = { ...proj, description: e.target.value };
                                    patch("projects", next);
                                  }}
                                  placeholder="Merancang 24 layar aplikasi pemesanan kelas, diuji ke 15 pengguna"
                                />
                              </label>
                            </div>
                          </div>
                        ))}
                      </PhoneFold>
                    </section>
                  </>
                )}

                {/* STEP 4: Organisasi, Duta, Prestasi & Publikasi */}
                {fillMode === "full" && step === 4 && (
                  <>
                    <section className="intake-group is-first">
                      <div className="intake-group-head is-row">
                        <div>
                          <h2>{t("Organisasi & Kepanitiaan", "Organizations & Volunteering")}</h2>
                          <p>{t("Semua bagian di langkah ini opsional. Lewati kalau tidak ada.", "Everything in this step is optional. Skip what you do not have.")}</p>
                        </div>
                        {form.organizations.length < 8 && (
                          <button
                            type="button"
                            className="quiet intake-add-link"
                            onClick={() =>
                              patch("organizations", [
                                ...form.organizations,
                                { ...EMPTY_ORGANIZATION },
                              ])
                            }
                          >
                            <Plus size={15} strokeWidth={2.2} aria-hidden="true" />
                            <span>{t("Tambah organisasi", "Add organization")}</span>
                          </button>
                        )}
                      </div>
                      {renderStepExampleToggle(4)}

                      <PhoneFold
                        label={t("Isi organisasi", "Add an organization")}
                        closeLabel={t("Tutup bagian ini", "Hide this part")}
                        filled={form.organizations.length > 1 || form.organizations.some((item) => Boolean(item.role || item.organization || item.duties))}
                      >
                        {form.organizations.map((org, idx) => (
                          <div key={idx} className="intake-repeat-item">
                            <div className="intake-repeat-head">
                              <strong>{t(`Organisasi ${idx + 1}`, `Organization ${idx + 1}`)}</strong>
                              {form.organizations.length > 1 && (
                                <button
                                  type="button"
                                  className="quiet intake-del-btn"
                                  onClick={() =>
                                    patch(
                                      "organizations",
                                      form.organizations.filter((_, i) => i !== idx),
                                    )
                                  }
                                >
                                  <Trash2 size={14} aria-hidden="true" />
                                  <span>{t("Hapus", "Remove")}</span>
                                </button>
                              )}
                            </div>
                            <div className="intake-grid">
                              <label className="intake-field">
                                <span>{t("Jabatan / divisi", "Role / division")}</span>
                                <input
                                  value={org.role}
                                  onChange={(e) => {
                                    const next = [...form.organizations];
                                    next[idx] = { ...org, role: e.target.value };
                                    patch("organizations", next);
                                  }}
                                  placeholder={t("Contoh: Koordinator Acara / Sekretaris", "e.g. Event Coordinator / Secretary")}
                                />
                              </label>
                              <label className="intake-field">
                                <span>{t("Nama organisasi & periode", "Organization & dates")}</span>
                                <input
                                  value={org.organization}
                                  onChange={(e) => {
                                    const next = [...form.organizations];
                                    next[idx] = { ...org, organization: e.target.value };
                                    patch("organizations", next);
                                  }}
                                  placeholder="BEM Fakultas Ekonomi, 2024 - 2025"
                                />
                              </label>
                              <label className="intake-field is-full">
                                <span>{t("Tanggung jawab & hasil", "Responsibilities & scale")}</span>
                                <textarea
                                  rows={2}
                                  value={org.duties}
                                  onChange={(e) => {
                                    const next = [...form.organizations];
                                    next[idx] = { ...org, duties: e.target.value };
                                    patch("organizations", next);
                                  }}
                                  placeholder={t("Contoh: Mengelola seminar nasional 350 peserta bersama 15 panitia dan 8 mitra sponsor.", "e.g. Organized a 350-attendee seminar with 15 crew members and 8 sponsors.")}
                                />
                              </label>
                            </div>
                          </div>
                        ))}
                      </PhoneFold>
                    </section>

                    <section className="intake-group">
                      <div className="intake-group-head">
                        <h2>{t("Program Duta, Asisten, atau Mentoring", "Ambassador, Assistant, or Mentoring")}</h2>
                      </div>
                      <PhoneFold
                        label={t("Isi program", "Add a program")}
                        closeLabel={t("Tutup bagian ini", "Hide this part")}
                        filled={Boolean(form.ambassadorProgram || form.ambassadorYearLink || form.ambassadorImpact)}
                      >
                        <div className="intake-grid">
                          <label className="intake-field">
                            <span>{t("Nama program & penyelenggara", "Program & organizer")}</span>
                            <input
                              value={form.ambassadorProgram}
                              onChange={(e) => patch("ambassadorProgram", e.target.value)}
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Tahun & link bukti", "Year & link")}</span>
                            <input
                              value={form.ambassadorYearLink}
                              onChange={(e) => patch("ambassadorYearLink", e.target.value)}
                            />
                          </label>
                          <label className="intake-field is-full">
                            <span>{t("Selektivitas & kontribusi", "Selection & contribution")}</span>
                            <textarea
                              rows={2}
                              value={form.ambassadorImpact}
                              onChange={(e) => patch("ambassadorImpact", e.target.value)}
                            />
                          </label>
                        </div>
                      </PhoneFold>
                    </section>

                    <section className="intake-group">
                      <div className="intake-group-head">
                        <h2>{t("Prestasi & Penghargaan", "Awards & Honors")}</h2>
                      </div>
                      <PhoneFold
                        label={t("Isi prestasi", "Add awards")}
                        closeLabel={t("Tutup bagian ini", "Hide this part")}
                        filled={Boolean(form.achievements)}
                      >
                        <label className="intake-field is-full">
                          <span>{t("Tulis peringkat, nama lomba, penyelenggara, dan tahun", "List rank, competition, organizer, and year")}</span>
                          <textarea
                            rows={3}
                            value={form.achievements}
                            onChange={(e) => patch("achievements", e.target.value)}
                            placeholder={"1. Juara 1 | UI/UX National Competition | Kemendikbud | Nov 2025\n2. ..."}
                          />
                        </label>
                      </PhoneFold>
                    </section>

                    <section className="intake-group">
                      <div className="intake-group-head">
                        <h2>{t("Publikasi / Karya Ilmiah / HKI", "Publications & Research")}</h2>
                      </div>
                      <PhoneFold
                        label={t("Isi publikasi", "Add publications")}
                        closeLabel={t("Tutup bagian ini", "Hide this part")}
                        filled={Boolean(form.publicationRole || form.publicationTitle || form.publicationVenue || form.publicationLink)}
                      >
                        <div className="intake-grid">
                          <label className="intake-field">
                            <span>{t("Peran", "Role")}</span>
                            <input
                              value={form.publicationRole}
                              onChange={(e) => patch("publicationRole", e.target.value)}
                              placeholder="Penulis utama / Pemegang HKI"
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Judul karya", "Title")}</span>
                            <input
                              value={form.publicationTitle}
                              onChange={(e) => patch("publicationTitle", e.target.value)}
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Jurnal / konferensi / penerbit", "Journal / publisher")}</span>
                            <input
                              value={form.publicationVenue}
                              onChange={(e) => patch("publicationVenue", e.target.value)}
                            />
                          </label>
                          <label className="intake-field">
                            <span>{t("Tahun & link DOI / Scholar", "Date & DOI / Scholar URL")}</span>
                            <input
                              value={form.publicationLink}
                              onChange={(e) => patch("publicationLink", e.target.value)}
                            />
                          </label>
                        </div>
                      </PhoneFold>
                    </section>
                  </>
                )}

                {/* STEP 5: Skills, Sertifikasi, Referensi */}
                {fillMode === "full" && step === 5 && (
                  <>
                    <section className="intake-group is-first">
                      <div className="intake-group-head">
                        <h2>{t("Keahlian & Bahasa", "Skills & Languages")}</h2>
                      </div>
                      {renderStepExampleToggle(5)}
                      <div className="intake-grid">
                        <label className="intake-field">
                          <span>{t("Keahlian inti (hard skills)", "Core hard skills")}</span>
                          <textarea
                            rows={2}
                            value={form.hardSkills}
                            onChange={(e) => patch("hardSkills", e.target.value)}
                            placeholder="Wireframing, laporan keuangan, digital ads"
                          />
                        </label>
                        <label className="intake-field">
                          <span>{t("Software / tools / bahasa pemrograman", "Software & tools")}</span>
                          <textarea
                            rows={2}
                            value={form.softwareTools}
                            onChange={(e) => patch("softwareTools", e.target.value)}
                            placeholder="Figma, Excel (Pivot, VLOOKUP), React, SQL"
                          />
                        </label>
                        <label className="intake-field">
                          <span>{t("Soft skills utama", "Key soft skills")}</span>
                          <input
                            value={form.softSkills}
                            onChange={(e) => patch("softSkills", e.target.value)}
                            placeholder="Problem solving, koordinasi lintas tim"
                          />
                        </label>
                        <label className="intake-field">
                          <span>{t("Bahasa & skor tes (jika ada)", "Languages & test scores")}</span>
                          <input
                            value={form.languages}
                            onChange={(e) => patch("languages", e.target.value)}
                            placeholder="Indonesia (Aktif), Inggris (TOEFL ITP 560)"
                          />
                        </label>
                      </div>
                    </section>

                    <section className="intake-group">
                      <div className="intake-group-head">
                        <h2>{t("Sertifikasi & Pelatihan", "Certifications & Training")}</h2>
                      </div>
                      <PhoneFold
                        label={t("Isi sertifikasi", "Add certifications")}
                        closeLabel={t("Tutup bagian ini", "Hide this part")}
                        filled={Boolean(form.certifications)}
                      >
                        <label className="intake-field is-full">
                          <span>{t("Nama sertifikat, penyelenggara, tahun, dan link kredensial", "Certificate name, issuer, year, and link")}</span>
                          <textarea
                            rows={3}
                            value={form.certifications}
                            onChange={(e) => patch("certifications", e.target.value)}
                            placeholder="1. Google UX Design Certificate | Coursera | 2025 | https://..."
                          />
                        </label>
                      </PhoneFold>
                    </section>

                    <section className="intake-group">
                      <div className="intake-group-head">
                        <h2>{t("Referensi", "References")}</h2>
                      </div>
                      <PhoneFold
                        label={t("Isi referensi", "Add references")}
                        closeLabel={t("Tutup bagian ini", "Hide this part")}
                        filled={Boolean(form.references)}
                      >
                        <label className="intake-field is-full">
                          <span>{t("Isi hanya jika diminta lowongan (Nama, jabatan, kontak)", "Only if requested by the employer (Name, role, contact)")}</span>
                          <input
                            value={form.references}
                            onChange={(e) => patch("references", e.target.value)}
                          />
                        </label>
                      </PhoneFold>
                    </section>
                  </>
                )}

                {/* Catatan & Lampiran (Quick Mode or Step 5) */}
                {!singlePage && (fillMode === "quick" || step === 5) && (
                  <section className="intake-group">
                    <div className="intake-group-head">
                      <h2>{t("Catatan & Lampiran", "Notes & Attachments")}</h2>
                    </div>
                    <div className="intake-grid">
                      <label className="intake-field is-full">
                        <span>{t("Catatan untuk penulis CV", "Notes for your CV writer")}</span>
                        <textarea
                          rows={2}
                          value={form.specialNotes}
                          onChange={(e) => patch("specialNotes", e.target.value)}
                          placeholder={t(
                            "Misal: tonjolkan magang terbaru, atau sebutkan bagian CV lama yang perlu diperbarui.",
                            "e.g. Highlight my latest internship, or note what needs updating from my old CV.",
                          )}
                        />
                      </label>
                      <label className="intake-field">
                        <span>{t("Kapan CV ini dibutuhkan?", "When do you need this CV?")}</span>
                        <input
                          value={form.deadline}
                          onChange={(e) => patch("deadline", e.target.value)}
                          placeholder={t("Misal: Besok sore / 2 hari lagi", "e.g. Tomorrow evening / in 2 days")}
                        />
                      </label>
                      <div className="intake-field is-full">
                        <span>{t("Berkas yang akan ikut kamu kirim di WhatsApp:", "Files you plan to send on WhatsApp:")}</span>
                        <div className="intake-check-list">
                          {ATTACHMENT_OPTIONS.map((opt) => (
                            <label key={opt} className="intake-check-row">
                              <input
                                type="checkbox"
                                checked={form.attachments.includes(opt)}
                                onChange={() => toggleAttachment(opt)}
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  </section>
                )}

                {/* Security Check (placed above sticky footer so mobile bottom bar stays slim) */}
                {showTurnstile && (
                  <div className="intake-security-box">
                    <span className="intake-security-label">
                      {t("Verifikasi keamanan sebelum kirim", "Security check before submitting")}
                    </span>
                    <TurnstileWidget
                      siteKey={turnstileSiteKey}
                      onToken={setTurnstileToken}
                      resetKey={turnstileResetKey}
                      className="intake-turnstile-box"
                      ariaLabel={t("Verifikasi keamanan", "Security verification")}
                    />
                  </div>
                )}

                {/* Navigation / Submit Footer */}
                <div className="intake-footer-bar">
                  {fillMode === "full" && step > 1 ? (
                    <button
                      type="button"
                      className="outline intake-back-btn"
                      onClick={() => {
                        setErrorMsg("");
                        setStep((s) => Math.max(1, s - 1));
                        scrollToFormTop();
                      }}
                    >
                      <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
                      <span>{t("Kembali", "Back")}</span>
                    </button>
                  ) : (
                    <span className="intake-step-meta">
                      {fillMode === "quick"
                        ? t("Cukup 1 halaman", "Just 1 page")
                        : t(`Langkah ${step} dari 5`, `Step ${step} of 5`)}
                    </span>
                  )}

                  {fillMode === "full" && step < 5 ? (
                    <button
                      key="btn-next-step"
                      type="button"
                      className="btn-tactile intake-primary-btn"
                      onClick={goNextStep}
                    >
                      <span>
                        {t(
                          `Lanjut: ${FULL_STEPS[step].id}`,
                          `Next: ${FULL_STEPS[step].en}`,
                        )}
                      </span>
                      <ArrowRight size={16} strokeWidth={2.2} aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      key="btn-submit-intake"
                      type="submit"
                      className="btn-tactile intake-primary-btn"
                      disabled={busy || (Boolean(turnstileSiteKey) && !turnstileToken)}
                    >
                      <Check size={16} strokeWidth={2.4} aria-hidden="true" />
                      <span>
                        {busy
                          ? t("Mengirim pesanan...", "Sending order...")
                          : t("Kirim Pesanan", "Send Order")}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Right Sticky Order Summary Rail (Single clean surface, zero nested boxes) */}
              <aside
                className="intake-summary-rail"
                aria-label={t("Ringkasan pesanan", "Order summary")}
              >
                <div className="intake-summary-block intake-desktop-only">
                  <label className="intake-field">
                    <span>{t("Paket layanan *", "Service package *")}</span>
                    <select
                      value={form.serviceProduct}
                      onChange={(e) => changeProduct(e.target.value as CvIntakeData["serviceProduct"])}
                    >
                      <option value="cv">
                        {t("CV PDF ATS · Mulai", "CV PDF · From")} {fmtRp(servicePrices.cv)}
                      </option>
                      <option value="bundle">
                        {t("CV + Lamaran · Mulai", "CV + Letter · From")} {fmtRp(servicePrices.bundle)}
                      </option>
                      <option value="review">
                        {t("Review CV · Mulai", "CV Review · From")} {fmtRp(servicePrices.review)}
                      </option>
                      <option value="linkedin">
                        {t("LinkedIn · Mulai", "LinkedIn · From")} {fmtRp(servicePrices.linkedin)}
                      </option>
                    </select>
                  </label>
                </div>

                <div className="intake-summary-block intake-price-display intake-desktop-only">
                  <div className="intake-price-line">
                    <span>{t("Estimasi mulai dari", "Starting from")}</span>
                    <div className="intake-price-nums">
                      {appliedVoucher && appliedVoucher.discountAmount > 0 && (
                        <span className="intake-price-strike">
                          {fmtRp(basePrice)}
                        </span>
                      )}
                      <strong>{fmtRp(effectiveTotal)}</strong>
                    </div>
                  </div>
                  <p className="intake-price-note">
                    {t(
                      "Harga final disesuaikan kebutuhan saat konfirmasi WhatsApp.",
                      "Final quote is confirmed on WhatsApp based on scope.",
                    )}
                  </p>
                  {appliedVoucher && appliedVoucher.discountAmount > 0 && (
                    <p className="intake-voucher-ok" role="status">
                      <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                      <span>
                        {appliedVoucher.code} · {t("Hemat", "Save")}{" "}
                        {fmtRp(appliedVoucher.discountAmount)}
                      </span>
                    </p>
                  )}
                </div>

                <div className="intake-summary-block intake-desktop-only">
                  <label className="intake-field">
                    <span>{t("Kode voucher", "Voucher code")}</span>
                    <div className="intake-voucher-inline">
                      <input
                        type="text"
                        value={voucherInput}
                        onChange={(e) => {
                          setVoucherInput(e.target.value.toUpperCase());
                          setVoucherError("");
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void applyVoucherCode();
                          }
                        }}
                        placeholder="FRESHGRAD"
                        aria-label={t("Kode voucher promo", "Promo voucher code")}
                      />
                      {appliedVoucher ? (
                        <button
                          type="button"
                          className="outline intake-voucher-btn"
                          onClick={clearVoucher}
                          aria-label={t("Hapus voucher", "Remove voucher")}
                        >
                          <X size={15} strokeWidth={2.2} aria-hidden="true" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="outline intake-voucher-btn"
                          disabled={voucherBusy || !voucherInput.trim()}
                          onClick={() => void applyVoucherCode()}
                        >
                          {voucherBusy ? "..." : t("Pakai", "Apply")}
                        </button>
                      )}
                    </div>
                  </label>
                  {voucherError && (
                    <p className="intake-voucher-err" role="alert">
                      {voucherError}
                    </p>
                  )}
                </div>

                <div className="intake-summary-block intake-summary-steps">
                  <h3>{t("Alur setelah kirim", "What happens next")}</h3>
                  <ol>
                    <li>
                      {t(
                        "Kamu langsung dapat Kode Lacak pesanan.",
                        "You get a live Tracking Code immediately.",
                      )}
                    </li>
                    <li>
                      {t(
                        "Lanjut konfirmasi & bayar di WhatsApp (QRIS / Transfer).",
                        "Confirm and pay on WhatsApp (QRIS / Transfer).",
                      )}
                    </li>
                    <li>
                      {t(
                        `Estimasi selesai ${serviceEstimate}, pantau progres di /track.`,
                        `Ready in ${serviceEstimate}, track anytime at /track.`,
                      )}
                    </li>
                  </ol>
                </div>

                <div className="intake-summary-foot">
                  <button
                    type="button"
                    className="quiet intake-reset-btn"
                    onClick={resetDraft}
                  >
                    <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
                    <span>{t("Kosongkan draf", "Clear draft")}</span>
                  </button>
                </div>
              </aside>
            </form>
          )}
        </div>
      </section>
    </PublicPageShell>
  );
}
