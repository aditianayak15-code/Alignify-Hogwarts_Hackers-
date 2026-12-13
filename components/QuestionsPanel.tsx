"use client";

import { useMemo, useState } from "react";
import { useProject } from "@/components/ProjectProvider";
import { reqId } from "@/lib/decisions";
import { generateQuestions, type ClientQ } from "@/lib/deliverables";
import { IMPORTANCE_RANK, type Importance } from "@/lib/readiness";
import { openTab } from "@/lib/wsnav";

const LEVELS: Importance[] = ["Critical", "High", "Medium", "Low"];

async function copy(text: string) {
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
}

/** Prioritised client questions: edit, add, remove, mark answered, copy one or all. */
export default function QuestionsPanel() {
  const { data, agreedPoints, disputes, qOverrides, setQOverride, qCustom, setQCustom, clientAnswers, accepted } = useProject();
  const [showAll, setShowAll] = useState(false);
  const [showRemoved, setShowRemoved] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ text: "", priority: "Medium" as Importance });
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const all = useMemo(() => {
    if (!data) return [];
    const items = disputes && disputes.forMessage === data.message ? disputes.items : [];
    const generated = generateQuestions(agreedPoints, items);
    return [...generated, ...qCustom].map((q) => {
      const o = qOverrides[q.id] ?? {};
      const autoAnswered = q.relatedId
        ? Boolean(accepted[q.relatedId]) || Boolean(clientAnswers[q.relatedId] && !clientAnswers[q.relatedId].undecided)
        : false;
      return {
        ...q,
        text: o.text ?? q.text,
        priority: o.priority ?? q.priority,
        removed: Boolean(o.removed),
        answered: o.answered ?? autoAnswered,
        edited: Boolean(o.text || o.priority),
      };
    });
  }, [data, agreedPoints, disputes, qCustom, qOverrides, accepted, clientAnswers]);

  if (!data) return null;

  const active = all
    .filter((q) => !q.removed)
    .sort((a, b) => Number(a.answered) - Number(b.answered) || IMPORTANCE_RANK[a.priority] - IMPORTANCE_RANK[b.priority]);
  const removed = all.filter((q) => q.removed);
  const limit = 6;
  const openOnes = active.filter((q) => !q.answered);
  const answeredOnes = active.filter((q) => q.answered);
  /* Answered questions stay visible (struck through) so they never seem to vanish. */
  const shown = showAll ? active : [...openOnes.slice(0, limit), ...answeredOnes];
  const openCount = active.filter((q) => !q.answered).length;

  function flash(key: string) {
    setCopied(key);
    window.setTimeout(() => setCopied(null), 1500);
  }

  function addCustom() {
    const text = draft.text.trim();
    if (text.length < 8) {
      setError("Write the question in at least a few words.");
      return;
    }
    if (all.some((q) => q.text.trim().toLowerCase() === text.toLowerCase())) {
      setError("That question is already on the list.");
      return;
    }
    const q: ClientQ = {
      id: `qc-${Date.now().toString(36)}`,
      text,
      why: "Added by you.",
      priority: draft.priority,
      relatedId: null,
      trigger: "Added by the developer",
      custom: true,
    };
    setQCustom([...qCustom, q], `Client question added: ${text}`);
    setShowAll(true);
    setAdding(false);
    setDraft({ text: "", priority: "Medium" });
    setError(null);
  }

  return (
    <section className="side__card qpanel" aria-labelledby="qpanel-title">
      <div className="side__head">
        <h3 id="qpanel-title">Client questions</h3>
        <span className="side__tag">{openCount} open · most important first</span>
      </div>

      {active.length === 0 && <p className="dsim__empty">No open questions. Every decision is settled.</p>}

      <ol className="qlist">
        {shown.map((q) => (
          <li key={q.id} className={q.answered ? "qitem qitem--done" : "qitem"}>
            {editing === q.id ? (
              <form
                className="dcard__edit"
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = draft.text.trim();
                  if (text.length < 8) return;
                  if (q.custom) {
                    setQCustom(
                      qCustom.map((c) => (c.id === q.id ? { ...c, text, priority: draft.priority } : c)),
                      `Client question edited: ${text}`,
                    );
                  } else {
                    setQOverride(q.id, { text, priority: draft.priority }, `Client question edited: ${text}`);
                  }
                  setEditing(null);
                }}
              >
                <label>
                  Question
                  <textarea rows={2} maxLength={300} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
                </label>
                <label>
                  Priority
                  <select value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: e.target.value as Importance })}>
                    {LEVELS.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                </label>
                <div className="dcard__btns">
                  <button type="submit" className="btn btn--small">
                    Save
                  </button>
                  <button type="button" className="btn btn--small btn--ghost" onClick={() => setEditing(null)}>
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="qitem__top">
                  <span className={`imp imp--${q.priority.toLowerCase()}`}>{q.priority}</span>
                  {q.relatedId ? (
                    <button type="button" className="linkbtn qitem__req" onClick={() => openTab("requirements", q.relatedId!)}>
                      {reqId(q.relatedId)}
                    </button>
                  ) : (
                    <span className="qitem__req">Custom</span>
                  )}
                  {q.answered && <span className="rstat rstat--ok">Answered</span>}
                  {q.edited && <span className="qitem__edited">edited</span>}
                </div>
                <p className="qitem__text">{q.text}</p>
                <p className="qitem__why">{q.why}</p>
                <p className="qitem__trigger">Triggered by: {q.trigger}</p>
                <div className="qitem__actions">
                  <button
                    type="button"
                    className="linkbtn"
                    onClick={async () => {
                      await copy(q.text);
                      flash(q.id);
                    }}
                  >
                    {copied === q.id ? "Copied" : "Copy"}
                  </button>
                  <button
                    type="button"
                    className="linkbtn"
                    onClick={() => {
                      setEditing(q.id);
                      setDraft({ text: q.text, priority: q.priority });
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="linkbtn"
                    onClick={() => setQOverride(q.id, { answered: !q.answered }, `Client question marked ${q.answered ? "not answered" : "answered"}: ${q.text}`)}
                  >
                    {q.answered ? "Mark not answered" : "Mark answered"}
                  </button>
                  <button
                    type="button"
                    className="linkbtn linkbtn--bad"
                    onClick={() => setQOverride(q.id, { removed: true }, `Client question removed: ${q.text}`)}
                  >
                    Remove
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
      </ol>

      {openOnes.length > limit && (
        <button type="button" className="linkbtn" onClick={() => setShowAll(!showAll)}>
          {showAll ? "Show fewer" : `Show all ${openOnes.length} open questions`}
        </button>
      )}

      {adding ? (
        <form
          className="dcard__edit qadd"
          onSubmit={(e) => {
            e.preventDefault();
            addCustom();
          }}
        >
          <label>
            Your question
            <textarea
              rows={2}
              maxLength={300}
              value={draft.text}
              onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              placeholder="e.g. Do you already own the domain name?"
            />
          </label>
          <label>
            Priority
            <select value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: e.target.value as Importance })}>
              {LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          {error && (
            <p className="crow__note crow__note--bad" role="alert">
              {error}
            </p>
          )}
          <div className="dcard__btns">
            <button type="submit" className="btn btn--small">
              Add question
            </button>
            <button
              type="button"
              className="btn btn--small btn--ghost"
              onClick={() => {
                setAdding(false);
                setError(null);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="dcard__btns">
          <button
            type="button"
            className="btn btn--small btn--ghost"
            onClick={() => {
              setAdding(true);
              setDraft({ text: "", priority: "Medium" });
            }}
          >
            + Add a question
          </button>
          <button
            type="button"
            className="btn btn--small btn--ink"
            disabled={openCount === 0}
            onClick={async () => {
              await copy(
                active
                  .filter((q) => !q.answered)
                  .map((q, i) => `${i + 1}. ${q.text}`)
                  .join("\n"),
              );
              flash("all");
            }}
          >
            {copied === "all" ? "Copied" : `Copy all ${openCount} open`}
          </button>
        </div>
      )}

      {removed.length > 0 && (
        <div className="qremoved">
          <button type="button" className="linkbtn" onClick={() => setShowRemoved(!showRemoved)}>
            {showRemoved ? "Hide removed" : `${removed.length} removed`}
          </button>
          {showRemoved && (
            <ul>
              {removed.map((q) => (
                <li key={q.id}>
                  {q.text}{" "}
                  <button type="button" className="linkbtn" onClick={() => setQOverride(q.id, { removed: false }, `Client question restored: ${q.text}`)}>
                    Restore
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
