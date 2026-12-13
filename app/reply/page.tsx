"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useProject, type ConfirmResult, type ImportResult } from "@/components/ProjectProvider";
import {
  decodePayload,
  isAgreementConfirm,
  isClientReply,
  type AgreementConfirmPayload,
  type ClientReplyPayload,
} from "@/lib/share";

type Incoming = { kind: "answers"; value: ClientReplyPayload } | { kind: "confirm"; value: AgreementConfirmPayload };

const REFUSED: Record<string, string> = {
  "other-project": "These answers belong to another project. Open it from My projects and try again.",
  "no-review": "The project has no review yet. Review the client's message first.",
  revoked: "This reply came from a link you revoked, so it was refused.",
  expired: "This reply came from a link that had expired, so it was refused. Send the client a new link.",
  duplicate: "This reply was already added. Nothing changed.",
  "unknown-link": "This reply does not come from a link made for this project, so it was refused.",
  "unknown-version": "This confirmation is for an agreement version that does not exist in this project.",
};

export default function ReplyPage() {
  const { hydrated, projectId, openProject, importReply, importConfirmation, data, versions } = useProject();
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const [state, setState] = useState<"reading" | "broken" | "elsewhere" | "importing" | "done">("reading");
  const [answers, setAnswers] = useState<ImportResult | null>(null);
  const [confirmed, setConfirmed] = useState<ConfirmResult | null>(null);
  const started = useRef(false);

  useEffect(() => {
    const code = window.location.hash.slice(1);
    void decodePayload<unknown>(code).then((value) => {
      if (isAgreementConfirm(value)) setIncoming({ kind: "confirm", value });
      else if (isClientReply(value)) setIncoming({ kind: "answers", value });
      else setState("broken");
    });
  }, []);

  /* Open the right project, then add the reply once it has loaded. */
  useEffect(() => {
    if (!hydrated || !incoming || started.current) return;
    const pid = incoming.value.p;
    if (!window.localStorage.getItem(`alignify.v1.project.${pid}`)) {
      setState("elsewhere");
      return;
    }
    if (projectId !== pid) {
      openProject(pid);
      return;
    }
    if (incoming.kind === "answers") {
      if (!data) return;
      started.current = true;
      setState("importing");
      void importReply(incoming.value).then((result) => {
        setAnswers(result);
        setState("done");
      });
    } else {
      if (versions.length === 0 && !data) return;
      started.current = true;
      setConfirmed(importConfirmation(incoming.value));
      setState("done");
    }
  }, [hydrated, incoming, projectId, data, versions, openProject, importReply, importConfirmation]);

  if (state === "broken") {
    return (
      <main className="cpage">
        <div className="cpage__card">
          <h1 className="cpage__title">This reply link is not complete.</h1>
          <p className="cpage__text">Ask the client to send the whole link again. Some apps cut long links.</p>
        </div>
      </main>
    );
  }

  if (state === "elsewhere" && incoming) {
    return (
      <main className="cpage">
        <div className="cpage__card">
          <p className="eyebrow eyebrow--small">Client&apos;s reply</p>
          <h1 className="cpage__title">Open this link where you created the project.</h1>
          <p className="cpage__text">
            Projects are saved in the browser that created them, and this browser does not have it. Open the same link on that
            computer, or import a backup of the project here first.
          </p>
          {incoming.kind === "answers" && (
            <ul className="cpage__plain">
              {incoming.value.a.map((answer) => (
                <li key={answer.i}>
                  <b>{answer.i}</b>: {answer.u ? "Not decided yet" : answer.t}
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    );
  }

  if (state !== "done") {
    return (
      <main className="cpage">
        <div className="cpage__card">
          <p className="eyebrow eyebrow--small">Client&apos;s reply</p>
          <h1 className="cpage__title">Adding the reply…</h1>
        </div>
      </main>
    );
  }

  if (incoming?.kind === "confirm" && confirmed) {
    return (
      <main className="cpage">
        <div className="cpage__card">
          <p className="eyebrow eyebrow--small">Agreement</p>
          {confirmed.ok ? (
            <>
              <h1 className="cpage__title">
                {confirmed.response === "yes"
                  ? `${incoming.value.c || "The client"} confirmed version ${incoming.value.ver}.`
                  : `${incoming.value.c || "The client"} has a question about version ${incoming.value.ver}.`}
              </h1>
              {incoming.value.note && <p className="cpage__text">“{incoming.value.note}”</p>}
              <p className="cpage__text">It is recorded in the project history with the time.</p>
            </>
          ) : (
            <h1 className="cpage__title">{REFUSED[confirmed.reason ?? "unknown-version"]}</h1>
          )}
          <Link className="btn btn--primary btn--wide" href="/brief">
            Open the final brief →
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="cpage">
      <div className="cpage__card">
        <p className="eyebrow eyebrow--small">Client&apos;s answers</p>
        {answers?.ok ? (
          <>
            <h1 className="cpage__title">
              {incoming?.kind === "answers" && incoming.value.c ? `${incoming.value.c} answered` : "The client answered"}{" "}
              {answers.answered} question{answers.answered === 1 ? "" : "s"}.
            </h1>
            <p className="cpage__text">
              {answers.compared} compared with the answers you locked: <b>{answers.matched} match</b>
              {answers.compared - answers.matched > 0 ? `, ${answers.compared - answers.matched} need a look` : ""}. Review them
              and sign off each one to add it to the agreed brief.
            </p>
            <Link className="btn btn--primary btn--wide" href="/ask">
              Review and sign off →
            </Link>
          </>
        ) : (
          <>
            <h1 className="cpage__title">These answers were not added.</h1>
            <p className="cpage__text">{REFUSED[answers?.reason ?? "no-review"]}</p>
            <Link className="btn btn--ghost btn--wide" href="/ask">
              Go to Ask the client
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
