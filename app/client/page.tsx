"use client";

import { useEffect, useMemo, useState } from "react";
import { useHashReload } from "@/lib/useHashReload";
import {
  decodePayload,
  encodePayload,
  isClientLink,
  isExpired,
  whatsappLink,
  type ClientAnswerItem,
  type ClientLinkPayload,
  type ClientReplyPayload,
} from "@/lib/share";

type Draft = Record<string, { option: number | null; own: string; undecided: boolean }>;

const OWN = -1;

export default function ClientPage() {
  const [payload, setPayload] = useState<ClientLinkPayload | null>(null);
  const [broken, setBroken] = useState(false);
  const [expired, setExpired] = useState(false);
  const [name, setName] = useState("");
  const [draft, setDraft] = useState<Draft>({});
  const [agree, setAgree] = useState(false);
  const [replyLink, setReplyLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [tried, setTried] = useState(false);

  const draftKey = payload ? `alignify.client.${payload.p}` : "";

  useHashReload();
  useEffect(() => {
    const code = window.location.hash.slice(1);
    if (!code) {
      setBroken(true);
      return;
    }
    void decodePayload<ClientLinkPayload>(code).then((data) => {
      if (!data || !isClientLink(data)) {
        setBroken(true);
        return;
      }
      setPayload(data);
      if (isExpired(data.x)) setExpired(true);
      try {
        const saved = JSON.parse(window.localStorage.getItem(`alignify.client.${data.p}`) ?? "null") as {
          name: string;
          draft: Draft;
        } | null;
        if (saved) {
          setName(saved.name ?? "");
          setDraft(saved.draft ?? {});
        }
      } catch {
        /* no saved draft */
      }
    });
  }, []);

  /* Keep the client's answers if they close the page and come back. */
  useEffect(() => {
    if (!draftKey) return;
    try {
      window.localStorage.setItem(draftKey, JSON.stringify({ name, draft }));
    } catch {
      /* storage blocked */
    }
  }, [draftKey, name, draft]);

  const questions = useMemo(() => payload?.q ?? [], [payload]);

  function answerOf(id: string) {
    return draft[id] ?? { option: null, own: "", undecided: false };
  }

  function isAnswered(id: string) {
    const a = answerOf(id);
    if (a.undecided) return true;
    if (a.option === OWN) return a.own.trim().length >= 2;
    return a.option !== null;
  }

  function update(id: string, change: Partial<Draft[string]>) {
    setReplyLink("");
    setDraft((current) => ({ ...current, [id]: { ...answerOf(id), ...change } }));
  }

  const done = questions.filter((q) => isAnswered(q.i)).length;
  const allDone = done === questions.length && questions.length > 0;

  async function submit() {
    setTried(true);
    if (!payload || !allDone || !agree) return;
    const answers: ClientAnswerItem[] = questions.map((q) => {
      const a = answerOf(q.i);
      if (a.undecided) return { i: q.i, o: OWN, t: "", u: true };
      if (a.option === OWN || a.option === null) return { i: q.i, o: OWN, t: a.own.trim().slice(0, 500) };
      return { i: q.i, o: a.option, t: q.o[a.option] ?? "" };
    });
    const reply: ClientReplyPayload = {
      v: 1,
      p: payload.p,
      k: payload.k,
      c: name.trim().slice(0, 60) || undefined,
      a: answers,
      at: new Date().toISOString(),
    };
    const code = await encodePayload(reply);
    setReplyLink(`${window.location.origin}/reply#${code}`);
    window.setTimeout(() => document.getElementById("send-back")?.scrollIntoView({ behavior: "smooth" }), 60);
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

  if (broken) {
    return (
      <main className="cpage">
        <div className="cpage__card">
          <h1 className="cpage__title">This link is not complete.</h1>
          <p className="cpage__text">
            Please ask the person who sent it to share the whole link again. Some apps cut long links.
          </p>
        </div>
      </main>
    );
  }

  if (payload && expired) {
    return (
      <main className="cpage">
        <div className="cpage__card">
          <h1 className="cpage__title">This link has expired.</h1>
          <p className="cpage__text">
            Links work for 14 days. Please ask {payload.d || "the person who sent it"} for a new link to answer the questions
            about “{payload.n}”.
          </p>
        </div>
      </main>
    );
  }

  if (!payload) {
    return (
      <main className="cpage">
        <p className="cpage__text">Opening your questions…</p>
      </main>
    );
  }

  const who = payload.d || "Your developer";
  const sendText = `Hi${payload.d ? ` ${payload.d}` : ""}! Here are my answers for "${payload.n}":\n${replyLink}`;

  return (
    <main className="cpage">
      <section className="cpage__intro">
        <p className="eyebrow eyebrow--small">Before work starts</p>
        <h1 className="cpage__title">
          {who} has {questions.length} quick question{questions.length === 1 ? "" : "s"} about your project.
        </h1>
        <p className="cpage__project">“{payload.n}”</p>
        <p className="cpage__text">
          Your answers make sure you both mean the same thing before any work or payment. Pick the answer that fits, or
          write your own. It takes about 2 minutes. You will not see {payload.d ? `${payload.d}'s` : "their"} answers, so
          answer what <em>you</em> want.
        </p>
        <div className="cpage__progress" aria-label={`${done} of ${questions.length} answered`}>
          <i style={{ width: `${questions.length ? (done / questions.length) * 100 : 0}%` }} />
        </div>
        <p className="cpage__count">
          {done} of {questions.length} answered
        </p>
      </section>

      <label className="field cpage__name">
        <span>Your name (optional)</span>
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder="For example: Riya from Cafe Bloom" maxLength={60} />
      </label>

      <ol className="cq__list">
        {questions.map((q, index) => {
          const a = answerOf(q.i);
          const missing = tried && !isAnswered(q.i);
          return (
            <li key={q.i} className={`cq${isAnswered(q.i) ? " cq--done" : ""}${missing ? " cq--missing" : ""}`}>
              <p className="cq__num">
                Question {index + 1} · {q.n}
              </p>
              <p className="cq__text">{q.t}</p>
              <div className="cq__opts" role="radiogroup" aria-label={q.t}>
                {q.o.map((option, i) => (
                  <button
                    type="button"
                    key={option + i}
                    role="radio"
                    aria-checked={!a.undecided && a.option === i}
                    className={!a.undecided && a.option === i ? "cq__opt cq__opt--on" : "cq__opt"}
                    onClick={() => update(q.i, { option: i, undecided: false })}
                  >
                    <span className="cq__dot" aria-hidden="true" />
                    {option}
                  </button>
                ))}
                <button
                  type="button"
                  role="radio"
                  aria-checked={!a.undecided && a.option === OWN}
                  className={!a.undecided && a.option === OWN ? "cq__opt cq__opt--on" : "cq__opt"}
                  onClick={() => update(q.i, { option: OWN, undecided: false })}
                >
                  <span className="cq__dot" aria-hidden="true" />
                  {q.o.length > 0 ? "Neither. I'll write my own answer" : "Write my answer"}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={a.undecided}
                  className={a.undecided ? "cq__opt cq__opt--on cq__opt--later" : "cq__opt cq__opt--later"}
                  onClick={() => update(q.i, { undecided: true, option: null })}
                >
                  <span className="cq__dot" aria-hidden="true" />
                  Not decided yet
                </button>
              </div>
              {!a.undecided && a.option === OWN && (
                <textarea
                  className="cq__own"
                  value={a.own}
                  onChange={(event) => update(q.i, { own: event.target.value })}
                  rows={3}
                  maxLength={500}
                  placeholder="Write it the way you'd explain it. Numbers, dates and examples help."
                  autoFocus
                />
              )}
              {missing && <p className="cq__err">Please answer this one, or choose “Not decided yet”.</p>}
            </li>
          );
        })}
      </ol>

      <section className="cpage__submit">
        <label className="cpage__agree">
          <input type="checkbox" checked={agree} onChange={(event) => { setAgree(event.target.checked); setReplyLink(""); }} />
          <span>
            These answers are what I want. {who} can use them in the project brief we both agree on.
          </span>
        </label>
        {tried && !agree && <p className="cq__err">Please tick the box to confirm your answers.</p>}
        <button type="button" className="btn btn--primary btn--wide" onClick={submit}>
          {allDone ? "Finish and get my reply link" : `Answer all ${questions.length} questions to finish`}
        </button>
      </section>

      {replyLink && (
        <section className="cpage__card cpage__sendback" id="send-back">
          <p className="eyebrow eyebrow--small">Last step</p>
          <h2 className="cpage__title cpage__title--small">Send your answers back to {who}.</h2>
          <p className="cpage__text">Your answers are inside this link. Tap one button to send it.</p>
          <a className="btn btn--wa btn--wide" href={whatsappLink(sendText)} target="_blank" rel="noreferrer">
            Send on WhatsApp
          </a>
          <button type="button" className="btn btn--ghost btn--wide" onClick={copy}>
            {copied ? "Copied. Paste it in any chat or email" : "Copy the link"}
          </button>
          <p className="cpage__small">You can change an answer above and send a new link at any time.</p>
        </section>
      )}
    </main>
  );
}
