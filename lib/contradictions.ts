/**
 * Spot requests that pull against each other, and show the client's own words for both sides.
 * Rule-based and cautious: it raises a question, it never decides anything.
 */

export interface Contradiction {
  id: string;
  title: string;
  explain: string;
  /** Exact phrases from the message that cause it. */
  quotes: string[];
}

const COMPLEX = [
  "payment gateway",
  "payments",
  "payment",
  "upi",
  "razorpay",
  "stripe",
  "login",
  "sign up",
  "signup",
  "user accounts",
  "dashboard",
  "admin panel",
  "booking",
  "subscription",
  "cart",
  "checkout",
  "inventory",
  "chat",
  "mobile app",
  "app",
  "api",
  "integration",
  "multi-language",
  "tracking",
];

function findAll(text: string, phrases: string[]): string[] {
  const lower = text.toLowerCase();
  const out: string[] = [];
  for (const p of phrases) {
    const re = new RegExp(`(^|[^a-z])${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^a-z])`, "i");
    const m = re.exec(lower);
    if (m && !out.some((o) => o.toLowerCase().includes(p))) out.push(text.substr(m.index + m[1].length, p.length));
  }
  return out;
}

/** Amount in rupees from phrases like ₹40,000 / 40k / 2 lakh / 10000 rupees / ten thousand. */
export function parseBudgets(text: string): Array<{ amount: number; quote: string }> {
  const out: Array<{ amount: number; quote: string }> = [];
  const re =
    /(₹\s?\d[\d,]*(?:\.\d+)?\s?(?:k|lakh|lakhs|lac|l)?|\b\d[\d,]*(?:\.\d+)?\s?(?:k|lakh|lakhs|lac)\b|\b\d[\d,]{3,}\s?(?:rs|inr|rupees)?\b|\b(?:rs\.?|inr)\s?\d[\d,]*\b|\b(?:one|two|three|four|five|ten|fifteen|twenty|fifty)\s+(?:thousand|lakh)\b)/gi;
  const wordNum: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, twenty: 20, fifty: 50 };
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const raw = m[0];
    const lower = raw.toLowerCase();
    const near = text.slice(Math.max(0, m.index - 40), m.index + raw.length + 25).toLowerCase();
    if (!/(budget|₹|rs|inr|rupee|cost|price|pay|lakh|thousand|\bk\b)/.test(near + lower)) continue;
    let amount: number;
    const wm = /(one|two|three|four|five|ten|fifteen|twenty|fifty)\s+(thousand|lakh)/.exec(lower);
    if (wm) amount = wordNum[wm[1]] * (wm[2] === "lakh" ? 100000 : 1000);
    else {
      const n = parseFloat(lower.replace(/[^\d.]/g, ""));
      if (!Number.isFinite(n)) continue;
      amount = /lakh|lac|\bl\b/.test(lower) ? n * 100000 : /k\b/.test(lower) ? n * 1000 : n;
    }
    if (amount >= 500 && amount <= 100_000_000) out.push({ amount, quote: raw.trim() });
  }
  return out;
}

const SHORT_DEADLINE = /\b(tomorrow|today|tonight|this week|by monday|by friday|in (?:2|3|4|5|two|three|four|five) days|within (?:a|one|1) week|asap|urgent(?:ly)?|immediately|next (?:monday|tuesday|wednesday|thursday|friday)|kal tak|jaldi se jaldi)\b/i;
const SIMPLE = /\b(simple|basic|small|just a|only a|quick|minimal|chhota|sirf)\b/i;

function pageCount(text: string): Array<{ n: number; quote: string }> {
  const out: Array<{ n: number; quote: string }> = [];
  const re = /\b(\d{1,3})\s*(?:-\s*)?(pages?|screens?)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ n: parseInt(m[1], 10), quote: m[0] });
  return out;
}

export function findContradictions(message: string): Contradiction[] {
  const text = message.replace(/\s+/g, " ");
  const found: Contradiction[] = [];
  const complex = findAll(text, COMPLEX);

  const simple = SIMPLE.exec(text);
  if (simple && complex.length >= 2) {
    found.push({
      id: "simple-vs-complex",
      title: "“Simple”, but with complex features",
      explain: `The client calls it ${simple[0]}, but also asks for ${complex.slice(0, 4).join(", ")}. These features take real time; agree what "simple" means before quoting.`,
      quotes: [simple[0], ...complex.slice(0, 3)],
    });
  }

  const short = SHORT_DEADLINE.exec(text);
  const pages = pageCount(text);
  const bigScope = complex.length >= 3 || pages.some((p) => p.n >= 8);
  if (short && bigScope) {
    found.push({
      id: "deadline-vs-scope",
      title: "Very short deadline for the amount of work",
      explain: `The client wants it ${short[0]}, but the request includes ${
        pages.length ? `${pages[0].quote} and ` : ""
      }${complex.slice(0, 3).join(", ") || "several features"}. Check which part they need first.`,
      quotes: [short[0], ...(pages[0] ? [pages[0].quote] : []), ...complex.slice(0, 2)],
    });
  }

  const budgets = parseBudgets(text);
  if (budgets.length === 1 && budgets[0].amount < 15000 && complex.length >= 2) {
    found.push({
      id: "budget-vs-scope",
      title: "Budget may not cover the features asked for",
      explain: `A budget of ${budgets[0].quote} is small for ${complex.slice(0, 3).join(", ")}. Agree what fits the budget, or the budget for everything.`,
      quotes: [budgets[0].quote, ...complex.slice(0, 2)],
    });
  }

  const distinctBudgets = budgets.filter((b, i, arr) => arr.findIndex((x) => Math.abs(x.amount - b.amount) < 1) === i);
  if (distinctBudgets.length >= 2) {
    found.push({
      id: "two-budgets",
      title: "Two different budgets mentioned",
      explain: `The message gives ${distinctBudgets.map((b) => b.quote).join(" and ")}. Ask which one is the real budget.`,
      quotes: distinctBudgets.slice(0, 3).map((b) => b.quote),
    });
  }

  const distinctPages = pages.filter((p, i, arr) => arr.findIndex((x) => x.n === p.n) === i);
  if (distinctPages.length >= 2) {
    found.push({
      id: "two-page-counts",
      title: "Two different page counts",
      explain: `The message mentions ${distinctPages.map((p) => p.quote).join(" and ")}. Ask how many pages are really needed.`,
      quotes: distinctPages.slice(0, 3).map((p) => p.quote),
    });
  }

  return found;
}
