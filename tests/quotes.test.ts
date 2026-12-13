import { describe, expect, it } from "vitest";
import { findQuote } from "@/lib/quotes";

describe("quote check", () => {
  const msg = "We need a website for our cafe. Budget is flexible.";
  it("finds real words from the message", () => {
    expect(findQuote(msg, "budget is flexible")?.text.toLowerCase()).toContain("budget is flexible");
  });
  it("refuses words the client never wrote", () => {
    expect(findQuote(msg, "budget is 50,000 rupees")).toBeNull();
  });
});
