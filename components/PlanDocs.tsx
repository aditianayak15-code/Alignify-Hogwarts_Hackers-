"use client";

import { useState } from "react";
import MembraneUpload from "@/components/MembraneUpload";
import { useProject } from "@/components/ProjectProvider";
import { DOC_ACCEPT, DocReadError, MAX_DOCS, MAX_DOC_CHARS, readDocFile } from "@/lib/docs";

function kb(bytes: number) {
  return bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** The developer's own documents and instructions for this build: uploaded files or typed notes. */
export default function PlanDocs() {
  const { planDocs: docs, addPlanDoc: onAdd, removePlanDoc: onRemove } = useProject();
  const [writing, setWriting] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const full = docs.length >= MAX_DOCS;

  async function readFile(file: File) {
    if (docs.length >= MAX_DOCS) return { ok: false, message: `You can add up to ${MAX_DOCS} documents. Remove one first.` };
    try {
      const { text, truncated } = await readDocFile(file);
      const doc = onAdd({ kind: "file", name: file.name, size: file.size, text, truncated });
      setOpen(doc.id);
      return { ok: true, message: `Added ${file.name}` };
    } catch (e) {
      return { ok: false, message: e instanceof DocReadError ? e.message : `${file.name} could not be read.` };
    }
  }

  function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (body.trim().length < 3) {
      setErr("Write the instruction first.");
      return;
    }
    const doc = onAdd({
      kind: "note",
      name: title.trim() || body.trim().split("\n")[0].slice(0, 60),
      size: 0,
      text: body.trim().slice(0, MAX_DOC_CHARS),
      truncated: body.trim().length > MAX_DOC_CHARS,
    });
    setOpen(doc.id);
    setTitle("");
    setBody("");
    setErr("");
    setWriting(false);
  }

  return (
    <div className="plan-card pdocs" id="documents">
      <div className="side__head">
        <h3>Documents and instructions</h3>
        <span className="side__tag">{docs.length ? `${docs.length} added` : "your own notes"}</span>
      </div>
      <p className="pdocs__intro">
        Add a spec, a style guide or your own build instructions. They stay with this plan and go into the plan download. They are
        your material: nothing in them counts as agreed with the client.
      </p>
      <div className="pdocs__add">
        <MembraneUpload
          accept={DOC_ACCEPT}
          disabled={full}
          hint={full ? `Up to ${MAX_DOCS} documents. Remove one to add another.` : "Drop a file here or choose one · .txt, .md, .csv or .docx · up to 2 MB"}
          onFile={readFile}
        />
        <button type="button" className="btn btn--small btn--ghost pdocs__write" onClick={() => setWriting((w) => !w)} aria-expanded={writing} disabled={full}>
          {writing ? "Cancel" : "Write an instruction instead"}
        </button>
      </div>
      {writing && (
        <form className="pdocs__form" onSubmit={addNote}>
          <label>
            <span>Title (optional)</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Hosting and handover" maxLength={80} />
          </label>
          <label>
            <span>Instruction</span>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} placeholder="e.g. Use the client's existing domain. Hand over all logins on the last day." />
          </label>
          {err && <p className="cq__err">{err}</p>}
          <div>
            <button type="submit" className="btn btn--small btn--ink">
              Add instruction
            </button>
          </div>
        </form>
      )}
      {docs.length > 0 && (
        <ul className="pdocs__list">
          {docs.map((d) => (
            <li key={d.id} className="pdocs__item">
              <div className="pdocs__row">
                <span className={d.kind === "file" ? "pdocs__kind" : "pdocs__kind pdocs__kind--note"}>{d.kind === "file" ? "File" : "Note"}</span>
                <button type="button" className="pdocs__name" onClick={() => setOpen(open === d.id ? null : d.id)} aria-expanded={open === d.id}>
                  {d.name}
                </button>
                <span className="pdocs__meta">
                  {d.kind === "file" ? `${kb(d.size)} · ` : ""}
                  {d.text.length.toLocaleString("en-IN")} characters{d.truncated ? " (shortened)" : ""}
                </span>
                <button type="button" className="linkbtn linkbtn--bad" onClick={() => onRemove(d.id)} aria-label={`Remove ${d.name}`}>
                  Remove
                </button>
              </div>
              {open === d.id && <pre className="pdocs__text">{d.text}</pre>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
