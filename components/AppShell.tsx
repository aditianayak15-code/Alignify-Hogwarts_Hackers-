"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";
import { useProject } from "./ProjectProvider";

/** The one way to move between pages: the sidebar (a bottom bar on phones). */
const PAGES: Array<{ href: string; label: string; short: string; icon: IconName }> = [
  { href: "/", label: "Dashboard", short: "Home", icon: "grid" },
  { href: "/projects", label: "My projects", short: "Projects", icon: "folder" },
  { href: "/capture", label: "Record the call", short: "Speak", icon: "mic" },
  { href: "/workspace", label: "Review the message", short: "Review", icon: "doc" },
  { href: "/ask", label: "Ask the client", short: "Ask", icon: "send" },
  { href: "/plan", label: "Plan and quote", short: "Plan", icon: "plan" },
  { href: "/brief", label: "Final brief", short: "Brief", icon: "brief" },
  { href: "/changes", label: "Scope check", short: "Scope", icon: "shield" },
  { href: "/delivery", label: "Delivery and payments", short: "Delivery", icon: "coin" },
];

/** Pages the client opens from a link: no developer tools around them. */
const CLIENT_PAGES = ["/client", "/agreement", "/approve"];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { projectName, hydrated, data, closedAt, archivedAt, storageError } = useProject();
  const clientView = CLIENT_PAGES.some((page) => pathname?.startsWith(page));

  /* The landing page has its own minimal navigation; the app frame starts once you begin. */
  if (pathname === "/") return <>{children}</>;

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
        <span className="rail__mark" aria-hidden="true">
          A
        </span>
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

      <div className={pathname === "/" ? "shell shell--home" : "shell"}>
        <header className="topbar">
          <span className="brand">
            <span className="brand__word">Alignify</span>
            <span className="brand__tag">Clarity workspace</span>
          </span>
          {hydrated && data && (
            <span className="topbar__project" title="The project you are working on">
              <span className={closedAt ? "topbar__dot topbar__dot--closed" : "topbar__dot"} aria-hidden="true" />
              <span className="topbar__pname">{projectName}</span>
              {(archivedAt || closedAt) && <span className="topbar__closed">{archivedAt ? "Archived" : "Closed"}</span>}
            </span>
          )}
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
            <p className="site-foot__brand">Alignify</p>
            <p className="site-foot__tag">Settle it before you build it.</p>
            <p className="site-foot__note">Clear agreements. Considered work.</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
