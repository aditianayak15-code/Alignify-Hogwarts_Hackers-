"use client";

import { useState } from "react";
import { useProject } from "@/components/ProjectProvider";
import type { CustomReq } from "@/lib/projectStore";

/** A builder's note on one requirement. Notes never change the client's words or the label. */
export function ReqNote({ id }: { id: string }) {
  const { commitments, setCommitment } = useProject();
  const note = commitments[id]?.note ?? "";
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(note);

  if (!open) {
    return (
      <div className="reqnote">
        {note ? <p className="reqnote__text">Your note: {note}</p> : null}
        <button
          type="button"
          className="linkbtn"
          onClick={() => {
            setDraft(note);
            setOpen(true);
          }}
        >
          {note ? "Edit note" : "Add a note"}
        </button>
      </div>
    );
  }
  return (
    <form
      className="reqnote dcard__edit"
      onSubmit={(e) => {
        e.preventDefault();
        setCommitment(id, { note: draft.trim() || undefined });
        setOpen(false);
      }}
    >
      <label>
        Your note (only you see it; it does not change the label)
        <textarea rows={2} maxLength={500} value={draft} onChange={(e) => setDraft(e.target.value)} />
      </label>
      <div className="dcard__btns">
        <button type="submit" className="btn btn--small">
          Save note
        </button>
        <button type="button" className="btn btn--small btn--ghost" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

const STATUS_TEXT: Record<CustomReq["status"], string> = {
  proposed: "Proposed by you, not confirmed by the client",
  "client-agreed": "Client agreed (outside the original message)",
  dropped: "Dropped",
};

/** Requirements the developer adds. Labelled as the builder's, never as the client's words. */
export function CustomRequirements() {
  const { customReqs, setCustomReqs } = useProject();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ title: "", description: "" });
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function submit(id: string | null) {
    const title = draft.title.trim();
    if (title.length < 3) {
      setError("Give the requirement a short title.");
      return;
    }
    if (id) {
      const before = customReqs.find((r) => r.id === id);
      setCustomReqs(
        customReqs.map((r) => (r.id === id ? { ...r, title, description: draft.description.trim() } : r)),
        `Your requirement edited: ${title}`,
        before?.title,
        title,
      );
      setEditing(null);
    } else {
      const r: CustomReq = { id: `C-${String(customReqs.length + 1).padStart(2, "0")}-${Date.now().toString(36).slice(-3)}`, title, description: draft.description.trim(), status: "proposed", at: new Date().toISOString() };
      setCustomReqs([...customReqs, r], `Requirement added by you: ${title}`);
      setAdding(false);
    }
    setDraft({ title: "", description: "" });
    setError(null);
  }

  const form = (id: string | null) => (
    <form
      className="dcard__edit"
      onSubmit={(e) => {
        e.preventDefault();
        submit(id);
      }}
    >
      <label>
        Requirement
        <input value={draft.title} maxLength={120} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="e.g. Mobile-friendly layout" />
      </label>
      <label>
        Details
        <textarea rows={2} maxLength={500} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
      </label>
      {error && (
        <p className="crow__note crow__note--bad" role="alert">
          {error}
        </p>
      )}
      <div className="dcard__btns">
        <button type="submit" className="btn btn--small">
          {id ? "Save" : "Add requirement"}
        </button>
        <button
          type="button"
          className="btn btn--small btn--ghost"
          onClick={() => {
            setAdding(false);
            setEditing(null);
            setError(null);
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );

  return (
    <section className="creqs" aria-labelledby="creqs-title">
      <div className="rdy__head">
        <h4 id="creqs-title">Added by you ({customReqs.length})</h4>
        {!adding && (
          <button
            type="button"
            className="btn btn--small btn--ghost"
            onClick={() => {
              setAdding(true);
              setDraft({ title: "", description: "" });
            }}
          >
            + Add requirement
          </button>
        )}
      </div>
      <p className="bedit__note">
        Requirements you add are not from the client&apos;s message. They are shown as your proposal and never as Confirmed.
      </p>
      {adding && form(null)}
      <div className="creqs__list">
        {customReqs.map((r) =>
          editing === r.id ? (
            <div className="creq" key={r.id}>
              {form(r.id)}
            </div>
          ) : (
            <div className={`creq creq--${r.status}`} key={r.id}>
              <div className="crow__top">
                <span className="point__num">{r.id.split("-").slice(0, 2).join("-")}</span>
                <b className="creq__title">{r.title}</b>
                <span className="tstate tstate--dev">{STATUS_TEXT[r.status]}</span>
              </div>
              {r.description && <p className="task__desc">{r.description}</p>}
              <div className="qitem__actions">
                <button
                  type="button"
                  className="linkbtn"
                  onClick={() => {
                    setEditing(r.id);
                    setDraft({ title: r.title, description: r.description });
                  }}
                >
                  Edit
                </button>
                {r.status !== "client-agreed" && (
                  <button
                    type="button"
                    className="linkbtn"
                    onClick={() =>
                      setCustomReqs(
                        customReqs.map((x) => (x.id === r.id ? { ...x, status: "client-agreed" } : x)),
                        `Client agreed to your requirement: ${r.title}`,
                        STATUS_TEXT[r.status],
                        STATUS_TEXT["client-agreed"],
                      )
                    }
                  >
                    Client agreed
                  </button>
                )}
                {r.status !== "proposed" && (
                  <button
                    type="button"
                    className="linkbtn"
                    onClick={() =>
                      setCustomReqs(
                        customReqs.map((x) => (x.id === r.id ? { ...x, status: "proposed" } : x)),
                        `Your requirement set back to proposed: ${r.title}`,
                        STATUS_TEXT[r.status],
                        STATUS_TEXT.proposed,
                      )
                    }
                  >
                    Back to proposed
                  </button>
                )}
                {confirmDelete === r.id ? (
                  <span className="confirm-inline">
                    Delete?
                    <button
                      type="button"
                      className="linkbtn linkbtn--bad"
                      onClick={() => {
                        setCustomReqs(customReqs.filter((x) => x.id !== r.id), `Your requirement deleted: ${r.title}`);
                        setConfirmDelete(null);
                      }}
                    >
                      Yes
                    </button>
                    <button type="button" className="linkbtn" onClick={() => setConfirmDelete(null)}>
                      No
                    </button>
                  </span>
                ) : (
                  <button type="button" className="linkbtn linkbtn--bad" onClick={() => setConfirmDelete(r.id)}>
                    Delete
                  </button>
                )}
              </div>
            </div>
          ),
        )}
      </div>
    </section>
  );
}
