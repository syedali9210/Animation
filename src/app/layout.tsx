import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Analytics } from "@vercel/analytics/next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { Shell } from "@/components/Shell";
import { AI, MAC } from "@/lib/features";
import { NIGHT, PAPER, SYSTEM_LIGHT, THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Feel: a motion and interaction playground", template: "%s · Feel" },
  description: AI
    ? "Twenty-seven interactions you can touch, tune by hand or with an agent, and take apart."
    : "Twenty-seven interactions you can touch, tune and take apart.",
};

/* The browser's own edges follow the system until someone picks. setTheme in lib/ui keeps them in step after that. */
export const viewport: Viewport = {
  themeColor: [{ media: SYSTEM_LIGHT, color: PAPER }, { color: NIGHT }],
  colorScheme: "dark light",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <head>
        {/* Light or dark, before anything is drawn. Saved by setTheme in lib/ui. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <Shell>{children}</Shell>
        {/* Page views on Vercel. The Mac app has nowhere to send them. */}
        {!MAC && <Analytics />}
      </body>
    </html>
  );
}
