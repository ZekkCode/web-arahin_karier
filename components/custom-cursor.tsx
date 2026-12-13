"use client";

import { useEffect } from "react";

export function CustomCursor() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const root = document.documentElement;
    const finePointer = window.matchMedia("(pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    const syncCursorClass = () => {
      if (finePointer.matches) {
        root.classList.add("has-custom-cursor");
      } else {
        root.classList.remove("has-custom-cursor");
      }
    };

    syncCursorClass();
    finePointer.addEventListener("change", syncCursorClass);

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      root.classList.add("cursor-pressing");

      if (!reducedMotion.matches && finePointer.matches) {
        const ripple = document.createElement("span");
        ripple.className = "cursor-click-ripple";
        ripple.setAttribute("aria-hidden", "true");
        ripple.style.left = `${event.clientX}px`;
        ripple.style.top = `${event.clientY}px`;
        document.body.appendChild(ripple);
        window.setTimeout(() => {
          ripple.remove();
        }, 440);
      }
    };

    const clearPressing = () => {
      root.classList.remove("cursor-pressing");
    };

    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", clearPressing, { passive: true });
    window.addEventListener("pointercancel", clearPressing, { passive: true });
    window.addEventListener("blur", clearPressing);

    return () => {
      finePointer.removeEventListener("change", syncCursorClass);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", clearPressing);
      window.removeEventListener("pointercancel", clearPressing);
      window.removeEventListener("blur", clearPressing);
      root.classList.remove("has-custom-cursor", "cursor-pressing");
    };
  }, []);

  return null;
}
