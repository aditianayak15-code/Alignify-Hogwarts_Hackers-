/**
 * Import whole conversations: a WhatsApp chat export, an email thread, or a written brief.
 *
 * Every source becomes a list of messages with who sent it and when. The messages are turned into
 * one transcript, one message per line, in time order:
 *
 *   [12 Jan 2026, 10:15] Riya: We need the menu page only
 *
 * That transcript is what gets reviewed. Because each quote the review finds has its position in
 * the transcript, we can always say which message and date a decision came from, and spot when
 * the client said one thing and later another (latest answer wins, the change is flagged).
 */

import type { QuoteHit } from "./quotes";

export interface ConvMessage {
  /** When it was sent, as an ISO string, if the source says. */
  at: string | null;
  /** Short label for the source position when there is no date, e.g. "page 2". */
  where?: string;
  sender: string;
  text: string;
  /** Media in the message (voice note, image, document), by file name. */
  attachment?: string;
  /** True for a voice note's transcript. */
  voice?: boolean;
}

export interface Conversation {
  kind: "whatsapp" | "email" | "document" | "text";
  name: string;
  messages: ConvMessage[];
  /** Plain warnings for the person importing: skipped lines, untranscribed voice notes, cut-off messages. */
  notes: string[];
}

/* ------------------------------------------------------------------ */
/* WhatsApp                                                            */
/* ------------------------------------------------------------------ */

const INVISIBLE = /[‎‏‪-‮⁦-⁩﻿]/g;

/* Android:  12/01/26, 10:15 pm - Riya: text      (also 24-hour, also 2026)
   iOS:      [12/01/26, 10:15:32 PM] Riya: text   */
const ANDROID = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]\.?\s?m\.?)?\s+[-–]\s+(.*)$/i;
const IOS = /^\[(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]\.?\s?m\.?)?\]\s+(.*)$/i;

interface RawLine {
  a: number;
  b: number;
  y: number;
  h: number;
  m: number;
  s: number;
  rest: string;
}

function headerOf(line: string): RawLine | null {
  const clean = line.replace(INVISIBLE, "").replace(/ | /g, " ").trimEnd();
  const m = IOS.exec(clean) ?? ANDROID.exec(clean);
  if (!m) return null;
  let h = Number(m[4]);
  const ampm = (m[7] ?? "").toLowerCase().replace(/[.\s]/g, "");
  if (ampm === "pm" && h < 12) h += 12;
  if (ampm === "am" && h === 12) h = 0;
  let y = Number(m[3]);
  if (y < 100) y += 2000;
  return { a: Number(m[1]), b: Number(m[2]), y, h, m: Number(m[5]), s: Number(m[6] ?? 0), rest: m[8] };
}

const ATTACHED_IOS = /<attached:\s*([^>]+)>/i;
const ATTACHED_ANDROID = /^(.+?\.\w{2,5})\s+\(file attached\)/i;
const VOICE_FILE = /(PTT-|AUDIO|\.opus$|\.ogg$|\.m4a$|\.mp3$|\.aac$|\.wav$)/i;

export function isVoiceFile(name: string): boolean {
  return VOICE_FILE.test(name) && /\.(opus|ogg|m4a|mp3|aac|wav)$/i.test(name);
}

/**
 * Parse a WhatsApp "Export chat" text file. Works with Android and iPhone exports, 12 and 24 hour
 * clocks, and messages that run over several lines. System lines (encryption notice, "X added Y")
 * are skipped. Dates are read day-first unless the file shows they must be month-first.
 */
export function parseWhatsApp(text: string, name = "WhatsApp chat"): Conversation {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const raws: Array<{ head: RawLine; body: string[] }> = [];
  let orphan = 0;
  for (const line of lines) {
    const head = headerOf(line);
    if (head) raws.push({ head, body: [head.rest] });
    else if (raws.length) raws[raws.length - 1].body.push(line.replace(INVISIBLE, ""));
    else if (line.trim()) orphan += 1;
  }

  /* Day-first (India, UK) unless some date only makes sense month-first (US). */
  const monthFirst = raws.some((r) => r.head.b > 12) && !raws.some((r) => r.head.a > 12);

  const messages: ConvMessage[] = [];
  let system = 0;
  let media = 0;
  for (const { head, body } of raws) {
    const [day, month] = monthFirst ? [head.b, head.a] : [head.a, head.b];
    const date = new Date(head.y, month - 1, day, head.h, head.m, head.s);
    const at = Number.isNaN(date.getTime()) ? null : date.toISOString();
    const full = body.join("\n");
    const colon = full.indexOf(": ");
    /* "Name: text". Without it, it is a system line such as the encryption notice. */
    if (colon <= 0 || colon > 60) {
      system += 1;
      continue;
    }
    const sender = full.slice(0, colon).replace(INVISIBLE, "").trim();
    let msg = full.slice(colon + 2).replace(INVISIBLE, "").trim();
    let attachment: string | undefined;
    const ios = ATTACHED_IOS.exec(msg);
    const android = ATTACHED_ANDROID.exec(msg);
    if (ios) {
      attachment = ios[1].trim();
      msg = msg.replace(ATTACHED_IOS, "").trim();
    } else if (android) {
      attachment = android[1].trim();
      msg = msg.replace(ATTACHED_ANDROID, "").trim();
    }
    if (/^<?(media omitted|image omitted|audio omitted|video omitted|sticker omitted|document omitted|gif omitted)>?$/i.test(msg)) {
      media += 1;
      msg = "";
      attachment = attachment ?? "media";
    }
    if (/^(this message was deleted|you deleted this message)$/i.test(msg)) continue;
    if (!msg && !attachment) continue;
    messages.push({ at, sender, text: msg, attachment });
  }

  const notes: string[] = [];
  if (raws.length === 0) notes.push("No WhatsApp messages were found. Export the chat from WhatsApp (⋮ → More → Export chat) and choose that file.");
  if (orphan) notes.push(`${orphan} line(s) before the first message were skipped.`);
  if (system) notes.push(`${system} system line(s) (like the encryption notice) were skipped.`);
  if (media) notes.push(`${media} message(s) were media that the export left out ("Media omitted"). Export "with media" to include voice notes.`);
  return { kind: "whatsapp", name, messages, notes };
}

/* ------------------------------------------------------------------ */
/* Email thread                                                        */
/* ------------------------------------------------------------------ */

const ON_WROTE = /^\s*>*\s*On\s+(.{6,240}?)\s+wrote:\s*$/i;

/** "Tue, 13 Jan 2026 at 10:00, Princi <p@x.com>" → date part and sender part. */
function splitOnWrote(inner: string): { date: string; sender: string } {
  const lt = inner.indexOf("<");
  const cut = inner.lastIndexOf(",", lt >= 0 ? lt : inner.length);
  if (cut < 0) return { date: inner, sender: "" };
  return { date: inner.slice(0, cut), sender: inner.slice(cut + 1) };
}
const FROM_LINE = /^\s*>*\s*From:\s*(.+)$/i;
const DATE_LINE = /^\s*>*\s*(?:Sent|Date):\s*(.+)$/i;
const HEADER_SKIP = /^\s*>*\s*(?:To|Cc|Bcc|Subject|Reply-To):/i;

function cleanName(s: string): string {
  const m = /^"?([^"<]+?)"?\s*<[^>]+>/.exec(s.trim());
  const name = (m ? m[1] : s).trim().replace(/^["']|["']$/g, "");
  const email = /<([^>]+)>/.exec(s)?.[1] ?? (/\S+@\S+/.exec(s)?.[0] ?? "");
  return name && !name.includes("@") ? name : email.split("@")[0] || name || "Unknown";
}

function parseLooseDate(s: string): string | null {
  const cleaned = s
    .replace(/\bat\b/gi, " ")
    .replace(/,/g, " ")
    .replace(/^\s*(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?\s+/i, "")
    .replace(/(\d)(st|nd|rd|th)\b/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  const t = Date.parse(cleaned);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

/**
 * Parse an email thread pasted as text (newest first, the way mail apps quote replies).
 * Splits on "On …, X wrote:" lines and on "From: / Sent:" header blocks. Quoted ">" markers,
 * signatures after "-- " and the headers themselves are dropped. The messages come back oldest first.
 */
export function parseEmailThread(text: string, name = "Email thread"): Conversation {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  type Block = { sender: string; at: string | null; body: string[] };
  const blocks: Block[] = [{ sender: "", at: null, body: [] }];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const wrote = ON_WROTE.exec(line);
    if (wrote) {
      const parts = splitOnWrote(wrote[1]);
      blocks.push({ sender: cleanName(parts.sender), at: parseLooseDate(parts.date), body: [] });
      i += 1;
      continue;
    }
    const from = FROM_LINE.exec(line);
    if (from) {
      const block: Block = { sender: cleanName(from[1]), at: null, body: [] };
      i += 1;
      while (i < lines.length && (DATE_LINE.test(lines[i]) || HEADER_SKIP.test(lines[i]))) {
        const d = DATE_LINE.exec(lines[i]);
        if (d) block.at = parseLooseDate(d[1]);
        i += 1;
      }
      /* The top message of a pasted thread may carry its own From/Date header. */
      if (blocks.length === 1 && blocks[0].body.join("").trim() === "") blocks[0] = block;
      else blocks.push(block);
      continue;
    }
    blocks[blocks.length - 1].body.push(line);
    i += 1;
  }

  const messages: ConvMessage[] = [];
  for (const b of blocks) {
    const body: string[] = [];
    for (const raw of b.body) {
      const l = raw.replace(/^\s*(>\s?)+/, "");
      if (/^--\s*$/.test(l) || /^(sent from my|get outlook for)/i.test(l.trim())) break;
      body.push(l);
    }
    const text = body.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    if (!text) continue;
    messages.push({ at: b.at, sender: b.sender || "Latest email", text });
  }
  /* Mail apps put the newest on top. */
  messages.reverse();
  const notes: string[] = [];
  if (messages.length <= 1) notes.push("Only one email was found. If this is a thread, paste it with the “On …, … wrote:” or “From: / Sent:” lines included.");
  if (messages.some((m) => !m.at)) notes.push("Some emails had no readable date; they are kept in thread order.");
  return { kind: "email", name, messages, notes };
}

/* ------------------------------------------------------------------ */
/* A written brief (PDF, Word, text)                                    */
/* ------------------------------------------------------------------ */

/** One message per page (PDF) or one for the whole document. */
export function documentConversation(name: string, pages: string[], at: string | null): Conversation {
  const messages: ConvMessage[] = pages
    .map((p, i) => ({ at, where: pages.length > 1 ? `page ${i + 1}` : undefined, sender: name, text: p.replace(/\s+\n/g, "\n").trim() }))
    .filter((m) => m.text.length > 0);
  const notes = messages.length === 0 ? [`No text was found in ${name}. If it is a scanned image, paste the text instead.`] : [];
  return { kind: "document", name, messages, notes };
}

/* ------------------------------------------------------------------ */
/* Transcript and where each quote came from                            */
/* ------------------------------------------------------------------ */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function stamp(m: Pick<ConvMessage, "at" | "where">): string {
  if (m.at) {
    const d = new Date(m.at);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  return m.where ?? "undated";
}

/** One line per message: "[12 Jan 2026, 10:15] Riya: text". Line breaks inside a message become " / ". */
export function lineOf(m: ConvMessage): string {
  const body = m.text.replace(/\s*\n+\s*/g, " / ").replace(/\s{2,}/g, " ").trim();
  const voice = m.voice ? "(voice note) " : "";
  return `[${stamp(m)}] ${m.sender.replace(/[[\]:]/g, " ").trim() || "Unknown"}: ${voice}${body}`;
}

export interface TranscriptResult {
  text: string;
  /** Messages included (the newest ones, if the limit cut older ones). */
  used: number;
  /** Older messages left out to stay within the limit. */
  dropped: number;
}

/**
 * Build the transcript to review, oldest first. If it is longer than `limit`, the OLDEST messages
 * are left out: the latest answers are the ones that count.
 */
export function buildTranscript(messages: ConvMessage[], limit: number): TranscriptResult {
  const lines = messages.filter((m) => m.text.trim()).map(lineOf);
  const kept: string[] = [];
  let size = 0;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const add = lines[i].length + (kept.length ? 1 : 0);
    if (size + add > limit) break;
    kept.unshift(lines[i]);
    size += add;
  }
  return { text: kept.join("\n"), used: kept.length, dropped: lines.length - kept.length };
}

const LINE = /^\[([^\]]{1,40})\] ([^:\n]{1,80}): (\(voice note\) )?(.*)$/;

export interface SourceLine {
  index: number;
  stamp: string;
  sender: string;
  voice: boolean;
  start: number;
  end: number;
}

/** Read a transcript back into its lines. Returns null for an ordinary (non-conversation) message. */
export function transcriptLines(message: string): SourceLine[] | null {
  const out: SourceLine[] = [];
  let pos = 0;
  const lines = message.split("\n");
  let matched = 0;
  for (const [i, line] of lines.entries()) {
    const m = LINE.exec(line);
    if (m) {
      matched += 1;
      out.push({ index: i + 1, stamp: m[1], sender: m[2].trim(), voice: Boolean(m[3]), start: pos, end: pos + line.length });
    }
    pos += line.length + 1;
  }
  /* Most lines must look like messages, or this is just a message that happens to contain brackets. */
  if (matched < 2 || matched < lines.filter((l) => l.trim()).length * 0.6) return null;
  return out;
}

export interface QuoteSource {
  quote: QuoteHit;
  source: SourceLine | null;
}

export function sourcesOf(message: string, quotes: QuoteHit[]): QuoteSource[] | null {
  const lines = transcriptLines(message);
  if (!lines) return null;
  return quotes
    .map((q) => ({ quote: q, source: lines.find((l) => q.start >= l.start && q.start < l.end) ?? null }))
    .sort((a, b) => (a.source?.index ?? 0) - (b.source?.index ?? 0));
}

/* ------------------------------------------------------------------ */
/* Change of mind                                                      */
/* ------------------------------------------------------------------ */

const CHANGE_WORDS =
  /\b(actually|instead|change(?:d)?|no longer|not anymore|scratch that|rather|make it|let'?s do|let'?s go with|update[d]?|revised?|cancel|drop|skip|forget|switch|nahi)\b/i;

/** Numbers, rupee amounts, dates and weekday/month words: the parts of an answer that can contradict. */
export function factsOf(text: string): string[] {
  const t = text.toLowerCase().replace(/,(?=\d{3}\b)/g, "");
  const out = new Set<string>();
  for (const m of t.matchAll(/(?:₹|rs\.?|inr)?\s?(\d+(?:\.\d+)?)\s?(k|lakh|lac|thousand|pages?|days?|weeks?|months?|screens?|rounds?|revisions?)?/g)) {
    if (m[1]) out.add(`${m[1]}${m[2] ? m[2].replace(/s$/, "") : ""}`);
  }
  for (const m of t.matchAll(/\b(mon|tues|wednes|thurs|fri|satur|sun)day\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/g)) out.add(m[0]);
  for (const w of ["only", "not", "no ", "without", "both", "all", "none"]) if (t.includes(w)) out.add(`~${w.trim()}`);
  return [...out];
}

export interface ChangeOfMind {
  earlier: QuoteSource;
  latest: QuoteSource;
  why: string;
}

/**
 * Did the client say one thing and later another about the same decision? Looks only at quotes
 * from different messages. It never decides for the person: it flags the pair so they confirm.
 */
export function changeOfMind(sources: QuoteSource[]): ChangeOfMind | null {
  const dated = sources.filter((s) => s.source);
  if (dated.length < 2) return null;
  const latest = dated[dated.length - 1];
  for (let i = dated.length - 2; i >= 0; i -= 1) {
    const earlier = dated[i];
    if (earlier.source!.index === latest.source!.index) continue;
    const a = factsOf(earlier.quote.text);
    const b = factsOf(latest.quote.text);
    const numA = a.filter((x) => !x.startsWith("~"));
    const numB = b.filter((x) => !x.startsWith("~"));
    if (numA.length && numB.length && !numA.some((x) => numB.includes(x))) {
      return { earlier, latest, why: "The details (numbers, dates or amounts) are different." };
    }
    if (CHANGE_WORDS.test(latest.quote.text)) {
      return { earlier, latest, why: "The later message reads like a change of plan." };
    }
    const polarity = (f: string[]) => f.includes("~not") || f.includes("~no") || f.includes("~without") || f.includes("~none");
    if (polarity(a) !== polarity(b)) return { earlier, latest, why: "One message says yes and the other says no." };
  }
  return null;
}

/**
 * The same text with every "[date] Sender: " prefix replaced by spaces, so rule-based checks
 * don't read the dates and names as part of what the client said. Same length, so positions match.
 * Returns the message unchanged when it is not a conversation transcript.
 */
export function maskStamps(message: string): string {
  if (!transcriptLines(message)) return message;
  return message
    .split("\n")
    .map((line) => {
      const m = /^\[[^\]]{1,40}\] [^:\n]{1,80}: (\(voice note\) )?/.exec(line);
      return m ? " ".repeat(m[0].length) + line.slice(m[0].length) : line;
    })
    .join("\n");
}
