"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Creature from "@/components/Creature";
import { useProject } from "@/components/ProjectProvider";

/**
 * Landing: one screen. A creature in the weather of a project brief.
 * The slider (0..100) runs from stormy (unclear instructions) to sunny (an agreed brief);
 * the four workflow tags are points on the same scale, so slider and tags are one state.
 */
type Stage = "paste" | "clarify" | "agree" | "build";

const STAGES: Array<{ id: Stage; label: string; at: number; from: number; caption: string }> = [
  { id: "paste", label: "Paste", at: 32, from: 24, caption: "Import the client's message or call." },
  { id: "clarify", label: "Clarify", at: 56, from: 45, caption: "See what is confirmed, unclear or missing." },
  { id: "agree", label: "Agree", at: 79, from: 68, caption: "Ask the client and collect their answers." },
  { id: "build", label: "Build", at: 100, from: 90, caption: "Start from a brief you both agreed." },
];

function stageAt(v: number): Stage | null {
  let s: Stage | null = null;
  for (const st of STAGES) if (v >= st.from) s = st.id;
  return s;
}

function weather(v: number) {
  if (v < 24) return { word: "Stormy", text: "Unclear client instructions. Everyone is guessing." };
  if (v < 45) return { word: "Drizzle", text: "A message is in. Plenty of “modern”, “soon” and “flexible”." };
  if (v < 68) return { word: "Clearing", text: "Confirmed, unclear and missing points are labelled." };
  if (v < 90) return { word: "Bright", text: "The client is answering. Both sides can see the gaps closing." };
  return { word: "Sunny", text: "A brief both sides agreed. Build with confidence." };
}

/* Small floating marks around the creature: question marks that turn into checkmarks as it clears. */
const MARKS = [
  { x: 14, y: 22, t: 30 },
  { x: 80, y: 16, t: 40 },
  { x: 88, y: 52, t: 50 },
  { x: 8, y: 58, t: 58 },
  { x: 72, y: 74, t: 66 },
];

export default function Landing() {
  const router = useRouter();
  const { newProject } = useProject();
  const [v, setV] = useState(18);
  const anim = useRef(0);
  const [how, setHow] = useState<null | "freelancers" | "clients">(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const stage = stageAt(v);
  const w = weather(v);
  const m = v / 100;

  /* Tags move the slider smoothly to their point; dragging stops any running move. */
  function glideTo(target: number) {
    cancelAnimationFrame(anim.current);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setV(target);
      return;
    }
    const start = v;
    const t0 = performance.now();
    const dur = 650;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      setV(Math.round(start + (target - start) * e));
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }
  useEffect(() => () => cancelAnimationFrame(anim.current), []);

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
    <div className="land" style={{ "--m": m } as React.CSSProperties}>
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

        <section className="land__stage" aria-label="From unclear conversations to shared understanding">
          <div className="land__scene">
            <div className="land__env" aria-hidden="true" />
            <div className="land__creature">
              <Creature size="full" mood={m} floor={-0.48} />
            </div>

            {/* question marks → checkmarks, then they fade as it turns sunny */}
            {MARKS.map((mk, i) => {
              const clear = v >= mk.t;
              const fade = v >= 88 ? 0 : 1;
              return (
                <span
                  key={i}
                  className={clear ? "land__mark land__mark--ok" : "land__mark"}
                  style={{ left: `${mk.x}%`, top: `${mk.y}%`, opacity: fade, animationDelay: `${i * 0.6}s` } as React.CSSProperties}
                  aria-hidden="true"
                >
                  {clear ? "✓" : "?"}
                </span>
              );
            })}

            {/* what each workflow step shows */}
            <div className={`land__ov land__ov--paste${stage === "paste" ? " is-on" : ""}`} aria-hidden={stage !== "paste"}>
              <span className="land__msg-from">Client · WhatsApp</span>
              “Need a modern site for our cafe, soon. Budget is flexible.”
            </div>
            <div className={`land__ov land__ov--clarify${stage === "clarify" ? " is-on" : ""}`} aria-hidden={stage !== "clarify"}>
              <span className="land__chip land__chip--ok">Pages · Confirmed</span>
              <span className="land__chip land__chip--warn">Deadline · Unclear</span>
              <span className="land__chip land__chip--miss">Revisions · Missing</span>
            </div>
            <div className={`land__ov land__ov--agree${stage === "agree" ? " is-on" : ""}`} aria-hidden={stage !== "agree"}>
              <span className="land__party">Client ✓</span>
              <svg className="land__link" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                <path d="M4 30 C 90 4, 210 4, 296 30" pathLength={1} />
              </svg>
              <span className="land__party">Freelancer ✓</span>
            </div>
            <div className={`land__ov land__ov--build${stage === "build" ? " is-on" : ""}`} aria-hidden={stage !== "build"}>
              <span className="land__done">✓</span> Brief agreed · ready to build
            </div>
          </div>

          <div className="land__control">
            <p className="land__weather" aria-live="polite">
              <b>{w.word}.</b> {w.text}
            </p>
            <div className="land__slider">
              <span aria-hidden="true">Stormy</span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={v}
                onChange={(e) => {
                  cancelAnimationFrame(anim.current);
                  setV(Number(e.target.value));
                }}
                aria-label="Project clarity, from stormy to sunny"
                aria-valuetext={`${w.word}. ${w.text}`}
              />
              <span aria-hidden="true">Sunny</span>
            </div>
            <div className="land__flow" role="group" aria-label="Workflow">
              {STAGES.map((st, i) => (
                <span key={st.id} className="land__step">
                  <button
                    type="button"
                    aria-pressed={stage === st.id}
                    className={stage === st.id ? "land__tag is-on" : "land__tag"}
                    onClick={() => glideTo(st.at)}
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
            <p className="land__caption">
              {stage ? STAGES.find((s) => s.id === stage)!.caption : "From unclear conversations to shared understanding."}
            </p>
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
