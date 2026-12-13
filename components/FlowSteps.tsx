"use client";

import { usePathname } from "next/navigation";
import { useProject } from "./ProjectProvider";

const STEPS = [
  { href: "/workspace", label: "Add the message", alt: ["/capture"] },
  { href: "/workspace#results", label: "Review", alt: [] as string[] },
  { href: "/ask", label: "Ask the client", alt: ["/ask"] },
  { href: "/plan", label: "Plan and quote", alt: ["/plan"] },
  { href: "/brief", label: "Final brief", alt: ["/brief"] },
];

/** Shows the five steps of one project and where you are. Moving between pages is done in the sidebar. */
export default function FlowSteps() {
  const pathname = usePathname() ?? "";
  const { data, message, linkSentAt, replyAt, counts, hydrated } = useProject();

  const done = [
    Boolean(message.trim() || data),
    Boolean(data),
    Boolean(replyAt || (data && counts.Unclear + counts.Missing === 0)),
    Boolean(replyAt && counts.Confirmed > 0),
    false,
  ];

  let current = 0;
  if (pathname.startsWith("/capture")) current = 0;
  else if (pathname.startsWith("/workspace")) current = data ? 1 : 0;
  else if (pathname.startsWith("/ask")) current = 2;
  else if (pathname.startsWith("/plan")) current = 3;
  else if (pathname.startsWith("/brief")) current = 4;

  return (
    <div className="flow" role="list" aria-label="Project steps">
      {STEPS.map((step, i) => {
        const state = i === current ? "now" : hydrated && done[i] ? "done" : "todo";
        return (
          <span key={step.label} className={`flow__step flow__step--${state}`} aria-current={i === current ? "step" : undefined}>
            <span className="flow__num">{state === "done" ? "✓" : i + 1}</span>
            <span className="flow__label">{step.label}</span>
            {i === 2 && linkSentAt && !replyAt && <span className="flow__badge">waiting</span>}
          </span>
        );
      })}
    </div>
  );
}
