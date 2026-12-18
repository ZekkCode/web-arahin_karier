"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Clock, MapPin, MessageCircle, Send } from "lucide-react";
import { tr, type Locale } from "@/lib/model";
import { normalizeWhatsAppNumber } from "@/lib/service-config";
import { WhatsAppIcon } from "./common";
import { PublicPageShell } from "./public-page-shell";
import { TurnstileWidget } from "./turnstile-widget";

export function ContactPageClient({
  initialLang,
  signedIn,
  whatsappNumber,
  turnstileSiteKey = "",
}: {
  initialLang: Locale;
  signedIn: boolean;
  whatsappNumber: string;
  turnstileSiteKey?: string;
}) {
  const [lang, setLang] = useState<Locale>(initialLang);
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("jasa-cv");
  const [messageText, setMessageText] = useState("");
  const [sentUrl, setSentUrl] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [widgetKey, setWidgetKey] = useState(0);

  const t = (id: string, en: string) => tr(lang, id, en);
  const cleanPhone = normalizeWhatsAppNumber(whatsappNumber);

  async function onSubmit(event: FormEvent) {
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

    if (turnstileSiteKey) {
      if (!turnstileToken) {
        setErrorMsg(
          t(
            "Tunggu verifikasi keamanan selesai sebelum mengirim pesan.",
            "Wait for the security verification check before sending your message.",
          ),
        );
        return;
      }
      setBusy(true);
      try {
        const res = await fetch("/api/turnstile/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: turnstileToken }),
        });
        if (!res.ok) {
          setTurnstileToken("");
          setWidgetKey((k) => k + 1);
          setErrorMsg(
            t(
              "Verifikasi keamanan kedaluwarsa. Ulangi verifikasi lalu kirim lagi.",
              "Security check expired. Please verify again and retry.",
            ),
          );
          return;
        }
        setTurnstileToken("");
        setWidgetKey((k) => k + 1);
      } catch {
        setErrorMsg(
          t(
            "Koneksi terganggu saat verifikasi keamanan. Coba lagi.",
            "Connection dropped during security check. Try again.",
          ),
        );
        return;
      } finally {
        setBusy(false);
      }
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
          <h1>{t("Kontak & Bantuan", "Contact & Support")}</h1>
          <p className="subpage-lead">
            {t(
              "Ada kendala order, akun, atau pembayaran? Chat kami di WhatsApp.",
              "Need help with an order, account, or payment? Message us on WhatsApp.",
            )}
          </p>
        </div>
      </section>

      <section className="subpage-section">
        <div className="landing-inner contact-grid">
          <div className="contact-info-list">
            <div className="contact-info-row">
              <MessageCircle size={18} strokeWidth={2} aria-hidden="true" />
              <div>
                <h2>{t("WhatsApp Resmi", "Official WhatsApp")}</h2>
                <p className="muted">
                  {t(
                    "Jalur tercepat untuk tanya paket CV, kirim bukti transfer, atau cek kendala akun.",
                    "Fastest channel for CV orders, transfer confirmation, and account support.",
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
            </div>

            <div className="contact-info-row">
              <Clock size={18} strokeWidth={2} aria-hidden="true" />
              <div>
                <h2>{t("Jam Balas", "Reply Hours")}</h2>
                <p className="muted">
                  {t(
                    "Senin sampai Sabtu, 09.00 - 21.00 WIB. Pesan di luar jam ini dibalas hari kerja berikutnya.",
                    "Monday to Saturday, 09:00 - 21:00 WIB. After-hours messages are answered the next business day.",
                  )}
                </p>
              </div>
            </div>

            <div className="contact-info-row">
              <MapPin size={18} strokeWidth={2} aria-hidden="true" />
              <div>
                <h2>{t("Lokasi", "Location")}</h2>
                <p className="muted">
                  ZekkTech · Mojokerto, Jawa Timur, Indonesia
                </p>
                <p className="muted">
                  <Link href="/refund" className="auth-inline-link">
                    {t("Kebijakan Refund", "Refund Policy")}
                  </Link>{" "}
                  ·{" "}
                  <Link href="/privacy" className="auth-inline-link">
                    {t("Privasi", "Privacy")}
                  </Link>
                </p>
              </div>
            </div>
          </div>

          <section className="contact-form-col">
            <h2>{t("Tulis Pesan Singkat", "Send a Quick Message")}</h2>
            <p className="muted">
              {t(
                "Isi kolom di bawah, lalu pesan langsung terbuka di WhatsApp kami.",
                "Fill in the fields below to open a pre-filled WhatsApp message.",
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

              {turnstileSiteKey && (
                <TurnstileWidget
                  siteKey={turnstileSiteKey}
                  onToken={setTurnstileToken}
                  resetKey={widgetKey}
                  className="auth-turnstile-slot"
                />
              )}

              <button
                type="submit"
                className="btn-tactile auth-submit-btn"
                disabled={busy || (Boolean(turnstileSiteKey) && !turnstileToken)}
              >
                <Send size={15} strokeWidth={2} aria-hidden="true" />
                <span>
                  {busy
                    ? t("Memverifikasi...", "Verifying...")
                    : t("Lanjut Kirim via WhatsApp", "Send via WhatsApp")}
                </span>
              </button>
            </form>
          </section>
        </div>
      </section>
    </PublicPageShell>
  );
}
