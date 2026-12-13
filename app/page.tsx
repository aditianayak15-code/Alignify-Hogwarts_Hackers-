"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useProject } from "@/components/ProjectProvider";

/**
 * Landing: one screen. On the right, one client message turns into an agreed brief:
 * the four workflow tags (Paste → Clarify → Agree → Build) show the same sheet at each step.
 * It moves on by itself until the visitor picks a step (never with reduced motion).
 */
type Stage = "paste" | "clarify" | "agree" | "build";

const STAGES: Array<{ id: Stage; label: string; caption: string }> = [
  { id: "paste", label: "Paste", caption: "Import the client's message or call." },
  { id: "clarify", label: "Clarify", caption: "See what is confirmed, unclear or missing." },
  { id: "agree", label: "Agree", caption: "Ask the client and compare both answers." },
  { id: "build", label: "Build", caption: "Start from a brief you both agreed." },
];

type Row = { name: string; label: "Confirmed" | "Unclear" | "Missing"; found: string; client: string; agreed: string };
const ROWS: Row[] = [
  { name: "Pages", label: "Confirmed", found: "Home, menu, contact", client: "3 pages", agreed: "3 pages: home, menu, contact" },
  { name: "Deadline", label: "Unclear", found: "“soon”", client: "20 January", agreed: "Live by 20 January" },
  { name: "Budget", label: "Unclear", found: "“flexible”", client: "₹25,000", agreed: "₹25,000, 30% advance" },
  { name: "Revisions", label: "Missing", found: "Not mentioned", client: "2 rounds", agreed: "2 rounds of changes" },
];

export default function Landing() {
  const router = useRouter();
  const { newProject } = useProject();
  const [stage, setStage] = useState<Stage>("paste");
  const [auto, setAuto] = useState(true);
  const [how, setHow] = useState<null | "freelancers" | "clients">(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const step = STAGES.findIndex((st) => st.id === stage);

  /* Walk through the steps on its own until the visitor picks one. */
  useEffect(() => {
    if (!auto || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setTimeout(() => setStage(STAGES[(step + 1) % STAGES.length].id), stage === "build" ? 4200 : 3000);
    return () => window.clearTimeout(t);
  }, [auto, stage, step]);

  function pick(id: Stage) {
    setAuto(false);
    setStage(id);
  }

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (how && !d.open) d.showModal();
    if (!how && d.open) d.close();
  }, [how]);

  function start() {
    newProject();
    router.push("/workspace");
  }

  return (
    <div className="land">
      <header className="land__nav">
        <Link href="/" className="land__brand" aria-label="Alignify home">
          <span className="land__logo" aria-hidden="true">
            <i />
            <i />
          </span>
          <span className="land__word">Alignify</span>
        </Link>
        <nav className="land__links" aria-label="Main">
          <button type="button" className="land__hide-xs" onClick={() => setHow("freelancers")}>
            How it works
          </button>
          <button type="button" className="land__hide-sm" onClick={() => setHow("freelancers")}>
            For freelancers
          </button>
          <button type="button" className="land__hide-sm" onClick={() => setHow("clients")}>
            For clients
          </button>
          <Link href="/projects" className="land__hide-sm">
            My projects
          </Link>
          <button type="button" className="land__cta" onClick={start}>
            Start aligning <span aria-hidden="true">→</span>
          </button>
        </nav>
      </header>

      <main className="land__hero">
        <section className="land__copy" aria-labelledby="land-title">
          <p className="land__eyebrow">The clarity workspace for freelancers</p>
          <h1 className="land__title" id="land-title">
            Less guessing.
            <br />
            More <em>aligned</em>.
          </h1>
          <p className="land__lede">
            Turn vague client conversations into clear requirements, agreed expectations and projects that start right.
          </p>
          <div className="land__actions">
            <button type="button" className="land__btn" onClick={start}>
              Start a project <span aria-hidden="true">→</span>
            </button>
            <button type="button" className="land__btn land__btn--quiet" onClick={() => setHow("freelancers")}>
              See how it works
            </button>
          </div>
          <p className="land__for">Made for freelancers, agencies and their clients.</p>
        </section>

        <section className="land__stage" aria-label="From one client message to an agreed brief">
          <div
            className="land__sheet"
            data-stage={stage}
            onMouseEnter={() => setAuto(false)}
            onFocus={() => setAuto(false)}
          >
            <div className="land__sheet-head">
              <span>Client · WhatsApp</span>
              <span className="land__state" aria-live="polite">
                {stage === "paste" && "Not reviewed yet"}
                {stage === "clarify" && "1 confirmed · 2 unclear · 1 missing"}
                {stage === "agree" && "Both sides answered"}
                {stage === "build" && "4 of 4 agreed"}
              </span>
            </div>
            <p className="land__msg">
              “Need a <mark className="land__w land__w--warn">modern</mark> site for our cafe with{" "}
              <mark className="land__w land__w--ok">home, menu and contact pages</mark>,{" "}
              <mark className="land__w land__w--warn">soon</mark>. Budget is{" "}
              <mark className="land__w land__w--warn">flexible</mark>.”
            </p>
            <div className="land__rows" role="table" aria-label="Project decisions">
              {ROWS.map((r) => {
                const done = stage === "agree" || stage === "build";
                const chip = done ? "Agreed" : r.label;
                return (
                  <div className="land__row" role="row" key={r.name}>
                    <span className="land__rname" role="cell">
                      {r.name}
                    </span>
                    <span className="land__rval" role="cell">
                      {stage === "paste" ? (
                        <i className="land__skel" aria-label="Not reviewed yet" />
                      ) : stage === "clarify" ? (
                        r.found
                      ) : stage === "agree" ? (
                        <>
                          <span className="land__who">Client</span> {r.client} <span className="land__who">· You</span> {r.client}{" "}
                          <b className="land__tick">✓</b>
                        </>
                      ) : (
                        <b>{r.agreed}</b>
                      )}
                    </span>
                    <span role="cell">
                      {stage !== "paste" && <span className={`land__chip land__chip--${chip.toLowerCase()}`}>{chip}</span>}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="land__sheet-foot">
              <span className="land__meter" aria-hidden="true">
                <i style={{ width: `${[0, 25, 100, 100][step]}%` }} />
              </span>
              <span>
                {stage === "build" ? (
                  <>
                    <b className="land__tick">✓</b> Brief agreed · ready to build
                  </>
                ) : stage === "agree" ? (
                  "Every answer matches. Confirm the brief."
                ) : stage === "clarify" ? (
                  "3 questions for the client"
                ) : (
                  "Paste a message to begin"
                )}
              </span>
            </div>
          </div>

          <div className="land__control">
            <div className="land__flow" role="group" aria-label="Workflow">
              {STAGES.map((st, i) => (
                <span key={st.id} className="land__step">
                  <button
                    type="button"
                    aria-pressed={stage === st.id}
                    className={stage === st.id ? "land__tag is-on" : "land__tag"}
                    onClick={() => pick(st.id)}
                  >
                    {st.label}
                  </button>
                  {i < STAGES.length - 1 && (
                    <span className="land__arrow" aria-hidden="true">
                      →
                    </span>
                  )}
                </span>
              ))}
            </div>
            <p className="land__caption">{STAGES[step].caption}</p>
          </div>
        </section>
      </main>

      <dialog
        ref={dialogRef}
        className="land__dialog"
        aria-labelledby="how-title"
        onClose={() => setHow(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setHow(null);
        }}
      >
        <div className="land__dbox">
          <div className="land__dhead">
            <h2 id="how-title">How Alignify works</h2>
            <button type="button" className="land__close" onClick={() => setHow(null)} aria-label="Close">
              ×
            </button>
          </div>
          <div className="land__dtabs" role="tablist" aria-label="For whom">
            <button type="button" role="tab" aria-selected={how === "freelancers"} onClick={() => setHow("freelancers")}>
              For freelancers
            </button>
            <button type="button" role="tab" aria-selected={how === "clients"} onClick={() => setHow("clients")}>
              For clients
            </button>
          </div>
          {how === "clients" ? (
            <ol className="land__steps">
              <li>
                <b>Open the link.</b> Your freelancer sends one link. No account, no app.
              </li>
              <li>
                <b>Answer a few questions.</b> Only the points your message left open, on your phone.
              </li>
              <li>
                <b>Confirm the agreement.</b> See exactly what will be built and confirm it, or ask a question first.
              </li>
            </ol>
          ) : (
            <ol className="land__steps">
              <li>
                <b>Paste or record.</b> The client&apos;s message, or the call in English, Hindi or Hinglish.
              </li>
              <li>
                <b>Clarify.</b> Eleven project decisions marked confirmed, unclear or missing, with the client&apos;s exact words.
              </li>
              <li>
                <b>Agree.</b> Send one link. The client answers; you accept, and both sides confirm each version.
              </li>
              <li>
                <b>Build.</b> A brief you both agreed, with a plan, quote and checklist. Scope changes are checked against it.
              </li>
            </ol>
          )}
          <div className="land__dfoot">
            <button type="button" className="land__btn" onClick={start}>
              Start a project <span aria-hidden="true">→</span>
            </button>
            <Link href="/projects" className="land__btn land__btn--quiet">
              My projects
            </Link>
          </div>
        </div>
      </dialog>
    </div>
  );
}
