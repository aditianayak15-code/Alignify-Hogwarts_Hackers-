import { describe, expect, it } from "vitest";
import { trackRow } from "@/lib/commitments";
import { DECISIONS, type DecisionId } from "@/lib/decisions";
import { generateBriefSections, generateQuestions, generateTasks, TBC } from "@/lib/deliverables";
import { decisionLinks, featureChains } from "@/lib/dependencies";
import { buildReadiness } from "@/lib/readiness";
import type { Point } from "@/lib/types";

function points(labels: Partial<Record<DecisionId, Point["label"]>>, quotes: Partial<Record<DecisionId, string>> = {}): Point[] {
  return DECISIONS.map((d) => ({
    id: d.id,
    name: d.name,
    label: labels[d.id] ?? "Confirmed",
    reason: "",
    quotes: quotes[d.id] ? [{ text: quotes[d.id]!, start: 0, end: 0 }] : [],
    readings: (labels[d.id] ?? "Confirmed") === "Confirmed" ? [`${d.name} as stated`] : [],
    vagueWords: [],
    question: d.question,
    cost: d.cost,
  }));
}
const none = { accepted: {}, conflicts: new Set<string>(), openRisks: 0 };

describe("build readiness", () => {
  it("is not ready while a critical decision is open", () => {
    const r = buildReadiness(points({ budget: "Missing" }), none);
    expect(r.overall).toBe("not-ready");
    expect(r.explain).toMatch(/critical/);
  });
  it("is ready with outstanding decisions when only medium points are open", () => {
    expect(buildReadiness(points({ style: "Unclear" }), none).overall).toBe("outstanding");
  });
  it("an open high-severity stress finding keeps it from being fully ready", () => {
    expect(buildReadiness(points({}), { ...none, openRisks: 1 }).overall).toBe("outstanding");
  });
  it("is ready only when everything important is settled; low points may stay open", () => {
    expect(buildReadiness(points({ references: "Missing" }), none).overall).toBe("ready");
  });
  it("an agreed client answer settles an open area", () => {
    const r = buildReadiness(points({ budget: "Missing" }), { ...none, accepted: { budget: { answer: "₹40,000", source: "client" } } });
    expect(r.overall).toBe("ready");
    expect(r.areas.find((a) => a.id === "budget")?.evidenceKind).toBe("agreed");
  });
  it("a builder decline is a conflict even after agreement", () => {
    const r = buildReadiness(points({}), {
      ...none,
      accepted: { budget: { answer: "₹40,000", source: "client" } },
      hardConflicts: new Set(["budget"]),
    });
    expect(r.overall).toBe("not-ready");
    expect(r.conflicts).toBe(1);
  });
});

describe("intent vs commitment", () => {
  const p = points({ budget: "Unclear" }, { budget: "Budget is flexible" }).find((x) => x.id === "budget")!;
  it("an unclear point with no clarification cannot be accepted", () => {
    const row = trackRow(p, { askedInLink: false });
    expect(row.state).toBe("unresolved");
    expect(row.canAccept).toBe(false);
  });
  it("asked in a link means awaiting clarification", () => {
    expect(trackRow(p, { askedInLink: true }).state).toBe("awaiting");
  });
  it("a client clarification waits for the builder; it is not agreement", () => {
    const row = trackRow(p, { askedInLink: true, clientAnswer: { text: "₹40,000", undecided: false } });
    expect(row.state).toBe("review");
    expect(row.clientSource).toBe("clarification");
    expect(row.canAccept).toBe(true);
  });
  it("accepted answer is agreed; a builder decline overrides it", () => {
    expect(trackRow(p, { askedInLink: true, accepted: { answer: "₹40,000" } }).state).toBe("agreed");
    expect(
      trackRow(p, { askedInLink: true, accepted: { answer: "₹40,000" }, commitment: { state: "declined", at: "" } }).comparison,
    ).toBe("Conflict");
  });
});

describe("dependencies", () => {
  it("online ordering lists its parts and marks what the client mentioned", () => {
    const [c] = featureChains("We want online ordering from our menu with UPI.");
    expect(c.feature).toBe("Online ordering");
    expect(c.parts.find((x) => x.key === "ordering.catalogue")?.mentioned).toBe("menu");
    expect(c.parts.find((x) => x.key === "ordering.payment")?.mentioned).toBe("UPI");
    expect(c.parts.find((x) => x.key === "ordering.cart")?.mentioned).toBeNull();
  });
  it("finds nothing in a message without such features", () => {
    expect(featureChains("A three page site for my clinic.")).toEqual([]);
  });
  it("marks a decision as waiting when its parent is open", () => {
    const l = decisionLinks(points({ pages: "Unclear" })).find((x) => x.parent === "pages" && x.child === "budget");
    expect(l?.blocking).toBe(true);
  });
});

describe("deliverables", () => {
  const pts = points({ budget: "Missing", style: "Unclear" }, { style: "modern" });
  it("questions cover only open points, critical first", () => {
    const qs = generateQuestions(pts, []);
    expect(qs.map((q) => q.relatedId)).toEqual(["budget", "style"]);
    expect(qs[0].priority).toBe("Critical");
    expect(qs[0].trigger).toBe("Not mentioned in the request");
  });
  it("the brief never invents a value: open points say To be confirmed", () => {
    const s = generateBriefSections({ projectName: "Cafe site", message: "x", points: pts, accepted: {}, depStatus: {} });
    expect(s.find((x) => x.id === "budget")?.body).toMatch(TBC);
    expect(s.find((x) => x.id === "outstanding")?.body).toMatch(/Budget/);
  });
  it("an agreed answer appears in the brief as agreed", () => {
    const s = generateBriefSections({
      projectName: "Cafe site",
      message: "x",
      points: pts,
      accepted: { budget: { answer: "₹40,000", at: "" } },
      depStatus: {},
    });
    expect(s.find((x) => x.id === "budget")?.body).toBe("₹40,000 (agreed with the client)");
  });
  it("builder-added requirements are labelled as proposals", () => {
    const s = generateBriefSections({
      projectName: "Cafe site",
      message: "x",
      points: pts,
      accepted: {},
      depStatus: {},
      customReqs: [{ title: "Dark mode", description: "", status: "proposed" }],
    });
    expect(s.find((x) => x.id === "features")?.body).toMatch(/Dark mode \(proposed by the builder/);
  });
  it("checklist tasks never assign a responsible party", () => {
    const t = generateTasks({ projectName: "Cafe site", message: "online ordering", points: pts, accepted: {}, depStatus: {} });
    expect(t.every((x) => x.party === "")).toBe(true);
    expect(t.some((x) => x.id === "t-ask-budget")).toBe(true);
  });
});
