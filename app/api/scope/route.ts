import { z } from "zod";
import { askGemini, describeProblem, geminiConfigured, PROBLEM_TEXT } from "@/lib/gemini";
import { allowRequest, visitorKey } from "@/lib/limiter";
import { findQuote } from "@/lib/quotes";
import { DEFAULT_HOURS, type ScopeItem } from "@/lib/records";
import { scopeCheckByRules } from "@/lib/scopeRules";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  request: z.string().min(5).max(5000),
  items: z
    .array(z.object({ id: z.string().max(40), name: z.string().max(120), answer: z.string().max(1000) }))
    .min(1)
    .max(60),
});

const Category = z.enum(["included", "clarification", "correction", "change", "new"]);

const AiReply = z.object({
  items: z
    .array(
      z.object({
        quote: z.string(),
        category: Category,
        relatesTo: z.string().nullable().optional(),
        reason: z.string().max(400),
        hours: z.number().min(0).max(400).optional(),
      }),
    )
    .max(25),
});

const SYSTEM = [
  "You protect an agreed project scope. You compare a client's NEW message with what both sides already agreed.",
  "Split the new message into the separate requests it contains. For each one, decide:",
  "- included: it is already covered by an agreed item (no extra work).",
  "- clarification: it explains or asks about something already agreed, without changing it.",
  "- correction: the client fixes a mistake in what was said before (small or no extra work).",
  "- change: it changes an agreed item (for example a different deadline, more pages, different payment method).",
  "- new: it asks for work that no agreed item covers.",
  "Rules:",
  "1. 'quote' must be the client's EXACT words copied from the new message. Never paraphrase.",
  "2. 'relatesTo' is the id of the agreed item it is about, or null.",
  "3. Do not call something new or a change unless the words clearly ask for it. When unsure, use clarification.",
  "4. 'hours' is a rough estimate of the EXTRA work for a typical freelance developer (0 for included or clarification).",
  "5. 'reason' is one plain sentence a client would understand.",
  '6. Reply with JSON only: {"items": [{"quote": "...", "category": "...", "relatesTo": "...", "reason": "...", "hours": 0}]}',
].join("\n");

export async function POST(request: Request) {
  if (!allowRequest(`scope:${visitorKey(request)}`, 12)) {
    return Response.json({ ok: false, error: "Too many requests. Wait a minute." }, { status: 429 });
  }
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await request.json());
  } catch {
    return Response.json({ ok: false, error: "Send the new request (5 to 5,000 characters) and the agreed items." }, { status: 400 });
  }

  const ids = new Set(body.items.map((i) => i.id));
  const fallback = (notice: string) =>
    Response.json({ ok: true, source: "rules", items: scopeCheckByRules(body.request, body.items.map((i) => ({ ...i, how: "" }))), notice });

  if (!geminiConfigured()) return fallback(`${PROBLEM_TEXT["no-key"]} The rule-based check was used instead.`);

  try {
    const agreed = body.items.map((i) => `- [${i.id}] ${i.name}: ${i.answer}`).join("\n");
    const raw = await askGemini(SYSTEM, `AGREED ITEMS:\n${agreed}\n\nNEW CLIENT MESSAGE:\n"""${body.request}"""`);
    const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "");
    const parsed = AiReply.safeParse(JSON.parse(cleaned));
    if (!parsed.success) return fallback(`${PROBLEM_TEXT["bad-reply"]} The rule-based check was used instead.`);

    const items: ScopeItem[] = [];
    for (const item of parsed.data.items) {
      const hit = findQuote(body.request, item.quote);
      if (!hit) continue; // the AI may not invent what the client said
      const relatesTo = item.relatesTo && ids.has(item.relatesTo) ? item.relatesTo : null;
      items.push({
        text: hit.text,
        category: item.category,
        relatesTo,
        agreedText: relatesTo ? (body.items.find((i) => i.id === relatesTo)?.answer ?? null) : null,
        reason: item.reason,
        hours:
          item.category === "included" || item.category === "clarification" || relatesTo === "budget"
            ? 0
            : Math.round(item.hours ?? DEFAULT_HOURS[item.category]),
      });
    }
    if (items.length === 0) return fallback("The AI found no exact quotes, so the rule-based check was used instead.");
    return Response.json({ ok: true, source: "ai", items });
  } catch (error) {
    return fallback(`${describeProblem(error)} The rule-based check was used instead.`);
  }
}
