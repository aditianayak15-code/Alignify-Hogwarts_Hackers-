import { DECISIONS, type DecisionId } from "./decisions";
import { labelFor } from "./labels";
import { rankQuestions } from "./questions";
import { verifyQuotes } from "./quotes";
import type { AnalyzeResponse, CompareResponse, Point } from "./types";
import { snapshotOf, type Milestone, type PaymentTerms } from "./delivery";
import type { Acceptance, ClientAnswer, SavedProject } from "./projectStore";
import type { AgreementItem, AgreementVersion, HistoryEvent } from "./records";

/**
 * A ready-made sample project, seeded the first time Alignify opens in a browser.
 * Every quote is checked against the sample message, and every label comes from
 * the same fixed rules the app uses, so the demo never shows made-up data.
 */
export const DEMO_ID = "sample-cafe-website";
export const DEMO_SEEDED_KEY = "alignify.v1.demoSeeded";

export const DEMO_MESSAGE =
  "Hi! We run a small cafe in Indore and we need a website. It should look modern and clean, like the cafes in Europe. We want a menu page and some photos. Should be ready soon, maybe in two weeks? Budget is flexible. You can use the photos from our Instagram. Also we may need online ordering, or maybe just a contact form. We will send the text later.";

interface Spec {
  id: DecisionId;
  quotes: string[];
  readings: string[];
  answer: string;
  how: "client" | "match";
}

const SPECS: Spec[] = [
  {
    id: "deliverable",
    quotes: ["we need a website"],
    readings: ["A website for the cafe"],
    answer: "A website for the cafe",
    how: "match",
  },
  {
    id: "pages",
    quotes: ["We want a menu page and some photos"],
    readings: ["Menu page and a photo gallery", "Menu page only"],
    answer: "Home, menu and photo gallery (3 pages)",
    how: "client",
  },
  {
    id: "deadline",
    quotes: ["Should be ready soon, maybe in two weeks?"],
    readings: ["Ready in about two weeks", "The launch date is still open"],
    answer: "",
    how: "client",
  },
  {
    id: "budget",
    quotes: ["Budget is flexible."],
    readings: ["Budget is open, to be agreed", "A small budget under ₹20,000"],
    answer: "₹55,000 in total, paid in three milestones",
    how: "client",
  },
  {
    id: "done",
    quotes: [],
    readings: [],
    answer: "The site is live on the cafe's domain, the menu and gallery show correctly, and the client approves the final check",
    how: "client",
  },
  {
    id: "content",
    quotes: ["You can use the photos from our Instagram.", "We will send the text later."],
    readings: ["Photos from the cafe's Instagram; the client sends the menu text"],
    answer: "Photos from the cafe's Instagram; the client sends the menu text",
    how: "match",
  },
  {
    id: "revisions",
    quotes: [],
    readings: [],
    answer: "Two rounds of changes are included",
    how: "client",
  },
  {
    id: "audience",
    quotes: ["We run a small cafe in Indore"],
    readings: ["Cafe customers in Indore"],
    answer: "Cafe customers in Indore",
    how: "match",
  },
  {
    id: "style",
    quotes: ["It should look modern and clean, like the cafes in Europe."],
    readings: ["Modern and clean, like cafes in Europe", "Minimal, light and airy"],
    answer: "Warm and clean, with soft cream colours and simple photos",
    how: "client",
  },
  {
    id: "references",
    quotes: ["like the cafes in Europe"],
    readings: ["European cafe websites", "Not fixed yet"],
    answer: "Light, airy cafe websites with large photos",
    how: "client",
  },
  {
    id: "integrations",
    quotes: ["Also we may need online ordering, or maybe just a contact form"],
    readings: ["Online ordering or a contact form", "Contact form only"],
    answer: "Contact form only for now; online ordering can come later",
    how: "client",
  },
];

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function buildDemoProject(now: Date = new Date()): SavedProject {
  const iso = (offsetDays: number, hour = 11) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offsetDays);
    d.setHours(hour, 15, 0, 0);
    return d.toISOString();
  };
  const day = (offsetDays: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const longDate = (offsetDays: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offsetDays);
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  };

  const specs = new Map(SPECS.map((spec) => [spec.id, spec]));

  const points: Point[] = DECISIONS.map((decision) => {
    const spec = specs.get(decision.id)!;
    const quotes = verifyQuotes(DEMO_MESSAGE, spec.quotes);
    const readings = spec.id === "deadline"
      ? ["Ready in about two weeks", "The launch date is still open"]
      : spec.readings;
    const verdict = labelFor(readings, quotes);
    return {
      id: decision.id,
      name: decision.name,
      label: verdict.label,
      reason: verdict.reason,
      quotes,
      readings,
      vagueWords: verdict.vague,
      question: decision.question,
      cost: decision.cost,
    };
  });

  const stats = points.reduce(
    (acc, point) => ({ ...acc, [point.label]: acc[point.label] + 1 }),
    { Confirmed: 0, Unclear: 0, Missing: 0 } as Record<string, number>,
  );

  const data: AnalyzeResponse = {
    ok: true,
    source: "gemini",
    message: DEMO_MESSAGE,
    points,
    questions: rankQuestions(points),
    stats: {
      chars: DEMO_MESSAGE.length,
      confirmed: stats.Confirmed,
      unclear: stats.Unclear,
      missing: stats.Missing,
    },
  };

  const accepted: Record<string, Acceptance> = {};
  const clientAnswers: Record<string, ClientAnswer> = {};
  const chosen: Record<string, number> = {};
  const replies: Record<string, string> = {};
  const results: Record<string, CompareResponse> = {};
  const checked: Record<string, boolean> = { "ok-deliverable": true, "ok-content": true, "ok-audience": true };

  for (const spec of SPECS) {
    const point = points.find((pt) => pt.id === spec.id);
    if (!point) continue;
    const answer = spec.id === "deadline" ? `Launch by ${longDate(14)}` : spec.answer;
    accepted[spec.id] = { answer, source: spec.how, at: iso(-9) };
    if (spec.how === "client") {
      clientAnswers[spec.id] = { option: -1, text: answer, undecided: false, at: iso(-14) };
    }
    if (spec.id === "pages" || spec.id === "budget" || spec.id === "deadline") {
      chosen[spec.id] = 0;
      replies[spec.id] = answer;
      results[spec.id] = {
        ok: true,
        verdict: "Match",
        reason: "The client's answer matches the reading you locked.",
        source: "local",
      };
    }
  }

  const terms: PaymentTerms = { payWithinDays: 7, note: "UPI to 98xxxxxx10 · GST extra" };

  const milestones: Milestone[] = [
    {
      id: "ms-advance",
      kind: "advance",
      title: "30% advance to start",
      description: "Books the build slot and covers the menu page design.",
      amount: 16500,
      dueDate: day(3),
      reqIds: ["deliverable"],
      status: "approved",
      proof: [],
      changeRequests: [],
      invoice: { number: "INV-2026-01", at: iso(-26) },
      payments: [
        { at: iso(-24), amount: 16500, reference: "UPI 4182 7731 0912", note: "Advance received" },
      ],
      createdAt: iso(-28),
    },
    {
      id: "ms-pages",
      kind: "work",
      title: "Home and menu pages",
      description: "Home page, menu with prices, mobile layout and contact details.",
      amount: 22000,
      dueDate: day(7),
      reqIds: ["deliverable", "pages", "style"],
      status: "approved",
      proof: [
        {
          at: iso(-5),
          link: "https://example.com/cafe-preview",
          note: "Home and menu pages are live on the preview link",
        },
      ],
      approval: {
        at: iso(-4),
        by: "Riya Sharma",
        note: "Looks lovely. Please add the gallery next.",
        how: "room",
      },
      changeRequests: [],
      invoice: { number: "INV-2026-02", at: iso(-3) },
      payments: [
        { at: iso(-2), amount: 10000, reference: "UPI 9034 2211 7788", note: "Part payment" },
      ],
      createdAt: iso(-28),
    },
    {
      id: "ms-gallery",
      kind: "work",
      title: "Photo gallery and contact form",
      description: "Gallery from the cafe's Instagram photos and a working contact form.",
      amount: 16500,
      dueDate: day(14),
      reqIds: ["content", "integrations", "done"],
      status: "delivered",
      proof: [
        {
          at: iso(-1),
          link: "https://example.com/cafe-preview/gallery",
          note: "Gallery and contact form ready for your review",
        },
      ],
      changeRequests: [],
      payments: [],
      createdAt: iso(-28),
    },
  ];

  const items: AgreementItem[] = points.map((point) => {
    const accept = accepted[point.id];
    return {
      id: point.id,
      name: point.name,
      answer: accept.answer,
      how:
        accept.source === "match"
          ? "Both gave the same answer · confirmed by developer"
          : "Client's answer · accepted by developer",
      quote: point.quotes[0]?.text,
    };
  });

  const version: AgreementVersion = {
    n: 1,
    at: iso(-10),
    items,
    open: [],
    note: "First agreed version",
    clientConfirmedAt: iso(-8),
    clientConfirmedBy: "Riya Sharma",
    clientNote: "All good, please start.",
    payment: snapshotOf(milestones, terms),
  };

  const events: HistoryEvent[] = [
    { id: "demo-e1", type: "created", at: iso(-28, 10), who: "developer", text: "Project created" },
    {
      id: "demo-e2",
      type: "brief",
      at: iso(-27, 10),
      who: "system",
      text: "Brief generated: 3 confirmed, 6 unclear, 2 missing (AI review)",
    },
    {
      id: "demo-e3",
      type: "milestone",
      at: iso(-27, 12),
      who: "developer",
      text: "Milestone added: 30% advance to start (₹16,500)",
    },
    {
      id: "demo-e4",
      type: "milestone",
      at: iso(-27, 12),
      who: "developer",
      text: "Milestone added: Home and menu pages (₹22,000)",
    },
    {
      id: "demo-e5",
      type: "milestone",
      at: iso(-27, 12),
      who: "developer",
      text: "Milestone added: Photo gallery and contact form (₹16,500)",
    },
    {
      id: "demo-e6",
      type: "agreement",
      at: iso(-10, 11),
      who: "developer",
      text: "Agreement version 1 saved (11 agreed, 0 open, payment plan ₹55,000)",
    },
    {
      id: "demo-e7",
      type: "client-confirmed",
      at: iso(-8, 11),
      who: "client",
      text: "Riya Sharma confirmed agreement version 1",
    },
    {
      id: "demo-e8",
      type: "payment",
      at: iso(-24, 11),
      who: "developer",
      text: "30% advance to start: ₹16,500 received (ref UPI 4182 7731 0912)",
      from: "₹0 paid",
      to: "₹16,500 of ₹16,500 paid",
    },
    {
      id: "demo-e9",
      type: "approval",
      at: iso(-4, 11),
      who: "client",
      text: "Riya Sharma approved Home and menu pages in the project room",
    },
    {
      id: "demo-e10",
      type: "payment",
      at: iso(-2, 11),
      who: "developer",
      text: "Home and menu pages: ₹10,000 received (ref UPI 9034 2211 7788)",
      from: "₹0 paid",
      to: "₹10,000 of ₹22,000 paid",
    },
    {
      id: "demo-e11",
      type: "deliverable",
      at: iso(-1, 11),
      who: "developer",
      text: "Delivery proof added for Photo gallery and contact form (waiting for client approval)",
    },
  ];

  return {
    id: DEMO_ID,
    createdAt: iso(-28, 10),
    updatedAt: iso(-1, 11),
    message: DEMO_MESSAGE,
    data,
    chosen,
    replies,
    results,
    checked,
    clientAnswers,
    accepted,
    developerName: "Aarav Mehta",
    clientName: "Riya Sharma",
    linkSentAt: iso(-14),
    replyAt: iso(-14),
    closedAt: null,
    archivedAt: null,
    events,
    links: [],
    versions: [version],
    changes: [],
    importedReplies: [],
    disputes: null,
    commitments: {},
    depStatus: {},
    qOverrides: {},
    qCustom: [],
    briefDoc: null,
    tasks: null,
    customReqs: [],
    room: null,
    milestones,
    terms,
  };
}
