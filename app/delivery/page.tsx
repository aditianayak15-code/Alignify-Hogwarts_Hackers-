"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useProject } from "@/components/ProjectProvider";
import { useAuth } from "@/components/AuthProvider";
import { reqId } from "@/lib/decisions";
import {
  commitmentOf,
  isSafeLink,
  PAY_LABEL,
  paidOf,
  payByOf,
  payStateOf,
  rupees,
  summarise,
  WORK_LABEL,
  type Milestone,
  type MilestoneKind,
  type PayState, localDay } from "@/lib/delivery";
import { mailLink, whatsappLink } from "@/lib/share";

const PAY_CLASS: Record<PayState, string> = {
  "not-due": "rstat",
  due: "rstat rstat--warn",
  invoiced: "rstat rstat--warn",
  overdue: "rstat rstat--bad",
  "part-paid": "rstat rstat--warn",
  paid: "rstat rstat--ok",
};

const today = () => localDay();
const day = (iso?: string | null) =>
  iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";

type Draft = { kind: MilestoneKind; title: string; description: string; amount: string; dueDate: string; reqIds: string[] };
const EMPTY: Draft = { kind: "work", title: "", description: "", amount: "", dueDate: "", reqIds: [] };

/** One milestone: what is delivered, the proof, the client's approval and the money. */
function MilestoneCard({ m, index, count, locked }: { m: Milestone; index: number; count: number; locked: boolean }) {
  const p = useProject();
  const auth = useAuth();
  const roomLive = Boolean(p.room && auth.user);
  const state = payStateOf(m, p.terms);
  const paid = paidOf(m);
  const payBy = payByOf(m, p.terms);
  const [panel, setPanel] = useState<null | "proof" | "record" | "invoice" | "pay" | "edit" | "start" | "remove">(null);
  const [f, setF] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const approvalLinks = p.links.filter((l) => l.kind === "approval" && l.milestoneId === m.id);

  function open(kind: typeof panel, defaults: Record<string, string> = {}) {
    setPanel(kind);
    setF(defaults);
    setErr(null);
  }
  const val = (k: string) => f[k] ?? "";
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function send() {
    const url = await p.createApprovalLink(m.id);
    setLink(url);
  }

  return (
    <article className={`ms ms--${m.kind}${m.status === "approved" ? " ms--approved" : ""}`} id={`ms-${m.id}`}>
      <div className="ms__top">
        <div className="ms__head">
          <span className="ms__kind">{m.kind === "advance" ? "Advance" : m.kind === "change" ? "Paid change" : `Milestone ${index + 1}`}</span>
          <h3 className="ms__title">{m.title}</h3>
        </div>
        <div className="ms__money">
          <b>{rupees(m.amount)}</b>
          <span className={PAY_CLASS[state]}>{PAY_LABEL[state]}</span>
        </div>
      </div>
      {m.description && <p className="ms__desc">{m.description}</p>}
      <p className="ms__meta">
        {m.kind !== "advance" && <span className={m.status === "approved" ? "rstat rstat--ok" : m.status === "changes-requested" ? "rstat rstat--bad" : "rstat"}>{WORK_LABEL[m.status]}</span>}
        {m.dueDate && <span>{m.kind === "advance" ? "Due" : "Planned"} {day(m.dueDate)}</span>}
        {payBy && state !== "paid" && <span className={state === "overdue" ? "ms__late" : ""}>Pay by {day(payBy)}</span>}
        {paid > 0 && <span>Paid {rupees(paid)} of {rupees(m.amount)}</span>}
        {m.reqIds.map((r) => (
          <span key={r} className="ms__req">
            {reqId(r)}
          </span>
        ))}
      </p>

      {m.proof.length > 0 && (
        <ul className="ms__list">
          {m.proof.map((pr, i) => (
            <li key={i}>
              <b>Proof</b> · {pr.note}{" "}
              {pr.link && isSafeLink(pr.link) && (
                <a href={pr.link} target="_blank" rel="noreferrer noopener">
                  open
                </a>
              )}{" "}
              <span className="ms__when">{day(pr.at)}</span>
            </li>
          ))}
        </ul>
      )}
      {m.changeRequests.length > 0 && (
        <ul className="ms__list ms__list--bad">
          {m.changeRequests.map((c, i) => (
            <li key={i}>
              <b>{c.by} asked for changes</b> · “{c.note}” <span className="ms__when">{day(c.at)}</span>
            </li>
          ))}
        </ul>
      )}
      {m.approval && (
        <p className="ms__ok">
          ✓ Approved by {m.approval.by} on {day(m.approval.at)}
          {m.approval.how === "room" ? " in the project room" : m.approval.how === "link" ? " through their approval link" : " (recorded by you)"}
          {m.approval.note ? ` · “${m.approval.note}”` : ""}
        </p>
      )}
      {m.invoice && (
        <p className="ms__meta">
          <span>
            Invoice {m.invoice.number} · {day(m.invoice.at)}
          </span>
        </p>
      )}
      {m.payments.length > 0 && (
        <ul className="ms__list ms__list--ok">
          {m.payments.map((pay, i) => (
            <li key={i}>
              <b>{rupees(pay.amount)} received</b> · {day(pay.at)}
              {pay.reference ? ` · ref ${pay.reference}` : ""}
              {pay.note ? ` · ${pay.note}` : ""}
            </li>
          ))}
        </ul>
      )}

      {/* actions */}
      <div className="ms__actions">
        {m.kind !== "advance" && m.status === "planned" && (
          <button
            type="button"
            className="btn btn--small btn--ghost"
            onClick={() => (locked ? open("start") : p.setWorkStatus(m.id, "in-progress"))}
          >
            Start work
          </button>
        )}
        {m.kind !== "advance" && m.status !== "approved" && (
          <button type="button" className="btn btn--small btn--ghost" onClick={() => open("proof")}>
            Add delivery proof
          </button>
        )}
        {m.kind !== "advance" && (m.status === "delivered" || m.status === "changes-requested") && (
          <>
            {roomLive && (
              <span className="ms__how">
                {m.status === "delivered" ? "Waiting for the client in the project room. Their decision appears here by itself." : "Add new proof and the client can review it again in the room."}
              </span>
            )}
            <button type="button" className={roomLive ? "btn btn--small btn--ghost" : "btn btn--small btn--ink"} onClick={() => void send()}>
              {roomLive ? "Or send an approval link" : "Send for client approval"}
            </button>
            <button type="button" className="btn btn--small btn--ghost" onClick={() => open("record", { by: p.clientName || "" })}>
              Record approval given elsewhere
            </button>
          </>
        )}
        {(state === "due" || (m.kind === "advance" && !m.invoice && state !== "paid" && state !== "part-paid")) && (
          <button type="button" className="btn btn--small btn--ink" onClick={() => open("invoice", { date: today() })}>
            Mark as invoiced
          </button>
        )}
        {(state === "invoiced" || state === "overdue" || state === "part-paid" || state === "due") && (
          <button
            type="button"
            className="btn btn--small btn--ghost"
            onClick={() => open("pay", { amount: String(Math.max(0, m.amount - paid)), date: today() })}
          >
            Record payment received
          </button>
        )}
        {m.status !== "approved" && m.payments.length === 0 && (
          <button
            type="button"
            className="linkbtn"
            onClick={() => open("edit", { title: m.title, description: m.description, amount: String(m.amount), due: m.dueDate ?? "" })}
          >
            Edit
          </button>
        )}
        <button type="button" className="iconbtn" aria-label={`Move up: ${m.title}`} disabled={index === 0} onClick={() => p.moveMilestone(m.id, -1)}>
          ↑
        </button>
        <button
          type="button"
          className="iconbtn"
          aria-label={`Move down: ${m.title}`}
          disabled={index === count - 1}
          onClick={() => p.moveMilestone(m.id, 1)}
        >
          ↓
        </button>
        {m.status !== "approved" && m.payments.length === 0 && (
          <button type="button" className="linkbtn linkbtn--bad" onClick={() => open("remove")}>
            Remove
          </button>
        )}
      </div>

      {link && (
        <div className="linkbox">
          <input className="linkbox__url" value={link} readOnly onFocus={(e) => e.target.select()} aria-label="Approval link" />
          <div className="linkbox__actions">
            <button
              type="button"
              className="btn btn--small btn--ink"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                } catch {
                  /* blocked */
                }
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? "Copied" : "Copy link"}
            </button>
            <a
              className="btn btn--small btn--wa"
              href={whatsappLink(`Hi! "${m.title}" is ready. Please check it and approve, or tell me what to change:\n${link}`)}
              target="_blank"
              rel="noreferrer"
            >
              Send on WhatsApp
            </a>
            <a className="btn btn--small btn--ghost" href={mailLink(`Please approve: ${m.title}`, `Please check the delivery and approve it:\n${link}`)}>
              Email
            </a>
          </div>
        </div>
      )}
      {approvalLinks.length > 0 && (
        <ul className="linklist ms__links">
          {approvalLinks.map((l) => (
            <li key={l.id}>
              Approval link · {day(l.createdAt)} ·{" "}
              {l.revokedAt ? (
                "Revoked"
              ) : (
                <button type="button" className="linkbtn" onClick={() => p.revokeLink(l.id)}>
                  Revoke
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {panel && (
        <form
          className="dcard__edit ms__form"
          onSubmit={(e) => {
            e.preventDefault();
            setErr(null);
            if (panel === "proof") {
              const note = val("note").trim();
              const url = val("link").trim();
              if (note.length < 3) return setErr("Describe what you delivered.");
              if (url && !isSafeLink(url)) return setErr("The link must start with https:// or http://");
              p.addProof(m.id, { link: url || undefined, note });
            } else if (panel === "record") {
              if (val("note").trim().length < 3) return setErr("Say how and where the client approved (e.g. “WhatsApp, 12 Dec”).");
              p.recordApproval(m.id, val("by").trim() || "Client", val("note").trim());
            } else if (panel === "invoice") {
              p.markInvoiced(m.id, val("number"), val("date"));
            } else if (panel === "pay") {
              const amount = Number(val("amount"));
              if (!(amount > 0)) return setErr("Enter the amount received.");
              if (amount > m.amount - paid + 0.001) return setErr(`That is more than the ${rupees(m.amount - paid)} still owed.`);
              p.recordPayment(m.id, { amount, at: val("date") || today(), reference: val("ref").trim(), note: val("note").trim() || undefined });
            } else if (panel === "edit") {
              const amount = Number(val("amount"));
              if (val("title").trim().length < 2) return setErr("Give the milestone a name.");
              if (!(amount >= 0)) return setErr("Enter an amount (0 or more).");
              p.updateMilestone(m.id, { title: val("title").trim(), description: val("description").trim(), amount, dueDate: val("due") || null });
            } else if (panel === "start") {
              p.setWorkStatus(m.id, "in-progress");
            } else if (panel === "remove") {
              p.removeMilestone(m.id);
            }
            setPanel(null);
          }}
        >
          {panel === "proof" && (
            <>
              <label>
                What did you deliver?
                <textarea rows={2} maxLength={300} value={val("note")} onChange={set("note")} placeholder="e.g. Home and menu pages live on the test site" />
              </label>
              <label>
                Link (optional)
                <input value={val("link")} onChange={set("link")} placeholder="https://…" inputMode="url" />
              </label>
            </>
          )}
          {panel === "record" && (
            <>
              <label>
                Who approved?
                <input value={val("by")} onChange={set("by")} maxLength={80} placeholder="Client's name" />
              </label>
              <label>
                How and where?
                <input value={val("note")} onChange={set("note")} maxLength={300} placeholder="e.g. Approved on WhatsApp, 12 Dec, screenshot saved" />
              </label>
              <p className="dcard__hint">This is your record of an approval given outside Alignify. The history shows it was recorded by you.</p>
            </>
          )}
          {panel === "invoice" && (
            <>
              <label>
                Invoice number
                <input value={val("number")} onChange={set("number")} maxLength={40} placeholder="e.g. INV-004" />
              </label>
              <label>
                Invoice date
                <input type="date" value={val("date")} onChange={set("date")} />
              </label>
              <p className="dcard__hint">Payment is due within {p.terms.payWithinDays} days of this date.</p>
            </>
          )}
          {panel === "pay" && (
            <>
              <label>
                Amount received (₹)
                <input type="number" min={1} value={val("amount")} onChange={set("amount")} />
              </label>
              <label>
                Date
                <input type="date" value={val("date")} onChange={set("date")} />
              </label>
              <label>
                Reference (UPI / bank / cheque no.)
                <input value={val("ref")} onChange={set("ref")} maxLength={60} placeholder="e.g. UPI 4182 7731 0912" />
              </label>
              <label>
                Note (optional)
                <input value={val("note")} onChange={set("note")} maxLength={200} />
              </label>
            </>
          )}
          {panel === "edit" && (
            <>
              <label>
                Name
                <input value={val("title")} onChange={set("title")} maxLength={120} />
              </label>
              <label>
                What is delivered
                <textarea rows={2} value={val("description")} onChange={set("description")} maxLength={600} />
              </label>
              <label>
                Amount (₹)
                <input type="number" min={0} value={val("amount")} onChange={set("amount")} />
              </label>
              <label>
                {m.kind === "advance" ? "Due date" : "Planned date"}
                <input type="date" value={val("due")} onChange={set("due")} />
              </label>
              <p className="dcard__hint">Changing an amount, name or date after the client confirmed the plan means they must confirm it again.</p>
            </>
          )}
          {panel === "start" && (
            <p className="crow__note crow__note--bad">
              The client has not confirmed a payment plan yet. Starting now means working without an agreed payment. Start anyway?
            </p>
          )}
          {panel === "remove" && <p className="crow__note crow__note--bad">Remove “{m.title}”? It stays in the history.</p>}
          {err && (
            <p className="crow__note crow__note--bad" role="alert">
              {err}
            </p>
          )}
          <div className="dcard__btns">
            <button type="submit" className={panel === "remove" || panel === "start" ? "btn btn--small btn--ghost" : "btn btn--small"}>
              {panel === "proof"
                ? "Save proof"
                : panel === "record"
                  ? "Record approval"
                  : panel === "invoice"
                    ? "Mark as invoiced"
                    : panel === "pay"
                      ? "Record payment"
                      : panel === "start"
                        ? "Start anyway"
                        : panel === "remove"
                          ? "Yes, remove"
                          : "Save"}
            </button>
            <button type="button" className="btn btn--small btn--ghost" onClick={() => setPanel(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </article>
  );
}

export default function DeliveryPage() {
  const p = useProject();
  const auth = useAuth();
  const { hydrated, data, milestones, terms, versions, changes, agreedPoints, accepted } = p;
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [days, setDays] = useState(String(terms.payWithinDays));
  const [note, setNote] = useState(terms.note);
  const [rate, setRate] = useState(750);
  const [savedVersion, setSavedVersion] = useState<number | null>(null);

  useEffect(() => {
    setDays(String(terms.payWithinDays));
    setNote(terms.note);
  }, [terms]);
  useEffect(() => {
    const saved = Number(window.localStorage.getItem("alignify.v1.rate"));
    if (saved > 0) setRate(saved);
  }, []);

  const commitment = commitmentOf(milestones, terms, versions);
  const roomOpen = Boolean(p.room && auth.user);
  const money = summarise(milestones, terms);
  const settled = agreedPoints.filter((pt) => pt.label === "Confirmed" || accepted[pt.id]);
  const unpricedChanges = useMemo(
    () => changes.filter((c) => c.decision === "approved" && !milestones.some((m) => m.fromChangeId === c.id)),
    [changes, milestones],
  );

  if (!hydrated) return <main className="page" />;
  if (!data) {
    return (
      <main className="page delivery">
        <div className="page-head">
          <div>
            <p className="eyebrow">Delivery and payments</p>
            <h1>Start with the client&apos;s message.</h1>
            <p className="page-head__sub">Payments and milestones belong to a reviewed project.</p>
          </div>
          <Link className="btn btn--primary" href="/workspace">
            Review a message
          </Link>
        </div>
      </main>
    );
  }

  function addMilestone() {
    setErr(null);
    const amount = Number(draft.amount);
    if (draft.title.trim().length < 2) return setErr("Give the milestone a name.");
    if (!(amount >= 0) || draft.amount === "") return setErr("Enter an amount in rupees (0 or more).");
    p.addMilestone({
      kind: draft.kind,
      title: draft.title.trim(),
      description: draft.description.trim(),
      amount,
      dueDate: draft.dueDate || null,
      reqIds: draft.reqIds,
    });
    setDraft(EMPTY);
    setAdding(false);
  }

  return (
    <main className="page delivery">
      <div className="page-head">
        <div>
          <p className="eyebrow">Delivery and payments</p>
          <h1>Protect the work. Protect the payment.</h1>
          <p className="page-head__sub">
            Agree milestones and payments before work starts, attach proof when you deliver, get the client&apos;s approval, and
            track every payment. Tracking only: no money moves through Alignify.
          </p>
        </div>
        <Link className="btn btn--ghost" href="/record">
          Project record →
        </Link>
      </div>

      {/* payment commitment */}
      <section className={`commit commit--${commitment.state}`} aria-live="polite">
        {commitment.state === "none" && (
          <>
            <b>No payment plan yet.</b> Add the milestones and their amounts below, then send them to the client to confirm
            before work starts.
          </>
        )}
        {commitment.state === "unconfirmed" && (
          <>
            <b>The client has not confirmed this payment plan.</b> Save it in an agreement version and send it to the client.
            Work should not start before they confirm.
            <div className="commit__btns">
              {savedVersion ? (
                roomOpen ? (
                  <span className="ms__how">Version {savedVersion} saved and shared in the project room. The client confirms it there; it updates here by itself.</span>
                ) : (
                  <Link className="btn btn--small btn--ink" href="/brief">
                    Version {savedVersion} saved: send it from the Brief →
                  </Link>
                )
              ) : (
                <button
                  type="button"
                  className="btn btn--small btn--ink"
                  onClick={() => {
                    const v = p.confirmAgreement();
                    if (v) setSavedVersion(v.n);
                  }}
                >
                  Save as agreement version
                </button>
              )}
            </div>
          </>
        )}
        {commitment.state === "changed" && (
          <>
            <b>The payment plan changed after the client confirmed version {commitment.version}.</b> Save a new agreement version
            and ask them to confirm again.
            <div className="commit__btns">
              {savedVersion ? (
                roomOpen ? (
                  <span className="ms__how">Version {savedVersion} saved and shared in the project room. The client confirms it there; it updates here by itself.</span>
                ) : (
                  <Link className="btn btn--small btn--ink" href="/brief">
                    Version {savedVersion} saved: send it from the Brief →
                  </Link>
                )
              ) : (
                <button
                  type="button"
                  className="btn btn--small btn--ink"
                  onClick={() => {
                    const v = p.confirmAgreement();
                    if (v) setSavedVersion(v.n);
                  }}
                >
                  Save new agreement version
                </button>
              )}
            </div>
          </>
        )}
        {commitment.state === "confirmed" && (
          <>
            <b>✓ Payment plan confirmed.</b> {commitment.by} confirmed it in agreement version {commitment.version} on {day(commitment.at)}.
            Work can start.
          </>
        )}
      </section>

      {/* money summary */}
      <section className="money" aria-label="Money summary">
        {(
          [
            ["Committed", money.committed],
            ["Approved", money.approved],
            ["Invoiced", money.invoiced],
            ["Paid", money.paid],
            ["Outstanding", money.outstanding],
            ["Overdue", money.overdue],
          ] as const
        ).map(([label, n]) => (
          <div key={label} className={label === "Overdue" && n > 0 ? "money__cell money__cell--bad" : label === "Paid" && n > 0 ? "money__cell money__cell--ok" : "money__cell"}>
            <b>{rupees(n)}</b>
            <span>{label}</span>
          </div>
        ))}
      </section>

      <div className="delivery__grid">
        <section className="delivery__list" aria-label="Milestones">
          {milestones.length === 0 && (
            <p className="dsim__empty">
              No milestones yet. A common plan: an advance before work starts, then one milestone per delivery, each paid after the
              client approves it.
            </p>
          )}
          {milestones.map((m, i) => (
            <MilestoneCard key={m.id} m={m} index={i} count={milestones.length} locked={commitment.state !== "confirmed"} />
          ))}

          {adding ? (
            <form
              className="ms ms__new dcard__edit"
              onSubmit={(e) => {
                e.preventDefault();
                addMilestone();
              }}
            >
              <div className="dsim__views" role="group" aria-label="Type">
                {(["advance", "work"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={draft.kind === k}
                    className={draft.kind === k ? "vtab vtab--on" : "vtab"}
                    onClick={() => setDraft({ ...draft, kind: k })}
                  >
                    {k === "advance" ? "Advance before work" : "Work milestone"}
                  </button>
                ))}
              </div>
              <label>
                Name
                <input
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  maxLength={120}
                  placeholder={draft.kind === "advance" ? "e.g. 30% advance" : "e.g. Home and menu pages"}
                />
              </label>
              {draft.kind === "work" && (
                <label>
                  What is delivered
                  <textarea rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} maxLength={600} />
                </label>
              )}
              <label>
                Amount (₹)
                <input type="number" min={0} value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} />
              </label>
              <label>
                {draft.kind === "advance" ? "Due date" : "Planned delivery date"}
                <input type="date" value={draft.dueDate} onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })} />
              </label>
              {draft.kind === "work" && settled.length > 0 && (
                <fieldset className="ms__reqs">
                  <legend>Covers these agreed requirements</legend>
                  {settled.map((pt) => (
                    <button
                      key={pt.id}
                      type="button"
                      aria-pressed={draft.reqIds.includes(pt.id)}
                      className={draft.reqIds.includes(pt.id) ? "chip chip--on" : "chip"}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          reqIds: draft.reqIds.includes(pt.id) ? draft.reqIds.filter((x) => x !== pt.id) : [...draft.reqIds, pt.id],
                        })
                      }
                    >
                      {reqId(pt.id)} {pt.name}
                    </button>
                  ))}
                </fieldset>
              )}
              {err && (
                <p className="crow__note crow__note--bad" role="alert">
                  {err}
                </p>
              )}
              <div className="dcard__btns">
                <button type="submit" className="btn btn--small">
                  Add milestone
                </button>
                <button
                  type="button"
                  className="btn btn--small btn--ghost"
                  onClick={() => {
                    setAdding(false);
                    setErr(null);
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <button type="button" className="btn btn--ghost" onClick={() => setAdding(true)}>
              + Add a milestone or advance
            </button>
          )}
        </section>

        <aside className="delivery__side">
          <section className="side__card">
            <h3 className="ms__side-title">Payment terms</h3>
            <form
              className="dcard__edit"
              onSubmit={(e) => {
                e.preventDefault();
                const d = Math.round(Number(days));
                if (!(d >= 0 && d <= 120)) return;
                p.setTerms({ payWithinDays: d, note: note.trim() });
              }}
            >
              <label>
                Client pays within (days of invoice)
                <input type="number" min={0} max={120} value={days} onChange={(e) => setDays(e.target.value)} />
              </label>
              <label>
                Note shown to the client (optional)
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="e.g. UPI to 98xxxxxx10 · GST extra" />
              </label>
              <button type="submit" className="btn btn--small btn--ghost">
                Save terms
              </button>
            </form>
          </section>

          {unpricedChanges.length > 0 && (
            <section className="side__card">
              <h3 className="ms__side-title">Approved scope changes to price</h3>
              <p className="dcard__hint">
                These changes were approved on the Scope page. Add each one as a paid milestone so the extra work is paid too.
              </p>
              <ul className="ms__changes">
                {unpricedChanges.map((c) => {
                  const hours = c.items.reduce((s, i) => s + (i.hours || 0), 0);
                  return (
                    <li key={c.id}>
                      <span>“{c.request.slice(0, 90)}{c.request.length > 90 ? "…" : ""}”</span>
                      <button
                        type="button"
                        className="btn btn--small btn--ink"
                        onClick={() =>
                          p.addMilestone({
                            kind: "change",
                            title: `Change: ${c.request.slice(0, 60)}`,
                            description: `Approved scope change (${hours} h at ${rupees(rate)}/hour).`,
                            amount: hours * rate,
                            dueDate: null,
                            reqIds: [],
                            fromChangeId: c.id,
                          })
                        }
                      >
                        Add as paid change · {rupees(hours * rate)}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className="side__card">
            <h3 className="ms__side-title">How a milestone moves</h3>
            <ol className="ms__how">
              <li>Planned and priced, confirmed by the client</li>
              <li>Work starts</li>
              <li>You add delivery proof</li>
              <li>The client approves (or asks for changes)</li>
              <li>You invoice, then record the payment</li>
            </ol>
          </section>
        </aside>
      </div>
    </main>
  );
}
