"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "./AuthProvider";
import { useCloudSync } from "./CloudSync";
import { useProject } from "./ProjectProvider";
import {
  createInvite,
  listEvents,
  listInvites,
  listMembers,
  removeMember,
  revokeInvite,
  watchProject,
  type EventRow,
  type InviteRow,
  type MemberRow,
} from "@/lib/cloud/api";
import type { ClientQuestion } from "@/lib/share";
import { mailLink, whatsappLink } from "@/lib/share";

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** The shared project room, on the freelancer's Ask page. */
export default function RoomPanel({ questions }: { questions: ClientQuestion[] }) {
  const auth = useAuth();
  const cloud = useCloudSync();
  const p = useProject();
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const id = p.projectId;
  const inRoom = Boolean(p.room);
  const sharedIds = p.room?.questionIds ?? [];
  const changed = inRoom && (questions.length !== sharedIds.length || questions.some((q) => !sharedIds.includes(q.i)));

  const refresh = useCallback(async () => {
    /* No inRoom check here: open() calls this right after the room is created, before re-render. */
    if (!auth.user) return;
    const [i, m, e] = await Promise.all([listInvites(id), listMembers(id), listEvents(id, 30)]);
    if (i.ok) setInvites(i.value);
    if (m.ok) setMembers(m.value);
    if (e.ok) setEvents(e.value);
  }, [auth.user, id]);

  useEffect(() => {
    if (!inRoom) return;
    void refresh();
    if (!auth.user || !inRoom) return;
    return watchProject(id, { project_members: () => void refresh(), events: () => void refresh() });
  }, [refresh, auth.user, inRoom, id]);

  const live = invites.find((i) => !i.revoked_at && new Date(i.expires_at).getTime() > Date.now());
  const url = live && typeof window !== "undefined" ? `${window.location.origin}/join?code=${live.code}` : "";

  async function open() {
    if (busy || questions.length === 0) return;
    setBusy(true);
    setError(null);
    p.shareToRoom(questions);
    /* Let the new room state render, then save before the invite points at it. */
    await new Promise((r) => window.setTimeout(r, 60));
    const saved = await cloud.flush();
    if (!saved) {
      setBusy(false);
      setError("Couldn't save the project to your account yet. Check your connection and try again.");
      return;
    }
    if (!live) {
      const res = await createInvite(id);
      if (!res.ok) setError(res.error);
    }
    setBusy(false);
    await refresh();
  }

  async function newInvite() {
    setBusy(true);
    setError(null);
    if (live) await revokeInvite(live.code);
    const res = await createInvite(id);
    if (!res.ok) setError(res.error);
    setBusy(false);
    await refresh();
  }

  async function stopInvite() {
    if (!live || !window.confirm("Turn this invite off? People who already joined stay in the room.")) return;
    const res = await revokeInvite(live.code);
    if (!res.ok) setError(res.error);
    await refresh();
  }

  async function remove(m: MemberRow) {
    if (!window.confirm(`Remove ${m.display_name || "this person"} from the room? Their past answers stay in the record.`)) return;
    const res = await removeMember(id, m.user_id);
    if (!res.ok) setError(res.error);
    await refresh();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      window.prompt("Copy this invite link:", url);
    }
  }

  const shareText = `Hi! I've set up a project room for "${p.projectName}". Please sign in and answer ${questions.length} quick question${
    questions.length === 1 ? "" : "s"
  }. You'll see the agreement and every change there too:\n`;

  if (!auth.cloud) return null;

  return (
    <section className="ask__card room-panel">
      <div className="ask__head">
        <span className="ask__step">B</span>
        <div>
          <h2 className="ask__h2">Invite the client to a shared project room</h2>
          <p className="ask__sub">
            The client signs in once and answers on their phone. Their answers and confirmations appear here live, with their name
            and time. They never see your locked answers until they have answered that question themselves.
          </p>
        </div>
        {inRoom && (
          <span className="room-panel__live" title="Listening for client answers">
            <span aria-hidden="true" /> Live
          </span>
        )}
      </div>

      {!auth.user ? (
        <div className="room-panel__signin">
          <p>Sign in to use the project room. Your project moves into your account; nothing here is lost.</p>
          <Link className="btn btn--primary" href={`/account?next=${encodeURIComponent("/ask")}`}>
            Sign in or create an account
          </Link>
        </div>
      ) : (
        <>
          <div className="ask__send">
            <p className="room-panel__count">
              {questions.length} question{questions.length === 1 ? "" : "s"} selected
              {inRoom && !changed ? " · shared in the room" : ""}
            </p>
            <button type="button" className="btn btn--primary" onClick={open} disabled={busy || questions.length === 0 || (inRoom && !changed && Boolean(live))}>
              {busy ? "Saving…" : !inRoom ? "Open the project room" : changed ? "Update the room's questions" : live ? "Room is open ✓" : "Create an invite"}
            </button>
          </div>
          {!p.developerName.trim() && (
            <p className="ask__sub">Tip: add your name below so the client knows who invited them.</p>
          )}
          {error && (
            <p className="authform__error" role="alert">
              {error}
            </p>
          )}

          {inRoom && live && (
            <div className="linkbox">
              <input className="linkbox__url" value={url} readOnly onFocus={(e) => e.target.select()} aria-label="Room invite link" />
              <div className="linkbox__actions">
                <button type="button" className="btn btn--small btn--ink" onClick={copy}>
                  {copied ? "Copied" : "Copy invite"}
                </button>
                <a className="btn btn--small btn--wa" href={whatsappLink(shareText + url)} target="_blank" rel="noreferrer">
                  Send on WhatsApp
                </a>
                <a className="btn btn--small btn--ghost" href={mailLink(`Project room for ${p.projectName}`, shareText + url)}>
                  Email
                </a>
                <button type="button" className="linkbtn" onClick={newInvite} disabled={busy}>
                  New invite
                </button>
                <button type="button" className="linkbtn linkbtn--bad" onClick={stopInvite}>
                  Turn invite off
                </button>
              </div>
              <p className="linkbox__note">Works for 14 days. Anyone with this link can join as the client, so send it only to them.</p>
            </div>
          )}
          {inRoom && !live && !busy && (
            <p className="ask__sub">
              No invite is active. People already in the room can still answer.{" "}
              <button type="button" className="linkbtn" onClick={newInvite}>
                Create an invite
              </button>
            </p>
          )}

          {inRoom && (
            <div className="room-panel__grid">
              <div>
                <h3 className="room-panel__h3">In the room</h3>
                {members.length === 0 ? (
                  <p className="ask__sub">Nobody has joined yet.</p>
                ) : (
                  <ul className="room-panel__people">
                    {members.map((m) => (
                      <li key={m.user_id}>
                        <b>{m.display_name || "Client"}</b> <small>joined {ago(m.joined_at)}</small>
                        <button type="button" className="linkbtn linkbtn--bad" onClick={() => void remove(m)}>
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h3 className="room-panel__h3">Activity</h3>
                {events.length === 0 ? (
                  <p className="ask__sub">Nothing yet.</p>
                ) : (
                  <ol className="room-panel__feed">
                    {events.slice(0, 8).map((e) => (
                      <li key={e.id} className={e.actor_role === "client" ? "is-client" : ""}>
                        <span>{e.summary}</span>
                        <small>{ago(e.at)}</small>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
