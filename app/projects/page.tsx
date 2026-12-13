"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { useProject } from "@/components/ProjectProvider";
import { LIFECYCLE, statusOf, type ProjectStatus } from "@/lib/records";

type Filter = "Open" | "Closed" | "Archived" | "All";
type Sort = "updated" | "newest" | "oldest" | "name";

function when(iso?: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function download(name: string, text: string) {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ProjectsPage() {
  const router = useRouter();
  const {
    hydrated,
    projects,
    projectId,
    openProject,
    newProject,
    deleteProject,
    setProjectClosed,
    setProjectArchived,
    exportBackup,
    importBackup,
    storageError,
  } = useProject();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("Open");
  const [sort, setSort] = useState<Sort>("updated");
  const [query, setQuery] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const countBy = useMemo(() => {
    const c: Record<ProjectStatus, number> = { Open: 0, Closed: 0, Archived: 0 };
    for (const p of projects) c[statusOf(p)] += 1;
    return c;
  }, [projects]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = projects.filter((p) => (filter === "All" || statusOf(p) === filter) && (!q || p.name.toLowerCase().includes(q)));
    const time = (iso?: string) => (iso ? Date.parse(iso) || 0 : 0);
    return [...list].sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "newest") return time(b.createdAt ?? b.updatedAt) - time(a.createdAt ?? a.updatedAt);
      if (sort === "oldest") return time(a.createdAt ?? a.updatedAt) - time(b.createdAt ?? b.updatedAt);
      return time(b.updatedAt) - time(a.updatedAt);
    });
  }, [projects, filter, sort, query]);

  function exportAll() {
    const backup = exportBackup();
    download(`alignify-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(backup, null, 2));
    setNote({ ok: true, text: `Backup downloaded with ${backup.projects.length} project(s). Keep it somewhere safe.` });
  }

  function exportOne(id: string, name: string) {
    const backup = exportBackup([id]);
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "project";
    download(`alignify-${slug}.json`, JSON.stringify(backup, null, 2));
  }

  async function onImport(file: File | undefined) {
    if (!file) return;
    if (file.size > 5_000_000) {
      setNote({ ok: false, text: "That file is too large to be an Alignify backup." });
      return;
    }
    const result = importBackup(await file.text());
    if (fileRef.current) fileRef.current.value = "";
    if (!result.ok) {
      setNote({ ok: false, text: result.error ?? "The backup could not be read." });
      return;
    }
    const parts = [`Imported ${result.imported} project(s).`];
    if (result.skipped) parts.push(`${result.skipped} already here, kept as they were.`);
    if (result.rejected) parts.push(`${result.rejected} damaged, left out.`);
    setNote({ ok: true, text: parts.join(" ") });
    setFilter("All");
  }

  return (
    <main className="projects">
      <div className="page-head">
        <div>
          <p className="eyebrow eyebrow--small">Your work</p>
          <h1 className="section-title">My projects</h1>
          <p className="page-head__sub">
            Every client project is saved in this browser. Close a project when the work is done, archive it to put it away,
            and download a backup so nothing is lost.
          </p>
        </div>
        <div className="page-head__actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              newProject();
              router.push("/workspace");
            }}
          >
            + New project
          </button>
        </div>
      </div>

      {storageError && (
        <p className="alert" role="alert">
          Your browser&apos;s storage is full, so the latest change may not be saved. Download a backup, then delete or archive
          old projects you no longer need.
        </p>
      )}

      <div className="ptools">
        <input
          className="ptools__search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search projects"
          aria-label="Search projects"
        />
        <div className="ptabs" role="tablist" aria-label="Project status">
          {(["Open", "Closed", "Archived", "All"] as Filter[]).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={filter === name}
              className={filter === name ? "ptab ptab--on" : "ptab"}
              onClick={() => setFilter(name)}
            >
              {name} <span>{name === "All" ? projects.length : countBy[name]}</span>
            </button>
          ))}
        </div>
        <label className="ptools__sort">
          <span>Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="updated">Last updated</option>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name</option>
          </select>
        </label>
        <div className="ptools__backup">
          <button type="button" className="btn btn--small btn--ghost" onClick={exportAll} disabled={projects.length === 0}>
            Download backup
          </button>
          <button type="button" className="btn btn--small btn--ghost" onClick={() => fileRef.current?.click()}>
            Import backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => void onImport(e.target.files?.[0])}
            aria-label="Choose a backup file"
          />
        </div>
      </div>

      {note && (
        <p className={note.ok ? "notice notice--ok" : "alert"} role="status">
          {note.text}
        </p>
      )}

      {!hydrated ? (
        <p className="projects__empty">Loading your projects…</p>
      ) : projects.length === 0 ? (
        <div className="projects__empty">
          <p className="projects__empty-title">No projects yet.</p>
          <p>Paste or record a client&apos;s message and review it. It will appear here. Or import a backup file.</p>
          <Link className="btn btn--primary" href="/workspace">
            Review a client message
          </Link>
        </div>
      ) : (
        <div className="projects__list">
          {shown.length === 0 && (
            <p className="projects__none">
              {query ? `No ${filter === "All" ? "" : filter.toLowerCase() + " "}projects match “${query}”.` : `No ${filter.toLowerCase()} projects.`}
            </p>
          )}
          {shown.map((project) => {
            const status = statusOf(project);
            const isCurrent = project.id === projectId;
            const percent = project.total ? Math.round((project.confirmed / project.total) * 100) : 0;
            const step = Math.max(0, LIFECYCLE.indexOf(project.stage as (typeof LIFECYCLE)[number]));
            return (
              <article key={project.id} className={`pcard pcard--${status.toLowerCase()}${isCurrent ? " pcard--current" : ""}`}>
                <div className="pcard__thumb" aria-hidden="true">
                  <span className="pcard__thumb-grid" />
                  <span className="pcard__thumb-letter">{project.name.trim().charAt(0).toUpperCase() || "A"}</span>
                  <span className="pcard__thumb-pct">{percent}% agreed</span>
                </div>
                <div className="pcard__top">
                  <span className={`pcard__badge pcard__badge--${status.toLowerCase()}`}>{status}</span>
                  {isCurrent && <span className="pcard__open">Viewing now</span>}
                </div>
                <h2 className="pcard__name">{project.name}</h2>
                <div className="pcard__life" aria-label={`Stage: ${project.stage}`}>
                  {LIFECYCLE.map((s, i) => (
                    <i key={s} className={i <= step ? "is-on" : ""} title={s} />
                  ))}
                </div>
                <p className="pcard__stage-name">{project.stage}</p>
                <p className="pcard__meta">
                  {project.confirmed} of {project.total} decisions agreed · updated {when(project.updatedAt)}
                </p>
                {project.createdAt && <p className="pcard__meta">Created {when(project.createdAt)}</p>}
                <div className="pcard__bar" aria-hidden="true">
                  <i style={{ width: `${percent}%` }} />
                </div>
                <div className="pcard__actions">
                  <button
                    type="button"
                    className="btn btn--small btn--primary"
                    onClick={() => {
                      openProject(project.id);
                      router.push(status === "Open" ? "/workspace" : "/brief");
                    }}
                  >
                    Open
                  </button>
                  {status !== "Archived" && (
                    <button type="button" className="btn btn--small btn--ghost" onClick={() => setProjectClosed(project.id, status === "Open")}>
                      {status === "Open" ? "Mark as closed" : "Reopen"}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn--small btn--ghost"
                    onClick={() => setProjectArchived(project.id, status !== "Archived")}
                  >
                    {status === "Archived" ? "Restore" : "Archive"}
                  </button>
                </div>
                <div className="pcard__more">
                  <button type="button" className="link-btn" onClick={() => exportOne(project.id, project.name)}>
                    Download
                  </button>
                  {confirming === project.id ? (
                    <span className="pcard__confirm">
                      Delete this project and its whole history?
                      <button
                        type="button"
                        className="link-btn link-btn--bad"
                        onClick={() => {
                          deleteProject(project.id);
                          setConfirming(null);
                        }}
                      >
                        Yes, delete
                      </button>
                      <button type="button" className="link-btn" onClick={() => setConfirming(null)}>
                        Keep
                      </button>
                    </span>
                  ) : (
                    <button type="button" className="link-btn" onClick={() => setConfirming(project.id)}>
                      Delete
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="projects__note">
        Projects are stored in this browser only, not on a server. Download a backup now and then; you can import it on any
        computer.
      </p>
    </main>
  );
}
