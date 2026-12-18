"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import RoomMilestones from "@/components/RoomMilestones";
import {
  addConfirmation,
  addEvent,
  getShared,
  listConfirmations,
  listEvents,
  myAnswers,
  saveMyAnswer,
  visibleDevAnswers,
  watchProject,
  type ClientAnswerRow,
  type ConfirmationRow,
  type EventRow,
  type SharedRow,
} from "@/lib/cloud/api";

const OWN = -1;

interface Draft {
  option: number | null;
  own: string;
  undecided: boolean;
}

function when(iso: string) {
  try {
    return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}

function norm(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9₹]+/g, " ").trim();
}

function RoomInner() {
  const auth = useAuth();
  const projectId = useSearchParams().get("p") ?? "";
  const [shared, setShared] = useState<SharedRow | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mine, setMine] = useState<ClientAnswerRow[]>([]);
  const [devs, setDevs] = useState<Array<{ question_id: string; answer: string }>>([]);
  const [confirms, setConfirms] = useState<ConfirmationRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [agrChoice, setAgrChoice] = useState<"yes" | "question" | null>(null);
  const [agrNote, setAgrNote] = useState("");
  const [agrBusy, setAgrBusy] = useState(false);
  const [agrError, setAgrError] = useState<string | null>(null);

  const userId = auth.user?.id ?? "";
  const me = auth.displayName || "Client";

  const load = useCallback(async () => {
    if (!projectId || !userId) return;
    const [s, a, d, c, e] = await Promise.all([
      getShared(projectId),
      myAnswers(projectId, userId),
      visibleDevAnswers(projectId),
      listConfirmations(projectId),
      listEvents(projectId, 40),
    ]);
    if (!s.ok) {
      setLoadError(s.error);
      setState("error");
      return;
    }
    if (!s.value) {
      setState("missing");
      return;
    }
    setShared(s.value);
    if (a.ok) setMine(a.value);
    if (d.ok) setDevs(d.value);
    if (c.ok) setConfirms(c.value);
    if (e.ok) setEvents(e.value);
    setState("ok");
  }, [projectId, userId]);

  useEffect(() => {
    if (!auth.ready || !userId) return;
    void load();
    const stop = watchProject(projectId, {
      project_shared: () => void load(),
      dev_answers: () => void load(),
      confirmations: () => void load(),
      events: () => void load(),
      client_answers: () => void load(),
      project_members: () => void load(),
    });
    return stop;
  }, [auth.ready, userId, projectId, load]);

  const questions = useMemo(() => shared?.questions ?? [], [shared]);
  const latest = useMemo(() => (shared?.agreement ?? []).slice().sort((a, b) => b.n - a.n)[0] ?? null, [shared]);
  const myConfirms = confirms.filter((c) => c.user_id === userId && c.kind === "agreement");
  const confirmedLatest = latest ? myConfirms.find((c) => c.ref === String(latest.n) && c.decision === "yes") : undefined;
  const askedLatest = latest ? myConfirms.filter((c) => c.ref === String(latest.n) && c.decision === "question").pop() : undefined;
  const confirmedOlder = latest ? myConfirms.filter((c) => c.decision === "yes" && Number(c.ref) < latest.n).pop() : undefined;

  const answerOf = (qid: string) => mine.find((m) => m.question_id === qid);
  const draftOf = (qid: string): Draft => {
    if (drafts[qid]) return drafts[qid];
    const a = answerOf(qid);
    if (!a) return { option: null, own: "", undecided: false };
    return { option: a.undecided ? null : a.option, own: a.option === OWN ? a.text : "", undecided: a.undecided };
  };
  const setDraft = (qid: string, patch: Partial<Draft>) =>
    setDrafts((cur) => ({ ...cur, [qid]: { ...draftOf(qid), ...patch } }));

  async function save(qid: string) {
    if (saving) return;
    const q = questions.find((x) => x.i === qid);
    if (!q) return;
    const d = draftOf(qid);
    let text = "";
    if (d.undecided) text = "";
    else if (d.option === OWN) text = d.own.trim();
    else if (d.option !== null && q.o[d.option] !== undefined) text = q.o[d.option];
    if (!d.undecided && d.option === null) return setErrors((e) => ({ ...e, [qid]: "Choose an answer, or “Not decided yet”." }));
    if (!d.undecided && d.option === OWN && text.length < 2) return setErrors((e) => ({ ...e, [qid]: "Write your answer in a few words." }));
    setErrors((e) => ({ ...e, [qid]: "" }));
    setSaving(qid);
    const res = await saveMyAnswer(projectId, { question_id: qid, option: d.undecided ? -2 : (d.option as number), text, undecided: d.undecided });
    if (!res.ok) {
      setSaving(null);
      return setErrors((e) => ({ ...e, [qid]: res.error }));
    }
    const before = answerOf(qid);
    await addEvent(projectId, "client", "answer", `${me} ${before ? "changed their answer to" : "answered"} “${q.n}”${d.undecided ? " (not decided yet)" : ""}`);
    setDrafts((cur) => {
      const next = { ...cur };
      delete next[qid];
      return next;
    });
    setSaving(null);
    await load();
  }

  async function confirm() {
    if (!latest || agrBusy) return;
    setAgrError(null);
    if (!agrChoice) return setAgrError("Choose one option.");
    if (agrChoice === "question" && agrNote.trim().length < 3) return setAgrError("Write your question.");
    setAgrBusy(true);
    const res = await addConfirmation(projectId, {
      kind: "agreement",
      ref: String(latest.n),
      decision: agrChoice,
      note: agrNote.trim() || null,
      display_name: me,
    });
    if (res.ok) {
      await addEvent(
        projectId,
        "client",
        agrChoice === "yes" ? "confirmed" : "question",
        agrChoice === "yes" ? `${me} confirmed agreement version ${latest.n}` : `${me} asked about version ${latest.n}: ${agrNote.trim().slice(0, 200)}`,
      );
      setAgrChoice(null);
      setAgrNote("");
      await load();
    } else setAgrError(res.error);
    setAgrBusy(false);
  }

  /* ---------- states before the room ---------- */

  if (!auth.cloud) {
    return (
      <main className="cpage">
        <div className="cpage__card">
          <h1 className="cpage__title">Project rooms aren&apos;t switched on here.</h1>
        </div>
      </main>
    );
  }
  if (!auth.ready || (auth.user && state === "loading")) {
    return (
      <main className="cpage">
        <p className="cpage__text">Opening the project room…</p>
      </main>
    );
  }
  if (!auth.user) {
    return (
      <main className="cpage">
        <div className="cpage__card">
          <h1 className="cpage__title">Sign in to open this project room.</h1>
          <p className="cpage__text">Use the account you joined with.</p>
          <Link className="btn btn--primary btn--wide" href={`/account?next=${encodeURIComponent(`/room?p=${projectId}`)}`}>
            Sign in
          </Link>
        </div>
      </main>
    );
  }
  if (!projectId || state === "missing" || state === "error") {
    return (
      <main className="cpage">
        <div className="cpage__card">
          <h1 className="cpage__title">This room isn&apos;t available to you.</h1>
          <p className="cpage__text">
            {loadError ??
              "Either the link is incomplete, you were removed from the room, or you signed in with a different account than the one you joined with."}
          </p>
          <p className="cpage__small">
            Signed in as {auth.user.email}.{" "}
            <Link href="/account">See your rooms</Link>
          </p>
        </div>
      </main>
    );
  }

  const who = shared?.developer_name || "The developer";
  const answeredCount = questions.filter((q) => answerOf(q.i)).length;

  return (
    <main className="cpage room">
      <section className="cpage__intro">
        <p className="eyebrow eyebrow--small">Project room · you are signed in as {me}</p>
        <h1 className="cpage__title">{shared?.title || "Your project"}</h1>
        <p className="cpage__text">
          {who} is working with you on this. Everything you answer or confirm here is saved with your name and the time, and {who} sees it
          straight away. You can change an answer at any time; the change is recorded too.
        </p>
        {questions.length > 0 && (
          <>
            <div className="cpage__progress" aria-label={`${answeredCount} of ${questions.length} answered`}>
              <span style={{ width: `${(answeredCount / questions.length) * 100}%` }} />
            </div>
            <p className="cpage__count">
              {answeredCount} of {questions.length} answered
            </p>
          </>
        )}
      </section>

      {/* ---------- questions ---------- */}
      {questions.length > 0 ? (
        <ol className="cq__list">
          {questions.map((q, index) => {
            const saved = answerOf(q.i);
            const d = draftOf(q.i);
            const dirty = Boolean(drafts[q.i]);
            const dev = devs.find((x) => x.question_id === q.i);
            const same = saved && dev && !saved.undecided && norm(saved.text) === norm(dev.answer);
            return (
              <li key={q.i} className={`cq${saved && !dirty ? " cq--done" : ""}${errors[q.i] ? " cq--missing" : ""}`}>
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
                      aria-checked={!d.undecided && d.option === i}
                      className={!d.undecided && d.option === i ? "cq__opt cq__opt--on" : "cq__opt"}
                      onClick={() => setDraft(q.i, { option: i, undecided: false })}
                    >
                      <span className="cq__dot" aria-hidden="true" />
                      {option}
                    </button>
                  ))}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!d.undecided && d.option === OWN}
                    className={!d.undecided && d.option === OWN ? "cq__opt cq__opt--on" : "cq__opt"}
                    onClick={() => setDraft(q.i, { option: OWN, undecided: false })}
                  >
                    <span className="cq__dot" aria-hidden="true" />
                    {q.o.length > 0 ? "Neither. I'll write my own answer" : "Write my answer"}
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={d.undecided}
                    className={d.undecided ? "cq__opt cq__opt--on cq__opt--later" : "cq__opt cq__opt--later"}
                    onClick={() => setDraft(q.i, { undecided: true, option: null })}
                  >
                    <span className="cq__dot" aria-hidden="true" />
                    Not decided yet
                  </button>
                </div>
                {!d.undecided && d.option === OWN && (
                  <textarea
                    className="cq__own"
                    value={d.own}
                    onChange={(e) => setDraft(q.i, { own: e.target.value })}
                    rows={3}
                    maxLength={1000}
                    placeholder="Write it the way you'd explain it. Numbers, dates and examples help."
                  />
                )}
                {errors[q.i] && <p className="cq__err">{errors[q.i]}</p>}
                <div className="room__qfoot">
                  {(dirty || !saved) && (
                    <button type="button" className="btn btn--small btn--primary" onClick={() => void save(q.i)} disabled={saving === q.i}>
                      {saving === q.i ? "Saving…" : saved ? "Save the change" : "Save answer"}
                    </button>
                  )}
                  {saved && !dirty && <span className="room__saved">Saved {when(saved.answered_at)}</span>}
                </div>
                {saved && !saved.undecided && dev && (
                  <p className={same ? "room__dev room__dev--same" : "room__dev"}>
                    <b>{who}&apos;s answer:</b> {dev.answer}
                    <span>{same ? "You both said the same." : `Different wording. ${who} will check whether you mean the same thing.`}</span>
                  </p>
                )}
                {saved && !saved.undecided && !dev && (
                  <p className="room__dev room__dev--wait">{who} hasn&apos;t locked an answer for this one, so there is nothing to compare yet.</p>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <section className="cpage__card">
          <p className="cpage__text">No questions for you right now. {who} will add them here.</p>
        </section>
      )}

      {/* ---------- agreement ---------- */}
      {latest && (
        <section className="cpage__card room__agr">
          <p className="eyebrow eyebrow--small">The agreement · version {latest.n}</p>
          <h2 className="cpage__title cpage__title--small">What you both agreed ({latest.items.length})</h2>
          {confirmedOlder && !confirmedLatest && (
            <p className="room__notice">
              You confirmed version {confirmedOlder.ref} on {when(confirmedOlder.at)}. This version has changed since, so {who} needs you to
              confirm it again.
            </p>
          )}
          <ul className="agr__list">
            {latest.items.map((item, i) => (
              <li key={item.name + i}>
                <span className="agr__name">{item.name}</span>
                <span className="agr__answer">{item.answer}</span>
              </li>
            ))}
          </ul>
          {latest.open.length > 0 && (
            <>
              <h3 className="agr__h3">Still to decide ({latest.open.length})</h3>
              <ul className="agr__open">
                {latest.open.map((o, i) => (
                  <li key={o.name + i}>
                    <b>{o.name}</b> {o.question}
                  </li>
                ))}
              </ul>
            </>
          )}
          {latest.pay && latest.pay.ms.length > 0 && (
            <>
              <h3 className="agr__h3">Payment plan in this version</h3>
              <ul className="agr__list">
                {latest.pay.ms.map((m, i) => (
                  <li key={m.t + i}>
                    <span className="agr__name">{m.t}</span>
                    <span className="agr__answer">
                      ₹{m.a.toLocaleString("en-IN")}
                      {m.d ? ` · due ${m.d}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="cpage__small">
                Total ₹{latest.pay.total.toLocaleString("en-IN")}. Payment due within {latest.pay.days} days of each invoice.
              </p>
            </>
          )}

          {confirmedLatest ? (
            <p className="room__done">
              You confirmed this version on {when(confirmedLatest.at)}.
              {confirmedLatest.note ? ` Your note: “${confirmedLatest.note}”` : ""}
            </p>
          ) : (
            <>
              {askedLatest && (
                <p className="room__notice">
                  You asked on {when(askedLatest.at)}: “{askedLatest.note}”. {who} will reply or update the agreement.
                </p>
              )}
              <div className="cq__opts" role="radiogroup" aria-label="Your answer">
                <button
                  type="button"
                  role="radio"
                  aria-checked={agrChoice === "yes"}
                  className={agrChoice === "yes" ? "cq__opt cq__opt--on" : "cq__opt"}
                  onClick={() => setAgrChoice("yes")}
                >
                  <span className="cq__dot" aria-hidden="true" />
                  Yes, this is what we agreed
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={agrChoice === "question"}
                  className={agrChoice === "question" ? "cq__opt cq__opt--on" : "cq__opt"}
                  onClick={() => setAgrChoice("question")}
                >
                  <span className="cq__dot" aria-hidden="true" />
                  I have a question or a change
                </button>
              </div>
              {agrChoice && (
                <textarea
                  className="cq__own"
                  rows={3}
                  maxLength={1000}
                  value={agrNote}
                  onChange={(e) => setAgrNote(e.target.value)}
                  placeholder={agrChoice === "yes" ? "Anything to add? (optional)" : "What would you like to ask or change?"}
                />
              )}
              {agrError && <p className="cq__err">{agrError}</p>}
              <button type="button" className="btn btn--primary btn--wide" onClick={() => void confirm()} disabled={agrBusy}>
                {agrBusy ? "Sending…" : "Send my answer"}
              </button>
              <p className="cpage__small">
                Confirming records your name and the time against this version. It is a record of what you agreed, not an electronic
                signature.
              </p>
            </>
          )}
        </section>
      )}

      <RoomMilestones projectId={projectId} shared={shared} confirms={confirms} me={me} who={who} onChange={load} />

      {/* ---------- activity ---------- */}
      {events.length > 0 && (
        <section className="cpage__card room__feed">
          <h2 className="cpage__title cpage__title--small">Activity</h2>
          <ol className="room-panel__feed">
            {events.slice(0, 15).map((e) => (
              <li key={e.id} className={e.actor_role === "client" ? "is-client" : ""}>
                <span>{e.summary}</span>
                <small>{when(e.at)}</small>
              </li>
            ))}
          </ol>
        </section>
      )}
    </main>
  );
}

export default function RoomPage() {
  return (
    <Suspense fallback={<main className="cpage"><p className="cpage__text">Opening the project room…</p></main>}>
      <RoomInner />
    </Suspense>
  );
}
