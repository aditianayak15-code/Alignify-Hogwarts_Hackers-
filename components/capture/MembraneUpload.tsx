"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FileAudio, Upload } from "lucide-react";
import { resample, wavPieces } from "@/lib/wav";

/* ============================================================
   Speak — membrane upload.

   The membrane leans toward the file, swallows it, carries a
   bulge across its surface while the real upload runs, and only
   turns green when the transcribe API confirms the words.
   No backend was changed: pieces go to /api/transcribe.
   ============================================================ */

type Phase = "idle" | "reach" | "swallow" | "upload" | "success" | "error";

const MAX_BYTES = 40 * 1024 * 1024;

function readMono(buffer: AudioBuffer): Float32Array {
  const out = new Float32Array(buffer.length);
  const channels = buffer.numberOfChannels;
  for (let c = 0; c < channels; c += 1) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i += 1) out[i] += data[i] / channels;
  }
  return out;
}

export default function MembraneUpload({
  script,
  onText,
  disabled = false,
}: {
  script: "roman" | "native";
  onText: (text: string) => void;
  disabled?: boolean;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const phaseRef = useRef<Phase>("idle");
  const progressRef = useRef(0);
  const bulgeRef = useRef({ angle: Math.PI / 2, strength: 0 });
  const swirlRef = useRef(0);
  const reducedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const [phase, setPhase] = useState<Phase>("idle");
  const [hover, setHover] = useState(false);
  const [progress, setProgress] = useState(0);
  const [fileName, setFileName] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const setStage = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  useEffect(() => {
    reducedRef.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  /* ---------- canvas ---------- */

  useEffect(() => {
    const cv = canvas.current;
    const host = wrap.current;
    if (!cv || !host) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let size = 300;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    const resize = () => {
      size = Math.max(180, Math.min(320, host.clientWidth));
      cv.width = size * dpr;
      cv.height = size * dpr;
      cv.style.width = `${size}px`;
      cv.style.height = `${size}px`;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    const draw = (time: number) => {
      const t = reducedRef.current ? 0 : time / 1000;
      const R = size * 0.33;
      const cx = size / 2;
      const cy = size / 2;
      const ph = phaseRef.current;
      const prog = progressRef.current;
      const reduced = reducedRef.current;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.translate(cx, cy);

      /* soft ambient glow */
      const halo = ctx.createRadialGradient(0, 0, R * 0.4, 0, 0, R * 1.75);
      halo.addColorStop(0, ph === "success" ? "rgba(31, 169, 122, 0.2)" : "rgba(255, 107, 53, 0.14)");
      halo.addColorStop(1, "rgba(255, 107, 53, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, R * 1.75, 0, Math.PI * 2);
      ctx.fill();

      /* the membrane itself */
      const pts = 128;
      const bulge = bulgeRef.current;
      const swell =
        ph === "swallow" ? Math.sin(Math.min(1, prog) * Math.PI) * 0.12 : 0;
      const breathe = reduced ? 0 : Math.sin(t * 1.1) * 0.012;

      const points: Array<[number, number]> = [];
      for (let i = 0; i < pts; i += 1) {
        const a = (i / pts) * Math.PI * 2;
        let d = Math.atan2(Math.sin(a - bulge.angle), Math.cos(a - bulge.angle));
        const pull =
          bulge.strength *
          Math.exp(-Math.pow(d / 0.55, 2)) -
          bulge.strength * 0.42 * Math.exp(-Math.pow((Math.abs(d) - Math.PI) / 0.7, 2));
        const ripple = reduced ? 0 : Math.sin(a * 3 + t * 1.4) * 3 + Math.cos(a * 5 - t * 0.9) * 1.6;
        const travel =
          ph === "upload" || ph === "swallow"
            ? Math.sin(a * 2 + t * 2.2) * 2.4
            : 0;
        const r = R * (1 + breathe + swell) + pull + ripple + travel;
        const stretch = ph === "swallow" ? 1 + swell * 0.5 : 1;
        points.push([Math.cos(a) * r * stretch, Math.sin(a) * r]);
      }

      const path = () => {
        ctx.beginPath();
        ctx.moveTo(points[0][0], points[0][1]);
        for (let i = 1; i < points.length; i += 1) {
          const [x0, y0] = points[i - 1];
          const [x1, y1] = points[i];
          ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
        }
        ctx.closePath();
      };

      /* glass fill */
      const body = ctx.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.15, 0, 0, R * 1.15);
      if (ph === "success") {
        body.addColorStop(0, "rgba(214, 250, 235, 0.98)");
        body.addColorStop(0.55, "rgba(120, 222, 180, 0.94)");
        body.addColorStop(1, "rgba(31, 169, 122, 0.9)");
      } else {
        body.addColorStop(0, "rgba(255, 255, 252, 0.96)");
        body.addColorStop(0.55, "rgba(255, 235, 220, 0.9)");
        body.addColorStop(1, "rgba(255, 196, 165, 0.88)");
      }
      path();
      ctx.shadowColor = ph === "success" ? "rgba(31, 169, 122, 0.35)" : "rgba(233, 87, 36, 0.22)";
      ctx.shadowBlur = 26;
      ctx.fillStyle = body;
      ctx.fill();
      ctx.shadowBlur = 0;

      /* inner shading for a soft 3D body */
      const shade = ctx.createRadialGradient(R * 0.25, R * 0.3, R * 0.1, R * 0.1, R * 0.15, R * 1.25);
      shade.addColorStop(0, "rgba(255, 255, 255, 0)");
      shade.addColorStop(1, ph === "success" ? "rgba(8, 90, 60, 0.18)" : "rgba(150, 74, 30, 0.16)");
      path();
      ctx.fillStyle = shade;
      ctx.fill();

      /* rim */
      path();
      ctx.lineWidth = 2;
      const rim = ctx.createLinearGradient(-R, -R, R, R);
      if (ph === "error") {
        rim.addColorStop(0, "rgba(190, 40, 60, 0.9)");
        rim.addColorStop(1, "rgba(240, 120, 120, 0.7)");
      } else if (ph === "success") {
        rim.addColorStop(0, "rgba(31, 169, 122, 0.9)");
        rim.addColorStop(1, "rgba(140, 235, 195, 0.9)");
      } else {
        rim.addColorStop(0, "rgba(255, 107, 53, 0.9)");
        rim.addColorStop(0.6, "rgba(255, 160, 90, 0.7)");
        rim.addColorStop(1, "rgba(255, 200, 87, 0.85)");
      }
      ctx.strokeStyle = rim;
      ctx.stroke();

      /* travelling bulge while uploading */
      if (ph === "upload" || ph === "swallow") {
        const p = Math.min(1, Math.max(0, prog || (reduced ? 0.4 : Math.sin(t * 1.6) * 0.5 + 0.5)));
        const travelAngle = -Math.PI * 0.75 + p * Math.PI * 1.5;
        const tx = Math.cos(travelAngle) * R * 0.62;
        const ty = Math.sin(travelAngle) * R * 0.62;
        const lump = ctx.createRadialGradient(tx, ty, 2, tx, ty, R * 0.46);
        lump.addColorStop(0, "rgba(255, 180, 130, 0.45)");
        lump.addColorStop(1, "rgba(255, 180, 130, 0)");
        ctx.fillStyle = lump;
        ctx.beginPath();
        ctx.arc(tx, ty, R * 0.46, 0, Math.PI * 2);
        ctx.fill();
      }

      /* specular highlights */
      ctx.beginPath();
      ctx.arc(-R * 0.28, -R * 0.34, R * 0.52, Math.PI * 0.9, Math.PI * 1.45);
      ctx.lineWidth = Math.max(3, R * 0.06);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.lineCap = "round";
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(-R * 0.38, -R * 0.12, R * 0.16, Math.PI * 0.7, Math.PI * 1.3);
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
      ctx.stroke();

      /* icon in the middle */
      if (ph === "success") {
        ctx.beginPath();
        ctx.moveTo(-R * 0.22, 0);
        ctx.lineTo(-R * 0.04, R * 0.2);
        ctx.lineTo(R * 0.28, -R * 0.2);
        ctx.lineWidth = Math.max(4, R * 0.09);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.stroke();
      } else if (ph === "error") {
        ctx.beginPath();
        ctx.moveTo(-R * 0.16, -R * 0.16);
        ctx.lineTo(R * 0.16, R * 0.16);
        ctx.moveTo(R * 0.16, -R * 0.16);
        ctx.lineTo(-R * 0.16, R * 0.16);
        ctx.lineWidth = Math.max(4, R * 0.08);
        ctx.strokeStyle = "rgba(180, 40, 60, 0.85)";
        ctx.stroke();
      } else {
        /* an upward arrow for "bring it in" */
        ctx.beginPath();
        ctx.moveTo(0, R * 0.2);
        ctx.lineTo(0, -R * 0.2);
        ctx.moveTo(-R * 0.14, -R * 0.04);
        ctx.lineTo(0, -R * 0.2);
        ctx.lineTo(R * 0.14, -R * 0.04);
        ctx.lineWidth = Math.max(3, R * 0.055);
        ctx.strokeStyle = "rgba(233, 87, 36, 0.75)";
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.stroke();
      }

      /* little orbiting dots, calm on reduced motion */
      if (!reduced) {
        for (let i = 0; i < 3; i += 1) {
          const a = t * (0.35 + i * 0.12) + i * 2.1;
          const rr = R * (1.28 + i * 0.1);
          ctx.beginPath();
          ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr * 0.55, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = i === 1 ? "rgba(255, 200, 87, 0.85)" : "rgba(255, 107, 53, 0.65)";
          ctx.fill();
        }
      }

      ctx.restore();

      /* ease the bulge toward its target */
      const target = phaseRef.current === "reach" ? 1 : phaseRef.current === "swallow" ? 0.55 : 0;
      bulgeRef.current.strength += (target - bulgeRef.current.strength) * 0.08;
      swirlRef.current += 0.01;

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  /* ---------- drag and drop ---------- */

  function pointAngle(event: React.DragEvent<HTMLDivElement>) {
    const rect = wrap.current?.getBoundingClientRect();
    if (!rect) return Math.PI / 2;
    const x = event.clientX - (rect.left + rect.width / 2);
    const y = event.clientY - (rect.top + rect.height / 2);
    return Math.atan2(y, x);
  }

  function onDragOver(event: React.DragEvent<HTMLDivElement>) {
    if (disabled || running) return;
    event.preventDefault();
    bulgeRef.current.angle = pointAngle(event);
    if (phaseRef.current !== "reach") setStage("reach");
  }

  function onDragLeave() {
    if (running) return;
    setStage("idle");
  }

  function onDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (disabled || running) return;
    bulgeRef.current.angle = pointAngle(event);
    const file = event.dataTransfer.files?.[0];
    if (file) void start(file);
  }

  /* ---------- the real upload ---------- */

  async function start(file: File) {
    if (running) return;
    setMessage(null);
    setFileName(file.name);
    setRunning(true);
    setProgress(0);
    progressRef.current = 0;
    setStage("reach");

    if (file.size > MAX_BYTES) {
      setStage("error");
      setMessage("That file is larger than 40 MB. Split the recording and upload one part at a time.");
      setRunning(false);
      return;
    }
    if (file.size === 0) {
      setStage("error");
      setMessage("That file is empty.");
      setRunning(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      if (!file.type.startsWith("audio") && !/\.(wav|mp3|m4a|webm|ogg|aac|flac)$/i.test(file.name)) {
        setStage("error");
        setMessage("Choose an audio file (WAV, MP3, M4A, OGG or WebM).");
        setRunning(false);
        return;
      }

      setStage("swallow");
      await new Promise((resolve) => window.setTimeout(resolve, 650));

      const bytes = await file.arrayBuffer();
      const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audio = new AudioCtx();
      let decoded: AudioBuffer;
      try {
        decoded = await audio.decodeAudioData(bytes);
      } catch {
        await audio.close().catch(() => undefined);
        setStage("error");
        setMessage("This file could not be read as audio. Try a WAV or MP3 file.");
        setRunning(false);
        return;
      }

      const mono = readMono(decoded);
      const rate = decoded.sampleRate;
      await audio.close().catch(() => undefined);

      const pieces = wavPieces(resample(mono, rate));
      if (pieces.length === 0) {
        setStage("error");
        setMessage("The file has no clear speech to transcribe.");
        setRunning(false);
        return;
      }

      setStage("upload");
      const texts: string[] = [];
      for (let i = 0; i < pieces.length; i += 1) {
        const response = await fetch(`/api/transcribe?script=${script}`, {
          method: "POST",
          headers: { "content-type": "audio/wav" },
          body: pieces[i] as unknown as BodyInit,
          signal: controller.signal,
        });
        const payload = (await response.json()) as { ok: boolean; text?: string; error?: string };
        if (!response.ok || !payload.ok) {
          setStage("error");
          setMessage(payload.error ?? "The server could not read this recording.");
          setRunning(false);
          return;
        }
        if (payload.text) texts.push(payload.text);
        const p = (i + 1) / pieces.length;
        progressRef.current = p;
        setProgress(p);
      }

      const text = texts.join(" ").trim();
      if (!text) {
        setStage("error");
        setMessage("The AI heard no clear speech in this recording.");
        setRunning(false);
        return;
      }

      setStage("success");
      setMessage("Transcribed. Check names and numbers before you send it.");
      onText(text);
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
      setStage("error");
      setMessage("The upload did not finish. Check your connection and try again.");
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  }

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  function reset() {
    setStage("idle");
    setMessage(null);
    setFileName(null);
    setProgress(0);
    progressRef.current = 0;
  }

  const label =
    phase === "success"
      ? "Uploaded and written down"
      : phase === "error"
        ? "Not transcribed"
        : phase === "upload"
          ? `Writing the transcript… ${Math.round(progress * 100)}%`
          : phase === "swallow"
            ? "Taking the recording in…"
            : running
              ? "Working…"
              : "Drop a recording here";

  return (
    <div className="membrane-card">
      <div className="side__head">
        <h3>Bring a recording</h3>
        <span className="side__tag">
          <FileAudio size={10} aria-hidden="true" /> audio
        </span>
      </div>

      <div
        className={`membrane membrane--${phase}${hover ? " is-hover" : ""}`}
        ref={wrap}
        onDragOver={onDragOver}
        onDragEnter={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
      >
        <canvas ref={canvas} className="membrane__canvas" aria-hidden="true" />
        <button
          type="button"
          className="membrane__hit"
          onClick={() => input.current?.click()}
          disabled={disabled || running}
          aria-label="Choose an audio recording to upload"
        />
      </div>

      <p className="membrane__label" aria-live="polite">
        {label}
      </p>

      {fileName && <p className="membrane__file">{fileName}</p>}

      <div className={`membrane__track ${phase === "success" ? "is-done" : ""}`} aria-hidden="true">
        <i style={{ width: `${phase === "success" ? 100 : Math.round(progress * 100)}%` }} />
      </div>

      {message && (
        <p className={phase === "error" ? "membrane__note membrane__note--bad" : "membrane__note"} role="status">
          {message}
        </p>
      )}

      <div className="membrane__actions">
        <button
          type="button"
          className="btn btn--small btn--primary"
          onClick={() => input.current?.click()}
          disabled={disabled || running}
        >
          <Upload size={13} aria-hidden="true" /> Choose a file
        </button>
        {(phase === "success" || phase === "error") && (
          <button type="button" className="link-btn" onClick={reset}>
            Upload another
          </button>
        )}
      </div>

      <p className="membrane__hint">
        WAV, MP3, M4A or OGG. The audio goes once to Gemini to be written down. It is never saved.
      </p>

      <input
        ref={input}
        type="file"
        accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm,.aac,.flac"
        className="membrane__input"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void start(file);
        }}
        tabIndex={-1}
        aria-hidden="true"
      />
    </div>
  );
}
