"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import FlowSteps from "@/components/FlowSteps";
import { useProject } from "@/components/ProjectProvider";
import { buildPlan } from "@/lib/plan";
import { AgreementPanel, HistoryTimeline } from "@/components/AgreementPanel";
import { disputeStatus, ROLE_INFO, STATUS_LABEL } from "@/lib/disputes";
import { emptyEdits, hasEdits, type BriefEdits } from "@/lib/docs";
import { newRecordId } from "@/lib/records";

const DEFAULT_SIGN = "By signing, both sides agree to section 1. Anything new is added as a change, with its own price and time.";

function rupees(value: number) {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

function day(iso?: string | null) {
  const date = iso ? new Date(iso) : new Date();
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

export default function BriefPage() {
  const {
    hydrated,
    data,
    agreedPoints,
    accepted,
    projectName,
    developerName,
    clientName,
    replyAt,
    counts,
    projectId,
    closedAt,
    setProjectClosed,
    disputes,
    clientAnswers,
    links,
    briefEdits,
    saveBriefEdits,
  } = useProject();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<BriefEdits>(emptyEdits());
  const [savedNote, setSavedNote] = useState("");
  const e = editing ? draft : (briefEdits ?? emptyEdits());
  const title = e.title?.trim() || projectName;
  const answerOf = (id: string, fallback: string) => (e.answers[id] ?? "").trim() || fallback;
  const questionOf = (id: string, fallback: string) => (e.questions[id] ?? "").trim() || fallback;
  const editedAnswer = (id: string, original: string) => Boolean((e.answers[id] ?? "").trim()) && e.answers[id].trim() !== original;
  const extra = e.sections.filter((x) => editing || x.heading.trim() || x.body.trim());

  function startEdit() {
    setDraft(briefEdits ? JSON.parse(JSON.stringify(briefEdits)) : emptyEdits());
    setEditing(true);
    setSavedNote("");
  }
  function saveEdit() {
    const clean: BriefEdits = {
      ...draft,
      answers: Object.fromEntries(Object.entries(draft.answers).filter(([, v]) => v.trim())),
      questions: Object.fromEntries(Object.entries(draft.questions).filter(([, v]) => v.trim())),
      sections: draft.sections.filter((x) => x.heading.trim() || x.body.trim()),
      editedAt: new Date().toISOString(),
    };
    saveBriefEdits(hasEdits(clean) ? clean : null, "Final brief edited by the developer");
    setEditing(false);
    setSavedNote("Changes saved.");
  }
  function resetEdits() {
    saveBriefEdits(null, "Final brief reset to the generated version");
    setEditing(false);
    setSavedNote("Back to the generated brief.");
  }
  const patch = (p: Partial<BriefEdits>) => setDraft((d) => ({ ...d, ...p }));
  const [rate, setRate] = useState(750);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const saved = Number(window.localStorage.getItem("alignify.v1.rate"));
    if (saved > 0) setRate(saved);
  }, []);

  const plan = useMemo(() => buildPlan(agreedPoints), [agreedPoints]);
  const agreed = agreedPoints.filter((p) => p.label === "Confirmed" && p.readings[0]);
  const open = agreedPoints.filter((p) => p.label !== "Confirmed");
  const total = agreedPoints.length;

  function howAgreed(id: string, quote?: string) {
    const accept = accepted[id];
    if (accept?.source === "match") return "Both gave the same answer · signed off";
    if (accept?.source === "client") return "Client's answer · accepted by developer";
    return quote ? `Client's message: “${quote}”` : "Stated in the client's message";
  }

  const text = useMemo(() => {
    const lines = [
      `PROJECT BRIEF — ${title}`,
      `Date: ${day()}`,
      developerName ? `Developer: ${developerName}` : "",
      clientName ? `Client: ${clientName}` : "",
      ...(e.summary?.trim() ? ["", e.summary.trim()] : []),
      "",
      `AGREED (${agreed.length} of ${total})`,
      ...agreed.map((p) => `- ${p.name}: ${answerOf(p.id, p.readings[0])}${editedAnswer(p.id, p.readings[0]) ? " (edited by the developer, to confirm with the client)" : ""}`),
      "",
      `STILL TO CONFIRM (${open.length})`,
      ...open.map((p) => `- ${p.name}: ${questionOf(p.id, p.question)}`),
      "",
      `ESTIMATE (guide): ${plan.hoursReady} h agreed work ≈ ${rupees(plan.hoursReady * rate)}; ${plan.hoursOpen} h held until open points are settled.`,
      ...extra.flatMap((x) => ["", x.heading.trim().toUpperCase() || "NOTES", x.body.trim()]),
      "",
      `SIGN-OFF: ${e.signNote?.trim() || DEFAULT_SIGN}`,
    ];
    return lines.filter((line, i) => line !== "" || i > 0).join("\n");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, developerName, clientName, agreed, open, total, plan, rate, e]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  if (!hydrated) {
    return (
      <main className="briefpage">
        <p className="projects__empty">Loading…</p>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="briefpage">
        <FlowSteps />
        <div className="empty-state">
          <p className="eyebrow eyebrow--small">05 / Final brief</p>
          <h1 className="section-title">No project brief yet.</h1>
          <p className="page-head__sub">Review a client&apos;s message first. The brief fills in as points are agreed.</p>
          <Link className="btn btn--primary" href="/workspace">
            Review a client message
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="briefpage">
      <FlowSteps />
      <div className="brief-toolbar">
        <div>
          <p className="eyebrow eyebrow--small">05 / Final brief</p>
          <h1 className="section-title">The agreement, ready to send.</h1>
          <p className="page-head__sub">
            {editing
              ? "Change the wording, add sections, then save. Answers you change are marked as edited until the client confirms them."
              : <>Edit it, print it, or choose <b>Save as PDF</b> in the print window, and send it to the client to sign.</>}
          </p>
          {savedNote && !editing && <p className="brief-saved" role="status">{savedNote}</p>}
        </div>
        <div className="page-head__actions">
          {editing ? (
            <>
              <button type="button" className="btn btn--ghost" onClick={() => setEditing(false)}>
                Cancel
              </button>
              {hasEdits(briefEdits) && (
                <button type="button" className="btn btn--ghost" onClick={resetEdits}>
                  Reset to generated
                </button>
              )}
              <button type="button" className="btn btn--primary" onClick={saveEdit}>
                Save changes
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn--ghost" onClick={startEdit}>
                Edit brief
              </button>
              <button type="button" className="btn btn--ghost" onClick={copy}>
                {copied ? "Copied" : "Copy as text"}
              </button>
              <button type="button" className="btn btn--primary" onClick={() => window.print()}>
                Print / Save as PDF
              </button>
            </>
          )}
        </div>
      </div>

      <article className={editing ? "sheet sheet--editing" : "sheet"} aria-label="Project brief">
        <header className="sheet__head">
          <div>
            <p className="sheet__kicker">Project brief · Alignify</p>
            {editing ? (
              <input
                className="sheet__edit sheet__edit--title"
                value={draft.title ?? projectName}
                onChange={(ev) => patch({ title: ev.target.value })}
                aria-label="Brief title"
              />
            ) : (
              <h2 className="sheet__title">{title}</h2>
            )}
          </div>
          <div className="sheet__meta">
            <p>
              <span>Date</span>
              {day()}
            </p>
            {developerName && (
              <p>
                <span>Developer</span>
                {developerName}
              </p>
            )}
            {clientName && (
              <p>
                <span>Client</span>
                {clientName}
              </p>
            )}
            {replyAt && (
              <p>
                <span>Client answered</span>
                {day(replyAt)}
              </p>
            )}
          </div>
        </header>

        {editing ? (
          <label className="sheet__editlabel">
            <span>Summary (optional, shown under the title)</span>
            <textarea
              className="sheet__edit"
              rows={2}
              value={draft.summary ?? ""}
              onChange={(ev) => patch({ summary: ev.target.value })}
              placeholder="e.g. A three-page website for Bloom Cafe, live before the January opening."
            />
          </label>
        ) : (
          e.summary?.trim() && <p className="sheet__lead">{e.summary.trim()}</p>
        )}

        <div className="sheet__summary">
          <div>
            <b>{counts.Confirmed}</b>
            <span>agreed</span>
          </div>
          <div>
            <b>{open.length}</b>
            <span>still to confirm</span>
          </div>
          <div>
            <b>{rupees(plan.hoursReady * rate)}</b>
            <span>estimate for agreed work</span>
          </div>
        </div>

        <section className="sheet__section">
          <h3>1. What we agreed</h3>
          {agreed.length === 0 ? (
            <p className="sheet__empty">Nothing is agreed yet. Ask the client and sign off their answers first.</p>
          ) : (
            <table className="sheet__table">
              <thead>
                <tr>
                  <th>Decision</th>
                  <th>Agreed answer</th>
                  <th>How it was agreed</th>
                </tr>
              </thead>
              <tbody>
                {agreed.map((point) => (
                  <tr key={point.id}>
                    <td>{point.name}</td>
                    <td>
                      {editing ? (
                        <input
                          className="sheet__edit"
                          value={draft.answers[point.id] ?? point.readings[0]}
                          onChange={(ev) => patch({ answers: { ...draft.answers, [point.id]: ev.target.value } })}
                          aria-label={`Agreed answer for ${point.name}`}
                        />
                      ) : (
                        <b>{answerOf(point.id, point.readings[0])}</b>
                      )}
                    </td>
                    <td className="sheet__how">
                      {editedAnswer(point.id, point.readings[0]) ? (
                        <span className="sheet__edited">
                          Edited by you · agreed answer was “{point.readings[0]}”. Confirm the new wording with the client.
                        </span>
                      ) : (
                        howAgreed(point.id, point.quotes[0]?.text)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="sheet__section">
          <h3>2. Still to confirm</h3>
          {open.length === 0 ? (
            <p className="sheet__empty">Nothing is open. Every decision is agreed.</p>
          ) : (
            <>
              <p className="sheet__note">These are not part of the price or the timeline until both sides agree them.</p>
              <ul className="sheet__open">
                {open.map((point) => (
                  <li key={point.id}>
                    <b>{point.name}</b> ·{" "}
                    {editing ? (
                      <input
                        className="sheet__edit sheet__edit--inline"
                        value={draft.questions[point.id] ?? point.question}
                        onChange={(ev) => patch({ questions: { ...draft.questions, [point.id]: ev.target.value } })}
                        aria-label={`Question for ${point.name}`}
                      />
                    ) : (
                      questionOf(point.id, point.question)
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="sheet__section">
          <h3>3. Estimate (a guide, not a fixed price)</h3>
          <div className="sheet__estimate">
            <p>
              Agreed work: <b>{plan.hoursReady} hours</b> × {rupees(rate)}/hour = <b>{rupees(plan.hoursReady * rate)}</b>
            </p>
            <p>
              Held until the open points are agreed: {plan.hoursOpen} hours (about {rupees(plan.hoursOpen * rate)})
            </p>
          </div>
        </section>

        {extra.map((x, i) => (
          <section className="sheet__section sheet__extra" key={x.id}>
            {editing ? (
              <>
                <div className="sheet__extrahead">
                  <span className="sheet__num">{4 + i}.</span>
                  <input
                    className="sheet__edit sheet__edit--h"
                    value={x.heading}
                    placeholder="Section heading, e.g. Hosting and handover"
                    onChange={(ev) => patch({ sections: draft.sections.map((y) => (y.id === x.id ? { ...y, heading: ev.target.value } : y)) })}
                    aria-label={`Heading of section ${4 + i}`}
                  />
                  <button
                    type="button"
                    className="linkbtn linkbtn--bad"
                    onClick={() => patch({ sections: draft.sections.filter((y) => y.id !== x.id) })}
                  >
                    Remove section
                  </button>
                </div>
                <textarea
                  className="sheet__edit"
                  rows={3}
                  value={x.body}
                  placeholder="What this section says"
                  onChange={(ev) => patch({ sections: draft.sections.map((y) => (y.id === x.id ? { ...y, body: ev.target.value } : y)) })}
                  aria-label={`Text of section ${4 + i}`}
                />
              </>
            ) : (
              <>
                <h3>
                  {4 + i}. {x.heading.trim() || "Notes"}
                </h3>
                <p className="sheet__body">{x.body.trim()}</p>
              </>
            )}
          </section>
        ))}
        {editing && (
          <button
            type="button"
            className="btn btn--small btn--ghost sheet__addsec"
            onClick={() => patch({ sections: [...draft.sections, { id: newRecordId("s"), heading: "", body: "" }] })}
          >
            + Add a section
          </button>
        )}

        <section className="sheet__section">
          <h3>{4 + extra.length}. The client&apos;s original message</h3>
          <blockquote className="sheet__quote">{data.message}</blockquote>
        </section>

        {disputes && data && disputes.forMessage === data.message && disputes.items.length > 0 && (
          <section className="sheet__section sheet__disputes">
            <h3>Disputes checked before building</h3>
            <p className="sheet__note">
              {disputes.items.filter((d) => disputeStatus(d, { accepted, clientAnswers, links }) === "prevented").length} of{" "}
              {disputes.items.length} predicted disputes prevented by an agreed answer.
            </p>
            <ul className="sheet__dlist">
              {disputes.items.map((d) => {
                const st = disputeStatus(d, { accepted, clientAnswers, links });
                return (
                  <li key={d.id} className={st === "prevented" ? "is-done" : ""}>
                    <b>&ldquo;{ROLE_INFO[d.role].says}&rdquo;</b> ({d.decisionName}):{" "}
                    {st === "prevented" ? `prevented, agreed: ${accepted[d.decisionId]?.answer}` : STATUS_LABEL[st].toLowerCase()}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section className="sheet__section sheet__sign">
          <h3>{5 + extra.length}. Sign-off</h3>
          {editing ? (
            <textarea
              className="sheet__edit"
              rows={2}
              value={draft.signNote ?? DEFAULT_SIGN}
              onChange={(ev) => patch({ signNote: ev.target.value })}
              aria-label="Sign-off text"
            />
          ) : (
            <p className="sheet__note">{e.signNote?.trim() || DEFAULT_SIGN}</p>
          )}
          <div className="sheet__signs">
            <div>
              <span className="sheet__line" />
              <p>{developerName || "Developer"}</p>
              <p className="sheet__small">Signature and date</p>
            </div>
            <div>
              <span className="sheet__line" />
              <p>{clientName || "Client"}</p>
              <p className="sheet__small">Signature and date</p>
            </div>
          </div>
        </section>

        <footer className="sheet__foot">Prepared with Alignify · Settle it before you build it.</footer>
      </article>

      <AgreementPanel />
      <HistoryTimeline />

      <div className="next-step brief-toolbar__next">
        <div>
          <p className="next-step__title">{closedAt ? "This project is closed." : "Is everything agreed and done?"}</p>
          <p className="next-step__text">
            {closedAt
              ? "It stays in My projects under Closed. Reopen it if anything changes."
              : "Mark the project as closed. It moves to the Closed list in My projects, and you can reopen it later."}
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={() => setProjectClosed(projectId, !closedAt)}>
          {closedAt ? "Reopen project" : "Mark project as closed"}
        </button>
      </div>
    </main>
  );
}
