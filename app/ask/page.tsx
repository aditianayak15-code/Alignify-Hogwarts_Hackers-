"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import FlowSteps from "@/components/FlowSteps";
import RoomPanel from "@/components/RoomPanel";
import { useAuth } from "@/components/AuthProvider";
import { useProject } from "@/components/ProjectProvider";
import {
  codeFromText,
  decodePayload,
  isClientReply,
  isExpired,
  mailLink,
  whatsappLink,
  type ClientReplyPayload,
} from "@/lib/share";
import { verdictLabel, VERDICT_CLASS } from "@/lib/verdicts";

export default function AskPage() {
  const {
    hydrated,
    data,
    projectId,
    projectName,
    agreedPoints,
    points,
    chosen,
    setChosen,
    setResults,
    results,
    clientAnswers,
    accepted,
    acceptAnswer,
    undoAccept,
    developerName,
    setDeveloperName,
    linkSentAt,
    createQuestionLink,
    links,
    revokeLink,
    replyAt,
    clientName,
    importReply,
    counts,
    disputes,
  } = useProject();
  const auth = useAuth();

  const openPoints = useMemo(() => {
    return points.filter((point) => {
      const agreed = agreedPoints.find((p) => p.id === point.id);
      return agreed && agreed.label !== "Confirmed";
    });
  }, [points, agreedPoints]);

  const [include, setInclude] = useState<Record<string, boolean>>({});
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [pasted, setPasted] = useState("");
  const [importNote, setImportNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  /* Start with every open point included. */
  useEffect(() => {
    setInclude((current) => {
      const next = { ...current };
      for (const point of openPoints) if (next[point.id] === undefined) next[point.id] = true;
      return next;
    });
  }, [openPoints]);

  /* A new lock or a new selection makes the old link out of date. */
  useEffect(() => {
    setLink("");
  }, [include, projectId]);

  const selected = openPoints.filter((p) => include[p.id]);
  const lockable = openPoints.filter((p) => p.readings.length > 0);
  const lockedCount = lockable.filter((p) => chosen[p.id] !== undefined).length;

  async function copy(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const area = document.createElement("textarea");
      area.value = value;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(key);
    window.setTimeout(() => setCopied(null), 1600);
  }

  async function createLink() {
    if (!data || selected.length === 0) return;
    const url = await createQuestionLink(
      selected.map((point) => ({ i: point.id, n: point.name, t: point.question, o: point.readings.slice(0, 2) })),
    );
    setLink(url);
  }

  const questionLinks = links.filter((l) => l.kind === "questions");

  const shareText = `Hi! Before I start on "${projectName}", could you answer ${selected.length} quick question${
    selected.length === 1 ? "" : "s"
  }? It takes about 2 minutes and makes sure we agree on everything:\n`;

  async function importPasted() {
    setImportNote(null);
    const code = codeFromText(pasted);
    if (!code) return;
    setBusy(true);
    const reply = await decodePayload<ClientReplyPayload>(code);
    if (!reply || !isClientReply(reply)) {
      setBusy(false);
      setImportNote({ ok: false, text: "That is not a client reply link. Paste the whole link the client sent you." });
      return;
    }
    const result = await importReply(reply);
    setBusy(false);
    if (!result.ok) {
      const why: Record<string, string> = {
        "other-project": "This reply belongs to a different project. Open that project in My projects, then paste it again.",
        "no-review": "Review the message first, then import the reply.",
        revoked: "This reply came from a link you revoked, so it was refused.",
        expired: "This reply came from a link that had expired, so it was refused. Send the client a new link.",
        duplicate: "These answers were already imported. Nothing changed.",
        "unknown-link": "This reply does not come from a link created for this project, so it was refused.",
      };
      setImportNote({ ok: false, text: why[result.reason ?? "no-review"] });
      return;
    }
    setPasted("");
    setImportNote({
      ok: true,
      text: `Imported ${result.answered} answer${result.answered === 1 ? "" : "s"}. ${result.compared} compared with your locked answers, ${result.matched} matched.`,
    });
  }

  const answered = points.filter((p) => clientAnswers[p.id]);

  if (!hydrated) {
    return (
      <main className="ask">
        <p className="projects__empty">Loading…</p>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="ask">
        <FlowSteps />
        <div className="empty-state">
          <p className="eyebrow eyebrow--small">03 / Ask the client</p>
          <h1 className="section-title">Review a message first.</h1>
          <p className="page-head__sub">
            Alignify needs the client&apos;s message to know which points are still open.
          </p>
          <Link className="btn btn--primary" href="/workspace">
            Review a client message
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="ask">
      <FlowSteps />
      <div className="page-head">
        <div>
          <p className="eyebrow eyebrow--small">03 / Ask the client</p>
          <h1 className="section-title">One link. The client answers. You both agree.</h1>
          <p className="page-head__sub">
            Lock what <em>you</em> think first. Then send one link. The client answers on their phone without seeing
            your answers, so neither side influences the other. Their answers come back and are compared for you.
          </p>
        </div>
      </div>

      {openPoints.length === 0 && answered.length === 0 ? (
        <div className="empty-state">
          <h2 className="ask__h2">Nothing is open. Every point is confirmed.</h2>
          <Link className="btn btn--primary" href="/plan">
            Next: plan and quote →
          </Link>
        </div>
      ) : (
        <>
          {/* ---------------- Step A ---------------- */}
          <section className="ask__card">
            <div className="ask__head">
              <span className="ask__step">A</span>
              <div>
                <h2 className="ask__h2">Lock your own answers (private)</h2>
                <p className="ask__sub">
                  The client never sees these. When their answer comes back, Alignify compares the two.{" "}
                  {lockable.length > 0 && (
                    <b>
                      {lockedCount} of {lockable.length} locked.
                    </b>
                  )}
                </p>
              </div>
            </div>

            <div className="ask__rows">
              {openPoints.map((point) => (
                <div className="lockrow" key={point.id} id={`ask-${point.id}`}>
                  <div className="lockrow__info">
                    <p className="lockrow__name">
                      {point.name}{" "}
                      <span className={point.label === "Missing" ? "pill pill--mute" : "pill pill--warn"}>{point.label}</span>
                      {disputes?.items.some((d) => d.decisionId === point.id && d.resolveAt) && (
                        <span className="pill pill--dispute" title="Answering this prevents a predicted dispute">
                          Prevents a dispute
                        </span>
                      )}
                    </p>
                    <p className="lockrow__q">{point.question}</p>
                  </div>
                  {point.readings.length > 0 ? (
                    <div className="lockrow__opts" role="radiogroup" aria-label={`Your answer for ${point.name}`}>
                      {point.readings.map((reading, i) => (
                        <button
                          type="button"
                          key={reading + i}
                          role="radio"
                          aria-checked={chosen[point.id] === i}
                          className={chosen[point.id] === i ? "reading reading--on" : "reading"}
                          onClick={() => {
                            setChosen((current) => ({ ...current, [point.id]: i }));
                            setResults((current) => {
                              const next = { ...current };
                              delete next[point.id];
                              return next;
                            });
                          }}
                        >
                          <span className="reading__dot" aria-hidden="true" />
                          <span>{reading}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="lockrow__none">No wording to choose from. The client answers in their own words.</p>
                  )}
                  <label className="lockrow__include">
                    <input
                      type="checkbox"
                      checked={Boolean(include[point.id])}
                      onChange={(event) => setInclude((current) => ({ ...current, [point.id]: event.target.checked }))}
                    />
                    Ask the client
                  </label>
                </div>
              ))}
            </div>
          </section>

          {/* ---------------- Step B: shared project room (needs an account) ---------------- */}
          <RoomPanel questions={selected.map((point) => ({ i: point.id, n: point.name, t: point.question, o: point.readings.slice(0, 2) }))} />

          {/* ---------------- Step B / C: one link, no account ---------------- */}
          <section className="ask__card">
            <div className="ask__head">
              <span className="ask__step">{auth.cloud ? "or" : "B"}</span>
              <div>
                <h2 className="ask__h2">{auth.cloud ? "Or send a one-off link (no account needed)" : "Send the client one link"}</h2>
                <p className="ask__sub">
                  {selected.length} question{selected.length === 1 ? "" : "s"} selected. The questions travel inside the link, so
                  nothing is stored on a server. The client sends a reply link back and you paste it below.
                </p>
              </div>
            </div>

            <div className="ask__send">
              <label className="field">
                <span>Your name (shown to the client)</span>
                <input
                  value={developerName}
                  onChange={(event) => setDeveloperName(event.target.value)}
                  placeholder="For example: Princi"
                  maxLength={60}
                />
              </label>
              <button
                type="button"
                className="btn btn--primary"
                onClick={createLink}
                disabled={selected.length === 0 || Boolean(link)}
              >
                {link ? "Link ready ✓" : "Create the client link"}
              </button>
            </div>

            {link && (
              <div className="linkbox">
                <input className="linkbox__url" value={link} readOnly onFocus={(event) => event.target.select()} aria-label="Client link" />
                <div className="linkbox__actions">
                  <button type="button" className="btn btn--small btn--ink" onClick={() => copy(link, "link")}>
                    {copied === "link" ? "Copied" : "Copy link"}
                  </button>
                  <a className="btn btn--small btn--wa" href={whatsappLink(shareText + link)} target="_blank" rel="noreferrer">
                    Send on WhatsApp
                  </a>
                  <a className="btn btn--small btn--ghost" href={mailLink(`Quick questions about ${projectName}`, shareText + link)}>
                    Email
                  </a>
                  <a className="btn btn--small btn--ghost" href={link} target="_blank" rel="noreferrer">
                    Preview as client
                  </a>
                </div>
                {link.startsWith("http://localhost") && (
                  <p className="linkbox__warn">
                    This is a localhost link, so it only opens on this computer. Deploy the app (for example on Vercel)
                    to send links a client can open on their phone.
                  </p>
                )}
              </div>
            )}
            {linkSentAt && !link && (
              <p className="ask__sub">A link was created earlier. Create a new one if you changed your answers or the list.</p>
            )}
          </section>

          {questionLinks.length > 0 && (
            <section className="ask__card ask__links">
              <div className="ask__head">
                <span className="ask__step">✓</span>
                <div>
                  <h2 className="ask__h2">Links you have sent</h2>
                  <p className="ask__sub">
                    Each link works for 14 days. Revoke a link if it was sent to the wrong person: answers from it will be
                    refused. (The questions inside a link cannot be unsent, because nothing is stored on a server.)
                  </p>
                </div>
              </div>
              <ul className="linklist">
                {[...questionLinks].reverse().map((l) => {
                  const state = l.revokedAt ? "Revoked" : isExpired(l.expiresAt) ? "Expired" : "Active";
                  return (
                    <li key={l.id} className={`linklist__row linklist__row--${state.toLowerCase()}`}>
                      <span className="linklist__state">{state}</span>
                      <span className="linklist__meta">
                        {l.questionIds?.length ?? 0} questions · sent{" "}
                        {new Date(l.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} ·{" "}
                        {state === "Active"
                          ? `works until ${new Date(l.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
                          : state === "Revoked"
                            ? "answers refused"
                            : "no longer accepted"}
                      </span>
                      {state === "Active" && (
                        <button type="button" className="link-btn link-btn--bad" onClick={() => revokeLink(l.id)}>
                          Revoke
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* ---------------- Step C ---------------- */}
          <section className="ask__card">
            <div className="ask__head">
              <span className="ask__step">C</span>
              <div>
                <h2 className="ask__h2">Bring back the client&apos;s answers</h2>
                <p className="ask__sub">
                  When the client finishes, they get a reply link to send you. Open it in this browser, or paste it here.
                </p>
              </div>
            </div>
            <div className="ask__import">
              <input
                value={pasted}
                onChange={(event) => setPasted(event.target.value)}
                placeholder="Paste the reply link from the client"
                aria-label="Client reply link"
              />
              <button type="button" className="btn btn--primary" onClick={importPasted} disabled={busy || pasted.trim().length < 10}>
                {busy ? "Importing…" : "Import answers"}
              </button>
            </div>
            {importNote && (
              <p className={importNote.ok ? "notice notice--ok" : "alert"} role="status">
                {importNote.text}
              </p>
            )}

            {answered.length > 0 && (
              <div className="answers">
                <p className="answers__head">
                  {clientName ? `${clientName}'s answers` : "Client's answers"}
                  {replyAt && <span> · received {new Date(replyAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>}
                </p>
                {(() => {
                  const matches = answered.filter((p) => !accepted[p.id] && results[p.id]?.verdict === "Match" && chosen[p.id] !== undefined);
                  return matches.length > 1 ? (
                    <button
                      type="button"
                      className="btn btn--small btn--ink answers__bulk"
                      onClick={() => matches.forEach((p) => acceptAnswer(p.id, p.readings[chosen[p.id]], "match"))}
                    >
                      Confirm all {matches.length} matches
                    </button>
                  ) : null;
                })()}
                {answered.map((point) => {
                  const answer = clientAnswers[point.id];
                  const pick = chosen[point.id];
                  const mine = pick !== undefined ? point.readings[pick] : null;
                  const result = results[point.id];
                  const accept = accepted[point.id];
                  const agreed = Boolean(accept);
                  return (
                    <div className={agreed ? "answer answer--ok" : "answer"} key={point.id}>
                      <p className="answer__name">{point.name}</p>
                      <div className="answer__grid">
                        <p>
                          <span className="answer__who answer__who--dev">You locked</span>
                          {mine ?? <em>Nothing locked</em>}
                        </p>
                        <p>
                          <span className="answer__who answer__who--client">Client said</span>
                          {answer.undecided ? <em>Not decided yet</em> : answer.text}
                        </p>
                      </div>
                      <div className="answer__foot">
                        {answer.undecided && !mine ? (
                          <span className="verdict verdict--mute">Missing</span>
                        ) : (
                          result && <span className={VERDICT_CLASS[result.verdict] ?? "verdict"}>{verdictLabel(result.verdict)}</span>
                        )}
                        {result && <span className="answer__reason">{result.reason}</span>}
                        {agreed ? (
                          <span className="answer__done">
                            ✓ Signed off by both sides
                            <button type="button" className="link-btn" onClick={() => undoAccept(point.id)}>
                              Undo
                            </button>
                          </span>
                        ) : answer.undecided ? (
                          <span className="answer__reason">Still open. Settle it on a call, then accept it on the review page.</span>
                        ) : result?.verdict === "Match" && mine ? (
                          <button type="button" className="btn btn--small btn--primary" onClick={() => acceptAnswer(point.id, mine, "match")}>
                            Confirm agreement
                          </button>
                        ) : (
                          <button type="button" className="btn btn--small btn--primary" onClick={() => acceptAnswer(point.id, answer.text, "client")}>
                            Accept client&apos;s answer
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      <div className="next-step">
        <div>
          <p className="next-step__title">
            {counts.Confirmed} of {points.length} decisions agreed.
          </p>
          <p className="next-step__text">Agreed points go into the plan, the quote and the final brief.</p>
        </div>
        <Link className="btn btn--primary" href="/plan">
          Next: plan and quote →
        </Link>
      </div>
    </main>
  );
}
