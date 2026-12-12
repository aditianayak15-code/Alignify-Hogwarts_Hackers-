import type { Metadata } from "next";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource-variable/bricolage-grotesque/index.css";
import "@fontsource-variable/jetbrains-mono/index.css";
import "@fontsource-variable/caveat/index.css";
import "@fontsource-variable/instrument-sans/index.css";
import "./globals.css";
import "./design.css";
import AppShell from "@/components/AppShell";
import { ProjectProvider } from "@/components/ProjectProvider";

export const metadata: Metadata = {
  title: "Alignify — Settle it before you build it",
  description:
    "Turn an unclear client message into a checked, agreed project brief. Voice or text in, labels, quotes, open questions and a build plan out.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b0c10",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ProjectProvider>
          <AppShell>{children}</AppShell>
        </ProjectProvider>
      </body>
    </html>
  );
}
