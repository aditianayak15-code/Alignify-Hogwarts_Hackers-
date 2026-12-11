/** One plain-text summary of the whole review, for "Copy complete results". */
import { reqId } from "./decisions";
import { disputeStatus, ROLE_INFO, STATUS_LABEL, type Dispute } from "./disputes";
import type { ReadinessReport } from "./readiness";
import type { Point } from "./types";

export function resultsText(opts: {
  projectName: string;
  message: string;
  points: Point[];
  readiness: ReadinessReport | null;
  disputes: Dispute[];
  state: Parameters<typeof disputeStatus>[1];
  questions: Array<{ priority: string; text: string; answered?: boolean }>;
}): string {
  const out: string[] = [];
  out.push(`ALIGNIFY REVIEW: ${opts.projectName}`, "");
  if (opts.readiness) out.push(`Readiness: ${opts.readiness.headline}`, opts.readiness.explain, "");
  out.push("ORIGINAL REQUEST", opts.message, "");
  out.push("REQUIREMENTS");
  for (const p of opts.points) {
    const ev = p.quotes[0] ? `"${p.quotes[0].text}"` : "not mentioned";
    out.push(`${reqId(p.id)} ${p.name} [${p.label}]: ${p.label === "Confirmed" && p.readings[0] ? p.readings[0] : "to be confirmed"} (evidence: ${ev})`);
  }
  out.push("");
  if (opts.disputes.length) {
    out.push("BRIEF STRESS TEST");
    for (const d of opts.disputes) {
      out.push(
        `- ${ROLE_INFO[d.role].who}, ${d.severity}: ${d.title} [${STATUS_LABEL[disputeStatus(d, opts.state)]}]`,
        `  Evidence: ${d.quote ? `"${d.quote}"` : `missing decision (${d.decisionName})`}`,
        `  Ask: ${d.question}`,
      );
    }
    out.push("");
  }
  if (opts.questions.length) {
    out.push("CLIENT QUESTIONS");
    opts.questions.forEach((q, i) => out.push(`${i + 1}. [${q.priority}]${q.answered ? " (answered)" : ""} ${q.text}`));
  }
  return out.join("\n");
}
