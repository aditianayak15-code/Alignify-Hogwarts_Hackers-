import { normaliseDocs, normaliseEdits, type BriefEdits, type PlanDoc } from "./docs";
import { z } from "zod";
import type { BriefSection, ClientQ, QOverride, Task } from "./deliverables";
import type { Milestone, PaymentTerms } from "./delivery";
import type { DisputeSet } from "./disputes";
import type { AgreementVersion, HistoryEvent, ScopeChange, ShareLink } from "./records";
import type { AnalyzeResponse, CompareResponse } from "./types";

/* Everything a project keeps. Saved in the browser (localStorage). */

export interface ClientAnswer {
  /** Index of the option the client picked, or -1 for their own words. */
  option: number;
  text: string;
  undecided: boolean;
  at: string;
}

export interface Acceptance {
  answer: string;
  source: "client" | "match";
  at: string;
}

export interface SavedProject {
  id: string;
  createdAt: string;
  updatedAt: string;
  message: string;
  data: AnalyzeResponse | null;
  chosen: Record<string, number>;
  replies: Record<string, string>;
  results: Record<string, CompareResponse>;
  checked: Record<string, boolean>;
  clientAnswers: Record<string, ClientAnswer>;
  accepted: Record<string, Acceptance>;
  developerName: string;
  clientName: string;
  linkSentAt: string | null;
  replyAt: string | null;
  closedAt?: string | null;
  archivedAt?: string | null;
  events?: HistoryEvent[];
  links?: ShareLink[];
  versions?: AgreementVersion[];
  changes?: ScopeChange[];
  /** Replies already imported (link id + time), so the same reply is never counted twice. */
  importedReplies?: string[];
  /** Predicted future disputes for the current review. */
  disputes?: DisputeSet | null;
  /** The builder's own commitment per requirement, kept apart from what the client asked for. */
  commitments?: Record<string, Commitment>;
  /** Decisions on suggested dependent features: needed, not needed or ask the client. */
  depStatus?: Record<string, DepChoice>;
  /** Edits to generated client questions, and questions the developer added. */
  qOverrides?: Record<string, QOverride>;
  qCustom?: ClientQ[];
  /** The brief once the developer edits it; null means it follows the project live. */
  briefDoc?: { sections: BriefSection[]; editedAt: string } | null;
  /** The checklist once created; null means not created yet. */
  tasks?: Task[] | null;
  /** Requirements the developer added. Never treated as the client's words. */
  customReqs?: CustomReq[];
  /** Payment plan and delivery: milestones with proof, approval and payments (tracking only). */
  milestones?: Milestone[];
  terms?: PaymentTerms;
  /** The developer's own documents and instructions attached to the plan. */
  planDocs?: PlanDoc[];
  /** The developer's edits to the final brief (wording, extra sections). */
  briefEdits?: BriefEdits | null;
}

export interface CustomReq {
  id: string;
  title: string;
  description: string;
  /** The builder's proposal; only "agreed" once the client confirms it outside the original message. */
  status: "proposed" | "client-agreed" | "dropped";
  at: string;
}

export type CommitmentState = "accepted" | "declined" | "renegotiate";
export interface Commitment {
  state?: CommitmentState;
  /** What the builder proposes to deliver for this requirement. */
  proposal?: string;
  note?: string;
  at: string;
}
export type DepChoice = "needed" | "not-needed" | "ask";

export interface ProjectMeta {
  id: string;
  name: string;
  createdAt?: string;
  updatedAt: string;
  confirmed: number;
  total: number;
  stage: string;
  closedAt?: string | null;
  archivedAt?: string | null;
}

export const PREFIX = "alignify.v1";
export const LIST_KEY = `${PREFIX}.projects`;
export const CURRENT_KEY = `${PREFIX}.current`;
export const projectKey = (id: string) => `${PREFIX}.project.${id}`;

export function readJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    /* Damaged data: treat as missing rather than crashing the app. */
    return null;
  }
}

/** Returns false when the browser refused to save (storage full or blocked). */
export function writeJson(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Fill in fields that older saved projects do not have yet. */
export function normaliseProject(p: SavedProject): SavedProject {
  return {
    ...p,
    message: p.message ?? "",
    data: p.data ?? null,
    chosen: p.chosen ?? {},
    replies: p.replies ?? {},
    results: p.results ?? {},
    checked: p.checked ?? {},
    clientAnswers: p.clientAnswers ?? {},
    accepted: p.accepted ?? {},
    developerName: p.developerName ?? "",
    clientName: p.clientName ?? "",
    linkSentAt: p.linkSentAt ?? null,
    replyAt: p.replyAt ?? null,
    closedAt: p.closedAt ?? null,
    archivedAt: p.archivedAt ?? null,
    events: Array.isArray(p.events) ? p.events : [],
    links: Array.isArray(p.links) ? p.links : [],
    versions: Array.isArray(p.versions) ? p.versions : [],
    changes: Array.isArray(p.changes) ? p.changes : [],
    importedReplies: Array.isArray(p.importedReplies) ? p.importedReplies : [],
    disputes: p.disputes && Array.isArray(p.disputes.items) ? p.disputes : null,
    commitments: p.commitments && typeof p.commitments === "object" ? p.commitments : {},
    depStatus: p.depStatus && typeof p.depStatus === "object" ? p.depStatus : {},
    qOverrides: p.qOverrides && typeof p.qOverrides === "object" ? p.qOverrides : {},
    qCustom: Array.isArray(p.qCustom) ? p.qCustom : [],
    briefDoc: p.briefDoc && Array.isArray(p.briefDoc.sections) ? p.briefDoc : null,
    tasks: Array.isArray(p.tasks) ? p.tasks : null,
    customReqs: Array.isArray(p.customReqs) ? p.customReqs : [],
    milestones: Array.isArray(p.milestones)
      ? p.milestones.map((m) => ({ ...m, proof: m.proof ?? [], changeRequests: m.changeRequests ?? [], payments: m.payments ?? [], reqIds: m.reqIds ?? [] }))
      : [],
    terms: p.terms && typeof p.terms.payWithinDays === "number" ? p.terms : undefined,
    planDocs: normaliseDocs(p.planDocs),
    briefEdits: normaliseEdits(p.briefEdits),
  };
}

/* ------------------------------------------------------------------ */
/* Backup files                                                        */
/* ------------------------------------------------------------------ */

export const BACKUP_FORMAT = 1;

export interface BackupFile {
  app: "alignify";
  format: number;
  exportedAt: string;
  projects: SavedProject[];
}

const PointSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    label: z.enum(["Confirmed", "Unclear", "Missing"]),
    quotes: z.array(z.object({ text: z.string() }).passthrough()),
    readings: z.array(z.string()),
  })
  .passthrough();

const ProjectSchema = z
  .object({
    id: z.string().min(3).max(80),
    createdAt: z.string(),
    updatedAt: z.string(),
    message: z.string().max(20_000),
    data: z
      .object({ message: z.string(), points: z.array(PointSchema).max(40) })
      .passthrough()
      .nullable(),
  })
  .passthrough();

const BackupSchema = z.object({
  app: z.literal("alignify"),
  format: z.number().int().min(1).max(BACKUP_FORMAT),
  exportedAt: z.string(),
  projects: z.array(z.unknown()).max(500),
});

export function makeBackup(projects: SavedProject[]): BackupFile {
  return { app: "alignify", format: BACKUP_FORMAT, exportedAt: new Date().toISOString(), projects };
}

export interface ParsedBackup {
  ok: boolean;
  error?: string;
  projects: SavedProject[];
  /** Projects in the file that were damaged and left out. */
  rejected: number;
}

/** Check a backup file before anything is imported. Damaged projects are skipped, never half-loaded. */
export function parseBackup(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "This file is not a valid backup (it is not JSON).", projects: [], rejected: 0 };
  }
  const outer = BackupSchema.safeParse(raw);
  if (!outer.success) {
    return { ok: false, error: "This is not an Alignify backup file, or it is from a newer version.", projects: [], rejected: 0 };
  }
  const projects: SavedProject[] = [];
  let rejected = 0;
  for (const item of outer.data.projects) {
    const parsed = ProjectSchema.safeParse(item);
    if (parsed.success) projects.push(normaliseProject(parsed.data as unknown as SavedProject));
    else rejected += 1;
  }
  return { ok: true, projects, rejected };
}
