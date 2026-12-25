"use client";

import type { ReactNode } from "react";
import {
  ATTACHMENT_OPTIONS,
  LINKEDIN_GOAL_OPTIONS,
  LINKEDIN_SECTION_OPTIONS,
  type CvIntakeData,
} from "@/lib/cv-intake";
import { PhoneFold } from "./phone-fold";

/** Isian yang hanya muncul untuk layanan tertentu di halaman form pesanan. */
type ServiceFieldsProps = {
  form: CvIntakeData;
  patch: <K extends keyof CvIntakeData>(key: K, value: CvIntakeData[K]) => void;
  errors: Record<string, string>;
  t: (id: string, en: string) => string;
};

function Field({
  label,
  error,
  hint,
  full = false,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  full?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={`intake-field${full ? " is-full" : ""}${error ? " has-error" : ""}`}>
      <span>{label}</span>
      {children}
      {hint && !error && <small className="intake-field-hint">{hint}</small>}
      {error && <small className="intake-field-err">{error}</small>}
    </label>
  );
}

function RequiredNote({ t }: Pick<ServiceFieldsProps, "t">) {
  return (
    <p>
      {t(
        "Kolom bertanda * wajib diisi. Sisanya boleh kamu lewati.",
        "Fields marked with * are required. You can skip the rest.",
      )}
    </p>
  );
}

function LanguageField({ form, patch, t, label }: ServiceFieldsProps & { label: string }) {
  return (
    <Field label={label}>
      <select
        value={form.cvLanguage}
        onChange={(e) => patch("cvLanguage", e.target.value as CvIntakeData["cvLanguage"])}
      >
        <option value="Indonesia">{t("Bahasa Indonesia", "Indonesian")}</option>
        <option value="Inggris">{t("Bahasa Inggris", "English")}</option>
        <option value="Keduanya (ID + EN)">{t("Keduanya", "Both")}</option>
      </select>
    </Field>
  );
}

function TargetRoleField({ form, patch, errors, t }: ServiceFieldsProps) {
  return (
    <Field label={t("Posisi yang dituju *", "Target role *")} error={errors.targetRole}>
      <input
        required
        aria-invalid={Boolean(errors.targetRole)}
        value={form.targetRole}
        onChange={(e) => patch("targetRole", e.target.value)}
        placeholder={t("Misal: Digital Marketing", "e.g. Digital Marketing")}
      />
    </Field>
  );
}

function ContactAndNotes({ form, patch, errors, t }: ServiceFieldsProps) {
  return (
    <section className="intake-group">
      <div className="intake-group-head">
        <h2>{t("Kontak Kamu", "Your Contact")}</h2>
      </div>
      <div className="intake-grid">
        <Field label={t("Nama lengkap *", "Full name *")} error={errors.fullName}>
          <input
            required
            autoComplete="name"
            aria-invalid={Boolean(errors.fullName)}
            value={form.fullName}
            onChange={(e) => patch("fullName", e.target.value)}
            placeholder="Raka Pratama"
          />
        </Field>
        <Field label={t("Nomor WhatsApp aktif *", "Active WhatsApp *")} error={errors.phone}>
          <input
            required
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            aria-invalid={Boolean(errors.phone)}
            value={form.phone}
            onChange={(e) => patch("phone", e.target.value)}
            placeholder="08xxxxxxxxxx"
          />
        </Field>
        <Field label="Email *" error={errors.email}>
          <input
            required
            type="email"
            inputMode="email"
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            value={form.email}
            onChange={(e) => patch("email", e.target.value)}
            placeholder="nama@email.com"
          />
        </Field>
        <Field label={t("Dibutuhkan kapan?", "When do you need it?")}>
          <input
            value={form.deadline}
            onChange={(e) => patch("deadline", e.target.value)}
            placeholder={t("Misal: 2 hari lagi", "e.g. In 2 days")}
          />
        </Field>
        <Field label={t("Catatan untuk tim", "Notes for the team")} full>
          <textarea
            rows={2}
            value={form.specialNotes}
            onChange={(e) => patch("specialNotes", e.target.value)}
            placeholder={t("Opsional", "Optional")}
          />
        </Field>
      </div>
    </section>
  );
}

export function LinkedInOrderFields(props: ServiceFieldsProps) {
  const { form, patch, errors, t } = props;
  const hasAccount = form.linkedinStatus === "Sudah punya akun";
  const goalEn: Record<string, string> = {
    "Cari kerja": "Find a job",
    "Cari klien / proyek": "Find clients / projects",
    "Personal branding": "Personal branding",
  };
  const sectionEn: Record<string, string> = {
    Headline: "Headline",
    "Tentang (About)": "About",
    Pengalaman: "Experience",
    "Keahlian (Skills)": "Skills",
  };
  return (
    <>
      <section className="intake-group is-first">
        <div className="intake-group-head">
          <h2>{t("Profil LinkedIn", "LinkedIn Profile")}</h2>
          <RequiredNote t={t} />
        </div>
        <div className="intake-grid">
          <Field label={t("Sudah punya akun LinkedIn? *", "Do you have a LinkedIn account? *")}>
            <select
              value={form.linkedinStatus}
              onChange={(e) =>
                patch("linkedinStatus", e.target.value as CvIntakeData["linkedinStatus"])
              }
            >
              <option value="Sudah punya akun">{t("Sudah punya akun", "Yes, I have one")}</option>
              <option value="Belum punya akun">{t("Belum punya akun", "No account yet")}</option>
            </select>
          </Field>
          {hasAccount ? (
            <Field
              label={t("Tautan profil LinkedIn *", "LinkedIn profile link *")}
              error={errors.linkedinUrl}
            >
              <input
                required
                type="url"
                inputMode="url"
                aria-invalid={Boolean(errors.linkedinUrl)}
                value={form.linkedinUrl}
                onChange={(e) => patch("linkedinUrl", e.target.value)}
                placeholder="linkedin.com/in/namamu"
              />
            </Field>
          ) : (
            <p className="intake-service-note">
              {t(
                "Tidak apa-apa. Buat akunnya sendiri dulu, lalu tempel teks yang kami kirim.",
                "That is fine. Create the account yourself, then paste the text we send you.",
              )}
            </p>
          )}
          <TargetRoleField {...props} />
          <Field label={t("Tujuan profil", "Profile goal")}>
            <select
              value={form.linkedinGoal}
              onChange={(e) => patch("linkedinGoal", e.target.value)}
            >
              {LINKEDIN_GOAL_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {t(opt, goalEn[opt])}
                </option>
              ))}
            </select>
          </Field>
          <LanguageField {...props} label={t("Bahasa profil", "Profile language")} />
        </div>
        <p className="intake-service-note">
          {t(
            "Hasilnya teks siap tempel. Kami tidak pernah meminta kata sandi LinkedIn kamu.",
            "You receive ready-to-paste text. We never ask for your LinkedIn password.",
          )}
        </p>
      </section>

      <section className="intake-group">
        <div className="intake-group-head">
          <h2>{t("Bahan Penulisan", "Writing Material")}</h2>
          <p>
            {t(
              "Semua di bagian ini opsional, tapi membuat hasilnya lebih pas.",
              "Everything here is optional, but it makes the result fit you better.",
            )}
          </p>
        </div>
        <div className="intake-grid">
          <fieldset className="intake-field is-full intake-fieldset">
            <legend>{t("Bagian yang ingin dirombak", "Sections to rewrite")}</legend>
            <div className="intake-check-list is-two">
              {LINKEDIN_SECTION_OPTIONS.map((opt) => (
                <label key={opt} className="intake-check-row">
                  <input
                    type="checkbox"
                    checked={form.linkedinSections.includes(opt)}
                    onChange={() =>
                      patch(
                        "linkedinSections",
                        form.linkedinSections.includes(opt)
                          ? form.linkedinSections.filter((x) => x !== opt)
                          : [...form.linkedinSections, opt],
                      )
                    }
                  />
                  <span>{t(opt, sectionEn[opt])}</span>
                </label>
              ))}
            </div>
            <small className="intake-field-hint">
              {t("Belum yakin? Kosongkan, kami yang pilihkan.", "Not sure? Leave blank and we will choose.")}
            </small>
          </fieldset>
          {hasAccount && (
            <Field label={t("Teks Tentang (About) sekarang", "Your current About text")} full>
              <textarea
                rows={3}
                maxLength={3000}
                value={form.linkedinAbout}
                onChange={(e) => patch("linkedinAbout", e.target.value)}
                placeholder={t("Salin dari profilmu. Kosongkan kalau belum ada.", "Copy it from your profile. Leave blank if empty.")}
              />
            </Field>
          )}
          <Field label={t("3 pencapaian yang ingin ditonjolkan", "3 achievements to highlight")} full>
            <textarea
              rows={3}
              maxLength={2000}
              value={form.achievements}
              onChange={(e) => patch("achievements", e.target.value)}
              placeholder={t(
                "Misal: 1. Mengelola 20 konten per bulan  2. Juara 2 lomba bisnis  3. Sertifikat Google Ads",
                "e.g. 1. Managed 20 posts per month  2. 2nd place, business case  3. Google Ads certificate",
              )}
            />
          </Field>
        </div>
      </section>

      <ContactAndNotes {...props} />
    </>
  );
}

export function ReviewOrderFields(props: ServiceFieldsProps) {
  const { form, patch, errors, t } = props;
  const fileOption = ATTACHMENT_OPTIONS[0];
  const sendsFile = form.attachments.includes(fileOption);
  return (
    <>
      <section className="intake-group is-first">
        <div className="intake-group-head">
          <h2>{t("CV yang Direview", "CV to Review")}</h2>
          <RequiredNote t={t} />
        </div>
        <div className="intake-grid">
          <TargetRoleField {...props} />
          <Field
            label={sendsFile ? t("Tautan CV", "CV link") : t("Tautan CV *", "CV link *")}
            error={errors.oldCvLink}
            hint={t("Google Drive atau lainnya. Pastikan bisa dibuka siapa saja.", "Google Drive or similar. Make sure anyone can open it.")}
          >
            <input
              type="url"
              inputMode="url"
              aria-invalid={Boolean(errors.oldCvLink)}
              value={form.oldCvLink}
              onChange={(e) => patch("oldCvLink", e.target.value)}
              placeholder="https://drive.google.com/..."
            />
          </Field>
          <label className="intake-check-row intake-field-full-row">
            <input
              type="checkbox"
              checked={sendsFile}
              onChange={() => {
                patch(
                  "attachments",
                  sendsFile
                    ? form.attachments.filter((x) => x !== fileOption)
                    : [...form.attachments, fileOption],
                );
                // Pesan "tautan wajib" tidak berlaku lagi setelah pilihan ini berubah.
                patch("oldCvLink", form.oldCvLink);
              }}
            />
            <span>{t("File CV saya kirim lewat WhatsApp saja", "I will send the CV file on WhatsApp")}</span>
          </label>
          <Field label={t("Apa yang ingin dinilai?", "What should we look at?")} full>
            <textarea
              rows={3}
              maxLength={1500}
              value={form.reviewFocus}
              onChange={(e) => patch("reviewFocus", e.target.value)}
              placeholder={t(
                "Misal: sering tidak dipanggil interview, atau ragu susunannya sudah pas",
                "e.g. I rarely get interview calls, or I am unsure about the layout",
              )}
            />
          </Field>
          <Field label={t("Link atau syarat lowongan", "Job link or requirements")} full>
            <textarea
              rows={2}
              value={form.jobDescription}
              onChange={(e) => patch("jobDescription", e.target.value)}
              placeholder={t("Opsional", "Optional")}
            />
          </Field>
        </div>
      </section>

      <ContactAndNotes {...props} />
    </>
  );
}

export function CoverLetterFields({ form, patch, errors, t }: ServiceFieldsProps) {
  return (
    <section className="intake-group">
      <div className="intake-group-head">
        <h2>{t("Surat Lamaran", "Cover Letter")}</h2>
        <p>
          {t(
            "Satu surat untuk satu lowongan. Posisinya mengikuti isian di atas.",
            "One letter for one job. It uses the role you entered above.",
          )}
        </p>
      </div>
      <div className="intake-grid">
        <Field
          label={t("Perusahaan atau instansi tujuan *", "Company or institution *")}
          error={errors.letterCompany}
        >
          <input
            required
            aria-invalid={Boolean(errors.letterCompany)}
            value={form.letterCompany}
            onChange={(e) => patch("letterCompany", e.target.value)}
            placeholder={t("Misal: PT Karya Mandiri", "e.g. Acme Ltd")}
          />
        </Field>
        <PhoneFold
          label={t("Detail surat lamaran", "Cover letter details")}
          hint={t("Penerima, sumber lowongan, alasan melamar", "Recipient, job source, why you apply")}
          closeLabel={t("Tutup bagian ini", "Hide this part")}
          filled={Boolean(
            form.letterRecipient || form.letterJobSource || form.letterReason || form.letterStartDate,
          )}
        >
          <Field label={t("Ditujukan kepada", "Addressed to")}>
            <input
              value={form.letterRecipient}
              onChange={(e) => patch("letterRecipient", e.target.value)}
              placeholder={t("Misal: HRD atau nama penerima", "e.g. HR or the recipient's name")}
            />
          </Field>
          <Field label={t("Tahu lowongan dari mana?", "Where did you find the job?")}>
            <input
              value={form.letterJobSource}
              onChange={(e) => patch("letterJobSource", e.target.value)}
              placeholder={t("Misal: LinkedIn, JobStreet, Instagram", "e.g. LinkedIn, JobStreet, Instagram")}
            />
          </Field>
          <Field label={t("Bisa mulai kerja kapan?", "When can you start?")}>
            <input
              value={form.letterStartDate}
              onChange={(e) => patch("letterStartDate", e.target.value)}
              placeholder={t("Misal: Segera", "e.g. Immediately")}
            />
          </Field>
          <Field label={t("Kenapa ingin melamar di sana?", "Why do you want to work there?")} full>
            <textarea
              rows={3}
              maxLength={1500}
              value={form.letterReason}
              onChange={(e) => patch("letterReason", e.target.value)}
              placeholder={t(
                "Tulis bebas, tim kami yang merapikan kalimatnya",
                "Write freely, our team will polish the wording",
              )}
            />
          </Field>
        </PhoneFold>
      </div>
    </section>
  );
}
