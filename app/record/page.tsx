"use client";

import Link from "next/link";
import { useProject } from "@/components/ProjectProvider";
import { reqId } from "@/lib/decisions";
import { isSafeLink, PAY_LABEL, payStateOf, paidOf, rupees, summarise, WORK_LABEL } from "@/lib/delivery";
import { recordMarkdown } from "@/lib/record";

const day = (iso?: string | null) =>
  iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

/** The final project record: everything from the original request to the last payment, in one place. */
export default function RecordPage() {
  const p = useProject();
  const { hydrated, data, projectName, createdAt, closedAt, agreedPoints, versions, milestones, terms, changes, events } = p;

  if (!hydrated) return <main className="page" />;
  if (!data) {
    return (
      <main className="page">
        <div className="page-head">
          <div>
            <p className="eyebrow">Project record</p>
            <h1>No project open.</h1>
          </div>
          <Link className="btn btn--primary" href="/projects">
            My projects
          </Link>
        </div>
      </main>
    );
  }

  const money = summarise(milestones, terms);
  const md = () =>
    recordMarkdown({ projectName, createdAt, closedAt, message: data.message, points: agreedPoints, versions, milestones, terms, changes, events });

  function download() {
    const url = URL.createObjectURL(new Blob([md()], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${projectName.replace(/[^\p{L}\p{N} _.-]/gu, "").trim().replace(/\s+/g, "-").slice(0, 60) || "project"}-record.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <main className="page record">
      <div className="page-head">
        <div>
          <p className="eyebrow">Final project record</p>
          <h1>{projectName}</h1>
          <p className="page-head__sub">
            Started {day(createdAt)} · {closedAt ? `completed ${day(closedAt)}` : "in progress"}. Everything that was asked, agreed,
            changed, delivered, approved and paid, in order.
          </p>
        </div>
        <div className="dcard__btns">
          <button type="button" className="btn btn--ghost" onClick={download}>
            Export .md
          </button>
          <button type="button" className="btn btn--primary" onClick={() => window.print()}>
            Print / Save as PDF
          </button>
        </div>
      </div>

      <section className="money" aria-label="Money summary">
        {(
          [
            ["Committed", money.committed],
            ["Approved", money.approved],
            ["Paid", money.paid],
            ["Outstanding", money.outstanding],
            ["Overdue", money.overdue],
          ] as const
        ).map(([label, n]) => (
          <div key={label} className={label === "Overdue" && n > 0 ? "money__cell money__cell--bad" : "money__cell"}>
            <b>{rupees(n)}</b>
            <span>{label}</span>
          </div>
        ))}
      </section>

      <ol className="rec">
        <li className="rec__step">
          <h2>1. Original request</h2>
          <p className="rec__sub">Kept exactly as received. Never edited.</p>
          <blockquote className="rec__quote">{data.message}</blockquote>
        </li>

        <li className="rec__step">
          <h2>2. Requirements found</h2>
          <ul className="rec__list">
            {agreedPoints.map((pt) => (
              <li key={pt.id}>
                <b>
                  {reqId(pt.id)} {pt.name}
                </b>{" "}
                <span className={pt.label === "Confirmed" ? "rstat rstat--ok" : pt.label === "Unclear" ? "rstat rstat--warn" : "rstat"}>{pt.label}</span>{" "}
                {pt.quotes[0] ? <mark>“{pt.quotes[0].text}”</mark> : <span className="rec__none">not mentioned</span>}
              </li>
            ))}
          </ul>
        </li>

        <li className="rec__step">
          <h2>3. Agreement versions</h2>
          {versions.length === 0 ? (
            <p className="rec__none">No agreement version saved yet.</p>
          ) : (
            <ul className="rec__list">
              {versions.map((v) => (
                <li key={v.n}>
                  <b>Version {v.n}</b> · {day(v.at)} · {v.items.length} agreed, {v.open.length} open
                  {v.payment ? ` · payment plan ${rupees(v.payment.total)}` : ""} ·{" "}
                  {v.clientConfirmedAt ? (
                    <span className="rstat rstat--ok">
                      Confirmed by {v.clientConfirmedBy || "client"} · {day(v.clientConfirmedAt)}
                    </span>
                  ) : (
                    <span className="rstat">Not confirmed</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </li>

        <li className="rec__step">
          <h2>4. Milestones, delivery and payments</h2>
          <p className="rec__sub">Payment due within {terms.payWithinDays} days of each invoice. Tracked here, not processed.</p>
          {milestones.length === 0 ? (
            <p className="rec__none">No milestones yet.</p>
          ) : (
            <div className="rec__ms">
              {milestones.map((m) => (
                <div key={m.id} className="rec__m">
                  <p>
                    <b>{m.title}</b> · {rupees(m.amount)} · <span className="rstat">{PAY_LABEL[payStateOf(m, terms)]}</span>
                    {m.kind !== "advance" && <> · {WORK_LABEL[m.status]}</>}
                  </p>
                  <ul className="rec__list">
                    {m.proof.map((pr, i) => (
                      <li key={`p${i}`}>
                        Delivered {day(pr.at)}: {pr.note}{" "}
                        {pr.link && isSafeLink(pr.link) && (
                          <a href={pr.link} target="_blank" rel="noreferrer noopener">
                            link
                          </a>
                        )}
                      </li>
                    ))}
                    {m.changeRequests.map((c, i) => (
                      <li key={`c${i}`}>
                        Changes requested by {c.by} on {day(c.at)}: “{c.note}”
                      </li>
                    ))}
                    {m.approval && (
                      <li>
                        Approved by {m.approval.by} on {day(m.approval.at)} ({m.approval.how === "link" ? "client's approval link" : "recorded by you"})
                      </li>
                    )}
                    {m.invoice && (
                      <li>
                        Invoice {m.invoice.number} on {day(m.invoice.at)}
                      </li>
                    )}
                    {m.payments.map((pay, i) => (
                      <li key={`$${i}`}>
                        Paid {rupees(pay.amount)} on {day(pay.at)}
                        {pay.reference ? `, ref ${pay.reference}` : ""}
                      </li>
                    ))}
                    {m.payments.length > 0 && <li>Total paid {rupees(paidOf(m))} of {rupees(m.amount)}</li>}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </li>

        <li className="rec__step">
          <h2>5. Scope changes</h2>
          {changes.length === 0 ? (
            <p className="rec__none">No scope changes.</p>
          ) : (
            <ul className="rec__list">
              {changes.map((c) => (
                <li key={c.id}>
                  {day(c.at)} · “{c.request.slice(0, 160)}
                  {c.request.length > 160 ? "…" : ""}” · <b>{c.decision}</b>
                  {c.version ? ` (version ${c.version})` : ""}
                </li>
              ))}
            </ul>
          )}
        </li>

        <li className="rec__step">
          <h2>6. Full history</h2>
          <ul className="rec__list rec__hist">
            {[...events]
              .sort((a, b) => a.at.localeCompare(b.at))
              .map((e) => (
                <li key={e.id}>
                  <span className="rec__time">{new Date(e.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>{" "}
                  <span className="rec__who">{e.who}</span> {e.text}
                  {(e.from || e.to) && (
                    <span className="rec__ft">
                      {" "}
                      ({e.from ?? "—"} → {e.to ?? "—"})
                    </span>
                  )}
                </li>
              ))}
          </ul>
        </li>
      </ol>
    </main>
  );
}
