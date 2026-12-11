/**
 * Future Dispute Simulator.
 *
 * Predicts the three classic project fights, but only when the brief gives evidence:
 *   - the client:          "That's not what I asked for."
 *   - the developer:       "That wasn't included in the scope."
 *   - the project manager: "Nobody defined what completion meant."
 *
 * Every dispute points to the client's exact words, or to a decision the message never
 * mentions. No evidence, no dispute: a clear brief gets fewer (or no) predictions.
 */
import type { DecisionId } from "./decisions";
import type { Point } from "./types";

export type DisputeRole = "client" | "developer" | "manager";

export const ROLES: DisputeRole[] = ["client", "developer", "manager"];

export const ROLE_INFO: Record<DisputeRole, { who: string; says: string; kind: string; ask: string }> = {
  client: {
    who: "Client view",
    says: "That's not what I asked for.",
    kind: "Different expectations",
    ask: "Where might the client later say this?",
  },
  developer: {
    who: "Developer view",
    says: "That was never included in the agreed scope.",
    kind: "Scope creep",
    ask: "Where might the developer later say this?",
  },
  manager: {
    who: "Project manager view",
    says: "Nobody defined what completion meant.",
    kind: "Disputed completion",
    ask: "Where might completion become disputed?",
  },
};

export type Severity = "High" | "Medium" | "Low";
export const SEVERITY_RANK: Record<Severity, number> = { High: 0, Medium: 1, Low: 2 };

export interface Dispute {
  id: string;
  role: DisputeRole;
  /** Short title, e.g. "UPI or cards?" */
  title: string;
  severity: Severity;
  /** Why this severity, from the evidence and scope. */
  severityWhy: string;
  /** What the client may expect. */
  expectation: string;
  /** What the builder may assume instead. */
  interpretation: string;
  /** What happens if nobody settles it (a possibility, never a certainty). */
  story: string;
  /** The client's exact words that allow the dispute, or null when the cause is a missing decision. */
  quote: string | null;
  /** The decision this dispute is about. Agreeing it prevents the dispute. */
  decisionId: DecisionId;
  decisionName: string;
  /** The question that settles it, sent to the client. */
  question: string;
  /** Suggested answers for the client (may be empty). */
  options: string[];
  /** When the developer chose to resolve it (the question was added to the client link). */
  resolveAt?: string;
  /** Marked resolved by the developer (e.g. settled on a call), with a note. Does not confirm anything. */
  resolvedAt?: string;
  resolvedNote?: string;
  /** Dismissed as not relevant. Kept in history, can be reopened. */
  dismissedAt?: string;
  /** Edited by the developer after it was generated. */
  editedAt?: string;
}

export function evidenceKind(d: Dispute): "Direct evidence" | "Missing information" {
  return d.quote ? "Direct evidence" : "Missing information";
}

export interface DisputeSet {
  /** The client message these predictions were made for. */
  forMessage: string;
  source: "ai" | "rules";
  at: string;
  notice?: string;
  items: Dispute[];
}

export type DisputeStatus = "open" | "ready" | "asked" | "undecided" | "answered" | "prevented" | "resolved" | "dismissed";

export const STATUS_LABEL: Record<DisputeStatus, string> = {
  open: "Not resolved",
  ready: "Question ready to send",
  asked: "Waiting for the client",
  undecided: "Client hasn't decided yet",
  answered: "Client answered: accept it",
  prevented: "Prevented",
  resolved: "Marked resolved",
  dismissed: "Dismissed",
};

/** Settled one way or another: agreed with the client, or marked resolved by the developer. */
export function isClosed(status: DisputeStatus): boolean {
  return status === "prevented" || status === "resolved" || status === "dismissed";
}

/* ------------------------------------------------------------------ */

function find(text: string, re: RegExp): string | null {
  const m = re.exec(text);
  return m ? m[0].trim() : null;
}

function pointFor(points: Point[], id: DecisionId): Point | undefined {
  return points.find((p) => p.id === id);
}

function isOpen(point: Point | undefined): boolean {
  return Boolean(point && point.label !== "Confirmed");
}

function make(
  role: DisputeRole,
  decisionId: DecisionId,
  points: Point[],
  parts: {
    title: string;
    severity: Severity;
    severityWhy: string;
    expectation: string;
    interpretation: string;
    story: string;
    quote: string | null;
    question: string;
    options?: string[];
  },
): Dispute {
  return {
    id: `${role}-${decisionId}`,
    role,
    decisionId,
    decisionName: pointFor(points, decisionId)?.name ?? decisionId,
    title: parts.title,
    severity: parts.severity,
    severityWhy: parts.severityWhy,
    expectation: parts.expectation,
    interpretation: parts.interpretation,
    story: parts.story,
    quote: parts.quote,
    question: parts.question,
    options: (parts.options ?? []).slice(0, 3),
  };
}

/* ---------------- "That's not what I asked for" ---------------- */

const PAYMENT = /\b(payment gateway|online payments?|payments?|pay online|checkout)\b/i;
const PAYMENT_METHOD = /\b(upi|cards?|credit card|debit card|razorpay|stripe|paytm|phonepe|gpay|google pay|net ?banking|cash on delivery|cod|wallets?)\b/i;
const LOGIN = /\b(login|log in|sign ?in|sign ?up|user accounts?|accounts?)\b/i;
const LOGIN_METHOD = /\b(otp|google|email|password|phone number|mobile number|facebook)\b/i;
const APP = /\b(app|application)\b/i;
const APP_KIND = /\b(website|web ?app|web application|android|ios|iphone|play ?store|app ?store|pwa)\b/i;
const BOOKING = /\b(booking|bookings|reservations?|appointments?)\b/i;
const BOOKING_DETAIL = /\b(calendar|slot|confirm(?:ed|ation)?|deposit|advance|instant)\b/i;
const STYLE_VAGUE = /\b(modern|clean|premium|attractive|beautiful|professional|stylish|elegant|eye-catching|world-class|cool)\b/i;

function clientDispute(text: string, points: Point[]): Dispute | null {
  const pay = find(text, PAYMENT);
  if (pay && !PAYMENT_METHOD.test(text)) {
    return make("client", "integrations", points, {
      quote: pay,
      title: "Which payment methods?",
      severity: "High",
      severityWhy: "Payments touch checkout, testing and the gateway account; changing them late means rework.",
      expectation: "Customers can pay with UPI (and maybe cash on delivery).",
      interpretation: "A card payment gateway is enough.",
      story: `You connect card payments. At launch the client tries to pay with UPI, which most of their customers use, and finds it missing.`,
      question: "Which payment methods must the checkout accept?",
      options: ["UPI only", "UPI and debit/credit cards", "UPI, cards, net banking and cash on delivery"],
    });
  }
  const app = find(text, APP);
  if (app && !APP_KIND.test(text)) {
    return make("client", "deliverable", points, {
      quote: app,
      title: "Website or Play Store app?",
      severity: "High",
      severityWhy: "A web app and a store app are different builds with different cost and time.",
      expectation: "An app customers download from the Play Store.",
      interpretation: "A web app that opens in the browser.",
      story: `You build a web app that opens in the browser. The client expected to download it from the Play Store, so the work is "not what they asked for".`,
      question: "Should this be a website that works on phones, or an app people download from the Play Store / App Store?",
      options: ["A website that works on phones", "An Android app on the Play Store", "Android and iPhone apps"],
    });
  }
  const login = find(text, LOGIN);
  if (login && !LOGIN_METHOD.test(text)) {
    return make("client", "integrations", points, {
      quote: login,
      title: "How do people log in?",
      severity: "Medium",
      severityWhy: "Changing the login method later affects sign-up, data and testing.",
      expectation: "Log in with a one-time code on the phone.",
      interpretation: "Email and password login.",
      story: `You build email and password login. The client's customers expected a one-time code on their phone, and complain they cannot sign in.`,
      question: "How should people log in?",
      options: ["Phone number with OTP", "Email and password", "Google sign-in"],
    });
  }
  const booking = find(text, BOOKING);
  if (booking && !BOOKING_DETAIL.test(text)) {
    return make("client", "integrations", points, {
      quote: booking,
      title: "What does booking mean?",
      severity: "Medium",
      severityWhy: "A request form and live slot booking are very different amounts of work.",
      expectation: "Customers pick a free slot and get an instant confirmation.",
      interpretation: "A form that sends a booking request.",
      story: `You build a form that sends a booking request. The client expected customers to pick a free slot and get an instant confirmation.`,
      question: "How should booking work?",
      options: ["Customer sends a request, we confirm by phone", "Customer picks a free slot and it is confirmed instantly", "Customer picks a slot and pays an advance"],
    });
  }
  const style = pointFor(points, "style");
  const styleWord = find(text, STYLE_VAGUE);
  if (styleWord && isOpen(style)) {
    return make("client", "style", points, {
      quote: styleWord,
      title: `What does "${styleWord}" look like?`,
      severity: "Medium",
      severityWhy: "Style words mean different things to different people; a redesign costs days.",
      expectation: "A look like the brands the client admires.",
      interpretation: `The developer's own idea of "${styleWord}".`,
      story: `You design a light, minimal site, because that is "${styleWord}" to you. The client meant dark and bold like their competitor, and asks for a redesign.`,
      question: "Share two websites whose look you like, and one you do not.",
      options: [],
    });
  }
  /* Any point the client mentioned in words that allow two readings. */
  const twoWay = points.find((p) => p.label === "Unclear" && p.readings.length >= 2 && p.quotes.length > 0);
  if (twoWay) {
    return make("client", twoWay.id, points, {
      quote: twoWay.quotes[0].text,
      title: `${twoWay.name}: two readings`,
      severity: twoWay.cost >= 4 ? "High" : "Medium",
      severityWhy: `${twoWay.name} is ${twoWay.cost >= 4 ? "a core" : "an important"} decision and the words allow two readings.`,
      expectation: twoWay.readings[1],
      interpretation: twoWay.readings[0],
      story: `You build it as "${twoWay.readings[0]}". The client meant "${twoWay.readings[1]}".`,
      question: twoWay.question,
      options: twoWay.readings.slice(0, 3),
    });
  }
  return null;
}

/* ---------------- "That wasn't included in the scope" ---------------- */

const OPEN_ENDED =
  /\b(etc\.?|and so on|and more|everything|all (?:the )?(?:features|pages)|full[- ]?fledged|complete (?:website|app|solution|package)|like (?:amazon|flipkart|zomato|swiggy|uber|myntra|airbnb)|similar to [a-z]+|whatever (?:is )?needed|aur bhi|sab kuch)\b/i;

function developerDispute(text: string, points: Point[]): Dispute | null {
  const open = find(text, OPEN_ENDED);
  if (open) {
    return make("developer", "pages", points, {
      quote: open,
      title: "Open-ended scope",
      severity: "High",
      severityWhy: "Open-ended words leave the scope without an end; every extra becomes a negotiation.",
      expectation: `Anything that fits "${open}" is included.`,
      interpretation: "Only the items that were listed are included.",
      story: `The client reads "${open}" as covering anything they think of later: reviews, a blog, an admin panel. You priced only what was listed, and every extra becomes an argument.`,
      question: "Can we list every page and feature included in the price? Anything not on the list is quoted separately.",
      options: ["Yes, only the listed pages and features", "Some items are missing from the list"],
    });
  }
  const pages = pointFor(points, "pages");
  if (isOpen(pages)) {
    return make("developer", "pages", points, {
      quote: pages!.quotes[0]?.text ?? null,
      title: "No fixed page list",
      severity: "High",
      severityWhy: "The page list sets the size of the whole job.",
      expectation: "Every page a website 'normally' has.",
      interpretation: "Only the pages the developer expected.",
      story: `You build the pages you expected. The client then asks for a blog, an FAQ and a careers page, saying they were "obviously" part of a website.`,
      question: pages!.question,
      options: pages!.readings.slice(0, 3),
    });
  }
  const revisions = pointFor(points, "revisions");
  if (isOpen(revisions)) {
    return make("developer", "revisions", points, {
      quote: revisions!.quotes[0]?.text ?? null,
      title: "No limit on changes",
      severity: "Medium",
      severityWhy: "Without a limit, design changes can go on with no extra pay.",
      expectation: "Changes until it looks right.",
      interpretation: "A few rounds of changes.",
      story: `After the third round of design changes the client asks for a fourth, and a fifth. Nothing says how many rounds the price covers.`,
      question: "How many rounds of changes are included in the price?",
      options: ["2 rounds of changes", "3 rounds of changes", "1 round, then extra changes are paid"],
    });
  }
  const content = pointFor(points, "content");
  if (isOpen(content)) {
    return make("developer", "content", points, {
      quote: content!.quotes[0]?.text ?? null,
      title: "Who writes the content?",
      severity: "Medium",
      severityWhy: "Writing text and finding photos is real work that is often not priced.",
      expectation: "The developer provides the text and photos.",
      interpretation: "The client sends all text and photos.",
      story: `Halfway through, the client expects you to write all the text and find the photos: work you never priced.`,
      question: "Who writes the text and supplies the photos?",
      options: ["The client sends all text and photos", "The developer writes text; client sends photos", "The developer handles both (extra cost)"],
    });
  }
  return null;
}

/* ---------------- "Nobody defined what completion meant" ---------------- */

const DEADLINE_VAGUE = /\b(soon|asap|as soon as possible|urgent(?:ly)?|quickly|jaldi|whenever)\b/i;

function managerDispute(text: string, points: Point[]): Dispute | null {
  const done = pointFor(points, "done");
  if (isOpen(done)) {
    return make("manager", "done", points, {
      quote: done!.quotes[0]?.text ?? null,
      title: "No definition of done",
      severity: "High",
      severityWhy: "The final payment depends on it, and nothing says when the work is finished.",
      expectation: "Done when everything feels right to the client.",
      interpretation: "Done when the site is live.",
      story: `The site is live, but the client will not release the final payment until "a few small fixes" are done, and the list keeps growing. Nobody wrote down what finished means.`,
      question: "What must be true for the project to count as finished, so the final payment is made?",
      options: ["The site is live on the client's domain", "The client approves the final version in writing", "Live, plus 7 days of bug fixes"],
    });
  }
  const deadline = pointFor(points, "deadline");
  const vague = find(text, DEADLINE_VAGUE);
  if (isOpen(deadline) && (vague || deadline!.label === "Missing")) {
    return make("manager", "deadline", points, {
      quote: vague,
      title: vague ? `What date is "${vague}"?` : "No launch date",
      severity: "High",
      severityWhy: "Without a date, nobody can say whether the project is late.",
      expectation: vague ? "Live within days." : "Live whenever the client needs it.",
      interpretation: vague ? "Live within a few weeks." : "Live when the work is finished.",
      story: vague
        ? `"${vague}" means next week to the client and next month to you. The project is "late" without anyone agreeing a date.`
        : `No launch date was set. The client starts asking why it is not live yet, and nobody can say whether the work is late.`,
      question: "What is the exact date the site must be live?",
      options: [],
    });
  }
  return null;
}

/** Rule-based prediction. Used when the AI is not available, and to fill gaps the AI leaves. */
export function simulateDisputes(message: string, points: Point[]): Dispute[] {
  const text = message.replace(/\s+/g, " ");
  const out: Dispute[] = [];
  for (const fn of [clientDispute, developerDispute, managerDispute]) {
    const d = fn(text, points);
    if (d && !out.some((o) => o.decisionId === d.decisionId)) out.push(d);
  }
  return out;
}

/** Where each dispute stands, from what the project already records. */
export function disputeStatus(
  d: Dispute,
  state: {
    accepted: Record<string, unknown>;
    clientAnswers: Record<string, { undecided?: boolean } | undefined>;
    links: Array<{ kind: string; createdAt: string; questionIds?: string[]; revokedAt?: string | null }>;
  },
): DisputeStatus {
  if (state.accepted[d.decisionId]) return "prevented";
  if (d.dismissedAt) return "dismissed";
  if (d.resolvedAt) return "resolved";
  const answer = state.clientAnswers[d.decisionId];
  if (answer && !answer.undecided) return "answered";
  if (answer && answer.undecided) return "undecided";
  if (!d.resolveAt) return "open";
  const sent = state.links.some(
    (l) => l.kind === "questions" && !l.revokedAt && l.createdAt >= d.resolveAt! && l.questionIds?.includes(d.decisionId),
  );
  return sent ? "asked" : "ready";
}
