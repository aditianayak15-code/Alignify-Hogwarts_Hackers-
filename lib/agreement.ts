import { SCOPE_LABEL, type AgreementVersion, type HistoryEvent, type ScopeChange } from "./records";

function day(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString("en-IN", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** A fingerprint of what is agreed, to tell whether the live brief differs from a saved version. */
export function agreementSignature(items: Array<{ id: string; answer: string }>): string {
  return items
    .map((i) => `${i.id}=${i.answer.trim().toLowerCase()}`)
    .sort()
    .join("|");
}

/** A readable snapshot of one agreed version, safe to share with the client (no private developer notes). */
export function agreementMarkdown(options: {
  projectName: string;
  version: AgreementVersion;
  developerName?: string;
  clientName?: string;
  changes?: ScopeChange[];
  events?: HistoryEvent[];
}): string {
  const { projectName, version, developerName, clientName, changes = [], events = [] } = options;
  const lines: string[] = [];
  lines.push(`# Project agreement: ${projectName}`);
  lines.push("");
  lines.push(`Version ${version.n} · saved ${day(version.at)} · ${version.note}`);
  if (developerName) lines.push(`Developer: ${developerName}`);
  if (clientName || version.clientConfirmedBy) lines.push(`Client: ${version.clientConfirmedBy ?? clientName}`);
  lines.push(
    version.clientConfirmedAt
      ? `Client confirmed this version on ${day(version.clientConfirmedAt)}.`
      : "Not yet confirmed by the client.",
  );
  lines.push("");
  lines.push(`## Agreed (${version.items.length})`);
  lines.push("");
  lines.push("| Decision | Agreed answer | How it was agreed |");
  lines.push("|---|---|---|");
  for (const item of version.items) {
    const clean = (t: string) => t.replace(/\|/g, "/").replace(/\n/g, " ");
    lines.push(`| ${clean(item.name)} | ${clean(item.answer)} | ${clean(item.how)} |`);
  }
  lines.push("");
  if (version.payment && version.payment.milestones.length) {
    lines.push(`## Payment plan (₹${version.payment.total.toLocaleString("en-IN")}, tracking only)`);
    lines.push("");
    lines.push(`Each payment is due within ${version.payment.payWithinDays} days of its invoice. Work milestones are invoiced after client approval.`);
    lines.push("");
    for (const m of version.payment.milestones) {
      lines.push(`- ${m.title}: ₹${m.amount.toLocaleString("en-IN")}${m.kind === "advance" ? " (advance before work starts)" : ""}${m.due ? `, ${m.kind === "advance" ? "due" : "planned"} ${m.due}` : ""}`);
    }
    if (version.payment.note) lines.push(`- Note: ${version.payment.note}`);
    lines.push("");
  }
  lines.push(`## Still to decide (${version.open.length})`);
  lines.push("");
  if (version.open.length === 0) lines.push("Nothing is open.");
  for (const o of version.open) lines.push(`- **${o.name}**: ${o.question}`);
  const approved = changes.filter((c) => c.decision === "approved");
  if (approved.length) {
    lines.push("");
    lines.push("## Approved scope changes");
    for (const c of approved) {
      lines.push("");
      lines.push(`- ${day(c.decidedAt)} (version ${c.version}): “${c.request.slice(0, 300)}”`);
      for (const i of c.items.filter((x) => x.category !== "included")) {
        lines.push(`  - ${SCOPE_LABEL[i.category]}: ${i.text} (about ${i.hours} h)`);
      }
    }
  }
  const history = events.filter((e) => ["agreement", "client-confirmed", "scope-approved", "scope-rejected", "closed"].includes(e.type));
  if (history.length) {
    lines.push("");
    lines.push("## Agreement history");
    for (const e of history) lines.push(`- ${day(e.at)}: ${e.text}`);
  }
  lines.push("");
  lines.push("_A record of what both sides agreed, prepared with Alignify. Not a legal signature._");
  return lines.join("\n");
}
