"use client";

import { useEffect, useRef, useState } from "react";
import type { Creature as CreatureApi } from "@/lib/creature3d";

/**
 * The weather creature. mood 0 = stormy, 1 = sunny. x = position along the slider (-1..1).
 * `pulse` changes (n increments) make it hop or shiver once.
 * Without WebGL a flat drawing with the same face is shown.
 */
export default function Creature({
  mood,
  x = 0,
  floor,
  size,
  pulse,
  onFlash,
  className,
}: {
  mood: number;
  x?: number;
  floor?: number;
  size: "full" | "badge";
  pulse?: { kind: "hop" | "shiver"; n: number };
  onFlash?: () => void;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const api = useRef<CreatureApi | null>(null);
  const flashRef = useRef(onFlash);
  flashRef.current = onFlash;
  const moodRef = useRef(mood);
  moodRef.current = mood;
  const xRef = useRef(x);
  xRef.current = x;
  const floorRef = useRef(floor);
  floorRef.current = floor;
  const [noGl, setNoGl] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    (async () => {
      const [THREE, { createCreature }] = await Promise.all([import("three"), import("@/lib/creature3d")]);
      if (disposed) return;
      try {
        const c = createCreature(THREE, canvas, {
          size,
          reduceMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          onFlash: () => flashRef.current?.(),
        });
        c.setMood(moodRef.current);
        c.setX(xRef.current);
        if (floorRef.current !== undefined) c.setFloor(floorRef.current);
        api.current = c;
      } catch {
        setNoGl(true);
      }
    })();
    function onMove(e: PointerEvent) {
      const box = canvas!.getBoundingClientRect();
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      api.current?.lookAt((e.clientX - cx) / (window.innerWidth / 2), -(e.clientY - cy) / (window.innerHeight / 2));
    }
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      disposed = true;
      window.removeEventListener("pointermove", onMove);
      api.current?.dispose();
      api.current = null;
    };
  }, [size]);

  useEffect(() => api.current?.setMood(mood), [mood]);
  useEffect(() => api.current?.setX(x), [x]);
  useEffect(() => {
    if (floor !== undefined) api.current?.setFloor(floor);
  }, [floor]);
  useEffect(() => {
    if (pulse && pulse.n > 0) api.current?.react(pulse.kind);
  }, [pulse]);

  if (noGl) {
    const smile = (mood - 0.5) * 18;
    return (
      <svg className={`creature creature--flat ${className ?? ""}`} viewBox="-60 -60 120 120" aria-hidden="true">
        <circle r="44" fill={mood > 0.5 ? "#ffb347" : "#56708f"} stroke={mood > 0.5 ? "#9a3f10" : "#182131"} strokeWidth="8" strokeDasharray="2 4" />
        <circle cx="-15" cy="-8" r="9" fill="#fff" />
        <circle cx="15" cy="-8" r="9" fill="#fff" />
        <circle cx="-15" cy="-7" r="4.5" fill="#0b0c10" />
        <circle cx="15" cy="-7" r="4.5" fill="#0b0c10" />
        <path d={`M -12 16 Q 0 ${16 + smile} 12 16`} stroke="#1a0d0a" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      </svg>
    );
  }
  return <canvas ref={canvasRef} className={`creature ${className ?? ""}`} aria-hidden="true" />;
}
