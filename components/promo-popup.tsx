"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import type { CmsPromoPopup } from "@/lib/cms";
import { tr, type Locale } from "@/lib/model";

const LAST_SHOWN_KEY = "arahin:promo-popup:last-shown";
const ROTATION_INDEX_KEY = "arahin:promo-popup:rotation-index";

function isExternalHref(href: string): boolean {
  const lower = href.trim().toLowerCase();
  return (
    lower.startsWith("https://") ||
    lower.startsWith("mailto:") ||
    lower.startsWith("tel:")
  );
}

function readStoredNumber(key: string): number | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredNumber(key: string, value: number) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function PromoPopup({
  promo = null,
  promos,
  lang,
  suppressed = false,
  forceOpen = false,
  onClosePreview,
}: {
  promo?: CmsPromoPopup | null;
  promos?: CmsPromoPopup[];
  lang: Locale;
  suppressed?: boolean;
  forceOpen?: boolean;
  onClosePreview?: () => void;
}) {
  const activePromos = useMemo(() => {
    if (forceOpen) {
      if (promo) return [promo];
      return promos ?? [];
    }
    const list = promos ?? (promo ? [promo] : []);
    return list.filter((item) => item.published);
  }, [forceOpen, promo, promos]);

  const [open, setOpen] = useState(false);
  const [dueSlot, setDueSlot] = useState<number | null>(null);
  const [shownSlot, setShownSlot] = useState(0);
  const [shownPromo, setShownPromo] = useState<CmsPromoPopup | null>(null);
  const [cycleSeed, setCycleSeed] = useState(0);
  const [closeReady, setCloseReady] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  const currentPromo = forceOpen ? (promo ?? activePromos[0] ?? null) : shownPromo;
  const visible = forceOpen ? Boolean(currentPromo) : open && Boolean(currentPromo);
  const canClose = forceOpen || closeReady;
  const t = (id: string, en: string) => tr(lang, id, en);

  const dismiss = useCallback(() => {
    if (forceOpen) {
      onClosePreview?.();
      return;
    }
    writeStoredNumber(LAST_SHOWN_KEY, Date.now());
    setOpen(false);
    setDueSlot(null);
    setCloseReady(false);
    setCycleSeed((n) => n + 1);
  }, [forceOpen, onClosePreview]);

  // 1) When closed, schedule next popup after `interval_minutes` (default 5 min)
  useEffect(() => {
    if (forceOpen || open || activePromos.length === 0) return;

    const params = new URLSearchParams(window.location.search);
    const previewParam = params.get("preview_promo");
    if (previewParam && cycleSeed === 0) {
      const requested = Number(previewParam);
      const slot =
        Number.isFinite(requested) && requested >= 1
          ? (Math.floor(requested) - 1) % activePromos.length
          : 0;
      const immediate = window.setTimeout(() => {
        setDueSlot(slot);
      }, 250);
      return () => window.clearTimeout(immediate);
    }

    const storedIndex = readStoredNumber(ROTATION_INDEX_KEY) ?? 0;
    const nextSlot = storedIndex % activePromos.length;
    const nextPromo = activePromos[nextSlot];
    const intervalMs = Math.max(1, nextPromo.interval_minutes || 5) * 60_000;
    const now = Date.now();
    const lastShown = readStoredNumber(LAST_SHOWN_KEY);

    let waitMs: number;
    if (lastShown === null || lastShown === 0) {
      writeStoredNumber(LAST_SHOWN_KEY, now);
      waitMs = intervalMs;
    } else {
      const elapsed = now - lastShown;
      waitMs = elapsed >= intervalMs ? 1200 : intervalMs - elapsed;
    }

    const timer = window.setTimeout(() => {
      setDueSlot(nextSlot);
    }, waitMs);

    return () => window.clearTimeout(timer);
  }, [forceOpen, open, activePromos, cycleSeed]);

  // 2) Reveal the scheduled promo slot when no other modal is open
  useEffect(() => {
    if (forceOpen || dueSlot === null || suppressed || activePromos.length === 0) {
      return;
    }
    const normalizedSlot = dueSlot % activePromos.length;
    const chosen = activePromos[normalizedSlot];
    const nextIndex = (normalizedSlot + 1) % activePromos.length;
    const raf = window.requestAnimationFrame(() => {
      writeStoredNumber(LAST_SHOWN_KEY, Date.now());
      writeStoredNumber(ROTATION_INDEX_KEY, nextIndex);
      setShownSlot(normalizedSlot);
      setShownPromo(chosen);
      setOpen(true);
      setDueSlot(null);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [forceOpen, dueSlot, suppressed, activePromos]);

  // 3) While popup stays open (not clicked/closed), auto-replace to the next poster every `interval_minutes`
  useEffect(() => {
    if (forceOpen || !open || !shownPromo || activePromos.length <= 1) return;

    const replaceMs = Math.max(1, shownPromo.interval_minutes || 5) * 60_000;
    const timer = window.setTimeout(() => {
      const nextSlot = (shownSlot + 1) % activePromos.length;
      const nextPromo = activePromos[nextSlot];
      const afterNext = (nextSlot + 1) % activePromos.length;
      writeStoredNumber(LAST_SHOWN_KEY, Date.now());
      writeStoredNumber(ROTATION_INDEX_KEY, afterNext);
      setShownSlot(nextSlot);
      setShownPromo(nextPromo);
    }, replaceMs);

    return () => window.clearTimeout(timer);
  }, [forceOpen, open, shownPromo, shownSlot, activePromos]);

  // 4) Reveal the compact close button after 3 seconds on live popup
  useEffect(() => {
    if (!visible || forceOpen) return;
    const delay = window.setTimeout(() => {
      setCloseReady(true);
    }, 3000);
    return () => window.clearTimeout(delay);
  }, [visible, forceOpen]);

  // Keyboard Escape dismissal
  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && canClose) {
        event.preventDefault();
        dismiss();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, canClose, dismiss]);

  if (!visible || !currentPromo) return null;

  const altText = t(currentPromo.title_id, currentPromo.title_en);
  const posterSrc = currentPromo.image_url || "/assets/promo-poster-cv.webp";
  const openBlank = currentPromo.open_in_new_tab && isExternalHref(currentPromo.cta_href);

  return (
    <div
      className="promo-popup-backdrop"
      role="presentation"
      onClick={(e) => {
        if (forceOpen && e.target === e.currentTarget) dismiss();
      }}
    >
      <div
        ref={dialogRef}
        className="promo-popup-card"
        role="dialog"
        aria-modal="true"
        aria-label={altText}
      >
        {canClose && (
          <button
            type="button"
            className="promo-popup-close"
            onClick={dismiss}
            aria-label={t("Tutup jendela promo", "Close promo popup")}
          >
            <X size={16} strokeWidth={2.2} aria-hidden="true" />
          </button>
        )}

        <a
          href={currentPromo.cta_href}
          target={openBlank ? "_blank" : undefined}
          rel={openBlank ? "noopener noreferrer" : undefined}
          className="promo-popup-poster-link"
          aria-label={altText}
          onClick={() => {
            if (!forceOpen) {
              writeStoredNumber(LAST_SHOWN_KEY, Date.now());
              setOpen(false);
              setDueSlot(null);
              setCloseReady(false);
              setCycleSeed((n) => n + 1);
            }
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={currentPromo.id}
            src={posterSrc}
            alt={altText}
            className="promo-popup-poster-img"
            loading="lazy"
            decoding="async"
          />
        </a>
      </div>
    </div>
  );
}
