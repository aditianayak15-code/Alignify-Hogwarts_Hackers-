"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useProject } from "@/components/ProjectProvider";
import { SCOPE_LABEL, type ScopeChange, type ScopeItem } from "@/lib/records";

function rupees(value: number) {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

function when(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

const CAT_CLASS: Record<ScopeItem["category"], string> = {
  included: "scat scat--ok",
  clarification: "scat scat--mute",
  correction: "scat scat--info",
  change: "scat scat--warn",
  new: "scat scat--bad",
};

function ChangeCard({ change, rate, live }: { change: ScopeChange; rate: number; live: boolean }) {
  const { decideScopeChange } = useProject();
  const extraHours = change.items.reduce((sum, i) => sum + (i.hours || 0), 0);
  const counted = change.items.filter((i) => i.category === "change" || i.category === "new" || i.category === "correction");
  return (
    <article className={`scard scard--${change.decision}`}>
      <header className="scard__head">
        <div>
          <p className="scard__kicker">
            Checked {when(change.at)} · {change.source === "ai" ? "AI check" : "rule-based check"}
          </p>
          <p className="scard__request">“{change.request.length > 240 ? `${change.request.slice(0, 240)}…` : change.request}”</p>
        </div>
        <span className={`scard__state scard__state--${change.decision}`}>
          {change.decision === "pending" ? "Waiting for your decision" : change.decision === "approved" ? `Approved · v${change.version}` : "Not accepted"}
        </span>
      </header>

      {live && (
        <div className="simpact">
          <div>
            <b>{counted.length}</b>
            <span>changes or new items</span>
          </div>
          <div>
            <b>{extraHours} h</b>
            <span>extra work (estimate)</span>
          </div>
          <div>
            <b>{rupees(extraHours * rate)}</b>
            <span>at {rupees(rate)}/hour</span>
          </div>
          <div>
            <b>+{Math.ceil(extraHours / 6)} days</b>
            <span>delivery (6 h/day)</span>
          </div>
        </div>
      )}

      <ul className="sitems">
        {change.items.map((item, i) => (
          <li key={i} className="sitem">
            <span className={CAT_CLASS[item.category]}>{SCOPE_LABEL[item.category]}</span>
            <div className="sitem__grid">
              <p>
                <span className="sitem__who">Client now says</span>“{item.text}”
              </p>
              <p>
                <span className="sitem__who">Agreed before</span>
                {item.agreedText ?? <em>Nothing agreed about this</em>}
              </p>
            </div>
            <p className="sitem__reason">
              {item.reason}
              {item.hours > 0 && ` About ${item.hours} h (${rupees(item.hours * rate)}).`}
            </p>
          </li>
        ))}
      </ul>

      {change.decision === "pending" && (
        <div className="scard__actions">
          <button type="button" className="btn btn--primary" onClick={() => decideScopeChange(change.id, "approved")} disabled={counted.length === 0}>
            Approve and save new agreement version
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => decideScopeChange(change.id, "rejected")}>
            Not accepted
          </button>
          <span className="scard__hint">
            {counted.length === 0
              ? "Nothing here changes the agreement."
              : "Agree the extra time and price with the client first. Approving records it in the history."}
          </span>
        </div>
      )}
    </article>
  );
}

export default function ChangesPage() {
  const { hydrated, versions, changes, addScopeCheck } = useProject();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [rate, setRate] = useState(750);

  useEffect(() => {
    const saved = Number(window.localStorage.getItem("alignify.v1.rate"));
    if (saved > 0) setRate(saved);
  }, []);

  const latest = versions[versions.length - 1];
  const pending = useMemo(() => changes.filter((c) => c.decision === "pending"), [changes]);
  const decided = useMemo(() => changes.filter((c) => c.decision !== "pending"), [changes]);

  async function check() {
    if (!latest || text.trim().length < 5 || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch("/api/scope", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          request: text.trim(),
          items: latest.items.map((i) => ({ id: i.id, name: i.name, answer: i.answer })),
        }),
      });
      const payload = (await response.json()) as { ok: boolean; items?: ScopeItem[]; source?: "ai" | "rules"; notice?: string; error?: string };
      if (!payload.ok || !payload.items) {
        setNotice({ ok: false, text: payload.error ?? "The check failed. Please try again." });
        return;
      }
      if (payload.items.length === 0) {
        setNotice({ ok: false, text: "No clear requests were found in that message." });
        return;
      }
      addScopeCheck(text.trim(), payload.items, payload.source ?? "rules");
      setText("");
      if (payload.notice) setNotice({ ok: false, text: payload.notice });
    } catch {
      setNotice({ ok: false, text: "The server could not be reached. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  if (!hydrated) {
    return (
      <main className="changes">
        <p className="projects__empty">Loading…</p>
      </main>
    );
  }

  return (
    <main className="changes">
      <div className="page-head">
        <div>
          <p className="eyebrow eyebrow--small">After the agreement</p>
          <h1 className="section-title">Scope check</h1>
          <p className="page-head__sub">
            When the client asks for something new, paste their message here. Alignify compares it with what you both agreed and
            shows what is already included, what is a change, and what is new work, with the extra time and cost.
          </p>
        </div>
      </div>

      {!latest ? (
        <div className="empty-state">
          <h2 className="ask__h2">Save an agreement first.</h2>
          <p className="page-head__sub">The scope check compares new requests with a saved agreement version.</p>
          <Link className="btn btn--primary" href="/brief">
            Go to the final brief
          </Link>
        </div>
      ) : (
        <>
          <section className="ask__card">
            <p className="scard__kicker">
              Comparing with agreement version {latest.n} ({latest.items.length} agreed items)
            </p>
            <label className="field">
              <span>The client&apos;s new message</span>
              <textarea
                className="composer__input"
                rows={5}
                maxLength={5000}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="For example: Can we also add online payments? And the launch should move to 1 March."
              />
            </label>
            <div className="changes__bar">
              <span className="counter">{text.length.toLocaleString()} / 5,000</span>
              <button type="button" className="btn btn--primary" onClick={() => void check()} disabled={busy || text.trim().length < 5}>
                {busy ? "Checking…" : "Check against the agreement"}
              </button>
            </div>
            {notice && <p className={notice.ok ? "notice notice--ok" : "notice"}>{notice.text}</p>}
          </section>

          {pending.map((c) => (
            <ChangeCard key={c.id} change={c} rate={rate} live />
          ))}

          {decided.length > 0 && (
            <section className="changes__log">
              <h2 className="agp__title">Change log</h2>
              <p className="agp__sub">Every checked request and what was decided. Approved changes created a new agreement version.</p>
              {decided.map((c) => (
                <ChangeCard key={c.id} change={c} rate={rate} live={false} />
              ))}
            </section>
          )}
        </>
      )}
    </main>
  );
}
