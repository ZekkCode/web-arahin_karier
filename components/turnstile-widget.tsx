"use client";

import { useEffect, useRef } from "react";

type TurnstileApi = {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string;
      theme?: "light" | "dark" | "auto";
      size?: "normal" | "compact" | "flexible";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ) => string;
  remove?: (id: string) => void;
  reset?: (id: string) => void;
};

let turnstileScriptPromise: Promise<void> | null = null;

function ensureTurnstileScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  const win = window as unknown as { turnstile?: TurnstileApi };
  if (win.turnstile) return Promise.resolve();
  if (turnstileScriptPromise) return turnstileScriptPromise;

  turnstileScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(
      "cf-turnstile-api-script",
    ) as HTMLScriptElement | null;
    if (existing) {
      if (win.turnstile) {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => reject(new Error("TURNSTILE_LOAD_FAILED")),
        { once: true },
      );
      return;
    }

    const script = document.createElement("script");
    script.id = "cf-turnstile-api-script";
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      turnstileScriptPromise = null;
      reject(new Error("TURNSTILE_LOAD_FAILED"));
    };
    document.head.appendChild(script);
  });

  return turnstileScriptPromise;
}

export function TurnstileWidget({
  siteKey,
  onToken,
  resetKey = 0,
  theme = "light",
  size = "flexible",
  className = "turnstile-widget-slot",
  ariaLabel = "Verifikasi keamanan Cloudflare Turnstile",
}: {
  siteKey: string;
  onToken: (token: string) => void;
  resetKey?: number;
  theme?: "light" | "dark" | "auto";
  size?: "normal" | "compact" | "flexible";
  className?: string;
  ariaLabel?: string;
}) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const onTokenRef = useRef(onToken);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!siteKey || !boxRef.current) return;
    let cancelled = false;
    let widgetId = "";
    const container = boxRef.current;

    void ensureTurnstileScript()
      .then(() => {
        if (cancelled) return;
        const api = (window as unknown as { turnstile?: TurnstileApi })
          .turnstile;
        if (!api || !container) return;
        container.innerHTML = "";
        widgetId = api.render(container, {
          sitekey: siteKey,
          theme,
          size,
          callback: (token) => onTokenRef.current(token),
          "expired-callback": () => onTokenRef.current(""),
          "error-callback": () => onTokenRef.current(""),
        });
      })
      .catch(() => {
        onTokenRef.current("");
      });

    return () => {
      cancelled = true;
      const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
      if (widgetId && api?.remove) {
        try {
          api.remove(widgetId);
        } catch {
          // ignore unmount cleanup errors
        }
      }
    };
  }, [siteKey, resetKey, theme, size]);

  if (!siteKey) return null;

  return <div ref={boxRef} className={className} aria-label={ariaLabel} />;
}
