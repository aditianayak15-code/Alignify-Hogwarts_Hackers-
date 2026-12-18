import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { conversationFromText, emlToText, ImportError, listZip, readConversationFile } from "@/lib/readers";
import { parseEmailThread } from "@/lib/conversation";

const fx = (name: string) => readFileSync(join(__dirname, "fixtures", name));
const file = (name: string, type = "") => new File([fx(name)], name, { type, lastModified: Date.UTC(2026, 0, 10) });

describe("reading conversation files", () => {
  it("reads a WhatsApp .txt export", async () => {
    const r = await readConversationFile(file("whatsapp-cafe.txt", "text/plain"));
    expect(r.conversation.kind).toBe("whatsapp");
    expect(r.conversation.messages).toHaveLength(8);
    expect(r.voice).toHaveLength(0);
  });

  it("reads a WhatsApp .zip export and finds its voice note", async () => {
    const r = await readConversationFile(file("whatsapp-cafe.zip", "application/zip"));
    expect(r.conversation.messages).toHaveLength(8);
    expect(r.voice.map((v) => v.name)).toEqual(["PTT-20260113-WA0003.opus"]);
    expect(String.fromCharCode(...r.voice[0].bytes.subarray(0, 4))).toBe("OggS");
  });

  it("reads a Word document", async () => {
    const r = await readConversationFile(file("brief.docx"));
    expect(r.conversation.kind).toBe("document");
    expect(r.conversation.messages[0].text).toContain("Hosting & handover");
    expect(r.conversation.messages[0].text).toContain("<on the last day>");
  });

  it("reads a PDF page by page", async () => {
    const r = await readConversationFile(file("brief.pdf", "application/pdf"));
    expect(r.conversation.messages.map((m) => m.where)).toEqual(["page 1", "page 2"]);
    expect(r.conversation.messages[1].text).toContain("before 1 February 2026");
  });

  it("refuses unsupported and empty files with a clear message", async () => {
    await expect(readConversationFile(new File(["x"], "photo.jpg"))).rejects.toBeInstanceOf(ImportError);
    await expect(readConversationFile(new File([], "empty.txt"))).rejects.toThrow(/empty/);
    await expect(readConversationFile(new File(["not a zip"], "chat.zip"))).rejects.toThrow(/ZIP/);
    await expect(readConversationFile(new File(["%PDF-1.4 broken"], "broken.pdf"))).rejects.toThrow(/PDF/);
  });

  it("lists ZIP entries", () => {
    const b = fx("whatsapp-cafe.zip");
    const entries = listZip(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)!;
    expect(entries.map((e) => e.name)).toEqual(["_chat.txt", "PTT-20260113-WA0003.opus"]);
  });
});

describe("pasted text", () => {
  it("tells a chat, a thread and a plain message apart", () => {
    expect(conversationFromText(fx("whatsapp-cafe.txt").toString()).kind).toBe("whatsapp");
    expect(conversationFromText("Hi\n\nOn Mon, 12 Jan 2026 at 09:00, Riya <r@x.com> wrote:\n> We need a site").kind).toBe("email");
    expect(conversationFromText("We need a cafe website with a menu page.").kind).toBe("text");
  });

  it("reads a saved .eml email", () => {
    const eml = "From: Riya Sharma <riya@example.com>\r\nDate: Thu, 15 Jan 2026 11:00:00 +0530\r\nSubject: Site\r\n\r\nMake it 5 pages=\r\n please.";
    const raw = eml.replace("Subject: Site", "Subject: Site\r\nContent-Transfer-Encoding: quoted-printable");
    const c = parseEmailThread(emlToText(raw));
    expect(c.messages[0].sender).toBe("Riya Sharma");
    expect(c.messages[0].text).toBe("Make it 5 pages please.");
    expect(c.messages[0].at).not.toBeNull();
  });
});
