"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useProject } from "@/components/ProjectProvider";
import { reqId } from "@/lib/decisions";
import {
  disputeStatus,
  evidenceKind,
  isClosed,
  ROLE_INFO,
  ROLES,
  SEVERITY_RANK,
  simulateDisputes,
  STATUS_LABEL,
  type Dispute,
  type DisputeSet,
  type DisputeStatus,
  type Severity,
} from "@/lib/disputes";
import { openTab } from "@/lib/wsnav";

const STATUS_CLASS: Record<DisputeStatus, string> = {
  open: "dsim__status--open",
  ready: "dsim__status--ready",
  asked: "dsim__status--asked",
  undecided: "dsim__status--asked",
  answered: "dsim__status--answered",
  prevented: "dsim__status--prevented",
  resolved: "dsim__status--prevented",
  dismissed: "dsim__status--dismissed",
};

type View = "unresolved" | "resolved" | "dismissed";

/** Run the stress test once per review. Used on the Review page even when its tab is hidden. */
export function useStressTest() {
  const { hydrated, data, disputes, saveDisputes } = useProject();
  const [busy, setBusy] = useState(false);
  const inFlight = useRef<string | null>(null);

  useEffect(() => {
    if (!hydrated || !data) return;
    if (disputes && disputes.forMessage === data.message) return;
    if (inFlight.current === data.message) return;
    const forMessage = data.message;
    inFlight.current = forMessage;
    setBusy(true);
    (async () => {
      let set: DisputeSet;
      try {
        const response = await fetch("/api/disputes", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            message: forMessage,
            points: data.points.map((p) => ({
              id: p.id,
              name: p.name,
              label: p.label,
              question: p.question,
              readings: p.readings.slice(0, 6),
              quotes: p.quotes.slice(0, 10).map((q) => ({ text: q.text })),
            })),
          }),
        });
        const payload = (await response.json()) as
          | { ok: true; source: "ai" | "rules"; items: Dispute[]; notice?: string }
          | { ok: false; error: string };
        if (!response.ok || !payload.ok) throw new Error("failed");
        set = { forMessage, source: payload.source, at: new Date().toISOString(), notice: payload.notice, items: payload.items };
      } catch {
        set = {
          forMessage,
          source: "rules",
          at: new Date().toISOString(),
          notice: "The server did not answer, so the rule-based stress test ran in your browser.",
          items: simulateDisputes(forMessage, data.points),
        };
      }
      if (inFlight.current === forMessage) {
        saveDisputes(set);
        inFlight.current = null;
      }
      setBusy(false);
    })();
  }, [hydrated, data, disputes, saveDisputes]);

  return busy;
}

export function findingId(d: Dispute, items: Dispute[]) {
  return `F-${String(items.indexOf(d) + 1).padStart(2, "0")}`;
}

/** Brief Stress Test: find what the brief fails to answer before the project begins. */
export default function DisputePanel({ busy }: { busy: boolean }) {
  const { data, disputes, resolveDispute, updateDispute, accepted, clientAnswers, links } = useProject();
  const [view, setView] = useState<View>("unresolved");
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<Dispute>>({});
  const [resolving, setResolving] = useState<string | null>(null);
  const [note, setNote] = useState("");

  if (!data) return null;
  const current = disputes && disputes.forMessage === data.message ? disputes : null;
  const items = current?.items ?? [];
  const state = { accepted, clientAnswers, links };
  const withStatus = items.map((d) => ({ d, status: disputeStatus(d, state) }));
  const unresolved = withStatus.filter((x) => !isClosed(x.status));
  const resolved = withStatus.filter((x) => x.status === "prevented" || x.status === "resolved");
  const dismissed = withStatus.filter((x) => x.status === "dismissed");
  const shown = (view === "unresolved" ? unresolved : view === "resolved" ? resolved : dismissed)
    .slice()
    .sort((a, b) => SEVERITY_RANK[a.d.severity] - SEVERITY_RANK[b.d.severity]);
  const relevant = items.length - dismissed.length;
  const settledCount = resolved.length;

  function startEdit(d: Dispute) {
    setEditing(d.id);
    setOpenId(d.id);
    setDraft({
      title: d.title,
      severity: d.severity,
      expectation: d.expectation,
      interpretation: d.interpretation,
      question: d.question,
    });
  }

  return (
    <section className="dsim" aria-labelledby="dsim-title">
      <div className="dsim__head">
        <div>
          <p className="dsim__eyebrow">Brief stress test</p>
          <h3 className="dsim__title" id="dsim-title">
            Find what your brief fails to answer before your project begins
          </h3>
          <p className="dsim__sub">
            The brief is read from three sides: the client, the developer and the project manager. Every finding points to
            the client&apos;s exact words or to a decision nobody made. These are possibilities, not predictions: settle them
            now and they cannot turn into disputes later.
          </p>
        </div>
        {current && (
          <div className="dsim__score" aria-live="polite">
            <span className="dsim__big">
              {settledCount}
              <small> / {relevant}</small>
            </span>
            <span className="dsim__scoretext">
              {relevant === 0 ? "no findings" : settledCount === relevant ? "all findings settled" : "findings settled"}
            </span>
          </div>
        )}
      </div>

      {busy && !current ? (
        <p className="dsim__loading">Stress-testing the brief…</p>
      ) : (
        <>
          <div className="dsim__views" role="tablist" aria-label="Show findings">
            {(
              [
                ["unresolved", "Unresolved", unresolved.length],
                ["resolved", "Resolved", resolved.length],
                ["dismissed", "Dismissed", dismissed.length],
              ] as Array<[View, string, number]>
            ).map(([id, label, n]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={view === id}
                className={view === id ? "vtab vtab--on" : "vtab"}
                onClick={() => setView(id)}
              >
                {label} <span className="vtab__n">{n}</span>
              </button>
            ))}
          </div>

          {view === "unresolved" && items.length === 0 && (
            <p className="dsim__empty">
              ✓ There is not enough in this brief to identify a meaningful risk. None of the three perspectives found a
              likely dispute.
            </p>
          )}
          {view === "unresolved" && items.length > 0 && unresolved.length === 0 && (
            <p className="dsim__empty">✓ Every finding is settled or dismissed. See the Resolved tab.</p>
          )}
          {view !== "unresolved" && shown.length === 0 && <p className="dsim__empty">Nothing here yet.</p>}

          <div className="dsim__grid">
            {shown.map(({ d, status }) => {
              const info = ROLE_INFO[d.role];
              const agreed = accepted[d.decisionId];
              const open = openId === d.id;
              const isEditing = editing === d.id;
              const done = status === "prevented" || status === "resolved";
              return (
                <article
                  className={`dcard dcard--${d.role}${done ? " dcard--prevented" : ""}${status === "dismissed" ? " dcard--dismissed" : ""}`}
                  key={d.id}
                  id={`finding-${d.id}`}
                >
                  <div className="dcard__top">
                    <p className="dcard__who">
                      <span className="dcard__fid">{findingId(d, items)}</span> {info.who}
                    </p>
                    <span className={`dsim__status ${STATUS_CLASS[status]}`}>{STATUS_LABEL[status]}</span>
                  </div>
                  <p className="dcard__says">&ldquo;{info.says}&rdquo;</p>
                  <div className="dcard__titlerow">
                    <p className="dcard__title">{d.title}</p>
                    <span className={`sev sev--${d.severity.toLowerCase()}`} title={d.severityWhy}>
                      {d.severity}
                    </span>
                  </div>
                  <div className="dcard__cause">
                    <span className="dcard__label">{evidenceKind(d)}</span>
                    {d.quote ? (
                      <span>
                        the client&apos;s words <mark>&ldquo;{d.quote}&rdquo;</mark>
                      </span>
                    ) : (
                      <span>
                        no decision on <b>{d.decisionName}</b>
                      </span>
                    )}
                  </div>

                  <button type="button" className="dcard__toggle" aria-expanded={open} onClick={() => setOpenId(open ? null : d.id)}>
                    {open ? "Hide details ▴" : "Show details ▾"}
                  </button>

                  {open && !isEditing && (
                    <dl className="dcard__details">
                      <div>
                        <dt>Client may expect</dt>
                        <dd>{d.expectation}</dd>
                      </div>
                      <div>
                        <dt>Builder may assume</dt>
                        <dd>{d.interpretation}</dd>
                      </div>
                      <div>
                        <dt>Gap</dt>
                        <dd>
                          No agreed decision on {d.decisionName}
                          {d.quote ? `; "${d.quote}" can be read more than one way` : ""}.
                        </dd>
                      </div>
                      <div>
                        <dt>What could happen</dt>
                        <dd>{d.story}</dd>
                      </div>
                      <div>
                        <dt>Why {d.severity.toLowerCase()} severity</dt>
                        <dd>{d.severityWhy}</dd>
                      </div>
                      <div>
                        <dt>Related requirement</dt>
                        <dd>
                          <button type="button" className="linkbtn" onClick={() => openTab("requirements", d.decisionId)}>
                            {reqId(d.decisionId)} {d.decisionName} →
                          </button>
                        </dd>
                      </div>
                      {d.editedAt && <p className="dcard__edited">Edited by you</p>}
                    </dl>
                  )}

                  {isEditing && (
                    <form
                      className="dcard__edit"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!draft.title?.trim() || !draft.question?.trim()) return;
                        updateDispute(
                          d.id,
                          {
                            title: draft.title.trim(),
                            severity: (draft.severity as Severity) ?? d.severity,
                            expectation: draft.expectation?.trim() || d.expectation,
                            interpretation: draft.interpretation?.trim() || d.interpretation,
                            question: draft.question.trim(),
                          },
                          "edit",
                        );
                        setEditing(null);
                      }}
                    >
                      <label>
                        Title
                        <input value={draft.title ?? ""} maxLength={80} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                      </label>
                      <label>
                        Severity
                        <select value={draft.severity} onChange={(e) => setDraft({ ...draft, severity: e.target.value as Severity })}>
                          <option>High</option>
                          <option>Medium</option>
                          <option>Low</option>
                        </select>
                      </label>
                      <label>
                        Client may expect
                        <textarea rows={2} maxLength={240} value={draft.expectation ?? ""} onChange={(e) => setDraft({ ...draft, expectation: e.target.value })} />
                      </label>
                      <label>
                        Builder may assume
                        <textarea rows={2} maxLength={240} value={draft.interpretation ?? ""} onChange={(e) => setDraft({ ...draft, interpretation: e.target.value })} />
                      </label>
                      <label>
                        Prevention question
                        <textarea rows={2} maxLength={250} value={draft.question ?? ""} onChange={(e) => setDraft({ ...draft, question: e.target.value })} />
                      </label>
                      <p className="dcard__hint">The client&apos;s quote cannot be edited: it must stay their exact words.</p>
                      <div className="dcard__btns">
                        <button type="submit" className="btn btn--small">
                          Save
                        </button>
                        <button type="button" className="btn btn--small btn--ghost" onClick={() => setEditing(null)}>
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {status === "prevented" ? (
                    <div className="dcard__fix dcard__fix--done">
                      <span className="dcard__label">Agreed with the client</span>
                      <span className="dcard__agreed">{agreed?.answer}</span>
                    </div>
                  ) : status === "resolved" ? (
                    <div className="dcard__fix dcard__fix--done">
                      <span className="dcard__label">Marked resolved by you</span>
                      <span className="dcard__agreed">{d.resolvedNote || "No note"}</span>
                      <p className="dcard__hint">This does not confirm the requirement; only an accepted client answer does.</p>
                      <button type="button" className="btn btn--small btn--ghost" onClick={() => updateDispute(d.id, {}, "reopen")}>
                        Reopen
                      </button>
                    </div>
                  ) : status === "dismissed" ? (
                    <div className="dcard__fix">
                      <span className="dcard__label">Dismissed as not relevant</span>
                      <button type="button" className="btn btn--small btn--ghost" onClick={() => updateDispute(d.id, {}, "reopen")}>
                        Reopen
                      </button>
                    </div>
                  ) : (
                    <div className="dcard__fix">
                      <span className="dcard__label">Prevention question</span>
                      <p className="dcard__q">{d.question}</p>
                      {d.options.length > 0 && (
                        <ul className="dcard__opts">
                          {d.options.map((o) => (
                            <li key={o}>{o}</li>
                          ))}
                        </ul>
                      )}
                      {resolving === d.id ? (
                        <form
                          className="dcard__resolve"
                          onSubmit={(e) => {
                            e.preventDefault();
                            updateDispute(d.id, { resolvedNote: note.trim() || undefined }, "resolve");
                            setResolving(null);
                            setNote("");
                          }}
                        >
                          <label>
                            How was it settled? (optional)
                            <input
                              value={note}
                              maxLength={200}
                              onChange={(e) => setNote(e.target.value)}
                              placeholder="e.g. Agreed on a call: UPI and cards"
                            />
                          </label>
                          <div className="dcard__btns">
                            <button type="submit" className="btn btn--small">
                              Mark resolved
                            </button>
                            <button type="button" className="btn btn--small btn--ghost" onClick={() => setResolving(null)}>
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="dcard__btns">
                          {status === "open" ? (
                            <button type="button" className="btn btn--small" onClick={() => resolveDispute(d.id)}>
                              Ask the client
                            </button>
                          ) : (
                            <Link className="btn btn--small btn--ghost" href={`/ask#ask-${d.decisionId}`}>
                              {status === "ready" ? "Send on the Ask page →" : status === "answered" ? "Review the answer →" : "Open the Ask page →"}
                            </Link>
                          )}
                          <button type="button" className="btn btn--small btn--ghost" onClick={() => setResolving(d.id)}>
                            Mark resolved
                          </button>
                          <button type="button" className="btn btn--small btn--ghost" onClick={() => startEdit(d)}>
                            Edit
                          </button>
                          <button type="button" className="btn btn--small btn--ghost" onClick={() => updateDispute(d.id, {}, "dismiss")}>
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {view === "unresolved" &&
            items.length > 0 &&
            ROLES.filter((r) => !items.some((d) => d.role === r)).map((r) => (
              <p className="dsim__clear" key={r}>
                ✓ {ROLE_INFO[r].who}: not enough information in the brief to identify a meaningful risk.
              </p>
            ))}
        </>
      )}

      {current?.notice && <p className="dsim__notice">{current.notice}</p>}
      {current && current.source === "ai" && (
        <p className="dsim__notice">Written by AI. Every quote was checked against the client&apos;s message; invented ones are dropped.</p>
      )}
    </section>
  );
}
