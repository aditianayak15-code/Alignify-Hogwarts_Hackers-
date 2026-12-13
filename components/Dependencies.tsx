"use client";

import { useState } from "react";
import { useProject } from "@/components/ProjectProvider";
import { reqId } from "@/lib/decisions";
import { decisionLinks, featureChains } from "@/lib/dependencies";
import type { DepChoice } from "@/lib/projectStore";
import { openTab } from "@/lib/wsnav";

const CHOICE_TEXT: Record<DepChoice, string> = { needed: "Needed", "not-needed": "Not needed", ask: "Ask the client" };

/** Requirement dependency detector: small, rule-based, and labelled as suggestions. */
export default function Dependencies() {
  const { data, agreedPoints, depStatus, setDep } = useProject();
  const [openLinks, setOpenLinks] = useState(false);
  if (!data) return null;

  const chains = featureChains(data.message);
  const links = decisionLinks(agreedPoints);
  const blocking = links.filter((l) => l.blocking);
  const shownLinks = openLinks ? links : blocking;

  return (
    <section className="deps" aria-labelledby="deps-title">
      <p className="dsim__eyebrow">Dependencies</p>
      <h3 className="dsim__title" id="deps-title">
        What depends on what
      </h3>
      <p className="dsim__sub">
        Suggestions from fixed rules, not facts from the client. A feature the client names usually needs other parts
        the message does not mention: decide each one so nothing is assumed.
      </p>

      {chains.length === 0 ? (
        <p className="dsim__empty">No feature in this message (ordering, payments, login, booking, dashboard) needs a dependency check.</p>
      ) : (
        <div className="deps__chains">
          {chains.map((c) => {
            const undecided = c.parts.filter((p) => !p.mentioned && !depStatus[p.key]).length;
            return (
              <div className="chain" key={c.key}>
                <div className="chain__head">
                  <p className="chain__title">
                    {c.feature} <mark>&ldquo;{c.quote}&rdquo;</mark>
                  </p>
                  <button type="button" className="linkbtn" onClick={() => openTab("requirements", c.relatesTo)}>
                    {reqId(c.relatesTo)} →
                  </button>
                </div>
                <p className="chain__sum">
                  {undecided === 0 ? "✓ Every part is mentioned or decided." : `${undecided} part${undecided === 1 ? "" : "s"} not mentioned and not decided.`}
                </p>
                <ul className="chain__parts">
                  {c.parts.map((p) => {
                    const choice = depStatus[p.key];
                    return (
                      <li key={p.key} className={p.mentioned ? "is-mentioned" : choice ? "is-decided" : "is-open"}>
                        <span className="chain__label">{p.label}</span>
                        {p.mentioned ? (
                          <span className="chain__state chain__state--ok">Mentioned: &ldquo;{p.mentioned}&rdquo;</span>
                        ) : (
                          <span className="chain__choices" role="group" aria-label={`Decide: ${p.label}`}>
                            {(Object.keys(CHOICE_TEXT) as DepChoice[]).map((k) => (
                              <button
                                key={k}
                                type="button"
                                aria-pressed={choice === k}
                                className={choice === k ? "chip chip--on" : "chip"}
                                onClick={() => setDep(p.key, `${c.feature}: ${p.label}`, choice === k ? null : k)}
                              >
                                {CHOICE_TEXT[k]}
                              </button>
                            ))}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      <div className="rdy__head">
        <h4>
          {openLinks ? `All ${links.length} decision links` : `${blocking.length} decision${blocking.length === 1 ? "" : "s"} waiting on another`}
        </h4>
        <button type="button" className="btn btn--small btn--ghost" onClick={() => setOpenLinks(!openLinks)}>
          {openLinks ? "Show waiting only" : "Show all links"}
        </button>
      </div>
      {shownLinks.length === 0 ? (
        <p className="rdy__none">✓ No decision is waiting on an open one.</p>
      ) : (
        <ul className="dlinks">
          {shownLinks.map((l) => (
            <li key={`${l.parent}-${l.child}`} className={l.blocking ? "dlink dlink--blocking" : "dlink"}>
              <button type="button" className="linkbtn" onClick={() => openTab("requirements", l.parent)}>
                {reqId(l.parent)} {l.parentName}
              </button>
              <span className={l.parentOpen ? "rstat rstat--warn" : "rstat rstat--ok"}>{l.parentOpen ? "Open" : "Settled"}</span>
              <span className="dlink__arrow" aria-hidden="true">
                →
              </span>
              <button type="button" className="linkbtn" onClick={() => openTab("requirements", l.child)}>
                {reqId(l.child)} {l.childName}
              </button>
              <span className={l.childOpen ? "rstat rstat--warn" : "rstat rstat--ok"}>{l.childOpen ? "Open" : "Settled"}</span>
              <span className="dlink__why">{l.why}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
