"use client";

import { useEffect, useState } from "react";
import { useHashReload } from "@/lib/useHashReload";
import {
  decodePayload,
  encodePayload,
  isAgreementLink,
  isExpired,
  whatsappLink,
  type AgreementConfirmPayload,
  type AgreementLinkPayload,
} from "@/lib/share";

/** The client reviews the final agreed version and confirms it, or asks a question first. */
export default function AgreementPage() {
  const [payload, setPayload] = useState<AgreementLinkPayload | null>(null);
  const [state, setState] = useState<"loading" | "broken" | "expired" | "ready">("loading");
  const [name, setName] = useState("");
  const [choice, setChoice] = useState<"yes" | "question" | null>(null);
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
    void decodePayload<AgreementLinkPayload>(code).then((data) => {
      if (!data || !isAgreementLink(data)) {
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
    if (choice === "question" && note.trim().length < 3) return;
    const confirm: AgreementConfirmPayload = {
      v: 1,
      t: "conf",
      p: payload.p,
      k: payload.k,
      ver: payload.ver,
      c: name.trim().slice(0, 60) || undefined,
      r: choice,
      note: note.trim().slice(0, 1000) || undefined,
      at: new Date().toISOString(),
    };
    const code = await encodePayload(confirm);
    setReplyLink(`${window.location.origin}/reply#${code}`);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(replyLink);
    } catch {
      const area = document.createElement("textarea");
      area.value = replyLink;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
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
        <p className="cpage__text">Opening the agreement…</p>
      </main>
    );
  }
  if (state === "expired") {
    return (
      <main className="cpage">
        <div className="cpage__card">
          <h1 className="cpage__title">This link has expired.</h1>
          <p className="cpage__text">Links work for 14 days. Please ask {payload.d || "the developer"} to send the agreement again.</p>
        </div>
      </main>
    );
  }

  const who = payload.d || "Your developer";
  const sendText = `Hi${payload.d ? ` ${payload.d}` : ""}! My reply about the agreement for "${payload.n}":\n${replyLink}`;

  return (
    <main className="cpage">
      <section className="cpage__intro">
        <p className="eyebrow eyebrow--small">Please review before work starts</p>
        <h1 className="cpage__title">{who} has written down what you both agreed.</h1>
        <p className="cpage__project">“{payload.n}” · version {payload.ver}</p>
        <p className="cpage__text">
          Check every line. Confirm it if it is what you want, or ask a question first. Confirming records your name and the
          time; it is a record of what you agreed, not a legal signature.
        </p>
      </section>

      <section className="cpage__card">
        <h2 className="cpage__title cpage__title--small">What you agreed ({payload.items.length})</h2>
        <ul className="agr__list">
          {payload.items.map((item, i) => (
            <li key={i}>
              <span className="agr__name">{item.n}</span>
              <span className="agr__answer">{item.a}</span>
            </li>
          ))}
        </ul>
        {payload.open.length > 0 && (
          <>
            <h3 className="agr__h3">Still to decide ({payload.open.length})</h3>
            <p className="cpage__small">These are not part of the price or the timeline until you both agree them.</p>
            <ul className="agr__open">
              {payload.open.map((o, i) => (
                <li key={i}>
                  <b>{o.n}</b> · {o.q}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {payload.pay && payload.pay.ms.length > 0 && (
        <section className="cpage__card agr__pay">
          <h2 className="cpage__title cpage__title--small">Payment plan (₹{payload.pay.total.toLocaleString("en-IN")})</h2>
          <p className="cpage__small">
            Confirming this agreement also confirms this payment plan. Each payment is due within {payload.pay.days} days of its
            invoice; work milestones are invoiced after you approve them. No payment is taken through this page.
          </p>
          <ol className="agr__paylist">
            {payload.pay.ms.map((m, i) => (
              <li key={i}>
                <span className="agr__payname">
                  {m.t}
                  {m.k === "advance" && <em> · advance before work starts</em>}
                  {m.k === "change" && <em> · approved change</em>}
                </span>
                <span className="agr__payamt">₹{m.a.toLocaleString("en-IN")}</span>
                <span className="agr__paydue">{m.d ? `${m.k === "advance" ? "Due" : "Planned"} ${m.d}` : ""}</span>
              </li>
            ))}
          </ol>
          {payload.pay.note && <p className="cpage__small">Note: {payload.pay.note}</p>}
        </section>
      )}

      <label className="field cpage__name">
        <span>Your name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: Riya from Cafe Bloom" maxLength={60} />
      </label>

      <div className="cq__opts" role="radiogroup" aria-label="Your answer">
        <button
          type="button"
          role="radio"
          aria-checked={choice === "yes"}
          className={choice === "yes" ? "cq__opt cq__opt--on" : "cq__opt"}
          onClick={() => {
            setChoice("yes");
            setReplyLink("");
          }}
        >
          <span className="cq__dot" aria-hidden="true" />
          Yes, this is what we agreed
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={choice === "question"}
          className={choice === "question" ? "cq__opt cq__opt--on" : "cq__opt"}
          onClick={() => {
            setChoice("question");
            setReplyLink("");
          }}
        >
          <span className="cq__dot" aria-hidden="true" />
          I have a question first
        </button>
      </div>
      {choice === "question" && (
        <textarea
          className="cq__own"
          rows={3}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What should change or be explained?"
          aria-label="Your question"
        />
      )}
      {tried && !choice && <p className="cq__err">Please choose one option.</p>}
      {tried && choice === "question" && note.trim().length < 3 && <p className="cq__err">Please write your question.</p>}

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
