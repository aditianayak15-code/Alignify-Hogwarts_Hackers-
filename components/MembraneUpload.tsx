"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

/**
 * An upload button made of a soft membrane.
 * Drag a file over the page and the membrane reaches up towards it; drop it (or pick one)
 * and it is swallowed, carried across as a bulge while it is read, and the membrane floods
 * green when it lands. Without motion (prefers-reduced-motion) it simply changes state.
 */

type Phase = "idle" | "reach" | "swallow" | "carry" | "landed" | "error";

export interface MembraneResult {
  ok: boolean;
  /** Shown on the membrane after it lands, or under it on an error. */
  message: string;
}

interface Props {
  accept: string;
  label?: string;
  hint?: string;
  disabled?: boolean;
  /** Reads one file. Resolve with ok=false and a message to show an error. */
  onFile: (file: File) => Promise<MembraneResult>;
}

const W = 380;
const H = 120;
const TOP = 46; // resting top edge
const BOT = 100; // resting bottom edge
const R = (BOT - TOP) / 2;
const MID = (TOP + BOT) / 2;
const X0 = 14 + R; // left cap centre
const X1 = W - 14 - R; // right cap centre

const g = (x: number, c: number, s: number) => Math.exp(-((x - c) ** 2) / (2 * s * s));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Smooth closed path through points (Catmull-Rom as cubic Béziers). */
function smooth(pts: Array<[number, number]>): string {
  const n = pts.length;
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + "Z";
}

interface Shape {
  t: number; // seconds, for breathing
  reach: number; // how far the top edge reaches up (negative dips in)
  rx: number; // where it reaches
  bulge: number; // size of the carried bulge
  bx: number; // where the bulge is
}

function membranePath(s: Shape, breathe: boolean): string {
  const pts: Array<[number, number]> = [];
  const STEPS = 26;
  // top edge, left to right
  for (let i = 0; i <= STEPS; i++) {
    const x = X0 + ((X1 - X0) * i) / STEPS;
    const wob = breathe ? Math.sin(x * 0.035 + s.t * 1.9) * 1.1 + Math.sin(x * 0.07 - s.t * 1.3) * 0.5 : 0;
    const taper = Math.min(1, (x - X0 + 6) / 40, (X1 - x + 6) / 40);
    const y = TOP - s.reach * g(x, s.rx, 44) * taper - s.bulge * 0.8 * g(x, s.bx, 26) + wob * taper;
    pts.push([x, y]);
  }
  // right cap
  for (let a = 1; a < 8; a++) {
    const ang = -Math.PI / 2 + (Math.PI * a) / 8;
    pts.push([X1 + Math.cos(ang) * R, MID + Math.sin(ang) * R]);
  }
  // bottom edge, right to left
  for (let i = STEPS; i >= 0; i--) {
    const x = X0 + ((X1 - X0) * i) / STEPS;
    const wob = breathe ? Math.sin(x * 0.03 - s.t * 1.6) * 0.7 : 0;
    const taper = Math.min(1, (x - X0 + 6) / 40, (X1 - x + 6) / 40);
    pts.push([x, BOT + s.bulge * 0.55 * g(x, s.bx, 26) * taper + wob * taper]);
  }
  // left cap
  for (let a = 1; a < 8; a++) {
    const ang = Math.PI / 2 + (Math.PI * a) / 8;
    pts.push([X0 + Math.cos(ang) * R, MID + Math.sin(ang) * R]);
  }
  return smooth(pts);
}

export default function MembraneUpload({ accept, label = "Add a document or instruction", hint, disabled, onFile }: Props) {
  const uid = useId().replace(/:/g, "");
  const inputRef = useRef<HTMLInputElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const clipRef = useRef<SVGPathElement>(null);
  const floodRef = useRef<SVGCircleElement>(null);
  const docRef = useRef<SVGGElement>(null);

  const [phase, setPhaseState] = useState<Phase>("idle");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const phaseRef = useRef<Phase>("idle");
  const busy = useRef(false);
  const queue = useRef<File[]>([]);

  /* animated values: current and target */
  const cur = useRef({ reach: 0, rx: W / 2, bulge: 0, bx: X0, flood: 0, docY: -40, docO: 0 });
  const tgt = useRef({ reach: 0, rx: W / 2, bulge: 0, bx: X0, flood: 0, docY: -40, docO: 0 });
  const vel = useRef({ reach: 0 });
  const reduced = useRef(false);
  const landX = useRef(X1 - 10);

  const setPhase = (p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  };

  /* one animation loop draws the membrane from the current values */
  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const c = cur.current;
      const t = tgt.current;
      if (reduced.current) {
        Object.assign(c, t);
      } else {
        // the reach is a soft spring, so the membrane overshoots a little and wobbles back
        const k = 140;
        const damp = 13;
        vel.current.reach += (k * (t.reach - c.reach) - damp * vel.current.reach) * dt;
        c.reach += vel.current.reach * dt;
        const ease = (a: number, b: number, rate: number) => a + (b - a) * (1 - Math.exp(-rate * dt));
        c.rx = ease(c.rx, t.rx, 14);
        c.bulge = ease(c.bulge, t.bulge, 9);
        c.bx = ease(c.bx, t.bx, 3.2);
        c.flood = ease(c.flood, t.flood, 5.5);
        c.docY = ease(c.docY, t.docY, 8);
        c.docO = ease(c.docO, t.docO, 10);
      }
      const d = membranePath({ t: (now - t0) / 1000, reach: c.reach, rx: c.rx, bulge: c.bulge, bx: c.bx }, !reduced.current);
      pathRef.current?.setAttribute("d", d);
      clipRef.current?.setAttribute("d", d);
      floodRef.current?.setAttribute("r", String(Math.max(0, c.flood)));
      floodRef.current?.setAttribute("cx", String(landX.current));
      docRef.current?.setAttribute("transform", `translate(${(c.rx - 12).toFixed(1)} ${c.docY.toFixed(1)})`);
      docRef.current?.setAttribute("opacity", c.docO.toFixed(2));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const wait = (ms: number) => new Promise((r) => window.setTimeout(r, reduced.current ? Math.min(ms, 60) : ms));

  /* reaching: while a file is dragged anywhere over the page, lean towards the pointer */
  const reachTo = useCallback((clientX: number | null, strength: number) => {
    const el = btnRef.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const x = clientX === null ? W / 2 : ((clientX - box.left) / box.width) * W;
    tgt.current.rx = clamp(x, X0 + 20, X1 - 20);
    tgt.current.reach = strength;
  }, []);

  useEffect(() => {
    let depth = 0;
    const isFile = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const enter = (e: DragEvent) => {
      if (!isFile(e) || busy.current || disabled) return;
      depth++;
      if (phaseRef.current === "idle" || phaseRef.current === "error" || phaseRef.current === "landed") setPhase("reach");
    };
    const over = (e: DragEvent) => {
      if (!isFile(e) || busy.current || disabled) return;
      const el = btnRef.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      // reach harder the closer the file is to the button
      const dy = Math.max(0, box.top - e.clientY);
      const dist = Math.max(0, Math.min(1, 1 - dy / 420));
      const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
      reachTo(e.clientX, inside ? 26 : 8 + 14 * dist);
    };
    const leave = (e: DragEvent) => {
      if (!isFile(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0 && phaseRef.current === "reach") {
        tgt.current.reach = 0;
        setPhase("idle");
      }
    };
    const drop = () => {
      depth = 0;
      if (phaseRef.current === "reach") {
        tgt.current.reach = 0;
        setPhase("idle");
      }
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, [disabled, reachTo]);

  async function take(file: File) {
    setError("");
    setStatus(`Reading ${file.name}…`);
    const T = tgt.current;
    // swallow: the file drops in from above and the membrane gulps it down
    setPhase("swallow");
    T.flood = 0;
    T.docY = -34;
    T.docO = 1;
    cur.current.docY = -34;
    cur.current.docO = 0;
    T.reach = 20;
    await wait(260);
    T.docY = MID - 14;
    T.reach = -9;
    await wait(260);
    T.docO = 0;
    T.reach = 0;
    // carry: a bulge travels to the far end while the file is read
    setPhase("carry");
    cur.current.bx = tgt.current.rx;
    T.bx = tgt.current.rx;
    T.bulge = 13;
    const started = performance.now();
    T.bx = X1 - 12;
    const result = await onFile(file).catch(() => ({ ok: false, message: `${file.name} could not be read.` }));
    const left = 950 - (performance.now() - started);
    if (left > 0) await wait(left);
    T.bulge = 0;
    if (result.ok) {
      // land: the membrane floods green from where the bulge arrived
      landX.current = X1 - 12;
      setPhase("landed");
      setStatus(result.message);
      T.flood = W * 1.15;
      T.reach = 7;
      await wait(140);
      T.reach = 0;
      await wait(1600);
      T.flood = 0;
      await wait(350);
    } else {
      setPhase("error");
      setStatus("");
      setError(result.message);
      T.reach = -6;
      await wait(180);
      T.reach = 0;
    }
  }

  async function run(files: File[]) {
    if (disabled) return;
    queue.current.push(...files);
    if (busy.current) return;
    busy.current = true;
    while (queue.current.length) {
      const f = queue.current.shift()!;
      await take(f);
    }
    busy.current = false;
    if (phaseRef.current !== "error") {
      setPhase("idle");
      setStatus("");
    }
  }

  const word =
    phase === "reach"
      ? "Let go to add it"
      : phase === "swallow" || phase === "carry"
        ? status || "Reading…"
        : phase === "landed"
          ? status
          : label;

  return (
    <div className={`membrane membrane--${phase}`}>
      <button
        ref={btnRef}
        type="button"
        className="membrane__btn"
        disabled={disabled}
        aria-describedby={`${uid}-hint`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          if (Array.from(e.dataTransfer.types).includes("Files")) e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          const files = Array.from(e.dataTransfer.files ?? []);
          if (files.length) void run(files);
        }}
      >
        <svg viewBox={`0 0 ${W} ${H}`} className="membrane__svg" aria-hidden="true" focusable="false">
          <defs>
            <radialGradient id={`${uid}-skin`} cx="38%" cy="22%" r="85%">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="0.55" stopColor="var(--mem-skin, #e7e9fb)" />
              <stop offset="1" stopColor="var(--mem-skin-deep, #cfd4f5)" />
            </radialGradient>
            <clipPath id={`${uid}-clip`}>
              <path ref={clipRef} />
            </clipPath>
          </defs>
          {/* the file sits behind the skin, so it disappears as it is swallowed */}
          <g ref={docRef} opacity="0" className="membrane__doc">
            <path d="M0 0h16l8 8v22H0z" />
            <path d="M16 0v8h8" fill="none" />
            <path d="M5 14h14M5 19h14M5 24h9" fill="none" />
          </g>
          <path ref={pathRef} className="membrane__skin" fill={`url(#${uid}-skin)`} />
          <g clipPath={`url(#${uid}-clip)`}>
            <circle ref={floodRef} className="membrane__flood" cx={X1} cy={MID} r="0" />
          </g>
        </svg>
        <span className="membrane__label" aria-live="polite">
          {phase === "landed" ? (
            <span className="membrane__ico" aria-hidden="true">
              ✓
            </span>
          ) : phase === "idle" || phase === "error" ? (
            <svg className="membrane__ico" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              <path d="M10 14V4M6 8l4-4 4 4M4 15v1.5h12V15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : null}
          <span className="membrane__word">{word}</span>
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) void run(files);
        }}
      />
      <p id={`${uid}-hint`} className={error ? "membrane__hint membrane__hint--bad" : "membrane__hint"} role={error ? "alert" : undefined}>
        {error || hint}
      </p>
    </div>
  );
}
