"use client";

import { changeOfMind, sourcesOf } from "@/lib/conversation";
import type { Point } from "@/lib/types";

/** Strip the "[date] Name: " prefix if a quote happens to include it. */
function body(text: string) {
  return text.replace(/^\[[^\]]{1,40}\]\s[^:\n]{1,80}:\s(\(voice note\)\s)?/, "");
}

/**
 * The client's exact words for one decision. For an imported conversation, each quote shows the
 * message it came from (who and when), the latest one is marked as the one that counts, and a
 * change of mind is flagged for the person to confirm. Nothing is decided for them.
 */
export default function QuotesWithSources({ point, source }: { point: Point; source: string }) {
  const sources = sourcesOf(source, point.quotes);

  if (!sources) {
    return (
      <div className="point__quotes">
        {point.quotes.map((quote) => (
          <blockquote key={quote.start} className="quote">
            <mark>{quote.text}</mark>
          </blockquote>
        ))}
      </div>
    );
  }

  const change = changeOfMind(sources);
  const distinct = new Set(sources.map((s) => s.source?.index ?? -1)).size;
  const latestIndex = sources[sources.length - 1]?.source?.index;

  return (
    <div className="point__quotes">
      {change && (
        <p className="srcflag" role="note">
          <b>Changed their mind?</b> {change.why} Earlier ({change.earlier.source!.stamp}): “{body(change.earlier.quote.text)}”. Latest (
          {change.latest.source!.stamp}): “{body(change.latest.quote.text)}”. The latest is used. Confirm it with the client before it goes
          into the agreement.
        </p>
      )}
      {sources.map(({ quote, source: src }) => {
        const latest = distinct > 1 && src?.index === latestIndex;
        const superseded = distinct > 1 && change && src && src.index !== latestIndex;
        return (
          <blockquote key={quote.start} className={`quote quote--src${superseded ? " quote--old" : ""}`}>
            <mark>{body(quote.text)}</mark>
            {src && (
              <span className="quote__src">
                {src.voice ? "Voice note · " : ""}
                {src.sender} · {src.stamp} · message {src.index}
                {latest && <b className="quote__latest"> · latest</b>}
              </span>
            )}
          </blockquote>
        );
      })}
    </div>
  );
}
