/**
 * Documents and instructions the developer adds to a project's plan, and the
 * edits they make to the final brief. Both are the developer's own material:
 * they are shown as "added by you" and never become client-confirmed requirements.
 */

export interface PlanDoc {
  id: string;
  /** "file" when uploaded, "note" when typed in. */
  kind: "file" | "note";
  name: string;
  /** Original file size in bytes (0 for typed notes). */
  size: number;
  /** The readable text, capped at MAX_DOC_CHARS. */
  text: string;
  truncated: boolean;
  addedAt: string;
}

export interface BriefSectionExtra {
  id: string;
  heading: string;
  body: string;
}

export interface BriefEdits {
  title?: string;
  summary?: string;
  /** Point id → the developer's wording of the agreed answer. */
  answers: Record<string, string>;
  /** Open point id → the developer's wording of the question. */
  questions: Record<string, string>;
  sections: BriefSectionExtra[];
  signNote?: string;
  editedAt: string;
}

export const MAX_DOC_BYTES = 2 * 1024 * 1024;
export const MAX_DOC_CHARS = 20_000;
export const MAX_DOCS = 12;
export const DOC_ACCEPT = ".txt,.md,.markdown,.csv,.docx,text/plain,text/markdown,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function emptyEdits(): BriefEdits {
  return { answers: {}, questions: {}, sections: [], editedAt: new Date().toISOString() };
}

export function hasEdits(e: BriefEdits | null | undefined): boolean {
  if (!e) return false;
  return Boolean(
    e.title?.trim() ||
      e.summary?.trim() ||
      e.signNote?.trim() ||
      Object.keys(e.answers).length ||
      Object.keys(e.questions).length ||
      e.sections.length,
  );
}

export function normaliseEdits(e: unknown): BriefEdits | null {
  if (!e || typeof e !== "object") return null;
  const x = e as Partial<BriefEdits>;
  const strMap = (m: unknown) =>
    m && typeof m === "object"
      ? Object.fromEntries(Object.entries(m as Record<string, unknown>).filter(([, v]) => typeof v === "string")) as Record<string, string>
      : {};
  return {
    title: typeof x.title === "string" ? x.title : undefined,
    summary: typeof x.summary === "string" ? x.summary : undefined,
    signNote: typeof x.signNote === "string" ? x.signNote : undefined,
    answers: strMap(x.answers),
    questions: strMap(x.questions),
    sections: Array.isArray(x.sections)
      ? x.sections.filter((s) => s && typeof s.id === "string").map((s) => ({ id: s.id, heading: String(s.heading ?? ""), body: String(s.body ?? "") }))
      : [],
    editedAt: typeof x.editedAt === "string" ? x.editedAt : new Date().toISOString(),
  };
}

export function normaliseDocs(d: unknown): PlanDoc[] {
  if (!Array.isArray(d)) return [];
  return d
    .filter((x) => x && typeof x.id === "string" && typeof x.text === "string")
    .map((x) => ({
      id: x.id,
      kind: x.kind === "note" ? "note" : "file",
      name: String(x.name ?? "Document"),
      size: Number(x.size) || 0,
      text: String(x.text).slice(0, MAX_DOC_CHARS),
      truncated: Boolean(x.truncated),
      addedAt: String(x.addedAt ?? new Date().toISOString()),
    }));
}

/* ---------------- reading files ---------------- */

export class DocReadError extends Error {}

function extOf(name: string) {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toLowerCase() : "";
}

/** Plain text from a Word document's XML: one line per paragraph, tabs and breaks kept. */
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

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Read one file out of a ZIP archive (a .docx is a ZIP). Supports stored and deflated entries. */
export async function readZipEntry(buf: ArrayBuffer, wanted: string): Promise<Uint8Array | null> {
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
  for (let n = 0; n < count && p + 46 <= bytes.length; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) return null;
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    if (name === wanted) {
      if (view.getUint32(local, true) !== 0x04034b50) return null;
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const raw = bytes.subarray(start, start + compSize);
      if (method === 0) return raw;
      if (method === 8) return inflateRaw(raw);
      return null;
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

/** The readable text of an uploaded file. Throws DocReadError with a message the user can act on. */
export async function readDocFile(file: File): Promise<{ text: string; truncated: boolean }> {
  if (file.size > MAX_DOC_BYTES) throw new DocReadError(`${file.name} is larger than 2 MB. Add a smaller file or paste the instructions.`);
  const ext = extOf(file.name);
  let text: string;
  if (ext === "docx") {
    const entry = await readZipEntry(await file.arrayBuffer(), "word/document.xml").catch(() => null);
    if (!entry) throw new DocReadError(`${file.name} could not be read as a Word document. Save it again as .docx, or paste the text.`);
    text = docxXmlToText(new TextDecoder().decode(entry));
  } else if (["txt", "md", "markdown", "csv"].includes(ext) || file.type.startsWith("text/")) {
    text = (await file.text()).replace(/\r\n/g, "\n").trim();
  } else if (ext === "pdf") {
    throw new DocReadError("PDFs cannot be read here yet. Open the PDF, copy its text and paste it as an instruction.");
  } else {
    throw new DocReadError(`${file.name} is not a supported file. Use .txt, .md, .csv or .docx, or paste the text.`);
  }
  if (!text) throw new DocReadError(`${file.name} has no readable text.`);
  return { text: text.slice(0, MAX_DOC_CHARS), truncated: text.length > MAX_DOC_CHARS };
}
