import { tr, type DocumentData, type Locale } from "./model";

export type AtsCheckItem = {
  id: string;
  passed: boolean;
  points: number;
  maxPoints: number;
  label: string;
  tip: string;
};

export type AtsScoreReport = {
  score: number;
  grade: "strong" | "good" | "needs-work";
  wordCount: number;
  checks: AtsCheckItem[];
  keywordMatch: {
    hasJobText: boolean;
    percentage: number;
    matched: string[];
    missing: string[];
  };
};

const ACTION_VERBS = new Set([
  // Indonesian strong CV verbs
  "mengelola",
  "memimpin",
  "membangun",
  "merancang",
  "mengembangkan",
  "meningkatkan",
  "mengoptimalkan",
  "menganalisis",
  "menyusun",
  "meluncurkan",
  "menjalankan",
  "mengoordinasikan",
  "mengurangi",
  "mempercepat",
  "mengotomatiskan",
  "memelihara",
  "menyelesaikan",
  "menginisiasi",
  "menangani",
  "membuat",
  "menguji",
  "berkolaborasi",
  // English strong CV verbs
  "led",
  "built",
  "designed",
  "developed",
  "improved",
  "increased",
  "reduced",
  "managed",
  "launched",
  "created",
  "optimized",
  "analyzed",
  "delivered",
  "automated",
  "implemented",
  "architected",
  "coordinated",
  "spearheaded",
  "streamlined",
  "achieved",
  "collaborated",
  "mentored",
  "engineered",
]);

const STOP_WORDS = new Set([
  "yang",
  "dan",
  "atau",
  "untuk",
  "dengan",
  "dari",
  "pada",
  "dalam",
  "akan",
  "dapat",
  "juga",
  "serta",
  "kami",
  "anda",
  "kita",
  "oleh",
  "sebagai",
  "lebih",
  "minimal",
  "memiliki",
  "mampu",
  "kerja",
  "bekerja",
  "tahun",
  "pengalaman",
  "the",
  "and",
  "for",
  "with",
  "from",
  "that",
  "this",
  "have",
  "will",
  "your",
  "you",
  "our",
  "are",
  "into",
  "able",
  "work",
  "working",
  "years",
  "experience",
  "strong",
  "good",
  "skills",
  "team",
  "role",
  "position",
  "looking",
  "must",
  "requirements",
  "responsibilities",
  "about",
  "using",
  "based",
  "both",
  "such",
  "other",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/gi, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^[.-]+|[.-]+$/g, ""))
    .filter((w) => w.length >= 3);
}

function extractJobKeywords(jobDescription: string): string[] {
  const counts = new Map<string, number>();
  for (const token of tokenize(jobDescription)) {
    if (STOP_WORDS.has(token) || /^\d+$/.test(token)) continue;
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 18)
    .map(([word]) => word);
}

export function evaluateAtsScore(
  data: DocumentData,
  lang: Locale,
  jobDescription = "",
): AtsScoreReport {
  const t = (id: string, en: string) => tr(lang, id, en);
  const { profile } = data;
  const visibleItems = (key: keyof typeof profile.items) =>
    (profile.items[key] ?? []).filter(
      (item) =>
        item.visible &&
        (item.title.trim() ||
          (item.organization ?? "").trim() ||
          item.body.trim() ||
          item.detail.trim()),
    );

  const summaries = visibleItems("summary");
  const experiences = visibleItems("experience");
  const educations = visibleItems("education");
  const projects = visibleItems("projects");
  const skills = visibleItems("skills");
  const links = visibleItems("links");

  const summaryText = summaries.map((s) => `${s.title} ${s.body}`).join(" ").trim();
  const expText = [...experiences, ...projects]
    .map((e) => `${e.title} ${e.organization ?? ""} ${e.detail} ${e.body}`)
    .join(" ")
    .trim();
  const allText = [
    profile.name,
    profile.headline ?? "",
    data.target,
    profile.email,
    profile.phone,
    profile.location,
    ...Object.values(profile.items)
      .flat()
      .filter((i) => i.visible)
      .map((i) => `${i.title} ${i.organization ?? ""} ${i.detail} ${i.body}`),
  ]
    .join(" ")
    .trim();

  const wordCount = allText ? allText.split(/\s+/).filter(Boolean).length : 0;

  // 1. Contact & Target Role (20 pts)
  const hasName = profile.name.trim().length >= 3;
  const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim());
  const hasPhone = profile.phone.replace(/\D/g, "").length >= 9;
  const hasLocation = profile.location.trim().length >= 2;
  const hasTarget = (profile.headline?.trim() || data.target.trim()).length >= 3;
  const hasLink = links.length > 0;
  const contactPts =
    (hasName ? 4 : 0) +
    (hasEmail ? 5 : 0) +
    (hasPhone ? 4 : 0) +
    (hasLocation ? 2 : 0) +
    (hasTarget ? 3 : 0) +
    (hasLink ? 2 : 0);

  // 2. Professional Summary (15 pts)
  const summaryWords = summaryText ? summaryText.split(/\s+/).filter(Boolean).length : 0;
  const summaryPts =
    summaryWords >= 25 && summaryWords <= 120
      ? 15
      : summaryWords >= 12
        ? 9
        : summaryWords > 0
          ? 5
          : 0;

  // 3. Experience / Projects depth (20 pts)
  const coreEntries = experiences.length + projects.length;
  const detailedEntries = [...experiences, ...projects].filter(
    (item) => item.body.trim().length >= 35,
  ).length;
  const expPts =
    coreEntries >= 2 && detailedEntries >= 2
      ? 20
      : coreEntries >= 1 && detailedEntries >= 1
        ? 13
        : coreEntries >= 1
          ? 7
          : 0;

  // 4. Quantifiable impact & action verbs (20 pts)
  const metricMatches =
    expText.match(/(?:\d+(?:[.,]\d+)?\s*(?:%|persen|x|kali|juta|rb|ribu|k|m|\+|jam|hari|bulan|minggu|pengguna|klien|proyek|tim|orang|users|clients|projects)|rp\s?\d+)/gi) ??
    [];
  const expTokens = tokenize(expText);
  const verbHits = new Set(expTokens.filter((tok) => ACTION_VERBS.has(tok))).size;
  const impactPts =
    (metricMatches.length >= 2 ? 12 : metricMatches.length === 1 ? 7 : 0) +
    (verbHits >= 2 ? 8 : verbHits === 1 ? 4 : 0);

  // 5. Education & Skills structure (15 pts)
  const skillsText = skills.map((s) => `${s.title} ${s.body}`).join(" ");
  const skillTokens = skillsText
    .split(/[,;•|\n/]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  const eduSkillPts =
    (educations.length >= 1 ? 7 : 0) +
    (skillTokens.length >= 4 ? 8 : skillTokens.length >= 2 ? 5 : skills.length >= 1 ? 3 : 0);

  // 6. ATS Readability & Length balance (10 pts)
  const lengthPts =
    wordCount >= 140 && wordCount <= 750
      ? 10
      : wordCount >= 80 && wordCount <= 950
        ? 6
        : wordCount > 0
          ? 3
          : 0;

  const checks: AtsCheckItem[] = [
    {
      id: "contact",
      passed: contactPts >= 16,
      points: contactPts,
      maxPoints: 20,
      label: t("Kontak, peran target & tautan", "Contact, target role & links"),
      tip:
        contactPts >= 16
          ? t("Identitas, kontak, dan peran target sudah terbaca jelas oleh ATS.", "Identity, contact info, and target role are ATS-ready.")
          : t("Lengkapi nama, email valid, nomor HP aktif, peran target, dan tautan LinkedIn/portofolio.", "Complete name, valid email, active phone, target role, and LinkedIn/portfolio link."),
    },
    {
      id: "summary",
      passed: summaryPts >= 12,
      points: summaryPts,
      maxPoints: 15,
      label: t("Ringkasan profil padat (25-120 kata)", "Focused summary (25-120 words)"),
      tip:
        summaryPts >= 12
          ? t(`Ringkasan profil ideal (${summaryWords} kata).`, `Summary length is well-balanced (${summaryWords} words).`)
          : t("Tulis ringkasan 2-4 kalimat berisi peran, keahlian utama, dan hasil yang pernah dicapai.", "Write a 2-4 sentence summary highlighting role, core skills, and key results."),
    },
    {
      id: "experience",
      passed: expPts >= 16,
      points: expPts,
      maxPoints: 20,
      label: t("Kedalaman pengalaman & proyek", "Experience & project depth"),
      tip:
        expPts >= 16
          ? t(`${coreEntries} entri pengalaman/proyek memiliki uraian yang cukup rinci.`, `${coreEntries} experience/project entries have solid detail.`)
          : t("Tambahkan minimal 2 pengalaman kerja, magang, atau proyek dengan uraian tugas yang jelas.", "Add at least 2 work, internship, or project entries with clear descriptions."),
    },
    {
      id: "impact",
      passed: impactPts >= 14,
      points: impactPts,
      maxPoints: 20,
      label: t("Angka pencapaian & kata kerja aksi", "Quantified impact & action verbs"),
      tip:
        impactPts >= 14
          ? t(`Ditemukan ${metricMatches.length} angka terukur dan ${verbHits} kata kerja aksi kuat.`, `Found ${metricMatches.length} quantified metrics and ${verbHits} strong action verbs.`)
          : t("Sertakan angka hasil (mis. 30%, 5 proyek, Rp20 juta) dan awali poin dengan kata kerja aktif seperti 'Merancang', 'Meningkatkan', atau 'Led'.", "Add measurable results (e.g. 30%, 5 projects) and start bullets with action verbs like 'Built', 'Improved', or 'Led'."),
    },
    {
      id: "edu-skills",
      passed: eduSkillPts >= 12,
      points: eduSkillPts,
      maxPoints: 15,
      label: t("Pendidikan & daftar keahlian ATS", "Education & ATS skills list"),
      tip:
        eduSkillPts >= 12
          ? t("Pendidikan dan daftar keahlian sudah terstruktur rapi.", "Education and structured skills list look great.")
          : t("Pastikan riwayat pendidikan terisi dan cantumkan minimal 4 keahlian/tools relevan dipisah koma.", "Include education history and at least 4 comma-separated relevant skills/tools."),
    },
    {
      id: "length",
      passed: lengthPts >= 8,
      points: lengthPts,
      maxPoints: 10,
      label: t("Panjang konten ideal 1-2 halaman A4", "Ideal 1-2 page A4 density"),
      tip:
        lengthPts >= 8
          ? t(`Total ${wordCount} kata, proporsional dan nyaman dipindai HRD.`, `${wordCount} words total, crisp and easy for recruiters to scan.`)
          : wordCount < 140
            ? t(`Baru ${wordCount} kata. Tambahkan detail pencapaian agar CV tidak terlihat kosong.`, `Only ${wordCount} words so far. Add concrete achievements so the CV feels substantive.`)
            : t(`Total ${wordCount} kata terlalu padat. Ringkas kalimat agar tetap maksimal 2 halaman A4.`, `${wordCount} words is dense. Trim phrasing to stay cleanly within 1-2 A4 pages.`),
    },
  ];

  const baseScore = checks.reduce((sum, c) => sum + c.points, 0);

  // Optional Job Description Keyword Matcher
  const jobTrim = jobDescription.trim();
  const keywords = jobTrim.length >= 20 ? extractJobKeywords(jobTrim) : [];
  const cvLower = allText.toLowerCase();
  const matched = keywords.filter((kw) => cvLower.includes(kw));
  const missing = keywords.filter((kw) => !cvLower.includes(kw));
  const keywordPct =
    keywords.length > 0 ? Math.round((matched.length / keywords.length) * 100) : 0;

  const finalScore = Math.max(0, Math.min(100, baseScore));
  const grade: AtsScoreReport["grade"] =
    finalScore >= 80 ? "strong" : finalScore >= 60 ? "good" : "needs-work";

  return {
    score: finalScore,
    grade,
    wordCount,
    checks,
    keywordMatch: {
      hasJobText: keywords.length > 0,
      percentage: keywordPct,
      matched,
      missing,
    },
  };
}
