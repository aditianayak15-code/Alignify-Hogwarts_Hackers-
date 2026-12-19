"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { buildBrief, projectNameFrom } from "@/lib/brief";
import { DEMO_ID, DEMO_SEEDED_KEY, buildDemoProject } from "@/lib/demoProject";
import type { BriefSection, ClientQ, QOverride, Task } from "@/lib/deliverables";
import type { Dispute, DisputeSet } from "@/lib/disputes";
import {
  DEFAULT_TERMS,
  paidOf,
  rupees,
  snapshotOf,
  WORK_LABEL,
  type Milestone,
  type PaymentRecord,
  type PaymentTerms,
  type WorkStatus, localDay } from "@/lib/delivery";
import {
  CURRENT_KEY,
  LIST_KEY,
  PREFIX,
  makeBackup,
  normaliseProject,
  parseBackup,
  projectKey,
  readJson,
  writeJson,
  type Acceptance,
  type BackupFile,
  type ClientAnswer,
  type Commitment,
  type CustomReq,
  type CommitmentState,
  type DepChoice,
  type ProjectMeta,
  type RoomState,
  type SavedProject,
} from "@/lib/projectStore";
import {
  lifecycleOf,
  newRecordId,
  type Actor,
  type AgreementItem,
  type AgreementVersion,
  type EventType,
  type HistoryEvent,
  type ScopeChange,
  type ScopeItem,
  type ShareLink,
} from "@/lib/records";
import {
  encodePayload,
  isExpired,
  LINK_DAYS,
  type AgreementConfirmPayload,
  type AgreementLinkPayload,
  type ApprovalLinkPayload,
  type ApprovalReplyPayload,
  type ClientLinkPayload,
  type ClientQuestion,
  type ClientReplyPayload,
} from "@/lib/share";
import type { AnalyzeResponse, CompareResponse, Point } from "@/lib/types";

export type { Acceptance, ClientAnswer, ProjectMeta } from "@/lib/projectStore";
import type { ClientAnswerRow, ConfirmationRow } from "@/lib/cloud/api";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface ImportResult {
  ok: boolean;
  reason?: "other-project" | "no-review" | "revoked" | "expired" | "duplicate" | "unknown-link";
  answered: number;
  compared: number;
  matched: number;
}

export interface ApprovalResult {
  ok: boolean;
  reason?: "other-project" | "revoked" | "expired" | "unknown-milestone" | "duplicate" | "not-delivered";
  response?: "approve" | "changes";
  title?: string;
}

export interface ConfirmResult {
  ok: boolean;
  reason?: "other-project" | "revoked" | "expired" | "unknown-version" | "duplicate";
  response?: "yes" | "question";
}

export interface BackupImportResult {
  ok: boolean;
  error?: string;
  imported: number;
  skipped: number;
  rejected: number;
}

interface ProjectContextValue {
  hydrated: boolean;
  projectId: string;
  projects: ProjectMeta[];
  storageError: boolean;
  /** True while the built-in sample project is open. */
  isDemo: boolean;
  newProject: () => void;
  /** Open (or restore) the complete sample project so every page has content. */
  loadDemo: () => void;
  openProject: (id: string) => void;
  deleteProject: (id: string) => void;
  setProjectClosed: (id: string, closed: boolean) => void;
  setProjectArchived: (id: string, archived: boolean) => void;
  closedAt: string | null;
  archivedAt: string | null;
  createdAt: string;

  message: string;
  setMessage: (value: string) => void;
  data: AnalyzeResponse | null;
  setData: (value: AnalyzeResponse | null) => void;
  chosen: Record<string, number>;
  setChosen: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  replies: Record<string, string>;
  setReplies: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  results: Record<string, CompareResponse>;
  setResults: React.Dispatch<React.SetStateAction<Record<string, CompareResponse>>>;
  checked: Record<string, boolean>;
  setChecked: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  clientAnswers: Record<string, ClientAnswer>;
  accepted: Record<string, Acceptance>;
  acceptAnswer: (id: string, answer: string, source?: "client" | "match") => void;
  undoAccept: (id: string) => void;
  developerName: string;
  setDeveloperName: (value: string) => void;
  clientName: string;
  linkSentAt: string | null;
  replyAt: string | null;

  /* Shared links */
  links: ShareLink[];
  createQuestionLink: (questions: ClientQuestion[]) => Promise<string>;
  revokeLink: (id: string) => void;
  importReply: (reply: ClientReplyPayload) => Promise<ImportResult>;

  /* Agreement versions */
  versions: AgreementVersion[];
  confirmAgreement: () => AgreementVersion | null;
  createAgreementLink: (version: number) => Promise<string | null>;
  importConfirmation: (confirm: AgreementConfirmPayload) => ConfirmResult;

  /* Cloud project room (Improvement 1) */
  room: RoomState | null;
  shareToRoom: (questions: ClientQuestion[]) => void;
  applyRoomAnswers: (rows: ClientAnswerRow[]) => Promise<ImportResult>;
  applyRoomConfirmations: (rows: ConfirmationRow[]) => number;
  currentRecord: (now: string) => SavedProject;
  openRecord: (record: SavedProject) => void;
  localRecords: () => SavedProject[];

  /* Scope changes */
  changes: ScopeChange[];
  addScopeCheck: (request: string, items: ScopeItem[], source: "ai" | "rules") => ScopeChange;
  decideScopeChange: (id: string, decision: "approved" | "rejected") => void;

  /* Future disputes */
  disputes: DisputeSet | null;
  saveDisputes: (set: DisputeSet) => void;
  resolveDispute: (id: string) => void;
  updateDispute: (id: string, patch: Partial<Dispute>, action: "edit" | "dismiss" | "reopen" | "resolve") => void;

  /* Builder commitments and dependency choices */
  commitments: Record<string, Commitment>;
  setCommitment: (id: string, patch: Partial<Commitment>) => void;
  depStatus: Record<string, DepChoice>;
  setDep: (key: string, label: string, choice: DepChoice | null) => void;

  /* Deliverables */
  qOverrides: Record<string, QOverride>;
  setQOverride: (id: string, patch: QOverride, what: string) => void;
  qCustom: ClientQ[];
  setQCustom: (next: ClientQ[], what: string) => void;
  briefDoc: { sections: BriefSection[]; editedAt: string } | null;
  setBriefDoc: (sections: BriefSection[] | null, what: string) => void;
  tasks: Task[] | null;
  setTasks: (next: Task[] | null, what?: string) => void;

  /* Payment plan and delivery (tracking only) */
  milestones: Milestone[];
  terms: PaymentTerms;
  setTerms: (t: PaymentTerms) => void;
  addMilestone: (m: Pick<Milestone, "kind" | "title" | "description" | "amount" | "dueDate" | "reqIds"> & { fromChangeId?: string }) => void;
  updateMilestone: (id: string, patch: Partial<Pick<Milestone, "title" | "description" | "amount" | "dueDate" | "reqIds">>) => void;
  removeMilestone: (id: string) => void;
  moveMilestone: (id: string, dir: -1 | 1) => void;
  setWorkStatus: (id: string, status: WorkStatus) => void;
  addProof: (id: string, proof: { link?: string; note: string }) => void;
  recordApproval: (id: string, by: string, note: string) => void;
  createApprovalLink: (id: string) => Promise<string | null>;
  importApproval: (reply: ApprovalReplyPayload) => ApprovalResult;
  markInvoiced: (id: string, number: string, date: string) => void;
  recordPayment: (id: string, payment: PaymentRecord) => void;

  customReqs: CustomReq[];
  setCustomReqs: (next: CustomReq[], what: string, from?: string, to?: string) => void;

  /* History */
  events: HistoryEvent[];

  /* Backup */
  exportBackup: (ids?: string[]) => BackupFile;
  importBackup: (text: string) => BackupImportResult;

  /** Forget client answers and sign-offs, for example after a new review. */
  clearAgreement: () => void;
  compareOne: (point: Point, developerAnswer: string, reply: string) => Promise<CompareResponse | null>;

  pendingAnalyze: boolean;
  requestAnalyze: () => void;
  clearPending: () => void;
  points: Point[];
  agreedPoints: Point[];
  brief: ReturnType<typeof buildBrief>;
  counts: { Confirmed: number; Unclear: number; Missing: number };
  projectName: string;
  lockedCount: number;
  stage: string;
  resetProject: () => void;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

function newId() {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function event(type: EventType, text: string, who: Actor = "developer", from?: string, to?: string): HistoryEvent {
  return { id: newRecordId("e"), type, at: new Date().toISOString(), who, text, from, to };
}

function emptyProject(id: string): SavedProject {
  const now = new Date().toISOString();
  return normaliseProject({
    id,
    createdAt: now,
    updatedAt: now,
    message: "",
    data: null,
    chosen: {},
    replies: {},
    results: {},
    checked: {},
    clientAnswers: {},
    accepted: {},
    developerName: "",
    clientName: "",
    linkSentAt: null,
    replyAt: null,
    events: [event("created", "Project created")],
  });
}

function sameText(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function stageFor(p: SavedProject): string {
  return lifecycleOf({
    hasMessage: Boolean(p.message?.trim()),
    hasReview: Boolean(p.data),
    linkSent: Boolean(p.linkSentAt),
    replyAt: p.replyAt,
    versions: p.versions?.length ?? 0,
    closedAt: p.closedAt,
  });
}

function metaFor(p: SavedProject): ProjectMeta {
  const points = p.data?.points ?? [];
  const confirmed = points.filter((pt) => pt.label === "Confirmed" || p.accepted?.[pt.id]).length;
  return {
    id: p.id,
    name: p.data ? projectNameFrom(p.data.message) : p.message.trim() ? projectNameFrom(p.message) : "New project",
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    confirmed,
    total: p.data ? points.length : 11,
    stage: stageFor(p),
    closedAt: p.closedAt ?? null,
    archivedAt: p.archivedAt ?? null,
  };
}

/* ------------------------------------------------------------------ */
/* Provider                                                            */
/* ------------------------------------------------------------------ */

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [projectId, setProjectId] = useState("");
  const [projects, setProjects] = useState<ProjectMeta[]>([]);
  const [storageError, setStorageError] = useState(false);
  const [createdAt, setCreatedAt] = useState(new Date().toISOString());

  const [message, setMessage] = useState("");
  const [data, setData] = useState<AnalyzeResponse | null>(null);
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Record<string, CompareResponse>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [clientAnswers, setClientAnswers] = useState<Record<string, ClientAnswer>>({});
  const [accepted, setAccepted] = useState<Record<string, Acceptance>>({});
  const [developerName, setDeveloperName] = useState("");
  const [clientName, setClientName] = useState("");
  const [linkSentAt, setLinkSentAt] = useState<string | null>(null);
  const [replyAt, setReplyAt] = useState<string | null>(null);
  const [closedAt, setClosedAt] = useState<string | null>(null);
  const [archivedAt, setArchivedAt] = useState<string | null>(null);
  const [events, setEvents] = useState<HistoryEvent[]>([]);
  const [links, setLinks] = useState<ShareLink[]>([]);
  const [versions, setVersions] = useState<AgreementVersion[]>([]);
  const [changes, setChanges] = useState<ScopeChange[]>([]);
  const [importedReplies, setImportedReplies] = useState<string[]>([]);
  const [disputes, setDisputes] = useState<DisputeSet | null>(null);
  const [commitments, setCommitments] = useState<Record<string, Commitment>>({});
  const [depStatus, setDepStatus] = useState<Record<string, DepChoice>>({});
  const [qOverrides, setQOverrides] = useState<Record<string, QOverride>>({});
  const [qCustom, setQCustomState] = useState<ClientQ[]>([]);
  const [briefDoc, setBriefDocState] = useState<{ sections: BriefSection[]; editedAt: string } | null>(null);
  const [tasks, setTasksState] = useState<Task[] | null>(null);
  const [customReqs, setCustomReqsState] = useState<CustomReq[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [terms, setTermsState] = useState<PaymentTerms>(DEFAULT_TERMS);
  const [pendingAnalyze, setPendingAnalyze] = useState(false);
  const [room, setRoom] = useState<RoomState | null>(null);

  /* True while a saved project is being loaded, so loading is not logged as a change. */
  const loadingRef = useRef(false);
  const lastBriefRef = useRef<string | null>(null);

  const log = useCallback((type: EventType, text: string, who: Actor = "developer", from?: string, to?: string) => {
    setEvents((current) => [...current, event(type, text, who, from, to)].slice(-500));
  }, []);

  function applyProject(raw: SavedProject) {
    const project = normaliseProject(raw);
    loadingRef.current = true;
    lastBriefRef.current = project.data ? project.data.message : null;
    setProjectId(project.id);
    setCreatedAt(project.createdAt);
    setMessage(project.message);
    setData(project.data);
    setChosen(project.chosen);
    setReplies(project.replies);
    setResults(project.results);
    setChecked(project.checked);
    setClientAnswers(project.clientAnswers);
    setAccepted(project.accepted);
    setDeveloperName(project.developerName);
    setClientName(project.clientName);
    setLinkSentAt(project.linkSentAt);
    setReplyAt(project.replyAt);
    setClosedAt(project.closedAt ?? null);
    setArchivedAt(project.archivedAt ?? null);
    setEvents(project.events ?? []);
    setLinks(project.links ?? []);
    setVersions(project.versions ?? []);
    setChanges(project.changes ?? []);
    setImportedReplies(project.importedReplies ?? []);
    setDisputes(project.disputes ?? null);
    setCommitments(project.commitments ?? {});
    setDepStatus(project.depStatus ?? {});
    setQOverrides(project.qOverrides ?? {});
    setQCustomState(project.qCustom ?? []);
    setBriefDocState(project.briefDoc ?? null);
    setTasksState(project.tasks ?? null);
    setCustomReqsState(project.customReqs ?? []);
    setRoom(project.room ?? null);
    setMilestones(project.milestones ?? []);
    setTermsState(project.terms ?? DEFAULT_TERMS);
  }

  /* Load once: the list (dropping entries whose data is gone) and the last open project. */
  useEffect(() => {
    const list = (readJson<ProjectMeta[]>(LIST_KEY) ?? []).filter(
      (meta) => meta && typeof meta.id === "string" && window.localStorage.getItem(projectKey(meta.id)) !== null,
    );
    const currentId = window.localStorage.getItem(CURRENT_KEY);
    const saved = currentId ? readJson<SavedProject>(projectKey(currentId)) : null;
    const lastName = window.localStorage.getItem(`${PREFIX}.developerName`) ?? "";

    /* First visit: open a complete sample project, so brief, delivery and the rest are never blank. */
    if (!saved && list.length === 0 && !window.localStorage.getItem(DEMO_SEEDED_KEY)) {
      const demo = buildDemoProject();
      writeJson(projectKey(demo.id), demo);
      const demoMeta = metaFor(demo);
      writeJson(LIST_KEY, [demoMeta]);
      try {
        window.localStorage.setItem(CURRENT_KEY, demo.id);
        window.localStorage.setItem(DEMO_SEEDED_KEY, "1");
      } catch {
        /* ignore */
      }
      setProjects([demoMeta]);
      applyProject(demo);
      setHydrated(true);
      return;
    }

    setProjects(list);
    if (saved && typeof saved.id === "string") {
      applyProject(saved);
    } else {
      const fresh = emptyProject(newId());
      fresh.developerName = lastName;
      applyProject(fresh);
    }
    setHydrated(true);
  }, []);

  /* Log each new review, but not a project being opened. */
  useEffect(() => {
    if (!hydrated) return;
    if (loadingRef.current) return;
    if (data && data.message !== lastBriefRef.current) {
      lastBriefRef.current = data.message;
      const c = data.points.reduce(
        (acc, p) => ({ ...acc, [p.label]: acc[p.label] + 1 }),
        { Confirmed: 0, Unclear: 0, Missing: 0 } as Record<string, number>,
      );
      log(
        "brief",
        `Brief generated: ${c.Confirmed} confirmed, ${c.Unclear} unclear, ${c.Missing} missing (${data.source === "gemini" ? "AI review" : "rule-based review"})`,
        "system",
      );
    }
  }, [hydrated, data, log]);

  const points = useMemo(() => data?.points ?? [], [data]);

  const agreedPoints = useMemo<Point[]>(() => {
    return points.map((point) => {
      const accept = accepted[point.id];
      if (accept) {
        return {
          ...point,
          label: "Confirmed",
          readings: [accept.answer],
          reason:
            accept.source === "client"
              ? "The client gave this answer and you accepted it. Both sides signed off."
              : "The client's answer matched the one you locked, and you confirmed it. Both sides signed off.",
        };
      }
      return point;
    });
  }, [points, accepted]);

  const projectName = data ? projectNameFrom(data.message) : message.trim() ? projectNameFrom(message) : "New project";
  const brief = useMemo(() => buildBrief(agreedPoints, projectName), [agreedPoints, projectName]);

  const counts = useMemo(
    () =>
      agreedPoints.reduce(
        (acc, point) => {
          acc[point.label] += 1;
          return acc;
        },
        { Confirmed: 0, Unclear: 0, Missing: 0 },
      ),
    [agreedPoints],
  );

  const lockedCount = useMemo(() => Object.keys(accepted).length, [accepted]);

  const currentRecord = useCallback(
    (now: string): SavedProject => ({
      id: projectId,
      createdAt,
      updatedAt: now,
      message,
      data,
      chosen,
      replies,
      results,
      checked,
      clientAnswers,
      accepted,
      developerName,
      clientName,
      linkSentAt,
      replyAt,
      closedAt,
      archivedAt,
      events,
      links,
      versions,
      changes,
      importedReplies,
      disputes,
      commitments,
      depStatus,
      qOverrides,
      qCustom,
      briefDoc,
      tasks,
      customReqs,
      room,
      milestones,
      terms,
    }),
    [room, projectId, createdAt, message, data, chosen, replies, results, checked, clientAnswers, accepted, developerName, clientName, linkSentAt, replyAt, closedAt, archivedAt, events, links, versions, changes, importedReplies, disputes, commitments, depStatus, qOverrides, qCustom, briefDoc, tasks, customReqs, milestones, terms],
  );

  const stage = stageFor(currentRecord(new Date().toISOString()));

  /* Save after every change, straight away. Blank projects are not listed. */
  useEffect(() => {
    if (!hydrated || !projectId) return;
    if (loadingRef.current) {
      loadingRef.current = false;
      window.localStorage.setItem(CURRENT_KEY, projectId);
      return;
    }
    const isEmpty = !message.trim() && !data;
    const record = currentRecord(new Date().toISOString());
    const meta = metaFor(record);
    try {
      window.localStorage.setItem(CURRENT_KEY, projectId);
    } catch {
      /* ignore */
    }
    if (isEmpty) return;
    const okProject = writeJson(projectKey(projectId), record);
    const list = readJson<ProjectMeta[]>(LIST_KEY) ?? [];
    const okList = writeJson(LIST_KEY, [meta, ...list.filter((p) => p.id !== projectId)]);
    setStorageError(!(okProject && okList));
    const timer = window.setTimeout(() => {
      setProjects((current) => [meta, ...current.filter((p) => p.id !== projectId)]);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [hydrated, projectId, currentRecord, message, data]);

  useEffect(() => {
    if (hydrated && developerName) window.localStorage.setItem(`${PREFIX}.developerName`, developerName);
  }, [hydrated, developerName]);

  /* ---------------- projects ---------------- */

  const newProject = useCallback(() => {
    const fresh = emptyProject(newId());
    fresh.developerName = window.localStorage.getItem(`${PREFIX}.developerName`) ?? "";
    applyProject(fresh);
    window.localStorage.setItem(CURRENT_KEY, fresh.id);
    setPendingAnalyze(false);
  }, []);

  const openProject = useCallback((id: string) => {
    const saved = readJson<SavedProject>(projectKey(id));
    if (!saved) return;
    applyProject(saved);
    window.localStorage.setItem(CURRENT_KEY, id);
  }, []);

  /** Change a project that is not open right now, straight in storage. */
  const updateStored = useCallback((id: string, change: (p: SavedProject) => SavedProject) => {
    const saved = readJson<SavedProject>(projectKey(id));
    if (!saved) return;
    const next = change(normaliseProject(saved));
    writeJson(projectKey(id), next);
    setProjects((current) => {
      const list = current.map((p) => (p.id === id ? metaFor(next) : p));
      writeJson(LIST_KEY, list);
      return list;
    });
  }, []);

  const deleteProject = useCallback(
    (id: string) => {
      try {
        window.localStorage.removeItem(projectKey(id));
      } catch {
        /* ignore */
      }
      setProjects((current) => {
        const next = current.filter((p) => p.id !== id);
        writeJson(LIST_KEY, next);
        return next;
      });
      if (id === projectId) {
        const fresh = emptyProject(newId());
        fresh.developerName = developerName;
        applyProject(fresh);
        window.localStorage.setItem(CURRENT_KEY, fresh.id);
      }
    },
    [projectId, developerName],
  );

  const setProjectClosed = useCallback(
    (id: string, closed: boolean) => {
      const value = closed ? new Date().toISOString() : null;
      const ev = event(closed ? "closed" : "reopened", closed ? "Project marked as completed (closed)" : "Project reopened");
      if (id === projectId) {
        setClosedAt(value);
        setEvents((current) => [...current, ev]);
        return;
      }
      updateStored(id, (p) => ({ ...p, closedAt: value, updatedAt: new Date().toISOString(), events: [...(p.events ?? []), ev] }));
    },
    [projectId, updateStored],
  );

  const setProjectArchived = useCallback(
    (id: string, archived: boolean) => {
      const value = archived ? new Date().toISOString() : null;
      const ev = event(archived ? "archived" : "restored", archived ? "Project archived" : "Project restored from the archive");
      if (id === projectId) {
        setArchivedAt(value);
        setEvents((current) => [...current, ev]);
        return;
      }
      updateStored(id, (p) => ({ ...p, archivedAt: value, updatedAt: new Date().toISOString(), events: [...(p.events ?? []), ev] }));
    },
    [projectId, updateStored],
  );

  const resetProject = useCallback(() => newProject(), [newProject]);

  /* ---------------- sign-off ---------------- */

  const acceptAnswer = useCallback(
    (id: string, answer: string, source: "client" | "match" = "client") => {
      const name = points.find((p) => p.id === id)?.name ?? id;
      setAccepted((current) => ({ ...current, [id]: { answer: answer.trim(), source, at: new Date().toISOString() } }));
      log(
        "signoff",
        source === "match" ? `${name}: matching answers confirmed by the developer` : `${name}: client's answer accepted by the developer`,
        "developer",
        undefined,
        answer.trim(),
      );
      const prevented = disputes?.items.filter((d) => d.decisionId === id) ?? [];
      for (const d of prevented) {
        log("dispute-prevented", `Predicted dispute prevented: "${d.story.split(". ")[0]}."`, "developer", undefined, answer.trim());
      }
    },
    [points, log, disputes],
  );

  const undoAccept = useCallback(
    (id: string) => {
      const name = points.find((p) => p.id === id)?.name ?? id;
      setAccepted((current) => {
        const before = current[id]?.answer;
        const next = { ...current };
        delete next[id];
        if (before) log("signoff-undone", `${name}: sign-off undone, point is open again`, "developer", before);
        return next;
      });
    },
    [points, log],
  );

  /* ---------------- links ---------------- */

  const createQuestionLink = useCallback(
    async (questions: ClientQuestion[]) => {
      const id = newRecordId("k");
      const now = new Date();
      const expiresAt = new Date(now.getTime() + LINK_DAYS * 86_400_000).toISOString();
      const payload: ClientLinkPayload = {
        v: 1,
        p: projectId,
        k: id,
        x: expiresAt,
        n: projectName.slice(0, 90),
        d: developerName.trim().slice(0, 60) || undefined,
        q: questions,
      };
      const code = await encodePayload(payload);
      setLinks((current) => [
        ...current,
        { id, kind: "questions", createdAt: now.toISOString(), expiresAt, revokedAt: null, questionIds: questions.map((q) => q.i) },
      ]);
      setLinkSentAt(now.toISOString());
      log("link", `Client question link created (${questions.length} questions, works for ${LINK_DAYS} days)`);
      return `${window.location.origin}/client#${code}`;
    },
    [projectId, projectName, developerName, log],
  );

  const revokeLink = useCallback(
    (id: string) => {
      setLinks((current) => current.map((l) => (l.id === id && !l.revokedAt ? { ...l, revokedAt: new Date().toISOString() } : l)));
      log("link-revoked", "A shared link was revoked. Answers sent from it will be refused.");
    },
    [log],
  );

  /** Check a reply's link: it must belong to this project and still be valid. */
  function checkLink(linkId: string | undefined, kind: ShareLink["kind"], sentAt: string) {
    if (!linkId) return { ok: true as const, link: null }; // links made before link ids existed
    const link = links.find((l) => l.id === linkId && l.kind === kind);
    if (!link) return { ok: false as const, reason: "unknown-link" as const };
    if (link.revokedAt) return { ok: false as const, reason: "revoked" as const };
    if (isExpired(link.expiresAt, Date.parse(sentAt) || Date.now())) return { ok: false as const, reason: "expired" as const };
    return { ok: true as const, link };
  }

  const compareOne = useCallback(async (point: Point, developerAnswer: string, reply: string): Promise<CompareResponse | null> => {
    try {
      const response = await fetch("/api/compare", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pointName: point.name, developerAnswer, clientReply: reply, readings: point.readings }),
      });
      const payload = (await response.json()) as CompareResponse | { ok: false; error: string };
      if (!response.ok || !payload.ok) return null;
      return payload;
    } catch {
      return null;
    }
  }, []);

  const importReply = useCallback(
    async (reply: ClientReplyPayload): Promise<ImportResult> => {
      const none = { answered: 0, compared: 0, matched: 0 };
      if (reply.p !== projectId) return { ok: false, reason: "other-project", ...none };
      if (!data) return { ok: false, reason: "no-review", ...none };
      const check = checkLink(reply.k, "questions", reply.at);
      if (!check.ok) return { ok: false, reason: check.reason, ...none };
      const replyKey = `${reply.k ?? "legacy"}|${reply.at}`;
      if (importedReplies.includes(replyKey)) return { ok: false, reason: "duplicate", ...none };
      const allowed = check.link?.questionIds;

      const answers: Record<string, ClientAnswer> = {};
      const replyText: Record<string, string> = {};
      for (const item of reply.a.slice(0, 20)) {
        if (typeof item?.i !== "string") continue;
        if (!data.points.some((p) => p.id === item.i)) continue;
        if (allowed && !allowed.includes(item.i)) continue;
        const text = typeof item.t === "string" ? item.t.slice(0, 1000) : "";
        answers[item.i] = { option: Number.isFinite(item.o) ? item.o : -1, text, undecided: Boolean(item.u), at: reply.at };
        if (!item.u && text) replyText[item.i] = text;
      }

      setClientAnswers((current) => ({ ...current, ...answers }));
      setReplies((current) => ({ ...current, ...replyText }));
      if (reply.c) setClientName(String(reply.c).slice(0, 80));
      setReplyAt(reply.at || new Date().toISOString());
      setImportedReplies((current) => [...current, replyKey]);

      let compared = 0;
      let matched = 0;
      const newResults: Record<string, CompareResponse> = {};
      /* One at a time, so a big reply never floods the AI or the rate limit. */
      for (const [id, text] of Object.entries(replyText)) {
        const point = data.points.find((p) => p.id === id);
        const pick = chosen[id];
        if (!point || pick === undefined || !point.readings[pick]) continue;
        const developerAnswer = point.readings[pick];
        const result = sameText(developerAnswer, text)
          ? ({ ok: true, verdict: "Match", reason: "The client picked the same answer you locked.", source: "local" } as CompareResponse)
          : await compareOne(point, developerAnswer, text);
        if (result) {
          newResults[id] = result;
          compared += 1;
          if (result.verdict === "Match") matched += 1;
        }
      }
      setResults((current) => ({ ...current, ...newResults }));
      log(
        "reply",
        `${reply.c ? reply.c : "Client"} answered ${Object.keys(answers).length} question(s); ${compared} compared, ${matched} matched`,
        "client",
      );
      return { ok: true, answered: Object.keys(answers).length, compared, matched };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projectId, data, chosen, compareOne, links, importedReplies, log],
  );

  /* ---------------- agreement versions ---------------- */

  const confirmAgreement = useCallback((): AgreementVersion | null => {
    const agreed = agreedPoints.filter((p) => p.label === "Confirmed" && p.readings[0]);
    const last = versions[versions.length - 1];
    const extras = (last?.items ?? []).filter((i) => i.id.startsWith("extra-"));
    if (agreed.length === 0 && extras.length === 0 && milestones.length === 0) return null;
    const items: AgreementItem[] = [
      ...agreed.map((p) => ({
        id: p.id,
        name: p.name,
        answer: p.readings[0],
        how:
          accepted[p.id]?.source === "match"
            ? "Both gave the same answer · confirmed by developer"
            : accepted[p.id]
              ? "Client's answer · accepted by developer"
              : "Stated in the client's message",
        quote: p.quotes[0]?.text,
      })),
      ...extras,
    ];
    const version: AgreementVersion = {
      n: versions.length + 1,
      at: new Date().toISOString(),
      items,
      open: agreedPoints.filter((p) => p.label !== "Confirmed").map((p) => ({ id: p.id, name: p.name, question: p.question })),
      note: versions.length === 0 ? "First agreed version" : "Agreement updated",
      clientConfirmedAt: null,
      clientConfirmedBy: null,
      clientNote: null,
      payment: milestones.length ? snapshotOf(milestones, terms) : null,
    };
    setVersions((current) => [...current, version]);
    log(
      "agreement",
      `Agreement version ${version.n} saved (${items.length} agreed, ${version.open.length} open${version.payment ? `, payment plan ${rupees(version.payment.total)}` : ""})`,
    );
    return version;
  }, [agreedPoints, versions, accepted, log, milestones, terms]);

  const createAgreementLink = useCallback(
    async (n: number) => {
      const version = versions.find((v) => v.n === n);
      if (!version) return null;
      const id = newRecordId("k");
      const now = new Date();
      const expiresAt = new Date(now.getTime() + LINK_DAYS * 86_400_000).toISOString();
      const payload: AgreementLinkPayload = {
        v: 1,
        t: "agr",
        p: projectId,
        k: id,
        x: expiresAt,
        n: projectName.slice(0, 90),
        d: developerName.trim().slice(0, 60) || undefined,
        ver: version.n,
        at: version.at,
        items: version.items.map((i) => ({ n: i.name, a: i.answer })),
        open: version.open.map((o) => ({ n: o.name, q: o.question })),
        pay: version.payment
          ? {
              total: version.payment.total,
              days: version.payment.payWithinDays,
              note: version.payment.note || undefined,
              ms: version.payment.milestones.map((m) => ({ t: m.title, a: m.amount, d: m.due, k: m.kind })),
            }
          : undefined,
      };
      const code = await encodePayload(payload);
      setLinks((current) => [...current, { id, kind: "agreement", createdAt: now.toISOString(), expiresAt, revokedAt: null, version: n }]);
      log("link", `Agreement version ${n} sent to the client to review`);
      return `${window.location.origin}/agreement#${code}`;
    },
    [versions, projectId, projectName, developerName, log],
  );

  const importConfirmation = useCallback(
    (confirm: AgreementConfirmPayload): ConfirmResult => {
      if (confirm.p !== projectId) return { ok: false, reason: "other-project" };
      const check = checkLink(confirm.k, "agreement", confirm.at);
      if (!check.ok) return { ok: false, reason: check.reason === "unknown-link" ? "revoked" : check.reason };
      const version = versions.find((v) => v.n === confirm.ver);
      if (!version) return { ok: false, reason: "unknown-version" };
      if (version.clientConfirmedAt && confirm.r === "yes") return { ok: false, reason: "duplicate" };
      const who = confirm.c ? String(confirm.c).slice(0, 80) : "Client";
      const note = confirm.note ? String(confirm.note).slice(0, 1000) : null;
      setVersions((current) =>
        current.map((v) =>
          v.n === confirm.ver
            ? confirm.r === "yes"
              ? { ...v, clientConfirmedAt: confirm.at, clientConfirmedBy: who, clientNote: note }
              : { ...v, clientNote: note }
            : v,
        ),
      );
      if (confirm.c) setClientName(who);
      log(
        "client-confirmed",
        confirm.r === "yes"
          ? `${who} confirmed agreement version ${confirm.ver}`
          : `${who} has a question about version ${confirm.ver}: ${note ?? ""}`,
        "client",
      );
      return { ok: true, response: confirm.r };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projectId, versions, links, log],
  );

  /* ---------------- cloud project room ---------------- */

  const shareToRoom = useCallback(
    (questions: ClientQuestion[]) => {
      const now = new Date().toISOString();
      setRoom({ questionIds: questions.map((q) => q.i), sharedAt: now });
      setLinkSentAt(now);
      log("link", `${questions.length} question(s) shared in the project room`);
    },
    [log],
  );

  /** Client answers that arrived through the project room. Same rules as a reply link, without the link. */
  const applyRoomAnswers = useCallback(
    async (rows: ClientAnswerRow[]): Promise<ImportResult> => {
      const none = { answered: 0, compared: 0, matched: 0 };
      if (!data) return { ok: false, reason: "no-review", ...none };
      const allowed = room?.questionIds ?? [];
      const fresh = rows.filter(
        (r) =>
          r.project_id === projectId &&
          allowed.includes(r.question_id) &&
          data.points.some((p) => p.id === r.question_id) &&
          !importedReplies.includes(`room|${r.question_id}|${r.answered_at}`),
      );
      if (fresh.length === 0) return { ok: false, reason: "duplicate", ...none };
      const answers: Record<string, ClientAnswer> = {};
      const replyText: Record<string, string> = {};
      for (const r of fresh) {
        const text = String(r.text ?? "").slice(0, 1000);
        answers[r.question_id] = { option: Number.isFinite(r.option) ? r.option : -1, text, undecided: Boolean(r.undecided), at: r.answered_at };
        if (!r.undecided && text) replyText[r.question_id] = text;
      }
      const latest = fresh.map((r) => r.answered_at).sort().pop() ?? new Date().toISOString();
      setClientAnswers((current) => ({ ...current, ...answers }));
      setReplies((current) => ({ ...current, ...replyText }));
      setReplyAt(latest);
      setImportedReplies((current) => [...current, ...fresh.map((r) => `room|${r.question_id}|${r.answered_at}`)].slice(-400));
      /* A changed answer replaces the old comparison. */
      setResults((current) => {
        const next = { ...current };
        for (const id of Object.keys(answers)) delete next[id];
        return next;
      });
      let compared = 0;
      let matched = 0;
      const newResults: Record<string, CompareResponse> = {};
      for (const [id, text] of Object.entries(replyText)) {
        const point = data.points.find((p) => p.id === id);
        const pick = chosen[id];
        if (!point || pick === undefined || !point.readings[pick]) continue;
        const developerAnswer = point.readings[pick];
        const result = sameText(developerAnswer, text)
          ? ({ ok: true, verdict: "Match", reason: "The client picked the same answer you locked.", source: "local" } as CompareResponse)
          : await compareOne(point, developerAnswer, text);
        if (result) {
          newResults[id] = result;
          compared += 1;
          if (result.verdict === "Match") matched += 1;
        }
      }
      setResults((current) => ({ ...current, ...newResults }));
      const names = fresh.map((r) => data.points.find((p) => p.id === r.question_id)?.name ?? r.question_id).join(", ");
      log("reply", `Client answered in the project room: ${names}${compared ? ` (${compared} compared, ${matched} matched)` : ""}`, "client");
      return { ok: true, answered: fresh.length, compared, matched };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projectId, data, room, chosen, compareOne, importedReplies, log],
  );

  /** Agreement confirmations made in the project room. Returns how many were new. */
  const applyRoomConfirmations = useCallback(
    (rows: ConfirmationRow[]) => {
      let added = 0;
      const seen = new Set(importedReplies);
      const keys: string[] = [];
      let nextVersions = versions;
      for (const c of rows) {
        if (c.project_id !== projectId || c.kind !== "agreement") continue;
        const key = `room-c|${c.id}`;
        if (seen.has(key)) continue;
        const n = Number(c.ref);
        const version = nextVersions.find((v) => v.n === n);
        if (!version) continue;
        keys.push(key);
        const who = c.display_name || "Client";
        const note = c.note ? String(c.note).slice(0, 1000) : null;
        if (c.decision === "yes" && !version.clientConfirmedAt) {
          nextVersions = nextVersions.map((v) => (v.n === n ? { ...v, clientConfirmedAt: c.at, clientConfirmedBy: who, clientNote: note } : v));
          log("client-confirmed", `${who} confirmed agreement version ${n} in the project room`, "client");
          added += 1;
        } else if (c.decision === "question") {
          nextVersions = nextVersions.map((v) => (v.n === n ? { ...v, clientNote: note } : v));
          log("client-confirmed", `${who} has a question about version ${n}: ${note ?? ""}`, "client");
          added += 1;
        }
      }
      /* Milestone approvals and change requests. A decision counts only for the delivery it was made on. */
      let nextMs = milestones;
      for (const c of rows) {
        if (c.project_id !== projectId || c.kind !== "milestone") continue;
        const key = `room-c|${c.id}`;
        if (seen.has(key)) continue;
        const m = nextMs.find((x) => x.id === c.ref);
        if (!m) continue;
        keys.push(key);
        const lastProof = m.proof[m.proof.length - 1]?.at ?? "";
        if (m.status === "approved" || (m.status !== "delivered" && m.status !== "changes-requested") || c.at < lastProof) continue;
        const who = c.display_name || "Client";
        const note = c.note ? String(c.note).slice(0, 1000) : undefined;
        if (c.decision === "approve") {
          nextMs = nextMs.map((x) => (x.id === m.id ? { ...x, status: "approved", approval: { at: c.at, by: who, note, how: "room" } } : x));
          log("approval", `${who} approved ${m.title} in the project room`, "client", WORK_LABEL[m.status], WORK_LABEL.approved);
          added += 1;
        } else if (c.decision === "changes") {
          nextMs = nextMs.map((x) =>
            x.id === m.id ? { ...x, status: "changes-requested", changeRequests: [...x.changeRequests, { at: c.at, by: who, note: note ?? "" }] } : x,
          );
          log("approval", `${who} asked for changes to ${m.title} in the project room`, "client", undefined, note);
          added += 1;
        }
      }
      if (keys.length) {
        setVersions(nextVersions);
        if (nextMs !== milestones) setMilestones(nextMs);
        setImportedReplies((current) => [...current, ...keys].slice(-400));
      }
      return added;
    },
    [projectId, versions, milestones, importedReplies, log],
  );

  const openRecord = useCallback((record: SavedProject) => {
    const project = normaliseProject(record);
    const meta = metaFor(project);
    writeJson(projectKey(project.id), project);
    const list = readJson<ProjectMeta[]>(LIST_KEY) ?? [];
    writeJson(LIST_KEY, [meta, ...list.filter((p) => p.id !== project.id)]);
    setProjects((current) => [meta, ...current.filter((p) => p.id !== project.id)]);
    applyProject(project);
    window.localStorage.setItem(CURRENT_KEY, project.id);
  }, []);

  /** Open the built-in sample project, fresh and complete. */
  const loadDemo = useCallback(() => {
    const demo = buildDemoProject();
    openRecord(demo);
    try {
      window.localStorage.setItem(DEMO_SEEDED_KEY, "1");
    } catch {
      /* ignore */
    }
    setPendingAnalyze(false);
  }, [openRecord]);

  const localRecords = useCallback((): SavedProject[] => {
    const list = readJson<ProjectMeta[]>(LIST_KEY) ?? [];
    return list
      .map((m) => readJson<SavedProject>(projectKey(m.id)))
      .filter((p): p is SavedProject => Boolean(p && typeof p.id === "string"));
  }, []);

  /* ---------------- scope changes ---------------- */

  const addScopeCheck = useCallback(
    (request: string, items: ScopeItem[], source: "ai" | "rules") => {
      const change: ScopeChange = {
        id: newRecordId("s"),
        at: new Date().toISOString(),
        request: request.slice(0, 5000),
        items,
        source,
        decision: "pending",
        decidedAt: null,
        version: null,
      };
      setChanges((current) => [change, ...current]);
      const extra = items.filter((i) => i.category === "new" || i.category === "change").length;
      log("scope-checked", `New client request checked against the agreement: ${extra} change(s) or new item(s) found`);
      return change;
    },
    [log],
  );

  const decideScopeChange = useCallback(
    (id: string, decision: "approved" | "rejected") => {
      const change = changes.find((c) => c.id === id);
      if (!change || change.decision !== "pending") return;
      const now = new Date().toISOString();
      if (decision === "rejected") {
        setChanges((current) => current.map((c) => (c.id === id ? { ...c, decision, decidedAt: now } : c)));
        log("scope-rejected", "Scope change not accepted. The agreement stays as it was.");
        return;
      }
      const last = versions[versions.length - 1];
      if (!last) return;
      const items = last.items.map((i) => ({ ...i }));
      const acceptedUpdates: Record<string, Acceptance> = {};
      let extraCount = items.filter((i) => i.id.startsWith("extra-")).length;
      for (const item of change.items) {
        if (item.category === "change" || item.category === "correction") {
          const target = items.find((i) => i.id === item.relatesTo);
          if (target) {
            log("scope-approved", `${target.name} changed`, "developer", target.answer, item.text);
            target.answer = item.text;
            target.how = `Changed by an approved scope change (${new Date(now).toLocaleDateString("en-IN")})`;
            target.quote = item.text;
            if (data?.points.some((p) => p.id === target.id)) {
              acceptedUpdates[target.id] = { answer: item.text, source: "client", at: now };
            }
          } else {
            extraCount += 1;
            items.push({ id: `extra-${extraCount}`, name: "Changed request", answer: item.text, how: "Added by an approved scope change", quote: item.text });
          }
        } else if (item.category === "new") {
          extraCount += 1;
          items.push({ id: `extra-${extraCount}`, name: "Additional work", answer: item.text, how: "Added by an approved scope change", quote: item.text });
        }
      }
      const version: AgreementVersion = {
        n: versions.length + 1,
        at: now,
        items,
        open: last.open,
        note: "Scope change approved",
        clientConfirmedAt: null,
        clientConfirmedBy: null,
        clientNote: null,
      };
      setVersions((current) => [...current, version]);
      if (Object.keys(acceptedUpdates).length) setAccepted((current) => ({ ...current, ...acceptedUpdates }));
      setChanges((current) => current.map((c) => (c.id === id ? { ...c, decision, decidedAt: now, version: version.n } : c)));
      const hours = change.items.reduce((sum, i) => sum + (i.hours || 0), 0);
      log("scope-approved", `Scope change approved: agreement version ${version.n} saved (about ${hours} extra hours)`);
    },
    [changes, versions, data, log],
  );

  /* ---------------- backup ---------------- */

  const exportBackup = useCallback(
    (ids?: string[]): BackupFile => {
      const all = (readJson<ProjectMeta[]>(LIST_KEY) ?? []).map((m) => m.id);
      const wanted = ids ?? all;
      const list: SavedProject[] = [];
      for (const id of wanted) {
        if (id === projectId && (message.trim() || data)) {
          list.push(currentRecord(new Date().toISOString()));
          continue;
        }
        const saved = readJson<SavedProject>(projectKey(id));
        if (saved) list.push(normaliseProject(saved));
      }
      return makeBackup(list);
    },
    [projectId, message, data, currentRecord],
  );

  const importBackup = useCallback((text: string): BackupImportResult => {
    const parsed = parseBackup(text);
    if (!parsed.ok) return { ok: false, error: parsed.error, imported: 0, skipped: 0, rejected: 0 };
    let imported = 0;
    let skipped = 0;
    const metas: ProjectMeta[] = [];
    for (const project of parsed.projects) {
      if (window.localStorage.getItem(projectKey(project.id)) !== null) {
        skipped += 1; // never overwrite a project that is already here
        continue;
      }
      const record: SavedProject = {
        ...project,
        events: [...(project.events ?? []), event("imported", "Project restored from a backup file")],
      };
      if (!writeJson(projectKey(project.id), record)) {
        setStorageError(true);
        break;
      }
      metas.push(metaFor(record));
      imported += 1;
    }
    setProjects((current) => {
      const next = [...metas, ...current.filter((p) => !metas.some((m) => m.id === p.id))];
      writeJson(LIST_KEY, next);
      return next;
    });
    return { ok: true, imported, skipped, rejected: parsed.rejected };
  }, []);

  const clearAgreement = useCallback(() => {
    setClientAnswers({});
    setAccepted({});
    setDisputes(null);
    setCommitments({});
    setDepStatus({});
    setQOverrides({});
    setQCustomState([]);
    setBriefDocState(null);
    setTasksState(null);
    setCustomReqsState([]);
    setMilestones([]);
    setTermsState(DEFAULT_TERMS);
    setLinkSentAt(null);
    setReplyAt(null);
  }, []);

  /* ---------------- future disputes ---------------- */

  const saveDisputes = useCallback(
    (set: DisputeSet) => {
      setDisputes(set);
      log(
        "disputes",
        set.items.length
          ? `Brief stress test: ${set.items.length} finding${set.items.length === 1 ? "" : "s"} (${set.source === "ai" ? "AI, quotes checked" : "rules"})`
          : "Brief stress test: not enough information to identify a meaningful risk",
        "system",
      );
    },
    [log],
  );

  /** Turn a predicted dispute into a question for the client, using the normal Ask flow. */
  const resolveDispute = useCallback(
    (id: string) => {
      const d = disputes?.items.find((x) => x.id === id);
      if (!d || !data) return;
      const now = new Date().toISOString();
      setDisputes((current) =>
        current ? { ...current, items: current.items.map((x) => (x.id === id ? { ...x, resolveAt: now } : x)) } : current,
      );
      setData({
        ...data,
        points: data.points.map((p) =>
          p.id === d.decisionId
            ? {
                ...p,
                question: d.question,
                readings: d.options.length ? d.options : p.readings,
                label: p.label === "Confirmed" ? "Unclear" : p.label,
                reason:
                  p.label === "Confirmed"
                    ? "Mentioned by the client, but the dispute check found it can be read in more than one way."
                    : p.reason,
              }
            : p,
        ),
      });
      setChosen((current) => {
        const next = { ...current };
        delete next[d.decisionId];
        return next;
      });
      setResults((current) => {
        const next = { ...current };
        delete next[d.decisionId];
        return next;
      });
      log("dispute-resolve", `${d.decisionName}: predicted dispute turned into a client question`, "developer", undefined, d.question);
    },
    [disputes, data, log],
  );

  const COMMIT_TEXT: Record<CommitmentState, string> = {
    accepted: "accepted by the builder",
    declined: "declined by the builder",
    renegotiate: "marked as needing renegotiation",
  };

  /** The builder's side only. The client's words and answers are never changed here. */
  const setCommitment = useCallback(
    (id: string, patch: Partial<Commitment>) => {
      const name = points.find((p) => p.id === id)?.name ?? id;
      const before = commitments[id];
      const next: Commitment = { ...before, ...patch, at: new Date().toISOString() };
      setCommitments((current) => ({ ...current, [id]: next }));
      if (patch.state !== undefined && patch.state !== before?.state) {
        log("commitment", `${name}: ${patch.state ? COMMIT_TEXT[patch.state] : "builder decision cleared"}`, "developer", before?.state ? COMMIT_TEXT[before.state] : undefined, next.proposal);
      } else if (patch.proposal !== undefined && patch.proposal !== before?.proposal) {
        log("commitment", `${name}: builder proposal updated`, "developer", before?.proposal, patch.proposal);
      } else if (patch.note !== undefined && patch.note !== before?.note) {
        log("commitment", `${name}: note ${patch.note ? "saved" : "removed"}`, "developer", before?.note, patch.note || undefined);
      }
    },
    [points, commitments, log],
  );

  const setDep = useCallback(
    (key: string, label: string, choice: DepChoice | null) => {
      setDepStatus((current) => {
        const next = { ...current };
        if (choice) next[key] = choice;
        else delete next[key];
        return next;
      });
      const text = { needed: "needed", "not-needed": "not needed", ask: "to ask the client" };
      log("dependency", `${label}: marked ${choice ? text[choice] : "undecided"}`, "developer");
    },
    [log],
  );

  const setQOverride = useCallback(
    (id: string, patch: QOverride, what: string) => {
      setQOverrides((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
      log("deliverable", what, "developer");
    },
    [log],
  );
  const setQCustom = useCallback(
    (next: ClientQ[], what: string) => {
      setQCustomState(next);
      log("deliverable", what, "developer");
    },
    [log],
  );
  const setBriefDoc = useCallback(
    (sections: BriefSection[] | null, what: string) => {
      setBriefDocState(sections ? { sections, editedAt: new Date().toISOString() } : null);
      log("deliverable", what, "developer");
    },
    [log],
  );
  const setTasks = useCallback(
    (next: Task[] | null, what?: string) => {
      setTasksState(next);
      if (what) log("deliverable", what, "developer");
    },
    [log],
  );

  const setCustomReqs = useCallback(
    (next: CustomReq[], what: string, from?: string, to?: string) => {
      setCustomReqsState(next);
      log("deliverable", what, "developer", from, to);
    },
    [log],
  );

  /* ---------------- payment plan and delivery ---------------- */

  const nameOfMilestone = (id: string) => milestones.find((m) => m.id === id)?.title ?? "Milestone";

  const setTerms = useCallback(
    (t: PaymentTerms) => {
      setTermsState(t);
      log("payment", `Payment terms: pay within ${t.payWithinDays} days of an invoice${t.note ? ` · ${t.note}` : ""}`, "developer");
    },
    [log],
  );

  const addMilestone = useCallback(
    (m: Pick<Milestone, "kind" | "title" | "description" | "amount" | "dueDate" | "reqIds"> & { fromChangeId?: string }) => {
      const full: Milestone = {
        ...m,
        id: newRecordId("m"),
        status: "planned",
        proof: [],
        changeRequests: [],
        payments: [],
        createdAt: new Date().toISOString(),
      };
      setMilestones((cur) => (m.kind === "advance" ? [full, ...cur] : [...cur, full]));
      log("milestone", `${m.kind === "advance" ? "Advance" : m.kind === "change" ? "Paid change" : "Milestone"} added: ${m.title} (${rupees(m.amount)})`, "developer");
    },
    [log],
  );

  const updateMilestone = useCallback(
    (id: string, patch: Partial<Pick<Milestone, "title" | "description" | "amount" | "dueDate" | "reqIds">>) => {
      const before = milestones.find((m) => m.id === id);
      if (!before) return;
      setMilestones((cur) => cur.map((m) => (m.id === id ? { ...m, ...patch } : m)));
      const from = patch.amount !== undefined && patch.amount !== before.amount ? rupees(before.amount) : undefined;
      const to = patch.amount !== undefined && patch.amount !== before.amount ? rupees(patch.amount) : undefined;
      log("milestone", `Milestone edited: ${patch.title ?? before.title}`, "developer", from, to);
    },
    [milestones, log],
  );

  const removeMilestone = useCallback(
    (id: string) => {
      const title = nameOfMilestone(id);
      setMilestones((cur) => cur.filter((m) => m.id !== id));
      log("milestone", `Milestone removed: ${title}`, "developer");
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [milestones, log],
  );

  const moveMilestone = useCallback((id: string, dir: -1 | 1) => {
    setMilestones((cur) => {
      const i = cur.findIndex((m) => m.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= cur.length) return cur;
      const next = cur.slice();
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }, []);

  const setWorkStatus = useCallback(
    (id: string, status: WorkStatus) => {
      const before = milestones.find((m) => m.id === id);
      if (!before || before.status === status) return;
      setMilestones((cur) => cur.map((m) => (m.id === id ? { ...m, status } : m)));
      log("milestone", `${before.title}: ${WORK_LABEL[status].toLowerCase()}`, "developer", WORK_LABEL[before.status], WORK_LABEL[status]);
    },
    [milestones, log],
  );

  const addProof = useCallback(
    (id: string, proof: { link?: string; note: string }) => {
      const at = new Date().toISOString();
      const before = milestones.find((m) => m.id === id);
      if (!before) return;
      setMilestones((cur) =>
        cur.map((m) =>
          m.id === id
            ? { ...m, proof: [...m.proof, { at, link: proof.link || undefined, note: proof.note }], status: m.status === "approved" ? m.status : "delivered" }
            : m,
        ),
      );
      log("milestone", `${before.title}: delivery proof added`, "developer", undefined, proof.link || proof.note);
    },
    [milestones, log],
  );

  const recordApproval = useCallback(
    (id: string, by: string, note: string) => {
      const before = milestones.find((m) => m.id === id);
      if (!before) return;
      const at = new Date().toISOString();
      setMilestones((cur) =>
        cur.map((m) => (m.id === id ? { ...m, status: "approved", approval: { at, by: by || "Client", note, how: "recorded" } } : m)),
      );
      log("approval", `${before.title}: approval recorded by the freelancer (${by || "Client"})`, "developer", undefined, note);
    },
    [milestones, log],
  );

  const createApprovalLink = useCallback(
    async (id: string) => {
      const m = milestones.find((x) => x.id === id);
      if (!m) return null;
      const linkId = newRecordId("k");
      const now = new Date();
      const expiresAt = new Date(now.getTime() + LINK_DAYS * 86_400_000).toISOString();
      const payload: ApprovalLinkPayload = {
        v: 1,
        t: "apl",
        p: projectId,
        k: linkId,
        x: expiresAt,
        n: projectName.slice(0, 90),
        d: developerName.trim().slice(0, 60) || undefined,
        m: {
          i: m.id,
          t: m.title.slice(0, 120),
          ds: m.description.slice(0, 600),
          a: m.amount,
          proof: m.proof.slice(-5).map((p) => ({ l: p.link, n: p.note.slice(0, 300), at: p.at })),
        },
      };
      const code = await encodePayload(payload);
      setLinks((cur) => [...cur, { id: linkId, kind: "approval", createdAt: now.toISOString(), expiresAt, revokedAt: null, milestoneId: id }]);
      log("link", `${m.title}: approval link sent to the client`);
      return `${window.location.origin}/approve#${code}`;
    },
    [milestones, projectId, projectName, developerName, log],
  );

  const importApproval = useCallback(
    (reply: ApprovalReplyPayload): ApprovalResult => {
      if (reply.p !== projectId) return { ok: false, reason: "other-project" };
      const check = checkLink(reply.k, "approval", reply.at);
      if (!check.ok) return { ok: false, reason: check.reason === "unknown-link" ? "revoked" : check.reason };
      if (check.link && check.link.milestoneId !== reply.i) return { ok: false, reason: "revoked" };
      const m = milestones.find((x) => x.id === reply.i);
      if (!m) return { ok: false, reason: "unknown-milestone" };
      if (m.status === "approved") return { ok: false, reason: "duplicate", title: m.title };
      if (m.status !== "delivered" && m.status !== "changes-requested") return { ok: false, reason: "not-delivered", title: m.title };
      const who = reply.c ? String(reply.c).slice(0, 80) : "Client";
      const note = reply.note ? String(reply.note).slice(0, 1000) : undefined;
      if (reply.r === "approve") {
        setMilestones((cur) =>
          cur.map((x) => (x.id === m.id ? { ...x, status: "approved", approval: { at: reply.at, by: who, note, how: "link" } } : x)),
        );
        log("approval", `${who} approved ${m.title}`, "client", WORK_LABEL[m.status], WORK_LABEL.approved);
      } else {
        setMilestones((cur) =>
          cur.map((x) =>
            x.id === m.id
              ? { ...x, status: "changes-requested", changeRequests: [...x.changeRequests, { at: reply.at, by: who, note: note ?? "" }] }
              : x,
          ),
        );
        log("approval", `${who} asked for changes to ${m.title}`, "client", undefined, note);
      }
      if (reply.c) setClientName(who);
      return { ok: true, response: reply.r, title: m.title };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projectId, milestones, links, log],
  );

  const markInvoiced = useCallback(
    (id: string, number: string, date: string) => {
      const before = milestones.find((m) => m.id === id);
      if (!before) return;
      const at = date || localDay();
      setMilestones((cur) => cur.map((m) => (m.id === id ? { ...m, invoice: { number: number.trim() || "—", at } } : m)));
      log("payment", `${before.title}: invoiced ${rupees(before.amount)}${number ? ` (invoice ${number})` : ""}`, "developer");
    },
    [milestones, log],
  );

  const recordPayment = useCallback(
    (id: string, payment: PaymentRecord) => {
      const before = milestones.find((m) => m.id === id);
      if (!before || !(payment.amount > 0)) return;
      setMilestones((cur) => cur.map((m) => (m.id === id ? { ...m, payments: [...m.payments, payment] } : m)));
      const total = paidOf(before) + payment.amount;
      log(
        "payment",
        `${before.title}: ${rupees(payment.amount)} received${payment.reference ? ` (ref ${payment.reference})` : ""}`,
        "developer",
        rupees(paidOf(before)),
        `${rupees(total)} of ${rupees(before.amount)} paid`,
      );
    },
    [milestones, log],
  );

  /** Edit, dismiss, reopen or mark a finding resolved. History keeps every step; nothing is deleted. */
  const updateDispute = useCallback(
    (id: string, patch: Partial<Dispute>, action: "edit" | "dismiss" | "reopen" | "resolve") => {
      const d = disputes?.items.find((x) => x.id === id);
      if (!d) return;
      const now = new Date().toISOString();
      const extra: Partial<Dispute> =
        action === "edit"
          ? { editedAt: now }
          : action === "dismiss"
            ? { dismissedAt: now }
            : action === "resolve"
              ? { resolvedAt: now }
              : { dismissedAt: undefined, resolvedAt: undefined, resolvedNote: undefined };
      setDisputes((current) =>
        current ? { ...current, items: current.items.map((x) => (x.id === id ? { ...x, ...patch, ...extra } : x)) } : current,
      );
      const label = `Stress test "${d.title}"`;
      if (action === "edit") log("dispute-resolve", `${label} edited`, "developer");
      if (action === "dismiss") log("dispute-resolve", `${label} dismissed as not relevant`, "developer");
      if (action === "reopen") log("dispute-resolve", `${label} reopened`, "developer");
      if (action === "resolve") log("dispute-resolve", `${label} marked resolved by the developer`, "developer", undefined, patch.resolvedNote);
    },
    [disputes, log],
  );

  const requestAnalyze = useCallback(() => setPendingAnalyze(true), []);
  const clearPending = useCallback(() => setPendingAnalyze(false), []);

  const value: ProjectContextValue = {
    hydrated,
    projectId,
    projects,
    storageError,
    isDemo: projectId === DEMO_ID,
    newProject,
    loadDemo,
    openProject,
    deleteProject,
    setProjectClosed,
    setProjectArchived,
    closedAt,
    archivedAt,
    createdAt,
    message,
    setMessage,
    data,
    setData,
    chosen,
    setChosen,
    replies,
    setReplies,
    results,
    setResults,
    checked,
    setChecked,
    clientAnswers,
    accepted,
    acceptAnswer,
    undoAccept,
    developerName,
    setDeveloperName,
    clientName,
    linkSentAt,
    replyAt,
    links,
    createQuestionLink,
    revokeLink,
    importReply,
    versions,
    confirmAgreement,
    createAgreementLink,
    importConfirmation,
    room,
    shareToRoom,
    applyRoomAnswers,
    applyRoomConfirmations,
    currentRecord,
    openRecord,
    localRecords,
    changes,
    addScopeCheck,
    disputes,
    saveDisputes,
    resolveDispute,
    updateDispute,
    commitments,
    setCommitment,
    depStatus,
    setDep,
    qOverrides,
    setQOverride,
    qCustom,
    setQCustom,
    briefDoc,
    setBriefDoc,
    tasks,
    setTasks,
    customReqs,
    setCustomReqs,
    milestones,
    terms,
    setTerms,
    addMilestone,
    updateMilestone,
    removeMilestone,
    moveMilestone,
    setWorkStatus,
    addProof,
    recordApproval,
    createApprovalLink,
    importApproval,
    markInvoiced,
    recordPayment,
    decideScopeChange,
    events,
    exportBackup,
    importBackup,
    clearAgreement,
    compareOne,
    pendingAnalyze,
    requestAnalyze,
    clearPending,
    points,
    agreedPoints,
    brief,
    counts,
    projectName,
    lockedCount,
    stage,
    resetProject,
  };

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProject() {
  const context = useContext(ProjectContext);
  if (!context) throw new Error("useProject must be used inside ProjectProvider");
  return context;
}
