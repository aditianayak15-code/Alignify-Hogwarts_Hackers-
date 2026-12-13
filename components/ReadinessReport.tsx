"use client";

import { useMemo, useState } from "react";
import { useProject } from "@/components/ProjectProvider";
import { reqId } from "@/lib/decisions";
import { disputeStatus, isClosed } from "@/lib/disputes";
import { buildReadiness, type ReadinessReport as Report } from "@/lib/readiness";
import { openTab } from "@/lib/wsnav";

export function useReadiness(): Report | null {
  const { data, points, accepted, results, disputes, clientAnswers, links, commitments } = useProject();
  return useMemo(() => {
    if (!data) return null;
    const conflicts = new Set(Object.entries(results).filter(([, r]) => r.verdict === "Conflict").map(([id]) => id));
    const items = disputes && disputes.forMessage === data.message ? disputes.items : [];
    const openRisks = items.filter(
      (d) => d.severity === "High" && !isClosed(disputeStatus(d, { accepted, clientAnswers, links })),
    ).length;
    const hardConflicts = new Set(
      Object.entries(commitments)
        .filter(([, c]) => c.state === "declined" || c.state === "renegotiate")
        .map(([id]) => id),
    );
    return buildReadiness(points, { accepted, conflicts, hardConflicts, openRisks });
  }, [data, points, accepted, results, disputes, clientAnswers, links, commitments]);
}

const STATUS_CLASS: Record<string, string> = {
  Settled: "rstat rstat--ok",
  Unclear: "rstat rstat--warn",
  Missing: "rstat rstat--mute",
  Conflict: "rstat rstat--bad",
};

export default function ReadinessReport() {
  const report = useReadiness();
  const [showAll, setShowAll] = useState(false);
  if (!report) return null;
  const open = report.areas.filter((a) => a.status !== "Settled");
  const shown = showAll ? report.areas : open;

  return (
    <section className="rdy" aria-labelledby="ready-title">
      <div className={`rdy__verdict rdy__verdict--${report.overall}`}>
        <div>
          <p className="rdy__eyebrow">Build readiness</p>
          <h3 className="rdy__title" id="ready-title">
            {report.headline}
          </h3>
          <p className="rdy__explain">{report.explain}</p>
        </div>
        <ul className="rdy__counts" aria-label="Decisions settled by importance">
          {(["Critical", "High", "Medium", "Low"] as const).map((imp) =>
            report.counts[imp].total ? (
              <li key={imp}>
                <span className="rdy__num">
                  {report.counts[imp].settled}/{report.counts[imp].total}
                </span>
                <span className="rdy__lbl">{imp}</span>
              </li>
            ) : null,
          )}
        </ul>
      </div>
      <p className="rdy__how">
        How this is decided: <b>Not ready</b> while any critical decision is open or an answer conflicts;{" "}
        <b>Ready with outstanding decisions</b> while high or medium decisions, or serious stress-test findings, are open;{" "}
        <b>Ready</b> only when those are all settled by the client&apos;s words or an agreed answer.
      </p>

      <div className="rdy__head">
        <h4>{showAll ? "All areas" : `${open.length} open area${open.length === 1 ? "" : "s"}, most important first`}</h4>
        <button type="button" className="btn btn--small btn--ghost" onClick={() => setShowAll(!showAll)}>
          {showAll ? "Show open only" : `Show all ${report.areas.length}`}
        </button>
      </div>
      {shown.length === 0 ? (
        <p className="rdy__none">✓ Every area is settled.</p>
      ) : (
        <div className="rtable" role="table" aria-label="Readiness by area">
          <div className="rtable__row rtable__row--head" role="row">
            <span role="columnheader">Area</span>
            <span role="columnheader">Status</span>
            <span role="columnheader">Evidence</span>
            <span role="columnheader">Next action</span>
          </div>
          {shown.map((a) => (
            <div className="rtable__row" role="row" key={a.id}>
              <span role="cell" className="rtable__area">
                <button type="button" className="linkbtn" onClick={() => openTab("requirements", a.id)}>
                  {reqId(a.id)} {a.name}
                </button>
                <span className={`imp imp--${a.importance.toLowerCase()}`}>{a.importance}</span>
              </span>
              <span role="cell">
                <span className={STATUS_CLASS[a.status]}>{a.status}</span>
              </span>
              <span role="cell" className="rtable__ev">
                {a.evidenceKind === "quote" ? (
                  <mark>&ldquo;{a.evidence}&rdquo;</mark>
                ) : a.evidenceKind === "agreed" ? (
                  <span className="rtable__agreed">Agreed: {a.evidence}</span>
                ) : (
                  <span className="rtable__none">{a.evidence}</span>
                )}
                {a.open && <span className="rtable__open">{a.open}</span>}
              </span>
              <span role="cell" className="rtable__next">
                {a.next}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
