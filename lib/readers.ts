/**
 * Reading the files a conversation can arrive in, in the browser: WhatsApp exports (.txt or .zip
 * with voice notes), Word (.docx), PDF and plain text. Nothing is uploaded to read them.
 */

import { documentConversation, isVoiceFile, parseEmailThread, parseWhatsApp, type Conversation } from "./conversation";

export const MAX_IMPORT_BYTES = 40 * 1024 * 1024;
export const IMPORT_ACCEPT = ".txt,.zip,.pdf,.docx,.eml,text/plain,application/zip,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,message/rfc822";

export class ImportError extends Error {}

export function extOf(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toLowerCase() : "";
}

/* ---------------- ZIP (a .docx and a WhatsApp "with media" export are both ZIPs) ---------------- */

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export interface ZipEntry {
  name: string;
  size: number;
  read: () => Promise<Uint8Array | null>;
}

/** List the files in a ZIP. Supports stored and deflated entries (what phones and Word produce). */
export function listZip(buf: ArrayBuffer): ZipEntry[] | null {
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const out: ZipEntry[] = [];
  for (let n = 0; n < count && p + 46 <= bytes.length; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) return null;
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const size = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    out.push({
      name,
      size,
      read: async () => {
        if (view.getUint32(local, true) !== 0x04034b50) return null;
        const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        const raw = bytes.subarray(start, start + compSize);
        if (method === 0) return raw;
        if (method === 8) return inflateRaw(raw).catch(() => null);
        return null;
      },
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/* ---------------- Word ---------------- */

export function docxXmlToText(xml: string): string {
  const text = xml
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:br[^>]*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");
  return text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/* ---------------- what kind of text is this ---------------- */

/** Pasted or .txt text: a WhatsApp export, an email thread, or just a message. */
export function conversationFromText(text: string, name = "Pasted text"): Conversation {
  const wa = parseWhatsApp(text, name);
  if (wa.messages.length >= 2) return wa;
  const looksLikeEmail = /^\s*>*\s*On .{6,240} wrote:\s*$/im.test(text) || (/^\s*From:/im.test(text) && /^\s*(Sent|Date):/im.test(text));
  if (looksLikeEmail) return parseEmailThread(text, name);
  return { kind: "text", name, messages: [{ at: null, sender: "Client", text: text.trim() }], notes: [] };
}

/** A saved email (.eml): headers, then the plain-text body. Multipart mail keeps the first text/plain part. */
export function emlToText(raw: string): string {
  const [head, ...rest] = raw.replace(/\r\n/g, "\n").split("\n\n");
  const from = /^From:\s*(.+)$/im.exec(head)?.[1] ?? "";
  const date = /^Date:\s*(.+)$/im.exec(head)?.[1] ?? "";
  let body = rest.join("\n\n");
  const boundary = /boundary="?([^";\n]+)"?/i.exec(head)?.[1];
  if (boundary) {
    const part = body.split(`--${boundary}`).find((p) => /content-type:\s*text\/plain/i.test(p));
    if (part) body = part.split("\n\n").slice(1).join("\n\n");
  }
  if (/content-transfer-encoding:\s*quoted-printable/i.test(raw)) {
    body = body.replace(/=\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  }
  return `From: ${from}\nDate: ${date}\n\n${body.trim()}`;
}

export interface VoiceNote {
  name: string;
  bytes: Uint8Array;
}

export interface ReadResult {
  conversation: Conversation;
  /** Voice notes found in a WhatsApp ZIP, to transcribe. */
  voice: VoiceNote[];
}

/** Read any supported file into a conversation. Throws ImportError with a message the person can act on. */
export async function readConversationFile(file: File): Promise<ReadResult> {
  if (file.size === 0) throw new ImportError(`${file.name} is empty.`);
  if (file.size > MAX_IMPORT_BYTES) throw new ImportError(`${file.name} is larger than 40 MB. Export the chat without media, or split it.`);
  const ext = extOf(file.name);
  const when = file.lastModified ? new Date(file.lastModified).toISOString() : null;

  if (ext === "txt" || file.type === "text/plain") {
    return { conversation: conversationFromText(await file.text(), file.name), voice: [] };
  }
  if (ext === "eml") {
    return { conversation: parseEmailThread(emlToText(await file.text()), file.name), voice: [] };
  }
  if (ext === "docx") {
    const zip = listZip(await file.arrayBuffer());
    const entry = zip?.find((e) => e.name === "word/document.xml");
    const data = entry ? await entry.read() : null;
    if (!data) throw new ImportError(`${file.name} could not be read as a Word document. Save it again as .docx, or paste the text.`);
    return { conversation: documentConversation(file.name, [docxXmlToText(new TextDecoder().decode(data))], when), voice: [] };
  }
  if (ext === "pdf") {
    let pages: string[];
    try {
      const { getDocumentProxy, extractText } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
      const res = await extractText(pdf, { mergePages: false });
      pages = (Array.isArray(res.text) ? res.text : [res.text]).map((p) => String(p));
    } catch {
      throw new ImportError(`${file.name} could not be read as a PDF. If it is password-protected, remove the password or paste the text.`);
    }
    return { conversation: documentConversation(file.name, pages, when), voice: [] };
  }
  if (ext === "zip") {
    const zip = listZip(await file.arrayBuffer());
    if (!zip) throw new ImportError(`${file.name} is not a ZIP file that can be opened here.`);
    const chat = zip.find((e) => /(^|\/)(_chat|WhatsApp Chat.*)\.txt$/i.test(e.name)) ?? zip.find((e) => /\.txt$/i.test(e.name));
    if (!chat) throw new ImportError(`No chat text was found inside ${file.name}. Use the ZIP that WhatsApp's "Export chat" creates.`);
    const data = await chat.read();
    if (!data) throw new ImportError(`The chat inside ${file.name} could not be unpacked.`);
    const conversation = parseWhatsApp(new TextDecoder().decode(data), file.name);
    const wanted = new Set(conversation.messages.map((m) => m.attachment).filter((a): a is string => Boolean(a && isVoiceFile(a))));
    const voice: VoiceNote[] = [];
    for (const e of zip) {
      const base = e.name.split("/").pop() ?? e.name;
      if (!wanted.has(base)) continue;
      const bytes = await e.read();
      if (bytes) voice.push({ name: base, bytes });
    }
    return { conversation, voice };
  }
  throw new ImportError(`${file.name} is not a supported file. Use a WhatsApp export (.txt or .zip), an email (.eml or pasted), a PDF or a Word (.docx) file.`);
}
