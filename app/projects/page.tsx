"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useProject } from "@/components/ProjectProvider";

function when(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function ProjectsPage() {
  const router = useRouter();
  const { hydrated, projects, projectId, openProject, newProject, deleteProject, data, message } = useProject();
  const [confirming, setConfirming] = useState<string | null>(null);

  const currentIsBlank = !data && !message.trim();

  return (
    <main className="projects">
      <div className="page-head">
        <div>
          <p className="eyebrow eyebrow--small">Your work</p>
          <h1 className="section-title">My projects</h1>
          <p className="page-head__sub">
            Every client message you review is saved here, in this browser. Open one to carry on, or start a new
            one for the next client.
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

      {!hydrated ? (
        <p className="projects__empty">Loading your projects…</p>
      ) : projects.length === 0 ? (
        <div className="projects__empty">
          <p className="projects__empty-title">No projects yet.</p>
          <p>Paste or record a client&apos;s message and review it. It will appear here.</p>
          <Link className="btn btn--primary" href="/workspace">
            Review a client message
          </Link>
        </div>
      ) : (
        <div className="projects__list">
          {currentIsBlank && (
            <div className="pcard pcard--new">
              <p className="pcard__name">New project (open now)</p>
              <p className="pcard__meta">Nothing added yet.</p>
              <Link className="btn btn--small btn--ghost" href="/workspace">
                Add the client&apos;s message
              </Link>
            </div>
          )}
          {projects.map((project) => {
            const isCurrent = project.id === projectId;
            const percent = project.total ? Math.round((project.confirmed / project.total) * 100) : 0;
            return (
              <article key={project.id} className={isCurrent ? "pcard pcard--current" : "pcard"}>
                <div className="pcard__top">
                  <span className="pcard__stage">{project.stage}</span>
                  {isCurrent && <span className="pcard__open">Open now</span>}
                </div>
                <h2 className="pcard__name">{project.name}</h2>
                <p className="pcard__meta">Last changed {when(project.updatedAt)}</p>
                <div className="pcard__bar" aria-label={`${project.confirmed} of ${project.total} decisions settled`}>
                  <i style={{ width: `${percent}%` }} />
                </div>
                <p className="pcard__meta">
                  {project.confirmed} of {project.total} decisions settled
                </p>
                <div className="pcard__actions">
                  <button
                    type="button"
                    className="btn btn--small btn--primary"
                    onClick={() => {
                      openProject(project.id);
                      router.push("/workspace");
                    }}
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    className="btn btn--small btn--ghost"
                    onClick={() => {
                      openProject(project.id);
                      router.push("/brief");
                    }}
                  >
                    Brief
                  </button>
                  {confirming === project.id ? (
                    <span className="pcard__confirm">
                      Delete for good?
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
        Projects are stored in this browser only. Clearing your browser data removes them. Nothing is kept on our
        server.
      </p>
    </main>
  );
}
