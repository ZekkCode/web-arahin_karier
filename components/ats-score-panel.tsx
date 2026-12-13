"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Target,
} from "lucide-react";
import { evaluateAtsScore } from "@/lib/ats-score";
import { tr, type DocumentData, type Locale } from "@/lib/model";

export function AtsScorePanel({
  data,
  lang,
}: {
  data: DocumentData;
  lang: Locale;
}) {
  const [jobText, setJobText] = useState("");
  const t = (id: string, en: string) => tr(lang, id, en);

  const report = useMemo(
    () => evaluateAtsScore(data, lang, jobText),
    [data, lang, jobText],
  );

  const gradeLabel =
    report.grade === "strong"
      ? t("Sangat Siap ATS", "ATS Strong")
      : report.grade === "good"
        ? t("Cukup Baik, Bisa Ditingkatkan", "Good, Room to Polish")
        : t("Perlu Penyempurnaan", "Needs Improvement");

  return (
    <section
      className="ats-panel"
      aria-label={t("Analisis skor ATS langsung", "Live ATS score analysis")}
    >
      <div className="ats-score-hero">
        <div
          className={`ats-gauge is-${report.grade}`}
          style={{ ["--ats-pct" as string]: `${report.score}%` }}
          aria-label={`${report.score} / 100`}
        >
          <div className="ats-gauge-inner">
            <strong>{report.score}</strong>
            <span>/ 100</span>
          </div>
        </div>
        <div className="ats-score-summary">
          <span className={`ats-grade-pill is-${report.grade}`}>
            <Sparkles size={13} strokeWidth={2.2} aria-hidden="true" />
            {gradeLabel}
          </span>
          <h2>{t("Skor Kesiapan ATS Real-Time", "Real-Time ATS Readiness Score")}</h2>
          <p className="muted">
            {t(
              `Dihitung otomatis dari ${report.wordCount} kata tanpa batas kuota AI. Lengkapi checklist di bawah agar CV makin tajam.`,
              `Calculated live from ${report.wordCount} words with zero AI quota cost. Complete the checklist below to boost screening pass rate.`,
            )}
          </p>
        </div>
      </div>

      <ul className="ats-check-list">
        {report.checks.map((item) => (
          <li
            key={item.id}
            className={item.passed ? "ats-check-item is-pass" : "ats-check-item"}
          >
            <div className="ats-check-icon" aria-hidden="true">
              {item.passed ? (
                <CheckCircle2 size={17} strokeWidth={2.2} />
              ) : (
                <AlertCircle size={17} strokeWidth={2.2} />
              )}
            </div>
            <div className="ats-check-body">
              <div className="ats-check-row">
                <strong>{item.label}</strong>
                <span className="ats-check-pts">
                  {item.points}/{item.maxPoints}
                </span>
              </div>
              <p className="muted">{item.tip}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="ats-matcher-box">
        <div className="ats-matcher-head">
          <Target size={16} strokeWidth={2.2} aria-hidden="true" />
          <h3>{t("Pencocokan Kata Kunci Lowongan", "Job Description Keyword Matcher")}</h3>
        </div>
        <p className="muted">
          {t(
            "Tempel deskripsi lowongan incaranmu untuk melihat kata kunci penting yang sudah masuk vs yang belum ada di CV.",
            "Paste a target job description to compare matched vs missing keywords in your CV.",
          )}
        </p>
        <label htmlFor="ats-job-matcher" className="sr-only">
          {t("Deskripsi lowongan kerja", "Job description text")}
        </label>
        <textarea
          id="ats-job-matcher"
          rows={4}
          value={jobText}
          onChange={(e) => setJobText(e.target.value)}
          placeholder={t(
            "Contoh: Dicari Product Designer berpengalaman Figma, design system, user research, prototyping, dan kolaborasi engineer...",
            "e.g. Looking for a Product Designer skilled in Figma, design systems, user research, prototyping...",
          )}
        />

        {report.keywordMatch.hasJobText && (
          <div className="ats-matcher-results">
            <div className="ats-match-bar-row">
              <strong>
                {t("Kecocokan Kata Kunci:", "Keyword Match:")}{" "}
                {report.keywordMatch.percentage}%
              </strong>
              <span className="muted">
                {report.keywordMatch.matched.length}/
                {report.keywordMatch.matched.length +
                  report.keywordMatch.missing.length}{" "}
                {t("terdeteksi", "matched")}
              </span>
            </div>
            <div className="ats-match-progress">
              <div
                className="ats-match-progress-fill"
                style={{ width: `${report.keywordMatch.percentage}%` }}
              />
            </div>

            {report.keywordMatch.matched.length > 0 && (
              <div className="ats-kw-group">
                <span className="ats-kw-label">
                  {t("Sudah ada di CV:", "Found in CV:")}
                </span>
                <div className="ats-kw-chips">
                  {report.keywordMatch.matched.map((kw) => (
                    <span key={kw} className="ats-kw-chip is-hit">
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {report.keywordMatch.missing.length > 0 && (
              <div className="ats-kw-group">
                <span className="ats-kw-label">
                  {t("Belum muncul (pertimbangkan tambahkan bila sesuai fakta):", "Missing (add if truthful):")}
                </span>
                <div className="ats-kw-chips">
                  {report.keywordMatch.missing.map((kw) => (
                    <span key={kw} className="ats-kw-chip is-miss">
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
