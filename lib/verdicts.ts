/** How comparison results are shown. "No clear answer" reads better as "Needs clarification". */
export function verdictLabel(verdict: string): string {
  switch (verdict) {
    case "Match":
      return "Match";
    case "Partial":
      return "Partial match";
    case "Conflict":
      return "Conflict";
    case "No clear answer":
      return "Needs clarification";
    default:
      return verdict;
  }
}

export const VERDICT_CLASS: Record<string, string> = {
  Match: "verdict verdict--ok",
  Partial: "verdict verdict--warn",
  Conflict: "verdict verdict--bad",
  "No clear answer": "verdict verdict--mute",
};
