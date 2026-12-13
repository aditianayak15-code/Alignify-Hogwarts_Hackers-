import { describe, expect, it } from "vitest";
import { commitmentOf, DEFAULT_TERMS, isSafeLink, payByOf, payStateOf, snapshotOf, summarise, type Milestone } from "@/lib/delivery";
import { decodePayload, encodePayload, isAgreementConfirm, isApprovalLink, isApprovalReply, isClientReply } from "@/lib/share";

function ms(over: Partial<Milestone> = {}): Milestone {
  return {
    id: "m1",
    kind: "work",
    title: "Home and menu pages",
    description: "",
    amount: 20000,
    dueDate: null,
    reqIds: [],
    status: "planned",
    proof: [],
    changeRequests: [],
    payments: [],
    createdAt: "2026-12-01T00:00:00.000Z",
    ...over,
  };
}
const T = { ...DEFAULT_TERMS, payWithinDays: 7 };
const NOW = Date.parse("2026-12-20T10:00:00Z");

describe("payment state", () => {
  it("work is not due until the client approves it", () => {
    expect(payStateOf(ms({ status: "delivered" }), T, NOW)).toBe("not-due");
    expect(payStateOf(ms({ status: "approved" }), T, NOW)).toBe("due");
  });
  it("an invoice becomes overdue after the agreed days", () => {
    const m = ms({ status: "approved", invoice: { number: "INV-1", at: "2026-12-10" } });
    expect(payByOf(m, T)).toBe("2026-12-17");
    expect(payStateOf(m, T, NOW)).toBe("overdue");
    expect(payStateOf(m, T, Date.parse("2026-12-15T10:00:00Z"))).toBe("invoiced");
  });
  it("an advance is due from the start and overdue after its due date", () => {
    expect(payStateOf(ms({ kind: "advance", dueDate: "2026-12-25" }), T, NOW)).toBe("due");
    expect(payStateOf(ms({ kind: "advance", dueDate: "2026-12-18" }), T, NOW)).toBe("overdue");
  });
  it("part and full payments", () => {
    const pay = (amount: number) => ({ amount, at: "2026-12-19", reference: "UPI" });
    expect(payStateOf(ms({ status: "approved", payments: [pay(5000)] }), T, NOW)).toBe("part-paid");
    expect(payStateOf(ms({ status: "approved", payments: [pay(5000), pay(15000)] }), T, NOW)).toBe("paid");
  });
  it("summary adds up committed, paid, outstanding and overdue", () => {
    const s = summarise(
      [
        ms({ id: "a", kind: "advance", amount: 6000, payments: [{ amount: 6000, at: "x", reference: "r" }] }),
        ms({ id: "b", status: "approved", invoice: { number: "1", at: "2026-12-01" } }),
        ms({ id: "c", amount: 10000 }),
      ],
      T,
      NOW,
    );
    expect(s).toMatchObject({ committed: 36000, paid: 6000, outstanding: 20000, overdue: 20000, invoiced: 20000 });
  });
});

describe("payment commitment", () => {
  const plan = [ms({ id: "a", kind: "advance", amount: 6000 }), ms({ id: "b" })];
  it("none without milestones; unconfirmed until the client confirms a version with this plan", () => {
    expect(commitmentOf([], T, []).state).toBe("none");
    expect(commitmentOf(plan, T, [{ n: 1, payment: snapshotOf(plan, T) }]).state).toBe("unconfirmed");
  });
  it("confirmed when the client confirmed exactly this plan", () => {
    const c = commitmentOf(plan, T, [{ n: 1, payment: snapshotOf(plan, T), clientConfirmedAt: "2026-12-02", clientConfirmedBy: "Riya" }]);
    expect(c).toMatchObject({ state: "confirmed", version: 1, by: "Riya" });
  });
  it("any change to an amount after confirmation needs a new confirmation", () => {
    const v = [{ n: 1, payment: snapshotOf(plan, T), clientConfirmedAt: "2026-12-02" }];
    const changed = [plan[0], { ...plan[1], amount: 25000 }];
    expect(commitmentOf(changed, T, v).state).toBe("changed");
  });
});

describe("approval links", () => {
  it("round-trip and are never mistaken for other link types", async () => {
    const link = { v: 1, t: "apl", p: "p1", k: "k1", x: "2027-01-01", n: "Cafe", m: { i: "m1", t: "Home", ds: "", a: 100, proof: [] } };
    const back = await decodePayload<unknown>(await encodePayload(link));
    expect(isApprovalLink(back)).toBe(true);
    const reply = { v: 1, t: "apr", p: "p1", k: "k1", i: "m1", r: "approve", at: "2026-12-12" };
    expect(isApprovalReply(reply)).toBe(true);
    expect(isClientReply(reply)).toBe(false);
    expect(isAgreementConfirm(reply)).toBe(false);
  });
  it("only http(s) proof links are clickable", () => {
    expect(isSafeLink("https://site.example")).toBe(true);
    expect(isSafeLink("javascript:alert(1)")).toBe(false);
  });
});

describe("dates", () => {
  it("an invoice on its last day is not yet overdue, the next day it is", () => {
    const m = ms({ status: "approved", invoice: { number: "1", at: "2026-12-10" } });
    const noonLocal = (day: string) => new Date(`${day}T12:00:00`).getTime();
    expect(payStateOf(m, T, noonLocal("2026-12-17"))).toBe("invoiced");
    expect(payStateOf(m, T, noonLocal("2026-12-18"))).toBe("overdue");
  });
});
