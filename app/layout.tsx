import type { Metadata } from "next";
import "./globals.css";
import "./premium.css";
import AppShell from "@/components/AppShell";
import SmoothScroll from "@/components/SmoothScroll";
import { ProjectProvider } from "@/components/ProjectProvider";

export const metadata: Metadata = {
  title: "Alignify — Great work starts with alignment",
  description:
    "Turn an unclear client message into a checked, agreed project brief. Voice or text in, labels, quotes, open questions and a build plan out.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f7f5ff",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SmoothScroll />
        <ProjectProvider>
          <AppShell>{children}</AppShell>
        </ProjectProvider>
      </body>
    </html>
  );
}
