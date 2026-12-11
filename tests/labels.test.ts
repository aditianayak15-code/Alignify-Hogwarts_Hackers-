import { describe, expect, it } from "vitest";
import { labelFor } from "@/lib/labels";

const q = (text: string) => [{ text, start: 0, end: text.length }];

describe("label rules", () => {
  it("is Missing when the client's words do not cover the point, even if a reading is guessed", () => {
    expect(labelFor(["Two weeks"], []).label).toBe("Missing");
  });
  it("is Unclear when a vague word is inside the quote", () => {
    const r = labelFor(["Within two weeks"], q("ready soon"));
    expect(r.label).toBe("Unclear");
    expect(r.vague).toContain("soon");
  });
  it("is Unclear when two readings fit", () => {
    expect(labelFor(["Menu page only", "Menu and others"], q("a menu page")).label).toBe("Unclear");
  });
  it("is Confirmed only with one reading, a real quote and no vague word", () => {
    expect(labelFor(["₹40,000"], q("Budget is 40,000 rupees")).label).toBe("Confirmed");
  });
});
