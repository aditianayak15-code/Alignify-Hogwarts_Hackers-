"use client";

import { useMemo, useRef, useState } from "react";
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
function highlightTbc(text: string) {
  if (!text.includes(TBC)) return text;
  return text.split(TBC).map((part, i, arr) => (
    <span key={i}>
      {part}
      {i < arr.length - 1 && <mark className="tbc">{TBC}</mark>}
    </span>
  ));
}

/** Light inline formatting: **bold**, *italic*, and line bullets. Plain text is kept. */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}>{highlightTbc(part.slice(2, -2))}</strong>;
        if (/^\*[^*]+\*$/.test(part)) return <em key={i}>{highlightTbc(part.slice(1, -1))}</em>;
        return <span key={i}>{highlightTbc(part)}</span>;
      })}
    </>
  );
}

function RichBody({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => {
        const bullet = line.startsWith("• ");
        return (
          <span className="bsec__line" key={i}>
            {bullet && <span className="bsec__bullet">•</span>}
            <Inline text={bullet ? line.slice(2) : line} />
          </span>
        );
      })}
    </>
  );
}

export default function BriefEditor() {
  const { data, projectName, agreedPoints, accepted, depStatus, briefDoc, setBriefDoc, customReqs } = useProject();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<BriefSection>({ id: "", title: "", body: "" });
  const area = useRef<HTMLTextAreaElement | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [copied, setCopied] = useState(false);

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

  function format(kind: "bold" | "italic" | "bullet") {
    const el = area.current;
    const start = el?.selectionStart ?? draft.body.length;
    const end = el?.selectionEnd ?? start;
    const picked = draft.body.slice(start, end) || "text";
    const insert =
      kind === "bold"
        ? `**${picked}**`
        : kind === "italic"
          ? `*${picked}*`
          : `\n• ${picked.replace(/\n/g, "\n• ")}`;
    const next = draft.body.slice(0, start) + insert + draft.body.slice(end);
    setDraft({ ...draft, body: next });
    requestAnimationFrame(() => {
      el?.focus();
      const pos = start + insert.length;
      el?.setSelectionRange(pos, pos);
    });
  }

  return (
    <section className="side__card bedit" aria-labelledby="bedit-title">
      <div className="side__head">
        <h3 id="bedit-title">Project brief</h3>
        <span className="side__tag">{edited ? "edited by you" : "follows the project live"}</span>
      </div>
      <p className="bedit__note">
        Built only from the client&apos;s words and agreed answers. {tbc > 0 ? `${tbc} section${tbc === 1 ? " has" : "s have"} points marked "${TBC}". ` : ""}
        Editing the text does not change what is agreed: readiness comes from the agreed decisions.
      </p>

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
                  <div className="bedit__format" role="toolbar" aria-label="Text formatting">
                    <button type="button" onClick={() => format("bold")} aria-label="Bold" title="Bold">
                      B
                    </button>
                    <button type="button" onClick={() => format("italic")} aria-label="Italic" title="Italic">
                      <em>I</em>
                    </button>
                    <button type="button" onClick={() => format("bullet")} aria-label="Add a bullet" title="Bullet list">
                      • List
                    </button>
                    <span>Select text, then choose a style</span>
                  </div>
                  <textarea
                    ref={area}
                    rows={6}
                    maxLength={3000}
                    value={draft.body}
                    onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                  />
                </label>
                <div className="dcard__btns">
                  <button type="submit" className="btn btn--small btn--primary">
                    Save changes
                  </button>
                  <button type="button" className="btn btn--small btn--ghost" onClick={() => setEditing(null)}>
                    Cancel editing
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
                  <RichBody text={s.body} />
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
    </section>
  );
}

function escapeHtml(v: string) {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
