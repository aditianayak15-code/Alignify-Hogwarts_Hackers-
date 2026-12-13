import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DocReadError, docxXmlToText, hasEdits, normaliseDocs, normaliseEdits, readDocFile, readZipEntry } from "@/lib/docs";
import { buildPlan, planMarkdown } from "@/lib/plan";

const docx = readFileSync(new URL("./fixtures/instructions.docx", import.meta.url));

describe("reading documents", () => {
  it("reads the text of a Word document, one line per paragraph", async () => {
    const buf = docx.buffer.slice(docx.byteOffset, docx.byteOffset + docx.byteLength);
    const xml = await readZipEntry(buf as ArrayBuffer, "word/document.xml");
    expect(xml).not.toBeNull();
    expect(docxXmlToText(new TextDecoder().decode(xml!))).toBe("Hosting & handover\nUse the client's domain.\tHand over logins <on the last day>.");
  });
  it("reads .docx and .txt files and refuses PDFs and unknown files with a clear message", async () => {
    const word = new File([docx], "instructions.docx");
    expect((await readDocFile(word)).text).toContain("Hosting & handover");
    expect((await readDocFile(new File(["Line one\r\nLine two"], "notes.txt", { type: "text/plain" }))).text).toBe("Line one\nLine two");
    await expect(readDocFile(new File(["%PDF"], "spec.pdf"))).rejects.toThrow(/copy its text/);
    await expect(readDocFile(new File(["x"], "photo.png"))).rejects.toBeInstanceOf(DocReadError);
    await expect(readDocFile(new File(["   "], "empty.txt", { type: "text/plain" }))).rejects.toThrow(/no readable text/);
    await expect(readDocFile(new File(["not a zip"], "broken.docx"))).rejects.toThrow(/Word document/);
  });
  it("shortens very long text and says so", async () => {
    const r = await readDocFile(new File(["a".repeat(25_000)], "long.md"));
    expect(r.text.length).toBe(20_000);
    expect(r.truncated).toBe(true);
  });
});

describe("saved documents and brief edits", () => {
  it("bad saved data is cleaned, not trusted", () => {
    expect(normaliseDocs([{ id: "d1", text: "x", kind: "weird" }, { nope: 1 }])).toEqual([
      expect.objectContaining({ id: "d1", kind: "file", name: "Document" }),
    ]);
    expect(normaliseEdits({ answers: { a: "ok", b: 5 }, sections: [{ id: "s", heading: "H" }] })).toMatchObject({
      answers: { a: "ok" },
      sections: [{ id: "s", heading: "H", body: "" }],
    });
    expect(hasEdits(normaliseEdits({}))).toBe(false);
    expect(hasEdits(normaliseEdits({ summary: "Hi" }))).toBe(true);
  });
  it("documents go into the plan download, marked as the developer's own", () => {
    const md = planMarkdown(buildPlan([]), "Cafe", 750, [{ name: "Handover", kind: "note", text: "Give all logins." }]);
    expect(md).toContain("not confirmed by the client");
    expect(md).toContain("### Handover");
    expect(md).toContain("Give all logins.");
  });
});
