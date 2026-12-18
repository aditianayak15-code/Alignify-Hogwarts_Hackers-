import { DECISIONS } from "@/lib/decisions";
import { analyzeReplySchema, parseJsonLoose } from "@/lib/schema";
import { ANALYZE_SYSTEM, buildAnalyzePrompt } from "@/lib/prompt";
import { askGemini, describeProblem, geminiConfigured, PROBLEM_TEXT } from "@/lib/gemini";
import { verifyQuotes } from "@/lib/quotes";
import { labelFor } from "@/lib/labels";
import { backupReview, backupReviewConversation } from "@/lib/backup";
import { rankQuestions } from "@/lib/questions";
import { allowRequest, visitorKey } from "@/lib/limiter";
import type { AnalyzeResponse, Point } from "@/lib/types";
import { MAX_MESSAGE_CHARS } from "@/lib/limits";
import { maskStamps } from "@/lib/conversation";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_CHARS = MAX_MESSAGE_CHARS;

function fail(error: string, status: number) {
  return Response.json({ ok: false, error }, { status });
}

interface RawReply {
  id: string;
  quotes: string[];
  readings: string[];
  vagueWords: string[];
}

export async function POST(request: Request) {
  if (!allowRequest(`analyze:${visitorKey(request)}`, 12)) {
    return fail("You reached the limit for this minute. Please wait a moment.", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("We could not read that request.", 400);
  }

  const message = typeof (body as { message?: unknown })?.message === "string"
    ? ((body as { message: string }).message)
    : "";

  const trimmed = message.trim();

  if (trimmed.length < 10) {
    return fail("Please paste the client's message. It needs at least a sentence.", 400);
  }

  if (message.length > MAX_CHARS) {
    return fail(
      `That message is ${message.length.toLocaleString()} characters. The limit is ${MAX_CHARS.toLocaleString()}.`,
      413,
    );
  }

  let aiReplies: RawReply[] = [];
  let usedBackup = true;
  let aiProblem: string | undefined = geminiConfigured() ? undefined : PROBLEM_TEXT["no-key"];

  if (geminiConfigured()) {
    try {
      const raw = await askGemini(ANALYZE_SYSTEM, buildAnalyzePrompt(trimmed));
      const parsed = analyzeReplySchema.safeParse(parseJsonLoose(raw));
      if (parsed.success) {
        aiReplies = parsed.data.decisions;
        usedBackup = false;
      } else {
        console.warn("analyze: reply did not match the schema");
        aiProblem = PROBLEM_TEXT["bad-reply"];
      }
    } catch (error) {
      // Bad key, rate limits, timeouts and broken JSON all land here.
      console.warn("analyze: live AI failed:", error instanceof Error ? error.message : error);
      aiProblem = describeProblem(error);
      usedBackup = true;
    }
  }

  /* Dates and names in an imported conversation are not the client's words: hide them from the rules. */
  const masked = maskStamps(trimmed);
  const rules = masked === trimmed ? backupReview(trimmed) : backupReviewConversation(masked);
  const ruleById = new Map(rules.map((r) => [r.id, r]));
  const aiById = new Map(aiReplies.map((r) => [r.id, r]));

  const points: Point[] = DECISIONS.map((decision) => {
    const ai = aiById.get(decision.id);
    const rule = ruleById.get(decision.id);

    const rawQuotes = ai?.quotes?.length ? ai.quotes : rule?.quotes ?? [];
    const quotes = verifyQuotes(trimmed, rawQuotes);

    const readings = (ai?.readings?.length ? ai.readings : rule?.readings ?? [])
      .map((r) => r.trim())
      .filter((r) => r.length > 0)
      .slice(0, 2);

    const vagueWords = (ai?.vagueWords?.length ? ai.vagueWords : rule?.vagueWords ?? [])
      .map((v) => v.trim())
      .filter((v) => v.length > 0)
      .slice(0, 5);

    const verdict = labelFor(readings, quotes, vagueWords);

    return {
      id: decision.id,
      name: decision.name,
      label: verdict.label,
      reason: verdict.reason,
      quotes,
      readings,
      vagueWords: verdict.vague,
      question: decision.question,
      cost: decision.cost,
    };
  });

  const stats = points.reduce(
    (acc, point) => {
      acc[point.label] += 1;
      return acc;
    },
    { Confirmed: 0, Unclear: 0, Missing: 0 },
  );

  const payload: AnalyzeResponse = {
    ok: true,
    source: usedBackup ? "backup" : "gemini",
    message: trimmed,
    points,
    questions: rankQuestions(points),
    stats: {
      chars: trimmed.length,
      confirmed: stats.Confirmed,
      unclear: stats.Unclear,
      missing: stats.Missing,
    },
    notice: usedBackup
      ? `${aiProblem ?? PROBLEM_TEXT.timeout} The backup rules reviewed this message instead, using the same labelling rules.`
      : undefined,
    aiProblem: usedBackup ? aiProblem : undefined,
  };

  return Response.json(payload);
}

export function GET() {
  return fail("Use POST with a message.", 405);
}
