"use client";

import { useMemo, useState } from "react";
import { agreementMarkdown, agreementSignature } from "@/lib/agreement";
import { isExpired, mailLink, whatsappLink } from "@/lib/share";
import { useProject } from "./ProjectProvider";

function when(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function downloadText(name: string, text: string, type = "text/markdown") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const WHO_LABEL = { developer: "You", client: "Client", system: "Alignify" } as const;

/** Saved agreement versions, sending one to the client to confirm, and downloads. */
export function AgreementPanel() {
  const {
    versions,
    confirmAgreement,
    createAgreementLink,
    agreedPoints,
    projectName,
    developerName,
    clientName,
    changes,
    events,
    links,
    revokeLink,
  } = useProject();
  const [open, setOpen] = useState<number | null>(null);
  const [link, setLink] = useState<{ n: number; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const latest = versions[versions.length - 1];
  const liveItems = agreedPoints.filter((p) => p.label === "Confirmed" && p.readings[0]).map((p) => ({ id: p.id, answer: p.readings[0] }));
  const latestDecisionItems = (latest?.items ?? []).filter((i) => !i.id.startsWith("extra-"));
  const differs = latest ? agreementSignature(liveItems) !== agreementSignature(latestDecisionItems) : liveItems.length > 0;
  const agreementLinks = links.filter((l) => l.kind === "agreement" && !l.revokedAt && !isExpired(l.expiresAt));

  function save() {
    const v = confirmAgreement();
    setNote(v ? `Version ${v.n} saved. Send it to the client to confirm.` : "Sign off at least one point before saving an agreement.");
    if (v) setOpen(v.n);
  }

  async function send(n: number) {
    const url = await createAgreementLink(n);
    if (url) setLink({ n, url });
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  function md(n: number) {
    const version = versions.find((v) => v.n === n);
    if (!version) return "";
    return agreementMarkdown({ projectName, version, developerName, clientName, changes, events });
  }

  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "project";

  return (
    <section className="agp" aria-label="Agreement versions">
      <div className="agp__head">
        <div>
          <h2 className="agp__title">Agreement</h2>
          <p className="agp__sub">
            Save what is agreed as a version. Saved versions never change: a later change creates a new version. Send a version
            to the client so they can confirm it too.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={save} disabled={!differs}>
          {latest ? (differs ? `Save as version ${versions.length + 1}` : `Version ${latest.n} is up to date`) : "Save as agreement version 1"}
        </button>
      </div>
      {note && <p className="notice notice--ok">{note}</p>}

      {versions.length === 0 ? (
        <p className="agp__empty">No agreement saved yet. Sign off the points you agree on, then save version 1.</p>
      ) : (
        <ul className="agp__list">
          {[...versions].reverse().map((v) => (
            <li key={v.n} className={v.n === latest?.n ? "agv agv--latest" : "agv"}>
              <div className="agv__row">
                <span className="agv__n">v{v.n}</span>
                <div className="agv__info">
                  <p className="agv__title">
                    {v.note} · {v.items.length} agreed, {v.open.length} open
                  </p>
                  <p className="agv__meta">
                    Saved {when(v.at)} ·{" "}
                    {v.clientConfirmedAt ? (
                      <span className="agv__ok">
                        ✓ Confirmed by {v.clientConfirmedBy} on {when(v.clientConfirmedAt)}
                      </span>
                    ) : v.clientNote ? (
                      <span className="agv__warn">Client asked: “{v.clientNote}”</span>
                    ) : (
                      <span>Not yet confirmed by the client</span>
                    )}
                  </p>
                </div>
                <div className="agv__actions">
                  <button type="button" className="link-btn" onClick={() => setOpen(open === v.n ? null : v.n)}>
                    {open === v.n ? "Hide" : "View"}
                  </button>
                  <button type="button" className="link-btn" onClick={() => downloadText(`agreement-${slug}-v${v.n}.md`, md(v.n))}>
                    Download
                  </button>
                  {v.n === latest?.n && !v.clientConfirmedAt && (
                    <button type="button" className="btn btn--small btn--ink" onClick={() => void send(v.n)}>
                      Send to client to confirm
                    </button>
                  )}
                </div>
              </div>

              {link && link.n === v.n && (
                <div className="linkbox">
                  <input className="linkbox__url" value={link.url} readOnly onFocus={(e) => e.target.select()} aria-label="Agreement link" />
                  <div className="linkbox__actions">
                    <button type="button" className="btn btn--small btn--ink" onClick={() => void copy(link.url)}>
                      {copied ? "Copied" : "Copy link"}
                    </button>
                    <a
                      className="btn btn--small btn--wa"
                      href={whatsappLink(`Hi! Here is what we agreed for "${projectName}" (version ${v.n}). Please check it and confirm:\n${link.url}`)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Send on WhatsApp
                    </a>
                    <a
                      className="btn btn--small btn--ghost"
                      href={mailLink(`Please confirm: ${projectName} (version ${v.n})`, `Please check what we agreed and confirm:\n${link.url}`)}
                    >
                      Email
                    </a>
                  </div>
                </div>
              )}

              {open === v.n && (
                <div className="agv__body">
                  <table className="sheet__table">
                    <thead>
                      <tr>
                        <th>Decision</th>
                        <th>Agreed answer</th>
                        <th>How</th>
                      </tr>
                    </thead>
                    <tbody>
                      {v.items.map((i) => (
                        <tr key={i.id}>
                          <td>{i.name}</td>
                          <td>
                            <b>{i.answer}</b>
                          </td>
                          <td className="sheet__how">{i.how}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {v.open.length > 0 && (
                    <p className="agv__openline">
                      Still open: {v.open.map((o) => o.name).join(", ")}
                    </p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {agreementLinks.length > 0 && (
        <p className="agp__links">
          {agreementLinks.length} agreement link(s) active.{" "}
          <button type="button" className="link-btn link-btn--bad" onClick={() => agreementLinks.forEach((l) => revokeLink(l.id))}>
            Revoke {agreementLinks.length > 1 ? "all" : "it"}
          </button>
        </p>
      )}
    </section>
  );
}

/** Every important event in the project, newest first. */
export function HistoryTimeline() {
  const { events } = useProject();
  const [all, setAll] = useState(false);
  const list = useMemo(() => [...events].reverse(), [events]);
  const shown = all ? list : list.slice(0, 12);
  if (list.length === 0) return null;
  return (
    <section className="hist" aria-label="Project history">
      <h2 className="agp__title">Project history</h2>
      <p className="agp__sub">A permanent record of what happened, who did it and when. Entries are never edited.</p>
      <ol className="hist__list">
        {shown.map((e) => (
          <li key={e.id} className={`hist__item hist__item--${e.who}`}>
            <span className="hist__who">{WHO_LABEL[e.who]}</span>
            <div>
              <p className="hist__text">{e.text}</p>
              {(e.from || e.to) && (
                <p className="hist__change">
                  {e.from && <span className="hist__from">{e.from}</span>}
                  {e.from && e.to && " → "}
                  {e.to && <span className="hist__to">{e.to}</span>}
                </p>
              )}
              <p className="hist__time">{when(e.at)}</p>
            </div>
          </li>
        ))}
      </ol>
      {list.length > 12 && (
        <button type="button" className="link-btn" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${list.length} events`}
        </button>
      )}
    </section>
  );
}
