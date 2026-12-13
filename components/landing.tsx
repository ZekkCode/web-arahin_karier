"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import {
  ArrowDownRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  Eye,
  FileText,
  Globe,
  Layers,
  Maximize2,
  Minimize2,
  X,
} from "lucide-react";
import {
  EMPTY_PUBLIC_IMPACT,
  type PublicImpactSummary,
} from "@/lib/impact";
import {
  createIntentToken,
  type PendingIntent,
  type ServiceProduct,
} from "@/lib/intent";
import {
  defaultTemplates,
  sample,
  tr,
  word,
  type DocumentData,
  type Locale,
} from "@/lib/model";
import {
  DEFAULT_PUBLIC_CMS,
  type PublicCmsData,
} from "@/lib/cms";
import {
  CAREER_SERVICE_PACKAGES,
  DEFAULT_SERVICE_CONFIG,
  formatCareerServicePrice,
  formatHeroStartingPrice,
  formatRupiahCompact,
  formatServicePackagePrice,
  type CareerServiceId,
  type ServiceCatalogConfig,
} from "@/lib/service-config";
import {
  FreeCraftIcon,
  GitHubIcon,
  LinkedInIcon,
  Notice,
  Paper,
  WhatsAppIcon,
} from "./common";
import { LandingMotion, useLandingMotion } from "./landing-motion";
import type { TourStep } from "./guided-tour";

const GuidedTour = dynamic(
  () => import("./guided-tour").then((mod) => ({ default: mod.GuidedTour })),
  { ssr: false },
);

const LANDING_TOUR_STEPS: readonly TourStep[] = [
  {
    id: "landing-cta",
    selector: ".hero-cta-dock",
    badge: ["Langkah 1", "Step 1"],
    title: [
      "Pilih Jalur: Buat Sendiri atau Terima Beres",
      "Pick Your Path: DIY Editor or Done-For-You",
    ],
    body: [
      "Mau susun mandiri gratis? Klik Buat CV sendiri (dapat 2 ekspor PDF gratis). Ingin langsung terima beres dalam 1-2 hari? Pilih Pesan jasa CV.",
      "Want to build it yourself for free? Click Build my own CV (2 free PDF exports). Prefer hands-free drafting? Choose Order CV service.",
    ],
  },
  {
    id: "landing-templates",
    selector: "#template",
    badge: ["Langkah 2", "Step 2"],
    title: ["Cek Standar Template ATS Asli", "Preview Clean ATS Templates"],
    body: [
      "Lihat langsung 3 format CV ATS satu kolom yang disukai HRD Indonesia maupun global. Teks bisa diseleksi mesin, tanpa grafik berisik.",
      "Inspect 3 single-column ATS templates trusted by recruiters. Clean selectable typography with zero cluttered graphics.",
    ],
    ctaLabel: ["Lihat Semua Template", "Explore All Templates"],
    ctaHref: "/templates",
  },
  {
    id: "landing-services",
    selector: "#services",
    badge: ["Langkah 3", "Step 3"],
    title: [
      "Isi Form Data CV (A-N) & Pakai Voucher",
      "Submit CV Intake (A-N) & Apply Vouchers",
    ],
    body: [
      "Untuk Jasa CV, cukup isi Form Data CV online (draf otomatis tersimpan) atau kirim catatan via WhatsApp. Estimasi biaya dan kode voucher langsung tampil live.",
      "For CV Services, complete our auto-saving online intake form or send notes on WhatsApp. Live price estimates and promo vouchers apply instantly.",
    ],
    ctaLabel: ["Buka Form Data CV (A-N)", "Open CV Intake Form (A-N)"],
    ctaHref: "/order-form",
  },
  {
    id: "landing-track",
    selector: ".closing-band",
    badge: ["Langkah 4", "Step 4"],
    title: [
      "Pantau Progres Pesanan Tanpa Login",
      "Track Order Progress Anytime",
    ],
    body: [
      "Setiap pesanan Jasa CV langsung mendapat Kode Lacak (misal AK-2026-001) yang bisa dipantau real-time di halaman Lacak Order tanpa perlu bikin akun.",
      "Every CV Service order receives a live Tracking Code (e.g. AK-2026-001) you can check anytime on Track Order without signing in.",
    ],
    ctaLabel: ["Coba Halaman Lacak Order", "Open Track Order"],
    ctaHref: "/track",
  },
];

const WhatsAppOrderModal = dynamic(
  () =>
    import("./whatsapp-order-modal").then((mod) => ({
      default: mod.WhatsAppOrderModal,
    })),
  { ssr: false },
);

const PromoPopup = dynamic(
  () =>
    import("./promo-popup").then((mod) => ({
      default: mod.PromoPopup,
    })),
  { ssr: false },
);

gsap.registerPlugin(ScrollTrigger, useGSAP);

type CompanyMarqueeItem = {
  name: string;
  logo: string;
  width: number;
  height: number;
  tall?: boolean;
};

const companyMarqueeTop: readonly CompanyMarqueeItem[] = [
  { name: "Pertamina", logo: "/assets/logos/pertamina.svg", width: 136, height: 32 },
  { name: "Bank Mandiri", logo: "/assets/logos/mandiri.svg", width: 112, height: 32 },
  { name: "Telkom Indonesia", logo: "/assets/logos/telkom.svg", width: 76, height: 42, tall: true },
  { name: "BCA", logo: "/assets/logos/bca.svg", width: 98, height: 31 },
  { name: "BRI", logo: "/assets/logos/bri.svg", width: 88, height: 33 },
  { name: "Astra International", logo: "/assets/logos/astra.svg", width: 164, height: 25 },
  { name: "Bank BNI", logo: "/assets/logos/bni.svg", width: 102, height: 30 },
  { name: "PLN", logo: "/assets/logos/pln.svg", width: 92, height: 33 },
];

const companyMarqueeBottom: readonly CompanyMarqueeItem[] = [
  { name: "Shopee", logo: "/assets/logos/shopee.svg", width: 104, height: 33 },
  { name: "Gojek", logo: "/assets/logos/gojek.svg", width: 116, height: 27 },
  { name: "Tokopedia", logo: "/assets/logos/tokopedia.svg", width: 132, height: 29 },
  { name: "Traveloka", logo: "/assets/logos/traveloka.webp", width: 136, height: 30 },
  { name: "Unilever Indonesia", logo: "/assets/logos/unilever.svg", width: 38, height: 42, tall: true },
  { name: "Grab Indonesia", logo: "/assets/logos/grab.svg", width: 86, height: 31 },
  { name: "Garuda Indonesia", logo: "/assets/logos/garuda.svg", width: 162, height: 30 },
  { name: "Bank BSI", logo: "/assets/logos/bsi.svg", width: 118, height: 33 },
];

type TestimonialItem = {
  id: string;
  initials: string;
  name: string;
  role: readonly [string, string];
  service: readonly [string, string];
  quote: readonly [string, string];
  channel: "wa" | "editor";
};

const applicantTestimonials: readonly TestimonialItem[] = [
  {
    id: "putri-k",
    initials: "PK",
    name: "Put**** K***",
    role: ["Fresh Graduate Manajemen", "Management Fresh Graduate"],
    service: ["Jasa CV + Surat Lamaran", "CV + Cover Letter"],
    quote: [
      "Kemarin sempat bingung mau masukin pengalaman organisasi dari mana. Kirim catatan seadanya lewat WA, hasilnya langsung rapi satu halaman dan enak dibaca. Minggu depannya alhamdulillah dapat panggilan psikotes.",
      "I had no idea how to organize my campus activities. Sent rough notes over WhatsApp, got a crisp one-page ATS CV back, and received a screening test invite the next week.",
    ],
    channel: "wa",
  },
  {
    id: "rizky-a",
    initials: "RA",
    name: "Riz** A******",
    role: ["Staff Administrasi, Surabaya", "Admin Staff, Surabaya"],
    service: ["Jasa CV PDF", "CV PDF Service"],
    quote: [
      "Sebelumnya pakai desain banyak kolom, kirim ke puluhan loker jarang ada balasan. Setelah dirapikan jadi format ATS di sini, minggu ini dua perusahaan langsung kontak buat interview HR.",
      "My old multi-column layout barely got replies. After switching to a clean ATS format here, two companies reached out for HR interviews in the same week.",
    ],
    channel: "wa",
  },
  {
    id: "nadia-p",
    initials: "NP",
    name: "Nad** P******",
    role: ["Mahasiswa Semester 7", "Final-Year Student"],
    service: ["Editor CV Gratis", "Free CV Editor"],
    quote: [
      "Enaknya bikin sendiri di editornya nggak perlu pusing ngatur margin Word yang suka geser. Pakai Starter ATS, 20 menit beres buat daftar magang, ekspor PDF-nya juga bersih tanpa watermark.",
      "Building my CV in the editor saved me from fighting broken Word margins. Used Starter ATS, finished my internship CV in 20 minutes, and exported a clean watermark-free PDF.",
    ],
    channel: "editor",
  },
  {
    id: "dimas-w",
    initials: "DW",
    name: "Dim** W******",
    role: ["Junior Web Developer, Sidoarjo", "Junior Web Developer, Sidoarjo"],
    service: ["Review & Bedah CV", "ATS CV Review"],
    quote: [
      "Baru sadar dari hasil bedah CV kalau deskripsi proyek saya sebelumnya terlalu panjang tapi belum kelihatan hasilnya. Setelah direvisi poin-poinnya sesuai catatan, HR jadi lebih gampang nangkep kontribusinya.",
      "The review showed that my project bullets were wordy without clear outcomes. Tightening them made my contributions much easier for recruiters to scan.",
    ],
    channel: "wa",
  },
  {
    id: "aulia-r",
    initials: "AR",
    name: "Aul** R******",
    role: ["Kandidat MT BUMN, Malang", "MT Candidate, Malang"],
    service: ["Jasa CV + Surat Lamaran", "CV + Cover Letter"],
    quote: [
      "Pesan sepaket sama surat lamaran dan draf email HRD biar nggak salah bahasa pas kirim berkas. Cepat responnya, formatnya rapi, tinggal ganti nama posisi saja tiap melamar.",
      "Ordered the CV, cover letter, and HR email bundle so my tone stayed professional. Fast turnaround, neat formatting, and simple to adapt for each opening.",
    ],
    channel: "wa",
  },
  {
    id: "bagas-s",
    initials: "BS",
    name: "Bag** S******",
    role: ["Quality Control, Gresik", "Quality Control, Gresik"],
    service: ["Rebranding LinkedIn", "LinkedIn Makeover"],
    quote: [
      "Headline dan bagian Tentang di LinkedIn sebelumnya masih kosong banget. Setelah dirapikan pakai kata kunci bidang manufaktur, beberapa rekruter mulai lihat profil dan ada yang chat nawarin posisi.",
      "My LinkedIn headline and About section were practically empty before. After updating them with manufacturing keywords, recruiters started viewing my profile and messaging about roles.",
    ],
    channel: "wa",
  },
];

type ServiceVisualSpec = {
  src: string;
  tab: readonly [string, string];
  alt: readonly [string, string];
};

const serviceVisualMap: Record<CareerServiceId, ServiceVisualSpec> = {
  cv: {
    src: "/assets/service-preview-cv.webp",
    tab: ["CV PDF", "CV PDF"],
    alt: [
      "Ilustrasi paket jasa CV PDF ATS A4 siap kirim dengan map hijau",
      "Illustration of an ATS-ready A4 CV PDF service with an emerald folder",
    ],
  },
  bundle: {
    src: "/assets/service-preview-bundle.webp",
    tab: ["CV + Surat", "CV + Letter"],
    alt: [
      "Ilustrasi paket lengkap CV ATS, surat lamaran, dan draf email HRD",
      "Illustration of the complete ATS CV, cover letter, and HR email bundle",
    ],
  },
  review: {
    src: "/assets/service-preview-review.webp",
    tab: ["Review CV", "CV Review"],
    alt: [
      "Ilustrasi layanan review dan bedah CV ATS dengan kaca pembesar dan sorotan perbaikan",
      "Illustration of the ATS CV review and audit service with inspection highlights",
    ],
  },
  linkedin: {
    src: "/assets/service-preview-linkedin.webp",
    tab: ["LinkedIn", "LinkedIn"],
    alt: [
      "Ilustrasi layanan rebranding profil LinkedIn dengan headline dan pertumbuhan karier",
      "Illustration of the LinkedIn profile makeover and career visibility service",
    ],
  },
};

type FooterGridCell = {
  col: number;
  row: number;
  alpha: number;
  warm: boolean;
};

const FOOTER_GRID_SIZE = 48;

function FooterHoverGrid({
  footerRef,
}: {
  footerRef: React.RefObject<HTMLElement | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const footer = footerRef.current;
    const canvas = canvasRef.current;
    if (!footer || !canvas) return;
    if (
      typeof window !== "undefined" &&
      (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        !window.matchMedia("(pointer: fine)").matches)
    ) {
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const cells = new Map<string, FooterGridCell>();
    let rafId = 0;
    let width = 0;
    let height = 0;
    let lastKey = "";

    const syncSize = () => {
      const rect = footer.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      let anyAlive = false;

      for (const [key, cell] of cells.entries()) {
        cell.alpha -= 0.024;
        if (cell.alpha <= 0.01) {
          cells.delete(key);
          continue;
        }
        anyAlive = true;
        const x = cell.col * FOOTER_GRID_SIZE;
        const y = cell.row * FOOTER_GRID_SIZE;
        const fillAlpha = (cell.warm ? 0.16 : 0.09) * cell.alpha;
        const strokeAlpha = (cell.warm ? 0.42 : 0.28) * cell.alpha;

        ctx.fillStyle = cell.warm
          ? `rgba(250, 204, 21, ${fillAlpha.toFixed(3)})`
          : `rgba(5, 122, 85, ${fillAlpha.toFixed(3)})`;
        ctx.fillRect(x + 0.5, y + 0.5, FOOTER_GRID_SIZE - 1, FOOTER_GRID_SIZE - 1);

        ctx.strokeStyle = cell.warm
          ? `rgba(234, 179, 8, ${strokeAlpha.toFixed(3)})`
          : `rgba(5, 122, 85, ${strokeAlpha.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, FOOTER_GRID_SIZE - 1, FOOTER_GRID_SIZE - 1);
      }

      if (anyAlive) {
        rafId = window.requestAnimationFrame(draw);
      } else {
        rafId = 0;
      }
    };

    const ensureLoop = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const activateCell = (col: number, row: number, intensity: number) => {
      if (col < 0 || row < 0) return;
      const key = `${col}:${row}`;
      const existing = cells.get(key);
      const warm = (col + row) % 3 === 0;
      if (existing) {
        existing.alpha = Math.max(existing.alpha, intensity);
      } else {
        cells.set(key, { col, row, alpha: intensity, warm });
      }
      ensureLoop();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const rect = footer.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) return;
      const col = Math.floor(x / FOOTER_GRID_SIZE);
      const row = Math.floor(y / FOOTER_GRID_SIZE);
      const key = `${col}:${row}`;
      activateCell(col, row, 1);
      if (key !== lastKey) {
        lastKey = key;
        activateCell(col + 1, row, 0.32);
        activateCell(col, row - 1, 0.28);
      }
    };

    const onPointerLeave = () => {
      lastKey = "";
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(footer);
    footer.addEventListener("pointermove", onPointerMove, { passive: true });
    footer.addEventListener("pointerleave", onPointerLeave, { passive: true });

    return () => {
      ro.disconnect();
      footer.removeEventListener("pointermove", onPointerMove);
      footer.removeEventListener("pointerleave", onPointerLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [footerRef]);

  return (
    <canvas
      ref={canvasRef}
      className="footer-hover-grid"
      aria-hidden="true"
    />
  );
}

function handleSpotlightMove(event: ReactPointerEvent<HTMLElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--mx", `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty("--my", `${event.clientY - rect.top}px`);
}

function buildLandingSample(
  lang: Locale,
  templateIndex: number,
): DocumentData {
  const tpl = defaultTemplates[templateIndex] ?? defaultTemplates[0];
  if (lang === "en") {
    return {
      ...sample,
      language: "en",
      target: "Product Designer",
      template: tpl,
      profile: {
        ...sample.profile,
        name: "Nadia Pratama",
        email: "nadia.pratama@example.com",
        phone: "+62 812-3456-7890",
        location: "Surabaya, Indonesia",
        items: {
          links: [
            {
              title: "Portfolio",
              detail: "",
              body: "https://example.com/nadia",
              visible: true,
            },
          ],
          summary: [
            {
              title: "",
              detail: "",
              body: "Product designer working on web and mobile flows for education tools and local businesses.",
              visible: true,
            },
          ],
          experience: [
            {
              title: "Product Design Intern",
              detail: "Reka Studio, Feb 2025 - Jan 2026",
              body: "• Reworked participant sign-up screens and tested clickable prototypes with 8 users.\n• Built reusable Figma components and handoff notes with two frontend engineers.",
              visible: true,
            },
          ],
          education: [
            {
              title: "Example University Surabaya",
              detail: "B.A. Visual Communication Design, 2022 - 2026",
              body: "",
              visible: true,
            },
          ],
          projects: [
            {
              title: "Evening Classes (Course Booking Web App)",
              detail: "https://example.com/evening-classes",
              body: "• Designed class schedules, seat selection, and mobile checkout confirmation screens.",
              visible: true,
            },
          ],
          skills: [
            {
              title: "Design & Research",
              detail: "",
              body: "Figma, Wireframing, Prototyping, Usability Testing, Design Systems.",
              visible: true,
            },
          ],
        },
      },
    };
  }
  return {
    ...sample,
    language: "id",
    target: "Product Designer",
    template: tpl,
    profile: {
      ...sample.profile,
      name: "Nadia Pratama",
      email: "nadia.pratama@example.com",
      phone: "0812-3456-7890",
      location: "Surabaya, Indonesia",
      items: {
        links: [
          {
            title: "Portofolio",
            detail: "",
            body: "https://example.com/nadia",
            visible: true,
          },
        ],
        summary: [
          {
            title: "",
            detail: "",
            body: "Desainer produk yang menangani alur aplikasi web dan mobile untuk kelas belajar serta usaha kecil.",
            visible: true,
          },
        ],
        experience: [
          {
            title: "Product Design Intern",
            detail: "Studio Reka, Feb 2025 - Jan 2026",
            body: "• Merombak alur pendaftaran peserta dan menguji prototipe klik bersama 8 pengguna.\n• Menyusun komponen Figma dan catatan serah terima bersama dua developer frontend.",
            visible: true,
          },
        ],
        education: [
          {
            title: "Universitas Contoh Surabaya",
            detail: "S1 Desain Komunikasi Visual, 2022 - 2026",
            body: "",
            visible: true,
          },
        ],
        projects: [
          {
            title: "Kelas Sore (Aplikasi Pemesanan Kelas)",
            detail: "https://example.com/kelas-sore",
            body: "• Membuat tampilan jadwal, pemilihan kelas, dan halaman konfirmasi bayar untuk layar HP.",
            visible: true,
          },
        ],
        skills: [
          {
            title: "Desain & Riset",
            detail: "",
            body: "Figma, Wireframing, Prototyping, Usability Testing, Sistem Desain.",
            visible: true,
          },
        ],
      },
    },
  };
}

function buildLandingSampleLetter(lang: Locale): DocumentData {
  const base = buildLandingSample(lang, 2);
  if (lang === "en") {
    return {
      ...base,
      kind: "letter",
      title: "Cover Letter Sample",
      letter: {
        recipient: "Hiring Team",
        company: "PT Contoh Karya Digital, Surabaya",
        opening: "Dear Hiring Team,",
        body: "I am writing to apply for the Product Designer position at PT Contoh Karya Digital. During my Product Design internship at Reka Studio, I reworked participant onboarding flows, tested interactive prototypes with 8 users, and built reusable Figma components with two frontend engineers.\n\nIn my recent Evening Classes booking web app project, I designed class schedules, seat selection, and mobile checkout confirmation screens focused on clarity and speed. I would welcome the opportunity to bring this practical research and interface craft to your product team.",
        closing:
          "Thank you for your time and consideration. I look forward to discussing how I can contribute.",
        signature: "Sincerely,\nNadia Pratama",
      },
    };
  }
  return {
    ...base,
    kind: "letter",
    title: "Contoh Surat Lamaran",
    letter: {
      recipient: "Yth. Tim Rekrutmen",
      company: "PT Contoh Karya Digital, Surabaya",
      opening: "Dengan hormat,",
      body: "Saya bermaksud melamar posisi Product Designer di PT Contoh Karya Digital. Selama menjalani magang Product Design di Studio Reka, saya merombak alur pendaftaran peserta, menguji prototipe klik bersama 8 pengguna, serta menyusun komponen Figma dan catatan serah terima bersama dua developer frontend.\n\nPada proyek aplikasi web Kelas Sore, saya merancang tampilan jadwal, pemilihan kelas, dan halaman konfirmasi bayar untuk layar HP dengan fokus pada kemudahan baca. Saya siap membawa pengalaman riset dan perancangan antarmuka tersebut untuk membantu tim produk Anda.",
      closing:
        "Terima kasih atas waktu dan perhatian Bapak/Ibu. Saya berharap dapat berdiskusi lebih lanjut pada tahap wawancara.",
      signature: "Hormat saya,\nNadia Pratama",
    },
  };
}

function LandingContent({
  lang,
  status,
  signedIn,
  serviceConfig,
  impact,
  cms,
  onIntent,
}: {
  lang: Locale;
  status?: string;
  signedIn?: boolean;
  serviceConfig: ServiceCatalogConfig;
  impact: PublicImpactSummary;
  cms: PublicCmsData;
  onIntent: (intent: PendingIntent, trigger?: HTMLElement | null) => void;
}) {
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [workflowMode, setWorkflowMode] = useState<"self" | "service">("self");
  const [featuredService, setFeaturedService] =
    useState<CareerServiceId>("bundle");
  const [sampleModal, setSampleModal] = useState<ServiceProduct | null>(null);
  const [sampleTab, setSampleTab] = useState<"cv" | "letter">("cv");
  const [waModalState, setWaModalState] = useState<{
    product: CareerServiceId;
    seq: number;
  } | null>(null);
  const [promoReady, setPromoReady] = useState(false);

  const mainRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const previewRef = useRef<HTMLElement>(null);
  const workflowRef = useRef<HTMLElement>(null);
  const serviceRef = useRef<HTMLElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const firstTemplateBtn = useRef<HTMLButtonElement>(null);
  const sampleTriggerRef = useRef<HTMLElement | null>(null);
  const sampleCloseBtnRef = useRef<HTMLButtonElement>(null);
  const waTriggerRef = useRef<HTMLElement | null>(null);

  const { scrollToTarget, refreshTriggers } = useLandingMotion();

  const t = (id: string, en: string) => tr(lang, id, en);
  const brand = "Arahin Karier";
  const publishedPromos = cms.promoPopups.filter((item) => item.published);
  const currentTemplate = defaultTemplates[index] ?? defaultTemplates[0];

  // Defer PromoPopup JS chunk download until the user has settled on the page
  useEffect(() => {
    if (publishedPromos.length === 0) return;
    let idleId: number | null = null;
    const timer = window.setTimeout(() => {
      if ("requestIdleCallback" in window) {
        idleId = window.requestIdleCallback(() => setPromoReady(true), {
          timeout: 2000,
        });
      } else {
        setPromoReady(true);
      }
    }, 4500);
    return () => {
      window.clearTimeout(timer);
      if (idleId !== null && "cancelIdleCallback" in window) {
        window.cancelIdleCallback(idleId);
      }
    };
  }, [publishedPromos.length]);

  const openWaModal = (
    product: CareerServiceId,
    trigger?: HTMLElement | null,
  ) => {
    if (trigger) waTriggerRef.current = trigger;
    setWaModalState((prev) => ({ product, seq: (prev?.seq ?? 0) + 1 }));
  };

  const closeWaModal = () => {
    setWaModalState(null);
    requestAnimationFrame(() => {
      waTriggerRef.current?.focus();
    });
  };

  const closeSampleModal = (restoreFocus = true) => {
    setSampleModal(null);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        sampleTriggerRef.current?.focus();
      });
    }
  };

  useEffect(() => {
    if (!sampleModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => {
      sampleCloseBtnRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeSampleModal(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [sampleModal]);

  // Refresh ScrollTrigger measurements when preview expands or language changes height (skip initial mount)
  const motionMountedRef = useRef(false);
  useEffect(() => {
    if (!motionMountedRef.current) {
      motionMountedRef.current = true;
      return;
    }
    refreshTriggers();
  }, [expanded, lang, index, workflowMode, refreshTriggers]);

  // Global landing scroll progress ruler + multi-section GSAP parallax depth
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          ".scroll-progress-fill",
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: "none",
            scrollTrigger: {
              trigger: mainRef.current,
              start: "top top",
              end: "bottom bottom",
              scrub: true,
            },
          },
        );
      });

      mm.add(
        "(prefers-reduced-motion: no-preference) and (min-width: 961px)",
        () => {
          if (workflowRef.current) {
            gsap.fromTo(
              ".workflow-visual-card",
              { y: 22 },
              {
                y: -18,
                ease: "none",
                scrollTrigger: {
                  trigger: workflowRef.current,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: true,
                },
              },
            );
          }
        },
      );
    },
    { scope: mainRef },
  );

  // 1. Hero cutting-mat studio parallax scope (multi-layer depth; zero scale on hero-photo-img)
  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(
        "(prefers-reduced-motion: no-preference) and (min-width: 961px)",
        () => {
          gsap.from(".hero-anim", {
            y: 18,
            opacity: 0,
            duration: 0.62,
            stagger: 0.08,
            ease: "power3.out",
            clearProps: "transform,opacity",
          });

          gsap.fromTo(
            ".hero-duo-stage",
            { y: 0 },
            {
              y: 26,
              ease: "none",
              scrollTrigger: {
                trigger: heroRef.current,
                start: "top top",
                end: "bottom top",
                scrub: true,
              },
            },
          );

          gsap.fromTo(
            ".hero-grid-layer",
            { y: -18 },
            {
              y: 34,
              ease: "none",
              scrollTrigger: {
                trigger: heroRef.current,
                start: "top top",
                end: "bottom top",
                scrub: true,
              },
            },
          );

          gsap.fromTo(
            ".hero-prop-laptop",
            { y: 0, rotate: -4 },
            {
              y: -42,
              rotate: 5,
              ease: "none",
              scrollTrigger: {
                trigger: heroRef.current,
                start: "top top",
                end: "bottom top",
                scrub: true,
              },
            },
          );

          gsap.fromTo(
            ".hero-prop-folder",
            { y: 0, rotate: 5 },
            {
              y: -54,
              rotate: -4,
              ease: "none",
              scrollTrigger: {
                trigger: heroRef.current,
                start: "top top",
                end: "bottom top",
                scrub: true,
              },
            },
          );
        },
      );

      mm.add(
        "(prefers-reduced-motion: no-preference) and (max-width: 960px)",
        () => {
          gsap.fromTo(
            ".hero-duo-stage",
            { y: 0 },
            {
              y: 10,
              ease: "none",
              scrollTrigger: {
                trigger: ".hero-media-frame",
                start: "top 65%",
                end: "bottom top",
                scrub: true,
              },
            },
          );
        },
      );
    },
    { scope: heroRef },
  );

  // 2. Template gallery gentle reveal parallax scope
  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(
        "(prefers-reduced-motion: no-preference) and (min-width: 768px)",
        () => {
          gsap.fromTo(
            ".template-gallery-grid",
            { y: 20 },
            {
              y: 0,
              ease: "none",
              scrollTrigger: {
                trigger: previewRef.current,
                start: "top bottom",
                end: "top 32%",
                scrub: true,
              },
            },
          );
        },
      );

      mm.add(
        "(prefers-reduced-motion: no-preference) and (max-width: 767px)",
        () => {
          gsap.fromTo(
            ".template-gallery-grid",
            { y: 8 },
            {
              y: 0,
              ease: "none",
              scrollTrigger: {
                trigger: previewRef.current,
                start: "top bottom",
                end: "top 40%",
                scrub: true,
              },
            },
          );
        },
      );
    },
    { scope: previewRef },
  );

  // 3. Banner Jasa CV subtle visual parallax scope
  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(
        "(prefers-reduced-motion: no-preference) and (min-width: 768px)",
        () => {
          gsap.fromTo(
            ".service-banner-img",
            { y: -6 },
            {
              y: 6,
              ease: "none",
              scrollTrigger: {
                trigger: serviceRef.current,
                start: "top bottom",
                end: "bottom top",
                scrub: true,
              },
            },
          );
        },
      );

      mm.add(
        "(prefers-reduced-motion: no-preference) and (max-width: 767px)",
        () => {
          gsap.fromTo(
            ".service-banner-img",
            { y: -4 },
            {
              y: 4,
              ease: "none",
              scrollTrigger: {
                trigger: ".service-banner-media",
                start: "top bottom",
                end: "bottom top",
                scrub: true,
              },
            },
          );
        },
      );
    },
    { scope: serviceRef },
  );

  function jumpToSection(id: "template" | "services") {
    const hash = `#${id}`;
    if (window.location.hash !== hash) {
      window.history.pushState(null, "", hash);
    }
    scrollToTarget(id);
    if (id === "template") {
      firstTemplateBtn.current?.focus({ preventScroll: true });
    }
  }

  return (
    <div className="landing-root" ref={mainRef}>
      <div className="scroll-progress-track" aria-hidden="true">
        <div className="scroll-progress-fill" />
      </div>
      <main className="landing">
        {/* SECTION 1: Hero Homepage (Cutting-Mat Craft Studio) */}
        <section ref={heroRef} className="hero-banner">
          <div className="hero-grid-layer" aria-hidden="true" />
          <div className="hero-studio-vignette" aria-hidden="true" />

          <div className="landing-inner hero-banner-inner">
            <Notice>{status}</Notice>
            <div className="hero-banner-grid hero-centered-grid">
              <div className="hero-copy-col hero-copy-centered">
                <h1 className="hero-anim">
                  {t(cms.settings.hero_title_id, cms.settings.hero_title_en)}
                </h1>
              </div>

              <div className="hero-cta-dock">
                <div className="hero-choices hero-anim">
                  <div className="hero-choice hero-choice-primary">
                    <button
                      type="button"
                      className="rb-glass-btn rb-glass-yellow hero-choice-btn"
                      onPointerMove={handleSpotlightMove}
                      onClick={(event) =>
                        onIntent({ kind: "docs" }, event.currentTarget)
                      }
                    >
                      <FileText
                        className="line-icon"
                        size={17}
                        strokeWidth={1.85}
                        aria-hidden="true"
                      />
                      <span>{t("Buat CV sendiri", "Build my own CV")}</span>
                    </button>
                    <p className="hero-choice-meta">
                      <strong>
                        {t(
                          "2 ekspor gratis per akun.",
                          "2 free exports per account.",
                        )}
                      </strong>
                    </p>
                  </div>

                  <div className="hero-choice hero-choice-secondary">
                    <button
                      type="button"
                      className="rb-glass-btn rb-glass-surface hero-choice-btn"
                      onPointerMove={handleSpotlightMove}
                      onClick={(event) => openWaModal("cv", event.currentTarget)}
                    >
                      <WhatsAppIcon size={19} brand />
                      <span>{t("Pesan jasa CV", "Order CV service")}</span>
                    </button>
                    <p className="hero-choice-meta">
                      <strong>
                        {formatHeroStartingPrice(serviceConfig, lang)}
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="hero-quick-link hero-anim">
                  <a
                    className="quiet hero-template-link"
                    href="#template"
                    onClick={(event) => {
                      event.preventDefault();
                      jumpToSection("template");
                    }}
                  >
                    {t("Lihat contoh template ATS", "Preview ATS templates")}
                    <ArrowDownRight
                      className="line-icon"
                      size={15}
                      strokeWidth={1.85}
                      aria-hidden="true"
                    />
                  </a>
                </div>
              </div>

              <div className="hero-media-frame">
                <div className="hero-media-glow" aria-hidden="true" />

                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="hero-prop-img hero-prop-laptop"
                  src="/assets/laptop-papers-v2.webp"
                  width={459}
                  height={485}
                  decoding="async"
                  alt=""
                  aria-hidden="true"
                />

                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="hero-prop-img hero-prop-folder"
                  src="/assets/folder-3d.webp"
                  width={554}
                  height={972}
                  decoding="async"
                  alt=""
                  aria-hidden="true"
                />

                <div className="hero-duo-stage">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    className="hero-photo-img hero-photo-woman-shirt"
                    src="/assets/person-woman-1-v7.webp"
                    width={516}
                    height={959}
                    fetchPriority="high"
                    onLoad={refreshTriggers}
                    alt={t(
                      "Kandidat wanita berkemeja putih siap kerja memegang map CV hijau",
                      "Job-ready female candidate in a white shirt holding an emerald CV folder",
                    )}
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    className="hero-photo-img hero-photo-shirt"
                    src="/assets/person-siap-kerja-half.webp"
                    width={472}
                    height={854}
                    fetchPriority="high"
                    onLoad={refreshTriggers}
                    alt={t(
                      "Kandidat pria berkemeja putih memegang map CV siap kirim",
                      "Job-ready male candidate in a white dress shirt holding an ATS CV folder",
                    )}
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    className="hero-photo-img hero-photo-suit"
                    src="/assets/person-1.webp"
                    width={941}
                    height={1340}
                    fetchPriority="high"
                    onLoad={refreshTriggers}
                    alt={t(
                      "Kandidat pria berjas navy memegang berkas CV profesional",
                      "Male candidate in a navy suit holding a professional CV folder",
                    )}
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    className="hero-photo-img hero-photo-woman-suit"
                    src="/assets/person-woman-2-v7.webp"
                    width={627}
                    height={958}
                    fetchPriority="high"
                    onLoad={refreshTriggers}
                    alt={t(
                      "Kandidat wanita berblazer navy formal memegang berkas CV",
                      "Female candidate in a navy corporate blazer holding a CV folder",
                    )}
                  />
                </div>
                <div className="hero-bottom-scrim" aria-hidden="true" />
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: Galeri 3 Konsep Template A4 Berdampingan (#template) */}
        <section ref={previewRef} className="preview-band" id="template">
          <div className="landing-inner">
            <div className="preview-head" data-aos="studio-up">
              <h2>
                {t(
                  "Bandingkan tiga konsep template A4 berdampingan",
                  "Compare three A4 template concepts side by side",
                )}
              </h2>
            </div>

            <div
              className="template-gallery-grid"
              role="group"
              aria-label={t("Pratinjau template", "Template preview")}
            >
              {defaultTemplates.map((item, value) => {
                const active = index === value;
                const cardSample = buildLandingSample(lang, value);
                return (
                  <article
                    key={item.slug}
                    data-aos="studio-up"
                    data-aos-delay={value * 90}
                    onPointerMove={handleSpotlightMove}
                    onClick={() => setIndex(value)}
                    className={
                      active
                        ? "template-concept-card rb-spotlight is-active"
                        : "template-concept-card rb-spotlight"
                    }
                  >
                    <div
                      className={
                        expanded
                          ? "tpl-live-stage is-expanded"
                          : "tpl-live-stage is-cropped"
                      }
                      inert
                    >
                      <Paper data={cardSample} />
                    </div>

                    <button
                      ref={active ? firstTemplateBtn : undefined}
                      type="button"
                      className={
                        active
                          ? "template-tab tpl-select-btn active"
                          : "template-tab tpl-select-btn"
                      }
                      aria-pressed={active}
                      onClick={(event) => {
                        event.stopPropagation();
                        setIndex(value);
                      }}
                    >
                      {item.name}
                    </button>
                  </article>
                );
              })}
            </div>

            <div className="template-action-bar">
              <div className="template-action-buttons">
                <button
                  type="button"
                  className="outline template-expand-btn"
                  aria-expanded={expanded}
                  onClick={() => setExpanded((prev) => !prev)}
                >
                  {expanded ? (
                    <Minimize2
                      className="line-icon"
                      size={15}
                      strokeWidth={1.85}
                      aria-hidden="true"
                    />
                  ) : (
                    <Maximize2
                      className="line-icon"
                      size={15}
                      strokeWidth={1.85}
                      aria-hidden="true"
                    />
                  )}
                  {expanded
                    ? t("Ringkas pratinjau", "Collapse preview")
                    : t("Lihat CV lengkap", "View full CV")}
                </button>
                <button
                  type="button"
                  className="btn-tactile btn-use-template"
                  onClick={(event) =>
                    onIntent(
                      {
                        kind: "template",
                        template: currentTemplate.slug,
                        token: createIntentToken(),
                      },
                      event.currentTarget,
                    )
                  }
                >
                  {t("Pakai template ini", "Use this template")}
                  <ArrowUpRight
                    className="line-icon"
                    size={16}
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2B: Alur Cara Kerja 3 Langkah (#workflow) + Ilustrasi Spot */}
        <section ref={workflowRef} className="workflow-band" id="workflow">
          <div className="landing-inner">
            <div className="workflow-header" data-aos="studio-up">
              <h2>
                {t(
                  "Tiga langkah siap kirim",
                  "Three steps to send",
                )}
              </h2>
              <div
                className="workflow-mode-switch"
                role="group"
                aria-label={t("Pilih alur penggunaan", "Choose workflow track")}
              >
                <button
                  type="button"
                  className={
                    workflowMode === "self"
                      ? "filter-pill active"
                      : "filter-pill"
                  }
                  aria-pressed={workflowMode === "self"}
                  onClick={() => setWorkflowMode("self")}
                >
                  <FreeCraftIcon size={16} />
                  <span>{t("Buat CV sendiri (Gratis)", "Build yourself (Free)")}</span>
                </button>
                <button
                  type="button"
                  className={
                    workflowMode === "service"
                      ? "filter-pill active"
                      : "filter-pill"
                  }
                  aria-pressed={workflowMode === "service"}
                  onClick={() => setWorkflowMode("service")}
                >
                  <WhatsAppIcon size={16} brand />
                  <span>{t("Pesan Jasa CV (WhatsApp)", "Order CV Service (WhatsApp)")}</span>
                </button>
              </div>
            </div>

            <div className="workflow-grid">
              <ol className="workflow-steps step-cascade-in" key={workflowMode}>
                {(workflowMode === "self"
                  ? [
                      {
                        num: "01",
                        title: t("Pilih template ATS", "Pick an ATS template"),
                        body: t(
                          "Classic, Starter, atau Modern berformat A4.",
                          "Classic, Starter, or Modern in clean A4.",
                        ),
                      },
                      {
                        num: "02",
                        title: t("Isi data & rapikan sesuai lowongan", "Fill & tailor to the role"),
                        body: t(
                          "Gunakan Bank Profil dan AI tanpa mengarang fakta.",
                          "Reuse your Profile Bank and tailor accurately.",
                        ),
                      },
                      {
                        num: "03",
                        title: t("Unduh PDF gratis & pantau lamaran", "Export free PDF & track"),
                        body: t(
                          "2 ekspor bebas watermark, langsung terhubung ke pelacak.",
                          "2 watermark-free exports linked to your tracker.",
                        ),
                      },
                    ]
                  : [
                      {
                        num: "01",
                        title: t("Pilih paket atau layanan karier", "Pick a career package"),
                        body: t(
                          "CV PDF, bundel Surat + Email HRD, Review CV, atau LinkedIn.",
                          "CV PDF, Cover Letter Bundle, CV Review, or LinkedIn.",
                        ),
                      },
                      {
                        num: "02",
                        title: t("Kirim data via WhatsApp", "Send notes on WhatsApp"),
                        body: t(
                          "Pilih bahasa ID/EN, draf chat langsung terbuka.",
                          "Pick ID/EN and open your pre-filled chat.",
                        ),
                      },
                      {
                        num: "03",
                        title: t("Terima file siap kirim", "Receive ready-to-send files"),
                        body: t(
                          "Disusun satu kali langsung oleh Zakaria.",
                          "Crafted directly in one pass by Zakaria.",
                        ),
                      },
                    ]
                ).map((step, idx) => (
                  <li
                    className="workflow-step-card"
                    key={step.num}
                    data-aos="studio-up"
                    data-aos-delay={idx * 90}
                  >
                    <span className="workflow-step-num">{step.num}</span>
                    <div>
                      <h3>{step.title}</h3>
                      <p className="muted">{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="workflow-visual-card" data-aos="studio-left">
                <div className="workflow-talent-stage">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    key={workflowMode}
                    className={`workflow-talent-img is-${workflowMode} portrait-fade-in`}
                    src={
                      workflowMode === "self"
                        ? "/assets/talent-workflow-man-v2.webp"
                        : "/assets/talent-workflow-woman-v2.webp"
                    }
                    width={workflowMode === "self" ? 630 : 523}
                    height={960}
                    loading="lazy"
                    decoding="async"
                    alt={
                      workflowMode === "self"
                        ? t(
                            "Kandidat pria memegang laptop siap menyusun CV ATS sendiri dalam tiga langkah",
                            "Male candidate holding a laptop ready to build an ATS CV in three steps",
                          )
                        : t(
                            "Kandidat wanita memegang ponsel dan map CV hijau siap memesan jasa CV lewat WhatsApp",
                            "Female candidate holding a smartphone and emerald CV folder ready to order via WhatsApp",
                          )
                    }
                  />
                  <div className="workflow-talent-chip">
                    <Check
                      className="line-icon"
                      size={14}
                      strokeWidth={2.4}
                      aria-hidden="true"
                    />
                    <span>
                      {workflowMode === "self"
                        ? t(
                            "2 ekspor PDF gratis, bebas watermark",
                            "2 free PDF exports, zero watermark",
                          )
                        : t(
                            "Kirim catatan via WhatsApp, terima file siap kirim",
                            "Send notes via WhatsApp, get ready files",
                          )}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2D: Quantitative Impact Proof (#impact) */}
        <section className="impact-band" id="impact">
          <div className="landing-inner">
            <div className="impact-head" data-aos="studio-up">
              <h2>
                {impact.helpedApplicants > 0 || impact.documentsPrepared > 0
                  ? t(
                      "Sudah membantu kandidat menyiapkan lamaran rapi",
                      "Helping applicants submit cleaner documents",
                    )
                  : t(
                      "Standar dokumen terukur",
                      "Measurable document standards",
                    )}
              </h2>
            </div>

            <div className="impact-grid" data-aos="studio-up" data-aos-delay="80">
              {impact.helpedApplicants > 0 || impact.documentsPrepared > 0 ? (
                <>
                  <article className="impact-card impact-card-primary">
                    <span className="impact-num">
                      {impact.helpedApplicants.toLocaleString("id-ID")}
                    </span>
                    <strong className="impact-label">
                      {t("Pelamar dibantu", "Applicants helped")}
                    </strong>
                    {impact.publishedCases > 0 && (
                      <span className="impact-sub">
                        {t(
                          `${impact.publishedCases} studi kasus tercatat`,
                          `${impact.publishedCases} cases logged`,
                        )}
                      </span>
                    )}
                  </article>
                  <article className="impact-card">
                    <span className="impact-num">
                      {impact.documentsPrepared.toLocaleString("id-ID")}
                    </span>
                    <strong className="impact-label">
                      {t("Dokumen tersusun", "Documents prepared")}
                    </strong>
                  </article>
                  <article className="impact-card">
                    <span className="impact-num">3</span>
                    <strong className="impact-label">
                      {t("Template ATS A4", "A4 ATS templates")}
                    </strong>
                  </article>
                  <article className="impact-card">
                    <span className="impact-num">2</span>
                    <strong className="impact-label">
                      {t("Ekspor gratis / akun", "Free exports / account")}
                    </strong>
                    {impact.interviewRateNote && (
                      <span className="impact-sub">
                        {impact.interviewRateNote}
                      </span>
                    )}
                  </article>
                </>
              ) : (
                <>
                  <article className="impact-card impact-card-primary">
                    <span className="impact-num">3</span>
                    <strong className="impact-label">
                      {t("Template ATS A4", "A4 ATS templates")}
                    </strong>
                  </article>
                  <article className="impact-card">
                    <span className="impact-num">2</span>
                    <strong className="impact-label">
                      {t("Ekspor gratis / akun", "Free exports / account")}
                    </strong>
                  </article>
                  <article className="impact-card">
                    <span className="impact-num">2</span>
                    <strong className="impact-label">
                      {t("Bahasa ID & EN", "ID & EN languages")}
                    </strong>
                  </article>
                  <article className="impact-card">
                    <span className="impact-num impact-num-price">
                      {formatHeroStartingPrice(serviceConfig, lang).replace(
                        /\.$/,
                        "",
                      )}
                    </span>
                    <strong className="impact-label">
                      {t("Layanan Jasa CV", "CV Service rate")}
                    </strong>
                    {impact.interviewRateNote && (
                      <span className="impact-sub">
                        {impact.interviewRateNote}
                      </span>
                    )}
                  </article>
                </>
              )}
            </div>

            {impact.recentCases.length > 0 && (
              <div className="impact-cases-wrap">
                <p className="impact-cases-heading">
                  {t("Hasil bantuan terbaru", "Recent assistance log")}
                </p>
                <div className="impact-cases-grid">
                  {impact.recentCases.map((entry) => (
                    <article className="impact-case-card" key={entry.id}>
                      <div className="impact-case-top">
                        <span className="badge badge-done">
                          {entry.service_type === "bundle"
                            ? t("CV + Surat", "CV + Letter")
                            : entry.service_type === "review"
                              ? t("Review CV", "CV Review")
                              : t("Jasa CV", "CV PDF")}
                        </span>
                        <span className="muted impact-case-meta">
                          {entry.docs_count} PDF · {entry.helped_at}
                        </span>
                      </div>
                      <h3 className="impact-case-role">{entry.role_title}</h3>
                      {entry.outcome && (
                        <p className="muted impact-case-outcome">
                          {entry.outcome}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* SECTION 2E-pre: Company Logo Dual Opposing Marquee (#companies) */}
        <section className="companies-band" id="companies">
          <div className="landing-inner">
            <div className="companies-head" data-aos="studio-up">
              <h2>
                {t(
                  "Jasa kami membantu pelamar kerja lolos di perusahaan berikut ini",
                  "Our services help applicants clear screening at employers like these",
                )}
              </h2>
            </div>
          </div>

          <div
            className="companies-marquee-stack"
            aria-label={t(
              "Daftar perusahaan tujuan pelamar kerja",
              "Employers targeted by applicants",
            )}
          >
            {[
              {
                id: "top",
                direction: "left" as const,
                items: (() => {
                  const rows = cms.companies
                    .filter((c) => c.published && c.row_group === "top")
                    .map((c) => ({
                      name: c.name,
                      logo: c.logo_url,
                      width: c.width,
                      height: c.height,
                      tall: c.is_tall,
                    }));
                  return rows.length > 0 ? rows : companyMarqueeTop;
                })(),
              },
              {
                id: "bottom",
                direction: "right" as const,
                items: (() => {
                  const rows = cms.companies
                    .filter((c) => c.published && c.row_group === "bottom")
                    .map((c) => ({
                      name: c.name,
                      logo: c.logo_url,
                      width: c.width,
                      height: c.height,
                      tall: c.is_tall,
                    }));
                  return rows.length > 0 ? rows : companyMarqueeBottom;
                })(),
              },
            ].map((row) => (
              <div className="companies-marquee-viewport" key={row.id}>
                <div
                  className={
                    row.direction === "left"
                      ? "companies-marquee-track marquee-row-left"
                      : "companies-marquee-track marquee-row-right"
                  }
                >
                  {[0, 1].map((copyIdx) => (
                    <div
                      key={copyIdx}
                      className="companies-marquee-group"
                      aria-hidden={copyIdx === 1 ? "true" : undefined}
                    >
                      {row.items.map((company) => (
                        <div
                          className="company-logo-item"
                          key={`${copyIdx}-${company.name}`}
                          title={company.name}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            className={
                              company.tall
                                ? "company-logo-img is-tall"
                                : "company-logo-img"
                            }
                            src={company.logo}
                            width={company.width}
                            height={company.height}
                            loading="lazy"
                            decoding="async"
                            alt={copyIdx === 0 ? company.name : ""}
                          />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 2D-B: Testimoni Pelamar (#testimonials) */}
        <section className="testimonials-band" id="testimonials">
          <div className="landing-inner">
            <div className="impact-head" data-aos="studio-up">
              <h2>{t("Apa kata mereka?", "What applicants say")}</h2>
            </div>

            <div className="testimonials-grid">
              {(cms.testimonials.length > 0
                ? cms.testimonials
                : applicantTestimonials.map((item, idx) => ({
                    id: item.id,
                    initials: item.initials,
                    name: item.name,
                    role_id: item.role[0],
                    role_en: item.role[1],
                    service_id: item.service[0],
                    service_en: item.service[1],
                    quote_id: item.quote[0],
                    quote_en: item.quote[1],
                    channel: item.channel,
                    sort_order: idx + 1,
                    published: true,
                  }))
              ).map((item, idx) => (
                <article
                  key={item.id}
                  className="testimonial-card rb-spotlight"
                  data-aos="studio-up"
                  data-aos-delay={(idx % 3) * 70}
                  onPointerMove={handleSpotlightMove}
                >
                  <div className="testimonial-meta-top">
                    <span className="testimonial-service">
                      {item.channel === "wa" ? (
                        <WhatsAppIcon size={14} brand />
                      ) : (
                        <FreeCraftIcon size={14} />
                      )}
                      {t(item.service_id, item.service_en)}
                    </span>
                  </div>

                  <blockquote className="testimonial-quote">
                    &ldquo;{t(item.quote_id, item.quote_en)}&rdquo;
                  </blockquote>

                  <footer className="testimonial-author">
                    <span className="testimonial-avatar" aria-hidden="true">
                      {item.initials}
                    </span>
                    <div className="testimonial-author-info">
                      <strong className="testimonial-name">{item.name}</strong>
                      <span className="testimonial-role">
                        {t(item.role_id, item.role_en)}
                      </span>
                    </div>
                  </footer>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 3: Jasa CV (#services) */}
        <section ref={serviceRef} className="service-banner" id="services">
          <div className="landing-inner service-banner-inner">
            <div className="impact-head" data-aos="studio-up">
              <h2>
                {t(
                  "Butuh dibantu menyusun CV?",
                  "Need help preparing your CV?",
                )}
              </h2>
              <div className="service-quick-actions">
                <Link href="/order-form" prefetch={false} className="button">
                  <FileText
                    className="line-icon"
                    size={15}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span>{t("Isi Form Data CV (A-N)", "Fill CV Intake Form (A-N)")}</span>
                </Link>
                <Link href="/track" prefetch={false} className="button outline">
                  <span>{t("Lacak Progres Pesanan", "Track Order Progress")}</span>
                  <ArrowUpRight
                    className="line-icon"
                    size={15}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </Link>
              </div>
            </div>

            <div className="service-banner-grid">
              <div className="service-banner-copy">
                <div className="service-packages service-packages-4">
                  {CAREER_SERVICE_PACKAGES.map((pkg, pkgIdx) => {
                    const cmsSvc = cms.services.find(
                      (item) => item.product === pkg.product,
                    );
                    const priceText = cmsSvc
                      ? `${cmsSvc.is_starting_price ? t("mulai ", "from ") : ""}${formatRupiahCompact(cmsSvc.price, lang)}`
                      : formatCareerServicePrice(
                          pkg.product,
                          serviceConfig,
                          lang,
                        );
                    const pkgName = cmsSvc
                      ? t(cmsSvc.name_id, cmsSvc.name_en)
                      : word(lang, pkg.name);
                    const pkgDeliverable = cmsSvc
                      ? t(cmsSvc.deliverable_id, cmsSvc.deliverable_en)
                      : word(lang, pkg.deliverable);
                    const pkgCta = cmsSvc
                      ? t(cmsSvc.cta_id, cmsSvc.cta_en)
                      : word(lang, pkg.cta);
                    const isFeatured = featuredService === pkg.product;
                    return (
                      <article
                        key={pkg.product}
                        data-aos="studio-up"
                        data-aos-delay={pkgIdx * 60}
                        onPointerMove={handleSpotlightMove}
                        className={
                          isFeatured
                            ? "service-pkg-card rb-spotlight is-featured"
                            : "service-pkg-card rb-spotlight"
                        }
                        onClick={() => setFeaturedService(pkg.product)}
                        onMouseEnter={() => setFeaturedService(pkg.product)}
                        onFocus={() => setFeaturedService(pkg.product)}
                      >
                        <div className="service-pkg-head">
                          <div className="service-pkg-title-row">
                            <h3>{pkgName}</h3>
                          </div>
                          <p className="price-figure">{priceText}</p>
                        </div>
                        <ul className="service-pkg-list">
                          <li>
                            <Check
                              className="line-icon"
                              size={14}
                              strokeWidth={2.2}
                              aria-hidden="true"
                            />
                            <span>{pkgDeliverable}</span>
                          </li>
                        </ul>
                        <p className="service-term">
                          {t(
                            "Satu kali pengerjaan, tanpa revisi.",
                            "One-time service, no revisions.",
                          )}
                        </p>
                        {serviceConfig.estimate && (
                          <p className="service-estimate">
                            {t("Estimasi:", "Turnaround:")}{" "}
                            {serviceConfig.estimate}
                          </p>
                        )}
                        <div className="service-pkg-actions">
                          {pkg.sampleProduct && (
                            <button
                              type="button"
                              className="quiet service-sample-btn"
                              onClick={(event) => {
                                event.stopPropagation();
                                sampleTriggerRef.current = event.currentTarget;
                                setFeaturedService(pkg.product);
                                setSampleTab("cv");
                                setSampleModal(pkg.sampleProduct!);
                              }}
                            >
                              <Eye
                                className="line-icon"
                                size={14}
                                strokeWidth={1.9}
                                aria-hidden="true"
                              />
                              {t("Lihat contoh hasil", "View sample output")}
                            </button>
                          )}
                          <button
                            type="button"
                            className={
                              pkg.product === "bundle"
                                ? "btn-tactile service-pkg-cta"
                                : "outline service-pkg-cta"
                            }
                            onClick={(event) => {
                              event.stopPropagation();
                              setFeaturedService(pkg.product);
                              openWaModal(pkg.product, event.currentTarget);
                            }}
                          >
                            {pkgCta}
                            <ArrowUpRight
                              className="line-icon"
                              size={15}
                              strokeWidth={1.85}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>

              <div className="service-banner-media" data-aos="studio-left">
                <div className="service-media-stage">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    key={featuredService}
                    className={`service-banner-img is-${featuredService} portrait-fade-in`}
                    src={
                      cms.services.find((s) => s.product === featuredService)
                        ?.preview_image ||
                      serviceVisualMap[featuredService].src
                    }
                    width={960}
                    height={720}
                    loading="lazy"
                    decoding="async"
                    onLoad={refreshTriggers}
                    alt={word(lang, serviceVisualMap[featuredService].alt)}
                  />
                </div>
                <div
                  className="service-media-toggle"
                  role="group"
                  aria-label={t(
                    "Pratinjau visual paket jasa",
                    "Service package visual preview",
                  )}
                >
                  {CAREER_SERVICE_PACKAGES.map((pkg) => {
                    const active = featuredService === pkg.product;
                    return (
                      <button
                        key={pkg.product}
                        type="button"
                        className={
                          active
                            ? "service-visual-pill active"
                            : "service-visual-pill"
                        }
                        aria-pressed={active}
                        onClick={() => setFeaturedService(pkg.product)}
                      >
                        {word(lang, serviceVisualMap[pkg.product].tab)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3B: Pertanyaan Umum (#faq) */}
        <section className="faq-band" id="faq">
          <div className="landing-inner faq-grid">
            <div className="faq-intro" data-aos="studio-right">
              <h2>
                {t(
                  "Pertanyaan umum",
                  "Common questions",
                )}
              </h2>
              <p className="muted faq-intro-lead">
                {t(
                  "Jawaban singkat soal editor CV ATS gratis, ekspor PDF, dan pemesanan jasa lewat WhatsApp.",
                  "Quick answers about our free ATS CV builder, PDF exports, and WhatsApp career services.",
                )}
              </p>
              <div className="faq-talent-card">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="faq-talent-img"
                  src="/assets/talent-faq-woman-v2.webp"
                  width={621}
                  height={960}
                  loading="lazy"
                  decoding="async"
                  alt={t(
                    "Kandidat wanita berblazer navy mengarahkan pembaca ke daftar pertanyaan umum Arahin Karier",
                    "Female candidate in a navy blazer gesturing toward the Arahin Karier FAQ list",
                  )}
                />
              </div>
            </div>

            <div className="faq-list">
              {cms.faqs.map((item, faqIdx) => (
                <details
                  className="faq-item"
                  key={item.id}
                  data-aos="studio-up"
                  data-aos-delay={faqIdx * 55}
                >
                  <summary>{t(item.question_id, item.question_en)}</summary>
                  <p className="muted">{t(item.answer_id, item.answer_en)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 4: Penutup (Stable Deep Green-Yellow Cutting-Mat Band, Zero Parallax Motion) */}
        <section className="closing-band">
          <div className="landing-inner closing-grid">
            <div className="closing-copy">
              <h2>
                {t(
                  cms.settings.closing_title_id,
                  cms.settings.closing_title_en,
                )}
              </h2>
              <p className="closing-lead">
                {t(cms.settings.closing_lead_id, cms.settings.closing_lead_en)}
              </p>
              <div className="closing-actions">
                <button
                  type="button"
                  className="rb-glass-btn rb-glass-yellow btn-closing-primary"
                  onPointerMove={handleSpotlightMove}
                  onClick={(event) =>
                    onIntent({ kind: "docs" }, event.currentTarget)
                  }
                >
                  <FileText
                    className="line-icon"
                    size={17}
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                  <span>{t("Buat CV sendiri", "Build my own CV")}</span>
                </button>
                <button
                  type="button"
                  className="rb-glass-btn rb-glass-surface btn-closing-secondary"
                  onPointerMove={handleSpotlightMove}
                  onClick={(event) => openWaModal("cv", event.currentTarget)}
                >
                  <WhatsAppIcon size={18} brand />
                  <span>{t("Pesan jasa CV", "Order CV service")}</span>
                  <ArrowUpRight
                    className="line-icon"
                    size={17}
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            <div className="closing-talent-stage">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="closing-talent-img closing-talent-man"
                src="/assets/talent-closing-man-v2.webp"
                width={627}
                height={960}
                loading="lazy"
                decoding="async"
                alt={t(
                  "Kandidat pria berjas navy memberi acungan jempol siap mengirim lamaran",
                  "Male candidate in a navy suit giving a confident thumbs-up ready to apply",
                )}
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="closing-talent-img closing-talent-woman"
                src="/assets/talent-closing-woman-v2.webp"
                width={542}
                height={960}
                loading="lazy"
                decoding="async"
                alt={t(
                  "Kandidat wanita berkemeja putih dan dasi hitam memegang map CV hijau dengan acungan jempol",
                  "Female candidate in a white shirt and black tie holding an emerald CV folder with a thumbs-up",
                )}
              />
            </div>
          </div>
        </section>
      </main>

      <footer ref={footerRef} className="site-footer">
        <FooterHoverGrid footerRef={footerRef} />

        <div className="site-footer-inner">
          <div className="footer-columns">
            <div className="footer-brand-col">
              <button
                type="button"
                className="wordmark has-logo footer-brand-mark"
                aria-label={brand}
                onClick={() => scrollToTarget("top")}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/branding/logo-main.webp"
                  alt={brand}
                  width={156}
                  height={40}
                  loading="lazy"
                  className="footer-brand-logo-img"
                />
              </button>
              <span className="footer-brand-tagline-pill">
                <span className="brand-dots" aria-hidden="true">
                  <span className="brand-dot is-forest" />
                  <span className="brand-dot is-emerald" />
                  <span className="brand-dot is-gold" />
                </span>
                <span>Career Guidance &amp; Personal Branding</span>
              </span>
              <p className="footer-brand-desc">
                {t(cms.settings.footer_desc_id, cms.settings.footer_desc_en)}
              </p>
              <button
                type="button"
                className="footer-direct-wa"
                onClick={(event) => openWaModal("cv", event.currentTarget)}
              >
                <WhatsAppIcon size={16} brand={false} />
                <span>{t("Konsultasi WhatsApp", "WhatsApp Consultation")}</span>
                <ArrowUpRight
                  className="line-icon"
                  size={14}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </button>
            </div>

            <nav
              className="footer-col"
              aria-label={t("Navigasi produk", "Product navigation")}
            >
              <h3 className="footer-col-title">
                {t("Produk", "Product")}
              </h3>
              <ul className="footer-link-list">
                <li>
                  <button
                    type="button"
                    className="footer-link-btn"
                    onClick={() => scrollToTarget("top")}
                  >
                    {t("Beranda", "Home")}
                  </button>
                </li>
                <li>
                  <Link href="/templates" prefetch={false}>{t("Template ATS", "ATS Templates")}</Link>
                </li>
                <li>
                  <Link href="/pricing" prefetch={false}>{t("Harga & Paket", "Pricing & Plans")}</Link>
                </li>
                <li>
                  <a
                    href="#workflow"
                    onClick={(event) => {
                      event.preventDefault();
                      scrollToTarget("workflow");
                    }}
                  >
                    {t("Cara Kerja", "How it Works")}
                  </a>
                </li>
                <li>
                  <a
                    href="#faq"
                    onClick={(event) => {
                      event.preventDefault();
                      scrollToTarget("faq");
                    }}
                  >
                    FAQ
                  </a>
                </li>
              </ul>
            </nav>

            <div className="footer-col">
              <h3 className="footer-col-title">{t("Layanan & Order", "Services & Orders")}</h3>
              <ul className="footer-link-list">
                <li>
                  <button
                    type="button"
                    className="footer-link-btn"
                    onClick={(event) =>
                      onIntent({ kind: "docs" }, event.currentTarget)
                    }
                  >
                    {t("Editor CV Gratis", "Free CV Editor")}
                  </button>
                </li>
                <li>
                  <Link href="/services" prefetch={false}>{t("Paket Jasa CV & LinkedIn", "CV & LinkedIn Services")}</Link>
                </li>
                <li>
                  <Link href="/order-form" prefetch={false}>{t("Form Data CV (A-N)", "CV Intake Form (A-N)")}</Link>
                </li>
                <li>
                  <Link href="/track" prefetch={false}>{t("Lacak Pesanan", "Track Order")}</Link>
                </li>
                <li>
                  <button
                    type="button"
                    className="footer-link-btn"
                    onClick={(event) => openWaModal("bundle", event.currentTarget)}
                  >
                    {t("Pesan via WhatsApp", "Order on WhatsApp")}
                  </button>
                </li>
              </ul>
            </div>

            <div className="footer-col footer-social-col">
              <h3 className="footer-col-title">
                {t("Ekosistem & Kanal", "Ecosystem & Channels")}
              </h3>
              <div className="footer-social-row">
                <button
                  type="button"
                  className="footer-social-btn"
                  aria-label={t("Pesan lewat WhatsApp", "Order via WhatsApp")}
                  title="WhatsApp"
                  onClick={(event) => openWaModal("cv", event.currentTarget)}
                >
                  <WhatsAppIcon size={17} brand={false} />
                </button>
                <a
                  href="https://zakariamp.my.id"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-social-btn"
                  aria-label="ZekkTech (zakariamp.my.id)"
                  title="zakariamp.my.id"
                >
                  <Globe
                    className="line-icon"
                    size={17}
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                </a>
                <a
                  href="https://akv.zakariamp.id"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-social-btn"
                  aria-label="AKV Arah Karya Visual (akv.zakariamp.id)"
                  title="akv.zakariamp.id"
                >
                  <Layers
                    className="line-icon"
                    size={17}
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                </a>
                <a
                  href="https://github.com/ZekkCode"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-social-btn"
                  aria-label="GitHub ZekkCode"
                  title="GitHub"
                >
                  <GitHubIcon size={17} />
                </a>
                <a
                  href="https://www.linkedin.com/in/zakariamp"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-social-btn"
                  aria-label="LinkedIn Zakaria Mujur Prasetyo"
                  title="LinkedIn"
                >
                  <LinkedInIcon size={17} />
                </a>
              </div>
              <ul className="footer-eco-links">
                <li>
                  <a
                    href="https://zakariamp.my.id"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span>zakariamp.my.id</span>
                    <ArrowUpRight
                      className="line-icon"
                      size={13}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </a>
                </li>
                <li>
                  <a
                    href="https://akv.zakariamp.id"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span>akv.zakariamp.id</span>
                    <ArrowUpRight
                      className="line-icon"
                      size={13}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom-bar">
            <p className="footer-copyright">
              {t(
                "© 2026 Arahin Karier · ZekkTech. Semua hak dilindungi.",
                "© 2026 Arahin Karier · ZekkTech. All rights reserved.",
              )}
            </p>
            <div className="footer-bottom-right">
              <Link href="/about" prefetch={false} className="footer-account-link">
                {t("Tentang", "About")}
              </Link>
              <span className="footer-dot" aria-hidden="true">
                ·
              </span>
              <Link href="/contact" prefetch={false} className="footer-account-link">
                {t("Kontak", "Contact")}
              </Link>
              <span className="footer-dot" aria-hidden="true">
                ·
              </span>
              <Link href="/refund" prefetch={false} className="footer-account-link">
                {t("Refund", "Refund")}
              </Link>
              <span className="footer-dot" aria-hidden="true">
                ·
              </span>
              <Link href="/privacy" prefetch={false} className="footer-account-link">
                {t("Privasi", "Privacy")}
              </Link>
              <span className="footer-dot" aria-hidden="true">
                ·
              </span>
              <Link href="/terms" prefetch={false} className="footer-account-link">
                {t("Ketentuan", "Terms")}
              </Link>
              <span className="footer-dot" aria-hidden="true">
                ·
              </span>
              <button
                type="button"
                className="footer-link-btn footer-account-link"
                onClick={(event) =>
                  onIntent({ kind: "docs" }, event.currentTarget)
                }
              >
                {signedIn
                  ? t("Ruang kerja", "Workspace")
                  : t("Masuk akun", "Sign in")}
              </button>
              <span className="footer-dot" aria-hidden="true">
                ·
              </span>
              <span className="footer-tagline">
                {t(
                  cms.settings.footer_tagline_id,
                  cms.settings.footer_tagline_en,
                )}
              </span>
              <button
                type="button"
                className="footer-top-btn"
                aria-label={t("Kembali ke atas", "Back to top")}
                title={t("Kembali ke atas", "Back to top")}
                onClick={() => scrollToTarget("top")}
              >
                <ArrowUp
                  className="line-icon"
                  size={16}
                  strokeWidth={2.1}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        </div>

        <div className="footer-watermark-stage" aria-hidden="true">
          <svg
            className="footer-watermark-svg"
            viewBox="0 0 1120 156"
            role="presentation"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient
                id="arahinWatermarkGrad"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor="#057a55" />
                <stop offset="56%" stopColor="#0f9f6e" />
                <stop offset="100%" stopColor="#eab308" />
              </linearGradient>
              <linearGradient
                id="arahinWatermarkFade"
                x1="0%"
                y1="0%"
                x2="0%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
                <stop offset="58%" stopColor="#ffffff" stopOpacity="0.1" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0.01" />
              </linearGradient>
              <mask id="arahinWatermarkMask">
                <rect
                  x="0"
                  y="0"
                  width="1120"
                  height="156"
                  fill="url(#arahinWatermarkFade)"
                />
              </mask>
            </defs>
            <text
              x="560"
              y="134"
              textAnchor="middle"
              fill="url(#arahinWatermarkGrad)"
              mask="url(#arahinWatermarkMask)"
              fontFamily="'Plus Jakarta Sans', Inter, sans-serif"
              fontSize="132"
              fontWeight="800"
              letterSpacing="-5"
            >
              ARAHIN KARIER
            </text>
          </svg>
        </div>
      </footer>

      {sampleModal && (
        <div
          className="sample-modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeSampleModal(true);
          }}
        >
          <div
            className="sample-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sample-modal-title"
          >
            <div className="sample-modal-head">
              <div>
                <h2 id="sample-modal-title">
                  {sampleModal === "bundle"
                    ? t(
                        "Contoh hasil: CV + Surat Lamaran",
                        "Sample output: CV + Cover Letter",
                      )
                    : t("Contoh hasil: CV PDF", "Sample output: CV PDF")}
                </h2>
                <p className="muted">
                  {t(
                    "Menggunakan data fiktif (Nadia Pratama) dengan format cetak A4 siap kirim.",
                    "Rendered with fictional profile data (Nadia Pratama) in ready-to-send A4 format.",
                  )}
                </p>
              </div>
              <button
                ref={sampleCloseBtnRef}
                type="button"
                className="outline sample-close-btn"
                onClick={() => closeSampleModal(true)}
              >
                <X
                  className="line-icon"
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                {t("Tutup", "Close")}
              </button>
            </div>

            {sampleModal === "bundle" && (
              <div
                className="sample-modal-tabs"
                role="tablist"
                aria-label={t("Dokumen contoh paket", "Package sample documents")}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={sampleTab === "cv"}
                  className={
                    sampleTab === "cv" ? "template-tab active" : "template-tab"
                  }
                  onClick={() => setSampleTab("cv")}
                >
                  CV
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sampleTab === "letter"}
                  className={
                    sampleTab === "letter"
                      ? "template-tab active"
                      : "template-tab"
                  }
                  onClick={() => setSampleTab("letter")}
                >
                  {t("Surat lamaran", "Cover letter")}
                </button>
              </div>
            )}

            <div className="sample-modal-body" data-lenis-prevent>
              <div className="sample-paper-frame">
                <Paper
                  data={
                    sampleModal === "bundle" && sampleTab === "letter"
                      ? buildLandingSampleLetter(lang)
                      : buildLandingSample(lang, 2)
                  }
                />
              </div>
            </div>

            <div className="sample-modal-foot">
              <div className="sample-modal-meta">
                <strong className="price-figure">
                  {formatServicePackagePrice(sampleModal, serviceConfig, lang)}
                </strong>
                <span className="sample-modal-term">
                  {t(
                    "Satu kali pengerjaan, tanpa revisi.",
                    "One-time service, no revisions.",
                  )}
                  {serviceConfig.estimate
                    ? ` · ${t("Estimasi:", "Est.:")} ${serviceConfig.estimate}`
                    : ""}
                </span>
              </div>
              <button
                type="button"
                className="btn-tactile"
                onClick={() => {
                  const chosen = sampleModal;
                  waTriggerRef.current = sampleTriggerRef.current;
                  closeSampleModal(false);
                  openWaModal(chosen);
                }}
              >
                {t("Pilih paket ini", "Choose this package")}
                <ArrowUpRight
                  className="line-icon"
                  size={16}
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        </div>
      )}

      {waModalState && (
        <WhatsAppOrderModal
          key={`${waModalState.product}-${waModalState.seq}-${lang}`}
          open
          initialProduct={waModalState.product}
          lang={lang}
          serviceConfig={serviceConfig}
          onClose={closeWaModal}
        />
      )}

      {promoReady && publishedPromos.length > 0 && (
        <PromoPopup
          promos={publishedPromos}
          lang={lang}
          suppressed={Boolean(sampleModal || waModalState)}
        />
      )}

      <GuidedTour
        storageKey="arahin_tour_landing_v1"
        steps={LANDING_TOUR_STEPS}
        lang={lang}
        showFloatingTrigger
        triggerLabelId="Panduan 30 Detik"
        triggerLabelEn="30-Sec Guide"
      />
    </div>
  );
}

export function Landing({
  lang,
  status,
  signedIn,
  serviceConfig = DEFAULT_SERVICE_CONFIG,
  impact = EMPTY_PUBLIC_IMPACT,
  cms = DEFAULT_PUBLIC_CMS,
  onIntent,
}: {
  lang: Locale;
  status?: string;
  signedIn?: boolean;
  serviceConfig?: ServiceCatalogConfig;
  impact?: PublicImpactSummary;
  cms?: PublicCmsData;
  onIntent: (intent: PendingIntent, trigger?: HTMLElement | null) => void;
}) {
  return (
    <LandingMotion>
      <LandingContent
        lang={lang}
        status={status}
        signedIn={signedIn}
        serviceConfig={serviceConfig}
        impact={impact}
        cms={cms}
        onIntent={onIntent}
      />
    </LandingMotion>
  );
}
