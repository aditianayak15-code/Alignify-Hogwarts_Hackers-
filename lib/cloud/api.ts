"use client";

import type { SavedProject } from "@/lib/projectStore";
import { friendlyError, supabase } from "./supabase";

/* ---------- what the client is allowed to see ---------- */

export interface SharedQuestion {
  /** Decision id. */
  i: string;
  /** Decision name. */
  n: string;
  /** The question. */
  t: string;
  /** Options to tap (never the freelancer's locked answer as a hint). */
  o: string[];
}

export interface SharedVersion {
  n: number;
  at: string;
  items: Array<{ name: string; answer: string }>;
  open: Array<{ name: string; question: string }>;
  /** Payment plan included in this version, if any (milestones). */
  pay?: { total: number; days: number; ms: Array<{ t: string; a: number; d: string | null; k: "advance" | "work" | "change" }> } | null;
}

export interface SharedMilestone {
  id: string;
  title: string;
  description: string;
  amount: number;
  status: string;
  proof: Array<{ link?: string; note: string; at: string }>;
  /** Amount recorded as paid so far (tracking only). */
  paid?: number;
}

export interface SharedRow {
  project_id: string;
  title: string;
  developer_name: string;
  questions: SharedQuestion[];
  agreement: SharedVersion[];
  milestones: SharedMilestone[];
  updated_at: string;
}

export interface ClientAnswerRow {
  project_id: string;
  question_id: string;
  user_id: string;
  option: number;
  text: string;
  undecided: boolean;
  answered_at: string;
}

export interface ConfirmationRow {
  id: string;
  project_id: string;
  kind: "agreement" | "milestone";
  ref: string;
  decision: "yes" | "question" | "approve" | "changes";
  note: string | null;
  user_id: string;
  display_name: string;
  at: string;
}

export interface EventRow {
  id: number;
  project_id: string;
  actor_id: string;
  actor_role: "freelancer" | "client";
  type: string;
  summary: string;
  at: string;
}

export interface MemberRow {
  project_id: string;
  user_id: string;
  display_name: string;
  joined_at: string;
}

export interface InviteRow {
  code: string;
  project_id: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
}

export interface CloudProjectMeta {
  id: string;
  title: string;
  updated_at: string;
  created_at: string;
}

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function need() {
  const sb = supabase();
  if (!sb) throw new Error("Cloud features aren't set up on this copy of Alignify.");
  return sb;
}

async function run<T>(fn: () => Promise<{ data: T | null; error: unknown }>): Promise<Result<T>> {
  try {
    const { data, error } = await fn();
    if (error) return { ok: false, error: friendlyError(error) };
    return { ok: true, value: data as T };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/* ---------- freelancer: projects in the cloud ---------- */

export function saveProject(record: SavedProject, title: string) {
  return run(async () => await need().from("projects").upsert({ id: record.id, title: title.slice(0, 200), data: record }, { onConflict: "id" }).select("id").single());
}

export function listProjects() {
  return run<CloudProjectMeta[]>(async () => await need().from("projects").select("id,title,updated_at,created_at").order("updated_at", { ascending: false }).limit(200));
}

export function loadProject(id: string) {
  return run<{ data: SavedProject }>(async () => await need().from("projects").select("data").eq("id", id).single());
}

export function deleteProject(id: string) {
  return run(async () => await need().from("projects").delete().eq("id", id));
}

/* ---------- freelancer: the shared room ---------- */

export function publishShared(row: Omit<SharedRow, "updated_at">) {
  return run(async () => await need().from("project_shared").upsert(row, { onConflict: "project_id" }).select("project_id").single());
}

export function setDevAnswers(projectId: string, answers: Array<{ question_id: string; answer: string }>) {
  return run(async () => {
    const sb = need();
    if (answers.length === 0) return { data: null, error: null };
    return await sb.from("dev_answers").upsert(
      answers.map((a) => ({ project_id: projectId, question_id: a.question_id, answer: a.answer.slice(0, 1000) })),
      { onConflict: "project_id,question_id" },
    );
  });
}

export function randomCode(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
}

export function createInvite(projectId: string) {
  const code = randomCode();
  return run<InviteRow>(async () => await need().from("invites").insert({ code, project_id: projectId }).select("*").single());
}

export function listInvites(projectId: string) {
  return run<InviteRow[]>(async () => await need().from("invites").select("*").eq("project_id", projectId).order("created_at", { ascending: false }));
}

export function revokeInvite(code: string) {
  return run(async () => await need().from("invites").update({ revoked_at: new Date().toISOString() }).eq("code", code));
}

export function listMembers(projectId: string) {
  return run<MemberRow[]>(async () => await need().from("project_members").select("project_id,user_id,display_name,joined_at").eq("project_id", projectId));
}

export function removeMember(projectId: string, userId: string) {
  return run(async () => await need().from("project_members").delete().eq("project_id", projectId).eq("user_id", userId));
}

export function listClientAnswers(projectId: string) {
  return run<ClientAnswerRow[]>(async () => await need().from("client_answers").select("*").eq("project_id", projectId).order("answered_at"));
}

export function listConfirmations(projectId: string) {
  return run<ConfirmationRow[]>(async () => await need().from("confirmations").select("*").eq("project_id", projectId).order("at"));
}

export function listEvents(projectId: string, limit = 80) {
  return run<EventRow[]>(async () => await need().from("events").select("*").eq("project_id", projectId).order("at", { ascending: false }).limit(limit));
}

export function addEvent(projectId: string, role: "freelancer" | "client", type: string, summary: string) {
  return run(async () => await need().from("events").insert({ project_id: projectId, actor_role: role, type: type.slice(0, 40), summary: summary.slice(0, 500) }));
}

/* ---------- client: joining and answering ---------- */

export function joinProject(code: string, name: string) {
  return run<string>(async () => await need().rpc("join_project", { invite_code: code, name: name.slice(0, 80) }));
}

export function getShared(projectId: string) {
  return run<SharedRow>(async () => await need().from("project_shared").select("*").eq("project_id", projectId).maybeSingle());
}

/** Rooms this person joined as a client. (Owners can also read their clients' rows, so filter by user.) */
export function myMemberships(userId: string) {
  return run<MemberRow[]>(async () =>
    await need().from("project_members").select("project_id,user_id,display_name,joined_at").eq("user_id", userId).order("joined_at", { ascending: false }),
  );
}

export function sharedFor(ids: string[]) {
  return run<Array<Pick<SharedRow, "project_id" | "title" | "developer_name" | "updated_at">>>(async () =>
    ids.length ? await need().from("project_shared").select("project_id,title,developer_name,updated_at").in("project_id", ids) : { data: [], error: null },
  );
}

export function saveMyAnswer(projectId: string, a: { question_id: string; option: number; text: string; undecided: boolean }) {
  return run(async () =>
    await need()
      .from("client_answers")
      .upsert(
        { project_id: projectId, question_id: a.question_id, option: a.option, text: a.text.slice(0, 1000), undecided: a.undecided, answered_at: new Date().toISOString() },
        { onConflict: "project_id,question_id,user_id" },
      ),
  );
}

export function myAnswers(projectId: string, userId: string) {
  return run<ClientAnswerRow[]>(async () => await need().from("client_answers").select("*").eq("project_id", projectId).eq("user_id", userId));
}

/** Freelancer answers the client may now see (only for questions they answered; enforced by the database). */
export function visibleDevAnswers(projectId: string) {
  return run<Array<{ question_id: string; answer: string }>>(async () => await need().from("dev_answers").select("question_id,answer").eq("project_id", projectId));
}

export function addConfirmation(
  projectId: string,
  c: { kind: "agreement" | "milestone"; ref: string; decision: ConfirmationRow["decision"]; note: string | null; display_name: string },
) {
  return run<ConfirmationRow>(async () =>
    await need()
      .from("confirmations")
      .insert({ project_id: projectId, kind: c.kind, ref: c.ref, decision: c.decision, note: c.note?.slice(0, 1000) ?? null, display_name: c.display_name.slice(0, 80) })
      .select("*")
      .single(),
  );
}

/** Live updates for one project. Returns a function that stops listening. */
export function watchProject(
  projectId: string,
  handlers: Partial<Record<"client_answers" | "confirmations" | "events" | "project_shared" | "dev_answers" | "project_members", () => void>>,
): () => void {
  const sb = supabase();
  if (!sb) return () => {};
  const channel = sb.channel(`room-${projectId}-${Math.random().toString(36).slice(2, 8)}`);
  for (const [table, fn] of Object.entries(handlers)) {
    if (!fn) continue;
    channel.on("postgres_changes", { event: "*", schema: "public", table, filter: `project_id=eq.${projectId}` }, () => fn());
  }
  channel.subscribe();
  return () => {
    void sb.removeChannel(channel);
  };
}
