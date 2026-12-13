"use client";

import dynamic from "next/dynamic";
import { Component, type ReactNode, useEffect, useRef, useState } from "react";
import { heroScroll } from "../three/align";

const Sculpture = dynamic(() => import("../three/Sculpture"), {
  ssr: false,
  loading: () => null,
});

function GlowFallback() {
  return (
    <div className="hero3d__fallback" aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  );
}

/** If WebGL cannot start, keep the hero calm instead of blank. */
class CanvasBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <GlowFallback /> : this.props.children;
  }
}

export default function HeroVisual() {
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [quality, setQuality] = useState(1);

  useEffect(() => {
    const small = window.matchMedia("(max-width: 820px)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;

    setQuality(small || coarse ? 0.6 : 1);
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  /* Share the hero's place in the page with the 3D scene. */
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      const el = wrap.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const span = Math.max(1, rect.height + window.innerHeight * 0.6);
      heroScroll.value = Math.min(1, Math.max(0, -rect.top / span));
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: "160px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="hero3d" ref={wrap}>
      <div className="hero3d__aura" aria-hidden="true">
        <span className="hero3d__glow hero3d__glow--violet" />
        <span className="hero3d__glow hero3d__glow--pink" />
        <span className="hero3d__ring" />
        <span className="hero3d__floor" />
      </div>
      <div className="hero3d__canvas">
        <CanvasBoundary>
          <Sculpture
            animate={!reduced}
            quality={quality}
            frameloop={visible ? "always" : "never"}
          />
        </CanvasBoundary>
      </div>
      <span className="hero3d__chip hero3d__chip--ok">Scope agreed</span>
      <span className="hero3d__chip hero3d__chip--warn">Budget set</span>
      <span className="hero3d__chip hero3d__chip--ok hero3d__chip--sign">Signed off</span>
    </div>
  );
}
