import { z } from "zod";
import { askGemini, describeProblem, geminiConfigured, PROBLEM_TEXT } from "@/lib/gemini";
import { allowRequest, visitorKey } from "@/lib/limiter";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  text: z.string().min(3).max(6000),
  /** The language the browser listened for, for example "hi-IN". */
  lang: z.string().max(12).optional(),
});

const Reply = z.object({ text: z.string().min(1) });

const SYSTEM = [
  "You turn a spoken transcript into clear written English, the way the speaker meant it.",
  "The speaker may use English, Hindi, Hinglish (Hindi and English mixed) or another Indian language,",
  "and the transcript may be in Devanagari or another script, or contain speech-recognition mistakes.",
  "",
  "Rules:",
  "1. Write what the person MEANT, in natural English sentences. Do not translate word by word.",
  "2. Keep every requirement, number, amount, date, name, page, feature and tool they mention.",
  "3. Keep vague words vague. 'jaldi' or 'soon' stays 'soon'; 'modern', 'flexible', 'maybe' stay as they are.",
  "   Never turn something vague into something precise. Never add details that were not said.",
  "4. Keep doubts and options: 'maybe X or Y' stays 'maybe X or Y'.",
  "5. Fix obvious mishearings only when the meaning is clear from context.",
  "6. Write in first person as the client said it ('We need...').",
  "7. Reply with JSON only: {\"text\": \"...\"}",
].join("\n");

export async function POST(request: Request) {
  if (!allowRequest(`tidy:${visitorKey(request)}`, 12)) {
    return Response.json({ ok: false, error: "Too many requests. Wait a minute." }, { status: 429 });
  }

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await request.json());
  } catch {
    return Response.json({ ok: false, error: "Send between 3 and 6,000 characters." }, { status: 400 });
  }

  if (!geminiConfigured()) {
    return Response.json({ ok: false, error: PROBLEM_TEXT["no-key"] });
  }

  try {
    const raw = await askGemini(
      SYSTEM,
      `Language the browser listened for: ${body.lang ?? "unknown"}\n\nTranscript:\n"""${body.text}"""`,
    );
    const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "");
    const parsed = Reply.safeParse(JSON.parse(cleaned));
    if (!parsed.success) return Response.json({ ok: false, error: PROBLEM_TEXT["bad-reply"] });
    return Response.json({ ok: true, text: parsed.data.text.trim().slice(0, 6000) });
  } catch (error) {
    return Response.json({ ok: false, error: describeProblem(error) });
  }
}
