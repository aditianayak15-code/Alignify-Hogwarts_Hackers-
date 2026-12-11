import { describe, expect, it } from "vitest";
import { DECISIONS, type DecisionId } from "@/lib/decisions";
import { disputeStatus, simulateDisputes, type Dispute } from "@/lib/disputes";
import type { Point } from "@/lib/types";

/** Points with chosen labels; everything else Confirmed. */
function points(labels: Partial<Record<DecisionId, Point["label"]>>, quotes: Partial<Record<DecisionId, string>> = {}): Point[] {
  return DECISIONS.map((d) => ({
    id: d.id,
    name: d.name,
    label: labels[d.id] ?? "Confirmed",
    reason: "",
    quotes: quotes[d.id] ? [{ text: quotes[d.id]!, start: 0, end: 0 }] : [],
    readings: [],
    vagueWords: [],
    question: d.question,
    cost: d.cost,
  }));
}

describe("future dispute simulator (rules)", () => {
  it("predicts the UPI vs cards fight from 'payment gateway'", () => {
    const [d] = simulateDisputes("We need a cafe website with a payment gateway.", points({}));
    expect(d.role).toBe("client");
    expect(d.quote).toBe("payment gateway");
    expect(d.decisionId).toBe("integrations");
    expect(d.options.join(" ")).toMatch(/UPI/);
  });

  it("does not raise the payment dispute when the method is named", () => {
    const list = simulateDisputes("Cafe website with UPI payments through Razorpay.", points({}));
    expect(list.find((d) => d.role === "client")).toBeUndefined();
  });

  it("predicts scope creep from open-ended words, quoting them", () => {
    const d = simulateDisputes("A shop website like Amazon with cart, reviews etc.", points({})).find((x) => x.role === "developer");
    expect(d?.quote).toMatch(/like Amazon|etc/i);
  });

  it("predicts the 'no finish line' dispute when definition of done is missing", () => {
    const d = simulateDisputes("A website for my salon.", points({ done: "Missing" })).find((x) => x.role === "manager");
    expect(d?.decisionId).toBe("done");
    expect(d?.quote).toBeNull();
  });

  it("predicts nothing for a clear brief", () => {
    expect(simulateDisputes("A 3 page website: home, menu, contact. Live by 15 March.", points({}))).toEqual([]);
  });

  it("never predicts two disputes about the same decision", () => {
    const list = simulateDisputes("An app with login, payments etc. soon", points({ done: "Missing", pages: "Unclear", deadline: "Unclear" }));
    const ids = list.map((d) => d.decisionId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(list.length).toBeLessThanOrEqual(3);
  });

  it("tracks a dispute from open to prevented", () => {
    const d: Dispute = simulateDisputes("Website with a payment gateway", points({}))[0];
    const base = { accepted: {}, clientAnswers: {}, links: [] as Array<{ kind: string; createdAt: string; questionIds?: string[]; revokedAt?: string | null }> };
    expect(disputeStatus(d, base)).toBe("open");
    const resolved = { ...d, resolveAt: "2026-12-12T00:00:00.000Z" };
    expect(disputeStatus(resolved, base)).toBe("ready");
    const sent = { ...base, links: [{ kind: "questions", createdAt: "2026-12-12T00:01:00.000Z", questionIds: ["integrations"], revokedAt: null }] };
    expect(disputeStatus(resolved, sent)).toBe("asked");
    expect(disputeStatus(resolved, { ...sent, clientAnswers: { integrations: {} } })).toBe("answered");
    expect(disputeStatus(resolved, { ...sent, clientAnswers: { integrations: { undecided: true } } })).toBe("undecided");
    expect(disputeStatus(resolved, { ...sent, accepted: { integrations: {} } })).toBe("prevented");
    const revoked = { ...base, links: [{ ...sent.links[0], revokedAt: "2026-12-12T00:02:00.000Z" }] };
    expect(disputeStatus(resolved, revoked)).toBe("ready");
  });
});
