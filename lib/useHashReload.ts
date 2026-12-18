"use client";

import { useEffect } from "react";

/**
 * Link pages read their data from the URL hash once, when they open.
 * If a different link is pasted into the same tab only the hash changes and
 * the browser does not reload, so the page would keep showing the old link.
 * Reload instead, so the page always matches the link in the address bar.
 */
export function useHashReload() {
  useEffect(() => {
    const onHash = () => window.location.reload();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
}
