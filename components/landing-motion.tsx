"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import AOS from "aos";
import "aos/dist/aos.css";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

type LandingMotionApi = {
  scrollToTarget: (id: string) => void;
  refreshTriggers: () => void;
};

const LandingMotionContext = createContext<LandingMotionApi>({
  scrollToTarget: () => {},
  refreshTriggers: () => {},
});

declare global {
  interface Window {
    __arahinMotion?: () => {
      triggers: number;
      lenisActive: boolean;
      aosActive: boolean;
      reducedMotion: boolean;
    };
  }
}

const STICKY_HEADER_OFFSET = 72;

export function useLandingMotion() {
  return useContext(LandingMotionContext);
}

export function LandingMotion({ children }: { children: ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null);
  const aosActiveRef = useRef(false);

  const scrollToTarget = useCallback((id: string) => {
    if (typeof window === "undefined") return;
    const cleanId = id.replace(/^#/, "");
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (cleanId === "top") {
      if (lenisRef.current && !reduced) {
        lenisRef.current.scrollTo(0, { duration: 0.9 });
      } else {
        window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      }
      return;
    }

    const el = document.getElementById(cleanId);
    if (!el) return;

    if (lenisRef.current && !reduced) {
      lenisRef.current.scrollTo(el, {
        offset: -STICKY_HEADER_OFFSET,
        duration: 0.85,
      });
    } else {
      const top =
        el.getBoundingClientRect().top + window.scrollY - STICKY_HEADER_OFFSET;
      window.scrollTo({
        top: Math.max(0, top),
        behavior: reduced ? "auto" : "smooth",
      });
    }
  }, []);

  const refreshTriggers = useCallback(() => {
    if (typeof window === "undefined") return;
    ScrollTrigger.refresh();
    if (aosActiveRef.current) {
      AOS.refresh();
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const isTouchPhone =
      window.matchMedia("(pointer: coarse)").matches &&
      window.innerWidth <= 767;

    let lenis: Lenis | null = null;
    let tick: ((time: number) => void) | null = null;

    // Initialize AOS (disabled automatically on prefers-reduced-motion: reduce)
    AOS.init({
      duration: 650,
      easing: "ease-out-cubic",
      offset: 48,
      once: true,
      mirror: false,
      disable: reducedQuery.matches,
    });
    aosActiveRef.current = !reducedQuery.matches;

    const handleScrollUpdate = () => {
      ScrollTrigger.update();
    };

    if (!reducedQuery.matches && !isTouchPhone) {
      lenis = new Lenis({
        autoRaf: false,
        lerp: 0.1,
        smoothWheel: true,
        syncTouch: false,
      });
      lenisRef.current = lenis;
      lenis.on("scroll", handleScrollUpdate);

      tick = (time: number) => {
        lenis?.raf(time * 1000);
      };
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    }

    // Intercept same-page anchor links (#template, #services, #features, #faq) cleanly
    const handleAnchorClick = (event: MouseEvent) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>(
        'a[href^="#"]',
      );
      if (!target) return;
      const hash = target.getAttribute("href");
      if (!hash || hash.length < 2) return;
      const id = hash.slice(1);
      if (!document.getElementById(id)) return;
      event.preventDefault();
      if (window.location.hash !== hash) {
        window.history.pushState(null, "", hash);
      }
      scrollToTarget(id);
    };

    document.addEventListener("click", handleAnchorClick);

    // Handle direct initial navigation to /#template or /#services
    let hashTimer: number | null = null;
    if (window.location.hash && window.location.hash.length > 1) {
      const targetId = window.location.hash.slice(1);
      hashTimer = window.setTimeout(() => {
        scrollToTarget(targetId);
      }, 60);
    }

    // Refresh ScrollTrigger & AOS measurements once web fonts finish loading
    let cancelled = false;
    let fontRaf = 0;
    void document.fonts?.ready.then(() => {
      if (cancelled) return;
      fontRaf = window.requestAnimationFrame(() => {
        if (cancelled) return;
        ScrollTrigger.refresh();
        if (aosActiveRef.current) AOS.refresh();
      });
    });

    window.__arahinMotion = () => ({
      triggers: ScrollTrigger.getAll().length,
      lenisActive: Boolean(lenisRef.current),
      aosActive: aosActiveRef.current,
      reducedMotion: reducedQuery.matches,
    });

    return () => {
      cancelled = true;
      if (hashTimer !== null) window.clearTimeout(hashTimer);
      if (fontRaf) window.cancelAnimationFrame(fontRaf);
      document.removeEventListener("click", handleAnchorClick);
      if (tick) gsap.ticker.remove(tick);
      if (lenis) {
        lenis.off("scroll", handleScrollUpdate);
        lenis.destroy();
      }
      lenisRef.current = null;
      aosActiveRef.current = false;
      delete window.__arahinMotion;
    };
  }, [scrollToTarget]);

  const value = useMemo(
    () => ({ scrollToTarget, refreshTriggers }),
    [scrollToTarget, refreshTriggers],
  );

  return (
    <LandingMotionContext.Provider value={value}>
      {children}
    </LandingMotionContext.Provider>
  );
}
