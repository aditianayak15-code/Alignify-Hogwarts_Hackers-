"use client";

import { useEffect } from "react";

/**
 * Small, calm motion effects that CSS cannot do alone:
 * cards tilt a little under the pointer, and a soft light follows it.
 * It uses one listener for the whole page and switches off for reduced-motion users.
 */
const TILT = ".lp-three__card, .lp-state, .ms, .pcard, .account__card, .agp, .dm__card";

export default function MotionFX() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;

    let frame = 0;
    let active: HTMLElement | null = null;
    let last: PointerEvent | null = null;

    function update() {
      frame = 0;
      if (!active || !last) return;
      const rect = active.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const x = Math.max(0, Math.min(1, (last.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (last.clientY - rect.top) / rect.height));
      active.style.setProperty("--rx", `${((0.5 - y) * 5).toFixed(2)}deg`);
      active.style.setProperty("--ry", `${((x - 0.5) * 6).toFixed(2)}deg`);
      active.style.setProperty("--mx", `${Math.round(x * 100)}%`);
      active.style.setProperty("--my", `${Math.round(y * 100)}%`);
    }

    function onMove(event: PointerEvent) {
      const target = (event.target as Element | null)?.closest?.(TILT) as HTMLElement | null;
      if (target !== active) {
        if (active) {
          active.style.removeProperty("--rx");
          active.style.removeProperty("--ry");
          active.style.removeProperty("--mx");
          active.style.removeProperty("--my");
        }
        active = target;
      }
      if (!active) return;
      last = event;
      if (!frame) frame = requestAnimationFrame(update);
    }

    function onLeave() {
      if (!active) return;
      active.style.removeProperty("--rx");
      active.style.removeProperty("--ry");
      active.style.removeProperty("--mx");
      active.style.removeProperty("--my");
      active = null;
      last = null;
    }

    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerout", onLeave, { passive: true });
    window.addEventListener("blur", onLeave);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      onLeave();
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerout", onLeave);
      window.removeEventListener("blur", onLeave);
    };
  }, []);

  return null;
}
