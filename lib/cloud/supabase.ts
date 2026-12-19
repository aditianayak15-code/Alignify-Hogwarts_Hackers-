"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * The cloud part of Alignify (accounts, cloud projects, the shared project room) runs on
 * Supabase. Without the two public settings below, the app still works completely on its
 * own, saving to this browser only, and the cloud features say they are not set up.
 */
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const cloudConfigured = Boolean(URL && KEY);
export const googleEnabled = process.env.NEXT_PUBLIC_AUTH_GOOGLE === "1";

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient | null {
  if (!cloudConfigured) return null;
  if (!client) {
    client = createClient(URL, KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "alignify.v1.auth" },
      realtime: { params: { eventsPerSecond: 5 } },
    });
  }
  return client;
}

/** A message a person can act on, from any Supabase or network error. */
export function friendlyError(error: unknown): string {
  const raw = typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : String(error ?? "");
  const m = raw.toLowerCase();
  if (m.includes("invalid login credentials")) return "That email and password don't match an account. Check them, or create an account.";
  if (m.includes("user already registered")) return "An account with this email already exists. Sign in instead.";
  if (m.includes("password should be at least") || m.includes("weak password")) return "Use a password of at least 6 characters.";
  if (m.includes("email not confirmed")) return "Confirm your email first: open the link we sent you, then sign in.";
  if (m.includes("unable to validate email") || m.includes("invalid email")) return "That email address doesn't look right.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many tries in a short time. Wait a minute and try again.";
  if (m.includes("provider is not enabled") || m.includes("unsupported provider"))
    return "Google sign-in is not switched on yet. In Supabase, open Authentication → Providers → Google, add your Google client ID and secret, then try again.";
  if (m.includes("redirect_uri_mismatch") || m.includes("redirect url") || m.includes("redirect_to"))
    return "Google sign-in needs this site's address in the allowed redirect list. Add it in Supabase → Authentication → URL Configuration, then try again.";
  if (m.includes("failed to fetch") || m.includes("network")) return "Can't reach the cloud right now. Check your internet connection and try again.";
  if (m.includes("jwt") || m.includes("not authenticated") || m.includes("sign in first")) return "Your sign-in has expired. Sign in again.";
  if (m.includes("row-level security") || m.includes("permission denied")) return "You don't have access to this project.";
  return raw || "Something went wrong. Try again.";
}
