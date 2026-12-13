import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Server-only Gemini client.
 * - Reads GEMINI_API_KEY from the environment, and repairs the common Windows
 *   problem where `echo ... > .env.local` saved the file as UTF-16.
 * - Tries the configured model first, then falls back to other models.
 * - Every failure has a plain reason, so the app can tell you what went wrong.
 */

const TIMEOUT_MS = 20_000;
const TOTAL_BUDGET_MS = 45_000;
const API_BASE = process.env.GEMINI_API_BASE || "https://generativelanguage.googleapis.com";

const FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.5-flash"];

export type GeminiProblem = "no-key" | "bad-key" | "quota" | "model" | "timeout" | "network" | "bad-reply";

export class GeminiError extends Error {
  constructor(
    public kind: GeminiProblem,
    message: string,
  ) {
    super(message);
    this.name = "GeminiError";
  }
}

/** A short sentence for the screen, for each kind of failure. */
export const PROBLEM_TEXT: Record<GeminiProblem, string> = {
  "no-key":
    "No Gemini key was found. Put GEMINI_API_KEY=your_key in .env.local in the project folder, then restart npm run dev.",
  "bad-key":
    "Gemini rejected the API key. Copy a fresh key from aistudio.google.com into .env.local, then restart npm run dev.",
  quota: "Gemini's free limit was reached for now. Wait a minute and try again.",
  model: "The Gemini model name was not accepted. Remove GEMINI_MODEL from .env.local to use the default.",
  timeout: "Gemini took too long to answer.",
  network: "The server could not reach Gemini. Check the internet connection.",
  "bad-reply": "Gemini answered, but not in the expected format.",
};

let lastProblem: { kind: GeminiProblem; detail: string; at: string } | null = null;

export function lastGeminiProblem() {
  return lastProblem;
}

function cleanKey(value: string | undefined | null): string {
  if (!value) return "";
  return value
    .replace(/^﻿/, "")
    .replace(/\u0000/g, "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim();
}

/** Read KEY=value from a .env file, whatever encoding Windows saved it in. */
function readKeyFromFile(file: string): string {
  try {
    if (!existsSync(file)) return "";
    const bytes = readFileSync(file);
    let text: string;
    if (bytes[0] === 0xff && bytes[1] === 0xfe) text = bytes.subarray(2).toString("utf16le");
    else if (bytes[0] === 0xfe && bytes[1] === 0xff) text = bytes.subarray(2).swap16().toString("utf16le");
    else text = bytes.toString("utf8");
    for (const line of text.replace(/\u0000/g, "").split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?GEMINI_API_KEY\s*=\s*(.*)$/);
      if (match) return cleanKey(match[1]);
    }
  } catch {
    // No file system (for example on some hosts). The environment variable is used instead.
  }
  return "";
}

let cachedKey: { value: string; source: "env" | "file" | "none" } | null = null;

export function geminiKey(): { value: string; source: "env" | "file" | "none" } {
  const fromEnv = cleanKey(process.env.GEMINI_API_KEY);
  if (fromEnv && !/^your[_ -]?key/i.test(fromEnv)) return { value: fromEnv, source: "env" };
  if (cachedKey) return cachedKey;

  const root = process.cwd();
  for (const name of [".env.local", ".env"]) {
    const value = readKeyFromFile(path.join(root, name));
    if (value && !/^your[_ -]?key/i.test(value)) {
      cachedKey = { value, source: "file" };
      return cachedKey;
    }
  }
  return { value: "", source: "none" };
}

export function geminiConfigured(): boolean {
  return geminiKey().value.length > 0;
}

export function geminiModels(): string[] {
  const chosen = (process.env.GEMINI_MODEL || "").trim();
  return [...new Set([chosen, ...FALLBACK_MODELS].filter(Boolean))];
}

function classify(status: number, detail: string): GeminiProblem {
  const text = detail.toLowerCase();
  if (status === 401 || status === 403 || text.includes("api key") || text.includes("api_key")) return "bad-key";
  if (status === 429 || text.includes("quota") || text.includes("resource_exhausted")) return "quota";
  if (status === 404 || text.includes("not found") || text.includes("is not supported")) return "model";
  return "network";
}

/** One part of a Gemini request: text, or inline media such as a WAV recording. */
export type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } };

async function requestOnce(model: string, system: string, parts: GeminiPart[], timeoutMs: number): Promise<string> {
  const key = geminiKey().value;
  if (!key) throw new GeminiError("no-key", "no key");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response: Response;
    try {
      response = await fetch(`${API_BASE}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        signal: controller.signal,
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 8192,
            responseMimeType: "application/json",
          },
        }),
      });
    } catch (error) {
      if (controller.signal.aborted) throw new GeminiError("timeout", `${model} timed out`);
      throw new GeminiError("network", error instanceof Error ? error.message : "fetch failed");
    }

    if (!response.ok) {
      let detail = "";
      try {
        const body = (await response.json()) as { error?: { message?: string; status?: string } };
        detail = `${body.error?.status ?? ""} ${body.error?.message ?? ""}`.trim();
      } catch {
        detail = response.statusText;
      }
      throw new GeminiError(classify(response.status, detail), `${model} -> HTTP ${response.status}: ${detail}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        finishReason?: string;
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
      promptFeedback?: { blockReason?: string };
    };

    const candidate = data.candidates?.[0];
    const text = candidate?.content?.parts
      ?.filter((part) => !part.thought)
      .map((part) => part.text ?? "")
      .join("")
      .trim();

    if (!text) {
      const why = data.promptFeedback?.blockReason || candidate?.finishReason || "empty";
      throw new GeminiError("bad-reply", `${model} returned no text (${why})`);
    }
    return text;
  } catch (error) {
    if (error instanceof GeminiError) throw error;
    if (controller.signal.aborted) throw new GeminiError("timeout", `${model} timed out`);
    throw new GeminiError("network", error instanceof Error ? error.message : String(error));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ask Gemini. Tries each model in turn when one is missing, busy or slow.
 * Stops at once when the key itself is wrong, because no model will accept it.
 */
export async function askGemini(system: string, prompt: string): Promise<string> {
  return askGeminiParts(system, [{ text: prompt }]);
}

/** Like askGemini, but with any parts (for example audio plus instructions). */
export async function askGeminiParts(system: string, parts: GeminiPart[], timeoutMs = TIMEOUT_MS): Promise<string> {
  if (!geminiConfigured()) {
    lastProblem = { kind: "no-key", detail: "GEMINI_API_KEY not found", at: new Date().toISOString() };
    throw new GeminiError("no-key", "no key");
  }

  const started = Date.now();
  let lastError: GeminiError | null = null;

  for (const model of geminiModels()) {
    const left = TOTAL_BUDGET_MS - (Date.now() - started);
    if (left < 4_000) break;
    try {
      const text = await requestOnce(model, system, parts, Math.min(timeoutMs, left));
      lastProblem = null;
      return text;
    } catch (error) {
      const failure =
        error instanceof GeminiError ? error : new GeminiError("network", String(error));
      lastError = failure;
      console.warn(`[gemini] ${failure.kind}: ${failure.message}`);
      if (failure.kind === "bad-key" || failure.kind === "no-key") break;
    }
  }

  const final = lastError ?? new GeminiError("timeout", "no time left");
  lastProblem = { kind: final.kind, detail: final.message, at: new Date().toISOString() };
  throw final;
}

/** Explain a failure in one sentence for the screen. */
export function describeProblem(error: unknown): string {
  if (error instanceof GeminiError) return PROBLEM_TEXT[error.kind];
  return PROBLEM_TEXT.network;
}
