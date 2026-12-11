/**
 * Requirement dependency detector. Deterministic rules only; every link is labelled as a rule-based suggestion.
 */
import type { DecisionId } from "./decisions";
import type { Point } from "./types";

export interface DecisionLink {
  parent: DecisionId;
  child: DecisionId;
  why: string;
}

/** How decisions depend on each other: the child cannot be settled well while the parent is open. */
export const DECISION_LINKS: DecisionLink[] = [
  { parent: "deliverable", child: "pages", why: "The page list depends on what is being delivered." },
  { parent: "pages", child: "budget", why: "The price depends on the number of pages and features." },
  { parent: "pages", child: "deadline", why: "The deadline depends on how much has to be built." },
  { parent: "integrations", child: "budget", why: "Payments, login or booking change the price." },
  { parent: "content", child: "deadline", why: "Launch waits for the text and photos." },
  { parent: "style", child: "revisions", why: "An unclear style usually means more rounds of changes." },
  { parent: "done", child: "budget", why: "The final payment depends on what counts as finished." },
];

export interface FeatureChain {
  key: string;
  feature: string;
  /** The client's words that mention the feature. */
  quote: string;
  relatesTo: DecisionId;
  parts: Array<{ key: string; label: string; mentioned: string | null }>;
}

const CHAINS: Array<{
  key: string;
  feature: string;
  trigger: RegExp;
  relatesTo: DecisionId;
  parts: Array<{ key: string; label: string; words: RegExp }>;
}> = [
  {
    key: "ordering",
    feature: "Online ordering",
    trigger: /\b(online order(?:ing|s)?|order online|ordering|e-?commerce|online (?:shop|store)|cart|checkout)\b/i,
    relatesTo: "integrations",
    parts: [
      { key: "catalogue", label: "Product or menu catalogue", words: /\b(catalog(?:ue)?|products?|menu)\b/i },
      { key: "cart", label: "Cart", words: /\bcart\b/i },
      { key: "checkout", label: "Checkout", words: /\bcheckout\b/i },
      { key: "payment", label: "Payment method (UPI, cards, cash on delivery)", words: /\b(upi|cards?|razorpay|stripe|cash on delivery|cod)\b/i },
      { key: "notify", label: "Order notifications (SMS, WhatsApp or email)", words: /\b(notif\w*|sms|whatsapp|email alert)\b/i },
      { key: "manage", label: "Order management for the owner", words: /\b(admin|dashboard|manage orders?|order management)\b/i },
    ],
  },
  {
    key: "payments",
    feature: "Online payments",
    trigger: /\b(payment gateway|online payments?|payments?|pay online)\b/i,
    relatesTo: "integrations",
    parts: [
      { key: "method", label: "Which methods (UPI, cards, net banking)", words: /\b(upi|cards?|net ?banking|wallets?)\b/i },
      { key: "account", label: "Whose gateway account (Razorpay, Stripe…)", words: /\b(razorpay|stripe|paytm|phonepe|cashfree|payu)\b/i },
      { key: "refund", label: "Refunds and failed payments", words: /\brefunds?\b/i },
    ],
  },
  {
    key: "login",
    feature: "User login",
    trigger: /\b(login|log in|sign ?in|sign ?up|user accounts?|customer accounts?)\b/i,
    relatesTo: "integrations",
    parts: [
      { key: "method", label: "Login method (OTP, email, Google)", words: /\b(otp|email|google|password)\b/i },
      { key: "reset", label: "Password reset or account recovery", words: /\b(reset|forgot|recover)\b/i },
      { key: "profile", label: "What users can do after login", words: /\b(profile|order history|my account|saved)\b/i },
    ],
  },
  {
    key: "booking",
    feature: "Online booking",
    trigger: /\b(booking|bookings|reservations?|appointments?)\b/i,
    relatesTo: "integrations",
    parts: [
      { key: "slots", label: "Available slots or calendar", words: /\b(slots?|calendar|availability)\b/i },
      { key: "confirm", label: "Confirmation message", words: /\b(confirm\w*|sms|whatsapp|email)\b/i },
      { key: "cancel", label: "Cancellation rule", words: /\bcancel\w*\b/i },
    ],
  },
  {
    key: "dashboard",
    feature: "Dashboard or admin panel",
    trigger: /\b(dashboard|admin panel|admin|cms)\b/i,
    relatesTo: "deliverable",
    parts: [
      { key: "what", label: "What can be managed (products, orders, users)", words: /\b(manage|products?|orders?|users?|inventory)\b/i },
      { key: "who", label: "Who can log in to it", words: /\b(staff|owner|admin login|roles?)\b/i },
      { key: "reports", label: "Reports or numbers to show", words: /\b(reports?|analytics|sales figures?)\b/i },
    ],
  },
];

function first(text: string, re: RegExp): string | null {
  const m = re.exec(text);
  return m ? m[0] : null;
}

/** Features the client mentioned, and which of their usual parts the message actually covers. */
export function featureChains(message: string): FeatureChain[] {
  const text = message.replace(/\s+/g, " ");
  const out: FeatureChain[] = [];
  for (const c of CHAINS) {
    const quote = first(text, c.trigger);
    if (!quote) continue;
    /* "payments" inside an ordering request is shown once, under ordering. */
    if (c.key === "payments" && out.some((o) => o.key === "ordering")) continue;
    out.push({
      key: c.key,
      feature: c.feature,
      quote,
      relatesTo: c.relatesTo,
      parts: c.parts.map((p) => {
        const hit = first(text, p.words);
        return { key: `${c.key}.${p.key}`, label: p.label, mentioned: hit };
      }),
    });
  }
  return out;
}

export interface LinkView extends DecisionLink {
  parentName: string;
  childName: string;
  parentOpen: boolean;
  childOpen: boolean;
  /** The parent is open, so the child cannot be settled safely yet. */
  blocking: boolean;
}

export function decisionLinks(points: Point[]): LinkView[] {
  const byId = new Map(points.map((p) => [p.id, p]));
  return DECISION_LINKS.filter((l) => byId.has(l.parent) && byId.has(l.child)).map((l) => {
    const parent = byId.get(l.parent)!;
    const child = byId.get(l.child)!;
    const parentOpen = parent.label !== "Confirmed";
    const childOpen = child.label !== "Confirmed";
    return { ...l, parentName: parent.name, childName: child.name, parentOpen, childOpen, blocking: parentOpen };
  });
}
