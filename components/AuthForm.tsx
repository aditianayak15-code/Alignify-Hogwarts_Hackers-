"use client";

import { useState } from "react";
import { useAuth } from "./AuthProvider";

/**
 * Sign in or create an account. Used by the account page and by clients opening an invite.
 * `audience` only changes the wording.
 */
export default function AuthForm({ next = "/account", audience = "freelancer", onDone }: { next?: string; audience?: "freelancer" | "client"; onDone?: () => void }) {
  const auth = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">(audience === "client" ? "signup" : "signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setInfo(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    if (password.length < 6) return setError("Use a password of at least 6 characters.");
    if (mode === "signup" && !name.trim()) return setError("Enter your name, so the other person knows who answered.");
    setBusy(true);
    if (mode === "signin") {
      const err = await auth.signIn(email, password);
      setBusy(false);
      if (err) return setError(err);
      onDone?.();
    } else {
      const res = await auth.signUp(name, email, password);
      setBusy(false);
      if (res.error) return setError(res.error);
      if (res.needsConfirm) {
        setInfo(`Almost done: we sent a confirmation link to ${email.trim()}. Open it, then come back and sign in.`);
        setMode("signin");
        return;
      }
      onDone?.();
    }
  }

  async function google() {
    setError(null);
    const err = await auth.signInWithGoogle(next);
    if (err) setError(err);
  }

  if (!auth.cloud) {
    return (
      <p className="alert" role="status">
        Accounts aren&apos;t set up on this copy of Alignify, so everything is saved in this browser only. To turn them on, add the
        Supabase settings from the README.
      </p>
    );
  }

  return (
    <form className="authform" onSubmit={submit} noValidate>
      <div className="authform__tabs" role="tablist" aria-label="Sign in or create an account">
        <button type="button" role="tab" aria-selected={mode === "signin"} onClick={() => (setMode("signin"), setError(null))}>
          Sign in
        </button>
        <button type="button" role="tab" aria-selected={mode === "signup"} onClick={() => (setMode("signup"), setError(null))}>
          Create account
        </button>
      </div>
      {mode === "signup" && (
        <label className="field">
          <span>Your name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} placeholder={audience === "client" ? "e.g. Riya Sharma" : "e.g. Princi"} />
        </label>
      )}
      <label className="field">
        <span>Email</span>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" maxLength={200} placeholder="you@example.com" />
      </label>
      <label className="field">
        <span>Password</span>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          maxLength={200}
          placeholder="At least 6 characters"
        />
      </label>
      {error && (
        <p className="authform__error" role="alert">
          {error}
        </p>
      )}
      {info && (
        <p className="authform__info" role="status">
          {info}
        </p>
      )}
      <button type="submit" className="btn btn--primary authform__go" disabled={busy}>
        {busy ? "Please wait…" : mode === "signin" ? "Sign in" : audience === "client" ? "Create account and join" : "Create account"}
      </button>
      <span className="authform__or" aria-hidden="true">or</span>
      <button type="button" className="btn btn--ghost authform__google" onClick={google} disabled={busy}>
        <span aria-hidden="true" className="authform__g">G</span> Continue with Google
      </button>
      <p className="authform__small">
        {mode === "signin" ? "New here? " : "Already have an account? "}
        <button type="button" className="linkbtn" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
          {mode === "signin" ? "Create an account" : "Sign in"}
        </button>
      </p>
    </form>
  );
}
