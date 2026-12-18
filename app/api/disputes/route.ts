import { MAX_MESSAGE_CHARS } from "@/lib/limits";
import { z } from "zod";
import { DECISIONS, type DecisionId } from "@/lib/decisions";
import { simulateDisputes, ROLES, type Dispute, type DisputeRole } from "@/lib/disputes";
import { askGemini, describeProblem, geminiConfigured, PROBLEM_TEXT } from "@/lib/gemini";
import { allowRequest, visitorKey } from "@/lib/limiter";
import { findQuote } from "@/lib/quotes";
import type { Point } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const IDS = DECISIONS.map((d) => d.id) as [DecisionId, ...DecisionId[]];

const Body = z.object({
  message: z.string().min(10).max(MAX_MESSAGE_CHARS),
  points: z
    .array(
      z.object({
        id: z.enum(IDS),
        name: z.string().max(120),
        label: z.enum(["Confirmed", "Unclear", "Missing"]),
        question: z.string().max(400),
        readings: z.array(z.string().max(400)).max(6),
        quotes: z.array(z.object({ text: z.string().max(1000) })).max(10),
      }),
    )
    .min(1)
    .max(40),
});

/* Each AI item is checked on its own: one bad item is dropped, the rest are kept. */
const AiItem = z.object({
  role: z.enum(["client", "developer", "manager"]),
  quote: z.string().nullable().optional(),
  decisionId: z.string(),
  title: z.string().max(80).optional(),
  severity: z.enum(["High", "Medium", "Low"]).optional(),
  severityWhy: z.string().max(240).optional(),
  expectation: z.string().max(240).optional(),
  interpretation: z.string().max(240).optional(),
  story: z.string().min(20).max(400),
  question: z.string().min(10).max(250),
  options: z.array(z.string().max(140)).max(4).optional(),
});
const AiReply = z.object({ disputes: z.array(z.unknown()).max(6) });

const SYSTEM = [
  "You are a Future Dispute Simulator for freelance software projects in India.",
  "Read the client's brief and predict how the project could end in a fight later. There are three kinds:",
  '- client: the client says "That\'s not what I asked for." (words that two people would read differently, e.g. "payment gateway" = UPI or cards?)',
  '- developer: the developer says "That wasn\'t included in the scope." (open-ended words like "etc", "like Amazon", or no list of pages, no revision limit, no content owner)',
  '- manager: the project manager says "Nobody defined what completion meant." (no finish line, no sign-off rule, vague deadline)',
  "Rules:",
  "1. At most ONE dispute per kind. Skip a kind if the brief gives no evidence for it. Never invent a problem the brief does not support.",
  "2. 'quote' must be the client's EXACT words copied from the brief (a few words is fine), or null if the cause is that a decision is missing entirely.",
  "3. 'decisionId' must be one of the decision ids listed. A null quote is only allowed for a decision marked Missing or Unclear.",
  "4. 'story' is one or two short, concrete sentences describing what COULD go wrong later (a possibility, never a certainty), in plain English a small-business owner understands.",
  "4b. 'title' is 2-5 words. 'expectation' is what the client may expect; 'interpretation' is what the builder may assume instead.",
  "4c. 'severity' is High, Medium or Low, judged only from the evidence and how much rework a wrong guess causes; 'severityWhy' explains it in one sentence. Never mention money losses or probabilities.",
  "5. 'question' is ONE question the developer can send the client now to prevent it. 'options' are up to 3 short likely answers (can be empty).",
  "6. Do not mention law, courts, contracts or money amounts that are not in the brief.",
  '7. Reply with JSON only: {"disputes": [{"role": "client", "title": "...", "severity": "High", "severityWhy": "...", "expectation": "...", "interpretation": "...", "quote": "...", "decisionId": "...", "story": "...", "question": "...", "options": ["..."]}]}',
].join("\n");

function mergeWithRules(ai: Dispute[], rules: Dispute[]): Dispute[] {
  const out: Dispute[] = [];
  for (const role of ROLES as DisputeRole[]) {
    const pick = ai.find((d) => d.role === role) ?? rules.find((d) => d.role === role);
    if (pick && !out.some((d) => d.decisionId === pick.decisionId)) out.push(pick);
  }
  return out;
}

export async function POST(request: Request) {
  if (!allowRequest(`disputes:${visitorKey(request)}`, 12)) {
    return Response.json({ ok: false, error: "Too many requests. Wait a minute." }, { status: 429 });
  }
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await request.json());
  } catch {
    return Response.json({ ok: false, error: "Send the client's message and the reviewed points." }, { status: 400 });
  }

  const points = body.points.map((p) => ({
    ...p,
    reason: "",
    quotes: p.quotes.map((q) => ({ text: q.text, start: 0, end: 0 })),
    vagueWords: [],
    cost: DECISIONS.find((d) => d.id === p.id)?.cost ?? 3,
  })) as Point[];
  const rules = simulateDisputes(body.message, points);
  const fallback = (notice: string) => Response.json({ ok: true, source: "rules", items: rules, notice });

  if (!geminiConfigured()) return fallback(`${PROBLEM_TEXT["no-key"]} The rule-based simulation was used instead.`);

  try {
    const list = points
      .map((p) => `- [${p.id}] ${p.name}: ${p.label}${p.quotes[0] ? ` (client said: "${p.quotes[0].text}")` : ""}`)
      .join("\n");
    const raw = await askGemini(SYSTEM, `DECISIONS (id, name, status):\n${list}\n\nCLIENT BRIEF:\n"""${body.message}"""`);
    const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "");
    const parsed = AiReply.safeParse(JSON.parse(cleaned));
    if (!parsed.success) return fallback(`${PROBLEM_TEXT["bad-reply"]} The rule-based simulation was used instead.`);

    const ai: Dispute[] = [];
    for (const item of parsed.data.disputes) {
      const one = AiItem.safeParse(item);
      if (!one.success) continue;
      const d = one.data;
      const point = points.find((p) => p.id === d.decisionId);
      if (!point) continue; // unknown decision
      let quote: string | null = null;
      if (d.quote && d.quote.trim()) {
        const hit = findQuote(body.message, d.quote);
        if (!hit) continue; // the AI may not invent what the client said
        quote = hit.text;
      } else if (point.label === "Confirmed") {
        continue; // no quote and the point is settled: no evidence
      }
      if (ai.some((x) => x.role === d.role)) continue;
      /* Where the AI leaves a field out, use the rule-based finding for the same decision, then a neutral default. */
      const rule = rules.find((r) => r.decisionId === point.id);
      ai.push({
        id: `${d.role}-${point.id}`,
        role: d.role,
        decisionId: point.id,
        decisionName: point.name,
        title: d.title?.trim() || rule?.title || point.name,
        severity: d.severity ?? rule?.severity ?? (point.cost >= 5 ? "High" : point.cost >= 3 ? "Medium" : "Low"),
        severityWhy: d.severityWhy?.trim() || rule?.severityWhy || `${point.name} is ${point.cost >= 5 ? "a core" : "a"} project decision.`,
        expectation: d.expectation?.trim() || rule?.expectation || "Not stated",
        interpretation: d.interpretation?.trim() || rule?.interpretation || "Not stated",
        story: d.story.trim(),
        quote,
        question: d.question.trim(),
        options: (d.options ?? []).map((o) => o.trim()).filter(Boolean).slice(0, 3),
      });
    }
    if (ai.length === 0) {
      return fallback("The AI found no dispute it could back with the client's exact words, so the rule-based simulation was used.");
    }
    return Response.json({ ok: true, source: "ai", items: mergeWithRules(ai, rules) });
  } catch (error) {
    return fallback(`${describeProblem(error)} The rule-based simulation was used instead.`);
  }
}
