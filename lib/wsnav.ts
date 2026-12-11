/** Move between tabs of the Review workspace, optionally to one requirement. */
export type WsTab = "overview" | "requirements" | "stress" | "agreement" | "planning" | "deliverables";

export const WS_TABS: Array<{ id: WsTab; label: string }> = [
  { id: "overview", label: "Overview & readiness" },
  { id: "requirements", label: "Requirements" },
  { id: "stress", label: "Stress test" },
  { id: "agreement", label: "Agreement" },
  { id: "planning", label: "Planning" },
  { id: "deliverables", label: "Brief & questions" },
];

export function parseWsHash(hash: string): { tab: WsTab; target: string | null } | null {
  const m = /^#(overview|requirements|stress|agreement|planning|deliverables)(?::([a-z0-9-]+))?$/i.exec(hash);
  if (!m) return null;
  return { tab: m[1].toLowerCase() as WsTab, target: m[2] ?? null };
}

export function openTab(tab: WsTab, target?: string) {
  const hash = `#${tab}${target ? `:${target}` : ""}`;
  if (window.location.hash === hash) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else window.location.hash = hash;
}
