"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useProject } from "@/components/ProjectProvider";
import { trackRow, TRACK_LABEL, type TrackRow, type TrackState } from "@/lib/commitments";
import { reqId } from "@/lib/decisions";
import { openTab } from "@/lib/wsnav";

const STATE_CLASS: Record<TrackState, string> = {
  awaiting: "tstate tstate--warn",
  clarified: "tstate tstate--dev",
  review: "tstate tstate--dev",
  accepted: "tstate tstate--ok",
  declined: "tstate tstate--bad",
  renegotiate: "tstate tstate--bad",
  agreed: "tstate tstate--ok",
  unresolved: "tstate tstate--mute",
};

const CMP_CLASS: Record<string, string> = {
  Match: "cmp cmp--ok",
  "Partial match": "cmp cmp--warn",
  Conflict: "cmp cmp--bad",
  Unresolved: "cmp cmp--mute",
};

const SOURCE_TEXT = { request: "In the original request", clarification: "Client's clarification", agreed: "Agreed answer" };

/** Client vs builder comparison room, with the intent-vs-commitment state of every requirement. */
export default function Commitments() {
  const {
    points,
    accepted,
    clientAnswers,
    commitments,
    setCommitment,
    chosen,
    results,
    setResults,
    links,
    acceptAnswer,
    compareOne,
  } = useProject();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ id: string; text: string; ok: boolean } | null>(null);
  const [filter, setFilter] = useState<"all" | "open" | "agreed">("open");

  const asked = useMemo(() => {
    const ids = new Set<string>();
    for (const l of links) if (l.kind === "questions" && !l.revokedAt) for (const q of l.questionIds ?? []) ids.add(q);
    return ids;
  }, [links]);

  const rows: TrackRow[] = points.map((p) =>
    trackRow(p, {
      accepted: accepted[p.id],
      clientAnswer: clientAnswers[p.id],
      commitment: commitments[p.id],
      chosenReading: chosen[p.id] !== undefined && chosen[p.id] >= 0 ? (p.readings[chosen[p.id]] ?? null) : null,
      verdict: results[p.id]?.verdict ?? null,
      askedInLink: asked.has(p.id),
    }),
  );
  const agreedCount = rows.filter((r) => r.state === "agreed").length;
  const shown = rows.filter((r) => (filter === "all" ? true : filter === "agreed" ? r.state === "agreed" : r.state !== "agreed"));

  async function compare(row: TrackRow) {
    const point = points.find((p) => p.id === row.id);
    if (!point || !row.builderSide || !row.clientSide) return;
    setBusy(row.id);
    const result = await compareOne(point, row.builderSide, row.clientSide);
    setBusy(null);
    if (!result) {
      setNote({ id: row.id, text: "The comparison failed. Try again in a moment.", ok: false });
      return;
    }
    setResults((current) => ({ ...current, [row.id]: result }));
    setNote({ id: row.id, text: `Compared: ${result.reason}`, ok: true });
  }

  function accept(row: TrackRow) {
    if (row.clientSource === "clarification" && row.clientSide) {
      /* The builder accepts the client's clarified answer: now both sides agree. */
      acceptAnswer(row.id, row.clientSide, "client");
    }
    setCommitment(row.id, { state: "accepted" });
  }

  return (
    <section className="cmt" aria-labelledby="cmt-title">
      <div className="cmt__head">
        <div>
          <p className="dsim__eyebrow">Client vs builder</p>
          <h3 className="dsim__title" id="cmt-title">
            What was discussed, and what was actually agreed
          </h3>
          <p className="dsim__sub">
            The client&apos;s words stay on the left, untouched. Your proposal is on the right. A client clarification is
            never treated as your agreement: accept, decline or ask to renegotiate each one yourself.
          </p>
        </div>
        <div className="dsim__score">
          <span className="dsim__big">
            {agreedCount}
            <small> / {rows.length}</small>
          </span>
          <span className="dsim__scoretext">agreed by both</span>
        </div>
      </div>

      <div className="dsim__views" role="group" aria-label="Show requirements">
        {(
          [
            ["open", "Not agreed yet", rows.length - agreedCount],
            ["agreed", "Agreed", agreedCount],
            ["all", "All", rows.length],
          ] as const
        ).map(([id, label, n]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            className={filter === id ? "vtab vtab--on" : "vtab"}
            onClick={() => setFilter(id)}
          >
            {label} <span className="vtab__n">{n}</span>
          </button>
        ))}
        <Link className="btn btn--small btn--ghost cmt__ask" href="/ask">
          Send questions to the client →
        </Link>
      </div>

      <div className="cmt__list">
        {shown.length === 0 && <p className="dsim__empty">Nothing here.</p>}
        {shown.map((row) => {
          const c = commitments[row.id];
          const isEditing = editing === row.id;
          return (
            <article className="crow" key={row.id} id={`commit-${row.id}`}>
              <div className="crow__top">
                <button type="button" className="linkbtn crow__name" onClick={() => openTab("requirements", row.id)}>
                  {reqId(row.id)} {row.name}
                </button>
                <span className={STATE_CLASS[row.state]}>{TRACK_LABEL[row.state]}</span>
                {row.comparison !== "Unresolved" && <span className={CMP_CLASS[row.comparison]}>{row.comparison}</span>}
              </div>
              <div className="crow__sides">
                <div className="crow__side crow__side--client">
                  <span className="dcard__label">Client side</span>
                  {row.clientSide ? (
                    <>
                      <p className="crow__text">&ldquo;{row.clientSide}&rdquo;</p>
                      <span className="crow__src">{row.clientSource ? SOURCE_TEXT[row.clientSource] : ""}</span>
                    </>
                  ) : (
                    <p className="crow__none">The client has not said anything about this yet.</p>
                  )}
                </div>
                <div className="crow__side crow__side--builder">
                  <span className="dcard__label">Builder side</span>
                  {isEditing ? (
                    <form
                      className="crow__edit"
                      onSubmit={(e) => {
                        e.preventDefault();
                        setCommitment(row.id, { proposal: draft.trim() || undefined });
                        setEditing(null);
                      }}
                    >
                      <textarea
                        rows={2}
                        maxLength={400}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        aria-label={`Your proposal for ${row.name}`}
                        placeholder="What you will actually deliver"
                      />
                      <div className="dcard__btns">
                        <button type="submit" className="btn btn--small">
                          Save
                        </button>
                        <button type="button" className="btn btn--small btn--ghost" onClick={() => setEditing(null)}>
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : row.builderSide ? (
                    <p className="crow__text">{row.builderSide}</p>
                  ) : (
                    <p className="crow__none">No proposal yet.</p>
                  )}
                  {!isEditing && (
                    <button
                      type="button"
                      className="linkbtn"
                      onClick={() => {
                        setEditing(row.id);
                        setDraft(c?.proposal ?? row.builderSide ?? "");
                      }}
                    >
                      {row.builderSide ? "Edit proposal" : "Add proposal"}
                    </button>
                  )}
                </div>
              </div>
              <div className="crow__actions">
                <button
                  type="button"
                  className="btn btn--small btn--ghost"
                  disabled={!row.clientSide || !row.builderSide || busy === row.id}
                  title={!row.clientSide || !row.builderSide ? "Both sides need text to compare" : undefined}
                  onClick={() => compare(row)}
                >
                  {busy === row.id ? "Comparing…" : "Compare"}
                </button>
                {row.state !== "agreed" && (
                  <button
                    type="button"
                    className="btn btn--small"
                    disabled={!row.canAccept}
                    title={
                      !row.canAccept
                        ? "The client's words are unclear or missing here. Get their clarification first, so nothing is agreed on a guess."
                        : undefined
                    }
                    onClick={() => accept(row)}
                  >
                    Accept
                  </button>
                )}
                {c?.state !== "declined" && (
                  <button type="button" className="btn btn--small btn--ghost" onClick={() => setCommitment(row.id, { state: "declined" })}>
                    Decline
                  </button>
                )}
                {c?.state !== "renegotiate" && (
                  <button type="button" className="btn btn--small btn--ghost" onClick={() => setCommitment(row.id, { state: "renegotiate" })}>
                    Needs renegotiation
                  </button>
                )}
                {c?.state && (
                  <button type="button" className="linkbtn" onClick={() => setCommitment(row.id, { state: undefined })}>
                    Clear my decision
                  </button>
                )}
              </div>
              {note?.id === row.id && (
                <p className={note.ok ? "crow__note" : "crow__note crow__note--bad"} role="status">
                  {note.text}
                </p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
