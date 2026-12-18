"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import AuthForm from "@/components/AuthForm";
import { useAuth } from "@/components/AuthProvider";
import { useCloudSync } from "@/components/CloudSync";
import { useProject } from "@/components/ProjectProvider";
import {
  deleteProject as deleteCloudProject,
  listProjects,
  loadProject,
  myMemberships,
  saveProject,
  sharedFor,
  type CloudProjectMeta,
} from "@/lib/cloud/api";
import { projectNameFrom } from "@/lib/brief";

function when(iso: string) {
  try {
    return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}

function AccountInner() {
  const auth = useAuth();
  const cloud = useCloudSync();
  const project = useProject();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [items, setItems] = useState<CloudProjectMeta[] | null>(null);
  const [joined, setJoined] = useState<Array<{ project_id: string; title: string; developer_name: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!auth.user) return;
    const [mine, member] = await Promise.all([listProjects(), myMemberships(auth.user.id)]);
    if (!mine.ok) setError(mine.error);
    else setItems(mine.value);
    if (member.ok) {
      const ids = member.value.map((m) => m.project_id);
      const s = await sharedFor(ids);
      setJoined(
        ids.map((id) => {
          const row = s.ok ? s.value.find((r) => r.project_id === id) : undefined;
          return { project_id: id, title: row?.title || "Project", developer_name: row?.developer_name || "" };
        }),
      );
    }
  }, [auth.user]);

  useEffect(() => {
    void refresh();
  }, [refresh, cloud.savedAt]);

  /* Came here to sign in from somewhere else: go back once signed in. */
  useEffect(() => {
    if (auth.user && next && next.startsWith("/")) router.replace(next);
  }, [auth.user, next, router]);

  const local = project.hydrated ? project.localRecords() : [];
  const cloudIds = new Set((items ?? []).map((i) => i.id));
  /* Only once the account list has loaded, or every local project would look "not uploaded" for a moment. */
  const notUploaded = items === null ? [] : local.filter((r) => !cloudIds.has(r.id) && (r.message.trim() || r.data));

  async function moveAll() {
    setError(null);
    let ok = 0;
    const failed: string[] = [];
    for (const [n, rec] of notUploaded.entries()) {
      setMoving(`Uploading ${n + 1} of ${notUploaded.length}…`);
      const title = rec.data ? projectNameFrom(rec.data.message) : projectNameFrom(rec.message);
      const res = await saveProject(rec, title);
      if (res.ok) ok += 1;
      else failed.push(`${title}: ${res.error}`);
    }
    setMoving(null);
    if (failed.length) setError(`${ok} moved. Not moved: ${failed.join("; ")}`);
    await refresh();
  }

  async function open(id: string) {
    setOpening(id);
    setError(null);
    const res = await loadProject(id);
    setOpening(null);
    if (!res.ok) return setError(res.error);
    project.openRecord({ ...res.value.data, id });
    router.push("/workspace");
  }

  async function remove(id: string, title: string) {
    if (!window.confirm(`Delete "${title}" from your account? The copy on this device stays.`)) return;
    const res = await deleteCloudProject(id);
    if (!res.ok) setError(res.error);
    await refresh();
  }

  if (!auth.ready) return <p className="projects__empty">Checking your sign-in…</p>;

  return (
    <main className="page account">
      <div className="page-head">
        <div>
          <p className="eyebrow eyebrow--small">Account and cloud</p>
          <h1 className="section-title">{auth.user ? "Your projects, on every device." : "Sign in to keep projects in the cloud."}</h1>
          <p className="page-head__sub">
            {auth.user
              ? "While you're signed in, the project you have open is saved to your account automatically. Invite a client into a shared project room from Ask the client."
              : "With an account, your projects are saved online, open on any device, and you can invite a client into a shared project room. Without one, Alignify still works and saves in this browser."}
          </p>
        </div>
      </div>

      {!auth.user ? (
        <section className="account__card account__card--auth">
          <AuthForm next={next ?? "/account"} />
        </section>
      ) : (
        <>
          <section className="account__card account__me">
            <div>
              <p className="account__label">Signed in as</p>
              <p className="account__name">
                {auth.displayName} <span>{auth.user.email}</span>
              </p>
            </div>
            <div className="account__status">
              <span className={`cloudchip cloudchip--${cloud.state}`}>
                <span className="cloudchip__dot" aria-hidden="true" />
                {cloud.state === "saved" && cloud.savedAt
                  ? `Open project saved ${when(cloud.savedAt)}`
                  : cloud.state === "saving"
                    ? "Saving…"
                    : cloud.state === "error"
                      ? "Not saved"
                      : "Ready"}
              </span>
              <button type="button" className="btn btn--small btn--ghost" onClick={() => void auth.signOut()}>
                Sign out
              </button>
            </div>
            {cloud.state === "error" && cloud.error && (
              <p className="authform__error" role="alert">
                {cloud.error}
              </p>
            )}
          </section>

          {notUploaded.length > 0 && (
            <section className="account__card account__move">
              <div>
                <h2 className="ask__h2">
                  {notUploaded.length} project{notUploaded.length === 1 ? "" : "s"} only on this device
                </h2>
                <p className="ask__sub">Move them into your account so they are safe and open on your other devices. The copies here stay.</p>
              </div>
              <button type="button" className="btn btn--primary" onClick={moveAll} disabled={Boolean(moving)}>
                {moving ?? `Move ${notUploaded.length} to my account`}
              </button>
            </section>
          )}

          {error && (
            <p className="authform__error" role="alert">
              {error}
            </p>
          )}

          <section className="account__card">
            <h2 className="ask__h2">Projects in your account</h2>
            {items === null ? (
              <p className="ask__sub">Loading…</p>
            ) : items.length === 0 ? (
              <p className="ask__sub">
                None yet. <Link href="/capture">Start a project</Link> and it is saved here as soon as you review a message.
              </p>
            ) : (
              <ul className="account__list">
                {items.map((it) => {
                  const here = local.some((r) => r.id === it.id);
                  const current = project.projectId === it.id;
                  return (
                    <li key={it.id} className="account__row">
                      <div>
                        <b>{it.title}</b>
                        <small>
                          Updated {when(it.updated_at)}
                          {current ? " · open now" : here ? " · also on this device" : ""}
                        </small>
                      </div>
                      <div className="account__acts">
                        <button type="button" className="btn btn--small btn--ink" onClick={() => void open(it.id)} disabled={opening === it.id}>
                          {opening === it.id ? "Opening…" : current ? "Continue" : "Open"}
                        </button>
                        <button type="button" className="linkbtn linkbtn--bad" onClick={() => void remove(it.id, it.title)}>
                          Delete from account
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {joined.length > 0 && (
            <section className="account__card">
              <h2 className="ask__h2">Project rooms you joined as a client</h2>
              <ul className="account__list">
                {joined.map((j) => (
                  <li key={j.project_id} className="account__row">
                    <div>
                      <b>{j.title}</b>
                      <small>{j.developer_name ? `With ${j.developer_name}` : "Shared project"}</small>
                    </div>
                    <Link className="btn btn--small btn--ink" href={`/room?p=${encodeURIComponent(j.project_id)}`}>
                      Open room
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={<p className="projects__empty">Loading…</p>}>
      <AccountInner />
    </Suspense>
  );
}
