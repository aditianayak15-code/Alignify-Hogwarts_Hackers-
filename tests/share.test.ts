import { describe, expect, it } from "vitest";
import { decodePayload, encodePayload, isClientLink, isClientReply, isExpired, codeFromText } from "@/lib/share";

describe("client links", () => {
  it("round-trips a link payload, Hindi text included", async () => {
    const payload = { v: 1, p: "p1", k: "k1", x: new Date(Date.now() + 1e6).toISOString(), n: "कैफ़े website", q: [{ i: "budget", n: "Budget", t: "What is the budget?", o: ["₹40,000"] }] };
    const code = await encodePayload(payload);
    const back = await decodePayload<typeof payload>(codeFromText(`https://x.app/client#${code}`));
    expect(back).toEqual(payload);
    expect(isClientLink(back)).toBe(true);
    expect(isClientReply(back)).toBe(false);
  });
  it("rejects a tampered or cut link", async () => {
    const code = await encodePayload({ v: 1, p: "p1", q: [] });
    expect(await decodePayload(code.slice(0, code.length - 6))).toBeNull();
    expect(await decodePayload("xnot-a-code")).toBeNull();
  });
  it("knows when a link has expired", () => {
    expect(isExpired(new Date(Date.now() - 1000).toISOString())).toBe(true);
    expect(isExpired(new Date(Date.now() + 60_000).toISOString())).toBe(false);
    expect(isExpired(undefined)).toBe(false);
  });
});
