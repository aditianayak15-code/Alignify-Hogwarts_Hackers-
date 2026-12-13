import { DEFAULT_HOURS, type AgreementItem, type ScopeCategory, type ScopeItem } from "./records";

/**
 * Rule-based scope check, used when the AI is not available.
 * It splits the new request into sentences and compares each one with the agreed items.
 * It is cautious: anything it cannot place is a "clarification", never automatic scope creep.
 */

const STOP = new Set(
  "a an the and or but to of for in on at by with from is are be we you i it this that our your my me us please also can could would should will just want need like have has get make".split(
    " ",
  ),
);

/** Words that tie a sentence to one of the 11 decisions. */
const TOPIC_WORDS: Record<string, string[]> = {
  deliverable: ["website", "site", "app", "application", "store", "shop", "dashboard", "portal", "landing", "logo", "design"],
  pages: ["page", "pages", "screen", "screens", "section", "sections", "menu", "gallery", "blog", "about", "contact"],
  deadline: ["deadline", "date", "launch", "live", "ready", "week", "weeks", "month", "days", "monday", "friday", "tomorrow", "jan", "feb", "march", "april"],
  budget: ["budget", "price", "cost", "rupees", "rs", "inr", "₹", "lakh", "lakhs", "paid", "pay", "payment"],
  content: ["content", "text", "copy", "photos", "images", "pictures", "videos", "write", "writing"],
  revisions: ["revision", "revisions", "changes", "rounds", "feedback"],
  style: ["look", "style", "colour", "color", "colours", "theme", "font", "modern", "minimal", "dark", "light"],
  integrations: ["payment", "payments", "upi", "razorpay", "stripe", "login", "signup", "whatsapp", "booking", "cart", "checkout", "email", "sms", "api", "integration"],
  audience: ["customers", "users", "audience", "visitors", "students", "members"],
  references: ["like", "similar", "reference", "example", "inspired"],
  done: ["done", "complete", "finished", "handover", "launch", "hosting", "deploy", "domain"],
};

const CHANGE_WORDS = /\b(instead|change|changed|actually|rather|now want|no longer|replace|switch|move|shift|increase|decrease|reduce|extend|earlier|later|not\s+\w+\s+but)\b/i;
const CORRECTION_WORDS = /\b(sorry|i meant|we meant|typo|mistake|correction|correct that|should have said|i mean)\b/i;
const ADD_WORDS = /\b(also|add|adding|another|extra|plus|as well|new|more|additionally|one more)\b/i;
const QUESTION = /\?\s*$|\b(can you|could you|is it|does it|will it|what about|how about)\b/i;

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}₹\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w));
}

/** The agreed item a sentence is most about, with a simple overlap score. */
function bestMatch(sentence: string, items: AgreementItem[]): { item: AgreementItem | null; score: number } {
  const sw = new Set(words(sentence));
  let best: AgreementItem | null = null;
  let bestScore = 0;
  for (const item of items) {
    const topic = TOPIC_WORDS[item.id] ?? [];
    let score = 0;
    for (const w of topic) if (sw.has(w)) score += 2;
    for (const w of words(`${item.answer} ${item.name}`)) if (sw.has(w)) score += 1;
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return { item: best, score: bestScore };
}

/** Does the sentence say the same thing the agreement already says? */
function alreadyAgreed(sentence: string, item: AgreementItem): boolean {
  const sw = words(sentence);
  const aw = new Set(words(item.answer));
  if (aw.size === 0 || sw.length === 0) return false;
  const overlap = sw.filter((w) => aw.has(w)).length;
  return overlap / Math.max(3, aw.size) >= 0.6;
}

export function classifySentence(sentence: string, items: AgreementItem[]): ScopeItem {
  const { item, score } = bestMatch(sentence, items);
  const related = score >= 2 ? item : null;
  let category: ScopeCategory;
  let reason: string;

  if (related && alreadyAgreed(sentence, related) && !CHANGE_WORDS.test(sentence)) {
    category = "included";
    reason = `This is already in the agreement under “${related.name}”.`;
  } else if (related && CORRECTION_WORDS.test(sentence)) {
    category = "correction";
    reason = `The client is correcting what was said about “${related.name}”.`;
  } else if (related && CHANGE_WORDS.test(sentence)) {
    category = "change";
    reason = `This changes what was agreed for “${related.name}”.`;
  } else if (ADD_WORDS.test(sentence) && !QUESTION.test(sentence)) {
    category = "new";
    reason = related
      ? `This adds to “${related.name}” beyond what was agreed.`
      : "This asks for something the agreement does not mention.";
  } else if (related && !alreadyAgreed(sentence, related) && !QUESTION.test(sentence)) {
    category = "change";
    reason = `This is different from what was agreed for “${related.name}”.`;
  } else {
    category = "clarification";
    reason = related
      ? `This asks about “${related.name}”; it does not change the agreement by itself.`
      : "This does not clearly change the agreement. Ask the client what they mean.";
  }

  /* A new budget changes the price, not the amount of work. */
  const moneyOnly = related?.id === "budget" && (category === "change" || category === "correction");
  if (moneyOnly) reason = "This changes the agreed budget. It adds no work by itself, but the price and the scope must still match.";

  return {
    text: sentence,
    category,
    relatesTo: related?.id ?? null,
    agreedText: related?.answer ?? null,
    reason,
    hours: moneyOnly ? 0 : DEFAULT_HOURS[category],
  };
}

export function scopeCheckByRules(request: string, items: AgreementItem[]): ScopeItem[] {
  return splitSentences(request)
    .slice(0, 20)
    .map((sentence) => classifySentence(sentence, items));
}
