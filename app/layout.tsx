import type { Metadata } from "next";
import "./globals.css";
import "./premium.css";
import "./room.css";
import "./design-round3.css";
import "./motion.css";
import AppShell from "@/components/AppShell";
import SmoothScroll from "@/components/SmoothScroll";
import MotionFX from "@/components/MotionFX";
import { ProjectProvider } from "@/components/ProjectProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { CloudSync } from "@/components/CloudSync";

export const metadata: Metadata = {
  title: "Alignify — Great work starts with alignment",
  description:
    "Turn an unclear client message into a checked, agreed project brief. Voice or text in, labels, quotes, open questions and a build plan out.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FAF8F2",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SmoothScroll />
        <MotionFX />
        <AuthProvider>
          <ProjectProvider>
            <CloudSync>
              <AppShell>{children}</AppShell>
            </CloudSync>
          </ProjectProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
