/**
 * Build-readiness report: "Do we understand this project well enough to start?"
 * Calculated only from real decision states. No made-up percentages.
 */
import type { Point } from "./types";

export type Importance = "Critical" | "High" | "Medium" | "Low";
export type AreaStatus = "Settled" | "Unclear" | "Missing" | "Conflict";
export type Overall = "ready" | "outstanding" | "not-ready";

export function importanceOf(cost: number): Importance {
  if (cost >= 5) return "Critical";
  if (cost >= 4) return "High";
  if (cost >= 3) return "Medium";
  return "Low";
}

export const IMPORTANCE_RANK: Record<Importance, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };

export interface ReadinessArea {
  id: string;
  name: string;
  importance: Importance;
  status: AreaStatus;
  /** Exact client words, the agreed answer, or a plain "not mentioned". */
  evidence: string;
  evidenceKind: "quote" | "agreed" | "none";
  /** What is still undecided, if anything. */
  open: string | null;
  next: string;
}

export interface ReadinessReport {
  overall: Overall;
  headline: string;
  explain: string;
  areas: ReadinessArea[];
  counts: Record<Importance, { total: number; settled: number }>;
  conflicts: number;
  openRisks: number;
}

export const OVERALL_LABEL: Record<Overall, string> = {
  ready: "Ready to build",
  outstanding: "Ready with outstanding decisions",
  "not-ready": "Not ready",
};

export function buildReadiness(
  points: Point[],
  opts: {
    accepted: Record<string, { answer: string; source: string } | undefined>;
    conflicts: Set<string>;
    /** Declined or renegotiation by the builder: a conflict even after an agreed answer. */
    hardConflicts?: Set<string>;
    /** Unresolved stress-test findings of high severity. */
    openRisks: number;
  },
): ReadinessReport {
  const areas: ReadinessArea[] = points.map((p) => {
    const importance = importanceOf(p.cost);
    const agreed = opts.accepted[p.id];
    const hard = opts.hardConflicts?.has(p.id) ?? false;
    const conflict = hard || (opts.conflicts.has(p.id) && !agreed);
    const status: AreaStatus = conflict ? "Conflict" : agreed ? "Settled" : p.label === "Confirmed" ? "Settled" : p.label;
    const quote = p.quotes[0]?.text;
    const evidence = agreed
      ? agreed.answer
      : quote
        ? quote
        : "Not mentioned in the request";
    const evidenceKind: ReadinessArea["evidenceKind"] = agreed ? "agreed" : quote ? "quote" : "none";
    let open: string | null = null;
    let next = "Nothing to do.";
    if (status === "Conflict") {
      open = hard ? "You declined this or marked it for renegotiation." : "Your answer and the client's answer do not match.";
      next = hard ? "Agree a new answer with the client, then accept it." : "Discuss it with the client, then accept one answer.";
    } else if (status === "Unclear") {
      open = p.reason || "The words allow more than one reading.";
      next = `Ask the client: ${p.question}`;
    } else if (status === "Missing") {
      open = "The client did not mention this.";
      next = importance === "Low" ? `Optional. Decide only if it matters: ${p.question}` : `Ask the client: ${p.question}`;
    }
    return { id: p.id, name: p.name, importance, status, evidence, evidenceKind, open, next };
  });

  areas.sort((a, b) => {
    const s = (x: ReadinessArea) => (x.status === "Settled" ? 1 : 0);
    return s(a) - s(b) || IMPORTANCE_RANK[a.importance] - IMPORTANCE_RANK[b.importance];
  });

  const counts = { Critical: { total: 0, settled: 0 }, High: { total: 0, settled: 0 }, Medium: { total: 0, settled: 0 }, Low: { total: 0, settled: 0 } };
  for (const a of areas) {
    counts[a.importance].total += 1;
    if (a.status === "Settled") counts[a.importance].settled += 1;
  }
  const conflicts = areas.filter((a) => a.status === "Conflict").length;
  const openCritical = counts.Critical.total - counts.Critical.settled;
  const openHigh = counts.High.total - counts.High.settled;
  const openMedium = counts.Medium.total - counts.Medium.settled;
  const openLow = counts.Low.total - counts.Low.settled;

  let overall: Overall;
  const reasons: string[] = [];
  if (openCritical > 0) reasons.push(`${openCritical} critical decision${openCritical === 1 ? " is" : "s are"} still open`);
  if (conflicts > 0) reasons.push(`${conflicts} answer${conflicts === 1 ? "" : "s"} conflict between you and the client`);
  if (openCritical > 0 || conflicts > 0) {
    overall = "not-ready";
  } else if (openHigh + openMedium > 0 || opts.openRisks > 0) {
    overall = "outstanding";
    if (openHigh + openMedium > 0) reasons.push(`${openHigh + openMedium} important decision${openHigh + openMedium === 1 ? " is" : "s are"} still open`);
    if (opts.openRisks > 0) reasons.push(`${opts.openRisks} serious stress-test finding${opts.openRisks === 1 ? " is" : "s are"} unresolved`);
  } else {
    overall = "ready";
  }

  const headline = OVERALL_LABEL[overall];
  const explain =
    overall === "ready"
      ? `All critical, high and medium decisions are settled with the client's words or an agreed answer.${openLow ? ` ${openLow} optional point${openLow === 1 ? " is" : "s are"} still open.` : ""}`
      : `${reasons.join("; ")}. ${overall === "not-ready" ? "Starting now means building on guesses." : "You can start, but settle these first if you can."}`;

  return { overall, headline, explain, areas, counts, conflicts, openRisks: opts.openRisks };
}
