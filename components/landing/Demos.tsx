"use client";

import { useEffect, useState } from "react";
import { useCountUp } from "@/components/useCountUp";
import { useInView, useReducedMotion } from "./Reveal";

/* ============================================================
   Product demonstrations for the landing page.
   Each one plays when it scrolls into view, and then stays.
   Class names are prefixed "dm" so they never touch app styles.
   ============================================================ */

const MESSAGE =
  "Hi! We run a small cafe in Indore and we need a website. It should look modern and clean, like the cafes in Europe. We want a menu page and some photos. Should be ready soon, maybe in two weeks? Budget is flexible. We may need online ordering, or maybe just a contact form. We will send the text later.";

const FINDINGS = [
  { tone: "ok", name: "The work", quote: "“We need a website for our cafe.”" },
  { tone: "ok", name: "The look", quote: "“modern and clean”" },
  { tone: "warn", name: "Timeline", quote: "“maybe in two weeks?”" },
  { tone: "warn", name: "Budget", quote: "“Budget is flexible.”" },
  { tone: "bad", name: "Online ordering", quote: "“maybe … or maybe just a contact form.”" },
];

export function ReviewDemo() {
  const { ref, seen } = useInView<HTMLDivElement>(0.25);
  const reduced = useReducedMotion();
  const [typed, setTyped] = useState(0);
  const [found, setFound] = useState(0);

  useEffect(() => {
    if (!seen) return;
    if (reduced) {
      setTyped(MESSAGE.length);
      setFound(FINDINGS.length);
      return;
    }

    let i = 0;
    const timers: number[] = [];
    const typing = window.setInterval(() => {
      i += 2;
      setTyped(Math.min(i, MESSAGE.length));
      if (i >= MESSAGE.length) {
        window.clearInterval(typing);
        FINDINGS.forEach((_, n) => {
          timers.push(window.setTimeout(() => setFound(n + 1), 320 + n * 380));
        });
      }
    }, 14);

    return () => {
      window.clearInterval(typing);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [seen, reduced]);

  const done = typed >= MESSAGE.length;

  return (
    <div className="dm" ref={ref}>
      <div className="dm__card dmchat">
        <div className="dmchat__bar">
          <span className="dmchat__dots">
            <i />
            <i />
            <i />
          </span>
          <span className="dmchat__name">Client message · WhatsApp</span>
          <span className={done ? "dmchat__live dmchat__live--done" : "dmchat__live"}>
            {done ? "read" : "typing…"}
          </span>
        </div>
        <p className="dmchat__msg">
          {MESSAGE.slice(0, typed)}
          {!done ? <span className="dmchat__caret" aria-hidden="true" /> : null}
        </p>
        <div className="dm__scan" aria-hidden="true" data-on={done ? "1" : "0"} />
      </div>

      <div className="dmfindings" aria-live="polite">
        {FINDINGS.map((finding, i) => (
          <div
            key={finding.name}
            className={`dmfind dmfind--${finding.tone} ${i < found ? "is-on" : ""}`}
          >
            <span className="dmfind__mark" aria-hidden="true">
              {finding.tone === "ok" ? "✓" : finding.tone === "warn" ? "?" : "!"}
            </span>
            <div className="dmfind__body">
              <span className="dmfind__name">
                {finding.name}
                <em>
                  {finding.tone === "ok"
                    ? "Confirmed"
                    : finding.tone === "warn"
                      ? "Unclear"
                      : "Missing"}
                </em>
              </span>
              <span className="dmfind__quote">{finding.quote}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const OPTIONS = [
  { label: "Under ₹40,000", note: "Tight" },
  { label: "₹40,000 – ₹80,000", note: "Most chosen" },
  { label: "Above ₹80,000", note: "Open" },
];

export function AskDemo() {
  const { ref, seen } = useInView<HTMLDivElement>(0.3);
  const reduced = useReducedMotion();
  const [stage, setStage] = useState(0);

  useEffect(() => {
    if (!seen) return;
    if (reduced) {
      setStage(2);
      return;
    }
    const a = window.setTimeout(() => setStage(1), 900);
    const b = window.setTimeout(() => setStage(2), 2300);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [seen, reduced]);

  return (
    <div className="dm dmaskscene" ref={ref}>
      <div className={`dmread ${stage === 2 ? "is-on" : ""}`}>
        <span className="dmread__label">Your private reading</span>
        <p className="dmread__value">Website build · 60 hours · ₹45,000</p>
        <span className="dmread__note">Kept on your side of the table.</span>
      </div>

      <div className="dmlink" aria-hidden="true">
        <span className="dmlink__line" />
        <span className={`dmlink__pulse ${stage > 0 ? "is-on" : ""}`} />
      </div>

      <div className="dmphone">
        <div className="dmphone__notch" aria-hidden="true" />
        <div className="dmphone__screen">
          <span className="dmphone__from">Alignify asked you</span>
          <p className="dmphone__q">Which budget range works for the cafe website?</p>
          <div className="dmphone__options">
            {OPTIONS.map((option, i) => (
              <div
                key={option.label}
                className={`dmopt ${stage === 1 && i === 1 ? "is-hover" : ""} ${
                  stage === 2 && i === 1 ? "is-picked" : ""
                }`}
              >
                <span>{option.label}</span>
                <small>{option.note}</small>
                {stage === 2 && i === 1 ? <b aria-hidden="true">✓</b> : null}
              </div>
            ))}
          </div>
          <div className={`dmphone__done ${stage === 2 ? "is-on" : ""}`}>
            <span>Confirmed · Budget</span>
            <small>Added to the brief in the client&apos;s own words</small>
          </div>
        </div>
      </div>
    </div>
  );
}

const BRIEF_ROWS = [
  { key: "Scope", value: "Cafe website, menu page, photo gallery" },
  { key: "Budget", value: "₹40,000 – ₹80,000" },
  { key: "Deadline", value: "22 December" },
  { key: "Online ordering", value: "Contact form only" },
];

export function BriefDemo() {
  const { ref, seen } = useInView<HTMLDivElement>(0.3);
  const reduced = useReducedMotion();
  const [stage, setStage] = useState(0);

  useEffect(() => {
    if (!seen) return;
    if (reduced) {
      setStage(BRIEF_ROWS.length);
      return;
    }
    const timers = BRIEF_ROWS.map((_, i) =>
      window.setTimeout(() => setStage(i + 1), 420 + i * 500),
    );
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [seen, reduced]);

  const signed = stage >= BRIEF_ROWS.length;

  return (
    <div className="dm" ref={ref}>
      <div className={`dm__card dmdoc ${signed ? "is-signed" : ""}`}>
        <div className="dmdoc__head">
          <div>
            <span className="dmdoc__tag">Agreed brief</span>
            <h3 className="dmdoc__title">Cafe website · Indore</h3>
          </div>
          <span className={`pill ${signed ? "pill--ok" : "pill--plain"}`}>
            {signed ? "Signed" : "Draft"}
          </span>
        </div>

        <div className="dmdoc__rows">
          {BRIEF_ROWS.map((row, i) => (
            <div key={row.key} className={`dmdoc__row ${i < stage ? "is-on" : ""}`}>
              <span className="dmdoc__key">{row.key}</span>
              <span className="dmdoc__value">{row.value}</span>
              <span className="dmdoc__tick" aria-hidden="true">
                ✓
              </span>
            </div>
          ))}
        </div>

        <div className="dmdoc__foot">
          <div className="dmdoc__sign">
            <svg viewBox="0 0 220 54" role="img" aria-label="Signature of both parties">
              <path
                className={`dmdoc__ink ${signed ? "is-on" : ""}`}
                d="M8 40c14-26 22-30 26-18s-6 22 2 24 16-22 20-30 8 2 12 8 10 12 16 2 10-16 16-12 2 12 12 10 18-10 26-8 16 8 32 4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
            <span className="dmdoc__signer">Both sides agreed · 14 December</span>
          </div>
          <div className={`dmdoc__seal ${signed ? "is-on" : ""}`}>
            <span>✓</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DashboardDemo() {
  const { ref, seen } = useInView<HTMLDivElement>(0.3);
  const reduced = useReducedMotion();
  const settled = useCountUp(seen ? 7 : 0, reduced ? 0 : 1100);
  const open = useCountUp(seen ? 3 : 0, reduced ? 0 : 1100);
  const ready = useCountUp(seen ? 78 : 0, reduced ? 0 : 1200);

  const projects = [
    { name: "Cafe website", client: "Indore", pct: 78 },
    { name: "Brand refresh", client: "Pune", pct: 54 },
    { name: "Landing page", client: "Remote", pct: 92 },
  ];

  return (
    <div className="dm dmdash" ref={ref}>
      <div className="dm__card dmdash__card">
        <div className="dmdash__bar">
          <span className="dmdash__title">This week</span>
          <span className="dmdash__live">3 projects</span>
        </div>

        <div className="dmdash__kpis">
          <div className="dmkpi dmkpi--ok">
            <b>{settled}</b>
            <span>Confirmed</span>
          </div>
          <div className="dmkpi dmkpi--warn">
            <b>{open}</b>
            <span>Open</span>
          </div>
          <div className="dmkpi dmkpi--dev">
            <b>{ready}%</b>
            <span>Brief ready</span>
          </div>
        </div>

        <div className="dmdash__list">
          {projects.map((project, i) => (
            <div
              key={project.name}
              className={`dmdash__row ${seen ? "is-in" : ""}`}
              style={{ transitionDelay: `${i * 120}ms` }}
            >
              <div className="dmdash__top">
                <span className="dmdash__name">{project.name}</span>
                <span className="dmdash__pct">{project.pct}%</span>
              </div>
              <div className="dmdash__track">
                <i
                  style={{ width: seen ? `${project.pct}%` : "0%", transitionDelay: `${i * 120}ms` }}
                />
              </div>
              <span className="dmdash__sub">{project.client} · brief agreed</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const STEPS = [
  {
    n: "01",
    title: "Speak or paste",
    text: "Type the message, or record the call. Your browser writes the words down.",
  },
  {
    n: "02",
    title: "Review",
    text: "Eleven decisions are checked. Each gets a label and the exact client words.",
  },
  {
    n: "03",
    title: "Ask the client",
    text: "Only the open points become a question, ranked by what a wrong guess costs.",
  },
  {
    n: "04",
    title: "Sign off",
    text: "You compare the reply with your own reading and get a fair verdict.",
  },
  {
    n: "05",
    title: "Final brief",
    text: "The brief and the plan use confirmed details only. Everything else waits.",
  },
];

function Step({ step, index }: { step: (typeof STEPS)[number]; index: number }) {
  const { ref, seen } = useInView<HTMLDivElement>(0.4);

  return (
    <div ref={ref} className={`dmstep ${seen ? "is-on" : ""}`}>
      <span className="dmstep__dot" aria-hidden="true">
        {step.n}
      </span>
      <h3>{step.title}</h3>
      <p>{step.text}</p>
      <span className="dmstep__idx" aria-hidden="true">
        {String(index + 1).padStart(2, "0")}
      </span>
    </div>
  );
}

export function HowSteps() {
  return (
    <div className="dmhow">
      <div className="dmhow__rail" aria-hidden="true">
        <span className="dmhow__rail-fill" />
      </div>
      <div className="dmhow__steps">
        {STEPS.map((step, i) => (
          <Step key={step.n} step={step} index={i} />
        ))}
      </div>
    </div>
  );
}
