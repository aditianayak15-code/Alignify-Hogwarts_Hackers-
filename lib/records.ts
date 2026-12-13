import type { PaymentSnapshot } from "./delivery";
/**
 * Records kept with each project: history events, shared links, agreed versions
 * and scope changes. They are only ever appended to; old entries are never rewritten.
 */

export type Actor = "developer" | "client" | "system";

export type EventType =
  | "created"
  | "brief"
  | "link"
  | "link-revoked"
  | "reply"
  | "signoff"
  | "signoff-undone"
  | "agreement"
  | "document"
  | "client-confirmed"
  | "scope-checked"
  | "scope-approved"
  | "scope-rejected"
  | "closed"
  | "reopened"
  | "archived"
  | "restored"
  | "imported"
  | "disputes"
  | "dispute-resolve"
  | "dispute-prevented"
  | "commitment"
  | "dependency"
  | "deliverable"
  | "milestone"
  | "payment"
  | "approval";

export interface HistoryEvent {
  id: string;
  type: EventType;
  at: string;
  who: Actor;
  text: string;
  /** The value before the change, where there is one. */
  from?: string;
  /** The value after the change, where there is one. */
  to?: string;
}

export interface ShareLink {
  id: string;
  kind: "questions" | "agreement" | "approval";
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  /** Decision ids the link asks about (questions links). */
  questionIds?: string[];
  /** Agreement version the link shows (agreement links). */
  version?: number;
  /** Milestone the link asks the client to approve (approval links). */
  milestoneId?: string;
}

export interface AgreementItem {
  /** Decision id, or "extra-…" for work added by an approved scope change. */
  id: string;
  name: string;
  answer: string;
  how: string;
  quote?: string;
}

export interface AgreementVersion {
  n: number;
  at: string;
  items: AgreementItem[];
  open: Array<{ id: string; name: string; question: string }>;
  /** Why this version was made, for example "Scope change approved". */
  note: string;
  clientConfirmedAt?: string | null;
  clientConfirmedBy?: string | null;
  clientNote?: string | null;
  /** Payment plan included in this version, if any (tracking only). */
  payment?: PaymentSnapshot | null;
}

export type ScopeCategory = "included" | "clarification" | "correction" | "change" | "new";

export interface ScopeItem {
  /** Exact words from the new request. */
  text: string;
  category: ScopeCategory;
  /** The agreed item it relates to, if any. */
  relatesTo: string | null;
  /** What the agreement says about it, if anything. */
  agreedText: string | null;
  reason: string;
  /** Extra hours this would add (0 when nothing changes). */
  hours: number;
}

export interface ScopeChange {
  id: string;
  at: string;
  request: string;
  items: ScopeItem[];
  source: "ai" | "rules";
  decision: "pending" | "approved" | "rejected";
  decidedAt: string | null;
  /** Agreement version created when it was approved. */
  version: number | null;
}

export const SCOPE_LABEL: Record<ScopeCategory, string> = {
  included: "Already agreed",
  clarification: "Clarification",
  correction: "Correction",
  change: "Change to agreed work",
  new: "New work",
};

export function newRecordId(prefix: string) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/* ------------------------------------------------------------------ */
/* Status and lifecycle                                                */
/* ------------------------------------------------------------------ */

export type ProjectStatus = "Open" | "Closed" | "Archived";

export function statusOf(p: { closedAt?: string | null; archivedAt?: string | null }): ProjectStatus {
  if (p.archivedAt) return "Archived";
  if (p.closedAt) return "Closed";
  return "Open";
}

export const LIFECYCLE = [
  "New request",
  "Brief created",
  "Clarification",
  "Agreement",
  "Active project",
  "Completed",
] as const;

export type LifecycleStage = (typeof LIFECYCLE)[number];

/**
 * Where a project is in its life. Completion is only ever set by the developer
 * closing the project, never by a client reply.
 */
export function lifecycleOf(p: {
  hasMessage: boolean;
  hasReview: boolean;
  linkSent: boolean;
  replyAt: string | null;
  versions: number;
  closedAt: string | null | undefined;
}): LifecycleStage {
  if (p.closedAt) return "Completed";
  if (p.versions > 0) return "Active project";
  if (p.replyAt) return "Agreement";
  if (p.linkSent) return "Clarification";
  if (p.hasReview) return "Brief created";
  return "New request";
}

/* ------------------------------------------------------------------ */
/* Simple impact estimate for scope changes                             */
/* ------------------------------------------------------------------ */

/** Default extra hours by category, used when the AI gives none. */
export const DEFAULT_HOURS: Record<ScopeCategory, number> = {
  included: 0,
  clarification: 0,
  correction: 2,
  change: 6,
  new: 12,
};
