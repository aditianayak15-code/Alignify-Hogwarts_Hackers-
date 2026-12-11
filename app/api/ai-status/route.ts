import { askGemini, describeProblem, geminiKey, geminiModels, GeminiError } from "@/lib/gemini";
import { allowRequest, visitorKey } from "@/lib/limiter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Open http://localhost:5300/api/ai-status to check the Gemini setup.
 * It never shows the full key.
 */
export async function GET(request: Request) {
  if (!allowRequest(`status:${visitorKey(request)}`, 12)) {
    return Response.json({ ok: false, error: "Too many checks. Wait a minute." }, { status: 429 });
  }

  const key = geminiKey();
  const preview = key.value ? `${key.value.slice(0, 4)}…${key.value.slice(-4)} (${key.value.length} characters)` : null;

  const base = {
    keyFound: key.value.length > 0,
    keySource:
      key.source === "env"
        ? "Loaded normally from .env.local"
        : key.source === "file"
          ? "Recovered from .env.local (the file was saved in the wrong format, but it still works)"
          : "Not found",
    keyPreview: preview,
    modelsTried: geminiModels(),
  };

  if (!base.keyFound) {
    return Response.json({ ...base, ok: false, error: describeProblem(new GeminiError("no-key", "")) });
  }

  try {
    const started = Date.now();
    const raw = await askGemini('Reply with JSON only: {"ok":true}', "Health check. Reply now.");
    return Response.json({
      ...base,
      ok: true,
      message: "Gemini is working.",
      replyMs: Date.now() - started,
      reply: raw.slice(0, 80),
    });
  } catch (error) {
    return Response.json({
      ...base,
      ok: false,
      error: describeProblem(error),
      detail: error instanceof Error ? error.message.slice(0, 300) : String(error),
    });
  }
}
