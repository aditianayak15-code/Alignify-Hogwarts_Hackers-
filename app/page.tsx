"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useProject } from "@/components/ProjectProvider";
import { statusOf } from "@/lib/records";
import HeroVisual from "@/components/landing/HeroVisual";
import { Reveal } from "@/components/landing/Reveal";
import ScrollFX from "@/components/landing/ScrollFX";
import Magnetic from "@/components/Magnetic";
import Creature from "@/components/Creature";
import { heroAlign } from "@/components/three/align";
import {
  AskDemo,
  BriefDemo,
  DashboardDemo,
  HowSteps,
  ReviewDemo,
} from "@/components/landing/Demos";

const STATES = [
  {
    tone: "ok",
    label: "Confirmed",
    title: "One clear answer",
    text: "One reading fits the words, and a real quote backs it. This goes into the brief.",
  },
  {
    tone: "warn",
    label: "Unclear",
    title: "Two readings fit",
    text: "The words allow more than one answer. You lock the one you mean, then check it.",
  },
  {
    tone: "bad",
    label: "Missing",
    title: "No words at all",
    text: "Nothing is assumed. The point becomes a question, ranked by what a guess would cost.",
  },
];

const TRUST = [
  ["Message limit", "5,000 characters"],
  ["Rate limit", "12 calls a minute per visitor"],
  ["AI wait", "20 seconds, one retry"],
  ["Voice", "Never sent to our server"],
  ["Storage", "Browser only, no database"],
  ["Labels", "Fixed rules in code"],
];

const STEPS = [
  { n: "01", title: "Speak or paste", text: "Record the client call or paste their message." },
  { n: "02", title: "Review", text: "11 decisions marked confirmed, unclear or missing." },
  { n: "03", title: "Ask the client", text: "One link. They answer on their phone." },
  { n: "04", title: "Sign off", text: "Both sides confirm each answer." },
  { n: "05", title: "Final brief", text: "Plan, quote and a PDF to sign." },
];

function when(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function HomePage() {
  const router = useRouter();
  const { hydrated, projects, newProject, openProject } = useProject();
  const [align, setAlign] = useState(0.16);
  const stage = align < 0.28 ? 0 : align < 0.82 ? 1 : 2;

  useEffect(() => {
    heroAlign.value = align;
  }, [align]);

  const stageName = ["Unaligned", "Aligning", "Aligned"][stage];

  const active = projects.filter((p) => statusOf(p) === "Open");
  const closed = projects.filter((p) => statusOf(p) === "Closed");
  const agreed = projects.filter((p) => statusOf(p) !== "Archived").reduce((sum, p) => sum + p.confirmed, 0);
  const waiting = active.filter((p) => p.stage === "Clarification").length;
  const openAgreed = active.reduce((sum, p) => sum + p.confirmed, 0);
  const openTotal = active.reduce((sum, p) => sum + p.total, 0);
  const openPct = openTotal ? Math.round((openAgreed / openTotal) * 100) : 0;
  const recent = [...active, ...closed]
    .sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0))
    .slice(0, 4);

  function startNew(href: string) {
    newProject();
    router.push(href);
  }

  return (
    <main className="lp">
      <ScrollFX />
      {/* ---------- slide 1 · hero ---------- */}
      <section className="lp-hero">
        <div className="lp-hero__aura" aria-hidden="true">
          <span className="lp-hero__blob lp-hero__blob--a" />
          <span className="lp-hero__blob lp-hero__blob--b" />
          <span className="lp-hero__grid" />
        </div>

        <div className="lp-wrap lp-hero__gridwrap">
          <div className="lp-hero__copy" data-parallax="0.12">
            <p className="lp-eyebrow lp-rise">
              <span className="lp-eyebrow__dot" aria-hidden="true" />
              Project clarity workspace
            </p>
            <h1 className="lp-h1 lp-rise" style={{ animationDelay: "80ms" }}>
              Great Work Starts<br />With <em>Alignment.</em>
            </h1>
            <p className="lp-lede lp-rise" style={{ animationDelay: "160ms" }}>
              A client message looks simple until you quote a price. Alignify separates what is
              settled from what is not, keeps the exact words, and brings both sides to one clear
              brief.
            </p>
            <div className="lp-actions lp-rise" style={{ animationDelay: "240ms" }}>
              <Magnetic>
                <button type="button" className="btn btn--primary btn--hero" onClick={() => startNew("/workspace")}>
                  Get started <span aria-hidden="true">→</span>
                </button>
              </Magnetic>
              <Magnetic strength={0.16}>
                <button
                  type="button"
                  className="btn btn--glass btn--hero"
                  onClick={() => document.getElementById("how")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                >
                  Explore how it works
                </button>
              </Magnetic>
            </div>
            <div className="lp-align lp-rise" style={{ animationDelay: "300ms" }}>
              <div className="lp-align__top">
                <span className="lp-align__title">Align the workspace</span>
                <span className={`lp-align__status lp-align__status--${stage}`}>{stageName}</span>
              </div>
              <div className="lp-align__stages" aria-hidden="true">
                {["Unaligned", "Aligning", "Aligned"].map((name, i) => (
                  <span key={name} className={i === stage ? "is-on" : i < stage ? "is-past" : ""}>
                    {name}
                  </span>
                ))}
              </div>
              <input
                className="lp-align__range"
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(align * 100)}
                onChange={(event) => setAlign(Number(event.target.value) / 100)}
                style={{ "--p": `${Math.round(align * 100)}%` } as React.CSSProperties}
                aria-label="Align the workspace: move from unaligned to aligned"
                aria-valuetext={stageName}
              />
              <p className="lp-align__hint">
                Drag to watch scattered project pieces settle into one shared plan.
              </p>
            </div>

            <ul className="lp-meta lp-rise" style={{ animationDelay: "360ms" }}>
              <li>11 decisions checked</li>
              <li>Voice or text</li>
              <li>No account, no database</li>
            </ul>
          </div>

          <div className="lp-hero__stage lp-rise" style={{ animationDelay: "140ms" }} data-parallax="0.32">
            <HeroVisual />
          </div>
        </div>

        <div className="lp-wrap">
          <div className="lp-states">
            {STATES.map((state, i) => (
              <Reveal key={state.label} delay={i * 90}>
                <article className={`lp-state lp-state--${state.tone}`}>
                  <span className={`pill pill--${state.tone === "bad" ? "mute" : state.tone}`}>
                    {state.label}
                  </span>
                  <h2>{state.title}</h2>
                  <p>{state.text}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- slide 2 · review ---------- */}
      <section className="lp-section" id="review">
        <div className="lp-wrap lp-split">
          <Reveal className="lp-split__copy">
            <p className="lp-eyebrow lp-eyebrow--small">01 / Review the message</p>
            <h2 className="lp-title">Every message, read the same way twice.</h2>
            <p className="lp-sub">
              Paste the client&apos;s words, or record the call. Eleven decisions come back with a
              label, a quote and a cost score. Nothing is invented. Where the words are silent, the
              point is marked missing instead of guessed.
            </p>
            <ul className="lp-list">
              <li>
                <span className="lp-list__dot lp-list__dot--ok" aria-hidden="true" />
                Confirmed lines carry the client&apos;s own sentence.
              </li>
              <li>
                <span className="lp-list__dot lp-list__dot--warn" aria-hidden="true" />
                Unclear lines show both readings, so you pick one.
              </li>
              <li>
                <span className="lp-list__dot lp-list__dot--bad" aria-hidden="true" />
                Missing lines become questions, ranked by cost.
              </li>
            </ul>
            <Link className="btn btn--ink" href="/workspace">
              Try it with your message <span aria-hidden="true">→</span>
            </Link>
          </Reveal>

          <Reveal delay={120}>
            <ReviewDemo />
          </Reveal>
        </div>
      </section>

      {/* ---------- slide 3 · ask ---------- */}
      <section className="lp-section lp-section--tint" id="ask">
        <div className="lp-wrap lp-split lp-split--flip">
          <Reveal className="lp-split__copy">
            <p className="lp-eyebrow lp-eyebrow--small">02 / Ask the client</p>
            <h2 className="lp-title">Ask only what changes the price.</h2>
            <p className="lp-sub">
              You keep your own reading private and send the client one link. The client answers on
              their phone. Then the two sides are compared: match, partial, conflict or no clear
              answer.
            </p>
            <ul className="lp-list">
              <li>
                <span className="lp-list__dot lp-list__dot--dev" aria-hidden="true" />
                Your reading is never shown to the client.
              </li>
              <li>
                <span className="lp-list__dot lp-list__dot--dev" aria-hidden="true" />
                The reply is judged against your words, not a feeling.
              </li>
            </ul>
            <Link className="btn btn--ink" href="/ask">
              Compare both sides <span aria-hidden="true">→</span>
            </Link>
          </Reveal>

          <Reveal delay={120}>
            <AskDemo />
          </Reveal>
        </div>
      </section>

      {/* ---------- slide 4 · brief ---------- */}
      <section className="lp-section" id="brief">
        <div className="lp-wrap lp-split">
          <Reveal className="lp-split__copy">
            <p className="lp-eyebrow lp-eyebrow--small">03 / Agreed brief</p>
            <h2 className="lp-title">One brief, in the client&apos;s own words.</h2>
            <p className="lp-sub">
              The brief fills itself from agreed details only. Every open point reads “Still to
              confirm”, so no one can say they were promised something nobody agreed to.
            </p>
            <ul className="lp-list">
              <li>
                <span className="lp-list__dot lp-list__dot--ok" aria-hidden="true" />
                Scope, budget, deadline and delivery in one place.
              </li>
              <li>
                <span className="lp-list__dot lp-list__dot--ok" aria-hidden="true" />
                Print it, save it as a PDF, or keep it as a record.
              </li>
            </ul>
            <Link className="btn btn--ink" href="/brief">
              See the brief <span aria-hidden="true">→</span>
            </Link>
          </Reveal>

          <Reveal delay={120}>
            <BriefDemo />
          </Reveal>
        </div>
      </section>

      {/* ---------- slide 5 · dashboard ---------- */}
      <section className="lp-section lp-section--tint" id="dashboard">
        <div className="lp-wrap lp-split lp-split--flip">
          <Reveal className="lp-split__copy">
            <p className="lp-eyebrow lp-eyebrow--small">04 / Your dashboard</p>
            <h2 className="lp-title">Every project, one clear picture.</h2>
            <p className="lp-sub">
              Open projects, points waiting on the client and decisions agreed sit in one view.
              Everything stays in your browser, with a backup file to move it.
            </p>
            <ul className="lp-list">
              <li>
                <span className="lp-list__dot lp-list__dot--dev" aria-hidden="true" />
                Readiness, open questions and sign-offs per project.
              </li>
              <li>
                <span className="lp-list__dot lp-list__dot--dev" aria-hidden="true" />
                No account, no server copy of your messages.
              </li>
            </ul>
            <Link className="btn btn--ink" href="/projects">
              Open my projects <span aria-hidden="true">→</span>
            </Link>
          </Reveal>

          <Reveal delay={120}>
            <DashboardDemo />
          </Reveal>
        </div>
      </section>

      {/* ---------- three round-3 highlights ---------- */}
      <section className="lp-section" id="features">
        <div className="lp-wrap">
          <Reveal>
            <div className="lp-head">
              <div>
                <p className="lp-eyebrow lp-eyebrow--small">Built for real client work</p>
                <h2 className="lp-title">Three upgrades that keep a project on track.</h2>
              </div>
              <p className="lp-sub lp-sub--narrow">
                From the first conversation to the final payment: clear agreements, delivered milestones and a shared room for both sides.
              </p>
            </div>
          </Reveal>
          <div className="lp-three">
            <Reveal>
              <article className="lp-three__card">
                <span className="lp-three__ico" aria-hidden="true">01</span>
                <h3>Shared project room</h3>
                <p>Requirements, agreement versions, private answers, activity and scope changes sit together. Each side sees exactly what they should.</p>
                <Link href="/account">Set up accounts &amp; room →</Link>
              </article>
            </Reveal>
            <Reveal delay={90}>
              <article className="lp-three__card">
                <span className="lp-three__ico" aria-hidden="true">02</span>
                <h3>Milestones &amp; payments</h3>
                <p>Paid milestones linked to agreed work, delivery proof, client approval, invoices and overdue tracking. Alignify tracks payments; it never moves money.</p>
                <Link href="/delivery">Track milestones →</Link>
              </article>
            </Reveal>
            <Reveal delay={180}>
              <article className="lp-three__card">
                <span className="lp-three__ico" aria-hidden="true">03</span>
                <h3>Whole conversations</h3>
                <p>Import a WhatsApp chat, email thread or discussion. Alignify pulls out requirements, budget, deadline and decisions, and flags changed values with the original message.</p>
                <Link href="/workspace">Import a conversation →</Link>
              </article>
            </Reveal>
          </div>
          <div className="lp-creature">
            <Reveal>
              <div className="lp-creature__card">
                <Creature size={120} />
                <div>
                  <b>Meet your project guide</b>
                  <p>It stays calm, asks only what changes the price, and keeps both sides on the same page.</p>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ---------- live dashboard + project list (real app data) ---------- */}
      <section className="lp-section lp-work" id="work">
        <div className="lp-wrap">
          <Reveal>
            <div className="lp-head">
              <div>
                <p className="lp-eyebrow lp-eyebrow--small">Your workspace</p>
                <h2 className="lp-title">Pick up where you left off.</h2>
              </div>
              <p className="lp-sub lp-sub--narrow">
                {hydrated
                  ? `${active.length} open project${active.length === 1 ? "" : "s"}, ${waiting} waiting on a client.`
                  : "Loading your projects…"}
              </p>
            </div>
          </Reveal>

          <Reveal delay={80}>
            <div className="lp-work__grid">
              <div className="lpdash">
                <div className="lpdash__stats">
                  <div className="lpdash__stat">
                    <b>{hydrated ? active.length : "–"}</b>
                    <span>Open projects</span>
                  </div>
                  <div className="lpdash__stat">
                    <b>{hydrated ? waiting : "–"}</b>
                    <span>Waiting for client</span>
                  </div>
                  <div className="lpdash__stat">
                    <b>{hydrated ? agreed : "–"}</b>
                    <span>Decisions agreed</span>
                  </div>
                  <div className="lpdash__stat">
                    <b>{hydrated ? closed.length : "–"}</b>
                    <span>Closed</span>
                  </div>
                </div>

                {hydrated && recent.length === 0 ? (
                  <div className="lpdash__empty">
                    <p>No projects yet. Start with the client&apos;s message, typed or spoken.</p>
                    <button type="button" className="btn btn--small btn--primary" onClick={() => startNew("/workspace")}>
                      Start your first project
                    </button>
                  </div>
                ) : (
                  <ul className="lpdash__list">
                    {recent.map((project) => {
                      const percent = project.total ? Math.round((project.confirmed / project.total) * 100) : 0;
                      return (
                        <li key={project.id} className={project.closedAt ? "lpdash__row lpdash__row--closed" : "lpdash__row"}>
                          <div className="lpdash__info">
                            <p className="lpdash__name">{project.name}</p>
                            <p className="lpdash__meta">
                              <span className={project.closedAt ? "lpdash__status lpdash__status--closed" : "lpdash__status"}>
                                {project.closedAt ? "Completed" : project.stage}
                              </span>
                              · {project.confirmed}/{project.total} agreed · {when(project.updatedAt)}
                            </p>
                          </div>
                          <div className="lpdash__bar" aria-hidden="true">
                            <i style={{ width: `${percent}%` }} />
                          </div>
                          <button
                            type="button"
                            className="btn btn--small btn--ghost"
                            onClick={() => {
                              openProject(project.id);
                              router.push(project.closedAt ? "/brief" : "/workspace");
                            }}
                          >
                            Open
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="lpdash__foot">
                  <Link className="link-btn" href="/projects">
                    All projects
                  </Link>
                </div>
              </div>

              <aside className="lpsteps" aria-label="How Alignify works">
                <div className="lpgauge">
                  <div className="lpgauge__ring" style={{ "--p": `${openPct}%` } as React.CSSProperties}>
                    <span>{hydrated ? `${openPct}%` : "–"}</span>
                  </div>
                  <div>
                    <p className="lpgauge__title">Agreed across open projects</p>
                    <p className="lpgauge__sub">
                      {hydrated ? `${openAgreed} of ${openTotal} decisions` : "Loading your decisions…"}
                    </p>
                  </div>
                </div>
                <p className="lpsteps__kicker">Five steps</p>
                <ol className="lpsteps__list">
                  {STEPS.map((step) => (
                    <li key={step.n}>
                      <span className="lpsteps__n">{step.n}</span>
                      <div>
                        <p className="lpsteps__title">{step.title}</p>
                        <p className="lpsteps__text">{step.text}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </aside>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------- slide 6 · how it works ---------- */}
      <section className="lp-section" id="how">
        <div className="lp-wrap">
          <Reveal>
            <div className="lp-head">
              <div>
                <p className="lp-eyebrow lp-eyebrow--small">05 / How Alignify works</p>
                <h2 className="lp-title">Five steps, no guesses.</h2>
              </div>
              <p className="lp-sub lp-sub--narrow">
                One project follows you across all five steps. No setup, no account, no stored
                messages.
              </p>
            </div>
          </Reveal>
          <HowSteps />
        </div>
      </section>

      {/* ---------- trust ---------- */}
      <section className="lp-section lp-section--tint">
        <div className="lp-wrap lp-split lp-split--tight">
          <Reveal>
            <p className="lp-eyebrow lp-eyebrow--small">Privacy and limits</p>
            <h2 className="lp-title">Small server, few promises, all kept.</h2>
            <p className="lp-sub">
              The Gemini key stays on the server, so the browser and the room never see it. Long
              messages are refused, each visitor gets a set number of calls a minute, and a slow AI
              never freezes the page: after about twenty seconds and one retry, the backup takes
              over.
            </p>
            <p className="lp-sub">
              Voice is turned into text by your browser. Audio is not uploaded, saved or sent
              anywhere.
            </p>
          </Reveal>
          <Reveal delay={100}>
            <div className="lp-trust">
              {TRUST.map(([key, value]) => (
                <div className="lp-trust__row" key={key}>
                  <span>{key}</span>
                  <span>{value}</span>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------- final cta ---------- */}
      <section className="lp-cta">
        <div className="lp-cta__orbs" aria-hidden="true">
          <span className="orb orb--a" />
          <span className="orb orb--b" />
          <span className="orb orb--c" />
        </div>
        <div className="lp-cta__grain" aria-hidden="true" />
        <Reveal className="lp-cta__inner" >
          <p className="lp-eyebrow lp-eyebrow--light">Start where you are</p>
          <h2 className="lp-cta__title">One message. One clear brief.</h2>
          <p className="lp-cta__sub">
            Bring the client&apos;s words. Leave with the decisions, the questions and the price.
          </p>
          <div className="lp-cta__actions">
            <Magnetic>
              <button type="button" className="btn btn--light btn--hero" onClick={() => startNew("/workspace")}>
                Paste the message
              </button>
            </Magnetic>
            <Magnetic strength={0.16}>
              <button type="button" className="btn btn--glasslight btn--hero" onClick={() => startNew("/capture")}>
                Record the call
              </button>
            </Magnetic>
          </div>
          <p className="lp-cta__note">No account. No database. Your key stays on the server.</p>
        </Reveal>
      </section>
    </main>
  );
}
