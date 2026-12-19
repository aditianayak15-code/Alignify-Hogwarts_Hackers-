"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "./icons";
import { useProject } from "./ProjectProvider";
import { useAuth } from "./AuthProvider";
import { useCloudSync } from "./CloudSync";

/** The one way to move between pages: the sidebar (a bottom bar on phones). */
const PAGES: Array<{ href: string; label: string; short: string; icon: IconName }> = [
  { href: "/", label: "Home", short: "Home", icon: "grid" },
  { href: "/projects", label: "My projects", short: "Projects", icon: "folder" },
  { href: "/capture", label: "Record the call", short: "Speak", icon: "mic" },
  { href: "/workspace", label: "Review the message", short: "Review", icon: "doc" },
  { href: "/ask", label: "Ask the client", short: "Ask", icon: "send" },
  { href: "/plan", label: "Plan and quote", short: "Plan", icon: "plan" },
  { href: "/brief", label: "Final brief", short: "Brief", icon: "brief" },
  { href: "/changes", label: "Scope check", short: "Scope", icon: "shield" },
  { href: "/delivery", label: "Delivery and payments", short: "Delivery", icon: "coin" },
  { href: "/account", label: "Account and cloud", short: "Account", icon: "user" },
];

/** Links shown in the thin top bar on wide screens. */
const TOP_LINKS = [
  { href: "/workspace", label: "Review" },
  { href: "/ask", label: "Ask" },
  { href: "/plan", label: "Plan" },
  { href: "/brief", label: "Brief" },
  { href: "/delivery", label: "Delivery" },
];

/** Pages the client opens from a link: no developer tools around them. */
const CLIENT_PAGES = ["/client", "/agreement", "/approve", "/join", "/room"];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { projectName, hydrated, data, closedAt, archivedAt, storageError, isDemo, newProject } = useProject();
  const router = useRouter();
  const clientView = CLIENT_PAGES.some((page) => pathname?.startsWith(page));
  const auth = useAuth();
  const cloud = useCloudSync();
  const [progress, setProgress] = useState(0);

  /* Thin reading bar under the top bar. */
  useEffect(() => {
    if (clientView) return;
    let frame = 0;
    const measure = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, window.scrollY / max) : 0);
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pathname, clientView]);

  if (clientView) {
    return (
      <div className="client-shell">
        <header className="client-shell__top">
          <span className="brand">
            <span className="brand__mark" aria-hidden="true">A</span>
            <span className="brand__word">Alignify</span>
            <span className="brand__tag">Project room</span>
          </span>
          {auth.user && (
            <span className="client-shell__who">
              {auth.displayName || auth.user.email}
              <button type="button" className="linkbtn" onClick={() => void auth.signOut()}>
                Sign out
              </button>
            </span>
          )}
        </header>
        <div className="client-shell__body">{children}</div>
        <footer className="client-shell__foot">
          Alignify helps clients and developers agree before work starts. Settle it before you build it.
        </footer>
      </div>
    );
  }

  return (
    <div className="app">
      <aside className="rail" aria-label="Pages">
        <Link className="rail__mark" href="/" aria-label="Alignify home">
          A
        </Link>
        <nav className="rail__group">
          {PAGES.map((page) => {
            const on = page.href === pathname;
            return (
              <Link
                key={page.href}
                href={page.href}
                className={on ? "rail__link rail__link--on" : "rail__link"}
                aria-current={on ? "page" : undefined}
                title={page.label}
              >
                <span className="rail__icon">
                  <Icon name={page.icon} />
                </span>
                <span className="rail__label">{page.short}</span>
              </Link>
            );
          })}
        </nav>
        <div className="rail__spacer" />
        <span className="rail__dot" title="Server ready" aria-label="Server ready" />
      </aside>

      <div className="shell">
        <header className="topbar">
          <Link className="brand" href="/">
            <span className="brand__mark" aria-hidden="true">
              A
            </span>
            <span className="brand__word">Alignify</span>
            <span className="brand__tag">Clarity workspace</span>
          </Link>

          <nav className="site-nav" aria-label="Main">
            {TOP_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={pathname === link.href ? "site-nav__link site-nav__link--on" : "site-nav__link"}
                aria-current={pathname === link.href ? "page" : undefined}
              >
                {link.label}
              </Link>
            ))}
            <Link className="site-nav__cta" href="/workspace">
              Start <span aria-hidden="true">→</span>
            </Link>
          </nav>

          {hydrated && isDemo && (
            <button
              type="button"
              className="topbar__sample"
              title="This is a ready-made sample project. Start a fresh project of your own."
              onClick={() => {
                newProject();
                router.push("/workspace");
              }}
            >
              Sample project <span>· Start fresh</span>
            </button>
          )}
          {hydrated && data && (
            <span className="topbar__project" title="The project you are working on">
              <span className={closedAt ? "topbar__dot topbar__dot--closed" : "topbar__dot"} aria-hidden="true" />
              <span className="topbar__pname">{projectName}</span>
              {(archivedAt || closedAt) && <span className="topbar__closed">{archivedAt ? "Archived" : "Closed"}</span>}
            </span>
          )}
          {auth.ready && (
            <div className="topbar__auth">
              {auth.user ? (
                <>
                  <Link
                    href="/account"
                    className={`authchip cloudchip--${cloud.state}`}
                    title={cloud.error ?? `Signed in as ${auth.user.email}`}
                  >
                    <span className="authchip__dot" aria-hidden="true" />
                    <span className="authchip__name">
                      {cloud.state === "saving"
                        ? "Saving…"
                        : cloud.state === "error"
                          ? "Not saved"
                          : auth.displayName || auth.user.email}
                    </span>
                  </Link>
                  <button type="button" className="topbar__signout" onClick={() => void auth.signOut()}>
                    Sign out
                  </button>
                </>
              ) : (
                <Link href="/account" className="topbar__signin">
                  Sign in
                </Link>
              )}
            </div>
          )}
          <span className="scroll-progress" aria-hidden="true">
            <span style={{ transform: `scaleX(${progress})` }} />
          </span>
        </header>

        {storageError && (
          <p className="alert storage-alert" role="alert">
            Your browser storage is full, so recent changes may not be saved. Go to My projects, download a backup, and archive
            or delete old projects.
          </p>
        )}
        <div key={pathname} className="page-enter">
          {children}
        </div>

        <footer className="site-foot">
          <div className="site-foot__inner">
            <p className="site-foot__brand">
              <span className="brand__mark" aria-hidden="true">A</span>
              Alignify
            </p>
            <p className="site-foot__tag">Settle it before you build it.</p>
            <p className="site-foot__note">Clear agreements. Considered work.</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
