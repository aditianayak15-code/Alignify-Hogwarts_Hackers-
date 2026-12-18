import { askGeminiParts, describeProblem, geminiConfigured, PROBLEM_TEXT } from "@/lib/gemini";
import { allowRequest, visitorKey } from "@/lib/limiter";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * What kind of audio this is, from its first bytes. WAV comes from the in-app recorder;
 * OGG/Opus is a WhatsApp voice note from an imported chat.
 */
function audioType(b: Uint8Array): string | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length < 12) return null;
  if (looksLikeWav(b)) return "audio/wav";
  if (ascii(0, 4) === "OggS") return "audio/ogg";
  if (ascii(0, 4) === "fLaC") return "audio/flac";
  if (ascii(0, 3) === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return "audio/mp3";
  return null;
}

/** One recording piece: 16 kHz mono WAV of ~100 seconds (about 3.2 MB), or one voice note. */
const MAX_BYTES = 4_000_000;

const SYSTEM = [
  "You are a careful speech-to-text transcriber for Indian business conversations.",
  "Detect the language yourself. The speaker may use English, Hindi, Hinglish (Hindi and English",
  "mixed in one sentence) or another Indian language, and may switch language mid-sentence.",
  "",
  "Rules:",
  "1. Transcribe exactly what was said. Do NOT translate anything into another language.",
  "2. Keep code-switching as spoken: English words stay English, Hindi words stay Hindi.",
  "3. SCRIPT_RULE",
  "4. Keep technical terms, product and brand names, numbers, amounts and dates. Write numbers as digits",
  "   (for example 40,000 or 15 March) when the speaker says an amount or date.",
  "5. Add normal punctuation. Leave out filler sounds such as um and uh. Do not add or summarise anything.",
  "6. If there is no clear speech, return an empty text.",
  '7. Reply with JSON only: {"text": "...", "languages": ["English", "Hindi"]}',
].join("\n");

const SCRIPT_RULES: Record<string, string> = {
  roman:
    "Write Hindi words in Roman (English) letters the way people type Hinglish in India, for example: 'humein ek website chahiye jo jaldi ready ho'.",
  native:
    "Write Hindi words in Devanagari and other Indian languages in their own script. Keep English words in English letters.",
};

function looksLikeWav(bytes: Uint8Array) {
  return (
    bytes.length > 44 &&
    String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === "RIFF" &&
    String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === "WAVE"
  );
}

export async function POST(request: Request) {
  if (!allowRequest(`transcribe:${visitorKey(request)}`, 20)) {
    return Response.json({ ok: false, error: "Too many requests. Wait a minute." }, { status: 429 });
  }
  if (!geminiConfigured()) {
    return Response.json({ ok: false, error: PROBLEM_TEXT["no-key"] });
  }

  const url = new URL(request.url);
  const script = url.searchParams.get("script") === "native" ? "native" : "roman";

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await request.arrayBuffer());
  } catch {
    return Response.json({ ok: false, error: "The recording could not be read." }, { status: 400 });
  }
  if (bytes.length > MAX_BYTES) {
    return Response.json({ ok: false, error: "This recording piece is too long." }, { status: 413 });
  }
  const mimeType = audioType(bytes);
  if (!mimeType) {
    return Response.json(
      { ok: false, error: "This audio format can't be transcribed. Use a WAV, OGG/Opus (WhatsApp voice note), MP3 or FLAC file." },
      { status: 400 },
    );
  }

  try {
    const raw = await askGeminiParts(
      SYSTEM.replace("SCRIPT_RULE", SCRIPT_RULES[script]),
      [
        { inlineData: { mimeType, data: Buffer.from(bytes).toString("base64") } },
        { text: "Transcribe this recording now, following the rules." },
      ],
      40_000,
    );
    const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "");
    let parsed: { text?: unknown; languages?: unknown };
    try {
      parsed = JSON.parse(cleaned) as { text?: unknown; languages?: unknown };
    } catch {
      return Response.json({ ok: false, error: PROBLEM_TEXT["bad-reply"] });
    }
    const text = typeof parsed.text === "string" ? parsed.text.trim().slice(0, 6000) : "";
    const languages = Array.isArray(parsed.languages)
      ? parsed.languages.filter((l): l is string => typeof l === "string").slice(0, 4)
      : [];
    return Response.json({ ok: true, text, languages });
  } catch (error) {
    return Response.json({ ok: false, error: describeProblem(error) });
  }
}
