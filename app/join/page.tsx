"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import AuthForm from "@/components/AuthForm";
import { useAuth } from "@/components/AuthProvider";
import { joinProject } from "@/lib/cloud/api";

function JoinInner() {
  const auth = useAuth();
  const router = useRouter();
  const code = (useSearchParams().get("code") ?? "").trim();
  const [error, setError] = useState<string | null>(null);
  const tried = useRef("");

  const valid = /^[a-z0-9]{12,64}$/i.test(code);

  useEffect(() => {
    if (!auth.ready || !auth.user || !valid) return;
    const key = `${auth.user.id}|${code}`;
    if (tried.current === key) return;
    tried.current = key;
    void (async () => {
      const res = await joinProject(code, auth.displayName || "Client");
      if (!res.ok) return setError(res.error);
      router.replace(`/room?p=${encodeURIComponent(res.value)}`);
    })();
  }, [auth.ready, auth.user, auth.displayName, code, valid, router]);

  if (!auth.cloud) {
    return (
      <main className="cpage">
        <div className="cpage__card">
          <h1 className="cpage__title">Project rooms aren&apos;t switched on here.</h1>
          <p className="cpage__text">Ask the person who invited you to send the questions as a link instead.</p>
        </div>
      </main>
    );
  }

  if (!valid) {
    return (
      <main className="cpage">
        <div className="cpage__card">
          <h1 className="cpage__title">This invite link is not complete.</h1>
          <p className="cpage__text">Please ask the person who invited you to send the whole link again.</p>
        </div>
      </main>
    );
  }

  if (!auth.ready) {
    return (
      <main className="cpage">
        <p className="cpage__text">Opening your invite…</p>
      </main>
    );
  }

  if (auth.user) {
    return (
      <main className="cpage">
        <div className="cpage__card">
          {error ? (
            <>
              <h1 className="cpage__title">We couldn&apos;t open this room.</h1>
              <p className="cpage__text">{error}</p>
              <p className="cpage__small">
                Signed in as {auth.user.email}.{" "}
                <button type="button" className="linkbtn" onClick={() => void auth.signOut()}>
                  Use a different account
                </button>
              </p>
            </>
          ) : (
            <p className="cpage__text">Joining the project room…</p>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="cpage">
      <section className="cpage__intro">
        <p className="eyebrow eyebrow--small">You&apos;re invited</p>
        <h1 className="cpage__title">Join the project room.</h1>
        <p className="cpage__text">
          You&apos;ll answer a few questions about the project, see the agreement as it is written, and confirm it, all in one place.
          Create an account once so your answers are saved with your name. It takes under a minute.
        </p>
      </section>
      <section className="cpage__card">
        <AuthForm audience="client" next={`/join?code=${code}`} />
      </section>
    </main>
  );
}

export default function JoinPage() {
  return (
    <Suspense fallback={<main className="cpage"><p className="cpage__text">Opening your invite…</p></main>}>
      <JoinInner />
    </Suspense>
  );
}
