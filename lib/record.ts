/** The final project record as Markdown: from the original request to the last payment. */
import { reqId } from "./decisions";
import { localDay, PAY_LABEL, payStateOf, paidOf, rupees, summarise, WORK_LABEL, type Milestone, type PaymentTerms } from "./delivery";
import type { AgreementVersion, HistoryEvent, ScopeChange } from "./records";
import type { Point } from "./types";

const d = (iso?: string | null) => (!iso ? "—" : iso.length === 10 ? iso : localDay(Date.parse(iso)));

export function recordMarkdown(r: {
  projectName: string;
  createdAt: string;
  closedAt: string | null;
  message: string;
  points: Point[];
  versions: AgreementVersion[];
  milestones: Milestone[];
  terms: PaymentTerms;
  changes: ScopeChange[];
  events: HistoryEvent[];
}): string {
  const out: string[] = [];
  const money = summarise(r.milestones, r.terms);
  out.push(`# Project record: ${r.projectName}`, "");
  out.push(`Started ${d(r.createdAt)} · ${r.closedAt ? `completed ${d(r.closedAt)}` : "in progress"}`, "");
  out.push(
    `Committed ${rupees(money.committed)} · approved ${rupees(money.approved)} · paid ${rupees(money.paid)} · outstanding ${rupees(money.outstanding)}${money.overdue ? ` · overdue ${rupees(money.overdue)}` : ""}`,
    "",
  );
  out.push("## 1. Original request (unchanged)", "", "> " + r.message.split("\n").join("\n> "), "");
  out.push("## 2. Requirements found", "");
  for (const p of r.points) out.push(`- ${reqId(p.id)} ${p.name} [${p.label}]${p.quotes[0] ? `: "${p.quotes[0].text}"` : ": not mentioned"}`);
  out.push("", "## 3. Agreement versions", "");
  if (r.versions.length === 0) out.push("No agreement version saved.");
  for (const v of r.versions) {
    out.push(
      `- Version ${v.n} (${d(v.at)}): ${v.items.length} agreed, ${v.open.length} open${v.payment ? `, payment plan ${rupees(v.payment.total)}` : ""}. ${
        v.clientConfirmedAt ? `Confirmed by ${v.clientConfirmedBy || "the client"} on ${d(v.clientConfirmedAt)}.` : "Not confirmed by the client."
      }`,
    );
  }
  out.push("", `## 4. Milestones and payments (pay within ${r.terms.payWithinDays} days of invoice)`, "");
  if (r.milestones.length === 0) out.push("No milestones.");
  for (const m of r.milestones) {
    out.push(`### ${m.title} · ${rupees(m.amount)} · ${PAY_LABEL[payStateOf(m, r.terms)]}`);
    if (m.kind !== "advance") out.push(`Status: ${WORK_LABEL[m.status]}`);
    for (const p of m.proof) out.push(`- Delivered ${d(p.at)}: ${p.note}${p.link ? ` (${p.link})` : ""}`);
    for (const c of m.changeRequests) out.push(`- Changes requested by ${c.by} on ${d(c.at)}: "${c.note}"`);
    if (m.approval)
      out.push(`- Approved by ${m.approval.by} on ${d(m.approval.at)} (${m.approval.how === "link" ? "client's approval link" : "recorded by the freelancer"})${m.approval.note ? `: "${m.approval.note}"` : ""}`);
    if (m.invoice) out.push(`- Invoice ${m.invoice.number} on ${d(m.invoice.at)}`);
    for (const p of m.payments) out.push(`- Paid ${rupees(p.amount)} on ${d(p.at)}${p.reference ? `, ref ${p.reference}` : ""}`);
    if (m.payments.length) out.push(`- Total paid ${rupees(paidOf(m))} of ${rupees(m.amount)}`);
    out.push("");
  }
  out.push("## 5. Scope changes", "");
  if (r.changes.length === 0) out.push("No scope changes.");
  for (const c of r.changes) out.push(`- ${d(c.at)}: "${c.request.slice(0, 200)}": ${c.decision}${c.version ? ` (agreement version ${c.version})` : ""}`);
  out.push("", "## 6. Full history", "");
  for (const e of [...r.events].sort((a, b) => a.at.localeCompare(b.at))) {
    out.push(`- ${e.at.slice(0, 16).replace("T", " ")} · ${e.who} · ${e.text}${e.from || e.to ? ` (${e.from ?? "—"} → ${e.to ?? "—"})` : ""}`);
  }
  out.push("", "---", "Recorded with Alignify. Payments are tracked here, not processed.");
  return out.join("\n");
}
