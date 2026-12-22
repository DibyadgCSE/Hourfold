import type { Metadata, Viewport } from "next";
import "@fontsource-variable/instrument-sans/wght.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./tokens.css";
import "./components.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Hourfold", template: "%s, Hourfold" },
  description:
    "A day planner that shows what you planned next to what really happened.",
  // Remove at launch, when the landing page is ready to be found.
  robots: { index: false, follow: false },
  appleWebApp: { title: "Hourfold", capable: true },
};

export const viewport: Viewport = {
  themeColor: "#f7f4ee",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
