"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useProject } from "@/components/ProjectProvider";
import { statusOf } from "@/lib/records";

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

/** A small picture of the product at work: message in, labels out, client answers, brief agreed. */
function ProductPreview() {
  return (
    <div className="pp" aria-label="Preview: Alignify reviewing a client message">
      <div className="pp__window">
        <div className="pp__bar">
          <span className="pp__dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="pp__url">alignify · Review the message</span>
        </div>

        <div className="pp__body">
          <div className="pp__msg">
            <p className="pp__kicker">Client&apos;s message</p>
            <p className="pp__quote">
              “We need a website for our cafe. It should look <mark className="pp__hl pp__hl--warn">modern</mark>, be ready{" "}
              <mark className="pp__hl pp__hl--warn">soon</mark>. Budget is <mark className="pp__hl pp__hl--ok">₹40,000</mark>.”
            </p>
          </div>

          <ul className="pp__list">
            <li>
              <span className="pp__name">Budget</span>
              <span className="pp__val">₹40,000</span>
              <span className="pp__pill pp__pill--ok">Confirmed</span>
            </li>
            <li>
              <span className="pp__name">Deadline</span>
              <span className="pp__val">“soon”</span>
              <span className="pp__pill pp__pill--warn">Unclear</span>
            </li>
            <li>
              <span className="pp__name">Look and feel</span>
              <span className="pp__val">“modern”</span>
              <span className="pp__pill pp__pill--warn">Unclear</span>
            </li>
            <li>
              <span className="pp__name">Revisions</span>
              <span className="pp__val">not said</span>
              <span className="pp__pill pp__pill--bad">Missing</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="pp__phone" aria-hidden="true">
        <p className="pp__phone-top">Client · on their phone</p>
        <p className="pp__phone-q">When should the site go live?</p>
        <span className="pp__opt pp__opt--on">By 15 March</span>
        <span className="pp__opt">Neither, I&apos;ll write my own</span>
        <span className="pp__opt pp__opt--later">Not decided yet</span>
      </div>

      <div className="pp__brief" aria-hidden="true">
        <span className="pp__stamp">✓</span>
        <div>
          <p className="pp__brief-title">Agreed brief</p>
          <p className="pp__brief-sub">Deadline: 15 March · signed by both</p>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  const router = useRouter();
  const { hydrated, projects, newProject, openProject } = useProject();

  const active = projects.filter((p) => statusOf(p) === "Open");
  const closed = projects.filter((p) => statusOf(p) === "Closed");
  const agreed = projects.filter((p) => statusOf(p) !== "Archived").reduce((sum, p) => sum + p.confirmed, 0);
  const waiting = active.filter((p) => p.stage === "Clarification").length;
  const recent = [...active, ...closed]
    .sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0))
    .slice(0, 4);

  function startNew(href: string) {
    newProject();
    router.push(href);
  }

  return (
    <main className="home2">
      <section className="home2__hero">
        <div className="home2__copy rise">
          <p className="eyebrow">
            <span className="eyebrow__dot" aria-hidden="true" />
            For freelancers, agencies and their clients
          </p>
          <h1 className="hero__title">
            Settle it <em>before</em> you build it.
          </h1>
          <p className="home2__lede">
            Turn a vague client message into a brief you both sign. Alignify finds what is clear, unclear or missing,
            asks the client with one link, and keeps only what you both agree.
          </p>
          <ul className="home2__features" aria-label="What Alignify offers">
            <li>Voice in English, Hindi and Hinglish</li>
            <li>11 decisions checked, with proof</li>
            <li>Client answers by one link</li>
            <li>Signed brief and quote as PDF</li>
          </ul>
          <div className="home2__actions">
            <button type="button" className="btn btn--primary" onClick={() => startNew("/workspace")}>
              Start a new project
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => startNew("/capture")}>
              Record a client call
            </button>
          </div>
        </div>

        <div className="home2__figure rise" style={{ animationDelay: "90ms" }}>
          <ProductPreview />
        </div>
      </section>

      <section className="home2__grid">
        <div className="dash">
          <div className="dash__head">
            <h2 className="dash__title">Your dashboard</h2>
            <Link className="link-btn" href="/projects">
              All projects
            </Link>
          </div>

          <div className="dash__stats">
            <div className="dash__stat">
              <b>{hydrated ? active.length : "–"}</b>
              <span>Open projects</span>
            </div>
            <div className="dash__stat">
              <b>{hydrated ? waiting : "–"}</b>
              <span>Waiting for client</span>
            </div>
            <div className="dash__stat">
              <b>{hydrated ? agreed : "–"}</b>
              <span>Decisions agreed</span>
            </div>
            <div className="dash__stat">
              <b>{hydrated ? closed.length : "–"}</b>
              <span>Closed</span>
            </div>
          </div>

          {hydrated && recent.length === 0 ? (
            <div className="dash__empty">
              <p>No projects yet. Start with the client&apos;s message, typed or spoken.</p>
              <button type="button" className="btn btn--small btn--primary" onClick={() => startNew("/workspace")}>
                Start your first project
              </button>
            </div>
          ) : (
            <ul className="dash__list">
              {recent.map((project) => {
                const percent = project.total ? Math.round((project.confirmed / project.total) * 100) : 0;
                return (
                  <li key={project.id} className={project.closedAt ? "dash__row dash__row--closed" : "dash__row"}>
                    <div className="dash__info">
                      <p className="dash__name">{project.name}</p>
                      <p className="dash__meta">
                        <span className={project.closedAt ? "dash__status dash__status--closed" : "dash__status"}>
                          {project.closedAt ? "Completed" : project.stage}
                        </span>
                        · {project.confirmed}/{project.total} agreed · {when(project.updatedAt)}
                      </p>
                    </div>
                    <div className="dash__bar" aria-hidden="true">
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
        </div>

        <aside className="steps-card" aria-label="How Alignify works">
          <p className="steps-card__kicker">How it works</p>
          <ol className="steps-card__list">
            {STEPS.map((step) => (
              <li key={step.n}>
                <span className="steps-card__n">{step.n}</span>
                <div>
                  <p className="steps-card__title">{step.title}</p>
                  <p className="steps-card__text">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </section>
    </main>
  );
}
