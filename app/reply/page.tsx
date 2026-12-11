"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useProject, type ImportResult } from "@/components/ProjectProvider";
import { decodePayload, isClientReply, type ClientReplyPayload } from "@/lib/share";

export default function ReplyPage() {
  const { hydrated, projectId, openProject, importReply, data } = useProject();
  const [reply, setReply] = useState<ClientReplyPayload | null>(null);
  const [state, setState] = useState<"reading" | "broken" | "elsewhere" | "importing" | "done">("reading");
  const [result, setResult] = useState<ImportResult | null>(null);
  const started = useRef(false);

  useEffect(() => {
    const code = window.location.hash.slice(1);
    void decodePayload<ClientReplyPayload>(code).then((value) => {
      if (!value || !isClientReply(value)) {
        setState("broken");
        return;
      }
      setReply(value);
    });
  }, []);

  /* Open the right project, then import once it has loaded. */
  useEffect(() => {
    if (!hydrated || !reply || started.current) return;
    const exists = window.localStorage.getItem(`alignify.v1.project.${reply.p}`);
    if (!exists) {
      setState("elsewhere");
      return;
    }
    if (projectId !== reply.p) {
      openProject(reply.p);
      return;
    }
    if (!data) return;
    started.current = true;
    setState("importing");
    void importReply(reply).then((value) => {
      setResult(value);
      setState("done");
    });
  }, [hydrated, reply, projectId, data, openProject, importReply]);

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

  if (state === "elsewhere" && reply) {
    return (
      <main className="cpage">
        <div className="cpage__card">
          <p className="eyebrow eyebrow--small">Client&apos;s answers</p>
          <h1 className="cpage__title">Open this link where you created the project.</h1>
          <p className="cpage__text">
            Projects are saved in the browser that created them, and this browser does not have it. Open the same link on
            that computer, or paste it on its <b>Ask the client</b> page. Here is what the client said:
          </p>
          <ul className="cpage__plain">
            {reply.a.map((answer) => (
              <li key={answer.i}>
                <b>{answer.i}</b>: {answer.u ? "Not decided yet" : answer.t}
              </li>
            ))}
          </ul>
        </div>
      </main>
    );
  }

  return (
    <main className="cpage">
      <div className="cpage__card">
        <p className="eyebrow eyebrow--small">Client&apos;s answers</p>
        {state !== "done" ? (
          <h1 className="cpage__title">Bringing in the answers…</h1>
        ) : result?.ok ? (
          <>
            <h1 className="cpage__title">
              {reply?.c ? `${reply.c} answered` : "The client answered"} {result.answered} question{result.answered === 1 ? "" : "s"}.
            </h1>
            <p className="cpage__text">
              {result.compared} compared with the answers you locked: <b>{result.matched} match</b>
              {result.compared - result.matched > 0 ? `, ${result.compared - result.matched} need a look` : ""}. Review them and
              sign off each one to add it to the agreed brief.
            </p>
            <Link className="btn btn--primary btn--wide" href="/ask">
              Review and sign off →
            </Link>
          </>
        ) : (
          <>
            <h1 className="cpage__title">These answers could not be added.</h1>
            <p className="cpage__text">
              {result?.reason === "no-review"
                ? "The project has no review yet. Review the client's message first."
                : "They belong to another project. Open it from My projects and try again."}
            </p>
            <Link className="btn btn--ghost btn--wide" href="/projects">
              Go to My projects
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
