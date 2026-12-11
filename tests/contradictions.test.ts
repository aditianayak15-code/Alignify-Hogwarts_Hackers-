import { describe, expect, it } from "vitest";
import { findContradictions, parseBudgets } from "@/lib/contradictions";

describe("contradiction checks", () => {
  it("flags a 'simple' site that needs complex features, quoting the client", () => {
    const c = findContradictions("I want ek simple website with payment gateway. Client ko dashboard chahiye but login system bhi hona chahiye.");
    const hit = c.find((x) => x.id === "simple-vs-complex");
    expect(hit).toBeTruthy();
    expect(hit!.quotes.join(" ").toLowerCase()).toContain("simple");
  });
  it("flags a small budget for complex work", () => {
    const c = findContradictions("Deadline next Friday hai aur budget around ten thousand rupees. Need login, payments and a dashboard.");
    expect(c.some((x) => x.id === "budget-vs-scope")).toBe(true);
  });
  it("flags two different budgets", () => {
    expect(findContradictions("Budget is ₹40,000. Actually our budget is 25k.").some((x) => x.id === "two-budgets")).toBe(true);
  });
  it("stays quiet on a plain, consistent request", () => {
    expect(findContradictions("We need a 5 page website for our cafe by 15 March. Budget is ₹40,000.")).toEqual([]);
  });
  it("reads Indian amounts", () => {
    expect(parseBudgets("budget 2 lakh").map((b) => b.amount)).toContain(200000);
    expect(parseBudgets("budget is 40k").map((b) => b.amount)).toContain(40000);
  });
});
