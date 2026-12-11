/**
 * Deliverables built from the real project state: client questions, an editable brief and a checklist.
 * Nothing here invents a price, date, feature or owner. Open points say "To be confirmed".
 */
import { DECISION_LINKS, featureChains } from "./dependencies";
import { reqId, DECISIONS } from "./decisions";
import type { Dispute } from "./disputes";
import { importanceOf, IMPORTANCE_RANK, type Importance } from "./readiness";
import type { Point } from "./types";

export const TBC = "To be confirmed";

/* ------------------------------------------------------------------ */
/* Client questions                                                    */
/* ------------------------------------------------------------------ */

export interface ClientQ {
  id: string;
  text: string;
  why: string;
  priority: Importance;
  relatedId: string | null;
  /** The quote or missing-information label that triggered it. */
  trigger: string;
  custom?: boolean;
}

export interface QOverride {
  text?: string;
  priority?: Importance;
  removed?: boolean;
  answered?: boolean;
}

export function generateQuestions(points: Point[], disputes: Dispute[]): ClientQ[] {
  const out: ClientQ[] = [];
  for (const p of points) {
    if (p.label === "Confirmed") continue;
    const importance = importanceOf(p.cost);
    const d = disputes.find((x) => x.decisionId === p.id);
    const blocks = DECISION_LINKS.filter((l) => l.parent === p.id)
      .map((l) => DECISIONS.find((x) => x.id === l.child)?.name)
      .filter(Boolean);
    const why: string[] = [];
    why.push(
      importance === "Critical"
        ? "A wrong guess here changes the size, price or date of the whole job."
        : importance === "High"
          ? "A wrong guess here causes real rework."
          : importance === "Medium"
            ? "Settling it avoids smaller rework later."
            : "Optional, but it saves a round of changes.",
    );
    if (blocks.length) why.push(`It also decides: ${blocks.join(", ")}.`);
    if (d) why.push(`Linked to a ${d.severity.toLowerCase()} stress-test finding: ${d.title}.`);
    out.push({
      id: `q-${p.id}`,
      text: d && d.resolveAt ? d.question : p.question,
      why: why.join(" "),
      /* A severe stress-test finding raises the priority by one step, never lowers it. */
      priority: d && d.severity === "High" && importance !== "Critical" ? (importance === "High" ? "Critical" : "High") : importance,
      relatedId: p.id,
      trigger: p.quotes[0] ? `"${p.quotes[0].text}"` : "Not mentioned in the request",
    });
  }
  return out.sort((a, b) => IMPORTANCE_RANK[a.priority] - IMPORTANCE_RANK[b.priority]);
}

/* ------------------------------------------------------------------ */
/* Editable brief                                                      */
/* ------------------------------------------------------------------ */

export interface BriefSection {
  id: string;
  title: string;
  body: string;
}

export interface BriefInputs {
  projectName: string;
  message: string;
  points: Point[];
  accepted: Record<string, { answer: string; at: string } | undefined>;
  depStatus: Record<string, string>;
  customReqs?: Array<{ title: string; description: string; status: string }>;
}

function valueOf(p: Point | undefined, accepted: BriefInputs["accepted"]): string {
  if (!p) return TBC;
  const a = accepted[p.id];
  if (a) return `${a.answer} (agreed with the client)`;
  if (p.label === "Confirmed" && p.readings[0]) {
    return p.quotes[0] ? `${p.readings[0]} (client's words: "${p.quotes[0].text}")` : p.readings[0];
  }
  return `${TBC}. ${p.question}`;
}

export function generateBriefSections(input: BriefInputs): BriefSection[] {
  const byId = (id: string) => input.points.find((p) => p.id === id);
  const v = (id: string) => valueOf(byId(id), input.accepted);
  const chains = featureChains(input.message);
  const needed: string[] = [];
  const notNeeded: string[] = [];
  const ask: string[] = [];
  for (const c of chains) {
    for (const part of c.parts) {
      const choice = input.depStatus[part.key];
      const label = `${c.feature}: ${part.label}`;
      if (part.mentioned || choice === "needed") needed.push(label + (part.mentioned ? ` (client mentioned "${part.mentioned}")` : " (decided as needed)"));
      else if (choice === "not-needed") notNeeded.push(label);
      else ask.push(label);
    }
  }
  const open = input.points.filter((p) => p.label !== "Confirmed" && !input.accepted[p.id]);

  const sections: BriefSection[] = [
    {
      id: "overview",
      title: "Project overview",
      body: `${input.projectName}.\nWhat is delivered: ${v("deliverable")}\nAudience: ${v("audience")}`,
    },
    { id: "scope", title: "Confirmed deliverables and pages", body: v("pages") },
    {
      id: "features",
      title: "Functional requirements and integrations",
      body: [
        `Integrations: ${v("integrations")}`,
        ...needed.map((n) => `- ${n}`),
        ...ask.map((n) => `- ${n}: ${TBC}`),
        ...(input.customReqs ?? [])
          .filter((r) => r.status !== "dropped")
          .map((r) =>
            r.status === "client-agreed"
              ? `- ${r.title}${r.description ? `: ${r.description}` : ""} (added by the builder, agreed by the client)`
              : `- ${r.title}${r.description ? `: ${r.description}` : ""} (proposed by the builder, ${TBC.toLowerCase()} by the client)`,
          ),
      ].join("\n"),
    },
    { id: "design", title: "Design requirements", body: `Look and feel: ${v("style")}\nReferences: ${v("references")}` },
    { id: "content", title: "Content responsibilities", body: v("content") },
    { id: "timeline", title: "Timeline", body: v("deadline") },
    { id: "budget", title: "Budget", body: v("budget") },
    { id: "revisions", title: "Revisions and maintenance", body: `Revisions: ${v("revisions")}\nMaintenance after launch: ${TBC}` },
    { id: "done", title: "Acceptance criteria and definition of done", body: v("done") },
    {
      id: "outstanding",
      title: "Outstanding decisions",
      body: open.length ? open.map((p) => `- ${reqId(p.id)} ${p.name}: ${p.question}`).join("\n") : "None. Every decision is settled.",
    },
    {
      id: "exclusions",
      title: "Exclusions and assumptions",
      body: [
        "Anything not listed in this brief is not included, and is quoted separately if it is needed later.",
        ...notNeeded.map((n) => `- Not included: ${n}`),
        "Points marked \"To be confirmed\" are not agreed yet; no work on them starts until they are.",
      ].join("\n"),
    },
  ];
  return sections;
}

export function briefMarkdown(projectName: string, sections: BriefSection[]): string {
  const out = [`# ${projectName}: project brief`, ""];
  for (const s of sections) out.push(`## ${s.title}`, "", s.body.trim() || TBC, "");
  out.push("---", "Prepared with Alignify. Points marked \"To be confirmed\" are not agreed yet.");
  return out.join("\n");
}

/* ------------------------------------------------------------------ */
/* Checklist                                                           */
/* ------------------------------------------------------------------ */

export interface Task {
  id: string;
  name: string;
  description: string;
  relatedId: string | null;
  priority: Importance;
  done: boolean;
  /** Only filled in by the user, never guessed. */
  party: string;
  notes: string;
  custom?: boolean;
}

export function generateTasks(input: BriefInputs): Task[] {
  const tasks: Task[] = [];
  for (const p of input.points) {
    const settled = input.accepted[p.id] || p.label === "Confirmed";
    if (settled) {
      tasks.push({
        id: `t-build-${p.id}`,
        name: `${p.name}: deliver as agreed`,
        description: valueOf(p, input.accepted),
        relatedId: p.id,
        priority: importanceOf(p.cost),
        done: false,
        party: "",
        notes: "",
      });
    } else {
      tasks.push({
        id: `t-ask-${p.id}`,
        name: `${p.name}: get a decision`,
        description: p.question,
        relatedId: p.id,
        priority: importanceOf(p.cost),
        done: false,
        party: "",
        notes: "",
      });
    }
  }
  for (const c of featureChains(input.message)) {
    for (const part of c.parts) {
      if (part.mentioned || input.depStatus[part.key] === "needed") {
        tasks.push({
          id: `t-dep-${part.key}`,
          name: `Build: ${part.label}`,
          description: `Part of ${c.feature}.`,
          relatedId: c.relatesTo,
          priority: "Medium",
          done: false,
          party: "",
          notes: "",
        });
      }
    }
  }
  tasks.push(
    {
      id: "t-price",
      name: "Price and payment dates in writing",
      description: "Both sides confirm the amount and when it is paid.",
      relatedId: "budget",
      priority: "Critical",
      done: false,
      party: "",
      notes: "",
    },
    {
      id: "t-signoff",
      name: "Final sign-off of the brief",
      description: "Client confirms the agreement version before work starts.",
      relatedId: null,
      priority: "High",
      done: false,
      party: "",
      notes: "",
    },
  );
  return tasks.sort((a, b) => IMPORTANCE_RANK[a.priority] - IMPORTANCE_RANK[b.priority]);
}

export function tasksCsv(tasks: Task[]): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = [["#", "Task", "Description", "Requirement", "Priority", "Status", "Responsible", "Notes"]];
  tasks.forEach((t, i) =>
    rows.push([
      String(i + 1),
      t.name,
      t.description,
      t.relatedId ? reqId(t.relatedId) : "",
      t.priority,
      t.done ? "Done" : "Pending",
      t.party,
      t.notes,
    ]),
  );
  return rows.map((r) => r.map(esc).join(",")).join("\n");
}
