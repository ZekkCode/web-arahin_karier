"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Clock, MapPin, MessageCircle, Send } from "lucide-react";
import { tr, type Locale } from "@/lib/model";
import { normalizeWhatsAppNumber } from "@/lib/service-config";
import { WhatsAppIcon } from "./common";
import { PublicPageShell } from "./public-page-shell";

export function ContactPageClient({
  initialLang,
  signedIn,
  whatsappNumber,
}: {
  initialLang: Locale;
  signedIn: boolean;
  whatsappNumber: string;
}) {
  const [lang, setLang] = useState<Locale>(initialLang);
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("jasa-cv");
  const [messageText, setMessageText] = useState("");
  const [sentUrl, setSentUrl] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const t = (id: string, en: string) => tr(lang, id, en);
  const cleanPhone = normalizeWhatsAppNumber(whatsappNumber);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMsg("");
    if (!name.trim() || messageText.trim().length < 6) {
      setErrorMsg(
        t(
          "Isi nama dan pesan singkat minimal 6 karakter terlebih dahulu.",
          "Please fill in your name and a brief message of at least 6 characters.",
        ),
      );
      return;
    }

    const topicLabels: Record<string, [string, string]> = {
      "jasa-cv": ["Pemesanan Jasa CV", "CV Service Inquiry"],
      billing: ["Bantuan Tagihan & Langganan", "Billing & Subscription Help"],
      editor: ["Kendala Editor / Akun", "Editor / Account Support"],
      other: ["Pertanyaan Umum", "General Question"],
    };
    const label = t(
      (topicLabels[topic] ?? topicLabels.other)[0],
      (topicLabels[topic] ?? topicLabels.other)[1],
    );
    const body =
      lang === "en"
        ? `Hi Arahin Karier team, I am ${name.trim()} (${label}). ${messageText.trim()}`
        : `Halo tim Arahin Karier, saya ${name.trim()} (${label}). ${messageText.trim()}`;
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(body)}`;
    setSentUrl(url);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <PublicPageShell
      initialLang={lang}
      signedIn={signedIn}
      activeNav="contact"
      onLangChange={setLang}
    >
      <section className="subpage-hero">
        <div className="landing-inner">
          <span className="subpage-eyebrow">{t("BANTUAN & KONTAK", "SUPPORT & CONTACT")}</span>
          <h1>{t("Hubungi tim Arahin Karier", "Contact the Arahin Karier team")}</h1>
          <p className="subpage-lead">
            {t(
              "Ada pertanyaan soal pemesanan Jasa CV, aktivasi paket Pro, verifikasi transfer, atau kendala akun? Kami siap membantu langsung lewat WhatsApp.",
              "Questions about CV Services, Pro plan activation, payment verification, or account help? Reach us directly on WhatsApp.",
            )}
          </p>
        </div>
      </section>

      <section className="subpage-section">
        <div className="landing-inner contact-grid">
          <div className="contact-info-stack">
            <article className="contact-info-card">
              <MessageCircle size={20} strokeWidth={2} aria-hidden="true" />
              <div>
                <h2>{t("WhatsApp Layanan & Bantuan", "WhatsApp Service & Support")}</h2>
                <p className="muted">
                  {t(
                    "Kanal tercepat untuk konsultasi paket Jasa CV, konfirmasi transfer manual, dan bantuan tagihan.",
                    "Fastest channel for CV Service consultations, transfer verification, and billing support.",
                  )}
                </p>
                <a
                  href={`https://wa.me/${cleanPhone}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="button outline contact-wa-link"
                >
                  <WhatsAppIcon size={16} brand />
                  <span>{t("Buka Chat WhatsApp", "Open WhatsApp Chat")}</span>
                </a>
              </div>
            </article>

            <article className="contact-info-card">
              <Clock size={20} strokeWidth={2} aria-hidden="true" />
              <div>
                <h2>{t("Jam Operasional", "Operating Hours")}</h2>
                <p className="muted">
                  {t(
                    "Senin sampai Sabtu, pukul 09.00 - 21.00 WIB. Pesan di luar jam operasional dibalas di hari kerja berikutnya.",
                    "Monday to Saturday, 09:00 - 21:00 WIB. Messages outside hours are answered the next business day.",
                  )}
                </p>
              </div>
            </article>

            <article className="contact-info-card">
              <MapPin size={20} strokeWidth={2} aria-hidden="true" />
              <div>
                <h2>{t("Lokasi Operasional", "Operations Location")}</h2>
                <p className="muted">
                  ZekkTech · Mojokerto, Jawa Timur, Indonesia
                </p>
                <p className="muted">
                  {t("Kebijakan terkait:", "Related policies:")}{" "}
                  <Link href="/refund" className="auth-inline-link">
                    {t("Kebijakan Refund", "Refund Policy")}
                  </Link>{" "}
                  ·{" "}
                  <Link href="/privacy" className="auth-inline-link">
                    {t("Privasi", "Privacy")}
                  </Link>
                </p>
              </div>
            </article>
          </div>

          <section className="billing-panel">
            <h2>{t("Kirim Pesan Cepat", "Send a Quick Message")}</h2>
            <p className="muted">
              {t(
                "Isi formulir singkat di bawah untuk menyusun pesan otomatis langsung ke WhatsApp resmi kami.",
                "Fill in the quick form below to open a pre-filled chat with our official WhatsApp.",
              )}
            </p>

            {errorMsg && <div className="notice">{errorMsg}</div>}
            {sentUrl && (
              <div className="notice auth-success-notice" role="status">
                {t(
                  "Draf pesan siap! Jika tab WhatsApp belum terbuka otomatis, ",
                  "Message ready! If WhatsApp did not open automatically, ",
                )}
                <a
                  href={sentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="auth-inline-link"
                >
                  {t("klik di sini", "click here")}
                </a>
                .
              </div>
            )}

            <form onSubmit={onSubmit} className="auth-form-stack" noValidate>
              <label className="auth-field">
                <span>{t("Nama Lengkap", "Full Name")}</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("Nama kamu", "Your name")}
                />
              </label>

              <label className="auth-field">
                <span>{t("Topik Bantuan", "Topic")}</span>
                <select value={topic} onChange={(e) => setTopic(e.target.value)}>
                  <option value="jasa-cv">
                    {t("Pemesanan Jasa CV & Karier", "CV & Career Service Order")}
                  </option>
                  <option value="billing">
                    {t("Tagihan, Midtrans & Aktivasi Paket Pro", "Billing, Midtrans & Pro Activation")}
                  </option>
                  <option value="editor">
                    {t("Kendala Akun atau Editor CV", "Account or CV Editor Issue")}
                  </option>
                  <option value="other">
                    {t("Pertanyaan Umum", "General Inquiry")}
                  </option>
                </select>
              </label>

              <label className="auth-field">
                <span>{t("Pesan", "Message")}</span>
                <textarea
                  rows={4}
                  required
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder={t(
                    "Ceritakan kebutuhanmu atau cantumkan nomor referensi pesanan jika terkait pembayaran...",
                    "Describe your question or include your order reference if related to payment...",
                  )}
                />
              </label>

              <button type="submit" className="btn-tactile auth-submit-btn">
                <Send size={15} strokeWidth={2} aria-hidden="true" />
                <span>{t("Lanjut Kirim via WhatsApp", "Send via WhatsApp")}</span>
              </button>
            </form>
          </section>
        </div>
      </section>
    </PublicPageShell>
  );
}
