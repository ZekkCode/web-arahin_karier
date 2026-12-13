"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Sparkles,
  X,
} from "lucide-react";
import { tr, type Locale } from "@/lib/model";

export type TourStep = {
  id: string;
  selector: string;
  badge: readonly [string, string];
  title: readonly [string, string];
  body: readonly [string, string];
  ctaLabel?: readonly [string, string];
  ctaHref?: string;
};

type RectBox = {
  top: number;
  left: number;
  width: number;
  height: number;
};

function readDoneFlag(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeDoneFlag(key: string) {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // ignore private browsing quota errors
  }
}

export function GuidedTour({
  storageKey,
  steps,
  lang,
  autoStartOnce = false,
  showFloatingTrigger = false,
  triggerLabelId = "Panduan 30 Detik",
  triggerLabelEn = "30-Sec Guide",
  openSignal = 0,
}: {
  storageKey: string;
  steps: readonly TourStep[];
  lang: Locale;
  autoStartOnce?: boolean;
  showFloatingTrigger?: boolean;
  triggerLabelId?: string;
  triggerLabelEn?: string;
  openSignal?: number;
}) {
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [completedBefore, setCompletedBefore] = useState(false);
  const [ready, setReady] = useState(false);
  const [rect, setRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 720 });

  const t = (id: string, en: string) => tr(lang, id, en);
  const activeStep = steps[stepIndex] ?? steps[0];

  const finishTour = useCallback(() => {
    writeDoneFlag(storageKey);
    setCompletedBefore(true);
    setOpen(false);
  }, [storageKey]);

  const startTour = useCallback(() => {
    setStepIndex(0);
    setOpen(true);
  }, []);

  // Hydrate completion state & optional 1x auto-start (collision-safe with PromoPopup)
  useEffect(() => {
    const done = readDoneFlag(storageKey);
    const raf = window.requestAnimationFrame(() => {
      setCompletedBefore(done);
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      setReady(true);
    });
    let timer: number | undefined;
    if (autoStartOnce && !done && steps.length > 0) {
      timer = window.setTimeout(() => {
        // Avoid colliding if a modal or promo popup is currently visible
        const hasModal = Boolean(
          document.querySelector(".promo-popup-backdrop, .modal-backdrop"),
        );
        if (!hasModal) {
          setStepIndex(0);
          setOpen(true);
        }
      }, 950);
    }
    return () => {
      window.cancelAnimationFrame(raf);
      if (timer) window.clearTimeout(timer);
    };
  }, [autoStartOnce, storageKey, steps.length]);

  // Allow parent toolbar buttons to open tour on demand
  useEffect(() => {
    if (openSignal <= 0) return;
    const raf = window.requestAnimationFrame(() => {
      setStepIndex(0);
      setOpen(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [openSignal]);

  // Measure target element & smoothly bring it into view
  useEffect(() => {
    if (!open || !activeStep) return;

    const updateBounds = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const el = document.querySelector<HTMLElement>(activeStep.selector);
      if (!el) {
        setRect(null);
        return;
      }
      const box = el.getBoundingClientRect();
      if (box.width < 4 || box.height < 4) {
        setRect(null);
        return;
      }
      const pad = 8;
      setRect({
        top: Math.max(8, box.top - pad),
        left: Math.max(8, box.left - pad),
        width: Math.min(window.innerWidth - 16, box.width + pad * 2),
        height: Math.min(window.innerHeight - 16, box.height + pad * 2),
      });
    };

    const el = document.querySelector<HTMLElement>(activeStep.selector);
    if (el) {
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      el.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "center",
      });
    }

    const t1 = window.setTimeout(updateBounds, 120);
    const t2 = window.setTimeout(updateBounds, 420);
    window.addEventListener("scroll", updateBounds, { passive: true });
    window.addEventListener("resize", updateBounds);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("scroll", updateBounds);
      window.removeEventListener("resize", updateBounds);
    };
  }, [open, activeStep]);

  // Keyboard navigation (Esc, ArrowRight, ArrowLeft)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        finishTour();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        if (stepIndex < steps.length - 1) {
          setStepIndex((i) => i + 1);
        } else {
          finishTour();
        }
      } else if (event.key === "ArrowLeft" && stepIndex > 0) {
        event.preventDefault();
        setStepIndex((i) => i - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, stepIndex, steps.length, finishTour]);

  if (!ready || steps.length === 0) return null;

  // Smart card placement that stays cleanly inside the viewport
  const cardWidth = Math.min(360, viewport.w - 24);
  const estimatedCardHeight = 250;
  let cardTop = Math.max(16, (viewport.h - estimatedCardHeight) / 2);
  let cardLeft = Math.max(12, (viewport.w - cardWidth) / 2);

  if (rect) {
    const spaceBelow = viewport.h - (rect.top + rect.height);
    const spaceAbove = rect.top;
    if (spaceBelow >= estimatedCardHeight + 18) {
      cardTop = rect.top + rect.height + 14;
    } else if (spaceAbove >= estimatedCardHeight + 18) {
      cardTop = Math.max(12, rect.top - estimatedCardHeight - 14);
    } else {
      cardTop = Math.max(
        12,
        Math.min(viewport.h - estimatedCardHeight - 12, viewport.h - estimatedCardHeight - 16),
      );
    }
    const desiredLeft = rect.left + rect.width / 2 - cardWidth / 2;
    cardLeft = Math.max(12, Math.min(viewport.w - cardWidth - 12, desiredLeft));
  }

  const isLast = stepIndex === steps.length - 1;

  return (
    <>
      {showFloatingTrigger && !open && (
        <button
          type="button"
          className={`tour-trigger-pill${completedBefore ? " is-compact" : ""}`}
          onClick={startTour}
          aria-label={t(triggerLabelId, triggerLabelEn)}
        >
          <Compass size={16} strokeWidth={2.2} aria-hidden="true" />
          <span>
            {completedBefore
              ? t("Panduan", "Guide")
              : t(triggerLabelId, triggerLabelEn)}
          </span>
        </button>
      )}

      {open && activeStep && (
        <div
          className="tour-gate-layer"
          role="dialog"
          aria-modal="true"
          aria-label={t(activeStep.title[0], activeStep.title[1])}
        >
          <div
            className="tour-gate-scrim"
            onClick={finishTour}
            aria-hidden="true"
          />

          {rect && (
            <div
              className="tour-spotlight-ring"
              aria-hidden="true"
              style={{
                top: `${rect.top}px`,
                left: `${rect.left}px`,
                width: `${rect.width}px`,
                height: `${rect.height}px`,
              }}
            />
          )}

          <div
            className="tour-popover-card"
            style={{
              top: `${cardTop}px`,
              left: `${cardLeft}px`,
              width: `${cardWidth}px`,
            }}
          >
            <div className="tour-popover-head">
              <span className="tour-step-badge">
                <Sparkles size={13} strokeWidth={2.2} aria-hidden="true" />
                <span>
                  {t(activeStep.badge[0], activeStep.badge[1])} ·{" "}
                  {stepIndex + 1}/{steps.length}
                </span>
              </span>
              <button
                type="button"
                className="tour-close-btn"
                onClick={finishTour}
                aria-label={t("Tutup panduan", "Close guide")}
              >
                <X size={16} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>

            <h3 className="tour-popover-title">
              {t(activeStep.title[0], activeStep.title[1])}
            </h3>
            <p className="tour-popover-body">
              {t(activeStep.body[0], activeStep.body[1])}
            </p>

            {activeStep.ctaHref && activeStep.ctaLabel && (
              <div className="tour-popover-quick">
                <Link
                  href={activeStep.ctaHref}
                  className="tour-quick-link"
                  onClick={finishTour}
                >
                  <span>
                    {t(activeStep.ctaLabel[0], activeStep.ctaLabel[1])}
                  </span>
                  <ArrowRight size={14} strokeWidth={2.2} aria-hidden="true" />
                </Link>
              </div>
            )}

            <div className="tour-popover-foot">
              <div className="tour-dots" aria-hidden="true">
                {steps.map((s, idx) => (
                  <span
                    key={s.id}
                    className={`tour-dot${idx === stepIndex ? " is-active" : ""}${idx < stepIndex ? " is-done" : ""}`}
                  />
                ))}
              </div>

              <div className="tour-nav-group">
                {stepIndex > 0 ? (
                  <button
                    type="button"
                    className="tour-nav-btn is-secondary"
                    onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  >
                    <ArrowLeft size={14} strokeWidth={2.2} aria-hidden="true" />
                    <span>{t("Kembali", "Back")}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="tour-nav-btn is-ghost"
                    onClick={finishTour}
                  >
                    {t("Lewati", "Skip")}
                  </button>
                )}

                <button
                  type="button"
                  className="tour-nav-btn is-primary"
                  onClick={() => {
                    if (isLast) {
                      finishTour();
                    } else {
                      setStepIndex((i) => Math.min(steps.length - 1, i + 1));
                    }
                  }}
                >
                  {isLast ? (
                    <>
                      <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                      <span>{t("Siap, Mulai!", "Got it, Let's Go!")}</span>
                    </>
                  ) : (
                    <>
                      <span>{t("Lanjut", "Next")}</span>
                      <ArrowRight size={14} strokeWidth={2.2} aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
