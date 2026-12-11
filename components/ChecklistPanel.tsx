"use client";

import { useEffect, useMemo, useState } from "react";
import { fileSafe } from "@/components/BriefEditor";
import { useProject } from "@/components/ProjectProvider";
import { reqId } from "@/lib/decisions";
import { generateTasks, tasksCsv, type Task } from "@/lib/deliverables";
import type { Importance } from "@/lib/readiness";

const LEVELS: Importance[] = ["Critical", "High", "Medium", "Low"];
type View = "all" | "pending" | "done";

/** Deliverables checklist generated from the brief: add, edit, delete, complete, reorder, filter, copy, export. */
export default function ChecklistPanel() {
  const { data, projectName, agreedPoints, accepted, depStatus, tasks, setTasks } = useProject();
  const [view, setView] = useState<View>("all");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Task | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const generated = useMemo(
    () => (data ? generateTasks({ projectName, message: data.message, points: agreedPoints, accepted, depStatus }) : []),
    [data, projectName, agreedPoints, accepted, depStatus],
  );

  /* Create the checklist once per review, from the brief. After that it is yours to change. */
  useEffect(() => {
    if (data && tasks === null) setTasks(generated);
  }, [data, tasks, generated, setTasks]);

  if (!data) return null;
  const list = tasks ?? generated;
  const done = list.filter((t) => t.done).length;
  const shown = list.filter((t) => (view === "all" ? true : view === "done" ? t.done : !t.done));

  function update(next: Task[], what: string) {
    setTasks(next, what);
  }

  function move(id: string, dir: -1 | 1) {
    const i = list.findIndex((t) => t.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    const next = list.slice();
    [next[i], next[j]] = [next[j], next[i]];
    update(next, `Checklist reordered: ${list[i].name}`);
  }

  function refresh() {
    const have = new Set(list.map((t) => t.id));
    const added = generated.filter((t) => !have.has(t.id));
    update([...list, ...added], `Checklist updated from the brief (${added.length} new)`);
    setNote(added.length ? `${added.length} new task${added.length === 1 ? "" : "s"} added from the brief. Your changes were kept.` : "Nothing new in the brief. Your changes were kept.");
    window.setTimeout(() => setNote(null), 3000);
  }

  function download(name: string, text: string, type: string) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const asText = () => list.map((t) => `[${t.done ? "x" : " "}] ${t.name} (${t.priority})${t.party ? `, ${t.party}` : ""}`).join("\n");

  return (
    <section className="side__card tlist" aria-labelledby="tlist-title">
      <div className="side__head">
        <h3 id="tlist-title">Deliverables checklist</h3>
        <span className="side__tag">
          {done} of {list.length} done
        </span>
      </div>

      <div className="dsim__views" role="group" aria-label="Show tasks">
        {(
          [
            ["all", "All", list.length],
            ["pending", "Pending", list.length - done],
            ["done", "Done", done],
          ] as Array<[View, string, number]>
        ).map(([id, label, n]) => (
          <button key={id} type="button" aria-pressed={view === id} className={view === id ? "vtab vtab--on" : "vtab"} onClick={() => setView(id)}>
            {label} <span className="vtab__n">{n}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 && <p className="dsim__empty">Nothing here.</p>}
      <ul className="tasks">
        {shown.map((t) => {
          const idx = list.findIndex((x) => x.id === t.id);
          if (editing === t.id && draft) {
            return (
              <li key={t.id} className="task task--edit">
                <form
                  className="dcard__edit"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!draft.name.trim()) return;
                    update(
                      list.map((x) => (x.id === t.id ? { ...draft, name: draft.name.trim(), party: draft.party.trim(), notes: draft.notes.trim() } : x)),
                      `Checklist task edited: ${draft.name.trim()}`,
                    );
                    setEditing(null);
                  }}
                >
                  <label>
                    Task
                    <input value={draft.name} maxLength={120} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                  </label>
                  <label>
                    Description
                    <textarea rows={2} maxLength={400} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
                  </label>
                  <label>
                    Priority
                    <select value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: e.target.value as Importance })}>
                      {LEVELS.map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Responsible (only if agreed)
                    <input value={draft.party} maxLength={60} onChange={(e) => setDraft({ ...draft, party: e.target.value })} placeholder="Leave empty if not agreed" />
                  </label>
                  <label>
                    Notes
                    <textarea rows={2} maxLength={400} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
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
              </li>
            );
          }
          return (
            <li key={t.id} className={t.done ? "task task--done" : "task"}>
              <button
                type="button"
                className="task__box"
                aria-pressed={t.done}
                aria-label={t.done ? `Reopen: ${t.name}` : `Mark complete: ${t.name}`}
                onClick={() => update(list.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)), `Checklist task ${t.done ? "reopened" : "completed"}: ${t.name}`)}
              >
                {t.done ? "✓" : ""}
              </button>
              <div className="task__main">
                <p className="task__name">{t.name}</p>
                {t.description && <p className="task__desc">{t.description}</p>}
                <p className="task__meta">
                  <span className={`imp imp--${t.priority.toLowerCase()}`}>{t.priority}</span>
                  {t.relatedId && <span>{reqId(t.relatedId)}</span>}
                  {t.party && <span>Responsible: {t.party}</span>}
                  {t.notes && <span>Note: {t.notes}</span>}
                </p>
              </div>
              <div className="task__tools">
                <button type="button" className="iconbtn" aria-label={`Move up: ${t.name}`} disabled={idx === 0} onClick={() => move(t.id, -1)}>
                  ↑
                </button>
                <button type="button" className="iconbtn" aria-label={`Move down: ${t.name}`} disabled={idx === list.length - 1} onClick={() => move(t.id, 1)}>
                  ↓
                </button>
                <button
                  type="button"
                  className="linkbtn"
                  onClick={() => {
                    setEditing(t.id);
                    setDraft(t);
                  }}
                >
                  Edit
                </button>
                {confirmDelete === t.id ? (
                  <span className="confirm-inline">
                    Delete?
                    <button
                      type="button"
                      className="linkbtn linkbtn--bad"
                      onClick={() => {
                        update(list.filter((x) => x.id !== t.id), `Checklist task deleted: ${t.name}`);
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
                  <button type="button" className="linkbtn linkbtn--bad" onClick={() => setConfirmDelete(t.id)}>
                    Delete
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {note && (
        <p className="crow__note" role="status">
          {note}
        </p>
      )}

      <div className="dcard__btns">
        <button
          type="button"
          className="btn btn--small btn--ghost"
          onClick={() => {
            const t: Task = {
              id: `tc-${Date.now().toString(36)}`,
              name: "New task",
              description: "",
              relatedId: null,
              priority: "Medium",
              done: false,
              party: "",
              notes: "",
              custom: true,
            };
            update([...list, t], "Checklist task added");
            setView("all");
            setEditing(t.id);
            setDraft(t);
          }}
        >
          + Add task
        </button>
        <button type="button" className="btn btn--small btn--ghost" onClick={refresh}>
          Update from brief
        </button>
        <button
          type="button"
          className="btn btn--small btn--ink"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(asText());
            } catch {
              /* clipboard blocked */
            }
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "Copied" : "Copy checklist"}
        </button>
        <button type="button" className="btn btn--small btn--ghost" onClick={() => download(`${fileSafe(projectName)}-checklist.csv`, tasksCsv(list), "text/csv")}>
          Export CSV
        </button>
      </div>
    </section>
  );
}
