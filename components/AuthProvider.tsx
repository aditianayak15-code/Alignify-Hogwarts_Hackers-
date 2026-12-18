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

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    const sb = supabase();
    if (!sb) return { error: "Cloud sign-in isn't set up on this copy of Alignify.", needsConfirm: false };
    const { data, error } = await sb.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { name: name.trim().slice(0, 80) }, emailRedirectTo: `${window.location.origin}/account` },
    });
    if (error) return { error: friendlyError(error), needsConfirm: false };
    return { error: null, needsConfirm: !data.session };
  }, []);

  const signInWithGoogle = useCallback(async (next: string) => {
    const sb = supabase();
    if (!sb) return "Cloud sign-in isn't set up on this copy of Alignify.";
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}${next.startsWith("/") ? next : "/account"}` },
    });
    return error ? friendlyError(error) : null;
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
