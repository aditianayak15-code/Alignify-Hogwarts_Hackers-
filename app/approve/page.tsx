"use client";

import { useEffect, useState } from "react";
import { useHashReload } from "@/lib/useHashReload";
import { isSafeLink } from "@/lib/delivery";
import {
  decodePayload,
  encodePayload,
  isApprovalLink,
  isExpired,
  whatsappLink,
  type ApprovalLinkPayload,
  type ApprovalReplyPayload,
} from "@/lib/share";

/** The client checks a delivered milestone and approves it, or asks for changes. */
export default function ApprovePage() {
  const [payload, setPayload] = useState<ApprovalLinkPayload | null>(null);
  const [state, setState] = useState<"loading" | "broken" | "expired" | "ready">("loading");
  const [name, setName] = useState("");
  const [choice, setChoice] = useState<"approve" | "changes" | null>(null);
  const [note, setNote] = useState("");
  const [replyLink, setReplyLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [tried, setTried] = useState(false);

  useHashReload();
  useEffect(() => {
    const code = window.location.hash.slice(1);
    if (!code) {
      setState("broken");
      return;
    }
    void decodePayload<ApprovalLinkPayload>(code).then((data) => {
      if (!data || !isApprovalLink(data)) {
        setState("broken");
        return;
      }
      setPayload(data);
      setState(isExpired(data.x) ? "expired" : "ready");
    });
  }, []);

  async function finish() {
    setTried(true);
    if (!payload || !choice) return;
    if (choice === "changes" && note.trim().length < 3) return;
    const reply: ApprovalReplyPayload = {
      v: 1,
      t: "apr",
      p: payload.p,
      k: payload.k,
      i: payload.m.i,
      c: name.trim().slice(0, 60) || undefined,
      r: choice,
      note: note.trim().slice(0, 1000) || undefined,
      at: new Date().toISOString(),
    };
    setReplyLink(`${window.location.origin}/reply#${await encodePayload(reply)}`);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(replyLink);
    } catch {
      /* clipboard blocked: the link is still shown */
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  if (state === "broken") {
    return (
      <main className="cpage">
        <div className="cpage__card">
          <h1 className="cpage__title">This link is not complete.</h1>
          <p className="cpage__text">Please ask the person who sent it to share the whole link again.</p>
        </div>
      </main>
    );
  }
  if (state === "loading" || !payload) {
    return (
      <main className="cpage">
        <p className="cpage__text">Opening the delivery…</p>
      </main>
    );
  }
  if (state === "expired") {
    return (
      <main className="cpage">
        <div className="cpage__card">
          <h1 className="cpage__title">This link has expired.</h1>
          <p className="cpage__text">Links work for 14 days. Please ask {payload.d || "your freelancer"} to send it again.</p>
        </div>
      </main>
    );
  }

  const who = payload.d || "Your freelancer";
  const m = payload.m;
  const sendText = `Hi${payload.d ? ` ${payload.d}` : ""}! My reply about "${m.t}" (${payload.n}):\n${replyLink}`;

  return (
    <main className="cpage">
      <section className="cpage__intro">
        <p className="cpage__project">{payload.n}</p>
        <h1 className="cpage__title">{who} has delivered a milestone. Please check it.</h1>
        <p className="cpage__text">Approve it if it is what you agreed, or ask for changes. Nothing is paid through this page.</p>
      </section>

      <section className="cpage__card">
        <h2 className="cpage__title cpage__title--small">{m.t}</h2>
        {m.ds && <p className="cpage__text">{m.ds}</p>}
        <p className="cpage__small">Agreed amount for this milestone: ₹{m.a.toLocaleString("en-IN")}</p>
        <h3 className="agr__h3">Delivery proof</h3>
        {m.proof.length === 0 ? (
          <p className="cpage__small">No proof was attached.</p>
        ) : (
          <ul className="agr__open apr__proof">
            {m.proof.map((p, i) => (
              <li key={i}>
                {p.n}
                {p.l && isSafeLink(p.l) && (
                  <>
                    {" "}
                    <a href={p.l} target="_blank" rel="noreferrer noopener">
                      Open
                    </a>
                  </>
                )}
                <span className="cpage__small"> · {new Date(p.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <label className="field cpage__name">
        <span>Your name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: Riya from Cafe Bloom" maxLength={60} />
      </label>

      <div className="cq__opts" role="radiogroup" aria-label="Your answer">
        <button
          type="button"
          role="radio"
          aria-checked={choice === "approve"}
          className={choice === "approve" ? "cq__opt cq__opt--on" : "cq__opt"}
          onClick={() => {
            setChoice("approve");
            setReplyLink("");
          }}
        >
          <span className="cq__dot" aria-hidden="true" />
          Approve: this is what we agreed
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={choice === "changes"}
          className={choice === "changes" ? "cq__opt cq__opt--on" : "cq__opt"}
          onClick={() => {
            setChoice("changes");
            setReplyLink("");
          }}
        >
          <span className="cq__dot" aria-hidden="true" />
          Ask for changes
        </button>
      </div>
      {choice === "changes" && (
        <textarea
          className="cq__own"
          rows={3}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What should change?"
          aria-label="What should change"
        />
      )}
      {choice === "approve" && (
        <textarea
          className="cq__own"
          rows={2}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Anything to add? (optional)"
          aria-label="Optional note"
        />
      )}
      {tried && !choice && <p className="cq__err">Please choose one option.</p>}
      {tried && choice === "changes" && note.trim().length < 3 && <p className="cq__err">Please write what should change.</p>}

      <button type="button" className="btn btn--primary btn--wide" onClick={finish}>
        Finish and get my reply link
      </button>

      {replyLink && (
        <section className="cpage__card cpage__sendback">
          <h2 className="cpage__title cpage__title--small">Send your reply to {who}.</h2>
          <a className="btn btn--wa btn--wide" href={whatsappLink(sendText)} target="_blank" rel="noreferrer">
            Send on WhatsApp
          </a>
          <button type="button" className="btn btn--ghost btn--wide" onClick={copy}>
            {copied ? "Copied" : "Copy the link"}
          </button>
        </section>
      )}
    </main>
  );
}
