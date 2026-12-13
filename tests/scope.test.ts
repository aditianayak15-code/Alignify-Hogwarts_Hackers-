import { describe, expect, it } from "vitest";
import { scopeCheckByRules } from "@/lib/scopeRules";

const agreed = [
  { id: "deliverable", name: "What we deliver", answer: "A website for the cafe", how: "" },
  { id: "deadline", name: "Deadline", answer: "15 March", how: "" },
  { id: "pages", name: "Scope and pages", answer: "Home, menu and contact pages", how: "" },
];

describe("scope check (rules)", () => {
  it("marks an added feature as new work", () => {
    const [item] = scopeCheckByRules("Can we also add online payments with UPI.", agreed);
    expect(item.category).toBe("new");
    expect(item.hours).toBeGreaterThan(0);
  });
  it("marks a moved deadline as a change to the agreed deadline", () => {
    const [item] = scopeCheckByRules("Actually the launch should move to 1 March instead.", agreed);
    expect(item.category).toBe("change");
    expect(item.relatesTo).toBe("deadline");
    expect(item.agreedText).toBe("15 March");
  });
  it("treats a new budget as a price change, not extra work", () => {
    const [item] = scopeCheckByRules("Actually our budget is now ₹50,000.", [...agreed, { id: "budget", name: "Budget", answer: "Budget of ₹40,000", how: "" }]);
    expect(item.category).toBe("change");
    expect(item.relatesTo).toBe("budget");
    expect(item.hours).toBe(0);
  });
  it("does not call a question scope creep", () => {
    const [item] = scopeCheckByRules("Will the menu page show prices?", agreed);
    expect(item.category).toBe("clarification");
    expect(item.hours).toBe(0);
  });
});
