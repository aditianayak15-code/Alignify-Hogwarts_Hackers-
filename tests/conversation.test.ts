import { describe, expect, it } from "vitest";
import {
  buildTranscript,
  changeOfMind,
  documentConversation,
  isVoiceFile,
  parseEmailThread,
  parseWhatsApp,
  sourcesOf,
  transcriptLines,
} from "@/lib/conversation";
import { findQuote } from "@/lib/quotes";

const ANDROID = `12/01/26, 10:14 am - Messages and calls are end-to-end encrypted. No one outside of this chat can read them.
12/01/26, 10:15 am - Riya Sharma: Hi! We need a website for our cafe
12/01/26, 10:16 am - Riya Sharma: Just the menu page for now
and some photos of the place
12/01/26, 10:20 am - Princi: Sure. When do you need it?
13/01/26, 9:02 pm - Riya Sharma: PTT-20260113-WA0003.opus (file attached)
14/01/26, 6:30 pm - Riya Sharma: <Media omitted>
15/01/26, 11:45 am - Riya Sharma: Actually we need the menu page and a contact page
15/01/26, 11:46 am - Riya Sharma: This message was deleted`;

const IOS = `[12/01/26, 10:15:32 AM] Riya Sharma: Budget is 15000
[13/01/26, 9:02:11 PM] Riya Sharma: ‎<attached: 00000012-AUDIO-2026-01-13-21-02-11.opus>
[14/01/26, 18:30:00] Riya Sharma: ok make it 20000 then`;

describe("WhatsApp export", () => {
  it("reads Android exports, joins multi-line messages and skips system lines", () => {
    const c = parseWhatsApp(ANDROID);
    expect(c.messages.map((m) => m.sender)).toEqual(["Riya Sharma", "Riya Sharma", "Princi", "Riya Sharma", "Riya Sharma", "Riya Sharma"]);
    expect(c.messages[1].text).toBe("Just the menu page for now\nand some photos of the place");
    expect(c.messages[3].attachment).toBe("PTT-20260113-WA0003.opus");
    expect(c.messages[4].attachment).toBe("media");
    expect(new Date(c.messages[3].at!).getHours()).toBe(21);
    expect(new Date(c.messages[0].at!).getDate()).toBe(12);
    expect(new Date(c.messages[0].at!).getMonth()).toBe(0);
    expect(c.notes.join(" ")).toMatch(/system line/);
    expect(c.notes.join(" ")).toMatch(/Media omitted/);
  });

  it("reads iPhone exports with attachments and 24-hour times", () => {
    const c = parseWhatsApp(IOS);
    expect(c.messages).toHaveLength(3);
    expect(c.messages[1].attachment).toBe("00000012-AUDIO-2026-01-13-21-02-11.opus");
    expect(c.messages[1].text).toBe("");
    expect(new Date(c.messages[2].at!).getHours()).toBe(18);
  });

  it("switches to month-first only when the dates prove it", () => {
    const us = parseWhatsApp("1/13/26, 9:00 AM - Sam: hello there\n1/14/26, 9:00 AM - Sam: second");
    expect(new Date(us.messages[0].at!).getMonth()).toBe(0);
    expect(new Date(us.messages[0].at!).getDate()).toBe(13);
  });

  it("says plainly when the file is not a chat export", () => {
    const c = parseWhatsApp("Dear team, here is my brief.");
    expect(c.messages).toHaveLength(0);
    expect(c.notes[0]).toMatch(/No WhatsApp messages/);
  });

  it("recognises voice note files", () => {
    expect(isVoiceFile("PTT-20260113-WA0003.opus")).toBe(true);
    expect(isVoiceFile("00000012-AUDIO-2026-01-13-21-02-11.opus")).toBe(true);
    expect(isVoiceFile("IMG-20260113-WA0001.jpg")).toBe(false);
  });
});

describe("email thread", () => {
  it("splits Gmail-style replies, drops quotes and signatures, and returns oldest first", () => {
    const thread = `Great, let's go with 3 revision rounds.

Thanks
--
Riya

On Tue, 13 Jan 2026 at 10:00, Princi <princi@example.com> wrote:
> How many revision rounds do you want?
>
> On Mon, 12 Jan 2026 at 09:00, Riya Sharma <riya@example.com> wrote:
>> We need a cafe website, ready by 1 Feb.`;
    const c = parseEmailThread(thread);
    expect(c.messages.map((m) => m.sender)).toEqual(["Riya Sharma", "Princi", "Latest email"]);
    expect(c.messages[0].text).toBe("We need a cafe website, ready by 1 Feb.");
    expect(c.messages[2].text).toBe("Great, let's go with 3 revision rounds.\n\nThanks");
    expect(new Date(c.messages[0].at!).getDate()).toBe(12);
  });

  it("reads Outlook From/Sent blocks", () => {
    const thread = `From: Riya Sharma <riya@example.com>
Sent: 15 January 2026 11:00
To: Princi
Subject: RE: Website

Make it 5 pages please.

From: Princi
Sent: 14 January 2026 10:00
Subject: Website

How many pages?`;
    const c = parseEmailThread(thread);
    expect(c.messages.map((m) => [m.sender, m.text])).toEqual([
      ["Princi", "How many pages?"],
      ["Riya Sharma", "Make it 5 pages please."],
    ]);
  });
});

describe("transcript and sources", () => {
  const c = parseWhatsApp(ANDROID);
  const t = buildTranscript(c.messages, 12000);

  it("puts one message per line with date and sender", () => {
    const lines = t.text.split("\n");
    expect(lines[0]).toBe("[12 Jan 2026, 10:15] Riya Sharma: Hi! We need a website for our cafe");
    expect(lines[1]).toContain("Just the menu page for now / and some photos");
    expect(t.dropped).toBe(0);
  });

  it("keeps the newest messages when the limit is reached", () => {
    const small = buildTranscript(c.messages, 120);
    expect(small.dropped).toBeGreaterThan(0);
    expect(small.text).toContain("menu page and a contact page");
    expect(small.text).not.toContain("website for our cafe");
  });

  it("maps a quote back to its message and date", () => {
    const q = findQuote(t.text, "menu page and a contact page")!;
    const s = sourcesOf(t.text, [q])!;
    expect(s[0].source?.stamp).toBe("15 Jan 2026, 11:45");
    expect(s[0].source?.sender).toBe("Riya Sharma");
  });

  it("does not treat an ordinary message as a conversation", () => {
    expect(transcriptLines("We need a site [urgent]: menu and photos.")).toBeNull();
  });

  it("flags a change of mind and keeps the latest", () => {
    const q1 = findQuote(t.text, "Just the menu page for now")!;
    const q2 = findQuote(t.text, "Actually we need the menu page and a contact page")!;
    const change = changeOfMind(sourcesOf(t.text, [q2, q1])!);
    expect(change).not.toBeNull();
    expect(change!.latest.quote.text).toContain("contact page");
    expect(change!.earlier.source!.stamp).toBe("12 Jan 2026, 10:16");
  });

  it("flags different amounts", () => {
    const tt = buildTranscript(parseWhatsApp(IOS).messages, 5000).text;
    const s = sourcesOf(tt, [findQuote(tt, "Budget is 15000")!, findQuote(tt, "make it 20000")!])!;
    expect(changeOfMind(s)?.why).toMatch(/different/);
  });

  it("does not flag the same answer repeated", () => {
    const tt = "[1 Jan 2026, 10:00] Riya: 5 pages please\n[2 Jan 2026, 10:00] Riya: yes 5 pages is right";
    const s = sourcesOf(tt, [findQuote(tt, "5 pages please")!, findQuote(tt, "5 pages is right")!])!;
    expect(changeOfMind(s)).toBeNull();
  });
});

describe("documents", () => {
  it("keeps one source per PDF page and skips empty pages", () => {
    const c = documentConversation("Brief.pdf", ["Scope: 5 pages", "", "Deadline: 1 Feb"], null);
    expect(c.messages.map((m) => m.where)).toEqual(["page 1", "page 3"]);
    const t = buildTranscript(c.messages, 5000).text;
    expect(t).toBe("[page 1] Brief.pdf: Scope: 5 pages\n[page 3] Brief.pdf: Deadline: 1 Feb");
  });
});

describe("rule checks on a transcript", () => {
  it("hides dates and names but keeps positions", async () => {
    const { maskStamps } = await import("@/lib/conversation");
    const { backupReview } = await import("@/lib/backup");
    const t = "[12 Jan 2026, 10:15] Riya: Hi, we need a cafe website\n[14 Jan 2026, 18:30] Riya: Budget is 15000";
    const masked = maskStamps(t);
    expect(masked).toHaveLength(t.length);
    expect(masked).not.toContain("2026");
    const deadline = backupReview(masked).find((r) => r.id === "deadline");
    expect(deadline?.quotes.join(" ") ?? "").not.toContain("Jan");
    const budget = backupReview(masked).find((r) => r.id === "budget")!;
    expect(budget.quotes[0]).toBe("Budget is 15000");
    expect(maskStamps("Plain message [x]: y")).toBe("Plain message [x]: y");
  });
});

describe("rule review of a conversation: latest answer wins", () => {
  it("reads the budget from the latest message and keeps the earlier one to show the change", async () => {
    const { maskStamps, sourcesOf, changeOfMind, buildTranscript, parseWhatsApp } = await import("@/lib/conversation");
    const { backupReviewConversation } = await import("@/lib/backup");
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const chat = parseWhatsApp(readFileSync(join(__dirname, "fixtures", "whatsapp-cafe.txt"), "utf8"));
    const t = buildTranscript(chat.messages.filter((m) => m.sender !== "Princi"), 12000).text;
    const budget = backupReviewConversation(maskStamps(t)).find((r) => r.id === "budget")!;
    expect(budget.quotes).toHaveLength(2);
    expect(budget.quotes[1]).toContain("20,000");
    const hits = budget.quotes.map((q) => findQuote(t, q)!);
    const change = changeOfMind(sourcesOf(t, hits)!);
    expect(change?.latest.source?.stamp).toBe("15 Jan 2026, 11:47");
    expect(change?.earlier.quote.text).toContain("15000");
  });
});
