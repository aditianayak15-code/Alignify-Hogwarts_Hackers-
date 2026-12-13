"use client";

import { useMemo, useState } from "react";
import { useProject } from "@/components/ProjectProvider";
import { briefMarkdown, generateBriefSections, TBC, type BriefSection } from "@/lib/deliverables";

function download(name: string, text: string, type: string) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function fileSafe(name: string) {
  return name.replace(/[^\p{L}\p{N} _.-]/gu, "").trim().replace(/\s+/g, "-").slice(0, 60) || "project";
}

/** Editable project brief: follows the project live until you edit it; restore brings the generated version back. */
export default function BriefEditor() {
  const { data, projectName, agreedPoints, accepted, depStatus, briefDoc, setBriefDoc, customReqs } = useProject();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<BriefSection>({ id: "", title: "", body: "" });
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [copied, setCopied] = useState(false);
  /* "Edit brief": every section editable at once; null when not editing the whole brief. */
  const [all, setAll] = useState<BriefSection[] | null>(null);

  const generated = useMemo(
    () =>
      data
        ? generateBriefSections({ projectName, message: data.message, points: agreedPoints, accepted, depStatus, customReqs })
        : [],
    [data, projectName, agreedPoints, accepted, depStatus, customReqs],
  );
  if (!data) return null;
  const sections = briefDoc?.sections ?? generated;
  const edited = Boolean(briefDoc);
  const markdown = briefMarkdown(projectName, sections);
  const tbc = sections.filter((s) => s.body.includes(TBC)).length;

  function save(next: BriefSection[], what: string) {
    setBriefDoc(next, what);
  }

  return (
    <section className="side__card bedit" aria-labelledby="bedit-title">
      <div className="side__head bedit__head">
        <h3 id="bedit-title">Project brief</h3>
        <span className="side__tag">{edited ? "edited by you" : "follows the project live"}</span>
        {all === null && (
          <button
            type="button"
            className="btn btn--small btn--ink bedit__editall"
            onClick={() => {
              setEditing(null);
              setAll(sections.map((x) => ({ ...x })));
            }}
          >
            Edit brief
          </button>
        )}
      </div>
      <p className="bedit__note">
        Built only from the client&apos;s words and agreed answers. {tbc > 0 ? `${tbc} section${tbc === 1 ? " has" : "s have"} points marked "${TBC}". ` : ""}
        Editing the text does not change what is agreed: readiness comes from the agreed decisions.
      </p>

      {all !== null ? (
        <form
          className="bedit__all"
          aria-label="Edit the whole brief"
          onSubmit={(e) => {
            e.preventDefault();
            const next = all.filter((x) => x.title.trim() || x.body.trim()).map((x) => ({ ...x, title: x.title.trim() || "Untitled section" }));
            save(next, "Brief edited by the developer");
            setAll(null);
          }}
        >
          {all.map((x, i) => (
            <fieldset className="bedit__field" key={x.id}>
              <legend className="visually-hidden">Section {i + 1}</legend>
              <div className="bedit__fieldhead">
                <span>{i + 1}.</span>
                <input
                  value={x.title}
                  maxLength={80}
                  aria-label={`Heading of section ${i + 1}`}
                  onChange={(e) => setAll(all.map((y) => (y.id === x.id ? { ...y, title: e.target.value } : y)))}
                />
                <button type="button" className="linkbtn linkbtn--bad" onClick={() => setAll(all.filter((y) => y.id !== x.id))}>
                  Remove
                </button>
              </div>
              <textarea
                rows={Math.min(10, Math.max(3, x.body.split("\n").length + 1))}
                maxLength={3000}
                value={x.body}
                aria-label={`Text of section ${i + 1}`}
                onChange={(e) => setAll(all.map((y) => (y.id === x.id ? { ...y, body: e.target.value } : y)))}
              />
            </fieldset>
          ))}
          <div className="dcard__btns">
            <button type="button" className="btn btn--small btn--ghost" onClick={() => setAll([...all, { id: `s-${Date.now().toString(36)}`, title: "", body: "" }])}>
              + Add section
            </button>
            <span className="bedit__spacer" />
            <button type="button" className="btn btn--small btn--ghost" onClick={() => setAll(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn--small btn--ink">
              Save brief
            </button>
          </div>
        </form>
      ) : (
      <>
      <div className="bedit__sections">
        {sections.map((s, i) => (
          <div className="bsec" key={s.id}>
            {editing === s.id ? (
              <form
                className="dcard__edit"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!draft.title.trim()) return;
                  save(
                    sections.map((x) => (x.id === s.id ? { ...x, title: draft.title.trim(), body: draft.body } : x)),
                    `Brief section edited: ${draft.title.trim()}`,
                  );
                  setEditing(null);
                }}
              >
                <label>
                  Heading
                  <input value={draft.title} maxLength={80} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                </label>
                <label>
                  Text
                  <textarea rows={5} maxLength={3000} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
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
                <div className="bsec__head">
                  <h4>
                    {i + 1}. {s.title}
                  </h4>
                  <span className="bsec__actions">
                    <button
                      type="button"
                      className="linkbtn"
                      onClick={() => {
                        setEditing(s.id);
                        setDraft(s);
                      }}
                    >
                      Edit
                    </button>
                    {confirmDelete === s.id ? (
                      <span className="confirm-inline">
                        Remove?
                        <button
                          type="button"
                          className="linkbtn linkbtn--bad"
                          onClick={() => {
                            save(sections.filter((x) => x.id !== s.id), `Brief section removed: ${s.title}`);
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
                      <button type="button" className="linkbtn linkbtn--bad" onClick={() => setConfirmDelete(s.id)}>
                        Remove
                      </button>
                    )}
                  </span>
                </div>
                <p className="bsec__body">
                  {s.body.split(TBC).map((part, j, arr) => (
                    <span key={j}>
                      {part}
                      {j < arr.length - 1 && <mark className="tbc">{TBC}</mark>}
                    </span>
                  ))}
                </p>
              </>
            )}
          </div>
        ))}
      </div>

      <div className="dcard__btns">
        <button
          type="button"
          className="btn btn--small btn--ghost"
          onClick={() => {
            const id = `s-${Date.now().toString(36)}`;
            const next = [...sections, { id, title: "New section", body: "" }];
            save(next, "Brief section added");
            setEditing(id);
            setDraft({ id, title: "New section", body: "" });
          }}
        >
          + Add section
        </button>
        <button
          type="button"
          className="btn btn--small btn--ink"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(markdown);
            } catch {
              /* clipboard blocked: nothing else to do */
            }
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "Copied" : "Copy brief"}
        </button>
        <button type="button" className="btn btn--small btn--ghost" onClick={() => download(`${fileSafe(projectName)}-brief.md`, markdown, "text/markdown")}>
          Export .md
        </button>
        <button
          type="button"
          className="btn btn--small btn--ghost"
          onClick={() =>
            download(
              `${fileSafe(projectName)}-brief.doc`,
              `<html><head><meta charset="utf-8"><title>${projectName}</title></head><body style="font-family:Calibri,Arial,sans-serif">${sections
                .map((s) => `<h2>${escapeHtml(s.title)}</h2><p>${escapeHtml(s.body).replace(/\n/g, "<br>")}</p>`)
                .join("")}</body></html>`,
              "application/msword",
            )
          }
        >
          Export Word
        </button>
        {edited &&
          (confirmRestore ? (
            <span className="confirm-inline">
              Replace your edits with the generated brief?
              <button
                type="button"
                className="linkbtn linkbtn--bad"
                onClick={() => {
                  setBriefDoc(null, "Brief restored to the generated version");
                  setConfirmRestore(false);
                }}
              >
                Yes, restore
              </button>
              <button type="button" className="linkbtn" onClick={() => setConfirmRestore(false)}>
                No
              </button>
            </span>
          ) : (
            <button type="button" className="btn btn--small btn--ghost" onClick={() => setConfirmRestore(true)}>
              Restore generated version
            </button>
          ))}
      </div>
      </>
      )}
    </section>
  );
}

function escapeHtml(v: string) {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
