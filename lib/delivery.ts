/**
 * Payment commitment, milestones, delivery proof, client approval and payment tracking.
 * Tracking only: no money moves through Alignify. Amounts are in rupees.
 */

export type MilestoneKind = "advance" | "work" | "change";
export type WorkStatus = "planned" | "in-progress" | "delivered" | "changes-requested" | "approved";
export type PayState = "not-due" | "due" | "invoiced" | "overdue" | "part-paid" | "paid";

export interface DeliveryProof {
  at: string;
  link?: string;
  note: string;
}

export interface Approval {
  at: string;
  by: string;
  note?: string;
  /**
   * "room" = the client approved while signed in to the shared project room;
   * "link" = through their approval link; "recorded" = approval given elsewhere, noted by the freelancer.
   */
  how: "room" | "link" | "recorded";
}

export interface ChangeRequest {
  at: string;
  by: string;
  note: string;
}

export interface PaymentRecord {
  at: string;
  amount: number;
  reference: string;
  note?: string;
}

export interface Milestone {
  id: string;
  kind: MilestoneKind;
  title: string;
  description: string;
  amount: number;
  /** For an advance: when it must be paid. For work: the planned delivery date. */
  dueDate: string | null;
  reqIds: string[];
  /** Scope change this milestone pays for. */
  fromChangeId?: string;
  status: WorkStatus;
  proof: DeliveryProof[];
  approval?: Approval;
  changeRequests: ChangeRequest[];
  invoice?: { number: string; at: string };
  payments: PaymentRecord[];
  createdAt: string;
}

export interface PaymentTerms {
  /** Days the client has to pay after an invoice. */
  payWithinDays: number;
  note: string;
}

export const DEFAULT_TERMS: PaymentTerms = { payWithinDays: 7, note: "" };

/** The payment plan as the client confirms it inside an agreement version. */
export interface PaymentSnapshot {
  total: number;
  payWithinDays: number;
  note: string;
  milestones: Array<{ id: string; title: string; amount: number; due: string | null; kind: MilestoneKind }>;
}

export const WORK_LABEL: Record<WorkStatus, string> = {
  planned: "Planned",
  "in-progress": "In progress",
  delivered: "Delivered, waiting for approval",
  "changes-requested": "Changes requested",
  approved: "Approved by client",
};

export const PAY_LABEL: Record<PayState, string> = {
  "not-due": "Not due yet",
  due: "Ready to invoice",
  invoiced: "Invoiced",
  overdue: "Overdue",
  "part-paid": "Part paid",
  paid: "Paid",
};

export function paidOf(m: Milestone): number {
  return m.payments.reduce((s, p) => s + (Number.isFinite(p.amount) ? p.amount : 0), 0);
}

/** A calendar day (YYYY-MM-DD) in the user's own time zone, not UTC: after midnight in India, UTC is still on yesterday. */
export function localDay(t: number = Date.now()): string {
  const d = new Date(t);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** When an invoice for this milestone must be paid by. */
export function payByOf(m: Milestone, terms: PaymentTerms): string | null {
  if (m.kind === "advance") return m.dueDate;
  if (!m.invoice) return null;
  const t = Date.parse(m.invoice.at);
  if (!Number.isFinite(t)) return null;
  return new Date(t + terms.payWithinDays * 86_400_000).toISOString().slice(0, 10);
}

/** Where a milestone's money stands. An advance is due from the start; work is due once the client approves it. */
export function payStateOf(m: Milestone, terms: PaymentTerms, now = Date.now()): PayState {
  const paid = paidOf(m);
  if (m.amount > 0 && paid >= m.amount) return "paid";
  if (paid > 0) return "part-paid";
  const payBy = payByOf(m, terms);
  const late = payBy ? localDay(now) > payBy : false;
  if (m.invoice) return late ? "overdue" : "invoiced";
  if (m.kind === "advance") return late ? "overdue" : "due";
  return m.status === "approved" ? "due" : "not-due";
}

export interface MoneySummary {
  committed: number;
  approved: number;
  invoiced: number;
  paid: number;
  outstanding: number;
  overdue: number;
}

export function summarise(ms: Milestone[], terms: PaymentTerms, now = Date.now()): MoneySummary {
  const s: MoneySummary = { committed: 0, approved: 0, invoiced: 0, paid: 0, outstanding: 0, overdue: 0 };
  for (const m of ms) {
    s.committed += m.amount;
    const paid = paidOf(m);
    s.paid += paid;
    const state = payStateOf(m, terms, now);
    const owed = Math.max(0, m.amount - paid);
    if (m.status === "approved" || m.kind === "advance") s.approved += m.amount;
    if (m.invoice) s.invoiced += m.amount;
    if (state === "due" || state === "invoiced" || state === "overdue" || state === "part-paid") s.outstanding += owed;
    if (state === "overdue") s.overdue += owed;
  }
  return s;
}

export function snapshotOf(ms: Milestone[], terms: PaymentTerms): PaymentSnapshot {
  return {
    total: ms.reduce((s, m) => s + m.amount, 0),
    payWithinDays: terms.payWithinDays,
    note: terms.note,
    milestones: ms.map((m) => ({ id: m.id, title: m.title, amount: m.amount, due: m.dueDate, kind: m.kind })),
  };
}

/** Did the client confirm exactly this payment plan? Any change to amounts, titles or dates needs a new confirmation. */
export function sameSnapshot(a: PaymentSnapshot | undefined | null, b: PaymentSnapshot): boolean {
  if (!a) return false;
  if (a.total !== b.total || a.payWithinDays !== b.payWithinDays || a.milestones.length !== b.milestones.length) return false;
  return a.milestones.every((m, i) => {
    const o = b.milestones[i];
    return m.id === o.id && m.title === o.title && m.amount === o.amount && (m.due ?? null) === (o.due ?? null);
  });
}

export type CommitmentState =
  | { state: "none" }
  | { state: "unconfirmed"; version: number | null }
  | { state: "changed"; version: number }
  | { state: "confirmed"; version: number; at: string; by: string };

/** Is there a payment plan the client has confirmed, and is it still the current one? */
export function commitmentOf(
  ms: Milestone[],
  terms: PaymentTerms,
  versions: Array<{ n: number; payment?: PaymentSnapshot | null; clientConfirmedAt?: string | null; clientConfirmedBy?: string | null }>,
): CommitmentState {
  if (ms.length === 0) return { state: "none" };
  const now = snapshotOf(ms, terms);
  const confirmed = [...versions].reverse().find((v) => v.payment && v.clientConfirmedAt);
  const latestWithPay = [...versions].reverse().find((v) => v.payment);
  if (confirmed && sameSnapshot(confirmed.payment, now)) {
    return { state: "confirmed", version: confirmed.n, at: confirmed.clientConfirmedAt!, by: confirmed.clientConfirmedBy || "Client" };
  }
  if (confirmed) return { state: "changed", version: confirmed.n };
  return { state: "unconfirmed", version: latestWithPay?.n ?? null };
}

export function rupees(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

export function isSafeLink(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export const HOW_LABEL: Record<Approval["how"], string> = {
  room: "in the project room, signed in",
  link: "through their approval link",
  recorded: "recorded by the freelancer",
};
