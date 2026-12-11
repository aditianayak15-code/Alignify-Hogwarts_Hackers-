/**
 * Intent vs commitment: what the client wants, and what the builder has agreed to deliver,
 * kept as two separate things. A client clarification never counts as the builder agreeing.
 */
import type { Commitment } from "./projectStore";
import type { Point } from "./types";

export type TrackState =
  | "awaiting"
  | "clarified"
  | "review"
  | "accepted"
  | "declined"
  | "renegotiate"
  | "agreed"
  | "unresolved";

export const TRACK_LABEL: Record<TrackState, string> = {
  awaiting: "Awaiting clarification",
  clarified: "Client clarified",
  review: "Builder review pending",
  accepted: "Accepted by builder",
  declined: "Declined by builder",
  renegotiate: "Needs renegotiation",
  agreed: "Agreed",
  unresolved: "Unresolved",
};

export type Comparison = "Match" | "Partial match" | "Conflict" | "Unresolved";

export interface TrackRow {
  id: string;
  name: string;
  /** What the client said or clarified: their words only. */
  clientSide: string | null;
  clientSource: "request" | "clarification" | "agreed" | null;
  /** What the builder proposes to deliver. */
  builderSide: string | null;
  state: TrackState;
  comparison: Comparison;
  /** Accept is only allowed on the client's clarification or on a point the request states clearly. */
  canAccept: boolean;
}

export function trackRow(
  point: Point,
  ctx: {
    accepted?: { answer: string } | undefined;
    clientAnswer?: { text: string; undecided: boolean } | undefined;
    commitment?: Commitment | undefined;
    chosenReading?: string | null;
    verdict?: string | null;
    askedInLink: boolean;
  },
): TrackRow {
  const c = ctx.commitment;
  const quote = point.quotes[0]?.text ?? null;
  const clarified = ctx.clientAnswer && !ctx.clientAnswer.undecided ? ctx.clientAnswer.text : null;
  const builderSide = c?.proposal?.trim() || ctx.chosenReading || (point.label === "Confirmed" ? point.readings[0] ?? null : null);

  let clientSide: string | null = null;
  let clientSource: TrackRow["clientSource"] = null;
  if (ctx.accepted) {
    clientSide = ctx.accepted.answer;
    clientSource = "agreed";
  } else if (clarified) {
    clientSide = clarified;
    clientSource = "clarification";
  } else if (point.label === "Confirmed" && quote) {
    clientSide = quote;
    clientSource = "request";
  } else if (quote) {
    clientSide = quote;
    clientSource = "request";
  }

  let state: TrackState;
  if (c?.state === "declined") state = "declined";
  else if (c?.state === "renegotiate") state = "renegotiate";
  else if (ctx.accepted) state = "agreed";
  else if (clarified) state = c?.state === "accepted" ? "accepted" : "review";
  else if (point.label === "Confirmed") state = c?.state === "accepted" ? "agreed" : "review";
  else state = ctx.askedInLink ? "awaiting" : "unresolved";

  let comparison: Comparison;
  if (state === "declined" || state === "renegotiate") comparison = "Conflict";
  else if (ctx.accepted || state === "agreed") comparison = "Match";
  else if (ctx.verdict === "Match") comparison = "Match";
  else if (ctx.verdict === "Partial") comparison = "Partial match";
  else if (ctx.verdict === "Conflict") comparison = "Conflict";
  else comparison = "Unresolved";

  const canAccept = Boolean(clarified) || (point.label === "Confirmed" && Boolean(quote));
  return { id: point.id, name: point.name, clientSide, clientSource, builderSide, state, comparison, canAccept };
}
