/**
 * Client links without a database.
 * The questions (and later the client's answers) travel inside the link, after
 * the "#". Browsers never send that part to the server, so nothing is stored.
 */

export interface ClientQuestion {
  /** Decision id, for example "deadline". */
  i: string;
  /** Decision name, for example "Deadline". */
  n: string;
  /** The question the client sees. */
  t: string;
  /** Answer options the client can tap. Never includes the developer's locked answer as a hint. */
  o: string[];
}

export interface ClientLinkPayload {
  v: 1;
  /** Project id on the developer's device. */
  p: string;
  /** Link id, so the developer can revoke it. */
  k?: string;
  /** When the link stops working (ISO time). */
  x?: string;
  /** Project name. */
  n: string;
  /** Developer's name (optional). */
  d?: string;
  q: ClientQuestion[];
}

export interface ClientAnswerItem {
  i: string;
  /** Index of the chosen option, or -1 for the client's own words. */
  o: number;
  /** The answer as text. */
  t: string;
  /** True when the client has not decided yet. */
  u?: boolean;
}

export interface ClientReplyPayload {
  v: 1;
  p: string;
  /** The link this reply came from. */
  k?: string;
  /** Client's name (optional). */
  c?: string;
  a: ClientAnswerItem[];
  /** When the client sent it (ISO time). */
  at: string;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function streamBytes(input: Uint8Array, stream: GenericTransformStream): Promise<Uint8Array> {
  const body = new Blob([input as BlobPart]).stream().pipeThrough(stream as unknown as TransformStream<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(body).arrayBuffer());
}

/** Turn data into a short text for a link. Compressed when the browser can. */
export async function encodePayload(data: unknown): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(data));
  if (typeof CompressionStream !== "undefined") {
    try {
      const packed = await streamBytes(raw, new CompressionStream("deflate-raw"));
      return `z${toBase64Url(packed)}`;
    } catch {
      /* fall through to plain */
    }
  }
  return `j${toBase64Url(raw)}`;
}

export async function decodePayload<T>(code: string): Promise<T | null> {
  try {
    const clean = code.trim().replace(/^#/, "");
    const kind = clean[0];
    const bytes = fromBase64Url(clean.slice(1));
    let raw = bytes;
    if (kind === "z") {
      if (typeof DecompressionStream === "undefined") return null;
      raw = await streamBytes(bytes, new DecompressionStream("deflate-raw"));
    } else if (kind !== "j") {
      return null;
    }
    return JSON.parse(new TextDecoder().decode(raw)) as T;
  } catch {
    return null;
  }
}

/** Pull the code out of a full link or a pasted code. */
export function codeFromText(text: string): string {
  const trimmed = text.trim();
  const hash = trimmed.indexOf("#");
  return hash >= 0 ? trimmed.slice(hash + 1) : trimmed;
}

export function isClientLink(value: unknown): value is ClientLinkPayload {
  const v = value as ClientLinkPayload;
  return Boolean(v && v.v === 1 && typeof v.p === "string" && Array.isArray(v.q));
}

export function isClientReply(value: unknown): value is ClientReplyPayload {
  const v = value as ClientReplyPayload;
  return Boolean(v && v.v === 1 && typeof v.p === "string" && Array.isArray(v.a));
}

/** The final agreed version, sent to the client to review and confirm. */
export interface AgreementLinkPayload {
  v: 1;
  t: "agr";
  p: string;
  k: string;
  x: string;
  /** Project name. */
  n: string;
  d?: string;
  /** Version number. */
  ver: number;
  at: string;
  items: Array<{ n: string; a: string }>;
  open: Array<{ n: string; q: string }>;
  /** The payment plan the client is asked to confirm with this version (tracking only). */
  pay?: { total: number; days: number; note?: string; ms: Array<{ t: string; a: number; d: string | null; k: string }> };
}

/** The client's confirmation of an agreed version. */
export interface AgreementConfirmPayload {
  v: 1;
  t: "conf";
  p: string;
  k: string;
  ver: number;
  /** Client's name. */
  c?: string;
  /** "yes" = confirmed, "question" = the client has a question first. */
  r: "yes" | "question";
  note?: string;
  at: string;
}

export function isAgreementLink(value: unknown): value is AgreementLinkPayload {
  const v = value as AgreementLinkPayload;
  return Boolean(v && v.v === 1 && v.t === "agr" && typeof v.p === "string" && Array.isArray(v.items));
}

export function isAgreementConfirm(value: unknown): value is AgreementConfirmPayload {
  const v = value as AgreementConfirmPayload;
  return Boolean(v && v.v === 1 && v.t === "conf" && typeof v.p === "string" && typeof v.ver === "number");
}

/** True when a link's expiry time has passed. */
export function isExpired(expiresAt?: string, now = Date.now()): boolean {
  if (!expiresAt) return false;
  const t = Date.parse(expiresAt);
  return Number.isFinite(t) && now > t;
}

export const LINK_DAYS = 14;

/** A delivered milestone sent to the client to approve. Only what the client needs: no internal notes. */
export interface ApprovalLinkPayload {
  v: 1;
  t: "apl";
  p: string;
  k: string;
  x: string;
  n: string;
  d?: string;
  m: { i: string; t: string; ds: string; a: number; proof: Array<{ l?: string; n: string; at: string }> };
}

/** The client's answer: approve the milestone, or ask for changes (with a note). */
export interface ApprovalReplyPayload {
  v: 1;
  t: "apr";
  p: string;
  k: string;
  i: string;
  c?: string;
  r: "approve" | "changes";
  note?: string;
  at: string;
}

export function isApprovalLink(value: unknown): value is ApprovalLinkPayload {
  const v = value as ApprovalLinkPayload;
  return Boolean(v && v.v === 1 && v.t === "apl" && typeof v.p === "string" && v.m && typeof v.m.i === "string");
}

export function isApprovalReply(value: unknown): value is ApprovalReplyPayload {
  const v = value as ApprovalReplyPayload;
  return Boolean(v && v.v === 1 && v.t === "apr" && typeof v.p === "string" && typeof v.i === "string" && (v.r === "approve" || v.r === "changes"));
}

export function whatsappLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function mailLink(subject: string, body: string): string {
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
