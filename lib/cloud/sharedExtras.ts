/** What the client may see of the payment plan and milestones in the shared project room. */
import { paidOf, type Milestone } from "@/lib/delivery";
import type { AgreementVersion } from "@/lib/records";
import type { SharedMilestone, SharedVersion } from "./api";

export function sharedPayPlan(v: AgreementVersion): SharedVersion["pay"] {
  if (!v.payment) return null;
  return {
    total: v.payment.total,
    days: v.payment.payWithinDays,
    ms: v.payment.milestones.map((m) => ({ t: m.title, a: m.amount, d: m.due, k: m.kind })),
  };
}

/** Only titles, amounts, status, delivery proof and paid totals: no invoices' internal notes, no private references. */
export function sharedMilestones(p: { milestones: Milestone[] }): SharedMilestone[] {
  return p.milestones.map((m) => ({
    id: m.id,
    title: m.title.slice(0, 120),
    description: m.description.slice(0, 600),
    amount: m.amount,
    status: m.kind === "advance" ? "advance" : m.status,
    proof: m.proof.slice(-5).map((pr) => ({ at: pr.at, link: pr.link, note: pr.note.slice(0, 300) })),
    paid: paidOf(m),
  }));
}
