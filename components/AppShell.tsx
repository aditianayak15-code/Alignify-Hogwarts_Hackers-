"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Icon, type IconName } from "./icons";
import { useProject } from "./ProjectProvider";

const PAGES: Array<{ href: string; label: string; short: string; icon: IconName }> = [
  { href: "/", label: "Home", short: "Home", icon: "grid" },
  { href: "/projects", label: "My projects", short: "Projects", icon: "folder" },
  { href: "/capture", label: "Voice capture", short: "Voice", icon: "mic" },
  { href: "/workspace", label: "Review the message", short: "Review", icon: "doc" },
  { href: "/ask", label: "Ask the client", short: "Ask", icon: "send" },
  { href: "/plan", label: "Plan and quote", short: "Plan", icon: "plan" },
  { href: "/brief", label: "Final brief", short: "Brief", icon: "brief" },
];

/** Pages the client opens from a link: no developer tools around them. */
const CLIENT_PAGES = ["/client"];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { projectName, hydrated, data } = useProject();
  const clientView = CLIENT_PAGES.some((page) => pathname?.startsWith(page));

  const index = Math.max(
    0,
    PAGES.findIndex((page) => page.href === pathname),
  );
  const prev = PAGES[(index - 1 + PAGES.length) % PAGES.length];
  const next = PAGES[(index + 1) % PAGES.length];

  /* Arrow keys move between pages, except while typing. */
  useEffect(() => {
    if (clientView) return;
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      if (event.key === "ArrowLeft") router.push(prev.href);
      if (event.key === "ArrowRight") router.push(next.href);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next.href, prev.href, router, clientView]);

  if (clientView) {
    return (
      <div className="client-shell">
        <header className="client-shell__top">
          <span className="brand">
            <span className="brand__word">Alignify</span>
            <span className="brand__tag">Project questions</span>
          </span>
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
                <Icon name={page.icon} />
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
            <span className="brand__word">Alignify</span>
            <span className="brand__tag">Clarity workspace</span>
          </Link>
          <nav className="site-nav" aria-label="Main">
            {hydrated && data && (
              <Link className="site-nav__project" href="/projects" title="Switch project">
                <span className="site-nav__dot" aria-hidden="true" />
                <span className="site-nav__pname">{projectName}</span>
              </Link>
            )}
            <Link href="/projects">Projects</Link>
            <Link href="/workspace">Review</Link>
            <Link href="/ask">Ask client</Link>
            <Link href="/brief">Brief</Link>
            <Link className="site-nav__cta" href="/workspace">
              Start <span aria-hidden="true">→</span>
            </Link>
          </nav>
        </header>

        <div key={pathname} className="page-enter">
          {children}
        </div>

        <footer className="site-foot">
          <div className="site-foot__inner">
            <p className="site-foot__brand">Alignify</p>
            <p className="site-foot__tag">Settle it before you build it.</p>
            <p className="site-foot__note">Clear agreements. Considered work.</p>
          </div>
        </footer>
      </div>

      <div className="pager pager--left">
        <Link className="pager__btn" href={prev.href} aria-label={`Previous page: ${prev.label}`}>
          <Icon name="left" />
          <span className="pager__tip">{prev.short}</span>
        </Link>
      </div>
      <div className="pager pager--right">
        <Link className="pager__btn" href={next.href} aria-label={`Next page: ${next.label}`}>
          <Icon name="right" />
          <span className="pager__tip">{next.short}</span>
        </Link>
      </div>
    </div>
  );
}
