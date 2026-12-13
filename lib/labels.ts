import type { QuoteHit } from "./quotes";

export type Label = "Confirmed" | "Unclear" | "Missing";

/**
 * Words that leave a point open even when the client mentions it.
 * "Soon", "modern" or "flexible" are not answers a developer can build or price.
 */
export const VAGUE_WORDS = [
  "soon",
  "asap",
  "urgent",
  "quickly",
  "fast",
  "sometime",
  "modern",
  "nice",
  "clean",
  "attractive",
  "beautiful",
  "professional",
  "simple",
  "creative",
  "eye-catching",
  "world-class",
  "reasonable",
  "affordable",
  "cheap",
  "flexible",
  "negotiable",
  "some",
  "few",
  "several",
  "many",
  "multiple",
  "minimal",
  "whatever",
  "maybe",
  "probably",
  "perhaps",
  "possibly",
  "roughly",
  "approximately",
  "around",
  "hopefully",
  "etc",
  "tbd",
];

function hasWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, "iu").test(text);
}

/** Vague words that really appear inside the client's quoted words. */
export function vagueWordsIn(quotes: QuoteHit[], extra: string[] = []): string[] {
  const text = quotes.map((q) => q.text).join(" ");
  if (!text) return [];
  const candidates = [...VAGUE_WORDS, ...extra.map((w) => w.toLowerCase().trim())].filter(
    (w) => w.length > 1,
  );
  const found: string[] = [];
  for (const word of candidates) {
    if (!found.includes(word) && hasWord(text, word)) found.push(word);
  }
  return found.slice(0, 5);
}

export interface LabelResult {
  label: Label;
  /** One plain sentence that explains the label, shown on the card. */
  reason: string;
  /** Vague words found in the client's own words. */
  vague: string[];
}

/**
 * Fixed rules. The AI never decides a label; it only suggests quotes and readings.
 *
 * 1. MISSING   - no exact words from the client's message cover this point.
 *                (A reading without a real quote is a guess, so it does not count.)
 * 2. UNCLEAR   - the client mentions it, but the words allow two readings,
 *                give no usable answer, or contain a vague word such as "soon".
 * 3. CONFIRMED - the client mentions it, exactly one reading fits,
 *                and the quoted words contain no vague word.
 */
export function labelFor(
  readings: string[],
  quotes: QuoteHit[],
  vagueHints: string[] = [],
): LabelResult {
  const usable = readings.filter((r) => typeof r === "string" && r.trim().length > 0);
  const vague = vagueWordsIn(quotes, vagueHints);

  if (quotes.length === 0) {
    return {
      label: "Missing",
      reason: "The client's message does not mention this, so nothing is assumed. Ask the client.",
      vague: [],
    };
  }

  if (vague.length > 0) {
    return {
      label: "Unclear",
      reason: `The client mentions it, but "${vague.join('", "')}" can mean different things to each side.`,
      vague,
    };
  }

  if (usable.length >= 2) {
    return {
      label: "Unclear",
      reason: `The client mentions it, but the words fit ${usable.length} different answers.`,
      vague,
    };
  }

  if (usable.length === 0) {
    return {
      label: "Unclear",
      reason: "The client mentions it, but the words do not give an answer you can build or price.",
      vague,
    };
  }

  return {
    label: "Confirmed",
    reason: "The client's own words state one clear answer, and the quote proves it.",
    vague: [],
  };
}
