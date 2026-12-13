"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import FlowSteps from "@/components/FlowSteps";
import { useProject } from "@/components/ProjectProvider";
import { buildPlan } from "@/lib/plan";
import { AgreementPanel, HistoryTimeline } from "@/components/AgreementPanel";
import BriefEditor from "@/components/BriefEditor";
import { disputeStatus, ROLE_INFO, STATUS_LABEL } from "@/lib/disputes";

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
  } = useProject();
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
      `PROJECT BRIEF — ${projectName}`,
      `Date: ${day()}`,
      developerName ? `Developer: ${developerName}` : "",
      clientName ? `Client: ${clientName}` : "",
      "",
      `AGREED (${agreed.length} of ${total})`,
      ...agreed.map((p) => `- ${p.name}: ${p.readings[0]}`),
      "",
      `STILL TO CONFIRM (${open.length})`,
      ...open.map((p) => `- ${p.name}: ${p.question}`),
      "",
      `ESTIMATE (guide): ${plan.hoursReady} h agreed work ≈ ${rupees(plan.hoursReady * rate)}; ${plan.hoursOpen} h held until open points are settled.`,
    ];
    return lines.filter((line, i) => line !== "" || i > 0).join("\n");
  }, [projectName, developerName, clientName, agreed, open, total, plan, rate]);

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
            Print it, or choose <b>Save as PDF</b> in the print window, and send it to the client to sign.
          </p>
        </div>
        <div className="page-head__actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => document.getElementById("brief-edit")?.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            Edit brief
          </button>
          <button type="button" className="btn btn--ghost" onClick={copy}>
            {copied ? "Copied" : "Copy as text"}
          </button>
          <button type="button" className="btn btn--primary" onClick={() => window.print()}>
            Print / Save as PDF
          </button>
        </div>
      </div>

      <article className="sheet" aria-label="Project brief">
        <header className="sheet__head">
          <div>
            <p className="sheet__kicker">Project brief · Alignify</p>
            <h2 className="sheet__title">{projectName}</h2>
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
                      <b>{point.readings[0]}</b>
                    </td>
                    <td className="sheet__how">{howAgreed(point.id, point.quotes[0]?.text)}</td>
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
                    <b>{point.name}</b> · {point.question}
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

        <section className="sheet__section">
          <h3>4. The client&apos;s original message</h3>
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
          <h3>5. Sign-off</h3>
          <p className="sheet__note">By signing, both sides agree to section 1. Anything new is added as a change, with its own price and time.</p>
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

        <footer className="sheet__foot">Prepared with Alignify · Great work starts with alignment.</footer>
      </article>

      <section className="brief-edit" id="brief-edit" aria-labelledby="brief-edit-title">
        <div className="brief-edit__head">
          <div>
            <p className="eyebrow eyebrow--small">Edit</p>
            <h2 className="brief-edit__title" id="brief-edit-title">
              Adjust the brief
            </h2>
          </div>
          <p className="brief-edit__note">
            Edit any section, add one, or restore the generated text. Your edits are saved with the
            project in this browser, and they never change what is agreed.
          </p>
        </div>
        <BriefEditor />
      </section>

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
