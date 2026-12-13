import { describe, expect, it } from "vitest";
import { makeBackup, normaliseProject, parseBackup } from "@/lib/projectStore";
import { lifecycleOf, statusOf } from "@/lib/records";

const project = normaliseProject({
  id: "pabc123",
  createdAt: "2026-12-10T10:00:00.000Z",
  updatedAt: "2026-12-10T11:00:00.000Z",
  message: "We need a website",
  data: null,
} as never);

describe("backups", () => {
  it("round-trips a valid backup", () => {
    const parsed = parseBackup(JSON.stringify(makeBackup([project])));
    expect(parsed.ok).toBe(true);
    expect(parsed.projects[0].id).toBe("pabc123");
    expect(parsed.projects[0].events).toEqual([]);
  });
  it("refuses files that are not Alignify backups", () => {
    expect(parseBackup("not json").ok).toBe(false);
    expect(parseBackup(JSON.stringify({ hello: 1 })).ok).toBe(false);
  });
  it("leaves out damaged projects instead of half-loading them", () => {
    const parsed = parseBackup(JSON.stringify({ ...makeBackup([project]), projects: [project, { id: 5 }] }));
    expect(parsed.projects.length).toBe(1);
    expect(parsed.rejected).toBe(1);
  });
});

describe("status and lifecycle", () => {
  it("archived wins over closed, closed over open", () => {
    expect(statusOf({})).toBe("Open");
    expect(statusOf({ closedAt: "x" })).toBe("Closed");
    expect(statusOf({ closedAt: "x", archivedAt: "y" })).toBe("Archived");
  });
  it("only becomes Completed when closed, never from a client reply", () => {
    const base = { hasMessage: true, hasReview: true, linkSent: true, replyAt: "t", versions: 0, closedAt: null };
    expect(lifecycleOf(base)).toBe("Agreement");
    expect(lifecycleOf({ ...base, versions: 1 })).toBe("Active project");
    expect(lifecycleOf({ ...base, versions: 1, closedAt: "t" })).toBe("Completed");
  });
});
