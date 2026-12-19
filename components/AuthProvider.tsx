"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { cloudConfigured, friendlyError, googleEnabled, supabase } from "@/lib/cloud/supabase";

export interface AuthValue {
  /** False until the saved sign-in has been checked. */
  ready: boolean;
  cloud: boolean;
  google: boolean;
  user: User | null;
  displayName: string;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (name: string, email: string, password: string) => Promise<{ error: string | null; needsConfirm: boolean }>;
  signInWithGoogle: (next: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!cloudConfigured);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    let alive = true;
    sb.auth
      .getSession()
      .then(({ data }) => {
        if (alive) setUser(data.session?.user ?? null);
      })
      .finally(() => alive && setReady(true));
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const sb = supabase();
    if (!sb) return "Cloud sign-in isn't set up on this copy of Alignify.";
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    return error ? friendlyError(error) : null;
  }, []);

  const signUp = useCallback(
    async (name: string, email: string, password: string) => {
      const sb = supabase();
      if (!sb) return { error: "Cloud sign-in isn't set up on this copy of Alignify.", needsConfirm: false };
      try {
        /* The server creates the account ready to use, then the browser signs in. */
        const response = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name, email, password }),
        });
        const payload = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!response.ok || !payload.ok) {
          return { error: payload.error ?? "We could not create the account right now. Try again.", needsConfirm: false };
        }
      } catch {
        return { error: "The server did not answer. Check your connection and try again.", needsConfirm: false };
      }
      const err = await signIn(email, password);
      return { error: err, needsConfirm: false };
    },
    [signIn],
  );

  const signInWithGoogle = useCallback(async (next: string) => {
    const sb = supabase();
    if (!sb) return "Cloud sign-in isn't set up on this copy of Alignify.";
    const redirectTo = `${window.location.origin}${next.startsWith("/") ? next : "/account"}`;
    const { data, error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error) return friendlyError(error);
    if (!data?.url) return "Google sign-in could not start. Try again.";
    /* Check the Google page before leaving Alignify, so a provider that is not switched on gives a clear message. */
    try {
      const probe = await fetch(data.url, { method: "GET", redirect: "manual", credentials: "omit" });
      if (probe.type !== "opaqueredirect" && !probe.ok) {
        const body = (await probe.json().catch(() => null)) as { msg?: string; error_description?: string; error?: string } | null;
        const message = body?.msg || body?.error_description || body?.error;
        if (message) return friendlyError({ message });
      }
    } catch {
      /* If the check cannot run, continue to Google as usual. */
    }
    window.location.assign(data.url);
    return null;
  }, []);

  const signOut = useCallback(async () => {
    await supabase()?.auth.signOut();
  }, []);

  const displayName = useMemo(() => {
    const meta = (user?.user_metadata ?? {}) as { name?: string; full_name?: string };
    return (meta.name || meta.full_name || user?.email?.split("@")[0] || "").slice(0, 80);
  }, [user]);

  const value = useMemo<AuthValue>(
    () => ({ ready, cloud: cloudConfigured, google: googleEnabled, user, displayName, signIn, signUp, signInWithGoogle, signOut }),
    [ready, user, displayName, signIn, signUp, signInWithGoogle, signOut],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}
