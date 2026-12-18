"use client";

import { useState } from "react";
import { addConfirmation, addEvent, type ConfirmationRow, type SharedRow } from "@/lib/cloud/api";

const STATUS: Record<string, string> = {
  advance: "Advance payment",
  planned: "Planned",
  "in-progress": "In progress",
  delivered: "Delivered, waiting for your approval",
  "changes-requested": "You asked for changes",
  approved: "Approved",
};

function when(iso: string) {
  try {
    return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}

/** Milestones in the client's project room: see delivery proof, approve or ask for changes. */
export default function RoomMilestones({
  projectId,
  shared,
  confirms,
  me,
  who,
  onChange,
}: {
  projectId: string;
  shared: SharedRow | null;
  confirms: ConfirmationRow[];
  me: string;
  who: string;
  onChange: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [choice, setChoice] = useState<"approve" | "changes" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const milestones = shared?.milestones ?? [];
  if (milestones.length === 0) return null;

  /* A decision counts for the delivery it was made on: a newer proof needs a new decision. */
  const lastProofAt = (id: string) => milestones.find((m) => m.id === id)?.proof.slice(-1)[0]?.at ?? "";
  const decisionFor = (id: string) =>
    confirms
      .filter((c) => c.kind === "milestone" && c.ref === id && c.at >= lastProofAt(id))
      .slice(-1)[0];

  async function send(id: string, title: string) {
    if (busy) return;
    setError(null);
    if (!choice) return setError("Choose approve or ask for changes.");
    if (choice === "changes" && note.trim().length < 3) return setError("Say what should change.");
    setBusy(true);
    const res = await addConfirmation(projectId, { kind: "milestone", ref: id, decision: choice, note: note.trim() || null, display_name: me });
    if (res.ok) {
      await addEvent(
        projectId,
        "client",
        choice === "approve" ? "approved" : "changes",
        choice === "approve" ? `${me} approved “${title}”` : `${me} asked for changes on “${title}”: ${note.trim().slice(0, 200)}`,
      );
      setOpen(null);
      setChoice(null);
      setNote("");
      await onChange();
    } else setError(res.error);
    setBusy(false);
  }

  return (
    <section className="cpage__card room__ms">
      <p className="eyebrow eyebrow--small">Work and payments</p>
      <h2 className="cpage__title cpage__title--small">Milestones ({milestones.length})</h2>
      <p className="cpage__small">Payments are tracked here only. No money moves through Alignify.</p>
      <ol className="room__mslist">
        {milestones.map((m) => {
          const d = decisionFor(m.id);
          const delivered = m.status === "delivered";
          return (
            <li key={m.id} className={`room__msitem room__msitem--${m.status}`}>
              <div className="room__mshead">
                <b>{m.title}</b>
                <span>₹{m.amount.toLocaleString("en-IN")}</span>
              </div>
              {m.description && <p className="cpage__small">{m.description}</p>}
              <p className="room__msstatus">
                {STATUS[m.status] ?? m.status}
                {m.paid ? ` · ${m.paid >= m.amount ? "paid" : `₹${m.paid.toLocaleString("en-IN")} paid`}` : ""}
              </p>
              {m.proof.length > 0 && (
                <ul className="room__proof">
                  {m.proof.slice(-3).map((p, i) => (
                    <li key={p.at + i}>
                      <small>{when(p.at)}</small> {p.note}{" "}
                      {p.link && /^https?:\/\//i.test(p.link) && (
                        <a href={p.link} target="_blank" rel="noreferrer noopener">
                          Open the delivery
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {d && (
                <p className="room__done">
                  {d.decision === "approve" ? "You approved this" : "You asked for changes"} on {when(d.at)}
                  {d.note ? `: “${d.note}”` : "."}
                </p>
              )}
              {delivered && !d && (
                <>
                  {open !== m.id ? (
                    <button type="button" className="btn btn--small btn--primary" onClick={() => (setOpen(m.id), setChoice(null), setNote(""), setError(null))}>
                      Review this delivery
                    </button>
                  ) : (
                    <div className="room__review">
                      <div className="cq__opts" role="radiogroup" aria-label={`Your decision on ${m.title}`}>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={choice === "approve"}
                          className={choice === "approve" ? "cq__opt cq__opt--on" : "cq__opt"}
                          onClick={() => setChoice("approve")}
                        >
                          <span className="cq__dot" aria-hidden="true" />
                          Approve, this is done
                        </button>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={choice === "changes"}
                          className={choice === "changes" ? "cq__opt cq__opt--on" : "cq__opt"}
                          onClick={() => setChoice("changes")}
                        >
                          <span className="cq__dot" aria-hidden="true" />
                          Ask for changes
                        </button>
                      </div>
                      {choice && (
                        <textarea
                          className="cq__own"
                          rows={3}
                          maxLength={1000}
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder={choice === "approve" ? "Anything to add? (optional)" : `What should ${who} change?`}
                        />
                      )}
                      {error && <p className="cq__err">{error}</p>}
                      <div className="room__qfoot">
                        <button type="button" className="btn btn--small btn--primary" onClick={() => void send(m.id, m.title)} disabled={busy}>
                          {busy ? "Sending…" : "Send"}
                        </button>
                        <button type="button" className="linkbtn" onClick={() => setOpen(null)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
